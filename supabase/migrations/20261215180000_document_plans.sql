-- Document plans: monthly packages for businesses that issue documents in Shriki+.
-- * Office clients (not self sign-up) with no row in doc_subscriptions: included in the office service, no charge.
-- * Passing the monthly limit does not block; the extra documents are added to the next month's charge.
-- * A month that is not paid by pay_by blocks new documents and expenses until it is paid. Existing documents stay readable.
-- * Payment uses the existing office_pay_links + sumit-enroll flow; charges and payments are kept in office_fees.
-- * Every document type is included and counted, quotes too. One price per plan, no discounts. Prices are before VAT.

create table if not exists public.doc_plans (
  id            uuid primary key default gen_random_uuid(),
  name          text not null check (trim(name) <> ''),
  monthly_price numeric(10,2) not null check (monthly_price >= 0),
  doc_limit     integer check (doc_limit > 0),                 -- null = unlimited
  extra_price   numeric(10,2) not null default 0 check (extra_price >= 0),
  features      text not null default '',                      -- one per line; a line ending in (בקרוב) is shown as coming soon
  active        boolean not null default true,
  sort          integer not null default 0,
  created_at    timestamptz not null default now()
);

create table if not exists public.doc_subscriptions (
  client_id         uuid primary key references public.clients(id) on delete cascade,
  plan_id           uuid references public.doc_plans(id),
  included          boolean not null default false,            -- part of the office service, no charge
  start_date        date,
  requested_plan_id uuid references public.doc_plans(id),
  requested_at      timestamptz,
  updated_at        timestamptz not null default now()
);

create table if not exists public.doc_dues (
  id          uuid primary key default gen_random_uuid(),
  client_id   uuid not null references public.clients(id) on delete cascade,
  period      date not null,                                   -- first day of the month
  plan_name   text not null,
  extra_docs  integer not null default 0,                      -- passed the limit in the previous month
  amount      numeric(10,2) not null check (amount > 0),       -- including VAT
  pay_by      date not null,
  status      text not null default 'open' check (status in ('open','paid','waived')),
  settled_at  timestamptz,
  method      text,
  pay_link_id uuid references public.office_pay_links(id) on delete set null,
  created_at  timestamptz not null default now(),
  unique (client_id, period)
);
create index if not exists doc_dues_link on public.doc_dues (pay_link_id);

alter table public.doc_dues enable row level security;
alter table public.doc_plans enable row level security;
alter table public.doc_subscriptions enable row level security;
revoke all on public.doc_plans, public.doc_subscriptions, public.doc_dues from public, anon, authenticated;
grant select, insert, update, delete on public.doc_plans to authenticated;
grant all on public.doc_plans, public.doc_subscriptions, public.doc_dues to service_role;

drop policy if exists "doc_plans read" on public.doc_plans;
drop policy if exists "doc_plans admin" on public.doc_plans;
create policy "doc_plans read" on public.doc_plans for select to authenticated using (active or (select public.is_admin()));
create policy "doc_plans admin" on public.doc_plans for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
-- doc_subscriptions and doc_dues have no policies: they are reached only through the functions below.

insert into public.doc_plans (name, monthly_price, doc_limit, extra_price, features, sort)
select * from (values
  ('SHRIKI+ START', 19.90::numeric, 50::integer, 0.50::numeric,
   E'חשבוניות וקבלות\nניהול לקוחות\nשליחת מסמכים במייל (בקרוב)', 1),
  ('SHRIKI+ BUSINESS', 39.90::numeric, 200::integer, 0.40::numeric,
   E'הצעות מחיר\nניהול הוצאות\nרישום מספר הקצאה\nהזמנות (בקרוב)\nדוחות הכנסות והוצאות (בקרוב)', 2),
  ('SHRIKI+ PRO', 69.90::numeric, 500::integer, 0.30::numeric,
   E'ניהול מלא של העסק\nניהול הוצאות מתקדם\nאוטומציות (בקרוב)\nחיבור למערכות חיצוניות (בקרוב)\nהרשאות משתמשים (בקרוב)', 3),
  ('SHRIKI+ PREMIUM', 99.90::numeric, null::integer, 0.00::numeric,
   E'תמיכה מועדפת\nAPI ואינטגרציות (בקרוב)\nאוטומציות מתקדמות (בקרוב)\nניהול עובדים (בקרוב)\nדוחות מתקדמים (בקרוב)', 4)) v
where not exists (select 1 from public.doc_plans);

create or replace function public.docplan_used(p_client uuid, p_month date) returns integer
language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.acc_documents d
   where d.client_id = p_client
     and d.created_at >= (date_trunc('month', p_month::timestamp) at time zone 'Asia/Jerusalem')
     and d.created_at <  ((date_trunc('month', p_month::timestamp) + interval '1 month') at time zone 'Asia/Jerusalem');
$$;

create or replace function public.docplan_today() returns date
language sql stable set search_path = '' as $$ select (now() at time zone 'Asia/Jerusalem')::date $$;

-- creates the missing monthly charges up to this month (no scheduler needed: runs when the client or the office opens a screen,
-- and before every new document). First month is charged for the remaining days only.
create or replace function public.docplan_ensure(p_client uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.doc_subscriptions; p public.doc_plans; m date; base date; extra int; net numeric; amt numeric; grace int; mdays int; did uuid;
begin
  perform pg_advisory_xact_lock(hashtext('docplan:' || p_client::text));
  select * into s from public.doc_subscriptions where client_id = p_client;
  if not found or s.included or s.plan_id is null or s.start_date is null then return; end if;
  select * into p from public.doc_plans where id = s.plan_id;
  select case when value ~ '^\d{1,2}$' then value::int end into grace from public.office_settings where key = 'docplan_grace_days';
  grace := least(coalesce(grace, 7), 28);
  m := date_trunc('month', s.start_date::timestamp)::date;
  while m <= public.docplan_today() loop
    if not exists (select 1 from public.doc_dues where client_id = p_client and period = m) then
      base := greatest(m, s.start_date); extra := 0; net := p.monthly_price;
      if base > m then
        mdays := extract(day from (m + interval '1 month - 1 day'))::int;
        net := net * (mdays - extract(day from base)::int + 1) / mdays;
      elsif s.start_date < m and p.doc_limit is not null then
        extra := greatest(0, public.docplan_used(p_client, (m - 1)) - p.doc_limit);
        net := net + extra * p.extra_price;
      end if;
      amt := round(net * 1.18, 2);
      if amt > 0 then
        insert into public.doc_dues (client_id, period, plan_name, extra_docs, amount, pay_by)
        values (p_client, m, p.name, extra, amt, base + grace) returning id into did;
        insert into public.office_fees (client_id, kind, entry_date, amount, note, ext_ref)
        values (p_client, 'charge', base, amt, p.name || ' · ' || to_char(m, 'MM/YYYY'), 'docplan:' || did);
      end if;
    end if;
    m := (m + interval '1 month')::date;
  end loop;
end $$;

create or replace function public.docplan_blocked(p_client uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.doc_dues d where d.client_id = p_client and d.status = 'open' and d.pay_by < public.docplan_today())
     and not exists (select 1 from public.doc_subscriptions s where s.client_id = p_client and s.included);
$$;

-- enforced in the database, not only on the screen. The office may still issue for the client.
create or replace function public.docplan_gate() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if public.is_admin() then return new; end if;
  perform public.docplan_ensure(new.client_id);
  if public.docplan_blocked(new.client_id) then raise exception 'השירות חסום עד להסדרת התשלום החודשי'; end if;
  return new;
end $$;
drop trigger if exists aa_docplan_gate on public.acc_documents;
drop trigger if exists aa_docplan_gate on public.acc_expenses;
create trigger aa_docplan_gate before insert on public.acc_documents for each row execute function public.docplan_gate();
create trigger aa_docplan_gate before insert on public.acc_expenses  for each row execute function public.docplan_gate();

-- a paid SUMIT link releases the months it covered (sumit-enroll already records the payment in office_fees)
create or replace function public.docplan_link_paid() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'paid' and old.status is distinct from 'paid' then
    update public.doc_dues set status = 'paid', settled_at = now(), method = 'credit' where pay_link_id = new.id and status = 'open';
  end if;
  return new;
end $$;
drop trigger if exists docplan_link_paid on public.office_pay_links;
create trigger docplan_link_paid after update on public.office_pay_links for each row execute function public.docplan_link_paid();

-- the signed-in business: its plan, usage and what it owes
create or replace function public.docplan_my() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare cid uuid; c public.clients; s public.doc_subscriptions;
begin
  select m into cid from public.my_client_ids() m limit 1;
  if cid is null then raise exception 'נדרשת התחברות'; end if;
  perform public.docplan_ensure(cid);
  select * into c from public.clients where id = cid;
  select * into s from public.doc_subscriptions where client_id = cid;
  return jsonb_build_object(
    'used', public.docplan_used(cid, public.docplan_today()),
    'included', coalesce(s.included, not c.self_signup),
    'plan_id', s.plan_id, 'start_date', s.start_date, 'requested_plan_id', s.requested_plan_id,
    'plan', (select to_jsonb(p) from public.doc_plans p where p.id = s.plan_id),
    'blocked', public.docplan_blocked(cid),
    'dues', case when s.included then '[]'::jsonb else (select coalesce(jsonb_agg(jsonb_build_object('period', d.period, 'amount', d.amount, 'extra_docs', d.extra_docs,
              'plan_name', d.plan_name, 'pay_by', d.pay_by) order by d.period), '[]'::jsonb) from public.doc_dues d where d.client_id = cid and d.status = 'open') end);
end $$;

-- one card-payment link for everything the business owes; returns the token for #/pay/<token>
create or replace function public.docplan_pay() returns uuid
language plpgsql security definer set search_path = '' as $$
declare cid uuid; total numeric; n int; l public.office_pay_links; descr text;
begin
  select m into cid from public.my_client_ids() m limit 1;
  if cid is null then raise exception 'נדרשת התחברות'; end if;
  perform public.docplan_ensure(cid);
  select sum(amount), count(*), 'מנוי שריקי+ ' || string_agg(to_char(period, 'MM/YYYY'), ', ' order by period) into total, n, descr
    from public.doc_dues where client_id = cid and status = 'open';
  if n = 0 then raise exception 'אין חיוב פתוח'; end if;
  for l in select distinct k.* from public.office_pay_links k join public.doc_dues d on d.pay_link_id = k.id where d.client_id = cid and d.status = 'open' loop
    if l.status = 'processing' then raise exception 'התשלום בעיבוד. נסו לרענן בעוד רגע'; end if;
    if l.status = 'open' and l.amount = total and (select count(*) from public.doc_dues where pay_link_id = l.id and status = 'open') = n then return l.token; end if;
    update public.office_pay_links set status = 'cancelled' where id = l.id and status = 'open';
    if not found and exists (select 1 from public.office_pay_links where id = l.id and status in ('processing','paid')) then raise exception 'התשלום בעיבוד. נסו לרענן בעוד רגע'; end if;
  end loop;
  insert into public.office_pay_links (client_id, description, amount, max_payments) values (cid, left(descr, 100), total, 1) returning * into l;
  update public.doc_dues set pay_link_id = l.id where client_id = cid and status = 'open';
  return l.token;
end $$;

-- office: the client paid another way, or the charge is cancelled
create or replace function public.docplan_settle(p_client uuid, p_method text) returns void
language plpgsql security definer set search_path = '' as $$
declare total numeric;
begin
  if not public.is_admin() then raise exception 'למשרד בלבד'; end if;
  if coalesce(p_method, '') not in ('transfer','cash','check','bit','other','recorded','waive') then raise exception 'אמצעי תשלום לא תקין'; end if;
  perform pg_advisory_xact_lock(hashtext('docplan:' || p_client::text));
  update public.office_pay_links k set status = 'cancelled' where k.status = 'open' and k.id in (select pay_link_id from public.doc_dues where client_id = p_client and status = 'open');
  if exists (select 1 from public.office_pay_links k join public.doc_dues d on d.pay_link_id = k.id where d.client_id = p_client and d.status = 'open' and k.status = 'processing') then
    raise exception 'תשלום בכרטיס אשראי נמצא כרגע בעיבוד'; end if;
  select sum(amount) into total from public.doc_dues where client_id = p_client and status = 'open';
  if total is null then raise exception 'אין חיוב פתוח'; end if;
  if p_method = 'waive' then
    delete from public.office_fees where ext_ref in (select 'docplan:' || id from public.doc_dues where client_id = p_client and status = 'open');
  elsif p_method <> 'recorded' then
    insert into public.office_fees (client_id, kind, entry_date, amount, method, note, ext_ref)
    values (p_client, 'payment', public.docplan_today(), total, p_method, 'מנוי שריקי+', 'docplan-pay:' || gen_random_uuid());
  end if;
  update public.doc_dues set status = case when p_method = 'waive' then 'waived' else 'paid' end, settled_at = now(), method = p_method
   where client_id = p_client and status = 'open';
end $$;

-- the business asks for a plan (null = cancel the request); the office approves
create or replace function public.docplan_request(p_plan uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare cid uuid; c public.clients; s public.doc_subscriptions;
begin
  select m into cid from public.my_client_ids() m limit 1;
  if cid is null then raise exception 'נדרשת התחברות'; end if;
  select * into c from public.clients where id = cid;
  select * into s from public.doc_subscriptions where client_id = cid;
  if coalesce(s.included, not c.self_signup) then raise exception 'הפקת המסמכים כלולה בשירות המשרד'; end if;
  if p_plan is not null and not exists (select 1 from public.doc_plans where id = p_plan and active) then raise exception 'המסלול לא נמצא'; end if;
  if p_plan is not null and p_plan = s.plan_id then raise exception 'זה כבר המסלול שלך'; end if;
  insert into public.doc_subscriptions (client_id, requested_plan_id, requested_at)
  values (cid, p_plan, case when p_plan is not null then now() end)
  on conflict (client_id) do update set requested_plan_id = excluded.requested_plan_id, requested_at = excluded.requested_at, updated_at = now();
end $$;

-- office: plans, usage and payment state for a month. A business that disconnected the office appears
-- only if it asked for a plan or has one, and only with its name, document count and charges.
create or replace function public.docplan_board(p_month date) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare k uuid; mm date := date_trunc('month', p_month::timestamp)::date;
begin
  if not public.is_admin() then raise exception 'למשרד בלבד'; end if;
  for k in select client_id from public.doc_subscriptions where plan_id is not null and not included loop perform public.docplan_ensure(k); end loop;
  return (
    with b as (
      select c.id client_id, coalesce(nullif(c.business_name, ''), c.full_name) business, s.plan_id, s.start_date, s.requested_plan_id,
             coalesce(s.included, not c.self_signup) included, public.docplan_used(c.id, mm) used, p.name plan_name, p.doc_limit,
             public.docplan_blocked(c.id) blocked, d.amount due, d.status due_status, d.extra_docs, d.method,
             coalesce((select sum(amount) from public.doc_dues o where o.client_id = c.id and o.status = 'open'), 0) owed,
             (select min(pay_by) from public.doc_dues o where o.client_id = c.id and o.status = 'open') pay_by
        from public.clients c
        left join public.doc_subscriptions s on s.client_id = c.id
        left join public.doc_plans p on p.id = s.plan_id
        left join public.doc_dues d on d.client_id = c.id and d.period = mm
       where (c.status <> 'closed' and c.office_access) or s.plan_id is not null or s.requested_plan_id is not null or d.id is not null)
    select coalesce(jsonb_agg(to_jsonb(b) order by (requested_plan_id is null), (not blocked), (owed = 0), included, used desc, business), '[]'::jsonb) from b);
end $$;

-- office: set or approve a plan. p_plan null + p_included false = no plan.
create or replace function public.docplan_set(p_client uuid, p_plan uuid, p_included boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'למשרד בלבד'; end if;
  if not exists (select 1 from public.clients c left join public.doc_subscriptions s on s.client_id = c.id
                  where c.id = p_client and (c.office_access or s.client_id is not null)) then raise exception 'הלקוח לא נמצא'; end if;
  insert into public.doc_subscriptions (client_id, plan_id, included, start_date)
  values (p_client, case when p_included then null else p_plan end, coalesce(p_included, false),
          case when not p_included and p_plan is not null then (now() at time zone 'Asia/Jerusalem')::date end)
  on conflict (client_id) do update set plan_id = excluded.plan_id, included = excluded.included,
    start_date = case when excluded.plan_id is null then null else coalesce(public.doc_subscriptions.start_date, excluded.start_date) end,
    requested_plan_id = null, requested_at = null, updated_at = now();
  perform public.docplan_ensure(p_client);
end $$;

revoke execute on function public.docplan_today(), public.docplan_ensure(uuid), public.docplan_blocked(uuid), public.docplan_gate(), public.docplan_link_paid(),
  public.docplan_pay(), public.docplan_settle(uuid, text), public.docplan_used(uuid, date), public.docplan_my(), public.docplan_request(uuid),
  public.docplan_board(date), public.docplan_set(uuid, uuid, boolean) from public, anon, authenticated;
grant execute on function public.docplan_pay(), public.docplan_settle(uuid, text), public.docplan_my(), public.docplan_request(uuid), public.docplan_board(date),
  public.docplan_set(uuid, uuid, boolean) to authenticated;

do $$ declare t text; begin
  foreach t in array array['doc_plans','doc_subscriptions','doc_dues'] loop
    execute format('drop trigger if exists zz_audit on public.%I', t);
    execute format('create trigger zz_audit after insert or update or delete on public.%I for each row execute function public.audit_row()', t);
  end loop;
end $$;

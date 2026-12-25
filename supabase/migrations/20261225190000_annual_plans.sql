-- Plans are billed once a year, in advance. doc_plans.monthly_price stays the single price the office edits:
-- the year costs monthly_price * 12 (before VAT) and is charged on approval and on every anniversary of start_date.
-- * Extra documents are still counted per month and charged the month after.
-- * Changing plan in mid-year: the difference for the rest of the year goes to `carry` and into the next charge
--   (a cheaper plan leaves a credit). If the first year is still unpaid in its first month, that charge is replaced.
-- * Subscriptions from before this change keep paying monthly at legacy_price until the office moves them to a plan.
alter table public.doc_subscriptions
  add column if not exists legacy_price   numeric(10,2),                -- not null = still billed monthly, at this price
  add column if not exists paid_price     numeric(10,2),                -- monthly price the current year was charged at
  add column if not exists carry          numeric(10,2) not null default 0, -- before VAT, added to the next charge
  add column if not exists billed_through date;                         -- last month already processed; never recalculated
alter table public.doc_dues add column if not exists yearly boolean not null default false;

update public.doc_subscriptions s
   set legacy_price = p.monthly_price,
       billed_through = (select max(d.period) from public.doc_dues d where d.client_id = s.client_id)
  from public.doc_plans p
 where p.id = s.plan_id and not s.included and s.legacy_price is null and s.paid_price is null;

-- new prices (before VAT, per month, paid yearly)
update public.doc_plans set monthly_price = 24 where name = 'SHRIKI+ START'    and monthly_price = 19.90;
update public.doc_plans set monthly_price = 36 where name = 'SHRIKI+ BUSINESS' and monthly_price = 39.90;
update public.doc_plans set monthly_price = 49 where name = 'SHRIKI+ PRO'      and monthly_price = 69.90;
update public.doc_plans set monthly_price = 79 where name = 'SHRIKI+ PREMIUM'  and monthly_price = 99.90;

-- first day of the next paid year
create or replace function public.docplan_renews(p_start date) returns date
language sql stable set search_path = '' as $$
  select case when p_start > public.docplan_today() then p_start
              else (p_start + make_interval(years => extract(year from age(public.docplan_today(), p_start))::int + 1))::date end;
$$;
revoke execute on function public.docplan_renews(date) from public, anon, authenticated;

create or replace function public.docplan_ensure(p_client uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.doc_subscriptions; p public.doc_plans; m date; base date; extra int; net numeric; amt numeric; grace int; mdays int; did uuid;
        k int; yr boolean; this_month date := date_trunc('month', public.docplan_today()::timestamp)::date;
begin
  perform pg_advisory_xact_lock(hashtext('docplan:' || p_client::text));
  select * into s from public.doc_subscriptions where client_id = p_client;
  if not found or s.included or s.plan_id is null or s.start_date is null then return; end if;
  select * into p from public.doc_plans where id = s.plan_id;
  select case when value ~ '^\d{1,2}$' then value::int end into grace from public.office_settings where key = 'docplan_grace_days';
  grace := least(coalesce(grace, 7), 28);
  m := greatest(date_trunc('month', s.start_date::timestamp)::date, coalesce((s.billed_through + interval '1 month')::date, '-infinity'::date));
  if m > this_month then return; end if;
  while m <= this_month loop
    k := (extract(year from m)::int - extract(year from s.start_date)::int) * 12 + extract(month from m)::int - extract(month from s.start_date)::int;
    yr := s.legacy_price is null and k % 12 = 0;
    if yr then s.paid_price := p.monthly_price; end if;
    if not exists (select 1 from public.doc_dues where client_id = p_client and period = m) then
      extra := 0;
      if yr then
        base := (s.start_date + make_interval(years => k / 12))::date; net := p.monthly_price * 12;
      elsif s.legacy_price is not null then
        base := greatest(m, s.start_date); net := s.legacy_price;
        if base > m then
          mdays := extract(day from (m + interval '1 month - 1 day'))::int;
          net := net * (mdays - extract(day from base)::int + 1) / mdays;
        end if;
      else
        base := m; net := 0;
      end if;
      if s.billed_through is not null and p.doc_limit is not null then
        extra := greatest(0, public.docplan_used(p_client, (m - 1)) - p.doc_limit);
        net := net + extra * p.extra_price;
      end if;
      if m = this_month then
        net := net + s.carry; s.carry := least(net, 0);
      end if;
      amt := round(net * 1.18, 2);
      if amt > 0 then
        insert into public.doc_dues (client_id, period, plan_name, extra_docs, amount, pay_by, yearly)
        values (p_client, m, p.name, extra, amt, base + grace, yr) returning id into did;
        insert into public.office_fees (client_id, kind, entry_date, amount, note, ext_ref)
        values (p_client, 'charge', least(base, public.docplan_today()), amt,
                p.name || case when yr then ' · מנוי שנתי מ-' || to_char(base, 'DD/MM/YYYY') else ' · ' || to_char(m, 'MM/YYYY') end, 'docplan:' || did);
      end if;
    end if;
    s.billed_through := m;
    m := (m + interval '1 month')::date;
  end loop;
  update public.doc_subscriptions set billed_through = s.billed_through, carry = s.carry, paid_price = s.paid_price where client_id = p_client;
end $$;

create or replace function public.docplan_set(p_client uuid, p_plan uuid, p_included boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.doc_subscriptions; np public.doc_plans; d public.doc_dues; today date := public.docplan_today(); m0 date; ys date; ye date;
begin
  if not public.is_admin() then raise exception 'למשרד בלבד'; end if;
  if not exists (select 1 from public.clients c left join public.doc_subscriptions x on x.client_id = c.id
                  where c.id = p_client and (c.office_access or x.client_id is not null)) then raise exception 'הלקוח לא נמצא'; end if;
  perform pg_advisory_xact_lock(hashtext('docplan:' || p_client::text));
  perform public.docplan_ensure(p_client);
  insert into public.doc_subscriptions (client_id) values (p_client) on conflict (client_id) do nothing;
  select * into s from public.doc_subscriptions where client_id = p_client;

  if coalesce(p_included, false) or p_plan is null then
    s.plan_id := null; s.included := coalesce(p_included, false); s.start_date := null;
    s.legacy_price := null; s.paid_price := null; s.carry := 0; s.billed_through := null;
  else
    select * into np from public.doc_plans where id = p_plan;
    if not found then raise exception 'המסלול לא נמצא'; end if;
    m0 := date_trunc('month', today::timestamp)::date;
    if s.plan_id is null or s.start_date is null then                       -- joining: the year starts today
      s.start_date := today; s.billed_through := null; s.carry := 0; s.paid_price := null; s.legacy_price := null;
    elsif s.legacy_price is not null then                                   -- monthly so far: this month is charged, the year starts next month
      s.legacy_price := null; s.start_date := (m0 + interval '1 month')::date;
    elsif s.plan_id <> p_plan and s.paid_price is not null then
      select * into d from public.doc_dues where client_id = p_client and period = m0 and yearly and status = 'open';
      if found and date_trunc('month', s.start_date::timestamp)::date = m0
         and not exists (select 1 from public.office_pay_links where id = d.pay_link_id and status in ('processing','paid')) then
        update public.office_pay_links set status = 'cancelled' where id = d.pay_link_id and status = 'open';
        delete from public.office_fees where ext_ref = 'docplan:' || d.id;
        delete from public.doc_dues where id = d.id;
        s.billed_through := null; s.paid_price := null;
      else
        ys := (s.start_date + make_interval(years => ((extract(year from m0)::int - extract(year from s.start_date)::int) * 12
               + extract(month from m0)::int - extract(month from s.start_date)::int) / 12))::date;
        ye := (ys + interval '1 year')::date;
        s.carry := s.carry + round((np.monthly_price - s.paid_price) * 12 * least(1, (ye - today)::numeric / (ye - ys)), 2);
        s.paid_price := np.monthly_price;
      end if;
    end if;
    s.plan_id := p_plan; s.included := false;
  end if;

  update public.doc_subscriptions set plan_id = s.plan_id, included = s.included, start_date = s.start_date, legacy_price = s.legacy_price,
         paid_price = s.paid_price, carry = s.carry, billed_through = s.billed_through, requested_plan_id = null, requested_at = null, updated_at = now()
   where client_id = p_client;
  perform public.docplan_ensure(p_client);
end $$;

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
    'legacy_price', s.legacy_price, 'renews_on', public.docplan_renews(s.start_date), 'plan_id', s.plan_id, 'start_date', s.start_date, 'requested_plan_id', s.requested_plan_id,
    'plan', (select to_jsonb(p) from public.doc_plans p where p.id = s.plan_id),
    'blocked', public.docplan_blocked(cid),
    'dues', case when s.included then '[]'::jsonb else (select coalesce(jsonb_agg(jsonb_build_object('period', d.period, 'amount', d.amount, 'extra_docs', d.extra_docs, 'yearly', d.yearly,
              'plan_name', d.plan_name, 'pay_by', d.pay_by) order by d.period), '[]'::jsonb) from public.doc_dues d where d.client_id = cid and d.status = 'open') end);
end $$;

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
  if p_plan is not null and p_plan = s.plan_id and s.legacy_price is null then raise exception 'זה כבר המסלול שלך'; end if;
  insert into public.doc_subscriptions (client_id, requested_plan_id, requested_at)
  values (cid, p_plan, case when p_plan is not null then now() end)
  on conflict (client_id) do update set requested_plan_id = excluded.requested_plan_id, requested_at = excluded.requested_at, updated_at = now();
end $$;

create or replace function public.docplan_board(p_month date) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare k uuid; mm date := date_trunc('month', p_month::timestamp)::date;
begin
  if not public.is_admin() then raise exception 'למשרד בלבד'; end if;
  for k in select client_id from public.doc_subscriptions where plan_id is not null and not included loop perform public.docplan_ensure(k); end loop;
  return (
    with b as (
      select c.id client_id, coalesce(nullif(c.business_name, ''), c.full_name) business, s.plan_id, s.start_date, s.legacy_price, public.docplan_renews(s.start_date) renews_on, s.requested_plan_id,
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

create or replace function public.docplan_pay() returns uuid
language plpgsql security definer set search_path = '' as $$
declare cid uuid; total numeric; n int; l public.office_pay_links; descr text;
begin
  select m into cid from public.my_client_ids() m limit 1;
  if cid is null then raise exception 'נדרשת התחברות'; end if;
  perform public.docplan_ensure(cid);
  select sum(amount), count(*), 'מנוי שריקי+ ' || string_agg(case when yearly then 'שנתי מ-' else '' end || to_char(period, 'MM/YYYY'), ', ' order by period) into total, n, descr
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

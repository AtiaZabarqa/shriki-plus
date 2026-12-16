-- Tax Authority software registry: changes required by the bookkeeping instructions.
-- 1. acc_entries: the permanent ledger. Numbered per business, append-only. A correction is a reversal entry
--    plus a new entry; the original always stays.
-- 2. Manual journal entries are voided, never edited or deleted. Approved expenses cannot be deleted.
-- 3. Original / copy: one original print per document, recorded here.
-- 4. Customer and supplier account numbers; unit on every line; bank details on every cheque.
-- 5. Trial balance for a date range, for the uniform file (1.31) and printed output 2.6.
-- Runs in one transaction and stops if the new ledger does not match the old calculation.


/* ---------- 4. contacts ---------- */
alter table public.acc_contacts add column if not exists code integer;
update public.acc_contacts c set code = n.rn
  from (select id, row_number() over (partition by client_id order by created_at, id) rn from public.acc_contacts) n
 where n.id = c.id and c.code is null;
alter table public.acc_contacts alter column code set not null;
create unique index if not exists acc_contacts_code on public.acc_contacts (client_id, code);

create or replace function public.acc_contacts_code() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then new.code := old.code; new.client_id := old.client_id; return new; end if;
  perform pg_advisory_xact_lock(hashtext(new.client_id::text || ':contact'));
  select coalesce(max(code), 0) + 1 into new.code from public.acc_contacts where client_id = new.client_id;
  return new;
end $$;
drop trigger if exists acc_contacts_code on public.acc_contacts;
create trigger acc_contacts_code before insert or update on public.acc_contacts for each row execute function public.acc_contacts_code();

/* ---------- 1. the permanent ledger ---------- */
create table public.acc_entries (
  client_id   uuid    not null references public.clients(id) on delete restrict,
  entry_no    bigint  not null,
  line_no     integer not null,
  entry_date  date    not null,
  posted_at   timestamptz not null default now(),
  posted_by   uuid,
  kind        text    not null check (kind in ('entry', 'reversal')),
  reverses_no bigint,
  source      text    not null check (source in ('document', 'expense', 'journal')),
  source_id   uuid    not null,
  seg         integer not null default 1,                    -- 1 = the record itself, 2 = a later payment to the supplier
  ref         text    not null default '',
  ref_type    integer not null default 0,                    -- document code in appendix 1 of the uniform file
  ref_no      text    not null default '',
  memo        text    not null default '',
  account     text    not null,
  contact_id  uuid references public.acc_contacts(id) on delete restrict,
  debit       numeric(14,2) not null default 0 check (debit >= 0),
  credit      numeric(14,2) not null default 0 check (credit >= 0),
  primary key (client_id, entry_no, line_no),
  check ((kind = 'reversal') = (reverses_no is not null))
);
create index acc_entries_source on public.acc_entries (source, source_id);
create index acc_entries_date   on public.acc_entries (client_id, entry_date);
create unique index acc_entries_one_reversal on public.acc_entries (client_id, reverses_no, line_no) where kind = 'reversal';
alter table public.acc_entries enable row level security;
revoke all on public.acc_entries from public, anon, authenticated;
grant select on public.acc_entries to authenticated;
create policy "acc_entries office read" on public.acc_entries for select to authenticated using ((select public.office_can(client_id)));
create policy "acc_entries self read"   on public.acc_entries for select to authenticated using (client_id in (select public.my_client_ids()));

create or replace function public.acc_entries_immutable() returns trigger
language plpgsql set search_path = '' as $$ begin raise exception 'תנועה שנרשמה בספרים אינה ניתנת לשינוי או למחיקה'; end $$;
create trigger acc_entries_no_change   before update or delete on public.acc_entries for each row       execute function public.acc_entries_immutable();
create trigger acc_entries_no_truncate before truncate         on public.acc_entries for each statement execute function public.acc_entries_immutable();

/* ---------- 2. manual journal ---------- */
alter table public.acc_journal add column if not exists voided_at   timestamptz;
alter table public.acc_journal add column if not exists replaces_id uuid references public.acc_journal(id);

create or replace function public.acc_journal_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then raise exception 'פקודת יומן אינה נמחקת. אפשר לבטל אותה, והביטול נרשם כפקודה נגדית'; end if;
  if (to_jsonb(new) - 'voided_at') is distinct from (to_jsonb(old) - 'voided_at') or old.voided_at is not null then
    raise exception 'פקודת יומן שנרשמה אינה ניתנת לשינוי. לתיקון יש לבטל אותה ולרשום פקודה חדשה';
  end if;
  if new.voided_at is not null then new.voided_at := now(); end if;
  return new;
end $$;
create trigger acc_journal_guard before update or delete on public.acc_journal for each row execute function public.acc_journal_guard();

/* ---------- what each record should look like in the ledger (same rules as before) ---------- */
create or replace function public.acc_source_lines(p_source text, p_id uuid)
returns table (seg int, ord int, entry_date date, ref text, ref_type int, ref_no text, memo text, account text, contact_id uuid, debit numeric, credit numeric)
language sql stable set search_path = '' as $$
with d as (
  select x.*, public.acc_doc_label(x.doc_type) || ' ' || x.number as dref, coalesce(x.customer->>'name', '') as cname,
         coalesce(x.issuer->>'entity_type', s.entity_type) as ent,
         case x.doc_type when 'invoice' then 305 when 'invoice_receipt' then 320 when 'credit' then 330 when 'receipt' then 400 when 'donation' then 405 end as code
    from public.acc_documents x join public.acc_settings s on s.client_id = x.client_id
   where p_source = 'document' and x.id = p_id and x.status = 'issued' and x.doc_type in ('invoice','invoice_receipt','credit','receipt','donation')
), dl as (
  select t.n, d.doc_date, d.dref, d.code, d.number, d.cname, t.acc, case when t.acc = '1200' then d.contact_id end as contact, t.dr, t.cr
    from d cross join lateral (
      select 100 + p.o::int as n, case when p.v->>'method' = 'cash' then '1000' else '1100' end as acc, (p.v->>'amount')::numeric as dr, 0::numeric as cr
        from jsonb_array_elements(d.payments) with ordinality p(v, o)
      union all select 200, '1200', d.total, 0 where d.doc_type = 'invoice'
      union all select 201, '1200', greatest(d.total - d.paid_total, 0), greatest(d.paid_total - d.total, 0)
                 where d.doc_type in ('invoice_receipt','donation') or (d.doc_type = 'receipt' and d.ent not in ('murshe','company','partnership'))
      union all select 300, '4000', 0, d.net where d.doc_type in ('invoice','invoice_receipt')
      union all select 301, '2100', 0, d.vat where d.doc_type in ('invoice','invoice_receipt')
      union all select 302, '4000', d.net, 0 where d.doc_type = 'credit'
      union all select 303, '2100', d.vat, 0 where d.doc_type = 'credit'
      union all select 304, '1200', 0, d.total where d.doc_type = 'credit'
      union all select 305, '1200', 0, d.paid_total where d.doc_type = 'receipt' and d.ent in ('murshe','company','partnership')
      union all select 306, case when d.ent = 'patur' then '4100' else '4000' end, 0, d.total where d.doc_type = 'receipt' and d.ent not in ('murshe','company','partnership')
      union all select 307, '4200', 0, d.total where d.doc_type = 'donation') t
), e as (
  select x.*, (x.paid and (x.pay_date is null or x.pay_date = x.exp_date)) as direct, case when x.pay_method = 'cash' then '1000' else '1100' end as payacc
    from public.acc_expenses x where p_source = 'expense' and x.id = p_id and x.status <> 'rejected' and x.total > 0
), el as (
  select t.* , e.ref_number, e.supplier_name, case when t.acc = '2000' then e.contact_id end as contact
    from e cross join lateral (
      select 1 as sg, 1 as n, e.exp_date as dt, e.category as acc, e.total - e.vat_deductible as dr, 0::numeric as cr
      union all select 1, 2, e.exp_date, case when left(e.category, 2) = '15' then '1310' else '1300' end, e.vat_deductible, 0
      union all select 1, 3, e.exp_date, case when e.direct then e.payacc else '2000' end, 0, e.total
      union all select 2, 1, e.pay_date, '2000', e.total, 0 where e.paid and not e.direct
      union all select 2, 2, e.pay_date, e.payacc, 0, e.total where e.paid and not e.direct) t
)
select 1, n, doc_date, dref, code, number::text, cname, acc, contact, round(dr, 2), round(cr, 2) from dl where round(dr, 2) <> 0 or round(cr, 2) <> 0
union all
select sg, n, dt, case sg when 1 then 'הוצאה ' || ref_number else 'תשלום לספק' end, 700, ref_number, supplier_name, acc, contact, round(dr, 2), round(cr, 2) from el where round(dr, 2) <> 0 or round(cr, 2) <> 0
union all
select 1, l.o::int, j.entry_date, j.ref, 0, j.ref, j.memo, l.v->>'account', null, round(coalesce(nullif(l.v->>'debit', '')::numeric, 0), 2), round(coalesce(nullif(l.v->>'credit', '')::numeric, 0), 2)
  from public.acc_journal j, jsonb_array_elements(j.lines) with ordinality l(v, o) where p_source = 'journal' and j.id = p_id and j.voided_at is null;
$$;

-- brings the ledger up to date with one record: nothing to do, a first entry, or a reversal and a new entry
create or replace function public.acc_post(p_client uuid, p_source text, p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare g int; want jsonb; have jsonb; cur bigint; nx bigint;
begin
  perform pg_advisory_xact_lock(hashtext(p_client::text || ':ledger'));
  for g in 1..2 loop
    select jsonb_agg(jsonb_build_array(w.entry_date, w.ref, w.ref_type, w.ref_no, w.memo, w.account, w.contact_id, w.debit::numeric(14,2), w.credit::numeric(14,2)) order by w.ord)
      into want from public.acc_source_lines(p_source, p_id) w where w.seg = g;
    select max(e.entry_no) into cur from public.acc_entries e
     where e.client_id = p_client and e.source = p_source and e.source_id = p_id and e.seg = g and e.kind = 'entry'
       and not exists (select 1 from public.acc_entries r where r.client_id = p_client and r.reverses_no = e.entry_no);
    have := null;
    if cur is not null then
      select jsonb_agg(jsonb_build_array(e.entry_date, e.ref, e.ref_type, e.ref_no, e.memo, e.account, e.contact_id, e.debit, e.credit) order by e.line_no)
        into have from public.acc_entries e where e.client_id = p_client and e.entry_no = cur;
    end if;
    continue when want is not distinct from have;
    if cur is not null then
      select coalesce(max(entry_no), 0) + 1 into nx from public.acc_entries where client_id = p_client;
      insert into public.acc_entries (client_id, entry_no, line_no, entry_date, posted_by, kind, reverses_no, source, source_id, seg, ref, ref_type, ref_no, memo, account, contact_id, debit, credit)
      select client_id, nx, line_no, entry_date, auth.uid(), 'reversal', cur, source, source_id, seg, ref, ref_type, ref_no, left('ביטול תנועה ' || cur || ' ' || memo, 200), account, contact_id, credit, debit
        from public.acc_entries where client_id = p_client and entry_no = cur;
    end if;
    if want is not null then
      select coalesce(max(entry_no), 0) + 1 into nx from public.acc_entries where client_id = p_client;
      insert into public.acc_entries (client_id, entry_no, line_no, entry_date, posted_by, kind, source, source_id, seg, ref, ref_type, ref_no, memo, account, contact_id, debit, credit)
      select p_client, nx, row_number() over (order by w.ord), w.entry_date, auth.uid(), 'entry', p_source, p_id, g, w.ref, w.ref_type, w.ref_no, w.memo, w.account, w.contact_id, w.debit, w.credit
        from public.acc_source_lines(p_source, p_id) w where w.seg = g;
    end if;
  end loop;
end $$;

create or replace function public.acc_post_row() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then perform public.acc_post(old.client_id, tg_argv[0], old.id);
  else perform public.acc_post(new.client_id, tg_argv[0], new.id); end if;
  return null;
end $$;

-- approved expenses stay; the business itself may still remove one that was not approved yet
create or replace function public.acc_expenses_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if old.status <> 'pending' then raise exception 'הוצאה שנקלטה בספרים אינה נמחקת. לביטול יש לסמן דחייה, והביטול יירשם ביומן'; end if;
    return old;
  end if;
  if new.client_id is distinct from old.client_id then raise exception 'לא ניתן להעביר הוצאה לעסק אחר'; end if;
  return new;
end $$;
drop trigger if exists acc_expenses_guard on public.acc_expenses;
create trigger acc_expenses_guard before update or delete on public.acc_expenses for each row execute function public.acc_expenses_guard();

create or replace function public.acc_contacts_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.acc_entries where contact_id = old.id) or exists (select 1 from public.acc_documents where contact_id = old.id) then
    raise exception 'יש רישומים על שם הכרטיס הזה, ולכן לא ניתן למחוק אותו'; end if;
  return old;
end $$;
drop trigger if exists acc_contacts_guard on public.acc_contacts;
create trigger acc_contacts_guard before delete on public.acc_contacts for each row execute function public.acc_contacts_guard();

/* ---------- existing records, in the order they were entered ---------- */
do $$ declare r record; begin
  for r in select * from (select client_id, 'document' src, id, created_at from public.acc_documents
                union all select client_id, 'expense', id, created_at from public.acc_expenses
                union all select client_id, 'journal', id, created_at from public.acc_journal) z order by created_at, id loop
    perform public.acc_post(r.client_id, r.src, r.id);
  end loop;
  for r in select s.client_id from public.acc_settings s loop
    if exists (
      (select entry_date, account, sum(debit - credit) from public.acc_ledger_raw(r.client_id) group by 1, 2 having sum(debit - credit) <> 0
       except select entry_date, account, sum(debit - credit) from public.acc_entries where client_id = r.client_id group by 1, 2)
      union all
      (select entry_date, account, sum(debit - credit) from public.acc_entries where client_id = r.client_id group by 1, 2 having sum(debit - credit) <> 0
       except select entry_date, account, sum(debit - credit) from public.acc_ledger_raw(r.client_id) group by 1, 2)) then
      raise exception 'היומן החדש אינו תואם לחישוב הקודם עבור עסק %', r.client_id;
    end if;
  end loop;
end $$;

create trigger acc_post_document after insert or update           on public.acc_documents for each row execute function public.acc_post_row('document');
create trigger acc_post_expense  after insert or update or delete on public.acc_expenses  for each row execute function public.acc_post_row('expense');
create trigger acc_post_journal  after insert or update           on public.acc_journal   for each row execute function public.acc_post_row('journal');

/* ---------- reading the ledger ---------- */
drop function public.acc_ledger(uuid, date, date);
drop function public.acc_ledger_raw(uuid, date, date);
create function public.acc_ledger(p_client uuid, p_from date default '1900-01-01', p_to date default '2999-12-31')
returns table (entry_no bigint, line_no int, entry_date date, posted_at timestamptz, kind text, reverses_no bigint, source text, source_id uuid, ref text, memo text, account text, debit numeric, credit numeric)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.acc_require_office();
  if not public.office_can(p_client) then raise exception 'אין גישה לתיק זה'; end if;
  return query select e.entry_no, e.line_no, e.entry_date, e.posted_at, e.kind, e.reverses_no, e.source, e.source_id, e.ref, e.memo, e.account, e.debit, e.credit
    from public.acc_entries e where e.client_id = p_client and e.entry_date between p_from and p_to order by e.entry_no, e.line_no;
end $$;

-- balance sheet accounts carry over; the result of earlier years is shown in 3100 so the balance stays balanced
create or replace function public.acc_trial_balance(p_client uuid, p_to date, p_from date default null)
returns table (account text, name text, debit numeric, credit numeric, balance numeric)
language sql stable set search_path = '' as $$
  with l as (select case when p_from is not null and x.entry_date < p_from and left(x.account, 1) not in ('1','2','3') then '3100' else x.account end as acc, x.debit as dr, x.credit as cr
               from public.acc_ledger(p_client, '1900-01-01', p_to) x)
  select l.acc, coalesce(ca.name, ga.name, 'חשבון ' || l.acc), sum(l.dr), sum(l.cr), sum(l.dr - l.cr) from l
    left join public.acc_accounts ca on ca.client_id = p_client and ca.code = l.acc
    left join public.acc_accounts ga on ga.client_id is null and ga.code = l.acc
   group by 1, 2 order by 1;
$$;

-- every account with opening balance, movement in the period and closing balance; customers and suppliers one by one.
-- used by the uniform file (B110) and by printed output 2.6. Open to the office and to the business itself.
create or replace function public.acc_period_accounts(p_client uuid, p_from date, p_to date)
returns table (key text, name text, parent text, parent_name text, contact_id uuid, opening numeric, debit numeric, credit numeric, closing numeric)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (public.office_can(p_client) or p_client in (select public.my_client_ids())) then raise exception 'אין גישה לתיק זה'; end if;
  if p_from > p_to then raise exception 'טווח התאריכים אינו תקין'; end if;
  return query
  with y as (select date_trunc('year', p_from::timestamp)::date as s),
  m as (
    select case when e.entry_date < y.s and left(e.account, 1) not in ('1','2','3') then '3100' else e.account end as acc,
           case when e.account in ('1200','2000') then e.contact_id end as cid,
           case when e.entry_date < p_from then e.debit - e.credit else 0 end as op,
           case when e.entry_date >= p_from then e.debit else 0 end as dr, case when e.entry_date >= p_from then e.credit else 0 end as cr
      from public.acc_entries e, y where e.client_id = p_client and e.entry_date <= p_to
    union all
    select distinct '1200', d.contact_id, 0::numeric, 0::numeric, 0::numeric from public.acc_documents d
     where d.client_id = p_client and d.doc_type <> 'quote' and d.doc_date between p_from and p_to
  ), t as (select m.acc, m.cid, sum(m.op) op, sum(m.dr) dr, sum(m.cr) cr from m group by 1, 2)
  select t.acc || case when t.acc in ('1200','2000') then '-' || coalesce(c.code, 0) else '' end,
         case when t.acc in ('1200','2000') then coalesce(c.name, case t.acc when '1200' then 'לקוחות מזדמנים' else 'ספקים מזדמנים' end) else coalesce(ca.name, ga.name, 'חשבון ' || t.acc) end,
         t.acc, coalesce(ca.name, ga.name, 'חשבון ' || t.acc), t.cid, t.op, t.dr, t.cr, t.op + t.dr - t.cr
    from t left join public.acc_contacts c on c.id = t.cid
    left join public.acc_accounts ca on ca.client_id = p_client and ca.code = t.acc
    left join public.acc_accounts ga on ga.client_id is null and ga.code = t.acc
   order by t.acc, coalesce(c.code, 0);
end $$;

-- void a manual entry, or replace it with a corrected one, in one step
create or replace function public.acc_journal_fix(p_id uuid, p_row jsonb default null) returns uuid
language plpgsql set search_path = '' as $$
declare j public.acc_journal; n uuid;
begin
  update public.acc_journal set voided_at = now() where id = p_id and voided_at is null returning * into j;
  if not found then raise exception 'הפקודה לא נמצאה או שכבר בוטלה'; end if;
  if p_row is not null then
    insert into public.acc_journal (client_id, entry_date, ref, memo, lines, replaces_id)
    values (j.client_id, (p_row->>'entry_date')::date, coalesce(p_row->>'ref', ''), coalesce(p_row->>'memo', ''), p_row->'lines', p_id) returning id into n;
  end if;
  return n;
end $$;

/* ---------- 3. original / copy ---------- */
alter table public.acc_documents add column if not exists original_printed_at timestamptz;
alter table public.acc_documents disable trigger user;
update public.acc_documents set original_printed_at = created_at where original_printed_at is null;  -- until now every print said "original"
alter table public.acc_documents enable trigger user;

create or replace function public.acc_documents_before_update() returns trigger
language plpgsql set search_path = 'public' as $$
declare free text[] := array['allocation_number','status','cancelled_at','pdf_path','original_printed_at'];
begin
  if (to_jsonb(new) - free) is distinct from (to_jsonb(old) - free) then
    raise exception 'מסמך שהופק אינו ניתן לשינוי. לתיקון יש להפיק חשבונית זיכוי';
  end if;
  if old.original_printed_at is not null then new.original_printed_at := old.original_printed_at;
  elsif new.original_printed_at is not null then new.original_printed_at := now(); end if;
  if new.status is distinct from old.status then
    if not (old.status = 'issued' and new.status = 'cancelled' and old.doc_type in ('quote','payment_request')) then
      raise exception 'ניתן לבטל רק הצעת מחיר או דרישת תשלום';
    end if;
    new.cancelled_at := now();
  else new.cancelled_at := old.cancelled_at;
  end if;
  return new;
end $$;

-- 'original' once per document, 'copy' from then on
create or replace function public.acc_doc_print(p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare c uuid;
begin
  select client_id into c from public.acc_documents where id = p_id;
  if c is null or not (public.office_can(c) or c in (select public.my_client_ids())) then raise exception 'המסמך לא נמצא'; end if;
  update public.acc_documents set original_printed_at = now() where id = p_id and original_printed_at is null;
  return case when found then 'original' else 'copy' end;
end $$;

/* ---------- 4. unit and cheque details on new documents ---------- */
create or replace function public.acc_documents_fields() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.original_printed_at := null;
  select coalesce(jsonb_agg(v || jsonb_build_object('unit', coalesce(nullif(trim(v->>'unit'), ''), 'יחידה')) order by o), '[]'::jsonb)
    into new.lines from jsonb_array_elements(new.lines) with ordinality t(v, o);
  if exists (select 1 from jsonb_array_elements(new.payments) p where p->>'method' = 'check'
              and (coalesce(p->>'bank', '') !~ '^\d{1,10}$' or coalesce(p->>'branch', '') !~ '^\d{1,10}$' or coalesce(p->>'account', '') !~ '^\d{1,15}$' or coalesce(p->>'ref', '') !~ '^\d{1,10}$')) then
    raise exception 'בתשלום בצ׳ק יש למלא בנק, סניף, חשבון ומספר צ׳ק, בספרות בלבד';
  end if;
  return new;
end $$;
drop trigger if exists acc_documents_fields on public.acc_documents;
create trigger acc_documents_fields before insert on public.acc_documents for each row execute function public.acc_documents_fields();

/* ---------- permissions ---------- */
revoke execute on function public.acc_contacts_code(), public.acc_entries_immutable(), public.acc_journal_guard(), public.acc_source_lines(text, uuid), public.acc_post(uuid, text, uuid),
  public.acc_post_row(), public.acc_expenses_guard(), public.acc_contacts_guard(), public.acc_documents_fields(),
  public.acc_ledger(uuid, date, date), public.acc_period_accounts(uuid, date, date), public.acc_journal_fix(uuid, jsonb), public.acc_doc_print(uuid) from public, anon, authenticated;
grant execute on function public.acc_ledger(uuid, date, date), public.acc_period_accounts(uuid, date, date), public.acc_journal_fix(uuid, jsonb), public.acc_doc_print(uuid) to authenticated;


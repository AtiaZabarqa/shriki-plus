-- תרומות ישראל, part 2: cancelling a donation receipt (full, or partial for a refund); reported to the Tax Authority as type 410.

alter table public.acc_documents drop constraint acc_documents_doc_type_check;
alter table public.acc_documents add constraint acc_documents_doc_type_check
  check (doc_type = any (array['invoice','invoice_receipt','receipt','payment_request','credit','quote','donation','donation_cancel']));

CREATE OR REPLACE FUNCTION public.acc_doc_label(t text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select case t when 'invoice' then 'חשבונית מס' when 'invoice_receipt' then 'חשבונית מס/קבלה' when 'receipt' then 'קבלה'
    when 'payment_request' then 'דרישת תשלום' when 'credit' then 'חשבונית זיכוי' when 'quote' then 'הצעת מחיר' when 'donation' then 'קבלה על תרומה' when 'donation_cancel' then 'ביטול קבלה על תרומה' else t end;
$function$
;

CREATE OR REPLACE FUNCTION public.acc_documents_before_insert()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare base_doc public.acc_documents; s public.acc_settings; dealer boolean; start_no int; base numeric; l jsonb; r numeric;
begin
  select * into s from public.acc_settings where client_id = new.client_id;
  if not found then raise exception 'לא הוגדרו פרטי עסק ללקוח זה'; end if;
  if not public.is_admin() and not s.client_can_issue then raise exception 'הפקת מסמכים אינה פעילה לעסק זה'; end if;
  dealer := s.entity_type in ('murshe','company','partnership');
  if (s.entity_type = 'patur' and new.doc_type not in ('receipt','payment_request','quote'))
     or (s.entity_type = 'amuta' and new.doc_type not in ('donation','donation_cancel','receipt','payment_request','quote'))
     or (dealer and new.doc_type in ('donation','donation_cancel')) then
    raise exception 'סוג המסמך אינו מותר לסוג העסק';
  end if;
  if coalesce(trim(new.customer->>'name'),'') = '' then raise exception 'חסר שם לקוח'; end if;
  if new.doc_type = 'credit' and not exists (select 1 from public.acc_documents d where d.id = new.linked_doc_id and d.client_id = new.client_id and d.doc_type in ('invoice','invoice_receipt') and d.status = 'issued') then
    raise exception 'חשבונית זיכוי חייבת להתייחס לחשבונית שהופקה';
  end if;
  -- a cancellation points at an issued donation receipt of the same charity, keeps its date (tax year)
  -- and may not exceed what is left of it
  if new.doc_type = 'donation_cancel' then
    select * into base_doc from public.acc_documents d where d.id = new.linked_doc_id and d.client_id = new.client_id and d.doc_type = 'donation' and d.status = 'issued';
    if not found then raise exception 'ביטול חייב להתייחס לקבלה על תרומה שהופקה'; end if;
    new.doc_date := base_doc.doc_date;
    new.customer := base_doc.customer; new.contact_id := base_doc.contact_id;
    if jsonb_array_length(new.payments) <> 1 then raise exception 'בביטול מזינים שורת החזר אחת: הסכום ואמצעי ההחזר'; end if;
    new.lines := jsonb_build_array(jsonb_build_object('description', 'ביטול קבלה על תרומה מס׳ ' || base_doc.number, 'unit', 'יחידה', 'qty', 1,
                   'price', (new.payments->0->>'amount')::numeric));
    if (new.payments->0->>'amount')::numeric > base_doc.total - coalesce((select sum(x.total) from public.acc_documents x
          where x.linked_doc_id = base_doc.id and x.doc_type = 'donation_cancel' and x.status = 'issued'), 0) + 0.005 then
      raise exception 'סכום הביטול גבוה מהיתרה של הקבלה';
    end if;
  end if;
  if new.linked_doc_id is not null and not exists (select 1 from public.acc_documents d where d.id = new.linked_doc_id and d.client_id = new.client_id) then
    raise exception 'מסמך מקושר לא נמצא';
  end if;
  if exists (select 1 from jsonb_array_elements(new.payments) p where (p->>'amount')::numeric <= 0 or coalesce(p->>'method','') not in ('cash','transfer','check','credit','bit','other')) then
    raise exception 'פרטי תשלום לא תקינים';
  end if;
  new.paid_total := coalesce((select round(sum((p->>'amount')::numeric),2) from jsonb_array_elements(new.payments) p),0);
  if new.doc_type not in ('invoice_receipt','receipt','donation','donation_cancel') then new.payments := '[]'::jsonb; new.paid_total := 0; end if;

  if new.doc_type = 'receipt' and dealer then
    new.lines := '[]'::jsonb; new.discount := 0; new.vat_mode := 'exempt'; new.vat_rate := 0;
    new.gross := new.paid_total; new.net := new.paid_total; new.vat := 0; new.total := new.paid_total;
  else
    if jsonb_array_length(new.lines) = 0 then raise exception 'יש להזין לפחות שורה אחת'; end if;
    for l in select * from jsonb_array_elements(new.lines) loop
      if coalesce(trim(l->>'description'),'') = '' or (l->>'qty')::numeric is null or (l->>'price')::numeric is null then
        raise exception 'שורת פריט לא תקינה';
      end if;
    end loop;
    new.gross := round(coalesce((select sum((x->>'qty')::numeric * (x->>'price')::numeric) from jsonb_array_elements(new.lines) x),0),2);
    base := round(new.gross - coalesce(new.discount,0),2);
    if not dealer or new.doc_type in ('donation','donation_cancel') then new.vat_mode := 'exempt'; end if;
    if new.vat_mode = 'exempt' then
      new.vat_rate := 0; new.net := base; new.vat := 0; new.total := base;
    else
      new.vat_rate := s.vat_rate; r := s.vat_rate / 100;
      if new.vat_mode = 'excl' then new.net := base; new.vat := round(base * r,2); new.total := new.net + new.vat;
      else new.total := base; new.net := round(base / (1 + r),2); new.vat := new.total - new.net; end if;
    end if;
  end if;
  if new.total <= 0 then raise exception 'סכום המסמך חייב להיות חיובי'; end if;
  if new.doc_type in ('invoice_receipt','donation','donation_cancel') or (new.doc_type = 'receipt' and not dealer) then
    if abs(new.paid_total - new.total) > 0.01 then raise exception 'סכום התקבולים (%) אינו שווה לסכום המסמך (%)', new.paid_total, new.total; end if;
  end if;

  perform pg_advisory_xact_lock(hashtext(new.client_id::text || ':' || new.doc_type));
  start_no := coalesce((s.doc_starts->>new.doc_type)::int,
    case new.doc_type when 'invoice' then 1001 when 'invoice_receipt' then 20001 when 'receipt' then 30001 when 'payment_request' then 40001
                      when 'credit' then 50001 when 'quote' then 60001 when 'donation_cancel' then 80001 else 70001 end);
  select coalesce(max(number)+1, start_no) into new.number from public.acc_documents where client_id = new.client_id and doc_type = new.doc_type;
  new.status := 'issued'; new.cancelled_at := null; new.created_by := auth.uid(); new.created_at := now();
  new.customer := jsonb_build_object('name',trim(new.customer->>'name'),'tax_id',coalesce(new.customer->>'tax_id',''),'address',coalesce(new.customer->>'address',''),
                  'email',coalesce(new.customer->>'email',''),'phone',coalesce(new.customer->>'phone',''),'is_vat_dealer',coalesce((new.customer->>'is_vat_dealer')::boolean,false));
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.acc_source_lines(p_source text, p_id uuid)
 RETURNS TABLE(seg integer, ord integer, entry_date date, ref text, ref_type integer, ref_no text, memo text, account text, contact_id uuid, debit numeric, credit numeric)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
with d as (
  select x.*, public.acc_doc_label(x.doc_type) || ' ' || x.number as dref, coalesce(x.customer->>'name', '') as cname,
         coalesce(x.issuer->>'entity_type', s.entity_type) as ent,
         case x.doc_type when 'invoice' then 305 when 'invoice_receipt' then 320 when 'credit' then 330 when 'receipt' then 400 when 'donation' then 405 else 0 end as code
    from public.acc_documents x join public.acc_settings s on s.client_id = x.client_id
   where p_source = 'document' and x.id = p_id and x.status = 'issued' and x.doc_type in ('invoice','invoice_receipt','credit','receipt','donation','donation_cancel')
), dl as (
  select t.n, d.doc_date, d.dref, d.code, d.number, d.cname, t.acc, case when t.acc = '1200' then d.contact_id end as contact, t.dr, t.cr
    from d cross join lateral (
      select 100 + p.o::int as n, case when p.v->>'method' = 'cash' then '1000' else '1100' end as acc, (p.v->>'amount')::numeric as dr, 0::numeric as cr
        from jsonb_array_elements(d.payments) with ordinality p(v, o) where d.doc_type <> 'donation_cancel'
      union all select 110 + p.o::int, case when p.v->>'method' = 'cash' then '1000' else '1100' end, 0, (p.v->>'amount')::numeric
        from jsonb_array_elements(d.payments) with ordinality p(v, o) where d.doc_type = 'donation_cancel'
      union all select 308, '4200', d.total, 0 where d.doc_type = 'donation_cancel'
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
    from public.acc_expenses x where p_source = 'expense' and x.id = p_id and x.status = 'approved' and x.total > 0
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
$function$
;

CREATE OR REPLACE FUNCTION public.acc_office_overview_raw(p_year integer DEFAULT (EXTRACT(year FROM CURRENT_DATE))::integer)
 RETURNS TABLE(client_id uuid, business_name text, contact_name text, entity_type text, bookkeeping text, client_status text, has_login boolean, self_signup boolean, new_connection boolean, revenue_ytd numeric, expenses_ytd numeric, docs_this_month bigint, pending_expenses bigint, missing_allocation bigint, open_filings bigint, overdue_filings bigint, next_due date)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select c.id, coalesce(nullif(s.legal_name,''), nullif(c.business_name,''), c.full_name), c.full_name, s.entity_type, s.bookkeeping, c.status, c.user_id is not null,
    c.self_signup, c.office_accepted_at is null,
    (select coalesce(sum(case when d.doc_type = 'credit' then -d.net when d.doc_type in ('invoice','invoice_receipt') then d.net
                              when d.doc_type in ('receipt','donation') and s.entity_type in ('patur','amuta') then d.total when d.doc_type = 'donation_cancel' then -d.total else 0 end),0)
       from public.acc_documents d where d.client_id = c.id and d.status = 'issued' and extract(year from d.doc_date) = p_year),
    (select coalesce(sum(e.cost),0) from public.acc_expenses e where e.client_id = c.id and e.status = 'approved' and left(e.category,2) <> '15' and extract(year from e.exp_date) = p_year),
    (select count(*) from public.acc_documents d where d.client_id = c.id and date_trunc('month', d.doc_date) = date_trunc('month', current_date)),
    (select count(*) from public.acc_expenses e where e.client_id = c.id and e.status = 'pending'),
    (select count(*) from public.acc_documents d where d.client_id = c.id and d.status = 'issued' and d.doc_type in ('invoice','invoice_receipt')
        and d.allocation_number = '' and coalesce((d.customer->>'is_vat_dealer')::boolean,false) and d.net > s.alloc_min),
    (select count(*) from public.acc_filings f where f.client_id = c.id and f.status in ('open','prepared')),
    (select count(*) from public.acc_filings f where f.client_id = c.id and f.status in ('open','prepared') and f.due_date < current_date),
    (select min(f.due_date) from public.acc_filings f where f.client_id = c.id and f.status in ('open','prepared'))
  from public.clients c join public.acc_settings s on s.client_id = c.id
  where (select public.is_admin()) and c.office_access or c.user_id = auth.uid()
  order by 2;
$function$
;

CREATE OR REPLACE FUNCTION public.acc_vat_report_raw(p_client uuid, p_from date, p_to date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
declare s public.acc_settings; taxable numeric; exempt numeric; outv numeric; ineq numeric; inoth numeric; turnover numeric; missing int; pend int;
begin
  select * into s from public.acc_settings where client_id = p_client;
  if not found then return null; end if;
  select coalesce(sum(case when doc_type = 'credit' then -net else net end) filter (where vat <> 0),0),
         coalesce(sum(case when doc_type = 'credit' then -net else net end) filter (where vat = 0),0),
         coalesce(sum(case when doc_type = 'credit' then -vat else vat end),0),
         count(*) filter (where doc_type <> 'credit' and allocation_number = '' and coalesce((customer->>'is_vat_dealer')::boolean,false) and net > s.alloc_min)
    into taxable, exempt, outv, missing
    from public.acc_documents where client_id = p_client and status = 'issued' and doc_type in ('invoice','invoice_receipt','credit') and doc_date between p_from and p_to;
  select coalesce(sum(vat_deductible) filter (where status = 'approved' and left(category,2) = '15'),0), coalesce(sum(vat_deductible) filter (where status = 'approved' and left(category,2) <> '15'),0),
         count(*) filter (where status = 'pending')
    into ineq, inoth, pend
    from public.acc_expenses where client_id = p_client and status <> 'rejected' and exp_date between p_from and p_to;
  select coalesce(sum(case when doc_type = 'credit' then -net when doc_type in ('invoice','invoice_receipt') then net
                           when doc_type in ('receipt','donation') and s.entity_type in ('patur','amuta') then total when doc_type = 'donation_cancel' then -total else 0 end),0)
    into turnover
    from public.acc_documents where client_id = p_client and status = 'issued' and doc_date between p_from and p_to;
  return jsonb_build_object(
    'period_from', p_from, 'period_to', p_to, 'entity_type', s.entity_type, 'vat_rate', s.vat_rate,
    'taxable_sales', taxable, 'exempt_sales', exempt, 'output_vat', outv,
    'input_vat_equipment', ineq, 'input_vat_other', inoth, 'vat_payable', outv - ineq - inoth,
    'turnover', turnover, 'income_tax_adv_pct', s.income_tax_adv_pct, 'income_tax_advance', round(turnover * s.income_tax_adv_pct / 100, 0),
    'missing_allocation', missing, 'pending_expenses', pend);
end $function$
;

-- Structure of the live database, without any data.
set check_function_bodies=off;
create table public.acc_accounts (id uuid default gen_random_uuid() not null, client_id uuid, code text not null, name text not null, is_expense_category boolean default false not null, vat_pct numeric(6,2) default 100 not null, no_vat boolean default false not null, is_equipment boolean default false not null, sort integer default 100 not null);
create table public.acc_contacts (id uuid default gen_random_uuid() not null, client_id uuid not null, kind text not null, name text not null, tax_id text default ''::text not null, email text default ''::text not null, phone text default ''::text not null, address text default ''::text not null, is_vat_dealer boolean default false not null, no_vat boolean default false not null, created_at timestamp with time zone default now() not null);
create table public.acc_documents (id uuid default gen_random_uuid() not null, client_id uuid not null, doc_type text not null, number integer, doc_date date default CURRENT_DATE not null, due_date date, contact_id uuid, customer jsonb default '{}'::jsonb not null, lines jsonb default '[]'::jsonb not null, discount numeric(14,2) default 0 not null, vat_mode text default 'excl'::text not null, vat_rate numeric(5,2) default 0 not null, gross numeric(14,2) default 0 not null, net numeric(14,2) default 0 not null, vat numeric(14,2) default 0 not null, total numeric(14,2) default 0 not null, payments jsonb default '[]'::jsonb not null, paid_total numeric(14,2) default 0 not null, allocation_number text default ''::text not null, notes text default ''::text not null, linked_doc_id uuid, status text default 'issued'::text not null, pdf_path text, created_by uuid default auth.uid(), created_at timestamp with time zone default now() not null, cancelled_at timestamp with time zone, issuer jsonb);
create table public.acc_expenses (id uuid default gen_random_uuid() not null, client_id uuid not null, exp_date date default CURRENT_DATE not null, supplier_name text default ''::text not null, contact_id uuid, category text default '6990'::text not null, total numeric(14,2) default 0 not null, vat_rate numeric(5,2), vat_recognition_pct numeric(6,2) default 100 not null, no_vat boolean default false not null, vat_full numeric(14,2) default 0 not null, vat_deductible numeric(14,2) default 0 not null, cost numeric(14,2) default 0 not null, ref_number text default ''::text not null, allocation_number text default ''::text not null, paid boolean default true not null, pay_method text default 'transfer'::text not null, pay_date date, notes text default ''::text not null, file_path text, status text default 'pending'::text not null, review_note text default ''::text not null, uploaded_by uuid default auth.uid(), uploaded_by_role text default 'client'::text not null, created_at timestamp with time zone default now() not null, updated_at timestamp with time zone default now() not null);
create table public.acc_filings (id uuid default gen_random_uuid() not null, client_id uuid not null, kind text not null, period_start date not null, period_end date not null, due_date date not null, amount numeric(14,2), status text default 'open'::text not null, filed_at timestamp with time zone, reference text default ''::text not null, notes text default ''::text not null, updated_at timestamp with time zone default now() not null);
create table public.acc_journal (id uuid default gen_random_uuid() not null, client_id uuid not null, entry_date date not null, ref text default ''::text not null, memo text default ''::text not null, lines jsonb not null, created_by uuid default auth.uid(), created_at timestamp with time zone default now() not null);
create table public.acc_payroll (id uuid default gen_random_uuid() not null, client_id uuid not null, period date not null, employees integer default 0 not null, gross_wages numeric(14,2) default 0 not null, income_tax_withheld numeric(14,2) default 0 not null, ni_employee numeric(14,2) default 0 not null, ni_employer numeric(14,2) default 0 not null, health_tax numeric(14,2) default 0 not null, notes text default ''::text not null, created_at timestamp with time zone default now() not null);
create table public.acc_settings (client_id uuid not null, entity_type text default 'murshe'::text not null, legal_name text default ''::text not null, tax_id text default ''::text not null, address text default ''::text not null, phone text default ''::text not null, email text default ''::text not null, website text default ''::text not null, vat_rate numeric(5,2) default 18 not null, vat_period text default 'bimonthly'::text not null, bookkeeping text default 'single'::text not null, income_tax_adv_pct numeric(6,3) default 0 not null, ni_adv_monthly numeric(14,2) default 0 not null, withholding_file text default ''::text not null, withholding_period text default 'none'::text not null, patur_ceiling numeric(14,2) default 122833 not null, alloc_min numeric(14,2) default 5000 not null, sec46_number text default ''::text not null, bank_details text default ''::text not null, doc_footer text default ''::text not null, logo_path text, doc_starts jsonb default '{}'::jsonb not null, client_can_issue boolean default true not null, created_at timestamp with time zone default now() not null, updated_at timestamp with time zone default now() not null);
create table public.ar_attachments (id uuid default gen_random_uuid() not null, client_id uuid not null, year integer not null, kind text default 'other'::text not null, name text not null, path text not null, size bigint, mime text, created_at timestamp with time zone default now() not null);
create table public.ar_children (id uuid default gen_random_uuid() not null, client_id uuid not null, name text default ''::text not null, tz text default ''::text not null, birth_date date, created_at timestamp with time zone default now() not null);
create table public.ar_client_files (id uuid default gen_random_uuid() not null, submission_id uuid, client_id uuid not null, year integer not null, section text not null, owner text default 'self'::text not null, file_path text not null, file_name text default ''::text not null, mime text, size bigint, meta jsonb default '{}'::jsonb not null, expense_id uuid, created_at timestamp with time zone default now() not null);
create table public.ar_client_submissions (id uuid default gen_random_uuid() not null, client_id uuid not null, year integer not null, payload jsonb default '{}'::jsonb not null, files_count integer default 0 not null, status text default 'new'::text not null, created_at timestamp with time zone default now() not null, reviewed_at timestamp with time zone, reviewed_by uuid, synced_at timestamp with time zone, sync_log jsonb);
create table public.ar_client_tax (client_id uuid not null, num integer, tz text default ''::text not null, entity_type text default 'murshe'::text not null, gender text default 'm'::text not null, birth_date date, marital text default 'single'::text not null, spouse_name text default ''::text not null, spouse_tz text default ''::text not null, spouse_gender text default 'f'::text not null, spouse_birth date, street text default ''::text not null, city text default ''::text not null, zip text default ''::text not null, file_no text default ''::text not null, tax_file text default ''::text not null, bank text default ''::text not null, branch text default ''::text not null, account text default ''::text not null, account_owner text default ''::text not null, frozen boolean default false not null, notes text default ''::text not null, created_at timestamp with time zone default now() not null, updated_at timestamp with time zone default now() not null, tax_office text default ''::text not null, biz_name text default ''::text not null);
create table public.ar_params (year integer not null, data jsonb default '{}'::jsonb not null, verified boolean default false not null, updated_at timestamp with time zone default now() not null, updated_by uuid default auth.uid(), sources jsonb default '{}'::jsonb not null);
create table public.ar_settings (key text not null, value jsonb default '{}'::jsonb not null, updated_at timestamp with time zone default now() not null, updated_by uuid default auth.uid());
create table public.ar_upload_links (token text default replace(((gen_random_uuid())::text || (gen_random_uuid())::text), '-'::text, ''::text) not null, client_id uuid not null, year integer not null, expires_at timestamp with time zone default (now() + '180 days'::interval) not null, revoked boolean default false not null, last_used_at timestamp with time zone, created_at timestamp with time zone default now() not null, created_by uuid default auth.uid());
create table public.ar_year_history (id bigint generated always as identity not null, year_id uuid not null, client_id uuid not null, year integer not null, version integer not null, action text not null, status text, locked boolean, data jsonb not null, changed_at timestamp with time zone default now() not null, changed_by uuid default auth.uid());
create table public.ar_years (id uuid default gen_random_uuid() not null, client_id uuid not null, year integer not null, status text default 'open'::text not null, filed_at date, locked boolean default false not null, data jsonb default '{}'::jsonb not null, summary jsonb default '{}'::jsonb not null, rolled_from integer, version integer default 1 not null, created_at timestamp with time zone default now() not null, updated_at timestamp with time zone default now() not null, updated_by uuid default auth.uid(), schema_version integer default 1 not null);
create table public.audit_logs (id bigint generated always as identity not null, at timestamp with time zone default now() not null, actor_id uuid, actor_role text, action text not null, entity text not null, entity_id text, client_id uuid, changes jsonb, ip text);
create table public.billing_charges (id uuid default gen_random_uuid() not null, client_id uuid not null, period date not null, kind text default 'monthly'::text not null, description text default ''::text not null, amount numeric(12,2) not null, due_date date not null, canceled boolean default false not null, created_at timestamp with time zone default now() not null);
create table public.billing_clients (client_id uuid not null, plan_id uuid, price_override numeric(12,2), pay_method text default 'transfer'::text not null, charge_day integer default 1 not null, start_date date default (date_trunc('month'::text, now()))::date not null, end_date date, status text default 'active'::text not null, notes text default ''::text not null, updated_at timestamp with time zone default now() not null);
create table public.billing_payments (id uuid default gen_random_uuid() not null, client_id uuid not null, paid_at date default CURRENT_DATE not null, amount numeric(12,2) not null, method text default 'transfer'::text not null, reference text default ''::text not null, receipt_no text default ''::text not null, notes text default ''::text not null, created_at timestamp with time zone default now() not null, created_by uuid default auth.uid());
create table public.billing_plans (id uuid default gen_random_uuid() not null, name text not null, monthly_price numeric(12,2) default 0 not null, price_includes_vat boolean default false not null, description text default ''::text not null, active boolean default true not null, sort integer default 0 not null, created_at timestamp with time zone default now() not null);
create table public.clients (id uuid default gen_random_uuid() not null, user_id uuid, full_name text default ''::text not null, business_name text default ''::text not null, business_type text default ''::text not null, business_id text, email text, phone text default ''::text not null, address text default ''::text not null, status text default 'active'::text not null, notes text, invited_at timestamp with time zone, created_at timestamp with time zone default now() not null, updated_at timestamp with time zone default now() not null, self_signup boolean default false not null, office_access boolean default true not null, office_access_at timestamp with time zone default now(), office_accepted_at timestamp with time zone default now());
create table public.debt_installment_requests (id uuid default gen_random_uuid() not null, client_id uuid not null, sign_request_id uuid, request_date date default CURRENT_DATE not null, status text default 'draft'::text not null, applicant_name text default ''::text not null, home_address text default ''::text not null, business_address text default ''::text not null, phone_home text default ''::text not null, phone_business text default ''::text not null, mobile text default ''::text not null, vat_file text default ''::text not null, business_activity text default ''::text not null, installments integer, periodic_months text[] default '{}'::text[] not null, periodic_sum numeric(12,2), amended_months text[] default '{}'::text[] not null, amended_sum numeric(12,2), income_tax_sum numeric(12,2), bounced_months text[] default '{}'::text[] not null, bounced_sum numeric(12,2), penalties_sum numeric(12,2), total_debt numeric(12,2) generated always as (((((COALESCE(periodic_sum, (0)::numeric) + COALESCE(amended_sum, (0)::numeric)) + COALESCE(income_tax_sum, (0)::numeric)) + COALESCE(bounced_sum, (0)::numeric)) + COALESCE(penalties_sum, (0)::numeric))) stored, reasons text[] default '{}'::text[] not null, extra_docs text default ''::text not null, committee_decision text default ''::text not null, committee_members text[] default '{}'::text[] not null, committee_date date, form_data jsonb default '{}'::jsonb not null, created_by uuid default auth.uid(), created_at timestamp with time zone default now() not null, updated_at timestamp with time zone default now() not null);
create table public.doc_dues (id uuid default gen_random_uuid() not null, client_id uuid not null, period date not null, plan_name text not null, extra_docs integer default 0 not null, amount numeric(10,2) not null, pay_by date not null, status text default 'open'::text not null, settled_at timestamp with time zone, method text, pay_link_id uuid, created_at timestamp with time zone default now() not null);
create table public.doc_plans (id uuid default gen_random_uuid() not null, name text not null, monthly_price numeric(10,2) not null, doc_limit integer, extra_price numeric(10,2) default 0 not null, features text default ''::text not null, active boolean default true not null, sort integer default 0 not null, created_at timestamp with time zone default now() not null);
create table public.doc_subscriptions (client_id uuid not null, plan_id uuid, included boolean default false not null, start_date date, requested_plan_id uuid, requested_at timestamp with time zone, updated_at timestamp with time zone default now() not null);
create table public.office_fee_plans (client_id uuid not null, monthly numeric(12,2) default 0 not null, active boolean default true not null, note text, updated_at timestamp with time zone default now() not null);
create table public.office_fees (id uuid default gen_random_uuid() not null, client_id uuid not null, kind text not null, entry_date date default CURRENT_DATE not null, period text, amount numeric(12,2) not null, method text, note text, created_at timestamp with time zone default now() not null, created_by uuid default auth.uid(), ext_ref text);
create table public.office_pay_links (id uuid default gen_random_uuid() not null, client_id uuid not null, description text default 'תשלום יתרת שכר טרחה'::text not null, amount numeric(12,2) not null, max_payments integer default 1 not null, token uuid default gen_random_uuid() not null, status text default 'open'::text not null, sumit_customer_id bigint, sumit_payment_id bigint, document_id bigint, document_url text, card_last4 text, payer_email text, paid_at timestamp with time zone, last_error text, created_at timestamp with time zone default now() not null, created_by uuid default auth.uid(), last_reminder_at timestamp with time zone, reminder_count integer default 0 not null);
create table public.office_settings (key text not null, value text not null, updated_at timestamp with time zone default now() not null);
create table public.office_standing_orders (id uuid default gen_random_uuid() not null, client_id uuid not null, description text default 'שכר טרחה חודשי'::text not null, amount numeric(12,2) not null, charge_day integer not null, start_date date not null, months integer, status text default 'pending_card'::text not null, enroll_token uuid default gen_random_uuid() not null, payer_email text, sumit_customer_id bigint, sumit_item_id bigint, sumit_status integer, card_last4 text, next_date date, last_charge_date date, last_error text, enrolled_at timestamp with time zone, cancelled_at timestamp with time zone, synced_at timestamp with time zone, created_at timestamp with time zone default now() not null, created_by uuid default auth.uid());
create table public.office_sumit_payments (sumit_payment_id bigint not null, standing_order_id uuid, client_id uuid, paid_at date, amount numeric(12,2), valid boolean, status text, status_description text, auth_number text, document_id bigint, raw jsonb, synced_at timestamp with time zone default now() not null);
create table public.profiles (id uuid not null, email text, full_name text default ''::text not null, role text default 'client'::text not null, created_at timestamp with time zone default now() not null);
create table public.sign_requests (id uuid default gen_random_uuid() not null, token text default (replace((gen_random_uuid())::text, '-'::text, ''::text) || replace((gen_random_uuid())::text, '-'::text, ''::text)) not null, doc_no text default ('AS-'::text || upper(substr(replace((gen_random_uuid())::text, '-'::text, ''::text), 1, 8))) not null, client_id uuid not null, doc_type text not null, title text default ''::text not null, payload jsonb default '{}'::jsonb not null, status text default 'open'::text not null, signer jsonb, signed_at timestamp with time zone, signer_ip text, signer_ua text, doc_hash text, pdf_sha256 text, pdf_path text, viewed_at timestamp with time zone, expires_at timestamp with time zone default (now() + '60 days'::interval) not null, created_at timestamp with time zone default now() not null, created_by uuid default auth.uid(), source_path text);
CREATE OR REPLACE FUNCTION public.acc_accept_connection(p_client uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not public.office_can(p_client) then raise exception 'אין הרשאה'; end if;
  update public.clients set office_accepted_at = now() where id = p_client;
end $function$
;
CREATE OR REPLACE FUNCTION public.acc_client_created()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare e text := public.acc_entity_from_label(coalesce(new.business_type,''));
begin
  insert into public.acc_settings(client_id, entity_type, legal_name, tax_id, address, phone, email, bookkeeping, vat_rate, vat_period)
  values (new.id, e, coalesce(nullif(new.business_name,''), new.full_name, ''), coalesce(new.business_id,''), coalesce(new.address,''),
          coalesce(new.phone,''), coalesce(new.email,''),
          case when e in ('company','amuta') then 'double' else 'single' end,
          case when e in ('patur','amuta') then 0 else 18 end,
          case when e in ('patur','amuta') then 'none' else 'bimonthly' end)
  on conflict (client_id) do nothing;
  return new;
end $function$
;
CREATE OR REPLACE FUNCTION public.acc_doc_label(t text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select case t when 'invoice' then 'חשבונית מס' when 'invoice_receipt' then 'חשבונית מס/קבלה' when 'receipt' then 'קבלה'
    when 'payment_request' then 'דרישת תשלום' when 'credit' then 'חשבונית זיכוי' when 'quote' then 'הצעת מחיר' when 'donation' then 'קבלה על תרומה' else t end;
$function$
;
CREATE OR REPLACE FUNCTION public.acc_documents_before_insert()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare s public.acc_settings; dealer boolean; start_no int; base numeric; l jsonb; r numeric;
begin
  select * into s from public.acc_settings where client_id = new.client_id;
  if not found then raise exception 'לא הוגדרו פרטי עסק ללקוח זה'; end if;
  if not public.is_admin() and not s.client_can_issue then raise exception 'הפקת מסמכים אינה פעילה לעסק זה'; end if;
  dealer := s.entity_type in ('murshe','company','partnership');
  if (s.entity_type = 'patur' and new.doc_type not in ('receipt','payment_request','quote'))
     or (s.entity_type = 'amuta' and new.doc_type not in ('donation','receipt','payment_request','quote'))
     or (dealer and new.doc_type = 'donation') then
    raise exception 'סוג המסמך אינו מותר לסוג העסק';
  end if;
  if coalesce(trim(new.customer->>'name'),'') = '' then raise exception 'חסר שם לקוח'; end if;
  if new.doc_type = 'credit' and not exists (select 1 from public.acc_documents d where d.id = new.linked_doc_id and d.client_id = new.client_id and d.doc_type in ('invoice','invoice_receipt') and d.status = 'issued') then
    raise exception 'חשבונית זיכוי חייבת להתייחס לחשבונית שהופקה';
  end if;
  if new.linked_doc_id is not null and not exists (select 1 from public.acc_documents d where d.id = new.linked_doc_id and d.client_id = new.client_id) then
    raise exception 'מסמך מקושר לא נמצא';
  end if;
  if exists (select 1 from jsonb_array_elements(new.payments) p where (p->>'amount')::numeric <= 0 or coalesce(p->>'method','') not in ('cash','transfer','check','credit','bit','other')) then
    raise exception 'פרטי תשלום לא תקינים';
  end if;
  new.paid_total := coalesce((select round(sum((p->>'amount')::numeric),2) from jsonb_array_elements(new.payments) p),0);
  if new.doc_type not in ('invoice_receipt','receipt','donation') then new.payments := '[]'::jsonb; new.paid_total := 0; end if;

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
    if not dealer or new.doc_type = 'donation' then new.vat_mode := 'exempt'; end if;
    if new.vat_mode = 'exempt' then
      new.vat_rate := 0; new.net := base; new.vat := 0; new.total := base;
    else
      new.vat_rate := s.vat_rate; r := s.vat_rate / 100;
      if new.vat_mode = 'excl' then new.net := base; new.vat := round(base * r,2); new.total := new.net + new.vat;
      else new.total := base; new.net := round(base / (1 + r),2); new.vat := new.total - new.net; end if;
    end if;
  end if;
  if new.total <= 0 then raise exception 'סכום המסמך חייב להיות חיובי'; end if;
  if new.doc_type in ('invoice_receipt','donation') or (new.doc_type = 'receipt' and not dealer) then
    if abs(new.paid_total - new.total) > 0.01 then raise exception 'סכום התקבולים (%) אינו שווה לסכום המסמך (%)', new.paid_total, new.total; end if;
  end if;

  perform pg_advisory_xact_lock(hashtext(new.client_id::text || ':' || new.doc_type));
  start_no := coalesce((s.doc_starts->>new.doc_type)::int,
    case new.doc_type when 'invoice' then 1001 when 'invoice_receipt' then 20001 when 'receipt' then 30001 when 'payment_request' then 40001
                      when 'credit' then 50001 when 'quote' then 60001 else 70001 end);
  select coalesce(max(number)+1, start_no) into new.number from public.acc_documents where client_id = new.client_id and doc_type = new.doc_type;
  new.status := 'issued'; new.cancelled_at := null; new.created_by := auth.uid(); new.created_at := now();
  new.customer := jsonb_build_object('name',trim(new.customer->>'name'),'tax_id',coalesce(new.customer->>'tax_id',''),'address',coalesce(new.customer->>'address',''),
                  'email',coalesce(new.customer->>'email',''),'phone',coalesce(new.customer->>'phone',''),'is_vat_dealer',coalesce((new.customer->>'is_vat_dealer')::boolean,false));
  return new;
end $function$
;
CREATE OR REPLACE FUNCTION public.acc_documents_before_update()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if (to_jsonb(new) - array['allocation_number','status','cancelled_at','pdf_path']) is distinct from (to_jsonb(old) - array['allocation_number','status','cancelled_at','pdf_path']) then
    raise exception 'מסמך שהופק אינו ניתן לשינוי. לתיקון יש להפיק חשבונית זיכוי';
  end if;
  if new.status is distinct from old.status then
    if not (old.status = 'issued' and new.status = 'cancelled' and old.doc_type in ('quote','payment_request')) then
      raise exception 'ניתן לבטל רק הצעת מחיר או דרישת תשלום';
    end if;
    new.cancelled_at := now();
  end if;
  return new;
end $function$
;
CREATE OR REPLACE FUNCTION public.acc_documents_issuer()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  select jsonb_build_object('entity_type', s.entity_type, 'legal_name', s.legal_name, 'tax_id', s.tax_id, 'address', s.address, 'phone', s.phone,
           'email', s.email, 'website', s.website, 'bank_details', s.bank_details, 'doc_footer', s.doc_footer, 'sec46_number', s.sec46_number, 'logo_path', s.logo_path)
    into new.issuer from public.acc_settings s where s.client_id = new.client_id;
  return new;
end $function$
;
CREATE OR REPLACE FUNCTION public.acc_entity_from_label(p text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select case when p ilike '%פטור%' then 'patur'
              when p ilike '%עמות%' or p ilike '%מלכ%' then 'amuta'
              when p ilike '%שותפ%' then 'partnership'
              when p ilike '%בע"מ%' or p ilike '%חברה%' then 'company'
              else 'murshe' end;
$function$
;
CREATE OR REPLACE FUNCTION public.acc_expenses_before_write()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare s public.acc_settings; dealer boolean;
begin
  select * into s from public.acc_settings where client_id = new.client_id;
  dealer := coalesce(s.entity_type in ('murshe','company','partnership'), true);
  if not public.is_admin() then
    if tg_op = 'UPDATE' and old.status <> 'pending' then raise exception 'הוצאה שאושרה על ידי המשרד אינה ניתנת לעריכה'; end if;
    new.status := 'pending'; new.review_note := coalesce(new.review_note,''); new.uploaded_by_role := 'client';
    if tg_op = 'INSERT' then new.uploaded_by := auth.uid(); end if;
  elsif tg_op = 'INSERT' then
    new.uploaded_by := auth.uid(); new.uploaded_by_role := 'admin';
  end if;
  if new.vat_rate is null then new.vat_rate := coalesce(nullif(s.vat_rate,0), 18); end if;
  if dealer and not new.no_vat and new.total > 0 then
    new.vat_full := round(new.total - new.total / (1 + new.vat_rate/100), 2);
    new.vat_deductible := round(new.vat_full * new.vat_recognition_pct / 100, 2);
  else
    new.vat_full := 0; new.vat_deductible := 0;
  end if;
  new.cost := new.total - new.vat_deductible;
  new.updated_at := now();
  return new;
end $function$
;
CREATE OR REPLACE FUNCTION public.acc_filing_amount(p_filing uuid)
 RETURNS numeric
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare f public.acc_filings; s public.acc_settings;
begin
  select * into f from public.acc_filings where id = p_filing;
  if not found or not public.office_can(f.client_id) then return null; end if;
  select * into s from public.acc_settings where client_id = f.client_id;
  if f.kind = 'vat' then return (public.acc_vat_report_raw(f.client_id, f.period_start, f.period_end)->>'vat_payable')::numeric;
  elsif f.kind = 'income_tax_advance' then return (public.acc_vat_report_raw(f.client_id, f.period_start, f.period_end)->>'income_tax_advance')::numeric;
  elsif f.kind = 'withholding_102' then
    return (select coalesce(sum(income_tax_withheld + ni_employee + ni_employer + health_tax),0) from public.acc_payroll
            where client_id = f.client_id and period between f.period_start and f.period_end);
  elsif f.kind = 'ni_advance' then return s.ni_adv_monthly;
  end if;
  return null;
end $function$
;
CREATE OR REPLACE FUNCTION public.acc_filings_board(p_from date, p_to date, p_kind text DEFAULT NULL::text)
 RETURNS TABLE(id uuid, client_id uuid, business_name text, entity_type text, kind text, period_start date, period_end date, due_date date, amount numeric, computed_amount numeric, status text, filed_at timestamp with time zone, reference text, overdue boolean)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select f.id, f.client_id, coalesce(nullif(s.legal_name,''), c.business_name, c.full_name), s.entity_type, f.kind, f.period_start, f.period_end, f.due_date,
         f.amount, public.acc_filing_amount(f.id), f.status, f.filed_at, f.reference, (f.status in ('open','prepared') and f.due_date < current_date)
  from public.acc_filings f join public.clients c on c.id = f.client_id join public.acc_settings s on s.client_id = f.client_id
  where f.due_date between p_from and p_to and (p_kind is null or f.kind = p_kind)
  order by f.due_date, 3;
$function$
;
CREATE OR REPLACE FUNCTION public.acc_generate_filings(p_year integer, p_include_past boolean DEFAULT false)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare s record; m int; step int; n int := 0; ps date; pe date;
begin
  if not public.is_admin() then raise exception 'אין הרשאה'; end if;
  for s in select a.* from public.acc_settings a join public.clients c on c.id = a.client_id where c.status = 'active' and c.office_access loop
    if s.entity_type in ('murshe','company','partnership') and s.vat_period <> 'none' then
      step := case s.vat_period when 'monthly' then 1 else 2 end; m := 1;
      while m <= 12 loop
        ps := make_date(p_year, m, 1); pe := (ps + make_interval(months => step) - interval '1 day')::date;
        insert into public.acc_filings(client_id, kind, period_start, period_end, due_date) select s.client_id, 'vat', ps, pe, pe + 15 where p_include_past or (pe + 15) >= current_date on conflict do nothing;
        if found then n := n + 1; end if; m := m + step;
      end loop;
    end if;
    if s.income_tax_adv_pct > 0 and s.entity_type <> 'amuta' then
      step := case s.vat_period when 'bimonthly' then 2 else 1 end; m := 1;
      while m <= 12 loop
        ps := make_date(p_year, m, 1); pe := (ps + make_interval(months => step) - interval '1 day')::date;
        insert into public.acc_filings(client_id, kind, period_start, period_end, due_date) select s.client_id, 'income_tax_advance', ps, pe, pe + 15 where p_include_past or (pe + 15) >= current_date on conflict do nothing;
        if found then n := n + 1; end if; m := m + step;
      end loop;
    end if;
    if s.withholding_period <> 'none' then
      step := case s.withholding_period when 'monthly' then 1 else 2 end; m := 1;
      while m <= 12 loop
        ps := make_date(p_year, m, 1); pe := (ps + make_interval(months => step) - interval '1 day')::date;
        insert into public.acc_filings(client_id, kind, period_start, period_end, due_date) select s.client_id, 'withholding_102', ps, pe, pe + 15 where p_include_past or (pe + 15) >= current_date on conflict do nothing;
        if found then n := n + 1; end if; m := m + step;
      end loop;
    end if;
    if s.ni_adv_monthly > 0 and s.entity_type in ('patur','murshe','partnership') then
      for m in 1..12 loop
        ps := make_date(p_year, m, 1); pe := (ps + interval '1 month' - interval '1 day')::date;
        insert into public.acc_filings(client_id, kind, period_start, period_end, due_date) select s.client_id, 'ni_advance', ps, pe, ps + 14 where p_include_past or (ps + 14) >= current_date on conflict do nothing;
        if found then n := n + 1; end if;
      end loop;
    end if;
    insert into public.acc_filings(client_id, kind, period_start, period_end, due_date)
      select s.client_id, 'annual_report', make_date(p_year,1,1), make_date(p_year,12,31), make_date(p_year + 1, 5, 31) where p_include_past or make_date(p_year + 1, 5, 31) >= current_date on conflict do nothing;
    if found then n := n + 1; end if;
    if s.entity_type = 'patur' then
      insert into public.acc_filings(client_id, kind, period_start, period_end, due_date)
        select s.client_id, 'patur_declaration', make_date(p_year,1,1), make_date(p_year,12,31), make_date(p_year + 1, 1, 31) where p_include_past or make_date(p_year + 1, 1, 31) >= current_date on conflict do nothing;
      if found then n := n + 1; end if;
    end if;
  end loop;
  return n;
end $function$
;
CREATE OR REPLACE FUNCTION public.acc_import_clients(p_rows jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare r jsonb; cid uuid; ins int := 0; upd int := 0; skipped int := 0; errs jsonb := '[]'::jsonb; et text; bid text; i int := 0;
begin
  if not public.is_admin() then raise exception 'אין הרשאה'; end if;
  if jsonb_typeof(p_rows) <> 'array' then raise exception 'קלט לא תקין'; end if;
  for r in select * from jsonb_array_elements(p_rows) loop
    i := i + 1;
    begin
      if coalesce(trim(r->>'business_name'),'') = '' and coalesce(trim(r->>'full_name'),'') = '' then skipped := skipped + 1; continue; end if;
      et := coalesce(nullif(trim(r->>'entity_type'),''), public.acc_entity_from_label(coalesce(r->>'business_type','')));
      if et not in ('patur','murshe','company','partnership','amuta') then et := 'murshe'; end if;
      bid := nullif(regexp_replace(coalesce(r->>'business_id',''), '\D', '', 'g'), '');
      cid := null;
      if bid is not null then select id into cid from public.clients where regexp_replace(coalesce(business_id,''), '\D', '', 'g') = bid limit 1; end if;
      if cid is not null and not exists (select 1 from public.clients where id = cid and office_access) then
        errs := errs || jsonb_build_object('row', i, 'error', 'העסק רשום במערכת ולא אישר גישה למשרד'); continue;
      end if;
      if cid is null then
        insert into public.clients(full_name, business_name, business_type, business_id, email, phone, address, status, notes)
        values (coalesce(nullif(trim(r->>'full_name'),''), trim(r->>'business_name')), coalesce(trim(r->>'business_name'),''),
                case et when 'patur' then 'עוסק פטור' when 'murshe' then 'עוסק מורשה' when 'company' then 'חברה בע"מ' when 'partnership' then 'שותפות' else 'עמותה' end,
                bid, nullif(lower(trim(r->>'email')),''), coalesce(trim(r->>'phone'),''), coalesce(trim(r->>'address'),''), 'active', nullif(trim(r->>'notes'),''))
        returning id into cid;
        ins := ins + 1;
      else
        upd := upd + 1;
      end if;
      update public.acc_settings set
        entity_type = et,
        tax_id = coalesce(bid, tax_id),
        bookkeeping = case when et in ('company','amuta') then 'double' else coalesce(nullif(r->>'bookkeeping',''), bookkeeping) end,
        vat_rate = case when et in ('patur','amuta') then 0 else coalesce(nullif(vat_rate,0),18) end,
        vat_period = case when et in ('patur','amuta') then 'none' else coalesce(nullif(r->>'vat_period',''), case when vat_period = 'none' then 'bimonthly' else vat_period end) end,
        income_tax_adv_pct = coalesce(nullif(r->>'income_tax_adv_pct','')::numeric, income_tax_adv_pct),
        withholding_file = coalesce(nullif(trim(r->>'withholding_file'),''), withholding_file),
        withholding_period = coalesce(nullif(r->>'withholding_period',''), case when nullif(trim(r->>'withholding_file'),'') is not null and withholding_period = 'none' then 'monthly' else withholding_period end),
        ni_adv_monthly = coalesce(nullif(r->>'ni_adv_monthly','')::numeric, ni_adv_monthly)
      where client_id = cid;
    exception when others then
      errs := errs || jsonb_build_object('row', i, 'error', sqlerrm);
    end;
  end loop;
  return jsonb_build_object('created', ins, 'updated', upd, 'skipped', skipped, 'errors', errs);
end $function$
;
CREATE OR REPLACE FUNCTION public.acc_is_vat_dealer(p_client uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce((select entity_type in ('murshe','company','partnership') from public.acc_settings where client_id = p_client), true);
$function$
;
CREATE OR REPLACE FUNCTION public.acc_journal_check()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare d numeric; c numeric; n int;
begin
  select coalesce(sum(coalesce((x->>'debit')::numeric,0)),0), coalesce(sum(coalesce((x->>'credit')::numeric,0)),0), count(*)
    into d, c, n from jsonb_array_elements(new.lines) x;
  if n < 2 or d <= 0 or round(d,2) <> round(c,2) then raise exception 'פקודת יומן חייבת להיות מאוזנת (חובה = זכות)'; end if;
  if exists (select 1 from jsonb_array_elements(new.lines) x where coalesce(x->>'account','') !~ '^[1-9][0-9]{3}$') then raise exception 'קוד חשבון לא תקין'; end if;
  return new;
end $function$
;
CREATE OR REPLACE FUNCTION public.acc_ledger(p_client uuid, p_from date DEFAULT '1900-01-01'::date, p_to date DEFAULT '2999-12-31'::date)
 RETURNS TABLE(entry_date date, source text, source_id uuid, ref text, memo text, account text, debit numeric, credit numeric)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  perform public.acc_require_office();
  if not public.office_can(p_client) then raise exception 'אין גישה לתיק זה'; end if;
  return query select * from public.acc_ledger_raw(p_client, p_from, p_to);
end $function$
;
CREATE OR REPLACE FUNCTION public.acc_ledger_raw(p_client uuid, p_from date DEFAULT '1900-01-01'::date, p_to date DEFAULT '2999-12-31'::date)
 RETURNS TABLE(entry_date date, source text, source_id uuid, ref text, memo text, account text, debit numeric, credit numeric)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
with s as (
  select entity_type, entity_type in ('murshe','company','partnership') as dealer from public.acc_settings where client_id = p_client
), d as (
  select x.*, public.acc_doc_label(x.doc_type) || ' ' || x.number as dref, x.customer->>'name' as cname
  from public.acc_documents x
  where x.client_id = p_client and x.status = 'issued' and x.doc_type in ('invoice','invoice_receipt','credit','receipt','donation')
    and x.doc_date between p_from and p_to
), doc_lines as (
  select d.doc_date, d.id, d.dref, d.cname, case when p->>'method' = 'cash' then '1000' else '1100' end as acc, (p->>'amount')::numeric as dr, 0::numeric as cr
    from d, jsonb_array_elements(d.payments) p
  union all select d.doc_date, d.id, d.dref, d.cname, '1200', d.total, 0 from d where d.doc_type = 'invoice'
  union all select d.doc_date, d.id, d.dref, d.cname, '4000', 0, d.net from d where d.doc_type in ('invoice','invoice_receipt')
  union all select d.doc_date, d.id, d.dref, d.cname, '2100', 0, d.vat from d where d.doc_type in ('invoice','invoice_receipt') and d.vat <> 0
  union all select d.doc_date, d.id, d.dref, d.cname, '1200', d.total - d.paid_total, 0 from d, s
    where (d.doc_type in ('invoice_receipt','donation') or (d.doc_type = 'receipt' and not s.dealer)) and d.total <> d.paid_total
  union all select d.doc_date, d.id, d.dref, d.cname, '1200', 0, d.total from d where d.doc_type = 'credit'
  union all select d.doc_date, d.id, d.dref, d.cname, '4000', d.net, 0 from d where d.doc_type = 'credit'
  union all select d.doc_date, d.id, d.dref, d.cname, '2100', d.vat, 0 from d where d.doc_type = 'credit' and d.vat <> 0
  union all select d.doc_date, d.id, d.dref, d.cname, '1200', 0, d.paid_total from d, s where d.doc_type = 'receipt' and s.dealer
  union all select d.doc_date, d.id, d.dref, d.cname, case when s.entity_type = 'patur' then '4100' else '4000' end, 0, d.total from d, s where d.doc_type = 'receipt' and not s.dealer
  union all select d.doc_date, d.id, d.dref, d.cname, '4200', 0, d.total from d where d.doc_type = 'donation'
), e as (
  select x.*, (x.paid and (x.pay_date is null or x.pay_date = x.exp_date)) as direct,
         case when x.pay_method = 'cash' then '1000' else '1100' end as payacc
  from public.acc_expenses x where x.client_id = p_client and x.status <> 'rejected'
), exp_lines as (
  select e.exp_date, e.id, 'הוצאה ' || e.ref_number as r, e.supplier_name as m, e.category as acc, e.total - e.vat_deductible as dr, 0::numeric as cr
    from e where e.exp_date between p_from and p_to
  union all select e.exp_date, e.id, 'הוצאה ' || e.ref_number, e.supplier_name, case when left(e.category,2) = '15' then '1310' else '1300' end, e.vat_deductible, 0
    from e where e.exp_date between p_from and p_to and e.vat_deductible <> 0
  union all select e.exp_date, e.id, 'הוצאה ' || e.ref_number, e.supplier_name, case when e.direct then e.payacc else '2000' end, 0, e.total
    from e where e.exp_date between p_from and p_to
  union all select e.pay_date, e.id, 'תשלום לספק', e.supplier_name, '2000', e.total, 0
    from e where e.paid and not e.direct and e.pay_date between p_from and p_to
  union all select e.pay_date, e.id, 'תשלום לספק', e.supplier_name, e.payacc, 0, e.total
    from e where e.paid and not e.direct and e.pay_date between p_from and p_to
)
select doc_date, 'document', id, dref, cname, acc, round(dr,2), round(cr,2) from doc_lines where dr <> 0 or cr <> 0
union all
select exp_date, 'expense', id, r, m, acc, round(dr,2), round(cr,2) from exp_lines where dr <> 0 or cr <> 0
union all
select j.entry_date, 'journal', j.id, j.ref, j.memo, l->>'account', round(coalesce((l->>'debit')::numeric,0),2), round(coalesce((l->>'credit')::numeric,0),2)
  from public.acc_journal j, jsonb_array_elements(j.lines) l
  where j.client_id = p_client and j.entry_date between p_from and p_to
order by 1, 4;
$function$
;
CREATE OR REPLACE FUNCTION public.acc_no_delete()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin raise exception 'לא ניתן למחוק מסמך שהופק'; end $function$
;
CREATE OR REPLACE FUNCTION public.acc_office_overview(p_year integer DEFAULT (EXTRACT(year FROM CURRENT_DATE))::integer)
 RETURNS TABLE(client_id uuid, business_name text, contact_name text, entity_type text, bookkeeping text, client_status text, has_login boolean, self_signup boolean, new_connection boolean, revenue_ytd numeric, expenses_ytd numeric, docs_this_month bigint, pending_expenses bigint, missing_allocation bigint, open_filings bigint, overdue_filings bigint, next_due date)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  perform public.acc_require_office();
  return query select * from public.acc_office_overview_raw(p_year) o
    where exists (select 1 from public.clients c where c.id = o.client_id and c.office_access);
end $function$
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
                              when d.doc_type in ('receipt','donation') and s.entity_type in ('patur','amuta') then d.total else 0 end),0)
       from public.acc_documents d where d.client_id = c.id and d.status = 'issued' and extract(year from d.doc_date) = p_year),
    (select coalesce(sum(e.cost),0) from public.acc_expenses e where e.client_id = c.id and e.status <> 'rejected' and left(e.category,2) <> '15' and extract(year from e.exp_date) = p_year),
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
CREATE OR REPLACE FUNCTION public.acc_profit_loss(p_client uuid, p_from date, p_to date)
 RETURNS TABLE(account text, name text, amount numeric)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select l.account, coalesce(ca.name, ga.name, 'חשבון ' || l.account),
         case when left(l.account,1) = '4' then sum(l.credit - l.debit) else sum(l.debit - l.credit) end
  from public.acc_ledger(p_client, p_from, p_to) l
  left join public.acc_accounts ca on ca.client_id = p_client and ca.code = l.account
  left join public.acc_accounts ga on ga.client_id is null and ga.code = l.account
  where left(l.account,1) in ('4','5','6','7')
  group by 1, 2 order by 1;
$function$
;
CREATE OR REPLACE FUNCTION public.acc_register_business(p jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare uid uuid := auth.uid(); cid uuid; et text; grant_access boolean := coalesce((p->>'office_access')::boolean, false);
begin
  if uid is null then raise exception 'נדרשת התחברות'; end if;
  if coalesce(trim(p->>'business_name'),'') = '' then raise exception 'חסר שם העסק'; end if;
  et := coalesce(nullif(p->>'entity_type',''), 'murshe');
  if et not in ('patur','murshe','company','partnership','amuta') then raise exception 'סוג עסק לא תקין'; end if;
  select id into cid from public.clients where user_id = uid;
  if cid is not null then raise exception 'כבר רשום עסק בחשבון זה'; end if;
  perform set_config('shriki.consent_change','on',true);
  insert into public.clients(user_id, full_name, business_name, business_type, business_id, email, phone, address, status, self_signup,
                             office_access, office_access_at, office_accepted_at)
  values (uid, coalesce(trim(p->>'full_name'),''), trim(p->>'business_name'),
          case et when 'patur' then 'עוסק פטור' when 'murshe' then 'עוסק מורשה' when 'company' then 'חברה בע"מ' when 'partnership' then 'שותפות' else 'עמותה' end,
          nullif(regexp_replace(coalesce(p->>'business_id',''), '\D', '', 'g'), ''),
          (select email from public.profiles where id = uid), coalesce(trim(p->>'phone'),''), coalesce(trim(p->>'address'),''), 'active', true,
          grant_access, case when grant_access then now() end, null)
  returning id into cid;
  update public.acc_settings set entity_type = et,
    bookkeeping = case when et in ('company','amuta') then 'double' else 'single' end,
    vat_rate = case when et in ('patur','amuta') then 0 else 18 end,
    vat_period = case when et in ('patur','amuta') then 'none' else 'bimonthly' end
  where client_id = cid;
  return cid;
end $function$
;
CREATE OR REPLACE FUNCTION public.acc_require_office()
 RETURNS void
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not public.is_admin() then raise exception 'הנהלת החשבונות והדוחות זמינים למשרד בלבד'; end if;
end $function$
;
CREATE OR REPLACE FUNCTION public.acc_set_office_access(p_grant boolean)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare cid uuid;
begin
  if not public.mfa_ok() then raise exception 'נדרש אימות דו-שלבי'; end if;
  select id into cid from public.clients where user_id = auth.uid();
  if cid is null then raise exception 'לא נמצא עסק בחשבון זה'; end if;
  perform set_config('shriki.consent_change','on',true);
  update public.clients set office_access = p_grant,
         office_access_at = case when p_grant then now() else office_access_at end,
         office_accepted_at = case when p_grant then office_accepted_at else null end
   where id = cid;
  return p_grant;
end $function$
;
CREATE OR REPLACE FUNCTION public.acc_settings_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  new.updated_at := now();
  if public.is_admin() then
    if new.entity_type in ('company','amuta') then new.bookkeeping := 'double'; end if;
    return new;
  end if;
  if new.entity_type is distinct from old.entity_type or new.tax_id is distinct from old.tax_id
     or new.vat_rate is distinct from old.vat_rate or new.vat_period is distinct from old.vat_period
     or new.bookkeeping is distinct from old.bookkeeping or new.income_tax_adv_pct is distinct from old.income_tax_adv_pct
     or new.ni_adv_monthly is distinct from old.ni_adv_monthly or new.withholding_file is distinct from old.withholding_file
     or new.withholding_period is distinct from old.withholding_period or new.patur_ceiling is distinct from old.patur_ceiling
     or new.alloc_min is distinct from old.alloc_min or new.client_can_issue is distinct from old.client_can_issue
     or new.doc_starts is distinct from old.doc_starts or new.sec46_number is distinct from old.sec46_number then
    raise exception 'שינוי פרטי מס מתבצע על ידי המשרד בלבד';
  end if;
  return new;
end $function$
;
CREATE OR REPLACE FUNCTION public.acc_trial_balance(p_client uuid, p_to date, p_from date DEFAULT NULL::date)
 RETURNS TABLE(account text, name text, debit numeric, credit numeric, balance numeric)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select l.account, coalesce(ca.name, ga.name, 'חשבון ' || l.account), sum(l.debit), sum(l.credit), sum(l.debit - l.credit)
  from public.acc_ledger(p_client, '1900-01-01', p_to) l
  left join public.acc_accounts ca on ca.client_id = p_client and ca.code = l.account
  left join public.acc_accounts ga on ga.client_id is null and ga.code = l.account
  where p_from is null or left(l.account,1) in ('1','2','3') or l.entry_date >= p_from
  group by 1, 2 order by 1;
$function$
;
CREATE OR REPLACE FUNCTION public.acc_vat_report(p_client uuid, p_from date, p_to date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  perform public.acc_require_office();
  if not public.office_can(p_client) then raise exception 'אין גישה לתיק זה'; end if;
  return public.acc_vat_report_raw(p_client, p_from, p_to);
end $function$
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
  select coalesce(sum(vat_deductible) filter (where left(category,2) = '15'),0), coalesce(sum(vat_deductible) filter (where left(category,2) <> '15'),0),
         count(*) filter (where status = 'pending')
    into ineq, inoth, pend
    from public.acc_expenses where client_id = p_client and status <> 'rejected' and exp_date between p_from and p_to;
  select coalesce(sum(case when doc_type = 'credit' then -net when doc_type in ('invoice','invoice_receipt') then net
                           when doc_type in ('receipt','donation') and s.entity_type in ('patur','amuta') then total else 0 end),0)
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
CREATE OR REPLACE FUNCTION public.ar_books_pl(p_client uuid, p_year integer)
 RETURNS TABLE(account text, name text, sec text, amount numeric)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select l.account, l.name,
    case when l.account = '4300' then 'oth'
         when l.account like '4%' then 'rev'
         when l.account = '5100' then 'cogs'
         when l.account like '5%' then 'prod'
         when l.account = '6960' then 'dep'
         when l.account like '6%' then 'exp'
         when l.account like '7%' then 'fin'
         else 'other' end,
    l.amount
  from public.acc_profit_loss(p_client, make_date(p_year, 1, 1), make_date(p_year, 12, 31)) l
  where public.office_can(p_client) and l.account ~ '^[4-7]';
$function$
;
CREATE OR REPLACE FUNCTION public.ar_client_tax_before()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if new.num is null then
    select coalesce(max(num), 0) + 1 into new.num from public.ar_client_tax;
  end if;
  new.updated_at := now();
  return new;
end $function$
;
CREATE OR REPLACE FUNCTION public.ar_get_upload_link(p_client uuid, p_year integer)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v text;
begin
  if not office_can(p_client) then raise exception 'not allowed'; end if;
  insert into ar_upload_links (client_id, year) values (p_client, p_year)
  on conflict (client_id, year) do update
    set revoked = false,
        expires_at = greatest(ar_upload_links.expires_at, now() + interval '180 days')
  returning token into v;
  return v;
end $function$
;
CREATE OR REPLACE FUNCTION public.ar_num(v jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
declare s text;
begin
  if v is null or jsonb_typeof(v) in ('number','null') then return v; end if;
  if jsonb_typeof(v) <> 'string' then return v; end if;
  s := replace(replace(trim(v #>> '{}'), ',', ''), '₪', '');
  if s = '' then return 'null'::jsonb; end if;
  if s ~ '^-?[0-9]+(\.[0-9]+)?$' then return to_jsonb(s::numeric); end if;
  return v;
end $function$
;
CREATE OR REPLACE FUNCTION public.ar_num_rows(arr jsonb, keys text[])
 RETURNS jsonb
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select coalesce(jsonb_agg(
    case when jsonb_typeof(r) = 'object' then
      (select coalesce(jsonb_object_agg(e.key, case when e.key = any(keys) then public.ar_num(e.value) else e.value end), '{}'::jsonb) from jsonb_each(r) e)
    else r end order by o), '[]'::jsonb)
  from jsonb_array_elements(coalesce(arr,'[]'::jsonb)) with ordinality t(r,o)
$function$
;
CREATE OR REPLACE FUNCTION public.ar_num_who(obj jsonb)
 RETURNS jsonb
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select coalesce(jsonb_object_agg(w.key,
    case when jsonb_typeof(w.value) = 'object' then
      (select coalesce(jsonb_object_agg(e.key, public.ar_num(e.value)), '{}'::jsonb) from jsonb_each(w.value) e)
    else w.value end), '{}'::jsonb)
  from jsonb_each(coalesce(obj,'{}'::jsonb)) w
$function$
;
CREATE OR REPLACE FUNCTION public.ar_params_sync_verified()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  new.verified := not exists (select 1 from jsonb_object_keys(new.data) k where coalesce((new.sources->k->>'verified')::boolean,false)=false);
  return new;
end $function$
;
CREATE OR REPLACE FUNCTION public.ar_sync_submission(p_sub uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare cid uuid;
begin
  select client_id into cid from ar_client_submissions where id = p_sub;
  if cid is null or not office_can(cid) then raise exception 'not allowed'; end if;
  return ar_sync_submission_internal(p_sub);
end $function$
;
CREATE OR REPLACE FUNCTION public.ar_sync_submission_internal(p_sub uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  s record; d jsonb; p jsonb; r jsonb; who text; col text; k text; amt numeric;
  added_sal int := 0; added_wht int := 0; added_assets int := 0; codes_set int := 0;
  notes text[] := '{}'; ins boolean := false; grp text; rate numeric; cur numeric;
begin
  select * into s from ar_client_submissions where id = p_sub;
  if not found then raise exception 'submission not found'; end if;
  p := s.payload;

  select data into d from ar_years where client_id = s.client_id and year = s.year for update;
  if d is null then
    ins := true;
    d := jsonb_build_object('cid', s.client_id, 'year', s.year, 'status', 'פתוח',
      'pl', jsonb_build_object('owner','reg','lines','[]'::jsonb), 'adj','[]'::jsonb, 'assets','[]'::jsonb, 'cg','[]'::jsonb,
      'sal','[]'::jsonb, 'codes', jsonb_build_object('reg','{}'::jsonb,'sp','{}'::jsonb,'joint','{}'::jsonb), 'det','{}'::jsonb,
      'advs','[]'::jsonb, 'wht','[]'::jsonb, 'loans','[]'::jsonb,
      'settle', jsonb_build_object('reg', jsonb_build_object('name','','rate',0,'cap',0), 'sp', jsonb_build_object('name','','rate',0,'cap',0)),
      'adv', jsonb_build_object('reg',0,'sp',0), 'loss', jsonb_build_object('reg',0,'sp',0,'cap',0), 'turnover',0, 'notes','');
  end if;
  d := jsonb_set(d, '{sal}', coalesce(d->'sal','[]'::jsonb));
  d := jsonb_set(d, '{wht}', coalesce(d->'wht','[]'::jsonb));
  d := jsonb_set(d, '{assets}', coalesce(d->'assets','[]'::jsonb));
  d := jsonb_set(d, '{codes}', coalesce(d->'codes', jsonb_build_object('reg','{}'::jsonb,'sp','{}'::jsonb,'joint','{}'::jsonb)));

  -- 106 -> sal
  for r in select x from jsonb_array_elements(coalesce(p->'sections'->'f106_self','[]'::jsonb)) x
           union all select x || '{"_sp":1}' from jsonb_array_elements(coalesce(p->'sections'->'f106_spouse','[]'::jsonb)) x loop
    who := case when r ? '_sp' then 'sp' else 'reg' end;
    if coalesce(r->>'employer','') = '' and coalesce(nullif(r->>'gross','')::numeric,0) = 0 then continue; end if;
    if exists (select 1 from jsonb_array_elements(d->'sal') e where e->>'who' = who and e->>'employer' = coalesce(r->>'employer','') and coalesce(r->>'employer','') <> '') then continue; end if;
    -- drop an empty placeholder row for the same person
    d := jsonb_set(d, '{sal}', coalesce((select jsonb_agg(e) from jsonb_array_elements(d->'sal') e
           where not (e->>'who' = who and coalesce(e->>'employer','') = '' and (select count(*) from jsonb_object_keys(e)) <= 2)), '[]'::jsonb));
    d := jsonb_set(d, '{sal}', (d->'sal') || jsonb_strip_nulls(jsonb_build_object('who', who, 'employer', coalesce(r->>'employer',''),
           'sal', round(nullif(r->>'gross','')::numeric), 'wsal', round(nullif(r->>'tax','')::numeric))));
    added_sal := added_sal + 1;
  end loop;

  -- pension & insurance -> codes (only when the code is still empty)
  for who, k, amt in
    select case when x->>'owner' = 'spouse' then 'sp' else 'reg' end,
           case x->>'type' when 'קרן פנסיה' then 'pself' when 'קופת גמל לקצבה' then 'pself' when 'קרן השתלמות' then 'hish'
                           when 'ביטוח אובדן כושר עבודה' then 'disab' when 'ביטוח חיים' then 'life' else null end,
           sum(coalesce(nullif(x->>'amount','')::numeric,0))
    from jsonb_array_elements(coalesce(p->'sections'->'pension','[]'::jsonb)) x group by 1,2 loop
    if k is null then notes := notes || format('ביטוח מנהלים/אחר (%s): ₪%s – לסיווג ידני', who, amt); continue; end if;
    if amt <= 0 then continue; end if;
    cur := nullif(d->'codes'->who->>k,'')::numeric;
    if coalesce(cur,0) = 0 then
      d := jsonb_set(d, array['codes', who], coalesce(d->'codes'->who,'{}'::jsonb) || jsonb_build_object(k, round(amt)));
      codes_set := codes_set + 1;
    else
      notes := notes || format('%s (%s): הלקוח דיווח ₪%s, בדוח כבר רשום ₪%s – לא שונה', k, who, amt, cur);
    end if;
  end loop;

  -- withholding -> wht
  for r in select x from jsonb_array_elements(coalesce(p->'sections'->'withholding','[]'::jsonb)) x loop
    if coalesce(r->>'payer','') = '' and coalesce(nullif(r->>'tax','')::numeric,0) = 0 then continue; end if;
    who := case when r->>'owner' = 'spouse' then 'sp' else 'reg' end;
    if exists (select 1 from jsonb_array_elements(d->'wht') e where e->>'who' = who and e->>'name' = coalesce(r->>'payer','') and coalesce(r->>'payer','') <> '') then continue; end if;
    d := jsonb_set(d, '{wht}', (d->'wht') || jsonb_build_object('who', who, 'name', coalesce(r->>'payer',''), 'file', coalesce(r->>'payer_id',''),
           'gross', coalesce(round(nullif(r->>'income','')::numeric),0), 'tax', coalesce(round(nullif(r->>'tax','')::numeric),0)));
    added_wht := added_wht + 1;
  end loop;

  -- fixed assets -> assets
  for r in select x from jsonb_array_elements(coalesce(p->'sections'->'assets','[]'::jsonb)) x loop
    if coalesce(nullif(r->>'amount','')::numeric,0) = 0 then continue; end if;
    grp := case r->>'type' when 'מחשב / מחשב נייד' then 'comp' when 'רכב' then 'car' when 'ריהוט משרדי' then 'furn' when 'ציוד / מכונה' then 'equip' else 'other' end;
    rate := case grp when 'comp' then 33 when 'car' then 15 when 'furn' then 7 when 'equip' then 10 else 0 end;
    d := jsonb_set(d, '{assets}', (d->'assets') || jsonb_strip_nulls(jsonb_build_object(
           'name', trim(coalesce(nullif(r->>'desc',''), r->>'type') || case when coalesce(r->>'plate','') <> '' then ' ' || (r->>'plate') else '' end),
           'group', grp, 'date', nullif(r->>'date',''), 'cost', round(nullif(r->>'amount','')::numeric), 'rate', rate,
           'car', case when grp = 'car' then true else null end)));
    added_assets := added_assets + 1;
    if coalesce(nullif(r->>'business_pct','')::numeric,100) < 100 or grp = 'other' then
      notes := notes || format('רכוש: %s – %s%% שימוש עסקי%s', coalesce(nullif(r->>'desc',''), r->>'type'), coalesce(nullif(r->>'business_pct',''),'100'),
                               case when grp = 'other' then ', לבדוק שיעור פחת' else '' end);
    end if;
  end loop;

  -- qualifying settlement
  foreach who in array array['self','spouse'] loop
    col := case who when 'self' then 'reg' else 'sp' end;
    if p->'fields'->>('res_'||who||'_has') = 'yes' and coalesce(p->'fields'->>('res_'||who||'_city'),'') <> ''
       and coalesce(d->'settle'->col->>'name','') = '' then
      d := jsonb_set(d, array['settle', col, 'name'], to_jsonb(p->'fields'->>('res_'||who||'_city')));
      notes := notes || format('יישוב מזכה (%s): %s – לבחור מהרשימה כדי לעדכן שיעור ותקרה', col, p->'fields'->>('res_'||who||'_city'));
    end if;
  end loop;

  if coalesce(p->'fields'->>'notes','') <> '' then notes := notes || ('הערת הלקוח: ' || (p->'fields'->>'notes')); end if;
  d := jsonb_set(d, '{notes}', to_jsonb(trim(both E'\n' from coalesce(d->>'notes','') || E'\n' ||
        format('— נקלט מטופס הלקוח %s: %s טפסי 106, %s קודי הפקדות, %s אישורי ניכוי, %s פריטי רכוש.',
               to_char(s.created_at at time zone 'Asia/Jerusalem','DD/MM/YYYY'), added_sal, codes_set, added_wht, added_assets)
        || case when array_length(notes,1) > 0 then E'\n  • ' || array_to_string(notes, E'\n  • ') else '' end)));
  d := jsonb_set(d, '{updated}', to_jsonb(to_char(now() at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')));

  if ins then
    insert into ar_years (client_id, year, status, data) values (s.client_id, s.year, 'open', d);
  else
    update ar_years set data = d, updated_at = now(), version = coalesce(version,0) + 1 where client_id = s.client_id and year = s.year;
  end if;

  r := jsonb_build_object('sal', added_sal, 'codes', codes_set, 'wht', added_wht, 'assets', added_assets, 'notes', to_jsonb(notes), 'created_year', ins);
  update ar_client_submissions set synced_at = now(), sync_log = r,
         status = case when status = 'new' then 'reviewed' else status end where id = p_sub;
  return r;
end $function$
;
CREATE OR REPLACE FUNCTION public.ar_years_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if tg_op = 'DELETE' then
    if old.locked or old.status = 'filed' then
      raise exception 'לא ניתן למחוק שנת מס נעולה או שדווחה';
    end if;
    insert into public.ar_year_history(year_id, client_id, year, version, action, status, locked, data)
    values (old.id, old.client_id, old.year, old.version, 'delete', old.status, old.locked, old.data);
    return old;
  end if;
  if new.client_id is distinct from old.client_id or new.year is distinct from old.year then
    raise exception 'לא ניתן לשנות נישום או שנה של רשומה קיימת';
  end if;
  if old.locked and new.locked and (new.data is distinct from old.data or new.status is distinct from old.status) then
    raise exception 'שנת המס נעולה. יש לבטל את הנעילה לפני שינוי';
  end if;
  if new.data is distinct from old.data or new.status is distinct from old.status or new.locked is distinct from old.locked then
    insert into public.ar_year_history(year_id, client_id, year, version, action, status, locked, data)
    values (old.id, old.client_id, old.year, old.version, 'update', old.status, old.locked, old.data);
    new.version := old.version + 1;
  end if;
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end $function$
;
CREATE OR REPLACE FUNCTION public.ar_years_ready_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if new.status in ('ready','signed','filed') and (tg_op='INSERT' or old.status is distinct from new.status)
     and not coalesce((select verified from ar_params where year=new.year),false) then
    raise exception 'פרמטרי המס לשנת % עוד לא אומתו, ולכן אי אפשר לסמן את הדוח כמוכן', new.year;
  end if;
  return new;
end $function$
;
CREATE OR REPLACE FUNCTION public.ar_years_validate()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare d jsonb := new.data; errs text[] := '{}'; k text; t text; p text[]; v jsonb;
  arrays text[] := array['sal','adj','advs','assets','cg','loans','wht'];
  objects text[] := array['adv','codes','det','loss','pl','pts','settle'];
  f106 text[] := array['sal','shift','grant','bl','insured','empdep','recup','kfl','disinc','pself','pemp','don','wsal'];
begin
  foreach k in array arrays loop
    if d ? k and jsonb_typeof(d->k) <> 'array' then errs := errs || format('%s צריך להיות רשימה', k); end if;
  end loop;
  foreach k in array objects loop
    if d ? k and jsonb_typeof(d->k) <> 'object' then errs := errs || format('%s צריך להיות אובייקט', k); end if;
  end loop;
  if array_length(errs,1) > 0 then raise exception 'נתוני השנה לא תקינים: %', array_to_string(errs, '; '); end if;
  if d ? 'sal'    then d := jsonb_set(d, '{sal}',    public.ar_num_rows(d->'sal', f106)); end if;
  if d ? 'adj'    then d := jsonb_set(d, '{adj}',    public.ar_num_rows(d->'adj', array['amt'])); end if;
  if d ? 'assets' then d := jsonb_set(d, '{assets}', public.ar_num_rows(d->'assets', array['cost','rate','prevAcc','salePrice'])); end if;
  if d->'pl' ? 'lines' then d := jsonb_set(d, '{pl,lines}', public.ar_num_rows(d->'pl'->'lines', array['amt'])); end if;
  if d ? 'codes'  then d := jsonb_set(d, '{codes}',  public.ar_num_who(d->'codes')); end if;
  if d ? 'pts'    then d := jsonb_set(d, '{pts}',    public.ar_num_who(d->'pts')); end if;
  if d ? 'turnover' then d := jsonb_set(d, '{turnover}', public.ar_num(d->'turnover')); end if;
  foreach k in array array['reg','sp'] loop
    if d->'settle' ? k and jsonb_typeof(d->'settle'->k) = 'object' then
      d := jsonb_set(d, array['settle',k,'rate'], public.ar_num(coalesce(d->'settle'->k->'rate','null')));
      d := jsonb_set(d, array['settle',k,'cap'],  public.ar_num(coalesce(d->'settle'->k->'cap','null')));
    end if;
  end loop;
  for p, v in
    select array['sal',(o-1)::text,e.key], e.value from jsonb_array_elements(coalesce(d->'sal','[]')) with ordinality a(r,o), jsonb_each(case when jsonb_typeof(r)='object' then r else '{}' end) e where e.key = any(f106)
    union all select array['adj',(o-1)::text,'amt'], r->'amt' from jsonb_array_elements(coalesce(d->'adj','[]')) with ordinality a(r,o) where jsonb_typeof(r)='object'
    union all select array['pl','lines',(o-1)::text,'amt'], r->'amt' from jsonb_array_elements(coalesce(d->'pl'->'lines','[]')) with ordinality a(r,o) where jsonb_typeof(r)='object'
    union all select array['assets',(o-1)::text,e.key], e.value from jsonb_array_elements(coalesce(d->'assets','[]')) with ordinality a(r,o), jsonb_each(case when jsonb_typeof(r)='object' then r else '{}' end) e where e.key in ('cost','rate','prevAcc','salePrice')
    union all select array['codes',w.key,e.key], e.value from jsonb_each(coalesce(d->'codes','{}')) w, jsonb_each(case when jsonb_typeof(w.value)='object' then w.value else '{}' end) e
    union all select array['pts',w.key,e.key], e.value from jsonb_each(coalesce(d->'pts','{}')) w, jsonb_each(case when jsonb_typeof(w.value)='object' then w.value else '{}' end) e
  loop
    t := jsonb_typeof(v);
    if t is not null and t not in ('number','null') then errs := errs || format('%s: "%s" אינו סכום', array_to_string(p,'.'), left(v #>> '{}', 30)); end if;
  end loop;
  if array_length(errs,1) > 0 then raise exception 'נתוני השנה לא תקינים: %', array_to_string(errs[1:5], '; '); end if;
  new.data := d;
  new.schema_version := 1;
  return new;
end $function$
;
CREATE OR REPLACE FUNCTION public.audit_logs_immutable()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  raise exception 'יומן הביקורת אינו ניתן לשינוי או למחיקה';
end $function$
;
CREATE OR REPLACE FUNCTION public.audit_row()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  o    jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  n    jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  r    jsonb := coalesce(n, o);
  diff jsonb;
  hdr  jsonb;
  cid  uuid;
begin
  if tg_op = 'UPDATE' then
    select jsonb_object_agg(e.key, jsonb_build_object('old', o -> e.key, 'new', e.value)) into diff
      from jsonb_each(n) e
     where (o -> e.key) is distinct from e.value and e.key not in ('updated_at', 'synced_at');
    if diff is null then return new; end if;
  else
    diff := r;
  end if;
  diff := diff - 'token' - 'enroll_token';
  begin hdr := nullif(current_setting('request.headers', true), '')::jsonb; exception when others then hdr := null; end;
  cid := case when tg_table_name = 'clients' then (r ->> 'id')::uuid
              when r ? 'client_id' then nullif(r ->> 'client_id', '')::uuid end;
  insert into public.audit_logs (actor_id, actor_role, action, entity, entity_id, client_id, changes, ip)
  values (auth.uid(), coalesce(auth.role(), current_user), lower(tg_op), tg_table_name,
          coalesce(r ->> 'id', r ->> 'key', r ->> 'client_id'), cid, diff,
          left(nullif(trim(split_part(coalesce(hdr ->> 'x-forwarded-for', ''), ',', 1)), ''), 64));
  return coalesce(new, old);
end $function$
;
CREATE OR REPLACE FUNCTION public.billing_generate_month(p_month date DEFAULT CURRENT_DATE)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare m date := date_trunc('month', p_month)::date; n int;
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  insert into public.billing_charges (client_id, period, kind, description, amount, due_date)
  select b.client_id, m, 'monthly',
         coalesce(pl.name,'שכר טרחה חודשי') || ' · ' || to_char(m,'MM/YYYY'),
         coalesce(b.price_override, pl.monthly_price, 0),
         (m + (b.charge_day - 1))::date
    from public.billing_clients b
    left join public.billing_plans pl on pl.id = b.plan_id
   where b.status = 'active' and b.start_date <= (m + interval '1 month - 1 day')::date
     and (b.end_date is null or b.end_date >= m)
     and coalesce(b.price_override, pl.monthly_price, 0) > 0
  on conflict do nothing;
  get diagnostics n = row_count;
  return n;
end $function$
;
CREATE OR REPLACE FUNCTION public.clients_consent_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if current_setting('shriki.consent_change', true) = 'on' then return new; end if;
  if new.office_access is distinct from old.office_access or new.self_signup is distinct from old.self_signup
     or new.user_id is distinct from old.user_id and old.self_signup then
    raise exception 'רק בעל העסק יכול לשנות את החיבור למשרד';
  end if;
  return new;
end $function$
;
CREATE OR REPLACE FUNCTION public.docplan_blocked(p_client uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (select 1 from public.doc_dues d where d.client_id = p_client and d.status = 'open' and d.pay_by < public.docplan_today())
     and not exists (select 1 from public.doc_subscriptions s where s.client_id = p_client and s.included);
$function$
;
CREATE OR REPLACE FUNCTION public.docplan_board(p_month date)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
end $function$
;
CREATE OR REPLACE FUNCTION public.docplan_ensure(p_client uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
end $function$
;
CREATE OR REPLACE FUNCTION public.docplan_gate()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if public.is_admin() then return new; end if;
  perform public.docplan_ensure(new.client_id);
  if public.docplan_blocked(new.client_id) then raise exception 'השירות חסום עד להסדרת התשלום החודשי'; end if;
  return new;
end $function$
;
CREATE OR REPLACE FUNCTION public.docplan_link_paid()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if new.status = 'paid' and old.status is distinct from 'paid' then
    update public.doc_dues set status = 'paid', settled_at = now(), method = 'credit' where pay_link_id = new.id and status = 'open';
  end if;
  return new;
end $function$
;
CREATE OR REPLACE FUNCTION public.docplan_my()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
end $function$
;
CREATE OR REPLACE FUNCTION public.docplan_pay()
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
end $function$
;
CREATE OR REPLACE FUNCTION public.docplan_public()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'monthly_price', p.monthly_price, 'doc_limit', p.doc_limit,
           'extra_price', p.extra_price, 'features', p.features) order by p.sort), '[]'::jsonb)
    from public.doc_plans p where p.active;
$function$
;
CREATE OR REPLACE FUNCTION public.docplan_request(p_plan uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
end $function$
;
CREATE OR REPLACE FUNCTION public.docplan_set(p_client uuid, p_plan uuid, p_included boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
end $function$
;
CREATE OR REPLACE FUNCTION public.docplan_settle(p_client uuid, p_method text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
end $function$
;
CREATE OR REPLACE FUNCTION public.docplan_today()
 RETURNS date
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$ select (now() at time zone 'Asia/Jerusalem')::date $function$
;
CREATE OR REPLACE FUNCTION public.docplan_used(p_client uuid, p_month date)
 RETURNS integer
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select count(*)::int from public.acc_documents d
   where d.client_id = p_client
     and d.created_at >= (date_trunc('month', p_month::timestamp) at time zone 'Asia/Jerusalem')
     and d.created_at <  ((date_trunc('month', p_month::timestamp) + interval '1 month') at time zone 'Asia/Jerusalem');
$function$
;
CREATE OR REPLACE FUNCTION public.fees_board()
 RETURNS TABLE(client_id uuid, business_name text, business_id text, monthly numeric, active boolean, charged numeric, paid numeric, balance numeric, last_payment date, last_charge_period text, paid_this_month numeric)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not public.is_admin() then raise exception 'אין הרשאה'; end if;
  return query
  select c.id, c.business_name, c.business_id, coalesce(p.monthly,0), coalesce(p.active,true),
         coalesce(sum(f.amount) filter (where f.kind='charge'),0),
         coalesce(sum(f.amount) filter (where f.kind='payment'),0),
         coalesce(sum(f.amount) filter (where f.kind='charge'),0) - coalesce(sum(f.amount) filter (where f.kind='payment'),0),
         max(f.entry_date) filter (where f.kind='payment'),
         max(f.period) filter (where f.kind='charge'),
         coalesce(sum(f.amount) filter (where f.kind='payment' and date_trunc('month', f.entry_date) = date_trunc('month', current_date)),0)
  from public.clients c
  left join public.office_fee_plans p on p.client_id = c.id
  left join public.office_fees f on f.client_id = c.id
  where coalesce(c.status,'active') = 'active' and c.office_access
  group by c.id, c.business_name, c.business_id, p.monthly, p.active
  order by c.business_name;
end $function$
;
CREATE OR REPLACE FUNCTION public.fees_charge_month(p_period text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare n int;
begin
  if not public.is_admin() then raise exception 'אין הרשאה'; end if;
  if p_period !~ '^\d{4}-(0[1-9]|1[0-2])$' then raise exception 'חודש לא תקין'; end if;
  insert into public.office_fees(client_id, kind, entry_date, period, amount, note)
  select p.client_id, 'charge', to_date(p_period || '-01', 'YYYY-MM-DD'), p_period, p.monthly, 'שכ"ט חודשי'
  from public.office_fee_plans p join public.clients c on c.id = p.client_id
  where p.active and p.monthly > 0 and coalesce(c.status,'active') = 'active' and c.office_access
  on conflict do nothing;
  get diagnostics n = row_count;
  return n;
end $function$
;
CREATE OR REPLACE FUNCTION public.fees_set_opening(p_rows jsonb, p_date date DEFAULT CURRENT_DATE)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare r jsonb; n int := 0; amt numeric;
begin
  if not public.is_admin() then raise exception 'אין הרשאה'; end if;
  for r in select * from jsonb_array_elements(p_rows) loop
    amt := round(coalesce((r->>'amount')::numeric, 0), 2);
    delete from public.office_fees where client_id = (r->>'client_id')::uuid and ext_ref = 'opening:' || (r->>'client_id');
    if amt > 0 then
      insert into public.office_fees(client_id, kind, entry_date, amount, note, ext_ref)
      values ((r->>'client_id')::uuid, 'charge', p_date, amt, 'יתרת פתיחה', 'opening:' || (r->>'client_id'));
      n := n + 1;
    end if;
  end loop;
  return n;
end $function$
;
CREATE OR REPLACE FUNCTION public.fees_set_plan(p_client uuid, p_monthly numeric, p_active boolean DEFAULT true)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not public.is_admin() then raise exception 'אין הרשאה'; end if;
  insert into public.office_fee_plans(client_id, monthly, active) values (p_client, coalesce(p_monthly,0), coalesce(p_active,true))
  on conflict (client_id) do update set monthly = excluded.monthly, active = excluded.active, updated_at = now();
end $function$
;
CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  insert into public.profiles(id, email, full_name, role)
  values (new.id, lower(new.email), coalesce(new.raw_user_meta_data->>'full_name',''), 'client')
  on conflict (id) do nothing;
  if new.email_confirmed_at is not null then
    perform public.link_confirmed_user(new.id, new.email);
  end if;
  return new;
end $function$
;
CREATE OR REPLACE FUNCTION public.handle_user_confirmed()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if old.email_confirmed_at is null and new.email_confirmed_at is not null then
    perform public.link_confirmed_user(new.id, new.email);
  end if;
  return new;
end $function$
;
CREATE OR REPLACE FUNCTION public.is_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
     and public.mfa_ok()
     and (coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
          or coalesce((select s.value from public.office_settings s where s.key = 'require_admin_mfa'), 'off') <> 'on');
$function$
;
CREATE OR REPLACE FUNCTION public.link_confirmed_user(p_uid uuid, p_email text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare admins text;
begin
  select value into admins from public.office_settings where key = 'admin_emails';
  if lower(p_email) = any (string_to_array(lower(coalesce(admins,'')), ',')) then
    update public.profiles set role = 'admin' where id = p_uid;
  end if;
  update public.clients set user_id = p_uid
   where user_id is null and lower(email) = lower(p_email)
     and not exists (select 1 from public.clients c2 where c2.user_id = p_uid);
end $function$
;
CREATE OR REPLACE FUNCTION public.mfa_ok()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
      or not exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified');
$function$
;
CREATE OR REPLACE FUNCTION public.my_client_ids()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select c.id from public.clients c where c.user_id = auth.uid() and public.mfa_ok();
$function$
;
CREATE OR REPLACE FUNCTION public.my_security_state()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select jsonb_build_object(
    'aal',          coalesce(auth.jwt() ->> 'aal', 'aal1'),
    'has_factor',   exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified'),
    'is_staff',     exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'),
    'staff_mfa_required', coalesce((select s.value from public.office_settings s where s.key = 'require_admin_mfa'), 'off') = 'on');
$function$
;
CREATE OR REPLACE FUNCTION public.office_can(p_client uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select public.is_admin() and exists (select 1 from public.clients c where c.id = p_client and c.office_access);
$function$
;
CREATE OR REPLACE FUNCTION public.set_debt_request_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin new.updated_at = now(); return new; end $function$
;
CREATE OR REPLACE FUNCTION public.so_board()
 RETURNS TABLE(id uuid, client_id uuid, business_name text, business_id text, description text, amount numeric, charge_day integer, start_date date, months integer, status text, sumit_status integer, card_last4 text, next_date date, last_charge_date date, last_error text, enroll_token uuid, created_at timestamp with time zone, paid_count bigint, paid_total numeric, failed_count bigint)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not public.is_admin() then raise exception 'אין הרשאה'; end if;
  return query
  select o.id, o.client_id, c.business_name, c.business_id, o.description, o.amount, o.charge_day, o.start_date, o.months,
         o.status, o.sumit_status, o.card_last4, o.next_date, o.last_charge_date, o.last_error, o.enroll_token, o.created_at,
         count(p.*) filter (where p.valid), coalesce(sum(p.amount) filter (where p.valid),0), count(p.*) filter (where p.valid = false)
  from public.office_standing_orders o
  join public.clients c on c.id = o.client_id
  left join public.office_sumit_payments p on p.standing_order_id = o.id
  where c.office_access
  group by o.id, c.business_name, c.business_id
  order by case o.status when 'failed' then 0 when 'pending_card' then 1 when 'active' then 2 else 3 end, o.next_date nulls last, c.business_name;
end $function$
;
CREATE OR REPLACE FUNCTION public.staff_add(p_email text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare em text := trim(lower(p_email)); lst text;
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  if em !~ '^[^@\s,]+@[^@\s,]+\.[^@\s,]+$' then raise exception 'invalid email'; end if;
  select value into lst from public.office_settings where key='admin_emails';
  if not (em = any (string_to_array(lower(coalesce(lst,'')), ','))) then
    update public.office_settings set value = case when coalesce(value,'')='' then em else value || ',' || em end where key='admin_emails';
  end if;
  update public.profiles p set role='admin'
   where lower(p.email)=em
     and exists (select 1 from auth.users u where u.id = p.id and u.email_confirmed_at is not null);
end $function$
;
CREATE OR REPLACE FUNCTION public.staff_list()
 RETURNS TABLE(email text, has_user boolean, role text, last_sign_in timestamp with time zone, is_me boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare lst text;
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  select value into lst from public.office_settings where key='admin_emails';
  return query
  select e.em, p.id is not null, p.role, u.last_sign_in_at, coalesce(p.id = auth.uid(), false)
  from (select distinct trim(lower(x)) em from unnest(string_to_array(coalesce(lst,''), ',')) x where trim(x) <> '') e
  left join public.profiles p on lower(p.email) = e.em
  left join auth.users u on u.id = p.id
  order by 5 desc, 1;
end $function$
;
CREATE OR REPLACE FUNCTION public.staff_remove(p_email text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare em text := trim(lower(p_email));
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  if exists (select 1 from public.profiles where id = auth.uid() and lower(email)=em) then
    raise exception 'cannot remove yourself';
  end if;
  update public.office_settings
     set value = array_to_string(array(select x from unnest(string_to_array(lower(coalesce(value,'')), ',')) x where trim(x) <> em and trim(x) <> ''), ',')
   where key='admin_emails';
  update public.profiles set role='client' where lower(email)=em and role='admin';
end $function$
;
CREATE OR REPLACE FUNCTION public.sync_client_to_ar_tax()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare et text;
begin
  et := case new.business_type when 'עוסק פטור' then 'patur' when 'עוסק מורשה' then 'murshe'
        when 'חברה בע"מ' then 'company' when 'שכיר' then 'salaried' else 'murshe' end;
  if not exists (select 1 from ar_client_tax where client_id = new.id) then
    perform pg_advisory_xact_lock(hashtext('ar_client_tax_num'));
    insert into ar_client_tax (client_id, num, tz, entity_type, tax_file, city)
    values (new.id, (select coalesce(max(num),0)+1 from ar_client_tax),
            case when et='company' then '' else coalesce(new.business_id,'') end,
            et, coalesce(new.business_id,''), coalesce(new.address,''))
    on conflict (client_id) do nothing;
  else
    update ar_client_tax set
      tz = case when tz='' and et<>'company' then coalesce(new.business_id,'') else tz end,
      tax_file = case when tax_file='' then coalesce(new.business_id,'') else tax_file end,
      city = case when city='' then coalesce(new.address,'') else city end,
      updated_at = now()
    where client_id = new.id and (tz='' or tax_file='' or city='');
  end if;
  return new;
end $function$
;
CREATE OR REPLACE FUNCTION public.touch_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$ begin new.updated_at := now(); return new; end $function$
;
alter table acc_accounts add constraint acc_accounts_pkey PRIMARY KEY (id);
alter table acc_contacts add constraint acc_contacts_pkey PRIMARY KEY (id);
alter table acc_documents add constraint acc_documents_pkey PRIMARY KEY (id);
alter table acc_expenses add constraint acc_expenses_pkey PRIMARY KEY (id);
alter table acc_filings add constraint acc_filings_pkey PRIMARY KEY (id);
alter table acc_journal add constraint acc_journal_pkey PRIMARY KEY (id);
alter table acc_payroll add constraint acc_payroll_pkey PRIMARY KEY (id);
alter table acc_settings add constraint acc_settings_pkey PRIMARY KEY (client_id);
alter table ar_attachments add constraint ar_attachments_pkey PRIMARY KEY (id);
alter table ar_children add constraint ar_children_pkey PRIMARY KEY (id);
alter table ar_client_files add constraint ar_client_files_pkey PRIMARY KEY (id);
alter table ar_client_submissions add constraint ar_client_submissions_pkey PRIMARY KEY (id);
alter table ar_client_tax add constraint ar_client_tax_pkey PRIMARY KEY (client_id);
alter table ar_params add constraint ar_params_pkey PRIMARY KEY (year);
alter table ar_settings add constraint ar_settings_pkey PRIMARY KEY (key);
alter table ar_upload_links add constraint ar_upload_links_pkey PRIMARY KEY (token);
alter table ar_year_history add constraint ar_year_history_pkey PRIMARY KEY (id);
alter table ar_years add constraint ar_years_pkey PRIMARY KEY (id);
alter table audit_logs add constraint audit_logs_pkey PRIMARY KEY (id);
alter table billing_charges add constraint billing_charges_pkey PRIMARY KEY (id);
alter table billing_clients add constraint billing_clients_pkey PRIMARY KEY (client_id);
alter table billing_payments add constraint billing_payments_pkey PRIMARY KEY (id);
alter table billing_plans add constraint billing_plans_pkey PRIMARY KEY (id);
alter table clients add constraint clients_pkey PRIMARY KEY (id);
alter table debt_installment_requests add constraint debt_installment_requests_pkey PRIMARY KEY (id);
alter table doc_dues add constraint doc_dues_pkey PRIMARY KEY (id);
alter table doc_plans add constraint doc_plans_pkey PRIMARY KEY (id);
alter table doc_subscriptions add constraint doc_subscriptions_pkey PRIMARY KEY (client_id);
alter table office_fee_plans add constraint office_fee_plans_pkey PRIMARY KEY (client_id);
alter table office_fees add constraint office_fees_pkey PRIMARY KEY (id);
alter table office_pay_links add constraint office_pay_links_pkey PRIMARY KEY (id);
alter table office_settings add constraint office_settings_pkey PRIMARY KEY (key);
alter table office_standing_orders add constraint office_standing_orders_pkey PRIMARY KEY (id);
alter table office_sumit_payments add constraint office_sumit_payments_pkey PRIMARY KEY (sumit_payment_id);
alter table profiles add constraint profiles_pkey PRIMARY KEY (id);
alter table sign_requests add constraint sign_requests_pkey PRIMARY KEY (id);
alter table acc_documents add constraint acc_documents_client_id_doc_type_number_key UNIQUE (client_id, doc_type, number);
alter table acc_filings add constraint acc_filings_client_id_kind_period_start_key UNIQUE (client_id, kind, period_start);
alter table acc_payroll add constraint acc_payroll_client_id_period_key UNIQUE (client_id, period);
alter table ar_attachments add constraint ar_attachments_path_key UNIQUE (path);
alter table ar_client_tax add constraint ar_client_tax_num_key UNIQUE (num);
alter table ar_upload_links add constraint ar_upload_links_client_id_year_key UNIQUE (client_id, year);
alter table ar_years add constraint ar_years_client_id_year_key UNIQUE (client_id, year);
alter table clients add constraint clients_user_id_key UNIQUE (user_id);
alter table doc_dues add constraint doc_dues_client_id_period_key UNIQUE (client_id, period);
alter table office_pay_links add constraint office_pay_links_token_key UNIQUE (token);
alter table office_standing_orders add constraint office_standing_orders_enroll_token_key UNIQUE (enroll_token);
alter table sign_requests add constraint sign_requests_token_key UNIQUE (token);
alter table acc_accounts add constraint acc_accounts_code_check CHECK ((code ~ '^[1-9][0-9]{3}$'::text));
alter table acc_contacts add constraint acc_contacts_kind_check CHECK ((kind = ANY (ARRAY['customer'::text, 'supplier'::text])));
alter table acc_contacts add constraint acc_contacts_name_check CHECK (((length(TRIM(BOTH FROM name)) >= 1) AND (length(TRIM(BOTH FROM name)) <= 200)));
alter table acc_documents add constraint acc_documents_doc_type_check CHECK ((doc_type = ANY (ARRAY['invoice'::text, 'invoice_receipt'::text, 'receipt'::text, 'payment_request'::text, 'credit'::text, 'quote'::text, 'donation'::text])));
alter table acc_documents add constraint acc_documents_status_check CHECK ((status = ANY (ARRAY['issued'::text, 'cancelled'::text])));
alter table acc_documents add constraint acc_documents_vat_mode_check CHECK ((vat_mode = ANY (ARRAY['excl'::text, 'incl'::text, 'exempt'::text])));
alter table acc_expenses add constraint acc_expenses_pay_method_check CHECK ((pay_method = ANY (ARRAY['cash'::text, 'transfer'::text, 'check'::text, 'credit'::text, 'bit'::text, 'other'::text])));
alter table acc_expenses add constraint acc_expenses_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'approved'::text, 'rejected'::text])));
alter table acc_expenses add constraint acc_expenses_total_check CHECK ((total >= (0)::numeric));
alter table acc_expenses add constraint acc_expenses_uploaded_by_role_check CHECK ((uploaded_by_role = ANY (ARRAY['client'::text, 'admin'::text])));
alter table acc_expenses add constraint acc_expenses_vat_recognition_pct_check CHECK (((vat_recognition_pct >= (0)::numeric) AND (vat_recognition_pct <= (100)::numeric)));
alter table acc_filings add constraint acc_filings_kind_check CHECK ((kind = ANY (ARRAY['vat'::text, 'income_tax_advance'::text, 'withholding_102'::text, 'ni_advance'::text, 'annual_report'::text, 'patur_declaration'::text])));
alter table acc_filings add constraint acc_filings_status_check CHECK ((status = ANY (ARRAY['open'::text, 'prepared'::text, 'filed'::text, 'paid'::text])));
alter table acc_payroll add constraint acc_payroll_period_check CHECK ((EXTRACT(day FROM period) = (1)::numeric));
alter table acc_settings add constraint acc_settings_bookkeeping_check CHECK ((bookkeeping = ANY (ARRAY['single'::text, 'double'::text])));
alter table acc_settings add constraint acc_settings_entity_type_check CHECK ((entity_type = ANY (ARRAY['patur'::text, 'murshe'::text, 'company'::text, 'partnership'::text, 'amuta'::text])));
alter table acc_settings add constraint acc_settings_vat_period_check CHECK ((vat_period = ANY (ARRAY['monthly'::text, 'bimonthly'::text, 'none'::text])));
alter table acc_settings add constraint acc_settings_withholding_period_check CHECK ((withholding_period = ANY (ARRAY['monthly'::text, 'bimonthly'::text, 'none'::text])));
alter table ar_client_submissions add constraint ar_client_submissions_status_check CHECK ((status = ANY (ARRAY['new'::text, 'reviewed'::text, 'done'::text])));
alter table ar_client_tax add constraint ar_client_tax_entity_type_check CHECK ((entity_type = ANY (ARRAY['patur'::text, 'murshe'::text, 'company'::text, 'salaried'::text, 'partnership'::text])));
alter table ar_client_tax add constraint ar_client_tax_gender_check CHECK ((gender = ANY (ARRAY['m'::text, 'f'::text])));
alter table ar_client_tax add constraint ar_client_tax_marital_check CHECK ((marital = ANY (ARRAY['single'::text, 'married'::text, 'widow'::text, 'divorced'::text, 'separated'::text])));
alter table ar_client_tax add constraint ar_client_tax_spouse_gender_check CHECK ((spouse_gender = ANY (ARRAY['m'::text, 'f'::text])));
alter table ar_params add constraint ar_params_data_check CHECK ((jsonb_typeof(data) = 'object'::text));
alter table ar_params add constraint ar_params_sources_check CHECK ((jsonb_typeof(sources) = 'object'::text));
alter table ar_params add constraint ar_params_year_check CHECK (((year >= 2000) AND (year <= 2100)));
alter table ar_upload_links add constraint ar_upload_links_year_check CHECK (((year >= 2000) AND (year <= 2100)));
alter table ar_year_history add constraint ar_year_history_action_check CHECK ((action = ANY (ARRAY['update'::text, 'delete'::text])));
alter table ar_years add constraint ar_years_data_check CHECK ((jsonb_typeof(data) = 'object'::text));
alter table ar_years add constraint ar_years_status_check CHECK ((status = ANY (ARRAY['open'::text, 'ready'::text, 'signed'::text, 'filed'::text])));
alter table ar_years add constraint ar_years_year_check CHECK (((year >= 2000) AND (year <= 2100)));
alter table billing_charges add constraint billing_charges_amount_check CHECK ((amount >= (0)::numeric));
alter table billing_charges add constraint billing_charges_kind_check CHECK ((kind = ANY (ARRAY['monthly'::text, 'one_time'::text])));
alter table billing_clients add constraint billing_clients_charge_day_check CHECK (((charge_day >= 1) AND (charge_day <= 28)));
alter table billing_clients add constraint billing_clients_pay_method_check CHECK ((pay_method = ANY (ARRAY['bank_standing'::text, 'card_standing'::text, 'transfer'::text, 'cash'::text, 'check'::text, 'bit'::text, 'other'::text])));
alter table billing_clients add constraint billing_clients_status_check CHECK ((status = ANY (ARRAY['active'::text, 'paused'::text, 'ended'::text])));
alter table billing_payments add constraint billing_payments_amount_check CHECK ((amount > (0)::numeric));
alter table billing_payments add constraint billing_payments_method_check CHECK ((method = ANY (ARRAY['bank_standing'::text, 'card_standing'::text, 'transfer'::text, 'cash'::text, 'check'::text, 'bit'::text, 'other'::text])));
alter table clients add constraint clients_status_check CHECK ((status = ANY (ARRAY['active'::text, 'paused'::text, 'closed'::text])));
alter table debt_installment_requests add constraint debt_installment_requests_installments_check CHECK (((installments IS NULL) OR (installments > 0)));
alter table debt_installment_requests add constraint debt_installment_requests_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'sent'::text, 'signed'::text, 'approved'::text, 'rejected'::text])));
alter table doc_dues add constraint doc_dues_amount_check CHECK ((amount > (0)::numeric));
alter table doc_dues add constraint doc_dues_status_check CHECK ((status = ANY (ARRAY['open'::text, 'paid'::text, 'waived'::text])));
alter table doc_plans add constraint doc_plans_doc_limit_check CHECK ((doc_limit > 0));
alter table doc_plans add constraint doc_plans_extra_price_check CHECK ((extra_price >= (0)::numeric));
alter table doc_plans add constraint doc_plans_monthly_price_check CHECK ((monthly_price >= (0)::numeric));
alter table doc_plans add constraint doc_plans_name_check CHECK ((TRIM(BOTH FROM name) <> ''::text));
alter table office_fee_plans add constraint office_fee_plans_monthly_check CHECK ((monthly >= (0)::numeric));
alter table office_fees add constraint office_fees_amount_check CHECK ((amount > (0)::numeric));
alter table office_fees add constraint office_fees_kind_check CHECK ((kind = ANY (ARRAY['charge'::text, 'payment'::text])));
alter table office_fees add constraint office_fees_period_check CHECK (((period IS NULL) OR (period ~ '^\d{4}-\d{2}$'::text)));
alter table office_pay_links add constraint office_pay_links_amount_check CHECK ((amount > (0)::numeric));
alter table office_pay_links add constraint office_pay_links_max_payments_check CHECK (((max_payments >= 1) AND (max_payments <= 12)));
alter table office_pay_links add constraint office_pay_links_status_check CHECK ((status = ANY (ARRAY['open'::text, 'processing'::text, 'paid'::text, 'cancelled'::text])));
alter table office_standing_orders add constraint office_standing_orders_amount_check CHECK ((amount > (0)::numeric));
alter table office_standing_orders add constraint office_standing_orders_charge_day_check CHECK (((charge_day >= 1) AND (charge_day <= 28)));
alter table office_standing_orders add constraint office_standing_orders_months_check CHECK (((months IS NULL) OR (months > 0)));
alter table office_standing_orders add constraint office_standing_orders_status_check CHECK ((status = ANY (ARRAY['pending_card'::text, 'active'::text, 'failed'::text, 'cancelled'::text, 'finished'::text])));
alter table profiles add constraint profiles_role_check CHECK ((role = ANY (ARRAY['client'::text, 'admin'::text])));
alter table sign_requests add constraint sign_requests_doc_type_check CHECK ((doc_type = ANY (ARRAY['fee'::text, 'rep'::text, 'annual'::text, 'release'::text, 'handover'::text, 'form18'::text, 'vatdebt'::text, 'itc2550'::text])));
alter table sign_requests add constraint sign_requests_status_check CHECK ((status = ANY (ARRAY['open'::text, 'signed'::text, 'cancelled'::text])));
alter table acc_accounts add constraint acc_accounts_client_id_fkey FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE;
alter table acc_contacts add constraint acc_contacts_client_id_fkey FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE;
alter table acc_documents add constraint acc_documents_client_id_fkey FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE RESTRICT;
alter table acc_documents add constraint acc_documents_contact_id_fkey FOREIGN KEY (contact_id) REFERENCES acc_contacts(id) ON DELETE SET NULL;
alter table acc_documents add constraint acc_documents_linked_doc_id_fkey FOREIGN KEY (linked_doc_id) REFERENCES acc_documents(id) ON DELETE RESTRICT;
alter table acc_expenses add constraint acc_expenses_client_id_fkey FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE;
alter table acc_expenses add constraint acc_expenses_contact_id_fkey FOREIGN KEY (contact_id) REFERENCES acc_contacts(id) ON DELETE SET NULL;
alter table acc_filings add constraint acc_filings_client_id_fkey FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE;
alter table acc_journal add constraint acc_journal_client_id_fkey FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE;
alter table acc_payroll add constraint acc_payroll_client_id_fkey FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE;
alter table acc_settings add constraint acc_settings_client_id_fkey FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE;
alter table ar_attachments add constraint ar_attachments_client_id_fkey FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE;
alter table ar_children add constraint ar_children_client_id_fkey FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE;
alter table ar_client_files add constraint ar_client_files_client_id_fkey FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE;
alter table ar_client_files add constraint ar_client_files_expense_id_fkey FOREIGN KEY (expense_id) REFERENCES acc_expenses(id) ON DELETE SET NULL;
alter table ar_client_files add constraint ar_client_files_submission_id_fkey FOREIGN KEY (submission_id) REFERENCES ar_client_submissions(id) ON DELETE CASCADE;
alter table ar_client_submissions add constraint ar_client_submissions_client_id_fkey FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE;
alter table ar_client_tax add constraint ar_client_tax_client_id_fkey FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE;
alter table ar_upload_links add constraint ar_upload_links_client_id_fkey FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE;
alter table ar_years add constraint ar_years_client_id_fkey FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE RESTRICT;
alter table billing_charges add constraint billing_charges_client_id_fkey FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE;
alter table billing_clients add constraint billing_clients_client_id_fkey FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE;
alter table billing_clients add constraint billing_clients_plan_id_fkey FOREIGN KEY (plan_id) REFERENCES billing_plans(id) ON DELETE SET NULL;
alter table billing_payments add constraint billing_payments_client_id_fkey FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE;
alter table clients add constraint clients_user_id_fkey FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE SET NULL;
alter table debt_installment_requests add constraint debt_installment_requests_client_id_fkey FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE;
alter table debt_installment_requests add constraint debt_installment_requests_sign_request_id_fkey FOREIGN KEY (sign_request_id) REFERENCES sign_requests(id) ON DELETE SET NULL;
alter table doc_dues add constraint doc_dues_client_id_fkey FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE;
alter table doc_dues add constraint doc_dues_pay_link_id_fkey FOREIGN KEY (pay_link_id) REFERENCES office_pay_links(id) ON DELETE SET NULL;
alter table doc_subscriptions add constraint doc_subscriptions_client_id_fkey FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE;
alter table doc_subscriptions add constraint doc_subscriptions_plan_id_fkey FOREIGN KEY (plan_id) REFERENCES doc_plans(id);
alter table doc_subscriptions add constraint doc_subscriptions_requested_plan_id_fkey FOREIGN KEY (requested_plan_id) REFERENCES doc_plans(id);
alter table office_fee_plans add constraint office_fee_plans_client_id_fkey FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE;
alter table office_fees add constraint office_fees_client_id_fkey FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE;
alter table office_pay_links add constraint office_pay_links_client_id_fkey FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE;
alter table office_standing_orders add constraint office_standing_orders_client_id_fkey FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE;
alter table office_sumit_payments add constraint office_sumit_payments_client_id_fkey FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE SET NULL;
alter table office_sumit_payments add constraint office_sumit_payments_standing_order_id_fkey FOREIGN KEY (standing_order_id) REFERENCES office_standing_orders(id) ON DELETE SET NULL;
alter table profiles add constraint profiles_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table sign_requests add constraint sign_requests_client_id_fkey FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE;
CREATE UNIQUE INDEX acc_accounts_code_uq ON public.acc_accounts USING btree (COALESCE(client_id, '00000000-0000-0000-0000-000000000000'::uuid), code);
CREATE INDEX acc_contacts_client ON public.acc_contacts USING btree (client_id, kind);
CREATE INDEX acc_documents_client_date ON public.acc_documents USING btree (client_id, doc_date);
CREATE INDEX acc_expenses_client_date ON public.acc_expenses USING btree (client_id, exp_date);
CREATE INDEX acc_filings_due ON public.acc_filings USING btree (status, due_date);
CREATE INDEX acc_journal_client_date ON public.acc_journal USING btree (client_id, entry_date);
CREATE INDEX ar_attachments_client_year ON public.ar_attachments USING btree (client_id, year);
CREATE INDEX ar_children_client_idx ON public.ar_children USING btree (client_id);
CREATE INDEX ar_client_files_client_year ON public.ar_client_files USING btree (client_id, year);
CREATE INDEX ar_client_submissions_client_year ON public.ar_client_submissions USING btree (client_id, year);
CREATE INDEX ar_year_history_client_idx ON public.ar_year_history USING btree (client_id, year);
CREATE INDEX ar_year_history_year_idx ON public.ar_year_history USING btree (year_id, version DESC);
CREATE INDEX audit_logs_actor_at ON public.audit_logs USING btree (actor_id, at DESC);
CREATE INDEX audit_logs_at ON public.audit_logs USING btree (at DESC);
CREATE INDEX audit_logs_client_at ON public.audit_logs USING btree (client_id, at DESC);
CREATE INDEX billing_charges_client ON public.billing_charges USING btree (client_id, period);
CREATE UNIQUE INDEX billing_charges_monthly_once ON public.billing_charges USING btree (client_id, period) WHERE ((kind = 'monthly'::text) AND (NOT canceled));
CREATE INDEX billing_payments_client ON public.billing_payments USING btree (client_id, paid_at);
CREATE INDEX debt_installment_requests_client_idx ON public.debt_installment_requests USING btree (client_id);
CREATE INDEX debt_installment_requests_status_idx ON public.debt_installment_requests USING btree (status);
CREATE INDEX doc_dues_link ON public.doc_dues USING btree (pay_link_id);
CREATE INDEX office_fees_client ON public.office_fees USING btree (client_id, entry_date);
CREATE UNIQUE INDEX office_fees_ext_ref ON public.office_fees USING btree (ext_ref) WHERE (ext_ref IS NOT NULL);
CREATE UNIQUE INDEX office_fees_one_charge_per_month ON public.office_fees USING btree (client_id, period) WHERE ((kind = 'charge'::text) AND (period IS NOT NULL));
CREATE INDEX office_pay_links_client ON public.office_pay_links USING btree (client_id);
CREATE INDEX office_so_client ON public.office_standing_orders USING btree (client_id);
CREATE INDEX sign_requests_client_idx ON public.sign_requests USING btree (client_id, created_at DESC);
create view public.billing_balance with (security_invoker=true) as  SELECT c.id AS client_id,
    COALESCE(ch.total, (0)::numeric) AS charged,
    COALESCE(p.total, (0)::numeric) AS paid,
    (COALESCE(ch.total, (0)::numeric) - COALESCE(p.total, (0)::numeric)) AS balance,
    ch.overdue
   FROM ((clients c
     LEFT JOIN ( SELECT billing_charges.client_id,
            sum(billing_charges.amount) AS total,
            sum(billing_charges.amount) FILTER (WHERE (billing_charges.due_date < CURRENT_DATE)) AS overdue
           FROM billing_charges
          WHERE (NOT billing_charges.canceled)
          GROUP BY billing_charges.client_id) ch ON ((ch.client_id = c.id)))
     LEFT JOIN ( SELECT billing_payments.client_id,
            sum(billing_payments.amount) AS total
           FROM billing_payments
          GROUP BY billing_payments.client_id) p ON ((p.client_id = c.id)));
CREATE TRIGGER aa_docplan_gate BEFORE INSERT ON public.acc_documents FOR EACH ROW EXECUTE FUNCTION docplan_gate();
CREATE TRIGGER aa_docplan_gate BEFORE INSERT ON public.acc_expenses FOR EACH ROW EXECUTE FUNCTION docplan_gate();
CREATE TRIGGER acc_client_created AFTER INSERT ON public.clients FOR EACH ROW EXECUTE FUNCTION acc_client_created();
CREATE TRIGGER acc_documents_before_insert BEFORE INSERT ON public.acc_documents FOR EACH ROW EXECUTE FUNCTION acc_documents_before_insert();
CREATE TRIGGER acc_documents_before_update BEFORE UPDATE ON public.acc_documents FOR EACH ROW EXECUTE FUNCTION acc_documents_before_update();
CREATE TRIGGER acc_documents_issuer BEFORE INSERT ON public.acc_documents FOR EACH ROW EXECUTE FUNCTION acc_documents_issuer();
CREATE TRIGGER acc_documents_no_delete BEFORE DELETE ON public.acc_documents FOR EACH ROW EXECUTE FUNCTION acc_no_delete();
CREATE TRIGGER acc_expenses_before_write BEFORE INSERT OR UPDATE ON public.acc_expenses FOR EACH ROW EXECUTE FUNCTION acc_expenses_before_write();
CREATE TRIGGER acc_journal_check BEFORE INSERT OR UPDATE ON public.acc_journal FOR EACH ROW EXECUTE FUNCTION acc_journal_check();
CREATE TRIGGER acc_settings_guard BEFORE UPDATE ON public.acc_settings FOR EACH ROW EXECUTE FUNCTION acc_settings_guard();
CREATE TRIGGER ar_client_tax_before BEFORE INSERT OR UPDATE ON public.ar_client_tax FOR EACH ROW EXECUTE FUNCTION ar_client_tax_before();
CREATE TRIGGER ar_params_touch BEFORE UPDATE ON public.ar_params FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER ar_params_verified BEFORE INSERT OR UPDATE ON public.ar_params FOR EACH ROW EXECUTE FUNCTION ar_params_sync_verified();
CREATE TRIGGER ar_settings_touch BEFORE UPDATE ON public.ar_settings FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER ar_years_guard BEFORE DELETE OR UPDATE ON public.ar_years FOR EACH ROW EXECUTE FUNCTION ar_years_guard();
CREATE TRIGGER ar_years_ready BEFORE INSERT OR UPDATE OF status ON public.ar_years FOR EACH ROW EXECUTE FUNCTION ar_years_ready_guard();
CREATE TRIGGER ar_years_validate BEFORE INSERT OR UPDATE OF data ON public.ar_years FOR EACH ROW EXECUTE FUNCTION ar_years_validate();
CREATE TRIGGER audit_logs_no_change BEFORE DELETE OR UPDATE ON public.audit_logs FOR EACH ROW EXECUTE FUNCTION audit_logs_immutable();
CREATE TRIGGER audit_logs_no_truncate BEFORE TRUNCATE ON public.audit_logs FOR EACH STATEMENT EXECUTE FUNCTION audit_logs_immutable();
CREATE TRIGGER clients_consent_guard BEFORE UPDATE ON public.clients FOR EACH ROW EXECUTE FUNCTION clients_consent_guard();
CREATE TRIGGER clients_touch BEFORE UPDATE ON public.clients FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER debt_installment_requests_updated_at BEFORE UPDATE ON public.debt_installment_requests FOR EACH ROW EXECUTE FUNCTION set_debt_request_updated_at();
CREATE TRIGGER docplan_link_paid AFTER UPDATE ON public.office_pay_links FOR EACH ROW EXECUTE FUNCTION docplan_link_paid();
CREATE TRIGGER on_auth_user_confirmed AFTER UPDATE OF email_confirmed_at ON auth.users FOR EACH ROW EXECUTE FUNCTION handle_user_confirmed();
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION handle_new_user();
CREATE TRIGGER trg_sync_client_to_ar_tax AFTER INSERT OR UPDATE OF business_id, business_type, address ON public.clients FOR EACH ROW EXECUTE FUNCTION sync_client_to_ar_tax();
CREATE TRIGGER zz_audit AFTER INSERT OR DELETE OR UPDATE ON public.office_fees FOR EACH ROW EXECUTE FUNCTION audit_row();
CREATE TRIGGER zz_audit AFTER INSERT OR DELETE OR UPDATE ON public.clients FOR EACH ROW EXECUTE FUNCTION audit_row();
CREATE TRIGGER zz_audit AFTER INSERT OR DELETE OR UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION audit_row();
CREATE TRIGGER zz_audit AFTER INSERT OR DELETE OR UPDATE ON public.acc_settings FOR EACH ROW EXECUTE FUNCTION audit_row();
CREATE TRIGGER zz_audit AFTER INSERT OR DELETE OR UPDATE ON public.acc_documents FOR EACH ROW EXECUTE FUNCTION audit_row();
CREATE TRIGGER zz_audit AFTER INSERT OR DELETE OR UPDATE ON public.acc_expenses FOR EACH ROW EXECUTE FUNCTION audit_row();
CREATE TRIGGER zz_audit AFTER INSERT OR DELETE OR UPDATE ON public.acc_journal FOR EACH ROW EXECUTE FUNCTION audit_row();
CREATE TRIGGER zz_audit AFTER INSERT OR DELETE OR UPDATE ON public.acc_payroll FOR EACH ROW EXECUTE FUNCTION audit_row();
CREATE TRIGGER zz_audit AFTER INSERT OR DELETE OR UPDATE ON public.office_settings FOR EACH ROW EXECUTE FUNCTION audit_row();
CREATE TRIGGER zz_audit AFTER INSERT OR DELETE OR UPDATE ON public.sign_requests FOR EACH ROW EXECUTE FUNCTION audit_row();
CREATE TRIGGER zz_audit AFTER INSERT OR DELETE OR UPDATE ON public.office_standing_orders FOR EACH ROW EXECUTE FUNCTION audit_row();
CREATE TRIGGER zz_audit AFTER INSERT OR DELETE OR UPDATE ON public.office_pay_links FOR EACH ROW EXECUTE FUNCTION audit_row();
CREATE TRIGGER zz_audit AFTER INSERT OR DELETE OR UPDATE ON public.office_fee_plans FOR EACH ROW EXECUTE FUNCTION audit_row();
CREATE TRIGGER zz_audit AFTER INSERT OR DELETE OR UPDATE ON public.billing_clients FOR EACH ROW EXECUTE FUNCTION audit_row();
CREATE TRIGGER zz_audit AFTER INSERT OR DELETE OR UPDATE ON public.debt_installment_requests FOR EACH ROW EXECUTE FUNCTION audit_row();
CREATE TRIGGER zz_audit AFTER INSERT OR DELETE OR UPDATE ON public.ar_upload_links FOR EACH ROW EXECUTE FUNCTION audit_row();
CREATE TRIGGER zz_audit AFTER INSERT OR DELETE OR UPDATE ON public.doc_plans FOR EACH ROW EXECUTE FUNCTION audit_row();
CREATE TRIGGER zz_audit AFTER INSERT OR DELETE OR UPDATE ON public.doc_subscriptions FOR EACH ROW EXECUTE FUNCTION audit_row();
CREATE TRIGGER zz_audit AFTER INSERT OR DELETE OR UPDATE ON public.doc_dues FOR EACH ROW EXECUTE FUNCTION audit_row();
alter table public.acc_accounts enable row level security;
alter table public.acc_contacts enable row level security;
alter table public.acc_documents enable row level security;
alter table public.acc_expenses enable row level security;
alter table public.acc_filings enable row level security;
alter table public.acc_journal enable row level security;
alter table public.acc_payroll enable row level security;
alter table public.acc_settings enable row level security;
alter table public.ar_attachments enable row level security;
alter table public.ar_children enable row level security;
alter table public.ar_client_files enable row level security;
alter table public.ar_client_submissions enable row level security;
alter table public.ar_client_tax enable row level security;
alter table public.ar_params enable row level security;
alter table public.ar_settings enable row level security;
alter table public.ar_upload_links enable row level security;
alter table public.ar_year_history enable row level security;
alter table public.ar_years enable row level security;
alter table public.audit_logs enable row level security;
alter table public.billing_charges enable row level security;
alter table public.billing_clients enable row level security;
alter table public.billing_payments enable row level security;
alter table public.billing_plans enable row level security;
alter table public.clients enable row level security;
alter table public.debt_installment_requests enable row level security;
alter table public.doc_dues enable row level security;
alter table public.doc_plans enable row level security;
alter table public.doc_subscriptions enable row level security;
alter table public.office_fee_plans enable row level security;
alter table public.office_fees enable row level security;
alter table public.office_pay_links enable row level security;
alter table public.office_settings enable row level security;
alter table public.office_standing_orders enable row level security;
alter table public.office_sumit_payments enable row level security;
alter table public.profiles enable row level security;
alter table public.sign_requests enable row level security;
create policy "acc_accounts admin" on public.acc_accounts as PERMISSIVE for ALL to authenticated using ((( SELECT is_admin() AS is_admin) AND ((client_id IS NULL) OR ( SELECT office_can(acc_accounts.client_id) AS office_can)))) with check ((( SELECT is_admin() AS is_admin) AND ((client_id IS NULL) OR ( SELECT office_can(acc_accounts.client_id) AS office_can))));
create policy "acc_accounts read" on public.acc_accounts as PERMISSIVE for SELECT to authenticated using (((client_id IS NULL) OR (client_id IN ( SELECT my_client_ids() AS my_client_ids))));
create policy "acc_contacts admin" on public.acc_contacts as PERMISSIVE for ALL to authenticated using (( SELECT office_can(acc_contacts.client_id) AS office_can)) with check (( SELECT office_can(acc_contacts.client_id) AS office_can));
create policy "acc_contacts self" on public.acc_contacts as PERMISSIVE for ALL to authenticated using ((client_id IN ( SELECT my_client_ids() AS my_client_ids))) with check ((client_id IN ( SELECT my_client_ids() AS my_client_ids)));
create policy "acc_documents admin" on public.acc_documents as PERMISSIVE for ALL to authenticated using (( SELECT office_can(acc_documents.client_id) AS office_can)) with check (( SELECT office_can(acc_documents.client_id) AS office_can));
create policy "acc_documents self insert" on public.acc_documents as PERMISSIVE for INSERT to authenticated with check ((client_id IN ( SELECT my_client_ids() AS my_client_ids)));
create policy "acc_documents self read" on public.acc_documents as PERMISSIVE for SELECT to authenticated using ((client_id IN ( SELECT my_client_ids() AS my_client_ids)));
create policy "acc_documents self update" on public.acc_documents as PERMISSIVE for UPDATE to authenticated using ((client_id IN ( SELECT my_client_ids() AS my_client_ids))) with check ((client_id IN ( SELECT my_client_ids() AS my_client_ids)));
create policy "acc_expenses admin" on public.acc_expenses as PERMISSIVE for ALL to authenticated using (( SELECT office_can(acc_expenses.client_id) AS office_can)) with check (( SELECT office_can(acc_expenses.client_id) AS office_can));
create policy "acc_expenses self delete" on public.acc_expenses as PERMISSIVE for DELETE to authenticated using (((client_id IN ( SELECT my_client_ids() AS my_client_ids)) AND (status = 'pending'::text)));
create policy "acc_expenses self insert" on public.acc_expenses as PERMISSIVE for INSERT to authenticated with check ((client_id IN ( SELECT my_client_ids() AS my_client_ids)));
create policy "acc_expenses self read" on public.acc_expenses as PERMISSIVE for SELECT to authenticated using ((client_id IN ( SELECT my_client_ids() AS my_client_ids)));
create policy "acc_expenses self update" on public.acc_expenses as PERMISSIVE for UPDATE to authenticated using (((client_id IN ( SELECT my_client_ids() AS my_client_ids)) AND (status = 'pending'::text))) with check ((client_id IN ( SELECT my_client_ids() AS my_client_ids)));
create policy "acc_filings admin" on public.acc_filings as PERMISSIVE for ALL to authenticated using (( SELECT office_can(acc_filings.client_id) AS office_can)) with check (( SELECT office_can(acc_filings.client_id) AS office_can));
create policy "acc_journal admin" on public.acc_journal as PERMISSIVE for ALL to authenticated using (( SELECT office_can(acc_journal.client_id) AS office_can)) with check (( SELECT office_can(acc_journal.client_id) AS office_can));
create policy "acc_payroll admin" on public.acc_payroll as PERMISSIVE for ALL to authenticated using (( SELECT office_can(acc_payroll.client_id) AS office_can)) with check (( SELECT office_can(acc_payroll.client_id) AS office_can));
create policy "acc_settings admin" on public.acc_settings as PERMISSIVE for ALL to authenticated using (( SELECT office_can(acc_settings.client_id) AS office_can)) with check (( SELECT office_can(acc_settings.client_id) AS office_can));
create policy "acc_settings self read" on public.acc_settings as PERMISSIVE for SELECT to authenticated using ((client_id IN ( SELECT my_client_ids() AS my_client_ids)));
create policy "acc_settings self update" on public.acc_settings as PERMISSIVE for UPDATE to authenticated using ((client_id IN ( SELECT my_client_ids() AS my_client_ids))) with check ((client_id IN ( SELECT my_client_ids() AS my_client_ids)));
create policy "ar_attachments admin" on public.ar_attachments as PERMISSIVE for ALL to public using (( SELECT office_can(ar_attachments.client_id) AS office_can)) with check (( SELECT office_can(ar_attachments.client_id) AS office_can));
create policy "ar_children admin" on public.ar_children as PERMISSIVE for ALL to authenticated using (( SELECT office_can(ar_children.client_id) AS office_can)) with check (( SELECT office_can(ar_children.client_id) AS office_can));
create policy "ar_children self read" on public.ar_children as PERMISSIVE for SELECT to authenticated using ((client_id IN ( SELECT my_client_ids() AS my_client_ids)));
create policy "ar_client_files admin" on public.ar_client_files as PERMISSIVE for ALL to public using (( SELECT office_can(ar_client_files.client_id) AS office_can)) with check (( SELECT office_can(ar_client_files.client_id) AS office_can));
create policy "ar_client_files self read" on public.ar_client_files as PERMISSIVE for SELECT to public using ((client_id IN ( SELECT my_client_ids() AS my_client_ids)));
create policy "ar_client_submissions admin" on public.ar_client_submissions as PERMISSIVE for ALL to public using (( SELECT office_can(ar_client_submissions.client_id) AS office_can)) with check (( SELECT office_can(ar_client_submissions.client_id) AS office_can));
create policy "ar_client_submissions self read" on public.ar_client_submissions as PERMISSIVE for SELECT to public using ((client_id IN ( SELECT my_client_ids() AS my_client_ids)));
create policy "ar_client_tax admin" on public.ar_client_tax as PERMISSIVE for ALL to authenticated using (( SELECT office_can(ar_client_tax.client_id) AS office_can)) with check (( SELECT office_can(ar_client_tax.client_id) AS office_can));
create policy "ar_client_tax self read" on public.ar_client_tax as PERMISSIVE for SELECT to authenticated using ((client_id IN ( SELECT my_client_ids() AS my_client_ids)));
create policy "ar_params admin" on public.ar_params as PERMISSIVE for ALL to authenticated using (( SELECT is_admin() AS is_admin)) with check (( SELECT is_admin() AS is_admin));
create policy "ar_settings admin" on public.ar_settings as PERMISSIVE for ALL to authenticated using (( SELECT is_admin() AS is_admin)) with check (( SELECT is_admin() AS is_admin));
create policy "ar_upload_links admin" on public.ar_upload_links as PERMISSIVE for ALL to public using (( SELECT office_can(ar_upload_links.client_id) AS office_can)) with check (( SELECT office_can(ar_upload_links.client_id) AS office_can));
create policy "ar_year_history admin read" on public.ar_year_history as PERMISSIVE for SELECT to authenticated using (( SELECT office_can(ar_year_history.client_id) AS office_can));
create policy "ar_years admin" on public.ar_years as PERMISSIVE for ALL to authenticated using (( SELECT office_can(ar_years.client_id) AS office_can)) with check (( SELECT office_can(ar_years.client_id) AS office_can));
create policy "ar_years self read" on public.ar_years as PERMISSIVE for SELECT to authenticated using ((client_id IN ( SELECT my_client_ids() AS my_client_ids)));
create policy "audit office read" on public.audit_logs as PERMISSIVE for SELECT to authenticated using ((( SELECT is_admin() AS is_admin) AND ((client_id IS NULL) OR ( SELECT office_can(audit_logs.client_id) AS office_can))));
create policy "audit self read" on public.audit_logs as PERMISSIVE for SELECT to authenticated using ((client_id IN ( SELECT my_client_ids() AS my_client_ids)));
create policy "charges admin all" on public.billing_charges as PERMISSIVE for ALL to public using (( SELECT is_admin() AS is_admin)) with check (( SELECT is_admin() AS is_admin));
create policy "charges self read" on public.billing_charges as PERMISSIVE for SELECT to authenticated using ((client_id IN ( SELECT my_client_ids() AS my_client_ids)));
create policy "bclients admin all" on public.billing_clients as PERMISSIVE for ALL to public using (( SELECT is_admin() AS is_admin)) with check (( SELECT is_admin() AS is_admin));
create policy "bclients self read" on public.billing_clients as PERMISSIVE for SELECT to authenticated using ((client_id IN ( SELECT my_client_ids() AS my_client_ids)));
create policy "payments admin all" on public.billing_payments as PERMISSIVE for ALL to public using (( SELECT is_admin() AS is_admin)) with check (( SELECT is_admin() AS is_admin));
create policy "payments self read" on public.billing_payments as PERMISSIVE for SELECT to authenticated using ((client_id IN ( SELECT my_client_ids() AS my_client_ids)));
create policy "plans admin all" on public.billing_plans as PERMISSIVE for ALL to public using (( SELECT is_admin() AS is_admin)) with check (( SELECT is_admin() AS is_admin));
create policy "plans read" on public.billing_plans as PERMISSIVE for SELECT to public using (((auth.uid() IS NOT NULL) AND active));
create policy "clients admin delete" on public.clients as PERMISSIVE for DELETE to authenticated using ((( SELECT is_admin() AS is_admin) AND office_access AND (NOT self_signup)));
create policy "clients admin insert" on public.clients as PERMISSIVE for INSERT to authenticated with check ((( SELECT is_admin() AS is_admin) AND office_access AND (NOT self_signup)));
create policy "clients admin read" on public.clients as PERMISSIVE for SELECT to authenticated using ((( SELECT is_admin() AS is_admin) AND office_access));
create policy "clients admin update" on public.clients as PERMISSIVE for UPDATE to authenticated using ((( SELECT is_admin() AS is_admin) AND office_access)) with check ((( SELECT is_admin() AS is_admin) AND office_access));
create policy "clients self read" on public.clients as PERMISSIVE for SELECT to authenticated using (((user_id = ( SELECT auth.uid() AS uid)) AND ( SELECT mfa_ok() AS mfa_ok)));
create policy "debt requests office" on public.debt_installment_requests as PERMISSIVE for ALL to authenticated using (( SELECT is_admin() AS is_admin)) with check (( SELECT is_admin() AS is_admin));
create policy "doc_dues office read" on public.doc_dues as PERMISSIVE for SELECT to authenticated using (( SELECT is_admin() AS is_admin));
create policy "doc_plans admin" on public.doc_plans as PERMISSIVE for ALL to authenticated using (( SELECT is_admin() AS is_admin)) with check (( SELECT is_admin() AS is_admin));
create policy "doc_plans read" on public.doc_plans as PERMISSIVE for SELECT to authenticated using ((active OR ( SELECT is_admin() AS is_admin)));
create policy "doc_subscriptions office read" on public.doc_subscriptions as PERMISSIVE for SELECT to authenticated using (( SELECT is_admin() AS is_admin));
create policy "fee plans office" on public.office_fee_plans as PERMISSIVE for ALL to authenticated using (is_admin()) with check (is_admin());
create policy "fees office" on public.office_fees as PERMISSIVE for ALL to authenticated using (is_admin()) with check (is_admin());
create policy "pay links office" on public.office_pay_links as PERMISSIVE for ALL to authenticated using (is_admin()) with check (is_admin());
create policy "office settings admin" on public.office_settings as PERMISSIVE for ALL to authenticated using (( SELECT is_admin() AS is_admin)) with check (( SELECT is_admin() AS is_admin));
create policy "so office" on public.office_standing_orders as PERMISSIVE for ALL to authenticated using (is_admin()) with check (is_admin());
create policy "sumit pay office" on public.office_sumit_payments as PERMISSIVE for SELECT to authenticated using (is_admin());
create policy "profiles admin update" on public.profiles as PERMISSIVE for UPDATE to authenticated using (( SELECT is_admin() AS is_admin)) with check (( SELECT is_admin() AS is_admin));
create policy "profiles self read" on public.profiles as PERMISSIVE for SELECT to authenticated using (((id = auth.uid()) OR ( SELECT is_admin() AS is_admin)));
create policy "sign requests office" on public.sign_requests as PERMISSIVE for ALL to authenticated using (( SELECT is_admin() AS is_admin)) with check (( SELECT is_admin() AS is_admin));
revoke all on public.acc_accounts from public,anon,authenticated; grant INSERT,SELECT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN on public.acc_accounts to service_role; grant INSERT,SELECT,UPDATE,DELETE,MAINTAIN on public.acc_accounts to authenticated;
revoke all on public.acc_contacts from public,anon,authenticated; grant INSERT,SELECT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN on public.acc_contacts to service_role; grant INSERT,SELECT,UPDATE,DELETE,MAINTAIN on public.acc_contacts to authenticated;
revoke all on public.acc_documents from public,anon,authenticated; grant INSERT,SELECT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN on public.acc_documents to service_role; grant INSERT,SELECT,UPDATE,DELETE,MAINTAIN on public.acc_documents to authenticated;
revoke all on public.acc_expenses from public,anon,authenticated; grant INSERT,SELECT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN on public.acc_expenses to service_role; grant INSERT,SELECT,UPDATE,DELETE,MAINTAIN on public.acc_expenses to authenticated;
revoke all on public.acc_filings from public,anon,authenticated; grant INSERT,SELECT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN on public.acc_filings to service_role; grant INSERT,SELECT,UPDATE,DELETE,MAINTAIN on public.acc_filings to authenticated;
revoke all on public.acc_journal from public,anon,authenticated; grant INSERT,SELECT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN on public.acc_journal to service_role; grant INSERT,SELECT,UPDATE,DELETE,MAINTAIN on public.acc_journal to authenticated;
revoke all on public.acc_payroll from public,anon,authenticated; grant INSERT,SELECT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN on public.acc_payroll to service_role; grant INSERT,SELECT,UPDATE,DELETE,MAINTAIN on public.acc_payroll to authenticated;
revoke all on public.acc_settings from public,anon,authenticated; grant INSERT,SELECT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN on public.acc_settings to service_role; grant INSERT,SELECT,UPDATE,DELETE,MAINTAIN on public.acc_settings to authenticated;
revoke all on public.ar_attachments from public,anon,authenticated; grant INSERT,SELECT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN on public.ar_attachments to service_role; grant INSERT,SELECT,UPDATE,DELETE,MAINTAIN on public.ar_attachments to authenticated;
revoke all on public.ar_children from public,anon,authenticated; grant INSERT,SELECT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN on public.ar_children to service_role; grant INSERT,SELECT,UPDATE,DELETE,MAINTAIN on public.ar_children to authenticated;
revoke all on public.ar_client_files from public,anon,authenticated; grant INSERT,SELECT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN on public.ar_client_files to service_role; grant INSERT,SELECT,UPDATE,DELETE,MAINTAIN on public.ar_client_files to authenticated;
revoke all on public.ar_client_submissions from public,anon,authenticated; grant INSERT,SELECT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN on public.ar_client_submissions to service_role; grant INSERT,SELECT,UPDATE,DELETE,MAINTAIN on public.ar_client_submissions to authenticated;
revoke all on public.ar_client_tax from public,anon,authenticated; grant INSERT,SELECT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN on public.ar_client_tax to service_role; grant INSERT,SELECT,UPDATE,DELETE,MAINTAIN on public.ar_client_tax to authenticated;
revoke all on public.ar_params from public,anon,authenticated; grant INSERT,SELECT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN on public.ar_params to service_role; grant INSERT,SELECT,UPDATE,DELETE,MAINTAIN on public.ar_params to authenticated;
revoke all on public.ar_settings from public,anon,authenticated; grant INSERT,SELECT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN on public.ar_settings to service_role; grant INSERT,SELECT,UPDATE,DELETE,MAINTAIN on public.ar_settings to authenticated;
revoke all on public.ar_upload_links from public,anon,authenticated; grant INSERT,SELECT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN on public.ar_upload_links to service_role; grant INSERT,SELECT,UPDATE,DELETE,MAINTAIN on public.ar_upload_links to authenticated;
revoke all on public.ar_year_history from public,anon,authenticated; grant INSERT,SELECT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN on public.ar_year_history to service_role; grant INSERT,SELECT,UPDATE,DELETE,MAINTAIN on public.ar_year_history to authenticated;
revoke all on public.ar_year_history_id_seq from public,anon,authenticated; grant SELECT,UPDATE,USAGE on public.ar_year_history_id_seq to service_role; grant SELECT,UPDATE,USAGE on public.ar_year_history_id_seq to authenticated;
revoke all on public.ar_years from public,anon,authenticated; grant INSERT,SELECT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN on public.ar_years to service_role; grant INSERT,SELECT,UPDATE,DELETE,MAINTAIN on public.ar_years to authenticated;
revoke all on public.audit_logs from public,anon,authenticated; grant SELECT on public.audit_logs to authenticated; grant INSERT,SELECT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN on public.audit_logs to service_role;
revoke all on public.audit_logs_id_seq from public,anon,authenticated; grant SELECT,UPDATE,USAGE on public.audit_logs_id_seq to service_role; grant SELECT,UPDATE,USAGE on public.audit_logs_id_seq to authenticated;
revoke all on public.billing_balance from public,anon,authenticated; grant INSERT,SELECT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN on public.billing_balance to service_role; grant INSERT,SELECT,UPDATE,DELETE,MAINTAIN on public.billing_balance to authenticated;
revoke all on public.billing_charges from public,anon,authenticated; grant INSERT,SELECT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN on public.billing_charges to service_role; grant INSERT,SELECT,UPDATE,DELETE,MAINTAIN on public.billing_charges to authenticated;
revoke all on public.billing_clients from public,anon,authenticated; grant INSERT,SELECT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN on public.billing_clients to service_role; grant INSERT,SELECT,UPDATE,DELETE,MAINTAIN on public.billing_clients to authenticated;
revoke all on public.billing_payments from public,anon,authenticated; grant INSERT,SELECT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN on public.billing_payments to service_role; grant INSERT,SELECT,UPDATE,DELETE,MAINTAIN on public.billing_payments to authenticated;
revoke all on public.billing_plans from public,anon,authenticated; grant INSERT,SELECT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN on public.billing_plans to service_role; grant INSERT,SELECT,UPDATE,DELETE,MAINTAIN on public.billing_plans to authenticated;
revoke all on public.clients from public,anon,authenticated; grant INSERT,SELECT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN on public.clients to service_role; grant INSERT,SELECT,UPDATE,DELETE,MAINTAIN on public.clients to authenticated;
revoke all on public.debt_installment_requests from public,anon,authenticated; grant INSERT,SELECT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN on public.debt_installment_requests to service_role; grant INSERT,SELECT,UPDATE,DELETE,MAINTAIN on public.debt_installment_requests to authenticated;
revoke all on public.doc_dues from public,anon,authenticated; grant SELECT on public.doc_dues to authenticated; grant INSERT,SELECT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN on public.doc_dues to service_role;
revoke all on public.doc_plans from public,anon,authenticated; grant INSERT,SELECT,UPDATE,DELETE on public.doc_plans to authenticated; grant INSERT,SELECT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN on public.doc_plans to service_role;
revoke all on public.doc_subscriptions from public,anon,authenticated; grant SELECT on public.doc_subscriptions to authenticated; grant INSERT,SELECT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN on public.doc_subscriptions to service_role;
revoke all on public.office_fee_plans from public,anon,authenticated; grant INSERT,SELECT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN on public.office_fee_plans to service_role; grant INSERT,SELECT,UPDATE,DELETE,MAINTAIN on public.office_fee_plans to authenticated;
revoke all on public.office_fees from public,anon,authenticated; grant INSERT,SELECT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN on public.office_fees to service_role; grant INSERT,SELECT,UPDATE,DELETE,MAINTAIN on public.office_fees to authenticated;
revoke all on public.office_pay_links from public,anon,authenticated; grant INSERT,SELECT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN on public.office_pay_links to service_role; grant INSERT,SELECT,UPDATE,DELETE,MAINTAIN on public.office_pay_links to authenticated;
revoke all on public.office_settings from public,anon,authenticated; grant INSERT,SELECT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN on public.office_settings to service_role; grant INSERT,SELECT,UPDATE,DELETE,MAINTAIN on public.office_settings to authenticated;
revoke all on public.office_standing_orders from public,anon,authenticated; grant INSERT,SELECT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN on public.office_standing_orders to service_role; grant INSERT,SELECT,UPDATE,DELETE,MAINTAIN on public.office_standing_orders to authenticated;
revoke all on public.office_sumit_payments from public,anon,authenticated; grant INSERT,SELECT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN on public.office_sumit_payments to service_role; grant INSERT,SELECT,UPDATE,DELETE,MAINTAIN on public.office_sumit_payments to authenticated;
revoke all on public.profiles from public,anon,authenticated; grant INSERT,SELECT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN on public.profiles to service_role; grant INSERT,SELECT,UPDATE,DELETE,MAINTAIN on public.profiles to authenticated;
revoke all on public.sign_requests from public,anon,authenticated; grant INSERT,SELECT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN on public.sign_requests to service_role; grant INSERT,SELECT,UPDATE,DELETE,MAINTAIN on public.sign_requests to authenticated;
revoke all on function acc_accept_connection(uuid) from public,anon,authenticated; grant execute on function acc_accept_connection(uuid) to authenticated; grant execute on function acc_accept_connection(uuid) to service_role;
revoke all on function acc_client_created() from public,anon,authenticated; grant execute on function acc_client_created() to service_role;
revoke all on function acc_doc_label(text) from public,anon,authenticated; grant execute on function acc_doc_label(text) to public; grant execute on function acc_doc_label(text) to anon; grant execute on function acc_doc_label(text) to authenticated; grant execute on function acc_doc_label(text) to service_role;
revoke all on function acc_documents_before_insert() from public,anon,authenticated; grant execute on function acc_documents_before_insert() to service_role;
revoke all on function acc_documents_before_update() from public,anon,authenticated; grant execute on function acc_documents_before_update() to public; grant execute on function acc_documents_before_update() to anon; grant execute on function acc_documents_before_update() to authenticated; grant execute on function acc_documents_before_update() to service_role;
revoke all on function acc_documents_issuer() from public,anon,authenticated; grant execute on function acc_documents_issuer() to service_role;
revoke all on function acc_entity_from_label(text) from public,anon,authenticated; grant execute on function acc_entity_from_label(text) to public; grant execute on function acc_entity_from_label(text) to anon; grant execute on function acc_entity_from_label(text) to authenticated; grant execute on function acc_entity_from_label(text) to service_role;
revoke all on function acc_expenses_before_write() from public,anon,authenticated; grant execute on function acc_expenses_before_write() to service_role;
revoke all on function acc_filing_amount(uuid) from public,anon,authenticated; grant execute on function acc_filing_amount(uuid) to authenticated; grant execute on function acc_filing_amount(uuid) to service_role;
revoke all on function acc_filings_board(date,date,text) from public,anon,authenticated; grant execute on function acc_filings_board(date,date,text) to authenticated; grant execute on function acc_filings_board(date,date,text) to service_role;
revoke all on function acc_generate_filings(integer,boolean) from public,anon,authenticated; grant execute on function acc_generate_filings(integer,boolean) to authenticated; grant execute on function acc_generate_filings(integer,boolean) to service_role;
revoke all on function acc_import_clients(jsonb) from public,anon,authenticated; grant execute on function acc_import_clients(jsonb) to authenticated; grant execute on function acc_import_clients(jsonb) to service_role;
revoke all on function acc_is_vat_dealer(uuid) from public,anon,authenticated; grant execute on function acc_is_vat_dealer(uuid) to service_role;
revoke all on function acc_journal_check() from public,anon,authenticated; grant execute on function acc_journal_check() to public; grant execute on function acc_journal_check() to anon; grant execute on function acc_journal_check() to authenticated; grant execute on function acc_journal_check() to service_role;
revoke all on function acc_ledger(uuid,date,date) from public,anon,authenticated; grant execute on function acc_ledger(uuid,date,date) to authenticated; grant execute on function acc_ledger(uuid,date,date) to service_role;
revoke all on function acc_ledger_raw(uuid,date,date) from public,anon,authenticated; grant execute on function acc_ledger_raw(uuid,date,date) to service_role;
revoke all on function acc_no_delete() from public,anon,authenticated; grant execute on function acc_no_delete() to public; grant execute on function acc_no_delete() to anon; grant execute on function acc_no_delete() to authenticated; grant execute on function acc_no_delete() to service_role;
revoke all on function acc_office_overview(integer) from public,anon,authenticated; grant execute on function acc_office_overview(integer) to authenticated; grant execute on function acc_office_overview(integer) to service_role;
revoke all on function acc_office_overview_raw(integer) from public,anon,authenticated; grant execute on function acc_office_overview_raw(integer) to service_role;
revoke all on function acc_profit_loss(uuid,date,date) from public,anon,authenticated; grant execute on function acc_profit_loss(uuid,date,date) to authenticated; grant execute on function acc_profit_loss(uuid,date,date) to service_role;
revoke all on function acc_register_business(jsonb) from public,anon,authenticated; grant execute on function acc_register_business(jsonb) to authenticated; grant execute on function acc_register_business(jsonb) to service_role;
revoke all on function acc_require_office() from public,anon,authenticated; grant execute on function acc_require_office() to authenticated; grant execute on function acc_require_office() to service_role;
revoke all on function acc_set_office_access(boolean) from public,anon,authenticated; grant execute on function acc_set_office_access(boolean) to authenticated; grant execute on function acc_set_office_access(boolean) to service_role;
revoke all on function acc_settings_guard() from public,anon,authenticated; grant execute on function acc_settings_guard() to public; grant execute on function acc_settings_guard() to anon; grant execute on function acc_settings_guard() to authenticated; grant execute on function acc_settings_guard() to service_role;
revoke all on function acc_trial_balance(uuid,date,date) from public,anon,authenticated; grant execute on function acc_trial_balance(uuid,date,date) to authenticated; grant execute on function acc_trial_balance(uuid,date,date) to service_role;
revoke all on function acc_vat_report(uuid,date,date) from public,anon,authenticated; grant execute on function acc_vat_report(uuid,date,date) to authenticated; grant execute on function acc_vat_report(uuid,date,date) to service_role;
revoke all on function acc_vat_report_raw(uuid,date,date) from public,anon,authenticated; grant execute on function acc_vat_report_raw(uuid,date,date) to service_role;
revoke all on function ar_books_pl(uuid,integer) from public,anon,authenticated; grant execute on function ar_books_pl(uuid,integer) to authenticated; grant execute on function ar_books_pl(uuid,integer) to service_role;
revoke all on function ar_client_tax_before() from public,anon,authenticated; grant execute on function ar_client_tax_before() to service_role;
revoke all on function ar_get_upload_link(uuid,integer) from public,anon,authenticated; grant execute on function ar_get_upload_link(uuid,integer) to authenticated; grant execute on function ar_get_upload_link(uuid,integer) to service_role;
revoke all on function ar_num(jsonb) from public,anon,authenticated; grant execute on function ar_num(jsonb) to public; grant execute on function ar_num(jsonb) to anon; grant execute on function ar_num(jsonb) to authenticated; grant execute on function ar_num(jsonb) to service_role;
revoke all on function ar_num_rows(jsonb,text[]) from public,anon,authenticated; grant execute on function ar_num_rows(jsonb,text[]) to public; grant execute on function ar_num_rows(jsonb,text[]) to anon; grant execute on function ar_num_rows(jsonb,text[]) to authenticated; grant execute on function ar_num_rows(jsonb,text[]) to service_role;
revoke all on function ar_num_who(jsonb) from public,anon,authenticated; grant execute on function ar_num_who(jsonb) to public; grant execute on function ar_num_who(jsonb) to anon; grant execute on function ar_num_who(jsonb) to authenticated; grant execute on function ar_num_who(jsonb) to service_role;
revoke all on function ar_params_sync_verified() from public,anon,authenticated; grant execute on function ar_params_sync_verified() to service_role;
revoke all on function ar_sync_submission(uuid) from public,anon,authenticated; grant execute on function ar_sync_submission(uuid) to authenticated; grant execute on function ar_sync_submission(uuid) to service_role;
revoke all on function ar_sync_submission_internal(uuid) from public,anon,authenticated; grant execute on function ar_sync_submission_internal(uuid) to service_role;
revoke all on function ar_years_guard() from public,anon,authenticated; grant execute on function ar_years_guard() to service_role;
revoke all on function ar_years_ready_guard() from public,anon,authenticated; grant execute on function ar_years_ready_guard() to service_role;
revoke all on function ar_years_validate() from public,anon,authenticated; grant execute on function ar_years_validate() to service_role;
revoke all on function audit_logs_immutable() from public,anon,authenticated; grant execute on function audit_logs_immutable() to public; grant execute on function audit_logs_immutable() to authenticated; grant execute on function audit_logs_immutable() to service_role;
revoke all on function audit_row() from public,anon,authenticated; grant execute on function audit_row() to service_role;
revoke all on function billing_generate_month(date) from public,anon,authenticated; grant execute on function billing_generate_month(date) to authenticated; grant execute on function billing_generate_month(date) to service_role;
revoke all on function clients_consent_guard() from public,anon,authenticated; grant execute on function clients_consent_guard() to public; grant execute on function clients_consent_guard() to anon; grant execute on function clients_consent_guard() to authenticated; grant execute on function clients_consent_guard() to service_role;
revoke all on function docplan_blocked(uuid) from public,anon,authenticated; grant execute on function docplan_blocked(uuid) to service_role;
revoke all on function docplan_board(date) from public,anon,authenticated; grant execute on function docplan_board(date) to service_role; grant execute on function docplan_board(date) to authenticated;
revoke all on function docplan_ensure(uuid) from public,anon,authenticated; grant execute on function docplan_ensure(uuid) to service_role;
revoke all on function docplan_gate() from public,anon,authenticated; grant execute on function docplan_gate() to service_role;
revoke all on function docplan_link_paid() from public,anon,authenticated; grant execute on function docplan_link_paid() to service_role;
revoke all on function docplan_my() from public,anon,authenticated; grant execute on function docplan_my() to service_role; grant execute on function docplan_my() to authenticated;
revoke all on function docplan_pay() from public,anon,authenticated; grant execute on function docplan_pay() to service_role; grant execute on function docplan_pay() to authenticated;
revoke all on function docplan_public() from public,anon,authenticated; grant execute on function docplan_public() to authenticated; grant execute on function docplan_public() to service_role; grant execute on function docplan_public() to anon;
revoke all on function docplan_request(uuid) from public,anon,authenticated; grant execute on function docplan_request(uuid) to service_role; grant execute on function docplan_request(uuid) to authenticated;
revoke all on function docplan_set(uuid,uuid,boolean) from public,anon,authenticated; grant execute on function docplan_set(uuid,uuid,boolean) to service_role; grant execute on function docplan_set(uuid,uuid,boolean) to authenticated;
revoke all on function docplan_settle(uuid,text) from public,anon,authenticated; grant execute on function docplan_settle(uuid,text) to service_role; grant execute on function docplan_settle(uuid,text) to authenticated;
revoke all on function docplan_today() from public,anon,authenticated; grant execute on function docplan_today() to service_role;
revoke all on function docplan_used(uuid,date) from public,anon,authenticated; grant execute on function docplan_used(uuid,date) to service_role;
revoke all on function fees_board() from public,anon,authenticated; grant execute on function fees_board() to authenticated; grant execute on function fees_board() to service_role;
revoke all on function fees_charge_month(text) from public,anon,authenticated; grant execute on function fees_charge_month(text) to authenticated; grant execute on function fees_charge_month(text) to service_role;
revoke all on function fees_set_opening(jsonb,date) from public,anon,authenticated; grant execute on function fees_set_opening(jsonb,date) to authenticated; grant execute on function fees_set_opening(jsonb,date) to service_role;
revoke all on function fees_set_plan(uuid,numeric,boolean) from public,anon,authenticated; grant execute on function fees_set_plan(uuid,numeric,boolean) to authenticated; grant execute on function fees_set_plan(uuid,numeric,boolean) to service_role;
revoke all on function handle_new_user() from public,anon,authenticated; grant execute on function handle_new_user() to service_role;
revoke all on function handle_user_confirmed() from public,anon,authenticated; grant execute on function handle_user_confirmed() to service_role;
revoke all on function is_admin() from public,anon,authenticated; grant execute on function is_admin() to authenticated; grant execute on function is_admin() to service_role;
revoke all on function link_confirmed_user(uuid,text) from public,anon,authenticated; grant execute on function link_confirmed_user(uuid,text) to service_role;
revoke all on function mfa_ok() from public,anon,authenticated; grant execute on function mfa_ok() to authenticated; grant execute on function mfa_ok() to service_role;
revoke all on function my_client_ids() from public,anon,authenticated; grant execute on function my_client_ids() to authenticated; grant execute on function my_client_ids() to service_role;
revoke all on function my_security_state() from public,anon,authenticated; grant execute on function my_security_state() to authenticated; grant execute on function my_security_state() to service_role;
revoke all on function office_can(uuid) from public,anon,authenticated; grant execute on function office_can(uuid) to authenticated; grant execute on function office_can(uuid) to service_role;
revoke all on function set_debt_request_updated_at() from public,anon,authenticated; grant execute on function set_debt_request_updated_at() to public; grant execute on function set_debt_request_updated_at() to anon; grant execute on function set_debt_request_updated_at() to authenticated; grant execute on function set_debt_request_updated_at() to service_role;
revoke all on function so_board() from public,anon,authenticated; grant execute on function so_board() to authenticated; grant execute on function so_board() to service_role;
revoke all on function staff_add(text) from public,anon,authenticated; grant execute on function staff_add(text) to authenticated; grant execute on function staff_add(text) to service_role;
revoke all on function staff_list() from public,anon,authenticated; grant execute on function staff_list() to authenticated; grant execute on function staff_list() to service_role;
revoke all on function staff_remove(text) from public,anon,authenticated; grant execute on function staff_remove(text) to authenticated; grant execute on function staff_remove(text) to service_role;
revoke all on function sync_client_to_ar_tax() from public,anon,authenticated; grant execute on function sync_client_to_ar_tax() to public; grant execute on function sync_client_to_ar_tax() to authenticated; grant execute on function sync_client_to_ar_tax() to service_role;
revoke all on function touch_updated_at() from public,anon,authenticated; grant execute on function touch_updated_at() to public; grant execute on function touch_updated_at() to anon; grant execute on function touch_updated_at() to authenticated; grant execute on function touch_updated_at() to service_role;

-- Security test: paste into Supabase > SQL Editor and run. Applies the 3 migrations, runs attack attempts
-- with a fake user, then ROLLS EVERYTHING BACK. The result appears as an error message starting with RESULTS.
begin;
revoke all on all tables    in schema public from anon;
revoke all on all sequences in schema public from anon;
revoke truncate, trigger, references on all tables in schema public from authenticated;
grant  execute on function public.is_admin(), public.my_client_ids(), public.office_can(uuid) to authenticated, service_role;
revoke execute on function public.is_admin(), public.my_client_ids(), public.office_can(uuid) from public, anon;
alter default privileges for role postgres in schema public revoke all on tables    from anon;
alter default privileges for role postgres in schema public revoke all on sequences from anon;
alter default privileges for role postgres in schema public revoke execute on functions from anon, public;
alter default privileges for role postgres in schema public revoke truncate, trigger, references on tables from authenticated;
drop policy if exists "charges self read"  on public.billing_charges;
drop policy if exists "bclients self read" on public.billing_clients;
drop policy if exists "payments self read" on public.billing_payments;
create policy "charges self read"  on public.billing_charges  for select to authenticated using (client_id in (select public.my_client_ids()));
create policy "bclients self read" on public.billing_clients  for select to authenticated using (client_id in (select public.my_client_ids()));
create policy "payments self read" on public.billing_payments for select to authenticated using (client_id in (select public.my_client_ids()));
create table if not exists public.audit_logs (
  id         bigint generated always as identity primary key,
  at         timestamptz not null default now(),
  actor_id   uuid,
  actor_role text,
  action     text not null,           -- insert / update / delete
  entity     text not null,           -- table name
  entity_id  text,
  client_id  uuid,                    -- the business the record belongs to, when there is one
  changes    jsonb,                   -- full row on insert/delete, {field:{old,new}} on update
  ip         text
);
create index if not exists audit_logs_client_at on public.audit_logs (client_id, at desc);
create index if not exists audit_logs_at        on public.audit_logs (at desc);
create index if not exists audit_logs_actor_at  on public.audit_logs (actor_id, at desc);
alter table public.audit_logs enable row level security;
revoke all on public.audit_logs from public, anon, authenticated;
grant select on public.audit_logs to authenticated;
create policy "audit office read" on public.audit_logs for select to authenticated
  using ((select public.is_admin()) and (client_id is null or (select public.office_can(client_id))));
create policy "audit self read"   on public.audit_logs for select to authenticated using (client_id in (select public.my_client_ids()));
create or replace function public.audit_logs_immutable() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'יומן הביקורת אינו ניתן לשינוי או למחיקה';
end $$;
drop trigger if exists audit_logs_no_change   on public.audit_logs;
drop trigger if exists audit_logs_no_truncate on public.audit_logs;
create trigger audit_logs_no_change   before update or delete on public.audit_logs for each row       execute function public.audit_logs_immutable();
create trigger audit_logs_no_truncate before truncate         on public.audit_logs for each statement execute function public.audit_logs_immutable();
create or replace function public.audit_row() returns trigger
language plpgsql security definer set search_path = '' as $$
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
    if diff is null then return new; end if;            -- nothing really changed
  else
    diff := r;
  end if;
  -- never keep secrets in the log
  diff := diff - 'token' - 'enroll_token';
  begin hdr := nullif(current_setting('request.headers', true), '')::jsonb; exception when others then hdr := null; end;
  cid := case when tg_table_name = 'clients' then (r ->> 'id')::uuid
              when r ? 'client_id' then nullif(r ->> 'client_id', '')::uuid end;
  insert into public.audit_logs (actor_id, actor_role, action, entity, entity_id, client_id, changes, ip)
  values (auth.uid(), coalesce(auth.role(), current_user), lower(tg_op), tg_table_name,
          coalesce(r ->> 'id', r ->> 'key', r ->> 'client_id'), cid, diff,
          left(nullif(trim(split_part(coalesce(hdr ->> 'x-forwarded-for', ''), ',', 1)), ''), 64));
  return coalesce(new, old);
end $$;
revoke execute on function public.audit_row() from public, anon, authenticated;
do $$
declare t text;
begin
  foreach t in array array['clients','profiles','acc_settings','acc_documents','acc_expenses','acc_journal',
                           'acc_payroll','office_settings','sign_requests','office_standing_orders',
                           'office_pay_links','office_fees','office_fee_plans','billing_clients',
                           'debt_installment_requests','ar_upload_links']
  loop
    if to_regclass('public.' || t) is not null then
      execute format('drop trigger if exists zz_audit on public.%I', t);
      execute format('create trigger zz_audit after insert or update or delete on public.%I for each row execute function public.audit_row()', t);
    end if;
  end loop;
end $$;
insert into public.office_settings (key, value) values ('require_admin_mfa', 'off')
on conflict (key) do nothing;
create or replace function public.mfa_ok() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
      or not exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified');
$$;
revoke execute on function public.mfa_ok() from public, anon;
grant  execute on function public.mfa_ok() to authenticated, service_role;
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
     and public.mfa_ok()
     and (coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
          or coalesce((select s.value from public.office_settings s where s.key = 'require_admin_mfa'), 'off') <> 'on');
$$;
create or replace function public.my_client_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select c.id from public.clients c where c.user_id = auth.uid() and public.mfa_ok();
$$;
drop policy if exists "clients self read" on public.clients;
create policy "clients self read" on public.clients for select to authenticated
  using (user_id = (select auth.uid()) and (select public.mfa_ok()));
create or replace function public.my_security_state() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'aal',          coalesce(auth.jwt() ->> 'aal', 'aal1'),
    'has_factor',   exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified'),
    'is_staff',     exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'),
    'staff_mfa_required', coalesce((select s.value from public.office_settings s where s.key = 'require_admin_mfa'), 'off') = 'on');
$$;
revoke execute on function public.my_security_state() from public, anon;
grant  execute on function public.my_security_state() to authenticated;
create or replace function public.acc_set_office_access(p_grant boolean)
 returns boolean language plpgsql security definer set search_path to 'public' as $function$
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
end $function$;
create temp table t_res(n serial, k text, v text);
grant all on t_res to anon, authenticated; grant usage on sequence t_res_n_seq to anon, authenticated;
insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at, raw_user_meta_data, created_at, updated_at)
values ('00000000-0000-0000-0000-000000000000', '11111111-1111-1111-1111-111111111111', 'authenticated', 'authenticated',
        'sectest-a@example.invalid', now(), '{"full_name":"בדיקה"}', now(), now());
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","aal":"aal1"}', true);
select set_config('request.headers', '{"x-forwarded-for":"203.0.113.7, 10.0.0.1"}', true);
insert into t_res(k,v) select 'A register business', public.acc_register_business('{"business_name":"עסק בדיקה","entity_type":"murshe","business_id":"999999998","office_access":false}')::text is not null;
insert into t_res(k,v) select 'A sees own business rows', count(*)::text from public.clients;
reset role;
insert into t_res(k,v) select 'cidA', id::text from public.clients where user_id='11111111-1111-1111-1111-111111111111';
update public.acc_settings set client_can_issue = true where client_id = (select id from public.clients where user_id='11111111-1111-1111-1111-111111111111');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","aal":"aal1"}', true);
insert into public.acc_documents (client_id, doc_type, doc_date, customer, lines, vat_mode, payments)
select id, 'invoice', current_date, '{"name":"לקוח בדיקה"}', '[{"description":"שירות","qty":1,"price":100}]', 'excl', '[]' from public.clients where user_id = auth.uid();
insert into t_res(k,v) select 'A sees own docs', count(*)::text from public.acc_documents;
insert into t_res(k,v) select 'A sees other business docs (must be 0)', count(*)::text from public.acc_documents where client_id = '4a9d8402-a738-4c63-8105-55d706e77fee';
insert into t_res(k,v) select 'A sees other clients (must be 1=own)', count(*)::text from public.clients;
insert into t_res(k,v) select 'A sees audit of own business (>0)', count(*)::text from public.audit_logs;
insert into t_res(k,v) select 'A audit ip captured', max(ip) from public.audit_logs;
do $$ begin
  update public.acc_documents set client_id = '4a9d8402-a738-4c63-8105-55d706e77fee' where client_id in (select public.my_client_ids());
  insert into t_res(k,v) values ('A move doc to other business', 'NOT BLOCKED!');
exception when others then insert into t_res(k,v) values ('A move doc to other business', 'blocked: ' || left(sqlerrm,60)); end $$;
do $$ begin
  update public.acc_documents set lines = '[]' where client_id in (select public.my_client_ids());
  insert into t_res(k,v) values ('A silent edit of issued doc', 'NOT BLOCKED!');
exception when others then insert into t_res(k,v) values ('A silent edit of issued doc', 'blocked: ' || left(sqlerrm,60)); end $$;
do $$ begin
  delete from public.audit_logs;
  insert into t_res(k,v) values ('A delete audit log', 'NOT BLOCKED!');
exception when others then insert into t_res(k,v) values ('A delete audit log', 'blocked: ' || left(sqlerrm,60)); end $$;
do $$ begin
  truncate public.acc_documents;
  insert into t_res(k,v) values ('A truncate documents', 'NOT BLOCKED!');
exception when others then insert into t_res(k,v) values ('A truncate documents', 'blocked: ' || left(sqlerrm,60)); end $$;
do $$ begin
  update public.profiles set role = 'admin' where id = auth.uid();
  insert into t_res(k,v) select 'A make self admin', case when exists(select 1 from public.profiles where id=auth.uid() and role='admin') then 'NOT BLOCKED!' else 'blocked (0 rows)' end;
exception when others then insert into t_res(k,v) values ('A make self admin', 'blocked: ' || left(sqlerrm,60)); end $$;
do $$ begin
  update public.acc_settings set client_can_issue = true, vat_rate = 0 where client_id in (select public.my_client_ids());
  insert into t_res(k,v) values ('A change own tax settings', 'NOT BLOCKED!');
exception when others then insert into t_res(k,v) values ('A change own tax settings', 'blocked: ' || left(sqlerrm,60)); end $$;
insert into t_res(k,v) select 'A calls office report rpc', (select case when public.is_admin() then 'IS ADMIN!' else 'not admin' end);
select set_config('request.jwt.claims', '{"sub":"75aced34-7f7f-4759-b204-abc30d447d7f","role":"authenticated","aal":"aal1"}', true);
insert into t_res(k,v) select 'Office is_admin (setting off)', public.is_admin()::text;
insert into t_res(k,v) select 'Office sees test business that did NOT connect (must be 0)', count(*)::text from public.clients where user_id='11111111-1111-1111-1111-111111111111';
insert into t_res(k,v) select 'Office sees docs of not-connected business (must be 0)', count(*)::text from public.acc_documents where client_id = (select v::uuid from t_res where k='cidA');
insert into t_res(k,v) select 'Office sees audit of not-connected business (must be 0)', count(*)::text from public.audit_logs where client_id = (select v::uuid from t_res where k='cidA');
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","aal":"aal1"}', true);
select public.acc_set_office_access(true);
select set_config('request.jwt.claims', '{"sub":"75aced34-7f7f-4759-b204-abc30d447d7f","role":"authenticated","aal":"aal1"}', true);
insert into t_res(k,v) select 'Office sees business after consent (1)', count(*)::text from public.clients where user_id='11111111-1111-1111-1111-111111111111';
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","aal":"aal1"}', true);
select public.acc_set_office_access(false);
select set_config('request.jwt.claims', '{"sub":"75aced34-7f7f-4759-b204-abc30d447d7f","role":"authenticated","aal":"aal1"}', true);
insert into t_res(k,v) select 'Office sees business after disconnect (0)', count(*)::text from public.clients where user_id='11111111-1111-1111-1111-111111111111';
reset role;
update public.office_settings set value='on' where key='require_admin_mfa';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"75aced34-7f7f-4759-b204-abc30d447d7f","role":"authenticated","aal":"aal1"}', true);
insert into t_res(k,v) select 'Office aal1 with enforcement on (false)', public.is_admin()::text;
insert into t_res(k,v) select 'Office aal1 sees clients (0)', count(*)::text from public.clients;
select set_config('request.jwt.claims', '{"sub":"75aced34-7f7f-4759-b204-abc30d447d7f","role":"authenticated","aal":"aal2"}', true);
insert into t_res(k,v) select 'Office aal2 with enforcement on (true)', public.is_admin()::text;
insert into t_res(k,v) select 'Office aal2 sees clients (>0)', count(*)::text from public.clients;
reset role;
insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at)
values (gen_random_uuid(), '11111111-1111-1111-1111-111111111111', 'test', 'totp', 'verified', now(), now());
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","aal":"aal1"}', true);
insert into t_res(k,v) select 'A with 2FA, aal1 sees own docs (0)', count(*)::text from public.acc_documents;
insert into t_res(k,v) select 'A with 2FA, aal1 sees own business (0)', count(*)::text from public.clients;
do $$ begin perform public.acc_set_office_access(true); insert into t_res(k,v) values ('A with 2FA, aal1 change consent', 'NOT BLOCKED!');
exception when others then insert into t_res(k,v) values ('A with 2FA, aal1 change consent', 'blocked: ' || left(sqlerrm,40)); end $$;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","aal":"aal2"}', true);
insert into t_res(k,v) select 'A with 2FA, aal2 sees own docs (1)', count(*)::text from public.acc_documents;
insert into t_res(k,v) select 'A security state', public.my_security_state()::text;
reset role; set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
do $$ begin perform 1 from public.clients limit 1; insert into t_res(k,v) values ('anon read clients', 'NOT BLOCKED!');
exception when others then insert into t_res(k,v) values ('anon read clients', 'blocked: ' || left(sqlerrm,40)); end $$;
do $$ begin perform public.is_admin(); insert into t_res(k,v) values ('anon call is_admin', 'NOT BLOCKED!');
exception when others then insert into t_res(k,v) values ('anon call is_admin', 'blocked: ' || left(sqlerrm,40)); end $$;
reset role;
do $$ begin raise exception 'RESULTS %', (select json_agg(json_build_object(k, v) order by n) from t_res); end $$;

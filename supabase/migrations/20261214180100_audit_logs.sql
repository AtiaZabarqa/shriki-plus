-- Security hardening 2/3: append-only audit log for sensitive actions.
-- Every insert/update/delete on the tables below is recorded with who, when, from which IP and
-- what changed. Nobody (office included) can edit or delete a record through the API.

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

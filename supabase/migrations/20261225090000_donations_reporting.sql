-- תרומות ישראל: reporting donation receipts of section 46 charities to the Tax Authority.
-- The report number may be written only by the server (the "ita" edge function, service role).

alter table public.acc_documents
  add column if not exists ita_report_number text,
  add column if not exists ita_status text check (ita_status in ('reported', 'error')),
  add column if not exists ita_error text,
  add column if not exists ita_reported_at timestamptz;

-- the report fields may change after issue (like the allocation number); nothing else may
create or replace function public.acc_documents_before_update()
 returns trigger language plpgsql set search_path to 'public'
as $function$
declare free text[] := array['allocation_number','status','cancelled_at','pdf_path','original_printed_at','ita_report_number','ita_status','ita_error','ita_reported_at'];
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
end $function$;

-- only the server sets the report fields; a signed-in user's values are ignored
create or replace function public.acc_documents_ita_guard()
 returns trigger language plpgsql set search_path to 'public'
as $function$
begin
  if current_user in ('service_role', 'postgres', 'supabase_admin') then return new; end if;
  if tg_op = 'INSERT' then
    new.ita_report_number := null; new.ita_status := null; new.ita_error := null; new.ita_reported_at := null;
  else
    new.ita_report_number := old.ita_report_number; new.ita_status := old.ita_status;
    new.ita_error := old.ita_error; new.ita_reported_at := old.ita_reported_at;
  end if;
  return new;
end $function$;
revoke execute on function public.acc_documents_ita_guard() from public, anon, authenticated;
drop trigger if exists acc_documents_ita_guard on public.acc_documents;
create trigger acc_documents_ita_guard before insert or update on public.acc_documents
  for each row execute function public.acc_documents_ita_guard();

-- OAuth tokens and pending sign-ins: server only (RLS on, no policies, no grants)
create table if not exists public.ita_connections (
  id uuid primary key default gen_random_uuid(),
  client_id uuid references public.clients(id) on delete cascade,   -- null: the office's own connection (authorized representative)
  env text not null default 'sandbox' check (env in ('sandbox', 'production')),
  access_token text not null,
  refresh_token text,
  expires_at timestamptz,
  connected_by uuid,
  connected_at timestamptz not null default now()
);
create unique index if not exists ita_connections_owner on public.ita_connections (coalesce(client_id, '00000000-0000-0000-0000-000000000000'::uuid), env);
create table if not exists public.ita_oauth_states (
  state text primary key,
  client_id uuid,
  user_id uuid not null,
  return_to text not null,
  created_at timestamptz not null default now()
);
alter table public.ita_connections enable row level security;
alter table public.ita_oauth_states enable row level security;
revoke all on public.ita_connections, public.ita_oauth_states from anon, authenticated;

-- connection state for the screens, without the tokens
create or replace function public.ita_my_connection(p_client uuid)
 returns jsonb language sql stable security definer set search_path to 'public'
as $function$
  select case when not (public.office_can(p_client) or p_client in (select public.my_client_ids())) then null else
    jsonb_build_object(
      'own', (select jsonb_build_object('env', env, 'connected_at', connected_at, 'expires_at', expires_at) from public.ita_connections where client_id = p_client order by connected_at desc limit 1),
      'office', (select jsonb_build_object('env', env, 'connected_at', connected_at, 'expires_at', expires_at) from public.ita_connections where client_id is null order by connected_at desc limit 1))
  end
$function$;
revoke execute on function public.ita_my_connection(uuid) from public, anon;
grant execute on function public.ita_my_connection(uuid) to authenticated;

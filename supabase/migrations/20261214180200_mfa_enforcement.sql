-- Security hardening 3/3: two-step verification (TOTP) enforced in the database.
-- * Anyone who has turned on two-step verification gets NO data until the session is verified
--   with the code (aal2), so a stolen password alone is not enough.
-- * Office staff: once office_settings.require_admin_mfa = 'on', office access requires aal2
--   for everyone, including staff who have not enrolled yet (they are sent to enrol).
--   It stays 'off' until the office has enrolled, so nobody is locked out.

insert into public.office_settings (key, value) values ('require_admin_mfa', 'off')
on conflict (key) do nothing;

-- true when this session is allowed to see data: verified with a code, or the user has no 2FA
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

-- the business row itself also waits for the code
drop policy if exists "clients self read" on public.clients;
create policy "clients self read" on public.clients for select to authenticated
  using (user_id = (select auth.uid()) and (select public.mfa_ok()));

-- what the app needs to know before it shows anything: is a code required now?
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

-- consent changes are sensitive: require the verified session too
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

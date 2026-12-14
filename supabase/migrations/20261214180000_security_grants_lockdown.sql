-- Security hardening 1/3: least-privilege grants.
-- Public pages (payment links, signing, annual upload) go through Edge Functions that use the
-- service role, so the anonymous role never needs direct access to tables.
-- TRUNCATE bypasses row level security, so no API role may hold it.

revoke all on all tables    in schema public from anon;
revoke all on all sequences in schema public from anon;
revoke truncate, trigger, references on all tables in schema public from authenticated;

-- helper functions used by RLS: keep for signed-in users, close to anonymous callers
grant  execute on function public.is_admin(), public.my_client_ids(), public.office_can(uuid) to authenticated, service_role;
revoke execute on function public.is_admin(), public.my_client_ids(), public.office_can(uuid) from public, anon;

-- objects created later get no anonymous access by default
alter default privileges for role postgres in schema public revoke all on tables    from anon;
alter default privileges for role postgres in schema public revoke all on sequences from anon;
alter default privileges for role postgres in schema public revoke execute on functions from anon, public;
alter default privileges for role postgres in schema public revoke truncate, trigger, references on tables from authenticated;

-- billing self-read policies: same rule as every other table (my_client_ids)
drop policy if exists "charges self read"  on public.billing_charges;
drop policy if exists "bclients self read" on public.billing_clients;
drop policy if exists "payments self read" on public.billing_payments;
create policy "charges self read"  on public.billing_charges  for select to authenticated using (client_id in (select public.my_client_ids()));
create policy "bclients self read" on public.billing_clients  for select to authenticated using (client_id in (select public.my_client_ids()));
create policy "payments self read" on public.billing_payments for select to authenticated using (client_id in (select public.my_client_ids()));

-- rollback (if ever needed):
--   grant select, insert, update, delete on all tables in schema public to anon;

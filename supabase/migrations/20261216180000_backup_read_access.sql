-- The office backup reads every table under the office user's own permissions; these two had no direct read access.
grant select on public.doc_subscriptions, public.doc_dues to authenticated;
drop policy if exists "doc_subscriptions office read" on public.doc_subscriptions;
drop policy if exists "doc_dues office read" on public.doc_dues;
create policy "doc_subscriptions office read" on public.doc_subscriptions for select to authenticated using ((select public.is_admin()));
create policy "doc_dues office read" on public.doc_dues for select to authenticated using ((select public.is_admin()));

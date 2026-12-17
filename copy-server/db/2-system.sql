-- Sign-up trigger, file buckets and file permissions.
set check_function_bodies=off;
create policy "acc files admin" on storage.objects as PERMISSIVE for ALL to authenticated using (((bucket_id = 'acc-files'::text) AND ( SELECT is_admin() AS is_admin) AND ((storage.foldername(name))[1] IN ( SELECT (clients.id)::text AS id
   FROM clients
  WHERE clients.office_access)))) with check (((bucket_id = 'acc-files'::text) AND ( SELECT is_admin() AS is_admin) AND ((storage.foldername(name))[1] IN ( SELECT (clients.id)::text AS id
   FROM clients
  WHERE clients.office_access))));
create policy "acc files self read" on storage.objects as PERMISSIVE for SELECT to authenticated using (((bucket_id = 'acc-files'::text) AND ((storage.foldername(name))[1] IN ( SELECT (id.id)::text AS id
   FROM my_client_ids() id(id)))));
create policy "acc files self upload" on storage.objects as PERMISSIVE for INSERT to authenticated with check (((bucket_id = 'acc-files'::text) AND ((storage.foldername(name))[1] IN ( SELECT (id.id)::text AS id
   FROM my_client_ids() id(id))) AND ((storage.foldername(name))[2] = ANY (ARRAY['expenses'::text, 'logo'::text]))));
create policy "ar docs office" on storage.objects as PERMISSIVE for ALL to public using (((bucket_id = 'ar-docs'::text) AND ( SELECT is_admin() AS is_admin) AND ((storage.foldername(name))[1] IN ( SELECT (c.id)::text AS id
   FROM clients c
  WHERE c.office_access)))) with check (((bucket_id = 'ar-docs'::text) AND ( SELECT is_admin() AS is_admin) AND ((storage.foldername(name))[1] IN ( SELECT (c.id)::text AS id
   FROM clients c
  WHERE c.office_access))));
create policy "sign docs office delete" on storage.objects as PERMISSIVE for DELETE to authenticated using (((bucket_id = 'sign-docs'::text) AND ( SELECT is_admin() AS is_admin)));
create policy "sign docs office read" on storage.objects as PERMISSIVE for SELECT to authenticated using (((bucket_id = 'sign-docs'::text) AND ( SELECT is_admin() AS is_admin)));
create policy "sign docs office update" on storage.objects as PERMISSIVE for UPDATE to authenticated using (((bucket_id = 'sign-docs'::text) AND ( SELECT is_admin() AS is_admin))) with check (((bucket_id = 'sign-docs'::text) AND ( SELECT is_admin() AS is_admin)));
create policy "sign docs office write" on storage.objects as PERMISSIVE for INSERT to authenticated with check (((bucket_id = 'sign-docs'::text) AND ( SELECT is_admin() AS is_admin)));
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('acc-files','acc-files','f',15728640,'{image/jpeg,image/png,image/webp,image/heic,application/pdf}') on conflict do nothing;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('ar-docs','ar-docs','f',15728640,NULL) on conflict do nothing;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('sign-docs','sign-docs','f',10485760,'{application/pdf}') on conflict do nothing;

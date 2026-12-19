-- trigger functions are never called through the API; triggers fire regardless of these grants
revoke execute on function public.sync_client_to_ar_tax() from public, anon, authenticated;

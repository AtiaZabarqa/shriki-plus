-- Every issued document keeps the business details and logo it was issued with, so later changes
-- in the business settings never change an old document. acc_documents_before_update already blocks edits.
alter table public.acc_documents add column if not exists issuer jsonb;

create or replace function public.acc_documents_issuer() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  select jsonb_build_object('entity_type', s.entity_type, 'legal_name', s.legal_name, 'tax_id', s.tax_id, 'address', s.address, 'phone', s.phone,
           'email', s.email, 'website', s.website, 'bank_details', s.bank_details, 'doc_footer', s.doc_footer, 'sec46_number', s.sec46_number, 'logo_path', s.logo_path)
    into new.issuer from public.acc_settings s where s.client_id = new.client_id;
  return new;
end $$;
revoke execute on function public.acc_documents_issuer() from public, anon, authenticated;
drop trigger if exists acc_documents_issuer on public.acc_documents;
create trigger acc_documents_issuer before insert on public.acc_documents for each row execute function public.acc_documents_issuer();

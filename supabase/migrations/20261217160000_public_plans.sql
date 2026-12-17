-- The public price page reads the visible plans before sign-in. anon gets no table access,
-- only this function, which returns the published plan fields and nothing else.
create or replace function public.docplan_public() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'monthly_price', p.monthly_price, 'doc_limit', p.doc_limit,
           'extra_price', p.extra_price, 'features', p.features) order by p.sort), '[]'::jsonb)
    from public.doc_plans p where p.active;
$$;
revoke execute on function public.docplan_public() from public;
grant execute on function public.docplan_public() to anon, authenticated;

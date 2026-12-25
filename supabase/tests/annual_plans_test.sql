-- Billing rules of annual plans, on an empty throwaway database with minimal stubs (never on the live project):
--   createdb plans_test && psql -d plans_test -v ON_ERROR_STOP=1 -f supabase/tests/annual_plans_test.sql
\set QUIET on
do $$ declare r text; begin foreach r in array array['anon','authenticated','service_role'] loop if not exists (select 1 from pg_roles where rolname = r) then execute 'create role ' || r; end if; end loop; end $$;
create schema if not exists auth;
create table clients (id uuid primary key default gen_random_uuid(), full_name text, business_name text, self_signup boolean default true, office_access boolean default true, status text default 'active');
create table acc_documents (id serial, client_id uuid, created_at timestamptz);
create table acc_expenses (id serial, client_id uuid);
create table office_settings (key text primary key, value text);
create table office_fees (id serial, client_id uuid, kind text, entry_date date, amount numeric, method text, note text, ext_ref text);
create table office_pay_links (id uuid primary key default gen_random_uuid(), token uuid default gen_random_uuid(), client_id uuid, description text, amount numeric, max_payments int, status text default 'open');
create function is_admin() returns boolean language sql as 'select true';
create function my_client_ids() returns setof uuid language sql as $$ select nullif(current_setting('t.me', true), '')::uuid $$;
create function audit_row() returns trigger language plpgsql as 'begin return null; end';
\ir ../migrations/20261215180000_document_plans.sql
\ir ../migrations/20261217160000_public_plans.sql
create or replace function docplan_today() returns date language sql stable as $$ select current_setting('t.d')::date $$;
create function pid(n text) returns uuid language sql as $$ select id from public.doc_plans where name = 'SHRIKI+ ' || n $$;
create function ok(w text, a anyelement, b anyelement) returns void language plpgsql as $$ begin if a is distinct from b then raise exception 'FAIL %: got %, expected %', w, a, b; end if; raise notice 'ok   %', w; end $$;
create function dues(c uuid) returns text language sql as $$ select coalesce(string_agg(to_char(period,'YY-MM') || '=' || amount || case when to_jsonb(d)->>'yearly' = 'true' then 'y' else '' end, ' ' order by period), '') from public.doc_dues d where client_id = c $$;
create function docs(c uuid, n int, at date) returns void language sql as $$ insert into public.acc_documents (client_id, created_at) select c, at + time '12:00' from generate_series(1, n) $$;
insert into clients (id, full_name) select ('00000000-0000-0000-0000-00000000000' || i)::uuid, 'c' || i from generate_series(1, 9) i;
create function c(i int) returns uuid language sql as $$ select ('00000000-0000-0000-0000-00000000000' || i)::uuid $$;

-- an old monthly subscriber
set t.d = '2026-12-17'; insert into doc_subscriptions (client_id, plan_id, start_date) values (c(1), pid('START'), '2026-12-17'); select docplan_ensure(c(1));
\ir ../migrations/20261225190000_annual_plans.sql
\ir ../migrations/20261225190000_annual_plans.sql
select ok('prices', (select string_agg(monthly_price::text, ' ' order by sort) from doc_plans), '24.00 36.00 49.00 79.00');
set t.d = '2027-02-03'; select docplan_ensure(c(1));
select ok('old subscriber stays monthly at 19.90', dues(c(1)), '26-12=11.36 27-01=23.48 27-02=23.48');
select docplan_set(c(1), pid('START'), false);
select ok('moving to yearly: nothing more this month', dues(c(1)), '26-12=11.36 27-01=23.48 27-02=23.48');
set t.d = '2027-03-01'; select docplan_ensure(c(1));
select ok('yearly from the 1st of next month', dues(c(1)), '26-12=11.36 27-01=23.48 27-02=23.48 27-03=339.84y');

-- new subscriber: a full year, once; extras the month after; new price only on renewal
set t.d = '2027-01-15'; select docplan_set(c(2), pid('START'), false);
select ok('year charged on approval', dues(c(2)), '27-01=339.84y');
select ok('pay_by from the start day', (select pay_by from doc_dues where client_id = c(2)), '2027-01-22'::date);
select docs(c(2), 60, '2027-03-10'); update doc_plans set monthly_price = 30 where id = pid('START');
set t.d = '2027-12-20'; select docplan_ensure(c(2)); select docplan_ensure(c(2));
select ok('10 extra documents only', dues(c(2)), '27-01=339.84y 27-04=5.90');
select ok('renews on', docplan_renews('2027-01-15'), '2028-01-15'::date);
set t.d = '2028-01-02'; select docplan_ensure(c(2));
select ok('renewal at the new price', dues(c(2)), '27-01=339.84y 27-04=5.90 28-01=424.80y');
select ok('renewal pay_by after the anniversary', (select max(pay_by) from doc_dues where client_id = c(2)), '2028-01-22'::date);
select ok('fee ledger equals dues', (select sum(amount) from office_fees where client_id = c(2)), (select sum(amount) from doc_dues where client_id = c(2)));
update doc_plans set monthly_price = 24 where id = pid('START');

-- a lower limit later must not charge past months again
set t.d = '2027-01-01'; select docplan_set(c(3), pid('BUSINESS'), false); select docs(c(3), 150, '2027-02-10');
set t.d = '2027-07-02'; select docplan_ensure(c(3)); update doc_dues set status = 'paid' where client_id = c(3);
select docplan_set(c(3), pid('START'), false);
select ok('no retroactive extras, no refund charge', dues(c(3)), '27-01=509.76y');
select ok('credit for the rest of the year', (select carry < -71 and carry > -73 from doc_subscriptions where client_id = c(3)), true);
set t.d = '2028-01-01'; select docplan_ensure(c(3));
select ok('credit used on renewal', (select amount between 254 and 256 from doc_dues where client_id = c(3) and period = '2028-01-01'), true);
select ok('credit is spent', (select carry from doc_subscriptions where client_id = c(3)), 0.00);

-- upgrade after paying: only the difference, next month
set t.d = '2027-01-01'; select docplan_set(c(4), pid('START'), false); update doc_dues set status = 'paid' where client_id = c(4);
set t.d = '2027-01-01'; select docplan_set(c(4), pid('BUSINESS'), false);
select ok('nothing extra this month', dues(c(4)), '27-01=339.84y');
set t.d = '2027-02-01'; select docplan_ensure(c(4));
select ok('difference next month', dues(c(4)), '27-01=339.84y 27-02=169.92');

-- wrong plan fixed before payment: replaced, not added
set t.d = '2027-05-10'; select docplan_set(c(5), pid('PRO'), false); select docplan_set(c(5), pid('START'), false);
select ok('unpaid first year replaced', dues(c(5)), '27-05=339.84y');
select ok('ledger replaced too', (select sum(amount) from office_fees where client_id = c(5)), 339.84);
select docplan_set(c(5), pid('START'), false);
select ok('saving the same plan changes nothing', dues(c(5)), '27-05=339.84y');

-- block, pay link, included, Feb 29
set t.d = '2027-05-18'; set t.me = '00000000-0000-0000-0000-000000000005';
select ok('blocked when overdue', docplan_blocked(c(5)), true);
select docplan_pay(); select ok('pay link amount', (select amount from office_pay_links where client_id = c(5) and status = 'open'), 339.84);
update office_pay_links set status = 'paid' where client_id = c(5);
select ok('paid opens the service', docplan_blocked(c(5)), false);
select ok('docplan_my', (docplan_my() ->> 'renews_on'), '2028-05-10');
select docplan_set(c(6), null, true); select ok('included: no charge', dues(c(6)), '');
set t.d = '2028-02-29'; select docplan_set(c(7), pid('START'), false);
set t.d = '2029-02-28'; select docplan_ensure(c(7)); select ok('Feb 29', dues(c(7)), '28-02=339.84y 29-02=339.84y');
select ok('board', jsonb_array_length(docplan_board('2028-02-01')) > 5, true);

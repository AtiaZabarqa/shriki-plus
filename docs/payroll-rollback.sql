-- Removes the payroll module from the database. DELETES ALL PAYROLL DATA: employees, runs, payslips.
-- Take a full database backup first. After real payslips were issued the law requires keeping them: do not run this then,
-- remove only the screens (git revert) instead.
-- Entries that payroll already posted to the books stay, because the ledger is append-only. The vault keys stay as well.
drop trigger if exists pay_summary_guard on public.acc_payroll;
drop table if exists public.pay_reports, public.pay_monthly, public.pay_results, public.pay_runs, public.pay_absences, public.pay_attendance, public.pay_items, public.pay_components, public.pay_tax101, public.pay_terms, public.pay_secrets, public.pay_employees, public.pay_employers, public.pay_params;
do $$ declare f record; begin
  for f in select p.oid::regprocedure s from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'pay\_%' loop execute format('drop function %s', f.s); end loop;
end $$;
delete from public.acc_accounts a where a.client_id is null and a.code in ('6110', '2320', '2330', '2340') and not exists (select 1 from public.acc_entries e where e.account = a.code);

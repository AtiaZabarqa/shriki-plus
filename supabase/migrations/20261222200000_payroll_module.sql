-- SHRIKI+ PAYROLL. Adds the payroll module next to the existing tables; no existing table, policy or function is changed.
-- * The employer is an existing row in public.clients. Isolation is by client_id with public.office_can(), like the rest of SHRIKI+.
-- * National id and bank account live encrypted in pay_secrets, which has no API access at all.
-- * A run goes draft -> approved -> locked. A locked run never changes; a correction is a new run that supersedes it.
-- * Locking posts the journal entry and the monthly 102 summary (acc_payroll) in the same transaction.

/* ---------- keys: created inside the database vault, never shown or exported ---------- */
do $$ declare k text; begin
  foreach k in array array['shriki_pay_enc', 'shriki_pay_hmac'] loop
    if not exists (select 1 from vault.secrets where name = k) then
      perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), k, 'SHRIKI+ payroll');
    end if;
  end loop;
end $$;

create or replace function public.pay_key(p_name text) returns text
language plpgsql stable security definer set search_path = '' as $$
declare k text;
begin
  select decrypted_secret into k from vault.decrypted_secrets where name = p_name;
  if k is null then raise exception 'מפתח ההצפנה של מודול השכר חסר'; end if;
  return k;
end $$;

/* ---------- tables ---------- */
create table public.pay_params (
  id             uuid primary key default gen_random_uuid(),
  name           text not null,
  effective_from date not null,
  effective_to   date not null,
  data           jsonb not null,
  sources        jsonb not null default '[]',
  status         text not null default 'draft' check (status in ('draft', 'approved', 'retired')),
  approved_by    uuid, approved_at timestamptz, approval_note text,
  created_at     timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (effective_to >= effective_from)
);

create table public.pay_employers (
  client_id       uuid primary key references public.clients(id) on delete restrict,
  deductions_file text not null default '' check (deductions_file ~ '^\d{0,9}$'),
  ni_file         text not null default '' check (ni_file ~ '^\d{0,11}$'),
  work_week       int not null default 5 check (work_week in (5, 6)),
  month_hours     numeric(6,2) not null default 182 check (month_hours > 0),
  day_minutes     int not null default 516 check (day_minutes between 60 and 720),
  short_day       int check (short_day between 0 and 6),             -- 0 = Sunday
  short_minutes   int not null default 456 check (short_minutes between 60 and 720),
  week_minutes    int not null default 2520 check (week_minutes between 60 and 2700),
  tax_period      int not null default 1 check (tax_period in (1, 2, 6)),   -- months in one income tax 102 payment
  tax_method      text not null default 'monthly' check (tax_method in ('monthly', 'cumulative')),
  wage_tax        boolean not null default false,
  accounts        jsonb not null default '{"wages":"6100","social":"6110","tax":"2300","ni":"2310","funds":"2320","net":"2330","other":"2340"}',
  active          boolean not null default true,
  created_at      timestamptz not null default now(), updated_at timestamptz not null default now()
);

create table public.pay_employees (
  id          uuid primary key default gen_random_uuid(),
  client_id   uuid not null references public.pay_employers(client_id) on delete restrict,
  emp_no      text not null check (emp_no <> ''),
  first_name  text not null check (first_name <> ''), last_name text not null check (last_name <> ''),
  id_type     text not null default 'il' check (id_type in ('il', 'passport')),
  id_last4    text not null default '', bank_last3 text not null default '',
  gender      text not null check (gender in ('m', 'f')),
  birth_date  date not null,
  address     text not null default '', city text not null default '', phone text not null default '', email text not null default '',
  title       text not null default '', department text not null default '',
  start_date  date not null, end_date date, end_reason text not null default '',
  ni_category text not null default 'regular' check (ni_category in ('regular', 'owner', 'under18', 'pension', 'disability', 'retire_f', 'retire_67', 'treaty')),
  ni_mode     text not null default 'main' check (ni_mode in ('main', 'secondary', 'coordinated')),
  ni_reduced_left numeric(12,2), ni_ceiling_left numeric(12,2),
  vac_opening numeric(7,2) not null default 0, sick_opening numeric(7,2) not null default 0,
  opening_period date,                                               -- balances are as of the start of this month
  ytd_opening jsonb not null default '{}',                           -- {year, months, taxable, tax, relief} from the previous payroll system
  notes       text not null default '',
  created_at  timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (client_id, emp_no), unique (id, client_id),
  check (end_date is null or end_date >= start_date)
);

create table public.pay_secrets (
  employee_id uuid primary key, client_id uuid not null,
  id_enc bytea, id_hmac text, bank_enc bytea,
  updated_at timestamptz not null default now(),
  foreign key (employee_id, client_id) references public.pay_employees(id, client_id) on delete cascade,
  unique (client_id, id_hmac)
);

create table public.pay_terms (
  id            uuid primary key default gen_random_uuid(),
  client_id     uuid not null, employee_id uuid not null,
  effective_from date not null,
  pay_type      text not null check (pay_type in ('monthly', 'hourly', 'daily')),
  rate          numeric(12,2) not null check (rate >= 0),            -- monthly: the salary for the actual position size
  position_pct  numeric(6,2) not null default 100 check (position_pct > 0 and position_pct <= 100),
  daily_hours   numeric(5,2) not null default 8.6 check (daily_hours > 0 and daily_hours <= 12),
  overtime      text not null default 'paid' check (overtime in ('paid', 'none')),
  travel_daily  numeric(8,2) not null default 0 check (travel_daily >= 0),
  travel_monthly numeric(8,2) not null default 0 check (travel_monthly >= 0),
  recuperation  text not null default 'none' check (recuperation in ('none', 'monthly', 'annual')),
  recuperation_month int check (recuperation_month between 1 and 12),
  pension_from  date, pension_fund text not null default '', pension_policy text not null default '',
  pension_ee    numeric(6,3) not null default 6 check (pension_ee between 0 and 20),
  pension_er    numeric(6,3) not null default 6.5 check (pension_er between 0 and 20),
  severance_er  numeric(6,3) not null default 6 check (severance_er between 0 and 8.334),
  pension_cap   text not null default 'full' check (pension_cap in ('full', 'average')),
  study_from    date, study_fund text not null default '',
  study_ee      numeric(6,3) not null default 0 check (study_ee between 0 and 20),
  study_er      numeric(6,3) not null default 0 check (study_er between 0 and 20),
  vacation_days numeric(5,2),                                        -- null = by law and seniority
  created_at    timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (employee_id, effective_from),
  foreign key (employee_id, client_id) references public.pay_employees(id, client_id) on delete restrict
);

-- form 101 data. A signed version is never edited: a change is a new version
create table public.pay_tax101 (
  id          uuid primary key default gen_random_uuid(),
  client_id   uuid not null, employee_id uuid not null,
  year        int not null check (year between 2020 and 2100), version int not null default 1,
  valid_from  date not null,
  job         text not null default 'main' check (job in ('main', 'secondary')),
  resident    boolean not null default true,
  marital     text not null default 'single' check (marital in ('single', 'married', 'divorced', 'widowed', 'separated')),
  children    jsonb not null default '[]' check (jsonb_typeof(children) = 'array'),   -- [{birth_year, custody}] : no names and no ids
  extra_points jsonb not null default '[]' check (jsonb_typeof(extra_points) = 'array'), -- [{label, points, from, to}]
  coordination jsonb,                                                -- {rate, ceiling, used, ref}
  settlement_pct numeric(5,2) not null default 0 check (settlement_pct between 0 and 20), settlement_cap numeric(12,2) not null default 0,
  signed_at   date, file_path text not null default '', notes text not null default '',
  created_at  timestamptz not null default now(),
  unique (employee_id, year, version),
  foreign key (employee_id, client_id) references public.pay_employees(id, client_id) on delete restrict
);

create table public.pay_components (
  id        uuid primary key default gen_random_uuid(),
  client_id uuid references public.clients(id) on delete restrict,   -- null = shared by all employers
  code      text not null, name text not null,
  kind      text not null check (kind in ('earning', 'benefit', 'reimbursement', 'deduction')),
  taxable   boolean not null default false, ni boolean not null default false, pension boolean not null default false, study boolean not null default false,
  irregular boolean not null default false,
  active    boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (kind in ('earning', 'benefit') or not (taxable or ni or pension or study))
);
create unique index pay_components_code on public.pay_components (coalesce(client_id, '00000000-0000-0000-0000-000000000000'), code);

create table public.pay_items (
  id           uuid primary key default gen_random_uuid(),
  client_id    uuid not null, employee_id uuid not null,
  component_id uuid not null references public.pay_components(id) on delete restrict,
  from_month   date not null check (extract(day from from_month) = 1),
  to_month     date check (extract(day from to_month) = 1),          -- null = every month from now on
  qty          numeric(10,2) not null default 1, rate numeric(12,2) not null,
  note         text not null default '',
  created_at   timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (to_month is null or to_month >= from_month),
  foreign key (employee_id, client_id) references public.pay_employees(id, client_id) on delete restrict
);

create table public.pay_attendance (
  id          uuid primary key default gen_random_uuid(),
  client_id   uuid not null, employee_id uuid not null,
  work_date   date not null, time_in time not null, time_out time not null,  -- time_out <= time_in means the next day
  break_min   int not null default 0 check (break_min between 0 and 480),
  day_type    text not null default 'regular' check (day_type in ('regular', 'rest')), -- rest = weekly rest or holiday
  status      text not null default 'approved' check (status in ('draft', 'approved')),
  note        text not null default '',
  created_at  timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (employee_id, work_date, time_in),
  foreign key (employee_id, client_id) references public.pay_employees(id, client_id) on delete restrict
);

create table public.pay_absences (
  id          uuid primary key default gen_random_uuid(),
  client_id   uuid not null, employee_id uuid not null,
  kind        text not null check (kind in ('vacation', 'sick', 'holiday', 'reserve', 'unpaid')),
  start_date  date not null, end_date date not null check (end_date >= start_date),
  day_value   numeric(10,2) check (day_value >= 0),
  note        text not null default '',
  created_at  timestamptz not null default now(), updated_at timestamptz not null default now(),
  foreign key (employee_id, client_id) references public.pay_employees(id, client_id) on delete restrict
);
-- monthly totals for an employee without daily attendance
create table public.pay_monthly (
  id          uuid primary key default gen_random_uuid(),
  client_id   uuid not null, employee_id uuid not null,
  period      date not null check (extract(day from period) = 1),
  days        numeric(5,2) not null default 0 check (days between 0 and 31), hours numeric(6,2) not null default 0 check (hours between 0 and 400),
  ot1         numeric(6,2) not null default 0 check (ot1 between 0 and 200), ot2 numeric(6,2) not null default 0 check (ot2 between 0 and 200), rest numeric(6,2) not null default 0 check (rest between 0 and 200),
  created_at  timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (employee_id, period),
  foreign key (employee_id, client_id) references public.pay_employees(id, client_id) on delete restrict
);
create extension if not exists btree_gist with schema extensions;
alter table public.pay_absences add constraint pay_absences_no_overlap
  exclude using gist (employee_id extensions.gist_uuid_ops with =, daterange(start_date, end_date, '[]') with &&);

create table public.pay_runs (
  id          uuid primary key default gen_random_uuid(),
  client_id   uuid not null references public.pay_employers(client_id) on delete restrict,
  period      date not null check (extract(day from period) = 1), run_no int not null,
  status      text not null default 'draft' check (status in ('draft', 'approved', 'locked', 'superseded')),
  params_id   uuid not null references public.pay_params(id), params_data jsonb not null,
  engine      text not null, fingerprint text not null,
  created_by  uuid, created_at timestamptz not null default now(),
  approved_by uuid, approved_at timestamptz, locked_by uuid, locked_at timestamptz,
  journal_id  uuid references public.acc_journal(id),
  unique (client_id, period, run_no), unique (id, client_id)
);
create unique index pay_runs_one_open   on public.pay_runs (client_id, period) where status in ('draft', 'approved');
create unique index pay_runs_one_locked on public.pay_runs (client_id, period) where status = 'locked';

create table public.pay_results (
  id          uuid primary key default gen_random_uuid(),
  run_id      uuid not null, client_id uuid not null, employee_id uuid not null,
  snapshot    jsonb not null,                                        -- everything printed on the payslip, plus the inputs used
  gross numeric(14,2) not null, taxable numeric(14,2) not null, income_tax numeric(14,2) not null,
  ni_ee numeric(14,2) not null, health numeric(14,2) not null, pension_ee numeric(14,2) not null, study_ee numeric(14,2) not null,
  other_ded numeric(14,2) not null, net numeric(14,2) not null,
  ni_er numeric(14,2) not null, pension_er numeric(14,2) not null, severance_er numeric(14,2) not null, study_er numeric(14,2) not null, wage_tax numeric(14,2) not null,
  employer_cost numeric(14,2) not null, blocked boolean not null, sha256 text not null,
  unique (run_id, employee_id),
  foreign key (run_id, client_id) references public.pay_runs(id, client_id) on delete cascade,
  foreign key (employee_id, client_id) references public.pay_employees(id, client_id) on delete restrict
);
-- what was already reported to the authorities. A mark belongs to one locked run, so a later correction shows it as outdated
create table public.pay_reports (
  id          uuid primary key default gen_random_uuid(),
  client_id   uuid not null, period date not null check (extract(day from period) = 1),
  kind        text not null check (kind in ('102_ni', '102_tax', 'funds', '126')),
  run_id      uuid not null, reported_on date not null, reference text not null default '',
  created_at  timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (client_id, period, kind),
  foreign key (run_id, client_id) references public.pay_runs(id, client_id) on delete restrict
);
create index pay_monthly_c    on public.pay_monthly (client_id, period);
create index pay_attendance_c on public.pay_attendance (client_id, work_date);
create index pay_absences_c   on public.pay_absences (client_id, start_date);
create index pay_items_c      on public.pay_items (client_id, from_month);
create index pay_results_e    on public.pay_results (employee_id);
create index pay_terms_c      on public.pay_terms (client_id);
create index pay_tax101_c     on public.pay_tax101 (client_id, year);

/* ---------- guards ---------- */
create or replace function public.pay_touch() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_table_name not in ('pay_params', 'pay_components') and (to_jsonb(new) ->> 'client_id') is distinct from (to_jsonb(old) ->> 'client_id') then raise exception 'לא ניתן להעביר רשומה למעסיק אחר'; end if;
  new.updated_at := clock_timestamp(); return new;
end $$;

create or replace function public.pay_params_guard() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.status <> 'draft' then raise exception 'סט פרמטרים חדש נוצר כטיוטה בלבד'; end if;
    new.approved_by := null; new.approved_at := null; return new;
  end if;
  if old.status <> 'draft' and coalesce(current_setting('shriki.pay', true), '') <> 'on' then raise exception 'סט פרמטרים שאושר אינו ניתן לשינוי. יש ליצור סט חדש'; end if;
  if tg_op = 'DELETE' then return old; end if;
  if new.status <> old.status and coalesce(current_setting('shriki.pay', true), '') <> 'on' then raise exception 'אישור פרמטרים נעשה רק בפעולת אישור'; end if;
  return new;
end $$;
create trigger pay_params_guard before insert or update or delete on public.pay_params for each row execute function public.pay_params_guard();

create or replace function public.pay_tax101_guard() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform pg_advisory_xact_lock(hashtext(new.employee_id::text || new.year));
    select coalesce(max(version), 0) + 1 into new.version from public.pay_tax101 where employee_id = new.employee_id and year = new.year;
    return new;
  end if;
  if old.signed_at is not null then raise exception 'טופס 101 חתום אינו ניתן לשינוי. יש להזין גרסה חדשה'; end if;
  if tg_op = 'DELETE' then return old; end if;
  if (new.employee_id, new.client_id, new.year, new.version) is distinct from (old.employee_id, old.client_id, old.year, old.version) then raise exception 'שינוי לא חוקי'; end if;
  return new;
end $$;
create trigger pay_tax101_guard before insert or update or delete on public.pay_tax101 for each row execute function public.pay_tax101_guard();

-- a component of one employer cannot be used for another; shared ones can
create or replace function public.pay_items_guard() returns trigger language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from public.pay_components c where c.id = new.component_id and (c.client_id is null or c.client_id = new.client_id)) then raise exception 'רכיב השכר אינו שייך למעסיק הזה'; end if;
  return new;
end $$;
create trigger pay_items_guard before insert or update on public.pay_items for each row execute function public.pay_items_guard();

create or replace function public.pay_runs_guard() returns trigger language plpgsql set search_path = '' as $$
declare st text;
begin
  if tg_table_name = 'pay_results' then
    if tg_op = 'UPDATE' then raise exception 'תוצאת שכר אינה ניתנת לשינוי'; end if;
    select status into st from public.pay_runs where id = old.run_id;
    if st is not null and st <> 'draft' then raise exception 'תלוש שאושר אינו ניתן למחיקה'; end if;
    return old;
  end if;
  if tg_op = 'DELETE' then
    if old.status <> 'draft' then raise exception 'הרצת שכר שאושרה אינה נמחקת'; end if; return old;
  end if;
  if (to_jsonb(new) - array['status','approved_by','approved_at','locked_by','locked_at','journal_id']) is distinct from (to_jsonb(old) - array['status','approved_by','approved_at','locked_by','locked_at','journal_id'])
     or (old.status, new.status) not in (('draft','approved'), ('approved','draft'), ('approved','locked'), ('locked','superseded')) then
    raise exception 'הרצת שכר נעולה אינה ניתנת לשינוי. לתיקון יש להפיק הרצה מתקנת';
  end if;
  if old.status = 'locked' and (new.approved_by, new.approved_at, new.locked_by, new.locked_at, new.journal_id) is distinct from (old.approved_by, old.approved_at, old.locked_by, old.locked_at, old.journal_id) then raise exception 'הרצת שכר נעולה אינה ניתנת לשינוי'; end if;
  return new;
end $$;
create trigger pay_runs_guard    before update or delete on public.pay_runs    for each row execute function public.pay_runs_guard();
create trigger pay_results_guard before update or delete on public.pay_results for each row execute function public.pay_runs_guard();

-- the monthly 102 summary of a month that was locked in payroll follows the run and is not typed over by hand
create or replace function public.pay_summary_guard() returns trigger language plpgsql security definer set search_path = '' as $$
declare r public.acc_payroll := case when tg_op = 'DELETE' then old else new end;
begin
  if coalesce(current_setting('shriki.pay', true), '') <> 'on'
     and exists (select 1 from public.pay_runs p where p.status = 'locked' and ((p.client_id = r.client_id and p.period = r.period) or (tg_op = 'UPDATE' and p.client_id = old.client_id and p.period = old.period))) then
    raise exception 'הסיכום החודשי נוצר מהרצת שכר נעולה. לתיקון יש להפיק הרצה מתקנת';
  end if;
  return r;
end $$;
create trigger pay_summary_guard before insert or update or delete on public.acc_payroll for each row execute function public.pay_summary_guard();

-- audit: who, when and which fields. Values are left out on purpose, the audit log is not a second copy of salaries
create or replace function public.pay_audit() returns trigger language plpgsql security definer set search_path = '' as $$
declare o jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end; n jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end; r jsonb := coalesce(n, o); f jsonb; hdr jsonb;
begin
  select jsonb_agg(e.key order by e.key) into f from jsonb_each(r) e where (tg_op <> 'UPDATE' or (o -> e.key) is distinct from e.value) and e.key <> 'updated_at';
  if f is null then return null; end if;
  begin hdr := nullif(current_setting('request.headers', true), '')::jsonb; exception when others then hdr := null; end;
  insert into public.audit_logs (actor_id, actor_role, action, entity, entity_id, client_id, changes, ip)
  values (auth.uid(), coalesce(auth.role(), current_user), lower(tg_op), tg_table_name, coalesce(r ->> 'id', r ->> 'employee_id', r ->> 'client_id'), (r ->> 'client_id')::uuid,
          jsonb_strip_nulls(jsonb_build_object('fields', f, 'status', r ->> 'status', 'employee_id', r ->> 'employee_id')),
          left(nullif(trim(split_part(coalesce(hdr ->> 'x-forwarded-for', ''), ',', 1)), ''), 64));
  return null;
end $$;

do $$ declare t text; begin
  foreach t in array array['pay_params','pay_employers','pay_employees','pay_secrets','pay_terms','pay_tax101','pay_components','pay_items','pay_attendance','pay_absences','pay_monthly','pay_reports','pay_runs'] loop
    execute format('create trigger zz_audit after insert or update or delete on public.%I for each row execute function public.pay_audit()', t);
  end loop;
  foreach t in array array['pay_params','pay_employers','pay_employees','pay_terms','pay_components','pay_items','pay_attendance','pay_absences','pay_monthly','pay_reports'] loop
    execute format('create trigger aa_touch before update on public.%I for each row execute function public.pay_touch()', t);
  end loop;
  foreach t in array array['pay_params','pay_employers','pay_employees','pay_secrets','pay_terms','pay_tax101','pay_components','pay_items','pay_attendance','pay_absences','pay_monthly','pay_reports','pay_runs','pay_results'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
  end loop;
  -- typed in by the office directly
  foreach t in array array['pay_employers','pay_terms','pay_tax101','pay_items','pay_attendance','pay_absences','pay_monthly','pay_reports'] loop
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('create policy "%s office" on public.%I for all to authenticated using ((select public.office_can(client_id))) with check ((select public.office_can(client_id)))', t, t);
  end loop;
  -- read only through the API; written by the functions below
  foreach t in array array['pay_employees','pay_runs','pay_results'] loop
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy "%s office read" on public.%I for select to authenticated using ((select public.office_can(client_id)))', t, t);
  end loop;
end $$;
grant select, insert, update, delete on public.pay_params, public.pay_components to authenticated;
create policy "pay_params office" on public.pay_params for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "pay_components read" on public.pay_components for select to authenticated using ((select public.is_admin()) and (client_id is null or (select public.office_can(client_id))));
create policy "pay_components insert" on public.pay_components for insert to authenticated with check (client_id is not null and (select public.office_can(client_id)));
create policy "pay_components update" on public.pay_components for update to authenticated using (client_id is not null and (select public.office_can(client_id))) with check (client_id is not null and (select public.office_can(client_id)));
create policy "pay_components delete" on public.pay_components for delete to authenticated using (client_id is not null and (select public.office_can(client_id)));

/* ---------- functions the app calls ---------- */
create or replace function public.pay_require(p_client uuid) returns void language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.acc_require_office();
  if p_client is null or not public.office_can(p_client) then raise exception 'אין גישה לתיק זה'; end if;
end $$;

create or replace function public.pay_id_ok(p text) returns boolean language sql immutable set search_path = '' as $$
  select p ~ '^\d{9}$' and p <> '000000000' and
    (select sum(case when x > 9 then x - 9 else x end) from (select substr(p, i, 1)::int * (case when i % 2 = 1 then 1 else 2 end) x from generate_series(1, 9) i) t) % 10 = 0;
$$;

-- saves an employee; national_id and bank are encrypted, and left as they are when not sent
create or replace function public.pay_employee_save(p jsonb) returns uuid language plpgsql security definer set search_path = '' as $$
declare e public.pay_employees; cid uuid := (p ->> 'client_id')::uuid; v_id text := regexp_replace(coalesce(p ->> 'national_id', ''), '\s', '', 'g'); b jsonb := nullif(p -> 'bank', 'null'::jsonb); h text; isnew boolean;
begin
  perform public.pay_require(cid);
  isnew := nullif(p ->> 'id', '') is null;
  if not isnew then
    select * into e from public.pay_employees where id = (p ->> 'id')::uuid and client_id = cid for update;
    if not found then raise exception 'העובד לא נמצא'; end if;
  end if;
  e := jsonb_populate_record(e, p - array['id','client_id','id_last4','bank_last3','created_at','updated_at','national_id','bank']);
  e.id_type := coalesce(e.id_type, 'il');
  if v_id <> '' then
    if e.id_type = 'il' then v_id := lpad(v_id, 9, '0'); if not public.pay_id_ok(v_id) then raise exception 'מספר הזהות אינו תקין'; end if;
    elsif v_id !~ '^[A-Za-z0-9]{5,20}$' then raise exception 'מספר הדרכון אינו תקין'; end if;
    e.id_last4 := right(v_id, 4);
  elsif isnew then raise exception 'יש להזין מספר זהות או דרכון'; end if;
  if b is not null then
    if coalesce(b ->> 'bank', '') !~ '^\d{1,3}$' or coalesce(b ->> 'branch', '') !~ '^\d{1,4}$' or coalesce(b ->> 'account', '') !~ '^\d{3,12}$' then raise exception 'פרטי הבנק אינם תקינים'; end if;
    e.bank_last3 := right(b ->> 'account', 3);
  end if;
  if isnew then
    e.id := gen_random_uuid();
    insert into public.pay_employees (id, client_id, emp_no, first_name, last_name, id_type, id_last4, bank_last3, gender, birth_date, address, city, phone, email, title, department, start_date, end_date, end_reason, ni_category, ni_mode, ni_reduced_left, ni_ceiling_left, vac_opening, sick_opening, opening_period, ytd_opening, notes)
    values (e.id, cid, e.emp_no, e.first_name, e.last_name, e.id_type, coalesce(e.id_last4, ''), coalesce(e.bank_last3, ''), e.gender, e.birth_date, coalesce(e.address, ''), coalesce(e.city, ''), coalesce(e.phone, ''), coalesce(e.email, ''), coalesce(e.title, ''), coalesce(e.department, ''), e.start_date, e.end_date, coalesce(e.end_reason, ''), coalesce(e.ni_category, 'regular'), coalesce(e.ni_mode, 'main'), e.ni_reduced_left, e.ni_ceiling_left, coalesce(e.vac_opening, 0), coalesce(e.sick_opening, 0), e.opening_period, coalesce(e.ytd_opening, '{}'), coalesce(e.notes, ''));
  else
    update public.pay_employees set emp_no = e.emp_no, first_name = e.first_name, last_name = e.last_name, id_type = e.id_type, id_last4 = e.id_last4, bank_last3 = e.bank_last3, gender = e.gender, birth_date = e.birth_date, address = e.address, city = e.city, phone = e.phone, email = e.email, title = e.title, department = e.department, start_date = e.start_date, end_date = e.end_date, end_reason = e.end_reason,
      ni_category = e.ni_category, ni_mode = e.ni_mode, ni_reduced_left = e.ni_reduced_left, ni_ceiling_left = e.ni_ceiling_left, vac_opening = e.vac_opening, sick_opening = e.sick_opening, opening_period = e.opening_period, ytd_opening = e.ytd_opening, notes = e.notes where id = e.id;
  end if;
  if v_id <> '' or b is not null then
    h := case when v_id <> '' then encode(extensions.hmac(v_id, public.pay_key('shriki_pay_hmac'), 'sha256'), 'hex') end;
    begin
      insert into public.pay_secrets as s (employee_id, client_id, id_enc, id_hmac, bank_enc)
      values (e.id, cid, case when v_id <> '' then extensions.pgp_sym_encrypt(v_id, public.pay_key('shriki_pay_enc'), 'cipher-algo=aes256') end, h, case when b is not null then extensions.pgp_sym_encrypt(b::text, public.pay_key('shriki_pay_enc'), 'cipher-algo=aes256') end)
      on conflict (employee_id) do update set id_enc = coalesce(excluded.id_enc, s.id_enc), id_hmac = coalesce(excluded.id_hmac, s.id_hmac), bank_enc = coalesce(excluded.bank_enc, s.bank_enc), updated_at = now();
    exception when unique_violation then raise exception 'כבר קיים אצל המעסיק עובד עם מספר הזהות הזה'; end;
  end if;
  return e.id;
end $$;

-- decrypts ids and bank accounts for printing. Every call is recorded in the audit log with its purpose
create or replace function public.pay_reveal(p_client uuid, p_employees uuid[], p_purpose text) returns table (employee_id uuid, national_id text, bank jsonb)
language plpgsql security definer set search_path = '' as $$
begin
  perform public.pay_require(p_client);
  if coalesce(p_purpose, '') not in ('payslip', '106', '101', 'annual', 'bank', 'card') then raise exception 'יש לציין מטרה'; end if;
  insert into public.audit_logs (actor_id, actor_role, action, entity, entity_id, client_id, changes)
  values (auth.uid(), auth.role(), 'reveal', 'pay_secrets', case when cardinality(p_employees) = 1 then p_employees[1]::text end, p_client, jsonb_build_object('purpose', p_purpose, 'count', cardinality(p_employees)));
  return query select s.employee_id, extensions.pgp_sym_decrypt(s.id_enc, public.pay_key('shriki_pay_enc')),
      case when p_purpose in ('payslip', 'bank', 'card') and s.bank_enc is not null then extensions.pgp_sym_decrypt(s.bank_enc, public.pay_key('shriki_pay_enc'))::jsonb end
    from public.pay_secrets s where s.client_id = p_client and s.employee_id = any (p_employees);
end $$;

-- everything one month needs, read at one moment
create or replace function public.pay_inputs_raw(p_client uuid, p_period date) returns jsonb language sql stable security definer set search_path = '' as $$
  with m as (select p_period as a, (p_period + interval '1 month - 1 day')::date as z, (p_period - 7) as w)
  select jsonb_build_object(
    'period', p_period,
    'employer', (select to_jsonb(x) - 'updated_at' from public.pay_employers x where x.client_id = p_client),
    'business', (select jsonb_build_object('name', s.legal_name, 'tax_id', s.tax_id, 'address', s.address, 'entity_type', s.entity_type) from public.acc_settings s where s.client_id = p_client),
    'params', (select to_jsonb(x) from public.pay_params x where x.status <> 'retired' and p_period between x.effective_from and x.effective_to order by (x.status = 'approved') desc, x.effective_from desc, x.created_at desc limit 1),
    'employees', (select coalesce(jsonb_agg(to_jsonb(e) - 'updated_at' - 'notes' order by e.emp_no, e.id), '[]') from public.pay_employees e, m where e.client_id = p_client and e.start_date <= m.z
        and (e.end_date is null or e.end_date >= m.a or exists (select 1 from public.pay_items i where i.employee_id = e.id and i.from_month = p_period and i.to_month = p_period))),
    'terms', (select coalesce(jsonb_agg(to_jsonb(t) - 'updated_at' order by t.employee_id, t.effective_from), '[]') from public.pay_terms t, m where t.client_id = p_client and t.effective_from <= m.z),
    'tax101', (select coalesce(jsonb_agg(to_jsonb(t) - 'notes' order by t.employee_id), '[]') from (select distinct on (x.employee_id) x.* from public.pay_tax101 x, m where x.client_id = p_client and x.year = extract(year from p_period) and x.valid_from <= m.z order by x.employee_id, x.version desc) t),
    'items', (select coalesce(jsonb_agg((to_jsonb(i) - 'updated_at') || jsonb_build_object('component', to_jsonb(c) - 'updated_at') order by i.employee_id, c.code, i.id), '[]') from public.pay_items i join public.pay_components c on c.id = i.component_id where i.client_id = p_client and i.from_month <= p_period and (i.to_month is null or i.to_month >= p_period)),
    'attendance', (select coalesce(jsonb_agg(to_jsonb(t) - 'updated_at' - 'note' order by t.employee_id, t.work_date, t.time_in), '[]') from public.pay_attendance t, m where t.client_id = p_client and t.work_date between m.w and m.z),
    'monthly', (select coalesce(jsonb_agg(to_jsonb(t) - 'updated_at' order by t.employee_id), '[]') from public.pay_monthly t where t.client_id = p_client and t.period = p_period),
    'absences', (select coalesce(jsonb_agg(to_jsonb(t) - 'updated_at' - 'note' order by t.employee_id, t.start_date), '[]') from public.pay_absences t, m where t.client_id = p_client and t.start_date <= m.z and t.end_date >= m.a),
    'history', (select coalesce(jsonb_agg(jsonb_build_object('employee_id', r.employee_id, 'period', u.period, 'taxable', r.taxable, 'tax', r.income_tax, 'relief', r.snapshot #> '{tax,relief}', 'ni_regular', r.snapshot #> '{bases,ni_regular}', 'ni_spread', nullif(r.snapshot #> '{bases,ni_spread}', 'null'), 'regular', r.snapshot #> '{bases,regular}', 'vac', r.snapshot #> '{leave,vacation}', 'sick', r.snapshot #> '{leave,sick}') order by r.employee_id, u.period), '[]')
        from public.pay_results r join public.pay_runs u on u.id = r.run_id where r.client_id = p_client and u.status = 'locked' and u.period < p_period),
    'locked', (select jsonb_build_object('run_id', u.id, 'run_no', u.run_no, 'net', (select jsonb_object_agg(r.employee_id, r.net) from public.pay_results r where r.run_id = u.id)) from public.pay_runs u where u.client_id = p_client and u.period = p_period and u.status = 'locked'));
$$;
create or replace function public.pay_inputs(p_client uuid, p_period date) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare j jsonb;
begin
  perform public.pay_require(p_client);
  j := public.pay_inputs_raw(p_client, p_period);
  return j || jsonb_build_object('fingerprint', md5(j::text));
end $$;

-- stores a calculated month as a draft, replacing the previous draft. Checks the arithmetic of every payslip again
create or replace function public.pay_run_save(p_client uuid, p_period date, p_engine text, p_fingerprint text, p_results jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare j jsonb; r jsonb; t jsonb; rid uuid; ln numeric; cnt int; seen uuid[] := '{}'; eid uuid; no int;
begin
  perform public.pay_require(p_client);
  perform pg_advisory_xact_lock(hashtext(p_client::text || ':payroll'));
  j := public.pay_inputs_raw(p_client, p_period);
  if md5(j::text) <> p_fingerprint then raise exception 'הנתונים השתנו מאז החישוב. יש לחשב מחדש'; end if;
  if jsonb_typeof(j -> 'params') is distinct from 'object' then raise exception 'אין פרמטרים לתקופה הזאת'; end if;
  if jsonb_typeof(p_results) <> 'array' or jsonb_array_length(p_results) = 0 then raise exception 'אין עובדים לחישוב'; end if;
  if jsonb_array_length(p_results) <> jsonb_array_length(j -> 'employees') then raise exception 'חסרים עובדים בחישוב'; end if;
  if exists (select 1 from public.pay_runs where client_id = p_client and period = p_period and status = 'approved') then raise exception 'יש הרצה מאושרת לחודש הזה. יש לבטל את האישור או לנעול אותה'; end if;
  delete from public.pay_runs where client_id = p_client and period = p_period and status = 'draft';
  select coalesce(max(run_no), 0) + 1 into no from public.pay_runs where client_id = p_client and period = p_period;
  insert into public.pay_runs (client_id, period, run_no, params_id, params_data, engine, fingerprint, created_by)
  values (p_client, p_period, no, (j #>> '{params,id}')::uuid, j #> '{params,data}', p_engine, p_fingerprint, auth.uid()) returning id into rid;
  for r in select * from jsonb_array_elements(p_results) loop
    t := r -> 'totals'; eid := (r ->> 'employee_id')::uuid;
    if eid = any (seen) or not exists (select 1 from jsonb_array_elements(j -> 'employees') e where (e ->> 'id')::uuid = eid) then raise exception 'רשימת העובדים אינה תואמת'; end if;
    seen := seen || eid;
    select coalesce(sum((l ->> 'amount')::numeric), 0) into ln from jsonb_array_elements(r -> 'earnings') l;
    if ln <> (t ->> 'gross')::numeric then raise exception 'סכום התשלומים אינו תואם לברוטו'; end if;
    select coalesce(sum((l ->> 'amount')::numeric), 0) into ln from jsonb_array_elements(r -> 'deductions') l;
    if ln <> (t ->> 'gross')::numeric - (t ->> 'net')::numeric
      or ln <> (t ->> 'income_tax')::numeric + (t ->> 'ni_ee')::numeric + (t ->> 'health')::numeric + (t ->> 'pension_ee')::numeric + (t ->> 'study_ee')::numeric + (t ->> 'other_ded')::numeric then raise exception 'סכום הניכויים אינו תואם לנטו'; end if;
    if (t ->> 'employer_cost')::numeric <> (t ->> 'gross')::numeric + (t ->> 'ni_er')::numeric + (t ->> 'pension_er')::numeric + (t ->> 'severance_er')::numeric + (t ->> 'study_er')::numeric + (t ->> 'wage_tax')::numeric then raise exception 'עלות המעסיק אינה תואמת לרכיביה'; end if;
    insert into public.pay_results (run_id, client_id, employee_id, snapshot, gross, taxable, income_tax, ni_ee, health, pension_ee, study_ee, other_ded, net, ni_er, pension_er, severance_er, study_er, wage_tax, employer_cost, blocked, sha256)
    values (rid, p_client, eid, r, (t ->> 'gross')::numeric, (t ->> 'taxable')::numeric, (t ->> 'income_tax')::numeric, (t ->> 'ni_ee')::numeric, (t ->> 'health')::numeric, (t ->> 'pension_ee')::numeric, (t ->> 'study_ee')::numeric, (t ->> 'other_ded')::numeric, (t ->> 'net')::numeric,
      (t ->> 'ni_er')::numeric, (t ->> 'pension_er')::numeric, (t ->> 'severance_er')::numeric, (t ->> 'study_er')::numeric, (t ->> 'wage_tax')::numeric, (t ->> 'employer_cost')::numeric,
      (t ->> 'net')::numeric < 0 or exists (select 1 from jsonb_array_elements(r -> 'warnings') w where w ->> 'level' = 'block'),
      encode(extensions.digest(r::text, 'sha256'), 'hex'));
  end loop;
  return rid;
end $$;

create or replace function public.pay_run_totals(p_run uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('employees', count(*), 'gross', sum(gross), 'taxable', sum(taxable), 'income_tax', sum(income_tax), 'ni_ee', sum(ni_ee), 'health', sum(health), 'pension_ee', sum(pension_ee), 'study_ee', sum(study_ee), 'other_ded', sum(other_ded), 'net', sum(net),
    'ni_er', sum(ni_er), 'pension_er', sum(pension_er), 'severance_er', sum(severance_er), 'study_er', sum(study_er), 'wage_tax', sum(wage_tax), 'employer_cost', sum(employer_cost), 'blocked', count(*) filter (where blocked)) from public.pay_results where run_id = p_run;
$$;

create or replace function public.pay_run_approve(p_run uuid, p_approve boolean default true) returns void language plpgsql security definer set search_path = '' as $$
declare u public.pay_runs;
begin
  select * into u from public.pay_runs where id = p_run; perform public.pay_require(u.client_id);
  perform pg_advisory_xact_lock(hashtext(u.client_id::text || ':payroll'));
  select * into u from public.pay_runs where id = p_run for update;
  if not p_approve then
    if u.status <> 'approved' then raise exception 'ההרצה אינה מאושרת'; end if;
    update public.pay_runs set status = 'draft', approved_by = null, approved_at = null where id = p_run; return;
  end if;
  if u.status is distinct from 'draft' then raise exception 'אפשר לאשר רק טיוטה'; end if;
  if (select status from public.pay_params where id = u.params_id) <> 'approved' then raise exception 'הפרמטרים של התקופה עדיין לא אושרו. אין לאשר שכר לפני אישורם'; end if;
  if md5(public.pay_inputs_raw(u.client_id, u.period)::text) <> u.fingerprint then raise exception 'הנתונים השתנו מאז החישוב. יש לחשב מחדש'; end if;
  if exists (select 1 from public.pay_results where run_id = p_run and blocked) then raise exception 'יש תלושים חסומים. יש לטפל בחריגים ולחשב מחדש'; end if;
  update public.pay_runs set status = 'approved', approved_by = auth.uid(), approved_at = now() where id = p_run;
end $$;

-- locks the month: journal entry + 102 summary + status, all or nothing
create or replace function public.pay_run_lock(p_run uuid, p_replace_manual boolean default false) returns uuid language plpgsql security definer set search_path = '' as $$
declare u public.pay_runs; prev public.pay_runs; t jsonb; a jsonb; ls jsonb; jid uuid; ref text; d numeric; c numeric;
begin
  select * into u from public.pay_runs where id = p_run; perform public.pay_require(u.client_id);
  perform pg_advisory_xact_lock(hashtext(u.client_id::text || ':payroll'));
  select * into u from public.pay_runs where id = p_run for update;
  if u.status is distinct from 'approved' then raise exception 'אפשר לנעול רק הרצה מאושרת'; end if;
  -- fingerprint again: something may have changed between approval and locking
  if md5(public.pay_inputs_raw(u.client_id, u.period)::text) <> u.fingerprint then raise exception 'הנתונים השתנו מאז האישור. יש לבטל את האישור ולחשב מחדש'; end if;
  t := public.pay_run_totals(p_run);
  select * into prev from public.pay_runs where client_id = u.client_id and period = u.period and status = 'locked' for update;
  if prev.id is null and not p_replace_manual and exists (select 1 from public.acc_payroll where client_id = u.client_id and period = u.period) then raise exception 'MANUAL_SUMMARY: כבר קיים סיכום שכר ידני לחודש הזה'; end if;
  select accounts into a from public.pay_employers where client_id = u.client_id;
  ref := 'שכר ' || to_char(u.period, 'MM/YYYY') || case when u.run_no > 1 then ' תיקון ' || u.run_no else '' end;
  select jsonb_agg(jsonb_build_object('account', acc, 'debit', dr, 'credit', cr) order by o), sum(dr), sum(cr) into ls, d, c from (
    select 1 o, a ->> 'wages' acc, (t ->> 'gross')::numeric dr, 0::numeric cr
    union all select 2, a ->> 'social', (t ->> 'employer_cost')::numeric - (t ->> 'gross')::numeric, 0
    union all select 3, a ->> 'tax',   0, (t ->> 'income_tax')::numeric + (t ->> 'wage_tax')::numeric
    union all select 4, a ->> 'ni',    0, (t ->> 'ni_ee')::numeric + (t ->> 'health')::numeric + (t ->> 'ni_er')::numeric
    union all select 5, a ->> 'funds', 0, (t ->> 'pension_ee')::numeric + (t ->> 'study_ee')::numeric + (t ->> 'pension_er')::numeric + (t ->> 'severance_er')::numeric + (t ->> 'study_er')::numeric
    union all select 6, a ->> 'other', 0, (t ->> 'other_ded')::numeric
    union all select 7, a ->> 'net',   0, (t ->> 'net')::numeric) x where dr <> 0 or cr <> 0;
  if ls is null or d <> c then raise exception 'פקודת השכר אינה מאוזנת: חובה % זכות %', d, c; end if;
  -- a refund of tax can turn a line negative: move it to the other side
  select jsonb_agg(jsonb_build_object('account', l ->> 'account', 'debit', greatest((l ->> 'debit')::numeric, 0) + greatest(-(l ->> 'credit')::numeric, 0), 'credit', greatest((l ->> 'credit')::numeric, 0) + greatest(-(l ->> 'debit')::numeric, 0))) into ls from jsonb_array_elements(ls) l;
  if exists (select 1 from jsonb_array_elements(ls) l where not exists (select 1 from public.acc_accounts k where k.code = l ->> 'account' and (k.client_id is null or k.client_id = u.client_id))) then raise exception 'אחד מחשבונות השכר אינו קיים באינדקס החשבונות'; end if;
  if prev.id is not null then
    update public.acc_journal set voided_at = now() where id = prev.journal_id and voided_at is null;
    update public.pay_runs set status = 'superseded' where id = prev.id;
  end if;
  insert into public.acc_journal (client_id, entry_date, ref, memo, lines, created_by, replaces_id)
  values (u.client_id, (u.period + interval '1 month - 1 day')::date, ref, 'פקודת שכר ' || to_char(u.period, 'MM/YYYY') || ' · ' || (t ->> 'employees') || ' עובדים', ls, auth.uid(), prev.journal_id) returning id into jid;
  perform set_config('shriki.pay', 'on', true);
  insert into public.acc_payroll (client_id, period, employees, gross_wages, income_tax_withheld, ni_employee, ni_employer, health_tax, notes)
  values (u.client_id, u.period, (t ->> 'employees')::int, (t ->> 'gross')::numeric, (t ->> 'income_tax')::numeric, (t ->> 'ni_ee')::numeric, (t ->> 'ni_er')::numeric, (t ->> 'health')::numeric, 'נוצר מהרצת שכר ' || u.run_no)
  on conflict (client_id, period) do update set employees = excluded.employees, gross_wages = excluded.gross_wages, income_tax_withheld = excluded.income_tax_withheld, ni_employee = excluded.ni_employee, ni_employer = excluded.ni_employer, health_tax = excluded.health_tax, notes = excluded.notes;
  perform set_config('shriki.pay', '', true);
  update public.pay_runs set status = 'locked', locked_by = auth.uid(), locked_at = now(), journal_id = jid where id = p_run;
  return jid;
end $$;

create or replace function public.pay_params_approve(p_id uuid, p_note text) returns void language plpgsql security definer set search_path = '' as $$
declare p public.pay_params;
begin
  perform public.acc_require_office();
  perform pg_advisory_xact_lock(hashtext('pay_params'));
  select * into p from public.pay_params where id = p_id for update;
  if p.status is distinct from 'draft' then raise exception 'אפשר לאשר רק טיוטה'; end if;
  if jsonb_array_length(coalesce(p.data -> 'pending', '[]')) > 0 then raise exception 'יש בסט ערכים שעדיין לא פורסמו או לא עודכנו. יש לעדכן אותם ולהסיר אותם מרשימת הממתינים'; end if;
  if length(trim(coalesce(p_note, ''))) < 5 then raise exception 'יש לכתוב מי בדק ומול איזה מקור'; end if;
  if exists (select 1 from public.pay_params x where x.status = 'approved' and daterange(x.effective_from, x.effective_to, '[]') && daterange(p.effective_from, p.effective_to, '[]')) then raise exception 'יש סט מאושר לאותה תקופה. יש להוציא אותו משימוש קודם'; end if;
  perform set_config('shriki.pay', 'on', true);
  update public.pay_params set status = 'approved', approved_by = auth.uid(), approved_at = now(), approval_note = trim(p_note) where id = p_id;
  perform set_config('shriki.pay', '', true);
end $$;
create or replace function public.pay_params_retire(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.acc_require_office();
  perform set_config('shriki.pay', 'on', true);
  update public.pay_params set status = 'retired' where id = p_id and status = 'approved';
  if not found then raise exception 'הסט אינו מאושר'; end if;
  perform set_config('shriki.pay', '', true);
end $$;

-- the month across all employers, for the office payroll board
create or replace function public.pay_board(p_period date) returns table (client_id uuid, business_name text, employees bigint, status text, run_no int, gross numeric, net numeric, due_102 numeric, tax_period int, reported jsonb)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.acc_require_office();
  return query select e.client_id, coalesce(nullif(s.legal_name, ''), c.business_name),
      (select count(*) from public.pay_employees x where x.client_id = e.client_id and x.start_date < p_period + interval '1 month' and (x.end_date is null or x.end_date >= p_period)),
      r.status, r.run_no, y.g, y.n, y.d, e.tax_period,
      (select coalesce(jsonb_object_agg(p.kind, p.run_id = r.id), '{}') from public.pay_reports p where p.client_id = e.client_id and p.period = p_period)
    from public.pay_employers e join public.clients c on c.id = e.client_id and c.office_access left join public.acc_settings s on s.client_id = e.client_id
    left join lateral (select u.id, u.status, u.run_no from public.pay_runs u where u.client_id = e.client_id and u.period = p_period and u.status <> 'superseded' order by u.run_no desc limit 1) r on true
    left join lateral (select sum(z.gross) g, sum(z.net) n, sum(z.income_tax + z.wage_tax + z.ni_ee + z.health + z.ni_er) d from public.pay_results z where z.run_id = r.id) y on true
   where e.active order by 2;
end $$;

/* ---------- permissions on functions ---------- */
do $$ declare f record; begin
  for f in select p.oid::regprocedure s, p.proname n from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'pay\_%' loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.s);
    if f.n in ('pay_employee_save','pay_reveal','pay_inputs','pay_run_save','pay_run_approve','pay_run_lock','pay_params_approve','pay_params_retire','pay_board') then execute format('grant execute on function %s to authenticated', f.s); end if;
  end loop;
end $$;

/* ---------- shared accounts and pay components ---------- */
insert into public.acc_accounts (client_id, code, name, is_expense_category, sort)
select null, v.c, v.n, false, v.c::int from (values ('6110','הוצאות סוציאליות לשכר'), ('2320','קופות גמל, פנסיה והשתלמות לשלם'), ('2330','שכר נטו לשלם'), ('2340','ניכויים אחרים מעובדים לשלם')) v(c, n)
 where not exists (select 1 from public.acc_accounts a where a.client_id is null and a.code = v.c);

insert into public.pay_components (code, name, kind, taxable, ni, pension, study, irregular) values
 ('BONUS','בונוס / מענק','earning',true,true,false,false,true), ('COMMISSION','עמלות','earning',true,true,true,true,false), ('ADDITION','תוספת קבועה','earning',true,true,true,true,false),
 ('GLOBAL_OT','שעות נוספות גלובליות','earning',true,true,false,false,false), ('BACKPAY','הפרשי שכר','earning',true,true,true,true,true), ('VAC_REDEMPTION','פדיון חופשה','earning',true,true,false,false,true),
 ('NOTICE','תמורת הודעה מוקדמת','earning',true,true,false,false,true), ('CAR','שווי רכב','benefit',true,true,false,false,false), ('MEALS','שווי ארוחות','benefit',true,true,false,false,false), ('PHONE','שווי טלפון','benefit',true,true,false,false,false),
 ('GIFT','שווי מתנה','benefit',true,true,false,false,false), ('EXPENSES','החזר הוצאות','reimbursement',false,false,false,false,false), ('ADVANCE','מקדמה / מפרעה','deduction',false,false,false,false,false),
 ('LOAN','החזר הלוואה','deduction',false,false,false,false,false), ('ATTACHMENT','עיקול','deduction',false,false,false,false,false), ('UNION','דמי חבר / טיפול','deduction',false,false,false,false,false), ('OTHER_DED','ניכוי אחר','deduction',false,false,false,false,false);

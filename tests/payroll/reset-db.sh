#!/bin/bash
# builds an empty test database: the SHRIKI+ structure (no data) + the payroll migrations + invented sample data
set -e
R=$(cd "$(dirname "$0")/../.." && pwd); P="psql -h ${PGHOST:-/tmp} -p ${PGPORT:-5544} -U postgres -q -v ON_ERROR_STOP=1"
export PGOPTIONS='-c client_min_messages=warning'
$P -c "drop database if exists pay with (force)" -c "create database pay"
$P -c "do \$\$ declare r text; begin foreach r in array array['anon','authenticated','authenticator','service_role'] loop if exists(select 1 from pg_roles where rolname=r) then execute 'drop role '||r; end if; end loop; end \$\$"
$P -d pay -f $R/tests/payroll/base-schema.sql
for m in $R/supabase/migrations/*_payroll_*.sql; do $P -1 -d pay -f "$m"; done
$P -d pay -f $R/tests/payroll/seed.sql

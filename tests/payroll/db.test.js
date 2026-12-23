'use strict';
const { test, before, after } = require('node:test'), A = require('node:assert/strict'), { execFileSync } = require('node:child_process'), path = require('node:path');
const { start, api, jwt, U, C } = require('./local-stack.js'), E = require('../../payroll-engine.js');
const sql = s => execFileSync('psql', ['-h', process.env.PGHOST || '/tmp', '-p', process.env.PGPORT || '5544', '-U', 'postgres', '-d', 'pay', '-Atc', s], { encoding: 'utf8' }).trim();
let S, office, client, other, anon, paramsId, e1, e2;
const ok = r => { A.ok(r.status < 300, r.status + ' ' + JSON.stringify(r.data)); return r.data; }, no = (r, t) => { A.ok(r.status >= 400, 'should fail: ' + JSON.stringify(r.data)); if (t) A.match(r.data.message, t); };
const rpc = (a, f, b) => a('POST', 'rpc/' + f, b);
const calc = async (cid, period, tweak) => { const i = ok(await rpc(office, 'pay_inputs', { p_client: cid, p_period: period })), res = E.run(i); if (tweak) tweak(res); return rpc(office, 'pay_run_save', { p_client: cid, p_period: period, p_engine: E.VERSION, p_fingerprint: i.fingerprint, p_results: res }); };
const emp = x => ({ client_id: C.a, emp_no: '1', first_name: 'דנה', last_name: 'דוגמה', gender: 'f', birth_date: '1990-03-03', start_date: '2025-01-01', national_id: '123456782', bank: { bank: '12', branch: '600', account: '123456' }, ...x });
before(async () => { execFileSync('bash', [path.join(__dirname, 'reset-db.sh')]); S = await start(); office = api(S.url, jwt(U.office)); client = api(S.url, jwt(U.client)); other = api(S.url, jwt(U.other)); anon = api(S.url, null); });
after(() => S.stop());

test('employers, employees, encryption', async () => {
  for (const c of [C.a, C.b]) ok(await office('POST', 'pay_employers', { client_id: c, deductions_file: '912345678' }));
  no(await office('POST', 'pay_employers', { client_id: C.closed }));                       // the business did not give the office access
  e1 = ok(await rpc(office, 'pay_employee_save', { p: emp() })); e2 = ok(await rpc(office, 'pay_employee_save', { p: emp({ client_id: C.b, national_id: '000000026' }) }));
  no(await rpc(office, 'pay_employee_save', { p: emp({ emp_no: '9', national_id: '123456789' }) }), /אינו תקין/);
  no(await rpc(office, 'pay_employee_save', { p: emp({ emp_no: '9' }) }), /כבר קיים/);
  no(await rpc(office, 'pay_employee_save', { p: emp({ client_id: C.closed }) }), /אין גישה/);
  A.equal(sql(`select count(*) from pay_secrets where position('123456782' in encode(id_enc,'escape'))>0 or id_hmac like '%123456782%'`), '0');
  A.equal(sql(`select count(*) from audit_logs where changes::text like '%123456782%'`), '0');
  no(await office('GET', 'pay_secrets?select=*'));
  const r = ok(await rpc(office, 'pay_reveal', { p_client: C.a, p_employees: [e1, e2], p_purpose: 'card' })); A.equal(r.length, 1); A.equal(r[0].national_id, '123456782'); A.equal(r[0].bank.account, '123456');
  A.equal(sql(`select count(*) from audit_logs where action='reveal'`), '1');
  ok(await rpc(office, 'pay_employee_save', { p: { ...emp({ id: e1, title: 'מנהלת' }), national_id: '', bank: null } })); A.equal(ok(await rpc(office, 'pay_reveal', { p_client: C.a, p_employees: [e1], p_purpose: 'payslip' }))[0].national_id, '123456782');
});
test('isolation: business users, strangers and anonymous callers get nothing', async () => {
  const T = ['pay_params', 'pay_employers', 'pay_employees', 'pay_terms', 'pay_tax101', 'pay_components', 'pay_items', 'pay_attendance', 'pay_absences', 'pay_monthly', 'pay_reports', 'pay_runs', 'pay_results'];
  for (const t of T) { for (const u of [client, other]) A.deepEqual(ok(await u('GET', t + '?select=*')), [], t); A.ok((await anon('GET', t + '?select=*')).status >= 400, t); }
  for (const u of [client, other, anon]) { no(await rpc(u, 'pay_inputs', { p_client: C.a, p_period: '2026-11-01' })); no(await rpc(u, 'pay_reveal', { p_client: C.a, p_employees: [e1], p_purpose: 'card' })); no(await rpc(u, 'pay_employee_save', { p: emp({ emp_no: '7', national_id: '111111118' }) })); no(await rpc(u, 'pay_board', { p_period: '2026-11-01' })); }
  no(await client('POST', 'pay_terms', { client_id: C.a, employee_id: e1, effective_from: '2025-01-01', pay_type: 'monthly', rate: 1 }));
  for (const f of ['pay_key', 'pay_inputs_raw', 'pay_run_totals']) A.ok((await rpc(office, f, f === 'pay_key' ? { p_name: 'shriki_pay_enc' } : f === 'pay_run_totals' ? { p_run: C.a } : { p_client: C.a, p_period: '2026-11-01' })).status >= 400, f);
});
test('one employer cannot use another employer\'s employee, component or record', async () => {
  no(await office('POST', 'pay_terms', { client_id: C.a, employee_id: e2, effective_from: '2025-01-01', pay_type: 'monthly', rate: 9000 }));
  const own = ok(await office('POST', 'pay_components', { client_id: C.b, code: 'OWN', name: 'רכיב פרטי', kind: 'earning', taxable: true, ni: true }))[0];
  no(await office('POST', 'pay_items', { client_id: C.a, employee_id: e1, component_id: own.id, from_month: '2026-11-01', rate: 5 }), /אינו שייך/);
  no(await office('POST', 'pay_components', { client_id: null, code: 'Z', name: 'z', kind: 'earning' }));
  no(await office('PATCH', `pay_employers?client_id=eq.${C.a}`, { client_id: C.b }));
});
test('month: calculate, approve only with approved parameters, lock', async () => {
  for (const [c, e] of [[C.a, e1], [C.b, e2]]) { ok(await office('POST', 'pay_terms', { client_id: c, employee_id: e, effective_from: '2025-01-01', pay_type: 'monthly', rate: 12000, pension_from: '2025-01-01' })); ok(await office('POST', 'pay_tax101', { client_id: c, employee_id: e, year: 2026, valid_from: '2026-01-01', signed_at: '2026-01-02' })); }
  let run = ok(await calc(C.a, '2026-10-01')); no(await rpc(office, 'pay_run_approve', { p_run: run }), /הפרמטרים/);
  paramsId = ok(await office('GET', 'pay_params?select=id,status&effective_from=eq.2026-01-01'))[0].id; const next = ok(await office('GET', 'pay_params?select=id&effective_from=eq.2027-01-01'))[0].id; no(await rpc(office, 'pay_params_approve', { p_id: next, p_note: 'בדיקה אוטומטית' }), /לא פורסמו/); no(await office('PATCH', 'pay_params?id=eq.' + paramsId, { status: 'approved' }), /אישור/); no(await rpc(office, 'pay_params_approve', { p_id: paramsId, p_note: '' }), /מי בדק/);
  ok(await rpc(office, 'pay_params_approve', { p_id: paramsId, p_note: 'בדיקה אוטומטית בסביבת ניסוי' })); no(await office('PATCH', 'pay_params?id=eq.' + paramsId, { name: 'x' }), /אינו ניתן לשינוי/); no(await office('DELETE', 'pay_params?id=eq.' + paramsId));
  no(await rpc(office, 'pay_run_approve', { p_run: run }), /לחשב מחדש/);
  run = ok(await calc(C.a, '2026-10-01')); no(await rpc(office, 'pay_run_lock', { p_run: run }), /מאושרת/); ok(await rpc(office, 'pay_run_approve', { p_run: run }));
  const r = await Promise.all(Array.from({ length: 6 }, () => rpc(office, 'pay_run_lock', { p_run: run }))); A.equal(r.filter(x => x.status < 300).length, 1, 'six simultaneous locks, one succeeds');
  A.equal(sql(`select count(*)||'|'||sum(debit-credit)||'|'||sum(debit) from acc_entries where client_id='${C.a}'`).split('|').slice(0, 2).join(), '6,0.00');
  const p = ok(await office('GET', 'acc_payroll?select=*&client_id=eq.' + C.a)); A.equal(p.length, 1); A.deepEqual([p[0].gross_wages, p[0].ni_employee, p[0].health_tax, p[0].ni_employer], [12000, 381, 471, 673.84]);
  // the existing 102 filing picks the amount up from payroll
  sql(`insert into acc_filings(id,client_id,kind,period_start,period_end,due_date,status) values('20000000-0000-0000-0000-000000000001','${C.a}','withholding_102','2026-10-01','2026-10-31','2026-11-15','open')`);
  A.equal(ok(await rpc(office, 'acc_filing_amount', { p_filing: '20000000-0000-0000-0000-000000000001' })), Math.round((p[0].income_tax_withheld + 381 + 471 + 673.84) * 100) / 100);
});
test('a locked month cannot be changed by anyone through the API, nor by the database owner', async () => {
  const run = ok(await office('GET', `pay_runs?select=id&client_id=eq.${C.a}&status=eq.locked`))[0].id;
  no(await office('PATCH', 'pay_runs?id=eq.' + run, { status: 'draft' })); no(await office('DELETE', 'pay_results?run_id=eq.' + run)); no(await rpc(office, 'pay_run_approve', { p_run: run, p_approve: false }));
  no(await office('PATCH', 'acc_payroll?client_id=eq.' + C.a, { gross_wages: 1 }), /הרצת שכר נעולה/); no(await office('DELETE', 'acc_payroll?client_id=eq.' + C.a), /הרצת שכר נעולה/);
  for (const s of [`update pay_results set net=1`, `delete from pay_results`, `delete from pay_runs`, `update pay_runs set status='draft'`, `update pay_runs set engine='x'`]) A.throws(() => sql(s), s);
  A.equal(sql(`select bool_and(sha256=encode(extensions.digest(snapshot::text,'sha256'),'hex')) from pay_results`), 't');
  no(await office('PATCH', 'pay_tax101?client_id=eq.' + C.a, { notes: 'x' }), /חתום/);
  no(await office('DELETE', 'pay_employers?client_id=eq.' + C.a));
});
test('correction: new run, old entry reversed, books balanced, summary updated', async () => {
  ok(await office('POST', 'pay_terms', { client_id: C.a, employee_id: e1, effective_from: '2026-10-01', pay_type: 'monthly', rate: 13000, pension_from: '2025-01-01' }));
  const run = ok(await calc(C.a, '2026-10-01')); ok(await rpc(office, 'pay_run_approve', { p_run: run })); ok(await rpc(office, 'pay_run_lock', { p_run: run }));
  A.deepEqual(ok(await office('GET', `pay_runs?select=run_no,status&client_id=eq.${C.a}&order=run_no`)), [{ run_no: 1, status: 'superseded' }, { run_no: 2, status: 'locked' }]);
  A.equal(sql(`select sum(debit)-sum(credit) from acc_entries where client_id='${C.a}' and account='6100'`), '13000.00'); A.equal(sql(`select sum(debit-credit) from acc_entries where client_id='${C.a}'`), '0.00');
  A.equal(ok(await office('GET', 'acc_payroll?select=gross_wages&client_id=eq.' + C.a))[0].gross_wages, 13000);
  const s = ok(await office('GET', `pay_results?select=snapshot&run_id=eq.${run}`))[0].snapshot; A.ok(s.previous_net > 0 && s.previous_net < s.totals.net);
});
test('report marks belong to one locked run and turn outdated after a correction', async () => {
  const runs = ok(await office('GET', `pay_runs?select=id,status&client_id=eq.${C.a}`)), id = s => runs.find(r => r.status === s).id, mark = x => office('POST', 'pay_reports', { client_id: C.a, period: '2026-10-01', kind: '102_ni', reported_on: '2026-11-10', ...x });
  ok(await mark({ run_id: id('superseded') })); no(await mark({ run_id: id('locked') })); const b = async () => ok(await rpc(office, 'pay_board', { p_period: '2026-10-01' })).find(r => r.client_id === C.a).reported;
  A.deepEqual(await b(), { '102_ni': false }); ok(await office('PATCH', `pay_reports?client_id=eq.${C.a}`, { run_id: id('locked') })); A.deepEqual(await b(), { '102_ni': true }); no(await office('POST', 'pay_reports', { client_id: C.b, period: '2026-10-01', kind: '102_ni', reported_on: '2026-11-10', run_id: id('locked') }));
});
test('the server rejects altered results, stale data and blocked payslips', async () => {
  no(await calc(C.a, '2026-11-01', r => { r[0].totals.net += 100; }), /נטו/); no(await calc(C.a, '2026-11-01', r => { r[0].earnings[0].amount += 1; }), /ברוטו/); no(await calc(C.a, '2026-11-01', r => { r[0].totals.employer_cost += 1; }), /עלות/); no(await calc(C.a, '2026-11-01', r => { r[0].employee_id = e2; }), /אינה תואמת/); no(await calc(C.a, '2026-11-01', r => { r.pop(); }), /אין עובדים|חסרים/);
  let run = ok(await calc(C.a, '2026-11-01')); const comp = ok(await office('GET', 'pay_components?select=id&code=eq.LOAN'))[0].id;
  const it = ok(await office('POST', 'pay_items', { client_id: C.a, employee_id: e1, component_id: comp, from_month: '2026-11-01', to_month: '2026-11-01', rate: 50000 }))[0].id;
  no(await rpc(office, 'pay_run_approve', { p_run: run }), /השתנו/); run = ok(await calc(C.a, '2026-11-01')); no(await rpc(office, 'pay_run_approve', { p_run: run }), /חסומים/);
  ok(await office('DELETE', 'pay_items?id=eq.' + it)); run = ok(await calc(C.a, '2026-11-01')); ok(await rpc(office, 'pay_run_approve', { p_run: run }));
  ok(await office('POST', 'pay_items', { client_id: C.a, employee_id: e1, component_id: comp, from_month: '2026-11-01', to_month: '2026-11-01', rate: 10 })); no(await rpc(office, 'pay_run_lock', { p_run: run }), /השתנו/);
});
test('a manual 102 summary is not overwritten silently; a failed lock leaves nothing behind', async () => {
  ok(await office('POST', 'acc_payroll', { client_id: C.b, period: '2026-11-01', employees: 1, gross_wages: 5 })); const run = ok(await calc(C.b, '2026-11-01')); ok(await rpc(office, 'pay_run_approve', { p_run: run }));
  no(await rpc(office, 'pay_run_lock', { p_run: run }), /MANUAL_SUMMARY/); A.equal(sql(`select count(*) from acc_journal where client_id='${C.b}'`), '0');
  sql(`update pay_employers set accounts=accounts||'{"net":"9999"}' where client_id='${C.b}'`); no(await rpc(office, 'pay_run_lock', { p_run: run, p_replace_manual: true })); A.equal(sql(`select count(*) from acc_journal where client_id='${C.b}'`), '0'); A.equal(sql(`select gross_wages from acc_payroll where client_id='${C.b}'`), '5');
});
test('overlapping leave is refused; balances carry over', async () => {
  const a = { client_id: C.a, employee_id: e1, kind: 'vacation', start_date: '2026-11-02', end_date: '2026-11-03' }; ok(await office('POST', 'pay_absences', a)); no(await office('POST', 'pay_absences', { ...a, kind: 'sick', start_date: '2026-11-03' }));
  const i = ok(await rpc(office, 'pay_inputs', { p_client: C.a, p_period: '2026-11-01' })), r = E.run(i)[0]; A.equal(r.leave.vacation.open, 1); A.equal(r.leave.vacation.close, 0); A.equal(i.history.length, 1);
});
test('two-step verification, when the office requires it, also protects payroll', async () => {
  sql(`insert into office_settings(key,value) values('require_admin_mfa','on') on conflict (key) do update set value='on'`);
  no(await rpc(office, 'pay_inputs', { p_client: C.a, p_period: '2026-11-01' })); A.deepEqual(ok(await office('GET', 'pay_results?select=id')), []);
  ok(await rpc(api(S.url, jwt(U.office, { aal: 'aal2' })), 'pay_inputs', { p_client: C.a, p_period: '2026-11-01' }));
});
test('rollback script removes the module and leaves the books untouched', () => {
  const before = sql('select count(*),sum(debit) from acc_entries');
  execFileSync('psql', ['-h', process.env.PGHOST || '/tmp', '-p', process.env.PGPORT || '5544', '-U', 'postgres', '-d', 'pay', '-q', '-1', '-v', 'ON_ERROR_STOP=1', '-f', path.join(__dirname, '../../docs/payroll-rollback.sql')], { stdio: 'pipe' });
  A.equal(sql(`select count(*) from pg_class where relname like 'pay\\_%' and relkind='r'`), '0'); A.equal(sql(`select count(*) from pg_proc where proname like 'pay\\_%'`), '0'); A.equal(sql('select count(*),sum(debit) from acc_entries'), before);
});

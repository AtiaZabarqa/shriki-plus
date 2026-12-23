'use strict';
const { test } = require('node:test'), A = require('node:assert/strict');
const E = require('../../payroll-engine.js'), P = require('./params-2026.json');
const EMP = { id: 'e', client_id: 'c', emp_no: '1', first_name: 'א', last_name: 'ב', id_type: 'il', id_last4: '1111', bank_last3: '', gender: 'm', birth_date: '1990-05-05', address: '', city: '', title: '', department: '', start_date: '2024-01-01', end_date: null, ni_category: 'regular', ni_mode: 'main', vac_opening: 10, sick_opening: 20, opening_period: null, ytd_opening: {} };
const TERM = { employee_id: 'e', effective_from: '2024-01-01', pay_type: 'monthly', rate: 12000, position_pct: 100, daily_hours: 8.6, overtime: 'paid', travel_daily: 0, travel_monthly: 0, recuperation: 'none', recuperation_month: null, pension_from: null, pension_ee: 6, pension_er: 6.5, severance_er: 6, pension_cap: 'full', study_from: null, study_ee: 0, study_er: 0, vacation_days: null };
const F101 = { employee_id: 'e', id: 'f', year: 2026, version: 1, job: 'main', resident: true, children: [], extra_points: [], coordination: null, settlement_pct: 0, settlement_cap: 0, signed_at: '2026-01-01' };
const ER = { client_id: 'c', work_week: 5, month_hours: 182, day_minutes: 516, short_day: null, short_minutes: 456, week_minutes: 2520, tax_method: 'monthly', wage_tax: false, deductions_file: '', ni_file: '' };
const go = (o = {}) => E.run({ period: o.period || '2026-11-01', business: {}, params: { data: P }, employer: { ...ER, ...o.er }, employees: [{ ...EMP, ...o.emp }], terms: (o.terms || [{}]).map(t => ({ ...TERM, ...t })), tax101: o.f101 === null ? [] : [{ ...F101, ...o.f101 }], items: o.items || [], attendance: (o.att || []).map(a => ({ employee_id: 'e', break_min: 0, day_type: 'regular', status: 'approved', ...a })), monthly: o.mon ? [{ employee_id: 'e', days: 0, hours: 0, ot1: 0, ot2: 0, rest: 0, ...o.mon }] : [], absences: (o.abs || []).map(a => ({ employee_id: 'e', day_value: null, ...a })), history: (o.hist || []).map(h => ({ employee_id: 'e', ...h })), locked: o.locked || null })[0];
const item = (code, kind, rate, f = {}) => ({ employee_id: 'e', rate, qty: 1, note: '', component: { code, name: code, kind, taxable: false, ni: false, pension: false, study: false, irregular: false, ...f } });
const has = (r, t) => r.warnings.some(w => w.text.includes(t)), blocked = r => r.warnings.some(w => w.level === 'block');
const L = (r, c) => r.earnings.find(x => x.code === c)?.amount;

test('money arithmetic is exact and rounds half up', () => { A.equal(E.ag('1.005'), 101); A.equal(E.ag('0.07'), 7); A.equal(E.pct(100, '0.5'), 1); A.equal(E.pct(1010, 5), 51); A.equal(E.calc(-1010, [5], [100]), -51); });

/* against figures published by others (sources in the 2026 parameter set and docs/PAYROLL_STATUS_HE.md) */
test('published: tax on 15,000 before credits is 2,116', () => A.equal(E.progressive(1500000, P.tax.brackets), 211600));
test('published: employee insurance on 12,000 is 851.86', () => { const r = E.insurance(1200000, EMP, P.ni); A.equal(r.ee + r.health, 85186); });
test('published: employee insurance on the ceiling is 5,708.91, and no more above it', () => { for (const b of [5191000, 9000000]) { const r = E.insurance(b, EMP, P.ni); A.equal(r.ee + r.health, 570891); } });
test('published: combined employee and employer rates per category add up to the official totals', () => {
  const T = { regular: [8.78, 19.77], owner: [8.71, 19.34], under18: [0.61, 2.12], pension: [0.61, 2.12], disability: [3.84, 7.29], retire_f: [8.12, 17.36], retire_67: [8.06, 16.99], treaty: [5.55, 14.6] };
  for (const [k, [l, h]] of Object.entries(T)) { const r = P.ni.rates[k], s = a => Math.round(a.reduce((x, y) => x + +y, 0) * 100) / 100; A.deepEqual([s(r.low), s(r.high)], [l, h], k); }
});

/* worked out by hand */
test('12,000 single man: tax 971.50, net 10,176.50', () => {
  // 701 + 427 + 388 = 1516.00 ; 2.25 * 242 = 544.50 ; 80.11 + 300.79 ; 248.81 + 222.15
  const r = go(), t = r.totals; A.deepEqual([t.gross, t.income_tax, t.ni_ee, t.health, t.net, t.ni_er], [12000, 971.5, 381, 471, 10176.5, 673.84]); A.equal(blocked(r), false);
});
test('bracket edges', () => { A.equal(E.progressive(701000, P.tax.brackets), 70100); A.equal(E.progressive(1006000, P.tax.brackets), 112800); A.equal(E.progressive(6013000, P.tax.brackets), 70100 + 42700 + 178800 + 189100 + 755650 + 631680); A.equal(E.progressive(6013100, P.tax.brackets) - E.progressive(6013000, P.tax.brackets), 50); });
test('pension and study fund: bases, employer cost, credit', () => {
  const r = go({ terms: [{ pension_from: '2024-01-01', study_from: '2024-01-01', study_ee: 2.5, study_er: 7.5 }] }), t = r.totals;
  A.deepEqual([t.pension_ee, t.pension_er, t.severance_er, t.study_ee, t.study_er], [720, 780, 720, 300, 900]);
  A.equal(r.tax.pension_credit, 237.65); A.equal(t.income_tax, 733.85); A.equal(t.employer_cost, 12000 + 673.84 + 780 + 720 + 900);
});
test('employer contributions above the ceilings become taxable income', () => {
  const r = go({ terms: [{ rate: 50000, pension_from: '2024-01-01', pension_er: 7.5, severance_er: 8.333, study_from: '2024-01-01', study_ee: 2.5, study_er: 7.5 }] });
  // 3750 - 2581.73 ; 4166.5 - 3800 ; 3750 - 1178.40
  A.equal(r.bases.excess, Math.round((1168.27 + 366.5 + 2571.6) * 100) / 100); A.equal(r.totals.taxable, 50000 + r.bases.excess);
});
test('average-wage pension cap', () => A.equal(go({ terms: [{ rate: 20000, pension_from: '2024-01-01', pension_cap: 'average' }] }).bases.pension, 13769));
test('credit points: mother with children, other parent, dated points', () => {
  const kids = [{ birth_year: 2026, custody: true }, { birth_year: 2024, custody: true }, { birth_year: 2016, custody: true }, { birth_year: 2008, custody: true }];
  A.equal(go({ emp: { gender: 'f' }, f101: { children: kids } }).tax.points, 2.75 + 2.5 + 4.5 + 2 + 0.5);
  A.equal(go({ f101: { children: kids.map(k => ({ ...k, custody: false })) } }).tax.points, 2.25 + 2.5 + 4.5 + 1);
  A.equal(go({ f101: { extra_points: [{ label: 'חייל', points: 2, from: '2026-01', to: '2026-10' }] } }).tax.points, 2.25);
});
test('credits never push monthly tax below zero', () => A.equal(go({ terms: [{ rate: 6500 }], f101: { children: [{ birth_year: 2025, custody: false }] } }).totals.income_tax, 0));
test('no form 101, or a second job without coordination: maximum rate', () => { for (const f of [null, { job: 'secondary' }]) { const r = go({ f101: f }); A.equal(r.totals.income_tax, 5640); A.equal(r.tax.points, 0); } });
test('tax coordination: rate up to what is left of the yearly ceiling, then maximum', () => { const r = go({ f101: { job: 'secondary', coordination: { rate: 10, ceiling: 100000 } }, hist: [{ period: '2026-10-01', taxable: 95000, tax: 9500 }] }); A.equal(r.totals.income_tax, 500 + 3290); });
test('settlement credit stops at the monthly share of the yearly ceiling', () => A.equal(go({ f101: { settlement_pct: 10, settlement_cap: 120000 } }).tax.settlement, 1000));
test('cumulative method gives back tax after a high month', () => {
  const m1 = go({ period: '2026-01-01', er: { tax_method: 'cumulative' }, emp: { start_date: '2026-01-01' }, terms: [{ rate: 30000, effective_from: '2026-01-01' }] });
  const m2 = go({ period: '2026-02-01', er: { tax_method: 'cumulative' }, emp: { start_date: '2026-01-01' }, terms: [{ rate: 10000, effective_from: '2026-01-01' }], hist: [{ period: '2026-01-01', taxable: 30000, tax: m1.totals.income_tax, relief: m1.tax.relief }] });
  const even = go({ terms: [{ rate: 20000 }] }).totals.income_tax; A.equal(Math.round((m1.totals.income_tax + m2.totals.income_tax) * 100) / 100, even * 2);
});
test('insurance: second job pays the full rate from the first shekel; coordination uses what is left', () => {
  const s = E.insurance(500000, { ...EMP, ni_mode: 'secondary' }, P.ni); A.deepEqual([s.ee, s.health, s.er], [35000, 25850, 22550]);
  const c = E.insurance(500000, { ...EMP, ni_mode: 'coordinated', ni_reduced_left: 2000, ni_ceiling_left: 4000 }, P.ni); A.deepEqual([c.ee, c.health], [2080 + 14000, 6460 + 10340]);
});
test('under 18 and old-age pension: nothing from the employee', () => { /* 46.9883 + 48.6964 = 95.6847 */ const r = E.insurance(1000000, { ...EMP, ni_category: 'pension' }, P.ni); A.deepEqual([r.ee, r.health, r.er], [0, 0, 9568]); });

test('joined or left in the middle of the month: by working days', () => {
  // November 2026 has 22 Sunday-Thursday days; from the 15th there are 12
  const r = go({ emp: { start_date: '2026-11-15' }, terms: [{ effective_from: '2026-11-15' }] }); A.equal(r.work.month_days, 22); A.equal(r.work.employed_days, 12); A.equal(L(r, 'BASE'), 6545.45);
});
test('raise in the middle of the month', () => { /* 12000*10/22 + 14700*12/22 */ const r = go({ terms: [{}, { effective_from: '2026-11-15', rate: 14700 }] }); A.equal(r.totals.gross, 13472.73); });
test('vacation: same total, own line, balance goes down', () => { const r = go({ abs: [{ kind: 'vacation', start_date: '2026-11-01', end_date: '2026-11-05' }] }); A.equal(r.totals.gross, 12000); A.equal(L(r, 'VACATION'), 2727.27); A.deepEqual(r.leave.vacation, { open: 10, accrued: 1, used: 5, close: 6 }); });
test('sick pay: 0, 50, 50, 100, 100 and continues into the next month', () => {
  const r = go({ abs: [{ kind: 'sick', start_date: '2026-11-01', end_date: '2026-11-05' }] }); A.equal(r.totals.gross, 10909.09 /* 17/22 + 2 half days + 2 full days */); A.equal(r.leave.sick.used, 5);
  A.equal(go({ abs: [{ kind: 'sick', start_date: '2026-10-25', end_date: '2026-11-03' }] }).totals.gross, 12000);
});
test('sick days above the balance are not paid', () => { const r = go({ emp: { sick_opening: 0 }, abs: [{ kind: 'sick', start_date: '2026-10-25', end_date: '2026-11-03' }] }); A.ok(has(r, 'מעבר ליתרה')); A.equal(r.totals.gross, 10909.09 /* 19/22 + one day out of 1.5 earned this month */); });
test('unpaid leave for the whole month: no pay and no deductions', () => { const r = go({ abs: [{ kind: 'unpaid', start_date: '2026-11-01', end_date: '2026-11-30' }] }); A.equal(r.totals.gross, 0); A.equal(r.totals.net, 0); });

const day = (d, i, o, x) => ({ work_date: `2026-11-${d}`, time_in: i, time_out: o, ...x });
test('hourly: 11 hours are 8.6 regular, 2 at 125% and 0.4 at 150%', () => { const r = go({ terms: [{ pay_type: 'hourly', rate: 50 }], att: [day('02', '08:00', '19:00')] }); A.deepEqual([L(r, 'HOURS'), L(r, 'OT1'), L(r, 'OT2')], [430, 125, 30]); });
test('monthly: overtime uses salary / 182', () => A.equal(L(go({ terms: [{ rate: 9100 }], att: [day('02', '08:00', '18:36')] }), 'OT1'), 125));
test('hours above 42 in the week become overtime even when each day is short', () => { const r = go({ er: { day_minutes: 720 }, terms: [{ pay_type: 'hourly', rate: 50 }], att: ['01', '02', '03', '04', '05'].map(d => day(d, '08:00', '18:00')) }); A.deepEqual([r.work.regular, r.work.overtime], [42, 8]); });
test('night shift: 7 hours, across midnight', () => { const r = go({ terms: [{ pay_type: 'hourly', rate: 50 }], att: [day('02', '22:00', '06:00')] }); A.deepEqual([L(r, 'HOURS'), L(r, 'OT1')], [350, 62.5]); });
test('weekly rest: 150, 175, 200', () => { const r = go({ terms: [{ pay_type: 'hourly', rate: 50 }], att: [day('07', '07:00', '18:36', { day_type: 'rest' })] }); A.deepEqual([L(r, 'REST'), L(r, 'REST1'), L(r, 'REST2')], [645, 175, 100]); });
test('a week that began last month counts, without paying it again', () => { const pre = ['27', '28', '29', '30'].map(d => ({ work_date: `2026-09-${d}`, time_in: '08:00', time_out: '18:00' })); const r = go({ period: '2026-10-01', er: { day_minutes: 720 }, terms: [{ pay_type: 'hourly', rate: 50 }], att: [...pre, { work_date: '2026-10-01', time_in: '08:00', time_out: '18:00' }] }); A.deepEqual([r.work.regular, r.work.overtime, r.work.days], [2, 8, 1]); });
test('overlapping shifts, unapproved attendance and presence on leave are blocked', () => {
  A.ok(blocked(go({ att: [day('02', '08:00', '12:00'), day('02', '11:00', '15:00')] }))); A.ok(blocked(go({ att: [day('02', '08:00', '12:00', { status: 'draft' })] })));
  A.ok(blocked(go({ att: [day('02', '08:00', '12:00')], abs: [{ kind: 'vacation', start_date: '2026-11-02', end_date: '2026-11-02' }] })));
});
test('travel: lower of daily and monthly', () => A.equal(L(go({ terms: [{ travel_daily: 22.6, travel_monthly: 255 }], att: [day('02', '08:00', '12:00'), day('03', '08:00', '12:00')] }), 'TRAVEL'), 45.2));
test('recuperation: 7 days for a fifth year', () => { const o = { emp: { start_date: '2021-06-01' } }; A.equal(L(go({ ...o, period: '2026-06-01', terms: [{ recuperation: 'annual', recuperation_month: 6 }] }), 'RECUPERATION'), 3160.5); A.equal(L(go({ ...o, terms: [{ recuperation: 'monthly', position_pct: 50 }] }), 'RECUPERATION'), 131.69); });
test('items: benefit is taxed but not paid, reimbursement is paid but not taxed, deduction only from net', () => {
  const b = go(), r = go({ items: [item('CAR', 'benefit', 2000, { taxable: true, ni: true }), item('EXP', 'reimbursement', 300), item('LOAN', 'deduction', 500)] });
  A.equal(r.totals.gross, 12300); A.equal(r.totals.taxable, 14000); A.equal(r.totals.income_tax, b.totals.income_tax + 400); A.equal(r.totals.other_ded, 500);
});
test('blocks: below minimum wage, no terms, negative net, wrong insurance category', () => {
  A.ok(has(go({ terms: [{ rate: 6000 }] }), 'שכר המינימום')); A.equal(blocked(go({ terms: [{ rate: 3300, position_pct: 50 }] })), false); A.ok(blocked(go({ terms: [] })));
  A.ok(has(go({ items: [item('LOAN', 'deduction', 20000)] }), 'הנטו שלילי')); A.ok(blocked(go({ emp: { birth_date: '2010-01-01' } })));
});
test('minimum wage follows the date', () => { A.equal(blocked(go({ period: '2026-03-01', terms: [{ rate: 6300 }] })), false); A.equal(blocked(go({ period: '2026-04-01', terms: [{ rate: 6300 }] })), true); });
test('a missing or broken parameter set stops the run', () => { A.throws(() => E.run({ period: '2027-01-01', employer: ER, params: null, employees: [] })); const p = structuredClone(P); p.tax.brackets[1][0] = 5000; A.ok(E.checkParams(p).length); });

test('invariants over 4,000 random employees', () => {
  let s = 7; const rnd = n => (s = (s * 1103515245 + 12345) % 2147483648) % n, r100 = x => Math.round(x * 100);
  for (let i = 0; i < 4000; i++) {
    const r = go({ emp: { gender: rnd(2) ? 'f' : 'm', ni_category: ['regular', 'owner', 'disability'][rnd(3)] }, terms: [{ rate: 6500 + rnd(9000000) / 100, pension_from: rnd(2) ? '2024-01-01' : null, study_from: rnd(2) ? '2024-01-01' : null, study_ee: 2.5, study_er: 7.5, travel_daily: rnd(23) }], items: rnd(2) ? [item('X', 'earning', rnd(500000) / 100, { taxable: true, ni: true })] : [], abs: rnd(3) ? [] : [{ kind: ['sick', 'vacation', 'unpaid'][rnd(3)], start_date: '2026-11-03', end_date: `2026-11-${String(4 + rnd(20)).padStart(2, '0')}` }] }), t = r.totals;
    A.equal(r.earnings.reduce((a, l) => a + r100(l.amount), 0), r100(t.gross)); A.equal(r100(t.gross) - r.deductions.reduce((a, l) => a + r100(l.amount), 0), r100(t.net));
    A.equal(r100(t.employer_cost), r100(t.gross) + ['ni_er', 'pension_er', 'severance_er', 'study_er', 'wage_tax'].reduce((a, k) => a + r100(t[k]), 0)); A.ok(t.income_tax >= 0 && t.net >= 0);
  }
});

/* one-time payments and insurance */
const months = (n, base, x = {}) => Array.from({ length: n }, (_, k) => ({ period: `2026-${String(k + 1).padStart(2, '0')}-01`, taxable: base, tax: 0, relief: 0, ni_regular: base, ni_spread: null, regular: base, ...x }));
const bonus = r => item('BONUS', 'earning', r, { taxable: true, ni: true, irregular: true });
test('published example: a 120,000 bonus in December adds 476 a month for the 11 months before', () => {
  // the published case is an employee whose monthly wage is already close to the ceiling: 6,000+ of each 10,000 is above it
  const b = 48000, r = E.spreadInsurance(E.ag(b), E.ag(120000), EMP, P.ni, '2026-12-01', months(11, b)), max = 570891, now = E.insurance(E.ag(b), EMP, P.ni);
  A.equal(r.ee + r.health, max + 11 * (max - now.ee - now.health)); A.equal(Math.round((max - now.ee - now.health) / 100), 476);
});
test('spreading: below a quarter of the minimum wage nothing changes, from there it is spread', () => {
  const h = months(10, 5000), lo = go({ emp: { ni_category: 'regular' }, terms: [{ rate: 6500 }], hist: h, items: [bonus(1610.95)] }); A.equal(lo.bases.ni_spread, null);
  const hi = go({ terms: [{ rate: 6500 }], hist: h, items: [bonus(6000)] }); A.deepEqual(hi.bases.ni_spread, { amount: 6000, share: 500, months: 12 });
  // 6,500 + 500 stays inside the low step in every month, so all of it is charged at the low rate. January to October are locked, December 2025 is missing
  A.equal(hi.bases.ni_high, 0); A.equal(hi.totals.ni_ee, 130); A.ok(has(hi, 'חסרים 1 חודשים'));
});
test('spreading: only over the months worked here, and a second payment sits on top of the first', () => {
  const emp = { start_date: '2026-10-01' }, t = [{ effective_from: '2026-10-01', rate: 7000 }], one = go({ emp, terms: t, hist: months(10, 7000).slice(9), items: [bonus(2000)] }); A.equal(one.bases.ni_spread.months, 2); A.equal(one.bases.ni_high, 594);
  const two = go({ period: '2026-12-01', emp, terms: t, hist: [{ ...months(10, 7000)[9] }, { ...months(10, 7000)[9], period: '2026-11-01', ni_spread: { amount: 2000, share: 1000, months: 2 } }], items: [bonus(3000)] }); A.equal(two.bases.ni_high, 1000 + 1000 + 297);
});
test('back pay is not spread as a one-time payment', () => { const r = go({ items: [item('BACKPAY', 'earning', 5000, { taxable: true, ni: true, pension: true, irregular: true })] }); A.equal(r.bases.ni_spread, null); A.ok(has(r, 'הפרשי שכר')); });
test('hourly vacation day: best three consecutive months of the last year / 90, for a five-day week', () => {
  const h = months(10, 9000); h[3].regular = h[4].regular = h[5].regular = 10800; const r = go({ terms: [{ pay_type: 'hourly', rate: 50 }], hist: h, abs: [{ kind: 'vacation', start_date: '2026-11-01', end_date: '2026-11-05' }] });
  A.equal(L(r, 'VACATION'), 2520); /* 32,400 / 90 = 360 a calendar day, 7 days */ A.equal(has(r, 'ערך יום'), false); A.ok(has(go({ terms: [{ pay_type: 'hourly', rate: 50 }], hist: h.slice(8), abs: [{ kind: 'vacation', start_date: '2026-11-01', end_date: '2026-11-05' }] }), 'ערך יום'));
});
test('published youth minimum wage: 26.07, 27.94 and 30.92 an hour', () => {
  for (const [born, ok, bad] of [['2011-01-01', 26.07, 26.06], ['2010-01-01', 27.94, 27.93], ['2009-01-01', 30.92, 30.91]]) { const f = rate => blocked(go({ emp: { birth_date: born, ni_category: 'under18' }, terms: [{ pay_type: 'hourly', rate }], att: [day('02', '08:00', '14:00')] })); A.equal(f(ok), false, born); A.equal(f(bad), true, born); }
});

/* against another payroll system in use at the office (amounts only) */
test('same insurance to the agora as the office\'s current system, December 2026', () => {
  for (const [wage, travel, ee, health, er, net] of [[2200, 200, 25, 77, 108.72, 2298], [2500, 0, 26, 81, 112.5, 2393]]) {
    const r = go({ period: '2026-12-01', terms: [{ rate: wage, position_pct: 25 }], items: travel ? [item('TRAVELFIX', 'earning', travel, { taxable: true, ni: true })] : [], mon: { days: 10, hours: 60 } }), t = r.totals; A.deepEqual([t.ni_ee, t.health, t.ni_er, t.income_tax, t.net], [ee, health, er, 0, net]);
  }
  A.equal(Math.round(25 + 77 + 108.72 + 26 + 81 + 112.5), 430);
});
test('typed monthly hours: paid, checked against the hourly minimum, and never together with daily attendance', () => {
  const r = go({ terms: [{ pay_type: 'hourly', rate: 50 }], mon: { days: 12, hours: 90.5, ot1: 4 } }); A.deepEqual([L(r, 'HOURS'), L(r, 'OT1'), r.work.days], [4525, 250, 12]);
  A.equal(blocked(go({ terms: [{ rate: 2500 }], mon: { days: 10, hours: 70 } })), false); A.ok(has(go({ terms: [{ rate: 2500 }], mon: { days: 22, hours: 182 } }), 'לפי השעות שהוזנו'));
  A.ok(blocked(go({ mon: { hours: 10 }, att: [day('02', '08:00', '12:00')] })));
});

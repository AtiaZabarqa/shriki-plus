/* שריקי פלוס — מנוע השכר
   Pure calculation: no network, no database, no clock. Runs in the browser and in Node (tests).
   Money is kept in whole agorot and multiplied with BigInt, so no amount ever goes through floating point.
   No legal rate is written here: every rate, ceiling and table comes from the dated parameter set (pay_params). */
(function (root, make) { const m = make(); if (typeof module === 'object' && module.exports) module.exports = m; else root.ShrikiPayEngine = m; })(typeof self !== 'undefined' ? self : this, () => {
'use strict';
const VERSION = '1.2.0';

/* ---------- exact arithmetic ---------- */
// a decimal such as "4.51" or 516 as an exact fraction [numerator, denominator]
function frac(v) {
  const s = typeof v === 'number' ? (Number.isInteger(v) ? String(v) : String(+v.toFixed(6))) : String(v ?? '').trim();
  const m = /^(-?)(\d+)(?:\.(\d+))?$/.exec(s); if (!m) throw new Error('מספר לא תקין: ' + v);
  const f = m[3] || ''; return [BigInt(m[1] + m[2] + f), 10n ** BigInt(f.length)];
}
const roundDiv = (n, d) => { if (d < 0n) { n = -n; d = -d; } const neg = n < 0n, a = neg ? -n : n, r = (2n * a + d) / (2n * d); return Number(neg ? -r : r); }; // half away from zero
const ag = v => { const [n, d] = frac(v); return roundDiv(n * 100n, d); };           // shekels -> agorot
const sh = a => a / 100;                                                              // agorot -> shekels, for output only
// amount * (every item in mul) / (every item in div), rounded once at the end
function calc(a, mul = [], div = []) { let n = BigInt(a), d = 1n; for (const x of mul) { const [p, q] = frac(x); n *= p; d *= q; } for (const x of div) { const [p, q] = frac(x); if (!p) throw new Error('חלוקה באפס'); n *= q; d *= p; } return roundDiv(n, d); }
const pct = (a, p) => calc(a, [p], [100]);
const add = (list, f = x => x) => list.reduce((s, x) => s + f(x), 0);
const q2 = v => Math.round(v * 100) / 100;                                            // quantities (days, hours), never money

/* ---------- dates: plain YYYY-MM-DD, no time zones ---------- */
const D = s => { const [y, m, d] = String(s).slice(0, 10).split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
const iso = d => d.toISOString().slice(0, 10);
const plus = (s, n) => { const d = D(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
const dow = s => D(s).getUTCDay();
const monthEnd = p => { const d = D(p); return iso(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0))); };
const diffDays = (a, b) => Math.round((D(b) - D(a)) / 864e5);
const range = (a, b) => { const out = []; for (let x = a; x <= b; x = plus(x, 1)) out.push(x); return out; };
const yearsBetween = (a, b) => { const x = D(a), y = D(b); let n = y.getUTCFullYear() - x.getUTCFullYear(); if (y.getUTCMonth() < x.getUTCMonth() || (y.getUTCMonth() === x.getUTCMonth() && y.getUTCDate() < x.getUTCDate())) n--; return n; };
const latest = (list, date) => [...list].sort((a, b) => a.from < b.from ? 1 : -1).find(x => x.from <= date);
const step = (table, n) => { let v = null; for (const [from, val] of table) if (n >= from) v = val; return v; };  // [[1,5],[2,6],...]

/* ---------- parameter set ---------- */
function checkParams(p) {
  const e = [], b = p?.tax?.brackets;
  if (!Array.isArray(b) || !b.length) return ['חסרות מדרגות מס'];
  let last = 0, rate = 0;
  b.forEach(([to, r], i) => { if (i === b.length - 1 ? to !== null : !(+to > last)) e.push('מדרגות המס אינן רציפות'); if (!(+r >= rate && +r <= 100)) e.push('שיעור מס לא תקין'); last = +to; rate = +r; });
  for (const [k, v] of [['tax.point', p.tax.point], ['tax.max_rate', p.tax.max_rate], ['ni.reduced', p.ni?.reduced], ['ni.ceiling', p.ni?.ceiling], ['pension.credit_rate', p.pension?.credit_rate], ['pension.credit_income', p.pension?.credit_income], ['study.ceiling', p.study?.ceiling], ['average_wage', p.average_wage]]) if (!(+v > 0)) e.push('חסר פרמטר ' + k);
  for (const k of ['regular', 'owner', 'under18', 'pension', 'disability', 'retire_f', 'retire_67', 'treaty']) { const r = p.ni?.rates?.[k]; if (!r || !['low', 'high'].every(z => Array.isArray(r[z]) && r[z].length === 3 && r[z].every(x => +x >= 0 && +x < 100))) e.push('חסרים שיעורי ביטוח לאומי: ' + k); }
  if (!p.min_wage?.length) e.push('חסר שכר מינימום');
  if (!(+p.youth?.hours > 0) || !p.youth?.pct?.length) e.push('חסר שכר מינימום לנוער');
  return [...new Set(e)];
}

/* ---------- income tax ---------- */
// brackets: [[monthly upper limit | null, percent], ...]; months widens them for the cumulative method
function progressive(taxable, brackets, months = 1) {
  if (taxable < 0) throw new Error('הכנסה חייבת שלילית');
  let from = 0, tax = 0n, den = 10n ** 8n;
  for (const [to, r] of brackets) {
    const top = to === null ? Infinity : ag(to) * months, part = Math.max(0, Math.min(taxable, top) - from);
    if (part) { const [n, d] = frac(r); tax += BigInt(part) * n * (den / (d * 100n)); }
    if (taxable <= top) break; from = top;
  }
  return roundDiv(tax, den);
}
function creditPoints(emp, form, params, period) {
  const year = +period.slice(0, 4), t = params.tax, parts = [];
  if (!form || !form.resident) return { total: 0, parts };
  parts.push(['תושב/ת ישראל', +t.points.resident]);
  if (emp.gender === 'f') parts.push(['אישה', +t.points.woman]);
  const age = year - +emp.birth_date.slice(0, 4); if (age >= 16 && age <= 18 && +t.points.youth) parts.push(['נער/ה', +t.points.youth]);
  for (const c of form.children || []) {
    const a = year - +c.birth_year, row = (t.points.children || []).find(x => a >= x.from && a <= x.to), v = row ? +(c.custody ? row.custody : row.other) : 0;
    if (v) parts.push([`ילד/ה ${c.birth_year}`, v]);
  }
  for (const x of form.extra_points || []) if ((!x.from || x.from.slice(0, 7) <= period.slice(0, 7)) && (!x.to || x.to.slice(0, 7) >= period.slice(0, 7))) parts.push([x.label || 'נקודות נוספות', +x.points]);
  return { total: Math.round(add(parts, x => x[1]) * 100) / 100, parts };
}

/* ---------- national insurance and health ---------- */
// rates per category: low/high = [employee national insurance, employee health, employer]
function insurance(base, emp, ni) {
  const r = ni.rates[emp.ni_category]; if (!r) throw new Error('סוג מבוטח לא מוכר');
  let low = ag(ni.reduced), top = ag(ni.ceiling);
  if (emp.ni_mode === 'secondary') low = 0;
  if (emp.ni_mode === 'coordinated') { top = Math.min(top, ag(emp.ni_ceiling_left ?? ni.ceiling)); low = Math.min(low, top, ag(emp.ni_reduced_left ?? 0)); }
  // the employer's share has its own steps and is never reduced by the employee's coordination
  const split = (b, lo, hi) => { const x = Math.min(b, hi), l = Math.min(x, lo); return [l, x - l]; };
  const [el, eh] = split(base, low, top), [rl, rh] = split(base, ag(ni.reduced), ag(ni.ceiling));
  const two = i => roundDiv(BigInt(el) * frac(r.low[i])[0] * frac(r.high[i])[1] + BigInt(eh) * frac(r.high[i])[0] * frac(r.low[i])[1], 100n * frac(r.low[i])[1] * frac(r.high[i])[1]);
  const er = roundDiv(BigInt(rl) * frac(r.low[2])[0] * frac(r.high[2])[1] + BigInt(rh) * frac(r.high[2])[0] * frac(r.low[2])[1], 100n * frac(r.low[2])[1] * frac(r.high[2])[1]);
  return { ee: two(0), health: two(1), er, low: rl, high: rh, ee_low: el, ee_high: eh };
}

/* A one-time payment of at least a quarter of the minimum wage is divided, for insurance only, over this month and up to
   11 months before it. Every past month is charged the difference it causes there, so ceilings and the low step are used
   as if the money had been earned evenly. hist: earlier locked months, with their regular base and earlier spreads. */
const monthNo = p => +p.slice(0, 4) * 12 + +p.slice(5, 7);
function spreadInsurance(regular, extra, emp, ni, period, hist) {
  const n = Math.max(1, Math.min(12, monthNo(period) - monthNo(emp.start_date) + 1)), share = Math.floor(extra / n), out = insurance(regular + extra - share * (n - 1), emp, ni); let missing = 0;
  for (let k = 1; k < n; k++) {
    const at = monthNo(period) - k, h = hist.find(x => monthNo(x.period) === at); if (!h) missing++;
    const old = add(hist.filter(x => x.ni_spread && monthNo(x.period) >= at && monthNo(x.period) - at < x.ni_spread.months), x => ag(x.ni_spread.share)), base = (h ? ag(h.ni_regular) : regular) + old;
    const a = insurance(base, emp, ni), b = insurance(base + share, emp, ni); for (const f of ['ee', 'health', 'er', 'low', 'high', 'ee_low', 'ee_high']) out[f] += b[f] - a[f];
  }
  return { ...out, months: n, share, missing };
}

/* ---------- attendance ---------- */
const mins = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
function shift(a) {
  const i = mins(a.time_in); let o = mins(a.time_out); if (o <= i) o += 1440;
  const total = o - i, paid = total - (+a.break_min || 0); if (paid < 0) throw new Error(`הפסקה ארוכה מהמשמרת ב-${a.work_date}`);
  const over = (x, y) => Math.max(0, Math.min(o, y) - Math.max(i, x)), night = over(0, 360) + over(1320, 1800) + over(2760, 3240);
  return { paid, night, i, o };
}
/* A day: up to the daily quota, then 2 hours at the first overtime rate, then the second rate.
   A week (Sunday to Saturday): ordinary hours above the weekly quota also become overtime.
   Work on the weekly rest or on a holiday has its own three rates and does not count towards the weekly quota. */
function hours(rows, employer, params, period) {
  const end = monthEnd(period), w = params.work, days = new Map(), out = { regular: 0, ot1: 0, ot2: 0, rest: 0, rest1: 0, rest2: 0, days: 0, total: 0, warnings: [], detail: [] };
  for (const a of rows) { if (!days.has(a.work_date)) days.set(a.work_date, []); days.get(a.work_date).push(a); }
  let week = '', used = 0;
  for (const date of [...days.keys()].sort()) {
    const list = days.get(date), sun = plus(date, -dow(date)); if (sun !== week) { week = sun; used = 0; }
    const sh1 = list.map(a => ({ ...shift(a), rest: a.day_type === 'rest' })).sort((x, y) => x.i - y.i);
    if (sh1.some((x, i) => i && x.i < sh1[i - 1].o)) out.warnings.push({ level: 'block', text: `משמרות חופפות ב-${date}` });
    const night = add(sh1, x => x.night) >= +w.night_min;
    let quota = dow(date) === employer.short_day ? employer.short_minutes : employer.day_minutes; if (night) quota = Math.min(quota, +w.night_day_minutes);
    const reg = add(sh1.filter(x => !x.rest), x => x.paid), rst = add(sh1.filter(x => x.rest), x => x.paid);
    const ord = Math.min(reg, quota, Math.max(0, employer.week_minutes - used)), o1 = Math.min(reg - ord, +w.ot_first_minutes), o2 = reg - ord - o1; used += ord;
    const r0 = Math.min(rst, Math.max(0, quota - ord)), r1 = Math.min(rst - r0, Math.max(0, +w.ot_first_minutes - o1)), r2 = rst - r0 - r1;
    if (date < period || date > end) continue;                                         // only fills the week
    if (reg + rst > +w.max_day_minutes) out.warnings.push({ level: 'warn', text: `יום עבודה של ${q2((reg + rst) / 60)} שעות ב-${date}, מעל המותר` });
    out.regular += ord; out.ot1 += o1; out.ot2 += o2; out.rest += r0; out.rest1 += r1; out.rest2 += r2; out.total += reg + rst; out.days++;
    out.detail.push({ date, minutes: reg + rst, regular: ord, ot1: o1, ot2: o2, rest: rst });
  }
  return out;
}

/* ---------- one employee, one month ---------- */
function calculate(inp, emp) {
  const { params: set, employer } = inp, P = set.data, period = inp.period.slice(0, 10), end = monthEnd(period), year = +period.slice(0, 4);
  const mine = l => (l || []).filter(x => x.employee_id === emp.id), warnings = [], warn = (text, level = 'warn') => warnings.push({ level, text });
  const terms = mine(inp.terms).sort((a, b) => a.effective_from < b.effective_from ? -1 : 1), form = mine(inp.tax101)[0] || null;
  const from = emp.start_date > period ? emp.start_date : period, to = emp.end_date && emp.end_date < end ? emp.end_date : end;
  const isWork = d => employer.work_week === 6 ? dow(d) !== 6 : dow(d) < 5;
  const monthDays = range(period, end).filter(isWork), N = monthDays.length, active = from <= to ? monthDays.filter(d => d >= from && d <= to) : [];
  const termAt = d => { let t = null; for (const x of terms) if (x.effective_from <= d) t = x; return t; };
  const T = termAt(active.length ? active[active.length - 1] : end) || terms[terms.length - 1];
  if (!T) { warn('לא הוגדרו תנאי העסקה', 'block'); }
  else if (active.length && !termAt(active[0])) warn('חסרים תנאי העסקה בתחילת התקופה', 'block');
  const earnings = [], line = (code, name, amount, f = {}) => { if (amount || f.show) earnings.push({ code, name, kind: f.kind || 'earning', qty: f.qty ?? null, unit: f.unit || '', rate: f.rate ?? null, amount, extra: !!f.extra, taxable: !!f.taxable, ni: !!f.ni, pension: !!f.pension, study: !!f.study }); };
  const ALL = { taxable: 1, ni: 1, pension: 1, study: 1 }, TN = { taxable: 1, ni: 1 };

  /* attendance and absences */
  const att = mine(inp.attendance), inMonth = att.filter(a => a.work_date >= period);
  if (inMonth.some(a => a.status !== 'approved')) warn('יש רישומי נוכחות שלא אושרו', 'block');
  if (inMonth.some(a => a.work_date < emp.start_date || (emp.end_date && a.work_date > emp.end_date))) warn('נוכחות מחוץ לתקופת ההעסקה', 'block');
  let H = hours(att, employer, P, period); warnings.push(...H.warnings);
  // monthly totals typed by the office, for an employee without a clock
  const typed = mine(inp.monthly)[0];
  if (typed) {
    if (inMonth.length) warn('הוזנו גם סיכום חודשי וגם נוכחות יומית. יש להשאיר אחד מהם', 'block');
    else { const m = k => calc(6000, [typed[k] || 0], [100]), [r, a, b, c] = ['hours', 'ot1', 'ot2', 'rest'].map(m); H = { ...H, regular: r, ot1: a, ot2: b, rest: c, rest1: 0, rest2: 0, total: r + a + b + c, days: +typed.days || 0, typed: true }; }
  }
  const abs = mine(inp.absences), absDays = {}, worked = new Set(inMonth.map(a => a.work_date));
  for (const a of abs) for (const d of active) if (d >= a.start_date && d <= a.end_date) { absDays[d] = a; if (worked.has(d)) warn(`נוכחות והיעדרות באותו יום: ${d}`, 'block'); }
  const hist = mine(inp.history), prevBal = k => add(hist.filter(h => !emp.opening_period || h.period >= emp.opening_period), h => (h[k]?.accrued || 0) - (h[k]?.used || 0)) + +(k === 'vac' ? emp.vac_opening : emp.sick_opening);
  const senDate = to < emp.start_date ? emp.start_date : to, senYears = yearsBetween(emp.start_date, senDate), senYear = senYears + 1;

  // hourly and daily pay: a vacation day is the best three consecutive months of the last 12, divided by 90 calendar days
  const vacDay = () => { const at = k => hist.find(h => monthNo(h.period) === monthNo(period) - k); let best = 0; for (let k = 1; k <= 10; k++) { const t = [at(k), at(k + 1), at(k + 2)]; if (t.every(h => h && h.regular != null)) best = Math.max(best, add(t, h => ag(h.regular))); } return best ? calc(best, [7], [90, employer.work_week]) : null; };
  const byKind = {}, vacAvg = vacDay();
  if (T) {
    /* basic pay. For a monthly salary every absence day is taken out of the base and paid on its own line */
    let sickLeft = prevBal('sick') + accrue('sick');
    for (const d of active) {
      const a = absDays[d]; if (!a) continue;
      const t = termAt(d) || T; let share = 100;
      if (a.kind === 'unpaid') share = 0;
      if (a.kind === 'sick') { share = step(P.sick.days, diffDays(a.start_date, d) + 1) ?? 100; if (sickLeft < 1) { share = 0; byKind.sickOver = (byKind.sickOver || 0) + 1; } sickLeft--; }
      const own = t.pay_type !== 'monthly', auto = own && a.kind === 'vacation' && a.day_value == null ? vacAvg : null, unit = auto != null ? auto : own ? (a.day_value != null ? ag(a.day_value) : t.pay_type === 'daily' ? ag(t.rate) : calc(ag(t.rate), [t.daily_hours])) : ag(t.rate);
      if (own && a.kind !== 'unpaid' && a.day_value == null && auto == null) byKind.guess = true;
      const g = (byKind[a.kind] ||= { days: 0, paid: new Map() }); g.days++; const k = unit + '|' + share + '|' + (own ? 1 : N); g.paid.set(k, (g.paid.get(k) || 0) + 1);
    }
    if (byKind.sickOver) warn(`${byKind.sickOver} ימי מחלה מעבר ליתרה הצבורה, חושבו ללא תשלום`);
    if (byKind.guess) warn('ערך יום היעדרות לעובד שעתי או יומי חושב לפי תעריף כפול שעות היום. יש לבדוק מול ממוצע השכר לפי חוק');
    if (T.pay_type === 'monthly' || terms.some(t => t.pay_type === 'monthly')) {
      const seg = new Map(); for (const d of active) { const t = termAt(d); if (t && t.pay_type === 'monthly' && !absDays[d]) seg.set(t, (seg.get(t) || 0) + 1); }
      const present = add([...seg.values()]);
      for (const [t, n] of seg) line('BASE', 'שכר יסוד' + (n < N ? ` (${n} מתוך ${N} ימי עבודה)` : ''), n === N ? ag(t.rate) : calc(ag(t.rate), [n], [N]), { ...ALL, qty: n, unit: 'ימים', rate: ag(t.rate) });
      if (!present && active.length && !Object.keys(absDays).length) warn('לא חושב שכר יסוד', 'block');
    }
    if (T.pay_type === 'hourly') {
      if (H.regular) line('HOURS', 'שעות רגילות', calc(ag(T.rate), [H.regular], [60]), { ...ALL, qty: q2(H.regular / 60), unit: 'שעות', rate: ag(T.rate) });
      if (terms.filter(t => t.effective_from > period && t.effective_from <= end).length) warn('תעריף שעתי השתנה באמצע החודש. כל השעות חושבו לפי התעריף האחרון', 'block');
      if (active.length && !inMonth.length && !H.typed && !Object.keys(absDays).length) warn('אין רישומי נוכחות לעובד שעתי');
    }
    if (T.pay_type === 'daily') { line('DAYS', 'ימי עבודה', calc(ag(T.rate), [H.days]), { ...ALL, qty: H.days, unit: 'ימים', rate: ag(T.rate) }); if (active.length && !H.days && !Object.keys(absDays).length) warn('אין רישומי נוכחות לעובד יומי'); }
    const NAMES = { vacation: ['VACATION', 'דמי חופשה'], sick: ['SICK', 'דמי מחלה'], holiday: ['HOLIDAY', 'דמי חג'], reserve: ['RESERVE', 'תגמול מילואים'], unpaid: ['UNPAID', 'היעדרות ללא תשלום'] };
    for (const [k, [code, name]] of Object.entries(NAMES)) { const g = byKind[k]; if (!g) continue; for (const [key, n] of g.paid) { const [u, s, d] = key.split('|'); line(code, name + (k === 'sick' ? ` (${s}%)` : ''), calc(+u, [n, s], [d, 100]), { ...ALL, qty: n, unit: 'ימים', show: true }); } }
    /* overtime and rest-day work */
    const base1 = T.pay_type === 'hourly' ? [ag(T.rate), []] : T.pay_type === 'daily' ? [ag(T.rate), [T.daily_hours]] : [calc(ag(T.rate), [100]), [employer.month_hours, T.position_pct]];
    const ot = (m, r, code, name) => m && line(code, `${name} ${r}%`, calc(base1[0], [m, r], [60, 100, ...base1[1]]), { ...TN, qty: q2(m / 60), unit: 'שעות', rate: calc(base1[0], [r], [100, ...base1[1]]) });
    if (T.overtime === 'paid' || T.pay_type !== 'monthly') { const w = P.work; ot(H.ot1, w.ot1, 'OT1', 'שעות נוספות'); ot(H.ot2, w.ot2, 'OT2', 'שעות נוספות'); ot(H.rest, w.rest, 'REST', 'עבודה במנוחה/חג'); ot(H.rest1, w.rest1, 'REST1', 'נוספות במנוחה/חג'); ot(H.rest2, w.rest2, 'REST2', 'נוספות במנוחה/חג'); }
    else if (H.ot1 + H.ot2 + H.rest + H.rest1 + H.rest2) warn(`${q2((H.ot1 + H.ot2 + H.rest + H.rest1 + H.rest2) / 60)} שעות נוספות או שעות מנוחה לא שולמו, לפי הגדרת העובד`);
    /* travel */
    const goDays = H.days || (T.pay_type === 'monthly' ? active.filter(d => !absDays[d]).length : 0);
    if (goDays && (+T.travel_daily || +T.travel_monthly)) {
      const byDay = +T.travel_daily ? calc(ag(T.travel_daily), [goDays]) : Infinity, cap = +T.travel_monthly ? ag(T.travel_monthly) : Infinity;
      line('TRAVEL', 'החזר נסיעות', Math.min(byDay, cap), { ...TN, qty: goDays, unit: 'ימים' });
      if (T.pay_type === 'monthly' && !H.typed && H.days && H.days < active.filter(d => !absDays[d]).length) warn(`דווחו ${H.days} ימי נוכחות מתוך ${active.filter(d => !absDays[d]).length} ימי עבודה. הנסיעות חושבו רק לימים שדווחו`);
      if (!H.days) warn('ימי הנסיעה חושבו לפי ימי העבודה בחודש, כי אין רישומי נוכחות');
    }
    /* recuperation */
    if (T.recuperation !== 'none' && active.length) {
      const r = P.recuperation, mth = +period.slice(5, 7), days = step(r.days, T.recuperation === 'monthly' ? senYear : Math.max(1, senYears)), full = calc(ag(r.rate), [days, T.position_pct], [100]);
      if (T.recuperation === 'monthly') { line('RECUPERATION', 'דמי הבראה', active.length < N ? calc(full, [active.length], [12, N]) : calc(full, [], [12]), { ...TN, qty: q2(days / 12), unit: 'ימי הבראה', rate: ag(r.rate) }); if (senYears < 1) warn('דמי הבראה משולמים לפני השלמת שנת עבודה'); }
      else if (mth === T.recuperation_month) { if (senYears >= 1) line('RECUPERATION', 'דמי הבראה', full, { ...TN, extra: 1, qty: days, unit: 'ימי הבראה', rate: ag(r.rate) }); else warn('טרם הושלמה שנת עבודה, לא שולמו דמי הבראה'); }
    }
  }
  /* pay items */
  const other = [];
  for (const i of mine(inp.items)) {
    const c = i.component, amount = calc(ag(i.rate), [i.qty]);
    if (c.kind === 'deduction') other.push({ code: c.code, name: c.name + (i.note ? ` · ${i.note}` : ''), amount });
    else { line(c.code, c.name + (i.note ? ` · ${i.note}` : ''), amount, { ...c, extra: c.irregular && c.ni && c.code !== 'BACKPAY', qty: +i.qty === 1 ? null : +i.qty, rate: +i.qty === 1 ? null : ag(i.rate) }); if (c.code === 'BACKPAY' && c.ni) warn('הפרשי שכר: לביטוח לאומי יש לייחס אותם לחודשים המקוריים. חושבו לפי החודש הנוכחי'); }
  }
  const minW = latest(P.min_wage, end);

  /* bases */
  const paidLines = earnings.filter(l => l.kind !== 'benefit'), benefits = earnings.filter(l => l.kind === 'benefit');
  const gross = add(paidLines, l => l.amount), sum = f => Math.max(0, add(earnings.filter(l => l[f]), l => l.amount));
  if (gross < 0) warn('סך התשלומים שלילי', 'block');
  const prorate = start => { if (!start || start > to || !active.length) return 0; return start <= from ? 1 : active.filter(d => d >= start).length / active.length; };
  const partOf = (base, start) => { const p = prorate(start); return p === 1 ? base : p === 0 ? 0 : calc(base, [active.filter(d => d >= start).length], [active.length]); };

  /* pension and study fund */
  let penBase = T ? partOf(sum('pension'), T.pension_from) : 0; if (T?.pension_cap === 'average') penBase = Math.min(penBase, ag(P.average_wage));
  const pen = { base: penBase, ee: T ? pct(penBase, T.pension_ee) : 0, er: T ? pct(penBase, T.pension_er) : 0, sev: T ? pct(penBase, T.severance_er) : 0 };
  const stdBase = T ? partOf(sum('study'), T.study_from) : 0, std = { base: stdBase, ee: T ? pct(stdBase, T.study_ee) : 0, er: T ? pct(stdBase, T.study_er) : 0 };
  const exPen = Math.max(0, pen.er - pct(ag(P.pension.er_ceiling), P.pension.er_free_pct)), exSev = Math.max(0, pen.sev - ag(P.pension.severance_max)), exStd = Math.max(0, std.er - pct(Math.min(std.base, ag(P.study.ceiling)), P.study.er_free_pct));
  const excess = exPen + exSev + exStd;
  if (std.er && std.ee * 3 < std.er - 3) warn('חלק העובד בקרן ההשתלמות נמוך משליש מחלק המעסיק', 'block');
  const age = yearsBetween(emp.birth_date, end);
  if (T && active.length && !T.pension_from && age >= (emp.gender === 'f' ? +P.pension.age_f : +P.pension.age_m) && diffDays(emp.start_date, end) > 183 && !['pension', 'under18'].includes(emp.ni_category)) warn('לא הוגדרה הפרשה לפנסיה לעובד שהשלים חצי שנת עבודה');
  if (T?.pension_from && T.pension_from <= end && (+T.pension_ee < +P.pension.min_ee || +T.pension_er < +P.pension.min_er || +T.severance_er < +P.pension.min_sev)) warn('שיעורי הפנסיה נמוכים מצו ההרחבה הכללי');

  /* insurance */
  const niBase = sum('ni') + excess, extra = Math.min(niBase, Math.max(0, add(earnings.filter(l => l.ni && l.extra), l => l.amount))), isSpread = extra > 0 && extra >= pct(ag(minW.monthly), P.ni.spread_pct);
  const ni = isSpread ? spreadInsurance(niBase - extra, extra, emp, P.ni, period, hist) : insurance(niBase, emp, P.ni);
  // whole shekels for the employee; the employer pays the exact total less what was deducted
  const niTotal = ni.ee + ni.health + ni.er, shekel = a => calc(a, [], [100]) * 100, niEe = shekel(ni.ee + ni.health); ni.ee = shekel(ni.ee); ni.health = niEe - ni.ee; ni.er = niTotal - niEe;
  if (isSpread && ni.missing) warn(`פריסת תשלום חד-פעמי לביטוח לאומי: חסרים ${ni.missing} חודשים קודמים במערכת, והם חושבו לפי השכר הרגיל של החודש`);
  if (isSpread && ni.months > +period.slice(5, 7)) warn('פריסת התשלום לביטוח לאומי כוללת חודשים משנה קודמת. הם חושבו לפי השיעורים של השנה הנוכחית');
  if (age < 18 && emp.ni_category !== 'under18') warn('העובד מתחת לגיל 18 וסוג המבוטח אינו מתאים', 'block');
  if (age >= 18 && emp.ni_category === 'under18') warn('העובד מעל גיל 18 וסוג המבוטח "עד 18"', 'block');
  if (age >= (emp.gender === 'f' ? 62 : 67) && emp.ni_category === 'regular') warn('העובד בגיל פרישה. יש לבדוק את סוג המבוטח');

  /* income tax */
  const taxable = sum('taxable') + excess, B = P.tax.brackets, tax = { method: '', points: 0, point_parts: [], before: 0, credits: 0, pension_credit: 0, settlement: 0, relief: 0 };
  const yHist = hist.filter(h => h.period.slice(0, 4) === String(year)), op = +emp.ytd_opening?.year === year ? emp.ytd_opening : {}, ytdTaxable = add(yHist, h => ag(h.taxable)) + ag(op.taxable || 0), ytdTax = add(yHist, h => ag(h.tax)) + ag(op.tax || 0);
  let it = 0;
  if (!form) { tax.method = `ללא טופס 101 — ${P.tax.max_rate}%`; it = tax.before = pct(taxable, P.tax.max_rate); warn(`אין טופס 101 לשנת ${year}. נוכה מס מרבי`); }
  else if (form.coordination && form.coordination.rate != null) {
    const c = form.coordination, left = Math.max(0, ag(c.ceiling || 0) - ag(c.used || 0) - add(yHist, h => ag(h.taxable))), a = Math.min(taxable, left);
    tax.method = `תיאום מס ${c.rate}% עד ${c.ceiling}`; it = tax.before = pct(a, c.rate) + pct(taxable - a, P.tax.max_rate); if (a < taxable) warn('ההכנסה עברה את תקרת תיאום המס. מעל התקרה נוכה מס מרבי');
  } else if (form.job === 'secondary') { tax.method = `משרה נוספת ללא תיאום — ${P.tax.max_rate}%`; it = tax.before = pct(taxable, P.tax.max_rate); warn('משרה נוספת ללא תיאום מס. נוכה מס מרבי'); }
  else {
    const pts = creditPoints(emp, form, P, period); tax.points = pts.total; tax.point_parts = pts.parts;
    tax.credits = calc(ag(P.tax.point), [pts.total]);
    tax.pension_credit = pct(Math.min(pen.ee, pct(ag(P.pension.credit_income), P.pension.credit_pct)), P.pension.credit_rate);
    tax.settlement = +form.settlement_pct ? pct(Math.min(taxable, calc(ag(form.settlement_cap), [], [12])), form.settlement_pct) : 0;
    tax.relief = tax.credits + tax.pension_credit + tax.settlement;
    if (employer.tax_method === 'cumulative' && !yHist.length && +period.slice(5, 7) > 1 && !op.months && emp.start_date < `${year}-01-01`) warn('שיטה מצטברת: חסרים נתוני פתיחה מתחילת השנה', 'block');
    if (employer.tax_method === 'cumulative') {
      const m = yHist.length + (+op.months || 0) + 1; tax.method = `מצטבר, ${m} חודשים`;
      tax.before = progressive(ytdTaxable + taxable, B, m);
      it = Math.max(-ytdTax, tax.before - tax.relief - add(yHist, h => ag(h.relief || 0)) - ag(op.relief || 0) - ytdTax);
    } else { tax.method = 'חודשי'; tax.before = progressive(taxable, B); it = Math.max(0, tax.before - tax.relief); }
    if (!form.signed_at) warn('טופס 101 עדיין לא נחתם');
  }

  /* net and employer cost */
  const deductions = [{ code: 'TAX', name: 'מס הכנסה', amount: it }, { code: 'NI', name: 'ביטוח לאומי', amount: ni.ee }, { code: 'HEALTH', name: 'ביטוח בריאות', amount: ni.health }, { code: 'PENSION', name: 'פנסיה עובד', amount: pen.ee }, { code: 'STUDY', name: 'קרן השתלמות עובד', amount: std.ee }, ...other].filter(x => x.amount || ['TAX', 'NI', 'HEALTH'].includes(x.code));
  const otherSum = add(other, x => x.amount), net = gross - it - ni.ee - ni.health - pen.ee - std.ee - otherSum;
  if (net < 0) warn('הנטו שלילי', 'block'); if (otherSum > pct(gross, P.work.other_deduction_max_pct)) warn(`ניכויים אחרים מעל ${P.work.other_deduction_max_pct}% מהשכר. יש לבדוק שהניכוי מותר`);
  const wageTax = employer.wage_tax ? pct(Math.max(0, sum('taxable')), P.wage_tax_pct) : 0, cost = gross + ni.er + pen.er + pen.sev + std.er + wageTax;

  /* minimum wage */
  if (T && age >= 18 && active.length) {
    const base = add(earnings.filter(l => l.code === 'BASE'), l => l.amount);
    if (T.pay_type === 'monthly' && H.typed && H.regular && !Object.keys(absDays).length) { if (calc(base, [60], [H.regular]) < ag(minW.hourly)) warn(`השכר לשעה לפי השעות שהוזנו (${sh(calc(base, [60], [H.regular]))}) נמוך משכר המינימום (${minW.hourly})`, 'block'); }
    else if (T.pay_type === 'monthly' && calc(ag(T.rate), [100], [T.position_pct]) < ag(minW.monthly)) warn(`השכר נמוך משכר המינימום (${minW.monthly} למשרה מלאה)`, 'block');
    if (T.pay_type === 'hourly' && ag(T.rate) < ag(minW.hourly)) warn(`התעריף נמוך משכר המינימום לשעה (${minW.hourly})`, 'block');
    if (T.pay_type === 'daily' && ag(T.rate) < ag(employer.work_week === 6 ? minW.daily6 : minW.daily5)) warn('התעריף היומי נמוך משכר המינימום', 'block');
  } else if (T && age < 18 && active.length) {
    const floor = a => { const p = step(P.youth.pct, a); return T.pay_type === 'monthly' ? pct(ag(minW.monthly), p) : calc(ag(minW.monthly), [p], [100, P.youth.hours]); }, now = T.pay_type === 'monthly' ? calc(ag(T.rate), [100], [T.position_pct]) : T.pay_type === 'daily' ? calc(ag(T.rate), [], [T.daily_hours]) : ag(T.rate), at = yearsBetween(emp.birth_date, from);
    if (now < floor(at)) warn(`השכר נמוך משכר המינימום לגיל ${at} (${sh(floor(at))})`, 'block'); else if (now < floor(age)) warn(`במהלך החודש מלאו ${age}, והשכר נמוך משכר המינימום לגיל הזה (${sh(floor(age))})`, 'block');
    if (H.ot1 + H.ot2 + H.rest1 + H.rest2) warn('נער עובד: העסקה בשעות נוספות אסורה');
  }

  /* leave */
  function accrue(k) {
    if (!active.length || !T) return 0; const part = active.length / N;
    if (k === 'sick') return q2(Math.max(0, Math.min(+P.sick.accrual * part, +P.sick.max - prevBal('sick'))));
    return q2((T.vacation_days != null ? +T.vacation_days : +step(P.vacation['w' + employer.work_week], senYear)) / 12 * part);
  }
  const lv = (k, used) => { const open = prevBal(k), a = accrue(k); return { open: q2(open), accrued: a, used, close: q2(open + a - used) }; };
  const leave = { vacation: lv('vac', byKind.vacation?.days || 0), sick: lv('sick', byKind.sick?.days || 0) };
  if (leave.vacation.close < 0) warn('יתרת החופשה שלילית');
  const seen = new Set(), W = warnings.filter(w => !seen.has(w.text) && seen.add(w.text));

  const out = l => ({ ...l, amount: sh(l.amount), ...(l.rate != null ? { rate: sh(l.rate) } : {}) });
  const locked = inp.locked?.net?.[emp.id];
  return {
    employee_id: emp.id, period, engine: VERSION,
    business: inp.business, employer: { deductions_file: employer.deductions_file, ni_file: employer.ni_file, work_week: employer.work_week, month_hours: +employer.month_hours },
    employee: { emp_no: emp.emp_no, name: `${emp.first_name} ${emp.last_name}`, id_type: emp.id_type, id_last4: emp.id_last4, address: [emp.address, emp.city].filter(Boolean).join(', '), title: emp.title, department: emp.department, start_date: emp.start_date, end_date: emp.end_date, seniority: senYears, ni_category: emp.ni_category, bank_last3: emp.bank_last3 },
    terms: T ? { pay_type: T.pay_type, rate: +T.rate, position_pct: +T.position_pct, pension_fund: T.pension_fund, pension_policy: T.pension_policy, study_fund: T.study_fund, pension_ee: +T.pension_ee, pension_er: +T.pension_er, severance_er: +T.severance_er, study_ee: +T.study_ee, study_er: +T.study_er } : null,
    tax101: form ? { id: form.id, version: form.version, job: form.job, signed_at: form.signed_at } : null,
    work: { month_days: N, employed_days: active.length, days: H.days, hours: q2(H.total / 60), regular: q2(H.regular / 60), overtime: q2((H.ot1 + H.ot2 + H.rest1 + H.rest2) / 60), rest: q2(H.rest / 60) },
    earnings: paidLines.map(out), benefits: benefits.map(out), deductions: deductions.map(out),
    employer_lines: [['ביטוח לאומי מעסיק', ni.er], ['פנסיה מעסיק', pen.er], ['פיצויים', pen.sev], ['קרן השתלמות מעסיק', std.er], ['מס שכר', wageTax]].filter(x => x[1]).map(([name, a]) => ({ name, amount: sh(a) })),
    bases: { tax: sh(taxable), ni: sh(niBase), ni_regular: sh(isSpread ? niBase - extra : niBase), ni_spread: isSpread ? { amount: sh(extra), share: sh(ni.share), months: ni.months } : null, regular: sh(add(earnings.filter(l => l.pension && l.code !== 'BACKPAY'), l => l.amount)), ni_low: sh(ni.low), ni_high: sh(ni.high), ni_ee_low: sh(ni.ee_low), ni_ee_high: sh(ni.ee_high), pension: sh(pen.base), study: sh(std.base), excess: sh(excess) },
    tax: { method: tax.method, points: tax.points, point_parts: tax.point_parts, before: sh(tax.before), credits: sh(tax.credits), pension_credit: sh(tax.pension_credit), settlement: sh(tax.settlement), relief: sh(tax.relief) },
    ytd: { taxable: sh(ytdTaxable + taxable), tax: sh(ytdTax + it) },
    leave, min_wage: { monthly: +minW.monthly, hourly: +minW.hourly },
    previous_net: locked != null ? +locked : null,
    totals: { gross: sh(gross), taxable: sh(taxable), income_tax: sh(it), ni_ee: sh(ni.ee), health: sh(ni.health), pension_ee: sh(pen.ee), study_ee: sh(std.ee), other_ded: sh(otherSum), net: sh(net), ni_er: sh(ni.er), pension_er: sh(pen.er), severance_er: sh(pen.sev), study_er: sh(std.er), wage_tax: sh(wageTax), employer_cost: sh(cost) },
    warnings: W
  };
}
function run(inp) {
  if (!inp.employer) throw new Error('יש להגדיר את המעסיק במסך ההגדרות');
  if (!inp.params) throw new Error('אין פרמטרים חוקיים לתקופה הזאת. יש להזין סט פרמטרים ולאשר אותו');
  const bad = checkParams(inp.params.data); if (bad.length) throw new Error('סט הפרמטרים אינו תקין: ' + bad.join(', '));
  return inp.employees.map(e => calculate(inp, e));
}
return { VERSION, run, calculate, checkParams, progressive, insurance, spreadInsurance, creditPoints, hours, shift, ag, calc, pct, monthEnd, plus, dow, range };
});

/* שריקי פלוס — עטיה שריקי שירותי חשבונאות
   Static single-page app on top of the shriki-plus Supabase project.
   All permissions are enforced by the database (RLS + guarded functions). */
(() => {
'use strict';
// never run inside someone else's frame (clickjacking); the office's own sites (atia-shriki.com) may embed the app
const OWN_SITE = /^https:\/\/([a-z0-9-]+\.)*atia-shriki\.com$/i;
if (window.top !== window.self) {
  let parents = [];
  try { parents = location.ancestorOrigins ? [...location.ancestorOrigins] : []; } catch (e) { parents = []; }
  if (!parents.length) { try { parents = [new URL(document.referrer).origin]; } catch (e) { parents = []; } }
  if (!parents.length || !parents.every(o => OWN_SITE.test(o))) {
    document.body.innerHTML = ''; try { window.top.location = window.self.location.href; } catch (e) { /* blocked */ } return;
  }
}
// Content-Security-Policy for every screen except the card-payment page: SUMIT's payment script
// talks to its own servers, so that page keeps the same open setup it always had.
const CSP = "default-src 'self'; script-src 'self' https://app.sumit.co.il https://*.sumit.co.il; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com; img-src 'self' data: blob: https://ugzpuuxgfzzzlhwyyhun.supabase.co; connect-src 'self' https://ugzpuuxgfzzzlhwyyhun.supabase.co wss://ugzpuuxgfzzzlhwyyhun.supabase.co https://*.sumit.co.il; worker-src 'self' blob:; frame-src https://*.sumit.co.il; form-action 'self' https://ugzpuuxgfzzzlhwyyhun.supabase.co; base-uri 'self'; object-src 'none'; upgrade-insecure-requests";
const PAY_ROUTE = /^#\/pay\//;
if (!PAY_ROUTE.test(location.hash)) { const m = document.createElement('meta'); m.httpEquiv = 'Content-Security-Policy'; m.content = CSP; document.head.prepend(m); }
// a payment link opened from a screen that already has the policy: reload so it starts clean
window.addEventListener('hashchange', () => { if (PAY_ROUTE.test(location.hash) && document.querySelector('meta[http-equiv="Content-Security-Policy"]')) location.reload(); });
const CFG = window.SHRIKI_CONFIG;
const TITLE = document.title;
const SEC = window.ShrikiSecurity;
// what an email link brought us here for; read before the auth client clears the address
const LINK = { recovery: /[#&]type=recovery/.test(location.hash), error: /[#&?]error(_code)?=/.test(location.hash) };
const sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });

/* ---------- helpers ---------- */
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const NF = new Intl.NumberFormat('he-IL', { style: 'currency', currency: 'ILS' });
const money = n => NF.format(Math.round((+n || 0) * 100) / 100);
const r2 = n => Math.round((+n || 0) * 100) / 100;
const pad = n => String(n).padStart(2, '0');
const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const addDays = (s, n) => { const d = new Date(s + 'T12:00:00'); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const fdate = s => s ? String(s).slice(0, 10).split('-').reverse().join('/') : '';
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
const MONTHS = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'];
let toastT;
const toast = (t, err) => { const e = $('#toast'); e.textContent = t; e.className = err ? 'on err' : 'on'; clearTimeout(toastT); toastT = setTimeout(() => e.className = '', err ? 5000 : 2800); };
const fail = e => { console.error(e); toast((e && (e.message || e.error_description)) || 'אירעה שגיאה', true); };
async function q(p) { const { data, error } = await p; if (error) throw error; return data; }

/* ---------- domain ---------- */
const CST = { active: ['פעיל', 'good'], paused: ['מוקפא', 'warn'], closed: ['ארכיון', 'mut'] };
const cstTag = st => { const [l, c] = CST[st || 'active'] || CST.active; return `<span class="tag ${c}">${l}</span>`; };
const ENT = { patur: 'עוסק פטור', murshe: 'עוסק מורשה', company: 'חברה בע"מ', partnership: 'שותפות', amuta: 'עמותה (מלכ"ר)' };
const DT = { invoice_receipt: 'חשבונית מס/קבלה', invoice: 'חשבונית מס', receipt: 'קבלה', payment_request: 'חשבון עסקה', credit: 'חשבונית זיכוי', quote: 'הצעת מחיר', donation: 'קבלה על תרומה' , donation_cancel: 'ביטול קבלה על תרומה'};
const PM = { transfer: 'העברה בנקאית', cash: 'מזומן', check: "צ'ק", credit: 'כרטיס אשראי', bit: 'ביט / פייבוקס', other: 'אחר' };
const FK = { vat: 'דיווח מע"מ', income_tax_advance: 'מקדמות מס הכנסה', withholding_102: 'ניכויים (102)', ni_advance: 'ביטוח לאומי', annual_report: 'דוח שנתי', patur_declaration: 'הצהרת עוסק פטור' };
const FS = { open: ['פתוח', ''], prepared: ['הוכן', 'warn'], filed: ['דווח', 'good'], paid: ['שולם', 'good'] };
const isDealer = s => ['murshe', 'company', 'partnership'].includes(s?.entity_type);
const allowed = e => e === 'patur' ? ['receipt', 'payment_request', 'quote'] : e === 'amuta' ? ['donation', 'receipt', 'payment_request', 'quote'] : ['invoice_receipt', 'invoice', 'receipt', 'payment_request', 'credit', 'quote'];
const hasPays = t => ['invoice_receipt', 'receipt', 'donation', 'donation_cancel'].includes(t);
// documents that lower income: a credit note, a cancelled donation
const sign = t => ['credit', 'donation_cancel'].includes(t) ? -1 : 1;

/* ---------- icons ---------- */
const I = {
  grid: '<rect x="4" y="4" width="6.5" height="6.5" rx="2"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="3.2"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="3.2"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="2"/>',
  book: '<path d="M4 5a2 2 0 0 1 2-2h5v17H6a2 2 0 0 0-2 2zM20 5a2 2 0 0 0-2-2h-5v17h5a2 2 0 0 1 2 2z"/>',
  chart: '<rect x="4" y="3" width="16" height="18" rx="3"/><path d="M9 16v-4M12 16V9M15 16v-6"/>',
  doc: '<path d="M6 2h9l5 5v15H6zM14 2v6h6M9 13h8M9 17h8"/>',
  bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M4.2 6.5l2.6 1.5M17.2 16l2.6 1.5M4.2 17.5 6.8 16M17.2 8l2.6-1.5"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c1-3.5 3.6-5.5 6.5-5.5s5.5 2 6.5 5.5M16 4.6a3.5 3.5 0 0 1 0 6.8M21.5 20c-.6-2.4-2-4-3.8-4.8"/>',
  out: '<path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h11"/>',
  up: '<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>',
  sign: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9zM14 3v6h6"/><path d="M8 17c1.5-2 2.5-2 3 0s1.5 2 3-1 2 0 2 1"/>'
};
const ic = n => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[n]}</svg>`;
const ART = {
  books: `<rect x="10" y="14" width="44" height="34" rx="6" fill="#d3f1f3"/><rect x="14" y="10" width="36" height="32" rx="4" fill="#fff" stroke="#0078c2" stroke-width="2.4"/><path d="M20 18h24M20 24h24M20 30h16" stroke="#0078c2" stroke-width="2.4" stroke-linecap="round"/><rect x="8" y="44" width="48" height="8" rx="3" fill="#0078c2"/>`,
  customers: `<rect x="14" y="8" width="36" height="46" rx="6" fill="#dff6e8" stroke="#169b5d" stroke-width="2.4"/><circle cx="32" cy="24" r="7" fill="#fff" stroke="#169b5d" stroke-width="2.4"/><path d="M21 42c2-6 6-8 11-8s9 2 11 8" stroke="#169b5d" stroke-width="2.4" fill="#fff"/>`,
  income: `<ellipse cx="32" cy="46" rx="18" ry="7" fill="#c9f1d9"/><ellipse cx="32" cy="38" rx="18" ry="7" fill="#9be5bb" stroke="#169b5d" stroke-width="2.2"/><ellipse cx="32" cy="30" rx="18" ry="7" fill="#d9f8e6" stroke="#169b5d" stroke-width="2.2"/><text x="32" y="34" font-size="11" font-weight="700" text-anchor="middle" fill="#169b5d">₪</text><path d="M44 6v14M38 12l6-6 6 6" stroke="#22c55e" stroke-width="3" fill="none" stroke-linecap="round"/>`,
  suppliers: `<rect x="14" y="8" width="36" height="46" rx="6" fill="#ffe1e1" stroke="#e0464f" stroke-width="2.4"/><circle cx="32" cy="24" r="7" fill="#fff" stroke="#e0464f" stroke-width="2.4"/><path d="M21 42c2-6 6-8 11-8s9 2 11 8" stroke="#e0464f" stroke-width="2.4" fill="#fff"/>`,
  expenses: `<ellipse cx="32" cy="46" rx="18" ry="7" fill="#ffd3d3"/><ellipse cx="32" cy="38" rx="18" ry="7" fill="#ffb4b4" stroke="#e0464f" stroke-width="2.2"/><ellipse cx="32" cy="30" rx="18" ry="7" fill="#ffe4e4" stroke="#e0464f" stroke-width="2.2"/><text x="32" y="34" font-size="11" font-weight="700" text-anchor="middle" fill="#e0464f">₪</text><path d="M20 6v14M14 14l6 6 6-6" stroke="#e0464f" stroke-width="3" fill="none" stroke-linecap="round"/>`,
  vat: `<rect x="12" y="8" width="40" height="48" rx="6" fill="#fff3d6" stroke="#d98b00" stroke-width="2.4"/><text x="32" y="34" font-size="13" font-weight="800" text-anchor="middle" fill="#d98b00">מע"מ</text><path d="M20 42h24M20 48h16" stroke="#d98b00" stroke-width="2.4" stroke-linecap="round"/>`,
  advances: `<circle cx="32" cy="32" r="22" fill="#efe7ff" stroke="#7c3aed" stroke-width="2.4"/><path d="M32 18v14l9 6" stroke="#7c3aed" stroke-width="3" stroke-linecap="round" fill="none"/>`,
  payroll: `<rect x="10" y="12" width="44" height="40" rx="6" fill="#e1f7f7" stroke="#0a84c6" stroke-width="2.4"/><circle cx="24" cy="28" r="6" fill="#fff" stroke="#0a84c6" stroke-width="2.2"/><path d="M16 42c1.5-4.5 4.5-6 8-6s6.5 1.5 8 6" stroke="#0a84c6" stroke-width="2.2" fill="none"/><path d="M38 26h10M38 32h10M38 38h7" stroke="#0a84c6" stroke-width="2.4" stroke-linecap="round"/>`,
  ni: `<path d="M32 6 52 14v14c0 13-9 22-20 26-11-4-20-13-20-26V14z" fill="#e2f6ed" stroke="#0e7f57" stroke-width="2.4"/><path d="M23 31l6 6 12-12" stroke="#0e7f57" stroke-width="3.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`,
  reports: `<rect x="10" y="8" width="44" height="48" rx="6" fill="#fff" stroke="#0078c2" stroke-width="2.4"/><rect x="18" y="34" width="6" height="14" rx="1.5" fill="#8fdde0"/><rect x="29" y="26" width="6" height="22" rx="1.5" fill="#02c4c8"/><rect x="40" y="18" width="6" height="30" rx="1.5" fill="#0078c2"/>`,
  journal: `<rect x="12" y="8" width="40" height="48" rx="6" fill="#f2f4f8" stroke="#3b4a6b" stroke-width="2.4"/><path d="M32 14v36" stroke="#3b4a6b" stroke-width="2"/><path d="M18 20h9M18 27h9M18 34h9M37 24h9M37 31h9M37 38h9" stroke="#0078c2" stroke-width="2.4" stroke-linecap="round"/>`,
  inbox: `<path d="M8 36l8-22h32l8 22v14a4 4 0 0 1-4 4H12a4 4 0 0 1-4-4z" fill="#fff" stroke="#0078c2" stroke-width="2.4"/><path d="M8 36h14l3 6h14l3-6h14" fill="#d3f1f3" stroke="#0078c2" stroke-width="2.4"/><path d="M32 10v16M26 20l6 6 6-6" stroke="#0078c2" stroke-width="2.6" stroke-linecap="round" fill="none"/>`,
  annual: `<rect x="10" y="10" width="44" height="44" rx="6" fill="#fff" stroke="#c2331b" stroke-width="2.4"/><path d="M10 22h44" stroke="#c2331b" stroke-width="2.4"/><path d="M20 6v8M44 6v8" stroke="#c2331b" stroke-width="2.6" stroke-linecap="round"/><text x="32" y="45" font-size="13" font-weight="800" text-anchor="middle" fill="#c2331b">שנתי</text>`,
  docs: `<rect x="16" y="6" width="34" height="44" rx="5" fill="#d3f1f3"/><rect x="11" y="12" width="34" height="44" rx="5" fill="#fff" stroke="#0078c2" stroke-width="2.4"/><path d="M18 24h20M18 31h20M18 38h12" stroke="#0078c2" stroke-width="2.4" stroke-linecap="round"/><circle cx="44" cy="46" r="9" fill="#0078c2"/><path d="M44 41v10M39 46h10" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/>`,
  office: `<rect x="10" y="20" width="44" height="34" rx="6" fill="#efe7ff" stroke="#7c3aed" stroke-width="2.4"/><path d="M24 20v-6a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v6" stroke="#7c3aed" stroke-width="2.4" fill="none"/><path d="M24 36l6 6 11-11" stroke="#7c3aed" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`,
  settings: `<circle cx="32" cy="32" r="20" fill="#f2f4f8" stroke="#3b4a6b" stroke-width="2.4"/><circle cx="32" cy="32" r="7" fill="#fff" stroke="#0078c2" stroke-width="2.6"/><path d="M32 8v8M32 48v8M8 32h8M48 32h8M15 15l6 6M43 43l6 6M15 49l6-6M43 21l6-6" stroke="#3b4a6b" stroke-width="2.4" stroke-linecap="round"/>`,
  upload: `<path d="M20 44a12 12 0 1 1 6-22 14 14 0 0 1 26 8 9 9 0 0 1-2 18H20z" fill="#efe7ff" stroke="#7c3aed" stroke-width="2.4"/><path d="M34 46V30M28 36l6-6 6 6" stroke="#7c3aed" stroke-width="2.6" fill="none" stroke-linecap="round"/>`,
  newfile: `<rect x="12" y="8" width="36" height="46" rx="6" fill="#fff" stroke="#0078c2" stroke-width="2.4"/><circle cx="44" cy="44" r="11" fill="#0078c2"/><path d="M44 38v12M38 44h12" stroke="#fff" stroke-width="2.8" stroke-linecap="round"/>`
};
const art = n => `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true">${ART[n]}</svg>`;
const LOGO = `<img src="brand/logo-mark.png" width="42" height="42" alt="שריקי פלוס">`;

/* ---------- state ---------- */
const S = { session: null, profile: null, client: null, settings: null, route: [], params: {} };
const isAdmin = () => S.profile?.role === 'admin';

/* ---------- frame ---------- */
function frame(solo) {
  $('#app').classList.toggle('solo', !!solo);
  if (solo) return;
  const r = S.route, a = isAdmin();
  const items = a ? [['#/office', 'grid', 'לוח בקרה'], ['#/office/files', 'book', 'תיקי לקוחות'], ['#/office/review', 'bolt', 'קליטת חומרים'], ['#/office/filings', 'chart', 'דיווחים'], ['#/office/fees', 'users', 'גביית שכ"ט'], ['#/office/sign', 'sign', 'חתימות'], ['https://reports.atia-shriki.com', 'doc', 'דוחות שנתיים'], ['#/office/settings', 'gear', 'הגדרות']]
    : [['#/biz', 'grid', 'העסק שלי'], ['#/biz/new', 'doc', 'מסמך חדש'], ['#/biz/expenses', 'bolt', 'הוצאות'], ['#/biz/office', 'link', 'המשרד שלי'], ['#/biz/settings', 'gear', 'הגדרות']];
  const cur = location.hash.split('?')[0] || (a ? '#/office' : '#/biz');
  const isCur = h => cur === h || (h !== '#/office' && h !== '#/biz' && cur.startsWith(h));
  $('#rail').innerHTML = `<div class="logo">${LOGO}</div>` + items.map(([h, i, n]) => `<button data-href="${h}" ${isCur(h) ? 'aria-current="page"' : ''}>${ic(i)}${n}</button>`).join('') + `<div class="sp"></div><button data-act="logout">${ic('out')}יציאה</button>`;
  const pills = a ? [['#/office', 'לוח בקרה'], ['#/office/files', 'הנהלת חשבונות'], ['#/office/filings', 'מעקב ביצוע'], ['#/office/payroll', 'שכר'], ['#/office/fees', 'גביית שכ"ט'], ['#/office/open', 'מבנה אחיד'], ['#/office/plans', 'מסלולים ומנויים'], ['#/office/sign', 'מסמכים לחתימה'], ['#/office/import', 'יבוא תיקים'], ['#/office/settings', 'הגדרות']]
    : [['#/biz', 'העסק שלי'], ['#/biz/docs', 'מסמכים'], ['#/biz/customers', 'לקוחות'], ['#/biz/expenses', 'הוצאות'], ['#/biz/plan', 'המסלול שלי'], ['#/biz/office', 'המשרד שלי'], ['#/biz/open', 'מבנה אחיד']];
  $('#top').innerHTML = pills.map(([h, n]) => `<button class="pill" data-href="${h}" ${isCur(h) ? 'aria-current="page"' : ''}>${n}</button>`).join('') + `<div class="sp"></div><span class="who">${esc(S.profile?.full_name || S.profile?.email || '')}${a ? ' · משרד' : ''}</span>`;
}
const view = h => { $('#view').innerHTML = `<main>${h}</main>`; window.scrollTo({ top: 0 }); };
const crumb = (t, p, back) => `<div class="crumb">${back ? `<button class="back" data-href="${back}" aria-label="חזרה">›</button>` : ''}<h1>${esc(t)}</h1>${p ? `<p>${p}</p>` : ''}</div>`;
const tiles = list => `<div class="tiles">${list.map(([a, n, h, s, b]) => `<div class="tile" role="button" tabindex="0" data-href="${h}">${b ? `<span class="n">${b}</span>` : ''}${art(a)}<span>${esc(n)}${s ? `<small>${esc(s)}</small>` : ''}</span></div>`).join('')}</div>`;
const pillsRow = list => `<div class="pills">${list.map(([n, h]) => `<button data-href="${h}"><i>+</i>${esc(n)}</button>`).join('')}</div>`;
const go = h => { if (location.hash === h) route(); else location.hash = h; };

/* ---------- modal ---------- */
function openModal(h, wide) { $('#sheet').className = 'sheet' + (wide ? ' wide' : ''); $('#sheet').innerHTML = h; $('#modal').hidden = false; }
function closeModal() { $('#modal').hidden = true; $('#sheet').innerHTML = ''; }
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal') closeModal(); });
const confirmBox = (title, text, okLabel = 'אישור') => new Promise(res => {
  openModal(`<div class="sh"><h2>${esc(title)}</h2></div><p>${esc(text)}</p><div class="row" style="margin-top:16px"><button class="btn" id="cfOk">${esc(okLabel)}</button><button class="btn g" id="cfNo">ביטול</button></div>`);
  $('#cfOk').onclick = () => { closeModal(); res(true); }; $('#cfNo').onclick = () => { closeModal(); res(false); };
});

/* ---------- data loaders ---------- */
async function loadMe() {
  const uid = S.session.user.id;
  S.profile = await q(sb.from('profiles').select('*').eq('id', uid).maybeSingle());
  if (!S.profile) S.profile = { id: uid, email: S.session.user.email, role: 'client', full_name: '' };
  S.client = null; S.settings = null;
  if (!isAdmin()) {
    S.client = await q(sb.from('clients').select('*').eq('user_id', uid).maybeSingle());
    if (S.client) S.settings = await q(sb.from('acc_settings').select('*').eq('client_id', S.client.id).maybeSingle());
  }
}
const loadSettings = cid => q(sb.from('acc_settings').select('*').eq('client_id', cid).maybeSingle());
const loadClient = cid => q(sb.from('clients').select('*').eq('id', cid).maybeSingle());
// the API returns at most 1,000 rows at a time: read on until everything is in
async function loadAll(make) { const out = []; for (;;) { const part = await q(make().range(out.length, out.length + 999)); out.push(...part); if (part.length < 1000) return out; } }
const loadDocs = (cid, year) => loadAll(() => { let x = sb.from('acc_documents').select('*').eq('client_id', cid).order('doc_date', { ascending: false }).order('number', { ascending: false }).order('id'); if (year) x = x.gte('doc_date', `${year}-01-01`).lte('doc_date', `${year}-12-31`); return x; });
const loadContacts = (cid, kind) => q(sb.from('acc_contacts').select('*').eq('client_id', cid).eq('kind', kind).order('name'));
const loadExpenses = (cid, status) => loadAll(() => { let x = sb.from('acc_expenses').select('*').eq('client_id', cid).order('exp_date', { ascending: false }).order('id'); if (status) x = x.eq('status', status); return x; });
const loadCats = cid => q(sb.from('acc_accounts').select('*').eq('is_expense_category', true).or(`client_id.is.null,client_id.eq.${cid}`).order('sort'));
const signed = async path => { if (!path) return null; const { data } = await sb.storage.from('acc-files').createSignedUrl(path, 3600); return data?.signedUrl || null; };

/* document status */
function docStatus(d, all) {
  if (d.status === 'cancelled') return ['מבוטל', 'mut'];
  const linked = all.filter(x => x.linked_doc_id === d.id && x.status === 'issued');
  if (d.doc_type === 'quote') return linked.length ? ['הומר', 'good'] : ['פתוח', ''];
  if (d.doc_type === 'donation') { const off = r2(linked.filter(x => x.doc_type === 'donation_cancel').reduce((a, x) => a + +x.total, 0)); if (off) return off >= r2(+d.total) ? ['בוטלה', 'mut'] : ['בוטלה חלקית · ' + money(off), 'warn']; }
  if (['invoice', 'payment_request'].includes(d.doc_type)) {
    const paid = linked.reduce((s, x) => s + (x.doc_type === 'credit' ? +x.total : ['invoice_receipt', 'invoice'].includes(x.doc_type) && d.doc_type === 'payment_request' ? +x.total : +x.paid_total), 0);
    const rem = r2(+d.total - paid);
    return rem > 0.009 ? ['פתוח · ' + money(rem), d.doc_type === 'invoice' ? 'warn' : ''] : ['שולם', 'good'];
  }
  return ['הופק', 'good'];
}
const remaining = (d, all) => { const linked = all.filter(x => x.linked_doc_id === d.id && x.status === 'issued'); return r2(+d.total - linked.reduce((s, x) => s + (x.doc_type === 'credit' || (d.doc_type === 'payment_request' && ['invoice_receipt', 'invoice'].includes(x.doc_type)) ? +x.total : +x.paid_total), 0)); };
const needAlloc = (d, s) => ['invoice', 'invoice_receipt'].includes(d.doc_type) && d.customer?.is_vat_dealer && +d.net > +(s?.alloc_min || 5000) && !d.allocation_number && d.status === 'issued';

/* ---------- document paper ---------- */
function calc(ed, s) {
  const dealer = isDealer(s), rate = +(s?.vat_rate || 0) / 100;
  const paid = r2((ed.payments || []).reduce((a, p) => a + (+p.amount || 0), 0));
  if (ed.doc_type === 'receipt' && dealer) return { gross: paid, net: paid, vat: 0, total: paid, paid };
  const gross = r2((ed.lines || []).reduce((a, l) => a + (+l.qty || 0) * (+l.price || 0), 0));
  const base = r2(gross - (+ed.discount || 0));
  const mode = (!dealer || ed.doc_type === 'donation') ? 'exempt' : ed.vat_mode;
  if (mode === 'excl') { const vat = r2(base * rate); return { gross, net: base, vat, total: r2(base + vat), paid }; }
  if (mode === 'incl') { const net = r2(base / (1 + rate)); return { gross, net, vat: r2(base - net), total: base, paid }; }
  return { gross, net: base, vat: 0, total: base, paid };
}
function paper(d, s, logoUrl, allDocs) {
  const dealer = isDealer(s), c = d.customer || {};
  const lines = (d.lines || []).filter(l => l.description || +l.price);
  const ref = d.linked_doc_id && allDocs ? allDocs.find(x => x.id === d.linked_doc_id) : null;
  let h = `<div class="paper"><div class="ph"><div class="bz">${logoUrl ? `<img src="${esc(logoUrl)}" alt="">` : ''}<b>${esc(s?.legal_name || 'שם העסק')}</b><div>${esc(ENT[s?.entity_type] || '')} · ${s?.entity_type === 'company' ? 'ח.פ' : s?.entity_type === 'amuta' ? 'ע"ר' : 'מס׳ עוסק'} ${esc(s?.tax_id || '')}</div><div>${esc([s?.address, s?.phone, s?.email, s?.website].filter(Boolean).join(' · '))}</div></div>
  <div class="dt"><h2>${esc(DT[d.doc_type])}</h2><div>מספר ${esc(d.number ?? '— (ייקבע בהפקה)')}</div><div>תאריך ${esc(fdate(d.doc_date))}</div>${d.due_date && ['invoice', 'payment_request', 'quote'].includes(d.doc_type) ? `<div>${d.doc_type === 'quote' ? 'בתוקף עד' : 'לתשלום עד'} ${esc(fdate(d.due_date))}</div>` : ''}<div><b>${d.status === 'cancelled' ? 'מבוטל' : esc(d.mark || 'העתק')}</b></div></div></div>
  <div class="cu"><div><small>${d.doc_type === 'donation' ? 'התקבל מאת' : d.doc_type === 'donation_cancel' ? 'התורם' : 'לכבוד'}</small><b>${esc(c.name || '—')}</b>${c.tax_id ? `<div>${['donation', 'donation_cancel'].includes(d.doc_type) ? 'ת.ז / ח.פ' : 'מס׳ עוסק / ח.פ'} ${esc(c.tax_id)}</div>` : ''}${c.address ? `<div>${esc(c.address)}</div>` : ''}</div>${ref ? `<div><small>בהתייחס ל</small><b>${esc(DT[ref.doc_type])} ${esc(ref.number)}</b></div>` : ''}</div>`;
  if (!(d.doc_type === 'receipt' && dealer) && lines.length) {
    h += `<table><thead><tr><th>#</th><th>תיאור</th><th>יחידה</th><th class="n">כמות</th><th class="n">מחיר יח׳</th><th class="n">סה"כ</th></tr></thead><tbody>${lines.map((l, i) => `<tr><td>${i + 1}</td><td>${esc(l.description)}</td><td>${esc(l.unit || 'יחידה')}</td><td class="n">${esc(+l.qty || 0)}</td><td class="n">${money(l.price)}</td><td class="n">${money((+l.qty || 0) * (+l.price || 0))}</td></tr>`).join('')}</tbody></table>
    <div class="tot">${+d.discount ? `<div><span>סה"כ לפני הנחה</span><span>${money(d.gross)}</span></div><div><span>הנחה</span><span>-${money(d.discount)}</span></div>` : ''}${dealer && d.doc_type !== 'donation' ? `<div><span>סה"כ לפני מע"מ</span><span>${money(d.net)}</span></div><div><span>מע"מ ${esc(+d.vat_rate || +s?.vat_rate || 0)}%</span><span>${money(d.vat)}</span></div>` : ''}<div class="g"><span>${d.doc_type === 'credit' ? 'סה"כ זיכוי' : 'סה"כ לתשלום'}</span><span>${money(d.total)}</span></div></div>`;
    if (s?.entity_type === 'patur') h += `<div class="note">עוסק פטור — אין חיוב במע"מ.</div>`;
  }
  if (hasPays(d.doc_type) && (d.payments || []).some(p => +p.amount)) h += `<h4>פרטי התקבולים</h4><table><thead><tr><th>אמצעי תשלום</th><th>תאריך</th><th>אסמכתא</th><th class="n">סכום</th></tr></thead><tbody>${d.payments.filter(p => +p.amount).map(p => `<tr><td>${esc(PM[p.method] || p.method)}</td><td>${esc(fdate(p.date || d.doc_date))}</td><td>${esc(p.method === 'check' && p.bank ? `צ'ק ${p.ref}, בנק ${p.bank}, סניף ${p.branch}, חשבון ${p.account}` : p.ref || '')}</td><td class="n">${money(p.amount)}</td></tr>`).join('')}</tbody></table><div class="tot"><div class="g"><span>סה"כ התקבל</span><span>${money((d.payments || []).reduce((a, p) => a + (+p.amount || 0), 0))}</span></div></div>`;
  if (['invoice', 'invoice_receipt'].includes(d.doc_type) && dealer) { if (d.allocation_number) h += `<div class="al">מספר הקצאה: ${esc(d.allocation_number)}</div>`; else if (c.is_vat_dealer && +d.net > +(s?.alloc_min || 5000)) h += `<div class="al miss">נדרש מספר הקצאה מרשות המסים</div>`; }
  h += window.ShrikiDonations.printLine(d);
  if (d.doc_type === 'donation' && s?.sec46_number) h += `<div class="note">התרומה מוכרת לזיכוי ממס לפי סעיף 46 לפקודת מס הכנסה · אישור מס׳ ${esc(s.sec46_number)}</div>`;
  if (d.notes) h += `<div class="note">${esc(d.notes)}</div>`;
  if (s?.bank_details && ['invoice', 'payment_request', 'quote'].includes(d.doc_type)) h += `<div class="note"><b>פרטי תשלום:</b> ${esc(s.bank_details)}</div>`;
  if (s?.doc_footer) h += `<div class="note">${esc(s.doc_footer)}</div>`;
  // a receipt is signed by hand: the document carries no electronic signature, so it is not marked as a computerized document (section 18b)
  if (hasPays(d.doc_type)) h += '<div class="unsigned"><span>חתימה</span></div>';
  return h + `<div class="ft"><span>הופק באמצעות תוכנת ${esc(CFG.software.name)} מהדורה ${esc(CFG.software.version)}</span><span>${esc(CFG.officeName)}</span></div></div>`;
}

/* =====================================================================
   AUTH
   ===================================================================== */
function authShell(form) {
  frame(true);
  $('#view').innerHTML = `<div class="auth"><div class="art"><div class="brandlogo"><img src="brand/logo.png" alt="שריקי פלוס by Atia Shriki"></div><h1>שריקי פלוס<br>המערכת של העסק שלך</h1><ul>${['הפקת חשבוניות, קבלות והצעות מחיר', 'צילום קבלות הוצאה מהטלפון', 'חיבור בלחיצה למשרד ' + CFG.officeName, 'המשרד מטפל במע"מ, מקדמות, ניכויים וביטוח לאומי'].map((b, i) => `<li><b>${i + 1}</b>${esc(b)}</li>`).join('')}</ul><p class="trust">🔒 אימות דו-שלבי · הצפנה מלאה · שרתים באיחוד האירופי · <a href="#/security">פרטים</a></p><p style="opacity:.8;margin:0">מסופק כשירות של ${esc(CFG.officeName)}</p></div><div class="form"><div class="box">${form}${window.ShrikiLegal.footer()}</div></div></div>`;
}
function pageLogin() {
  authShell(`<h2 style="font-size:26px">כניסה</h2><p class="note" style="margin:6px 0 18px">ברוכים הבאים לשריקי פלוס</p>
  <form id="lf"><div class="fg"><label class="f">דוא"ל<input name="email" type="email" autocomplete="email" required></label><label class="f">סיסמה<input name="password" type="password" autocomplete="current-password" required></label></div>
  <button class="btn" style="width:100%;margin-top:16px">כניסה</button></form>
  <div class="row" style="justify-content:space-between;margin-top:14px"><a href="#/join">פתיחת חשבון חדש</a><a href="#/plans">מסלולים ומחירים</a><a href="#" id="forgot">שכחתי סיסמה</a></div>`);
  $('#lf').onsubmit = async e => {
    e.preventDefault(); const f = new FormData(e.target);
    const { error } = await sb.auth.signInWithPassword({ email: String(f.get('email')).trim(), password: f.get('password') });
    if (error) return toast(error.message.includes('Invalid') ? 'דוא"ל או סיסמה שגויים' : error.message.includes('confirm') ? 'יש לאשר קודם את המייל ששלחנו לך' : error.message, true);
  };
  $('#forgot').onclick = async e => {
    e.preventDefault(); const em = $('#lf [name=email]').value.trim(); if (!em) return toast('הזינו קודם את כתובת הדוא"ל', true);
    const { error } = await sb.auth.resetPasswordForEmail(em, { redirectTo: location.origin + location.pathname });
    error ? fail(error) : toast('שלחנו קישור לאיפוס סיסמה למייל');
  };
}
function pageReset() {
  authShell(`<h2 style="font-size:26px">סיסמה חדשה</h2><form id="rf" style="margin-top:16px"><label class="f">סיסמה חדשה (לפחות 8 תווים)<input name="p" type="password" minlength="8" required></label><button class="btn" style="width:100%;margin-top:16px">שמירה</button></form>`);
  $('#rf').onsubmit = async e => { e.preventDefault(); const { error } = await sb.auth.updateUser({ password: new FormData(e.target).get('p') }); if (error) return fail(error); LINK.recovery = false; toast('הסיסמה עודכנה'); go('#/'); };
}
const UUID_RE = /^[0-9a-f-]{36}$/i;
let J = { step: 1, consent: true };
// open the business, then ask for the plan that was picked on the price page (the office approves it)
// the screen can be drawn twice while signing in: both draws share one registration
let regRun = null;
const registerBusiness = biz => regRun || (regRun = registerOnce(biz).finally(() => { regRun = null; }));
async function registerOnce(biz) {
  await q(sb.rpc('acc_register_business', { p: biz }));
  if (!biz.plan_id) return '#/biz';
  try { await q(sb.rpc('docplan_request', { p_plan: biz.plan_id })); } catch (e) { console.error(e); }
  return '#/biz/plan';
}
function pageJoin() {
  if (UUID_RE.test(S.params.plan || '')) J.plan_id = S.params.plan;
  if (S.session && !J.fromSession) { J.step = 2; J.fromSession = true; }
  const steps = n => `<div class="steps">${[1, 2, 3].map(i => `<span class="${i <= n ? 'on' : ''}"></span>`).join('')}</div>`;
  let f = '';
  if (J.step === 1) f = `<h2 style="font-size:26px">פתיחת חשבון</h2><p class="note" style="margin:6px 0 18px">שלב 1 מתוך 3 · פרטי התחברות</p>${steps(1)}
    <form id="jf"><div class="fg"><label class="f">שם מלא<input name="full_name" required value="${esc(J.full_name || '')}"></label><label class="f">דוא"ל<input name="email" type="email" required value="${esc(J.email || '')}"></label><label class="f">סיסמה (לפחות 8 תווים)<input name="password" type="password" minlength="8" autocomplete="new-password" required></label></div><label class="chk" style="margin-top:12px"><input type="checkbox" name="terms" required ${J.terms ? 'checked' : ''}> <span>קראתי ואני מסכים/ה ל<a href="#/terms" target="_blank">תנאי השימוש</a> ול<a href="#/privacy" target="_blank">מדיניות הפרטיות</a></span></label><button class="btn" style="width:100%;margin-top:16px">המשך</button></form><p class="note">כבר יש לך חשבון? <a href="#/login">כניסה</a> · <a href="#/plans">מסלולים ומחירים</a></p>`;
  if (J.step === 2) f = `<h2 style="font-size:26px">פרטי העסק</h2><p class="note" style="margin:6px 0 18px">שלב 2 מתוך 3 · יופיעו על המסמכים</p>${steps(2)}
    <form id="jf"><div class="fg"><label class="f">שם העסק<input name="business_name" required value="${esc(J.business_name || '')}"></label><label class="f">סוג העסק<select name="entity_type">${Object.entries(ENT).map(([k, v]) => `<option value="${k}" ${(J.entity_type || 'murshe') === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label><label class="f">מספר עוסק / ח.פ<input name="business_id" inputmode="numeric" value="${esc(J.business_id || '')}"></label><label class="f">טלפון<input name="phone" type="tel" value="${esc(J.phone || '')}"></label></div><div class="row" style="margin-top:16px">${J.fromSession ? '' : '<button type="button" class="btn g" data-jstep="1">חזרה</button>'}<button class="btn grow">המשך</button></div></form>`;
  if (J.step === 3) f = `<h2 style="font-size:26px">חיבור למשרד רואה החשבון</h2><p class="note" style="margin:6px 0 18px">שלב 3 מתוך 3</p>${steps(3)}
    <div class="consent"><div class="row"><div style="width:48px;height:48px">${art('office')}</div><div><b style="font-size:17px">${esc(CFG.officeName)}</b><div class="note" style="margin-top:2px">מזמין/ה אותך להתחבר</div></div></div>
    <p style="margin:10px 0 0;font-weight:600">באישור, המשרד יוכל:</p><ul><li>לראות את המסמכים וההוצאות שלך</li><li>לנהל עבורך את הנהלת החשבונות</li><li>להכין את הדיווחים לרשויות</li></ul>
    <label class="switch"><input type="checkbox" id="jc" ${J.consent ? 'checked' : ''}> אני מאשר/ת למשרד גישה לנתוני העסק שלי</label><p class="note">אפשר לשנות בכל רגע תחת "המשרד שלי".</p></div>
    <div class="row" style="margin-top:16px"><button type="button" class="btn g" data-jstep="2">חזרה</button><button class="btn grow" id="jdone">פתיחת החשבון</button></div>`;
  if (J.step === 'mail') f = `<div style="text-align:center"><h2 style="font-size:26px">כמעט סיימנו</h2><p style="font-size:16px">שלחנו מייל אישור אל <b>${esc(J.email)}</b>.<br>לחצו על הקישור במייל, והעסק ייפתח אוטומטית.</p><div class="row" style="justify-content:center"><a class="btn" href="#/login">למסך הכניסה</a><button class="btn g" id="jre">שליחה חוזרת</button></div><p class="note">לא הגיע? כדאי לבדוק גם בספאם.</p></div>`;
  if (J.step === 'exists') f = `<div style="text-align:center"><h2 style="font-size:26px">כבר יש לך חשבון</h2><p style="font-size:16px"><b>${esc(J.email)}</b> כבר רשום במערכת, ולכן לא נשלח מייל אישור. אפשר להיכנס עם הסיסמה הקיימת.</p><div class="row" style="justify-content:center"><a class="btn" href="#/login">לכניסה</a><button class="btn g" data-jstep="1">הרשמה עם מייל אחר</button></div><p class="note">שכחת את הסיסמה? במסך הכניסה לוחצים "שכחתי סיסמה".</p></div>`;
  authShell(f);
  document.querySelectorAll('[data-jstep]').forEach(b => b.onclick = () => { J.step = +b.dataset.jstep; pageJoin(); });
  const jre = $('#jre');
  if (jre) jre.onclick = async () => { jre.disabled = true; const { error } = await sb.auth.resend({ type: 'signup', email: J.email.trim(), options: { emailRedirectTo: location.origin + location.pathname } }); jre.disabled = false; error ? fail(error) : toast('נשלח שוב'); };
  const jf = $('#jf');
  if (jf) jf.onsubmit = e => { e.preventDefault(); Object.assign(J, Object.fromEntries(new FormData(jf))); J.step++; pageJoin(); };
  const done = $('#jdone');
  if (done) done.onclick = async () => {
    J.consent = $('#jc').checked; done.disabled = true;
    const biz = { business_name: J.business_name, entity_type: J.entity_type, business_id: J.business_id || '', full_name: J.full_name || S.profile?.full_name || '', phone: J.phone || '', office_access: J.consent, plan_id: J.plan_id || null };
    try {
      if (!S.session) {
        const { data, error } = await sb.auth.signUp({ email: J.email.trim(), password: J.password, options: { data: { full_name: J.full_name, pending_business: biz, terms_version: window.ShrikiLegal.VERSION, terms_accepted_at: new Date().toISOString() }, emailRedirectTo: location.origin + location.pathname } });
        if (error) throw /not authorized|rate limit|sending/i.test(error.message) ? new Error('לא הצלחנו לשלוח מייל אישור כרגע. נסו שוב מאוחר יותר או פנו למשרד') : error;
        // an address that already has an account gets no email; the server signals it with an empty identities list
        if (!data.session && data.user?.identities?.length === 0) { J.step = 'exists'; J.password = ''; return pageJoin(); }
        if (!data.session) { J.step = 'mail'; J.password = ''; return pageJoin(); }
        S.session = data.session;
      }
      const next = await registerBusiness(biz);
      J = { step: 1, consent: true };
      await loadMe(); toast('החשבון נפתח'); go(next);
    } catch (e) { done.disabled = false; fail(e); }
  };
}

/* =====================================================================
   BUSINESS (client)
   ===================================================================== */
async function bizHome() {
  const c = S.client, s = S.settings, y = new Date().getFullYear(), ym = today().slice(0, 7);
  const [docs, exps] = await Promise.all([loadDocs(c.id, y), loadExpenses(c.id)]);
  const mDocs = docs.filter(d => d.doc_date.startsWith(ym) && d.status === 'issued');
  const open = docs.filter(d => ['invoice', 'payment_request'].includes(d.doc_type) && d.status === 'issued');
  const openSum = open.reduce((a, d) => a + Math.max(0, remaining(d, docs)), 0);
  const mExp = exps.filter(x => x.exp_date.startsWith(ym)), pend = exps.filter(x => x.status === 'pending').length;
  const byM = Array(12).fill(0); docs.filter(d => d.status === 'issued' && d.doc_type !== 'quote').forEach(d => byM[+d.doc_date.slice(5, 7) - 1] += sign(d.doc_type) * +d.total);
  const mx = Math.max(1, ...byM);
  const miss = docs.filter(d => needAlloc(d, s));
  frame();
  view(crumb(s.legal_name || c.business_name, `${esc(ENT[s.entity_type])} · ${esc(s.tax_id || '')}`) +
    pillsRow(allowed(s.entity_type).map(t => [DT[t], '#/biz/new?type=' + t]).concat([['לקוח/ה', '#/biz/customers?new=1'], ['העלאת הוצאה', '#/biz/expenses']])) +
    `<form id="hs" role="search" class="row" style="margin-bottom:18px;flex-wrap:nowrap"><input name="q" type="search" placeholder="חיפוש חשבונית" aria-label="חיפוש חשבונית" style="font-size:17px;padding:13px 14px;flex:1"><button class="btn">חיפוש</button></form>` +
    `<div class="k4" style="margin-bottom:22px"><div class="card kpi"><small>מסמכים שהפקתי החודש</small><b>${mDocs.length}</b></div><div class="card kpi"><small>סכום המסמכים החודש</small><b>${money(mDocs.filter(d => d.doc_type !== 'quote').reduce((a, d) => a + sign(d.doc_type) * +d.total, 0))}</b><em>כולל מע"מ</em></div><div class="card kpi"><small>יתרות פתוחות מלקוחות</small><b>${money(openSum)}</b></div><div class="card kpi"><small>הוצאות שהעליתי החודש</small><b>${mExp.length}</b><em>${pend} ממתינות למשרד</em></div></div>
    <div class="sect"><h2>מודולים</h2></div>` +
    tiles([['docs', 'מסמכים', '#/biz/docs', 'חשבוניות וקבלות'], ['customers', 'לקוחות', '#/biz/customers'], ['income', 'הכנסות', '#/biz/docs'], ['expenses', 'הוצאות', '#/biz/expenses', null, pend || null], ['suppliers', 'ספקים', '#/biz/expenses'], ['office', 'המשרד שלי', '#/biz/office', c.office_access ? 'מחובר' : 'לא מחובר'], ['settings', 'הגדרות העסק', '#/biz/settings']]) +
    `<div class="two"><div class="card"><h2 style="margin-bottom:10px">מסמכים שהפקתי לפי חודש · ${y}</h2><div style="display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:6px;align-items:end;height:170px">${byM.map((v, i) => `<div title="${MONTHS[i]}: ${money(v)}" style="height:${Math.max(0, v) / mx * 100}%;background:var(--blue);border-radius:4px 4px 0 0;min-height:2px"></div>`).join('')}</div><div style="display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:6px;font-size:11px;color:var(--mut);text-align:center;margin-top:6px">${MONTHS.map(m => `<span>${m.slice(0, 3)}</span>`).join('')}</div></div>
    <div class="card"><h2 style="margin-bottom:12px">דורש טיפול</h2>${miss.map(d => `<div class="alert bad" style="cursor:pointer" data-href="#/biz/doc/${d.id}">${esc(DT[d.doc_type])} ${esc(d.number)} — חסר מספר הקצאה</div>`).join('')}${docs.filter(d => window.ShrikiDonations.missing(d, s)).map(d => `<div class="alert bad" style="cursor:pointer" data-href="#/biz/doc/${d.id}">${esc(DT[d.doc_type])} ${esc(d.number)} — טרם דווחה לרשות המסים</div>`).join('')}${pend ? `<div class="alert">${pend} הוצאות ממתינות לבדיקת המשרד</div>` : ''}${c.office_access ? `<div class="alert blue">הנהלת החשבונות והדיווחים מטופלים על ידי ${esc(CFG.officeName)}</div>` : `<div class="alert">המשרד לא מחובר לעסק. <a href="#/biz/office">לחיבור</a></div>`}${!miss.length && !pend ? '<div class="alert good">הכול מסודר</div>' : ''}</div></div>`);
}

/* ---- documents list (shared biz + office) ---- */
const docKey = v => String(v ?? '').toLowerCase().replace(/["'׳״,₪]/g, '');
const docText = d => docKey([d.number, DT[d.doc_type], d.customer?.name, d.customer?.tax_id, d.customer?.phone, d.customer?.email, fdate(d.doc_date), +d.total, (+d.total).toFixed(2), +d.net, d.allocation_number, d.notes, ...(d.lines || []).map(l => l.description), ...(d.payments || []).map(p => p.ref)].join(' | '));
let DOCS = null;
async function docsList(cid, s, base) {
  const docs = await loadDocs(cid, null); DOCS = { docs, s, base, n: 50, text: new Map(docs.map(d => [d.id, docText(d)])) };
  const p = S.params, y = new Date().getFullYear(), years = [...new Set([y, ...docs.map(d => +d.doc_date.slice(0, 4))])].sort((a, b) => b - a);
  const opt = (v, l, cur) => `<option value="${v}" ${String(cur || '') === String(v) ? 'selected' : ''}>${l}</option>`;
  return `<div class="row" style="margin-bottom:14px">${allowed(s.entity_type).slice(0, 3).map((t, i) => `<button class="btn ${i ? 'o' : ''}" data-href="${base}/new?type=${t}">+ ${DT[t]}</button>`).join('')}</div>
  <form id="df" role="search" style="margin-bottom:14px"><input name="q" type="search" autocomplete="off" placeholder="לקוח, מספר, סכום או תאריך" aria-label="חיפוש מסמך" value="${esc(p.q || '')}" style="font-size:17px;padding:13px 14px;width:100%"><div class="row" style="margin-top:10px"><select name="t" aria-label="סוג מסמך" style="width:auto">${opt('', 'כל הסוגים', p.t)}${allowed(s.entity_type).map(t => opt(t, DT[t], p.t)).join('')}</select><select name="year" aria-label="תקופה" style="width:auto">${opt('', 'כל התקופות', p.year)}${opt('month', 'החודש', p.year)}${years.map(x => opt(x, x, p.year)).join('')}</select><select name="st" aria-label="סטטוס" style="width:auto">${opt('', 'כל הסטטוסים', p.st)}${opt('open', 'לא שולמו', p.st)}${opt('cancelled', 'מבוטלים', p.st)}</select><button type="button" class="btn g" id="dfx">ייצוא לאקסל</button></div></form>
  <p class="note" id="dfn" role="status" style="margin:0 4px 8px"></p><div class="card" style="padding:6px 10px" id="dfl"></div>`;
}
function bindDocFilter() {
  const { docs, s, base, text } = DOCS, f = $('#df'); let list = [];
  const draw = () => {
    const words = docKey(f.q.value).split(/\s+/).filter(Boolean), y = f.year.value === 'month' ? today().slice(0, 7) : f.year.value;
    list = docs.filter(d => (!f.t.value || d.doc_type === f.t.value) && d.doc_date.startsWith(y) && words.every(w => text.get(d.id).includes(w))
      && (!f.st.value || (f.st.value === 'cancelled' ? d.status === 'cancelled' : ['invoice', 'payment_request'].includes(d.doc_type) && d.status === 'issued' && remaining(d, docs) > 0.009)));
    $('#dfn').textContent = docs.length ? (list.length === 1 ? 'נמצא מסמך אחד' : `נמצאו ${list.length} מסמכים`) + (list.length < docs.length ? ` מתוך ${docs.length}` : '') : '';
    $('#dfx').disabled = !list.length;
    $('#dfl').innerHTML = list.length ? `<table class="stack"><thead><tr><th>מספר</th><th>סוג</th><th>תאריך</th><th>לקוח</th><th class="n">סכום</th><th>סטטוס</th></tr></thead><tbody>${list.slice(0, DOCS.n).map(d => { const st = docStatus(d, docs); return `<tr class="click" data-href="${base}/doc/${d.id}"><td data-l="מספר"><b>${esc(d.number)}</b></td><td data-l="סוג">${esc(DT[d.doc_type])}</td><td data-l="תאריך">${fdate(d.doc_date)}</td><td data-l="לקוח">${esc(d.customer?.name)}${needAlloc(d, s) ? ' <span class="tag bad">חסר מס׳ הקצאה</span>' : ''}</td><td class="n" data-l="סכום">${money(d.total)}</td><td data-l="סטטוס"><span class="tag ${st[1]}">${esc(st[0])}</span></td></tr>`; }).join('')}</tbody></table>${list.length > DOCS.n ? '<div style="text-align:center;padding:10px"><button class="btn g" id="dfm">הצגת עוד</button></div>' : ''}` : `<div class="empty">${docs.length ? 'לא נמצאו מסמכים. נסו מילה אחרת או "כל התקופות".' : 'עדיין לא הפקת מסמכים.'}</div>`;
    const m = $('#dfm'); if (m) m.onclick = () => { DOCS.n += 100; draw(); };
    // keep the search in the address, so "back" from a document returns to the same results
    const qs = new URLSearchParams([...new FormData(f)].filter(([, v]) => v)).toString(); history.replaceState(null, '', `${base}/docs${qs ? '?' + qs : ''}`);
  };
  f.onsubmit = e => { e.preventDefault(); f.q.blur(); };
  f.oninput = () => { DOCS.n = 50; draw(); };
  $('#dfx').onclick = () => csv(`מסמכים-${today()}.csv`, [['מספר', 'סוג', 'תאריך', 'לקוח', 'מספר עוסק', 'לפני מע"מ', 'מע"מ', 'סה"כ', 'מספר הקצאה', 'סטטוס']].concat(list.map(d => [d.number, DT[d.doc_type], fdate(d.doc_date), d.customer?.name, d.customer?.tax_id, d.net, d.vat, d.total, d.allocation_number, docStatus(d, docs)[0]])));
  draw();
}
async function docEditor(cid, s, base, backTo) {
  const p = S.params;
  const [contacts, docs] = await Promise.all([loadContacts(cid, 'customer'), loadDocs(cid, null)]);
  const types = allowed(s.entity_type);
  let ed = { doc_type: types.includes(p.type) ? p.type : types[0], doc_date: today(), due_date: '', contact_id: '', customer: { name: '', tax_id: '', address: '', email: '', phone: '', is_vat_dealer: false }, lines: [{ description: '', unit: 'יחידה', qty: 1, price: 0 }], discount: 0, vat_mode: 'excl', payments: [{ method: 'transfer', amount: 0, date: today(), ref: '' }], allocation_number: '', notes: '', linked_doc_id: '', saveContact: true, payAuto: true };
  const src = p.from ? docs.find(d => d.id === p.from) : null;
  if (src) {
    Object.assign(ed, { contact_id: src.contact_id || '', customer: { ...src.customer }, lines: src.lines?.length ? JSON.parse(JSON.stringify(src.lines)) : ed.lines, discount: +src.discount || 0, vat_mode: src.vat_mode === 'exempt' ? 'excl' : src.vat_mode, linked_doc_id: p.dup ? '' : src.id, saveContact: false });
    if (ed.doc_type === 'receipt' && isDealer(s)) { ed.payments[0].amount = Math.max(0, remaining(src, docs)); ed.payAuto = false; }
  }
  if (['invoice', 'payment_request'].includes(ed.doc_type)) ed.due_date = addDays(today(), 30);
  if (ed.doc_type === 'quote') ed.due_date = addDays(today(), 14);
  const logo = await signed(s.logo_path);
  const draw = () => {
    const t = ed.doc_type, dealer = isDealer(s), noLines = t === 'receipt' && dealer;
    const linkables = docs.filter(d => d.status === 'issued' && ((t === 'receipt' && ['invoice', 'payment_request'].includes(d.doc_type) && remaining(d, docs) > 0.009) || (t === 'credit' && ['invoice', 'invoice_receipt'].includes(d.doc_type)) || (['invoice_receipt', 'invoice'].includes(t) && ['quote', 'payment_request'].includes(d.doc_type)) || (t === 'payment_request' && d.doc_type === 'quote')));
    view(crumb(`${DT[t]} חדשה`, 'ממלאים מימין ורואים את המסמך משמאל. המספר נקבע אוטומטית בהפקה.', backTo) + `<div class="ed"><div class="card">
     <div class="fg"><label class="f">סוג מסמך<select id="e_type">${types.map(x => `<option value="${x}" ${x === t ? 'selected' : ''}>${DT[x]}</option>`).join('')}</select></label><label class="f">תאריך<input type="date" data-e="doc_date" value="${esc(ed.doc_date)}"></label>${['invoice', 'payment_request', 'quote'].includes(t) ? `<label class="f">${t === 'quote' ? 'בתוקף עד' : 'תאריך לתשלום'}<input type="date" data-e="due_date" value="${esc(ed.due_date)}"></label>` : ''}</div>
     <div class="sec"><h3>${t === 'donation' ? 'פרטי התורם' : 'פרטי הלקוח'}</h3><div class="fg"><label class="f">בחירה מהרשימה<select id="e_contact"><option value="">— לקוח חדש / מזדמן —</option>${contacts.map(c => `<option value="${c.id}" ${ed.contact_id === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
     <label class="f">שם<input data-c="name" value="${esc(ed.customer.name)}"></label><label class="f">${t === 'donation' ? 'ת.ז / ח.פ' : 'מס׳ עוסק / ח.פ'}<input data-c="tax_id" value="${esc(ed.customer.tax_id)}" inputmode="numeric"></label><label class="f">כתובת<input data-c="address" value="${esc(ed.customer.address)}"></label><label class="f">דוא"ל<input type="email" data-c="email" value="${esc(ed.customer.email)}"></label><label class="f">טלפון / וואטסאפ<input type="tel" data-c="phone" value="${esc(ed.customer.phone)}"></label></div>
     ${dealer && t !== 'donation' ? `<label class="chk" style="margin-top:10px"><input type="checkbox" id="e_dealer" ${ed.customer.is_vat_dealer ? 'checked' : ''}> הלקוח עוסק מורשה / חברה (רלוונטי למספר הקצאה)</label>` : ''}${!ed.contact_id ? `<label class="chk" style="margin-top:6px"><input type="checkbox" id="e_save" ${ed.saveContact ? 'checked' : ''}> שמירה ברשימת הלקוחות</label>` : ''}</div>
     ${linkables.length ? `<div class="sec"><label class="f">${t === 'receipt' ? 'קבלה עבור מסמך' : t === 'credit' ? 'זיכוי עבור חשבונית' : 'מבוסס על מסמך'}<select id="e_link"><option value="">— ללא —</option>${linkables.map(d => `<option value="${d.id}" ${ed.linked_doc_id === d.id ? 'selected' : ''}>${esc(DT[d.doc_type])} ${esc(d.number)} · ${esc(d.customer?.name)} · ${money(t === 'receipt' ? remaining(d, docs) : d.total)}</option>`).join('')}</select></label></div>` : ''}
     ${noLines ? '' : `<div class="sec"><h3>פריטים</h3><table class="lines"><thead><tr><th>תיאור</th><th style="width:92px">יחידה</th><th style="width:84px">כמות</th><th style="width:110px">מחיר</th><th style="width:40px"></th></tr></thead><tbody>${ed.lines.map((l, i) => `<tr><td><input data-l="${i}" data-k="description" value="${esc(l.description)}" placeholder="תיאור השירות / המוצר"></td><td><input data-l="${i}" data-k="unit" list="e_units" value="${esc(l.unit || 'יחידה')}" aria-label="יחידת מידה"></td><td><input type="number" step="any" data-l="${i}" data-k="qty" value="${esc(l.qty)}"></td><td><input type="number" step="any" data-l="${i}" data-k="price" value="${esc(l.price)}"></td><td><button class="x" style="width:34px;height:34px" data-rmline="${i}" aria-label="מחיקת שורה">×</button></td></tr>`).join('')}</tbody></table><datalist id="e_units">${['יחידה', 'שעה', 'יום', 'חודש', 'ק"ג', 'מטר', 'מ"ר', 'ליטר', 'נסיעה'].map(u => `<option value="${esc(u)}"></option>`).join('')}</datalist>
     <div class="row" style="margin-top:8px;justify-content:space-between"><button class="btn g s" id="e_add">+ שורה</button><div class="row">${dealer && t !== 'donation' ? `<select id="e_vm" style="width:auto"><option value="excl" ${ed.vat_mode === 'excl' ? 'selected' : ''}>מחירים לפני מע"מ</option><option value="incl" ${ed.vat_mode === 'incl' ? 'selected' : ''}>מחירים כוללים מע"מ</option><option value="exempt" ${ed.vat_mode === 'exempt' ? 'selected' : ''}>פטור / שיעור אפס</option></select>` : ''}<label class="f" style="flex-direction:row;align-items:center">הנחה ₪<input type="number" step="any" data-e="discount" value="${esc(ed.discount)}" style="width:100px"></label></div></div><div class="sum" id="e_sum"></div></div>`}
     ${hasPays(t) ? `<div class="sec"><h3>תקבולים</h3>${ed.payments.map((pm, i) => `<div class="fg" style="margin-bottom:8px;grid-template-columns:repeat(auto-fit,minmax(110px,1fr))"><select data-p="${i}" data-k="method">${Object.entries(PM).map(([k, v]) => `<option value="${k}" ${pm.method === k ? 'selected' : ''}>${v}</option>`).join('')}</select><input type="number" step="any" data-p="${i}" data-k="amount" value="${esc(pm.amount)}" aria-label="סכום"><input type="date" data-p="${i}" data-k="date" value="${esc(pm.date)}" aria-label="תאריך"><input data-p="${i}" data-k="ref" value="${esc(pm.ref)}" placeholder="${pm.method === 'check' ? 'מספר צ׳ק' : 'אסמכתא'}">${pm.method === 'check' ? [['bank', 'בנק'], ['branch', 'סניף'], ['account', 'חשבון']].map(([k, n]) => `<input data-p="${i}" data-k="${k}" value="${esc(pm[k])}" inputmode="numeric" placeholder="${n}" aria-label="${n}">`).join('') : ''}${i ? `<button class="btn g s" data-rmpay="${i}">הסרה</button>` : ''}</div>`).join('')}<button class="btn g s" id="e_addpay">+ אמצעי תשלום</button><div class="sum" id="e_paysum"></div></div>` : ''}
     ${dealer && ['invoice', 'invoice_receipt'].includes(t) ? `<div class="sec"><label class="f">מספר הקצאה<input data-e="allocation_number" value="${esc(ed.allocation_number)}" inputmode="numeric" placeholder="נדרש מעל ₪${esc(s.alloc_min)} לפני מע״מ ללקוח עוסק מורשה"></label><p class="note"><a href="https://www.gov.il/he/service/request-assignment-number-for-tax-invoice" target="_blank" rel="noopener">קבלת מספר הקצאה באתר רשות המסים</a> · אפשר להוסיף גם אחרי ההפקה.</p></div>` : ''}
     <div class="sec"><label class="f">הערות במסמך<textarea data-e="notes">${esc(ed.notes)}</textarea></label></div>
     <div class="row" style="margin-top:16px"><button class="btn" id="e_issue">הפקת ${DT[t]}</button><button class="btn g" data-href="${backTo}">ביטול</button></div><p class="note">לאחר ההפקה לא ניתן לערוך את המסמך. תיקון נעשה בחשבונית זיכוי.</p></div>
     <div class="pv" id="e_pv"></div></div>`);
    bind(); live();
  };
  const live = () => {
    const c = calc(ed, s);
    if (ed.payAuto && ed.payments.length === 1 && hasPays(ed.doc_type) && !(ed.doc_type === 'receipt' && isDealer(s))) { ed.payments[0].amount = c.total; const i = document.querySelector('[data-p="0"][data-k="amount"]'); if (i && document.activeElement !== i) i.value = c.total; }
    const sm = $('#e_sum'); if (sm) sm.innerHTML = `${c.vat ? `<span>לפני מע"מ ${money(c.net)} · מע"מ ${money(c.vat)}</span>` : ''}<b>${money(c.total)}</b>`;
    const ps = $('#e_paysum'); if (ps) { const diff = r2(c.paid - c.total); ps.innerHTML = `<span>סה"כ תקבולים: <b style="font-size:16px">${money(c.paid)}</b></span>${!(ed.doc_type === 'receipt' && isDealer(s)) && Math.abs(diff) > 0.009 ? `<span class="tag warn">הפרש: ${money(diff)}</span>` : ''}`; }
    $('#e_pv').innerHTML = paper({ ...ed, ...c, vat_rate: s.vat_rate, number: null, status: 'issued', mark: 'טיוטה' }, s, logo, docs);
  };
  const bind = () => {
    $('#e_type').onchange = e => { ed.doc_type = e.target.value; ed.linked_doc_id = ''; if (['invoice', 'payment_request'].includes(ed.doc_type) && !ed.due_date) ed.due_date = addDays(today(), 30); draw(); };
    $('#e_contact').onchange = e => { ed.contact_id = e.target.value; const c = contacts.find(x => x.id === ed.contact_id); ed.customer = c ? { name: c.name, tax_id: c.tax_id, address: c.address, email: c.email, phone: c.phone, is_vat_dealer: !!c.is_vat_dealer } : { name: '', tax_id: '', address: '', email: '', phone: '', is_vat_dealer: false }; draw(); };
    const lk = $('#e_link'); if (lk) lk.onchange = e => { ed.linked_doc_id = e.target.value; const d = docs.find(x => x.id === ed.linked_doc_id); if (d) { ed.customer = { ...d.customer }; ed.contact_id = d.contact_id || ''; if (ed.doc_type === 'receipt' && isDealer(s)) { ed.payments = [{ method: 'transfer', amount: remaining(d, docs), date: today(), ref: '' }]; ed.payAuto = false; } else { ed.lines = JSON.parse(JSON.stringify(d.lines || [])); ed.discount = +d.discount || 0; if (d.vat_mode !== 'exempt') ed.vat_mode = d.vat_mode; } } draw(); };
    const dl = $('#e_dealer'); if (dl) dl.onchange = e => { ed.customer.is_vat_dealer = e.target.checked; live(); };
    const sv = $('#e_save'); if (sv) sv.onchange = e => { ed.saveContact = e.target.checked; };
    const vm = $('#e_vm'); if (vm) vm.onchange = e => { ed.vat_mode = e.target.value; live(); };
    const ad = $('#e_add'); if (ad) ad.onclick = () => { ed.lines.push({ description: '', unit: 'יחידה', qty: 1, price: 0 }); draw(); };
    const ap = $('#e_addpay'); if (ap) ap.onclick = () => { ed.payAuto = false; const c = calc(ed, s); ed.payments.push({ method: 'cash', amount: Math.max(0, r2(c.total - c.paid)), date: ed.doc_date, ref: '' }); draw(); };
    document.querySelectorAll('[data-rmline]').forEach(b => b.onclick = () => { ed.lines.splice(+b.dataset.rmline, 1); if (!ed.lines.length) ed.lines.push({ description: '', unit: 'יחידה', qty: 1, price: 0 }); draw(); });
    document.querySelectorAll('[data-rmpay]').forEach(b => b.onclick = () => { ed.payments.splice(+b.dataset.rmpay, 1); draw(); });
    $('#view').oninput = e => {
      const t = e.target;
      if (t.dataset.e) { ed[t.dataset.e] = t.type === 'number' ? +t.value : t.value; live(); }
      else if (t.dataset.c) { ed.customer[t.dataset.c] = t.value; live(); }
      else if (t.dataset.l != null) { ed.lines[+t.dataset.l][t.dataset.k] = ['description', 'unit'].includes(t.dataset.k) ? t.value : +t.value; live(); }
      else if (t.dataset.p != null) { if (t.dataset.k === 'amount') ed.payAuto = false; ed.payments[+t.dataset.p][t.dataset.k] = t.dataset.k === 'amount' ? +t.value : t.value; live(); }
    };
    $('#view').onchange = e => { const t = e.target; if (t.dataset.p != null && t.tagName === 'SELECT') { ed.payments[+t.dataset.p].method = t.value; draw(); } };
    $('#e_issue').onclick = async () => {
      const c = calc(ed, s), t = ed.doc_type;
      if (!ed.customer.name.trim()) return toast('יש להזין שם לקוח', true);
      if (!(t === 'receipt' && isDealer(s)) && !ed.lines.some(l => l.description.trim() && +l.qty && +l.price)) return toast('יש להזין לפחות שורה אחת עם תיאור, כמות ומחיר', true);
      if (c.total <= 0) return toast('סכום המסמך חייב להיות חיובי', true);
      if (hasPays(t) && ed.payments.some(p => +p.amount && p.method === 'check' && ![p.bank, p.branch, p.account, p.ref].every(v => /^\d+$/.test(String(v || '').trim())))) return toast('בתשלום בצ׳ק יש למלא בנק, סניף, חשבון ומספר צ׳ק, בספרות בלבד', true);
      const donErr = window.ShrikiDonations.validate(ed, s, ed.payments || []); if (donErr) return toast(donErr, true);
      if (!await confirmBox('הפקת ' + DT[t], `להפיק ${DT[t]} על סך ${money(c.total)} ל${ed.customer.name}? לאחר ההפקה לא ניתן לערוך את המסמך.`, 'הפקה')) return;
      try {
        let contactId = ed.contact_id || null;
        if (!contactId && ed.saveContact) { const nc = await q(sb.from('acc_contacts').insert({ client_id: cid, kind: 'customer', name: ed.customer.name.trim(), tax_id: ed.customer.tax_id || '', address: ed.customer.address || '', email: ed.customer.email || '', phone: ed.customer.phone || '', is_vat_dealer: !!ed.customer.is_vat_dealer }).select().single()); contactId = nc.id; }
        const row = { client_id: cid, doc_type: t, doc_date: ed.doc_date, due_date: ['invoice', 'payment_request', 'quote'].includes(t) && ed.due_date ? ed.due_date : null, contact_id: contactId, customer: ed.customer, lines: (t === 'receipt' && isDealer(s)) ? [] : ed.lines.filter(l => l.description.trim() || +l.price).map(l => ({ description: l.description.trim(), unit: String(l.unit || '').trim() || 'יחידה', qty: +l.qty || 0, price: +l.price || 0 })), discount: +ed.discount || 0, vat_mode: isDealer(s) ? ed.vat_mode : 'exempt', payments: hasPays(t) ? ed.payments.filter(pm => +pm.amount).map(pm => ({ method: pm.method, amount: r2(pm.amount), date: pm.date || ed.doc_date, ref: String(pm.ref || '').trim(), ...(pm.method === 'check' ? { bank: pm.bank.trim(), branch: pm.branch.trim(), account: pm.account.trim() } : {}) })) : [], allocation_number: (ed.allocation_number || '').trim(), notes: ed.notes || '', linked_doc_id: ed.linked_doc_id || null };
        const d = await q(sb.from('acc_documents').insert(row).select().single());
        toast(`${DT[t]} ${d.number} הופקה`);
        if (window.ShrikiDonations.required(d, s)) await window.ShrikiDonations.report(d.id, true);
        go(`${base}/doc/${d.id}`);
      } catch (e) { fail(e); }
    };
  };
  draw();
}

/* ---- document view (shared) ---- */
async function docView(cid, s, base, id, backTo) {
  const docs = await loadDocs(cid, null), d = docs.find(x => x.id === id);
  if (!d) return view(crumb('המסמך לא נמצא', '', backTo));
  const own = d.issuer ? { ...s, ...d.issuer } : s, logo = await signed(own.logo_path), st = docStatus(d, docs), open = ['invoice', 'payment_request'].includes(d.doc_type) && remaining(d, docs) > 0.009 && d.status === 'issued';
  const ph = String(d.customer?.phone || '').replace(/\D/g, ''); const wa = ph ? (ph.startsWith('0') ? '972' + ph.slice(1) : ph) : '';
  const txt = `שלום ${d.customer?.name || ''},\nמצורף/ת ${DT[d.doc_type]} מס׳ ${d.number} מאת ${s.legal_name} על סך ${money(d.total)}.\nתודה!`;
  const types = allowed(s.entity_type);
  view(crumb(`${DT[d.doc_type]} ${d.number}`, `<span class="tag ${st[1]}">${esc(st[0])}</span>`, backTo) + `<div class="row noprint" style="margin-bottom:14px">
   <button class="btn" id="v_print">${d.original_printed_at || d.status === 'cancelled' ? 'הדפסת העתק / PDF' : 'הדפסת מקור / PDF'}</button>${wa ? `<a class="btn o" href="https://wa.me/${wa}?text=${encodeURIComponent(txt)}" target="_blank" rel="noopener">וואטסאפ</a>` : ''}${d.customer?.email ? `<a class="btn g" href="mailto:${esc(d.customer.email)}?subject=${encodeURIComponent(DT[d.doc_type] + ' ' + d.number)}&body=${encodeURIComponent(txt)}">מייל</a>` : ''}
   ${['invoice', 'invoice_receipt'].includes(d.doc_type) && isDealer(s) && d.status === 'issued' ? `<button class="btn ${needAlloc(d, s) ? 'r' : 'g'}" id="v_alloc">${d.allocation_number ? 'עדכון' : 'הוספת'} מספר הקצאה</button>` : ''}
   ${open && types.includes('receipt') ? `<button class="btn g" data-href="${base}/new?type=${d.doc_type === 'payment_request' && isDealer(s) ? 'invoice_receipt' : 'receipt'}&from=${d.id}">${d.doc_type === 'payment_request' && isDealer(s) ? 'הפקת חשבונית מס/קבלה' : 'הפקת קבלה'}</button>` : ''}
   ${d.doc_type === 'quote' && d.status === 'issued' ? `<button class="btn g" data-href="${base}/new?type=payment_request&from=${d.id}">המרה לחשבון עסקה</button>${isDealer(s) ? `<button class="btn g" data-href="${base}/new?type=invoice_receipt&from=${d.id}">המרה לחשבונית מס/קבלה</button>` : ''}` : ''}
   ${isDealer(s) && ['invoice', 'invoice_receipt'].includes(d.doc_type) && d.status === 'issued' ? `<button class="btn g" data-href="${base}/new?type=credit&from=${d.id}">חשבונית זיכוי</button>` : ''}
   ${d.doc_type === 'donation' && d.status === 'issued' ? '<button class="btn r" id="v_dcancel">ביטול / החזר תרומה</button>' : ''}${d.doc_type === 'donation_cancel' ? '' : `<button class="btn g" data-href="${base}/new?type=${d.doc_type}&from=${d.id}&dup=1">שכפול</button>`}${['quote', 'payment_request'].includes(d.doc_type) && d.status === 'issued' ? '<button class="btn r" id="v_cancel">ביטול מסמך</button>' : ''}</div>
   ${window.ShrikiDonations.viewBox(d, s)}${!wa ? '<p class="note noprint" style="margin-top:-6px">לשליחה בוואטסאפ הוסיפו טלפון בפרטי הלקוח.</p>' : ''}<div class="pv">${paper(d, own, logo, docs)}</div>`);
  $('#v_print').onclick = async () => {
    if (d.status === 'cancelled') return window.print();
    if (!d.original_printed_at && !await confirmBox('הדפסת מקור', 'המקור מודפס פעם אחת בלבד. אחרי הפעם הזאת כל הדפסה תסומן "העתק". להמשיך?', 'הדפסת מקור')) return;
    try {
      const orig = await q(sb.rpc('acc_doc_print', { p_id: d.id })) === 'original'; d.original_printed_at ||= new Date().toISOString();
      $('.pv').innerHTML = paper({ ...d, mark: orig ? 'מקור' : 'העתק' }, own, logo, docs);
      const img = $('.pv img'); if (img) await img.decode().catch(() => { });
      window.addEventListener('afterprint', () => { const pv = $('.pv'); if (pv) pv.innerHTML = paper(d, own, logo, docs); $('#v_print')?.replaceChildren('הדפסת העתק / PDF'); }, { once: true });
      window.print();
    } catch (e) { fail(e); }
  };
  window.ShrikiDonations.bindView(d);
  const dc = $('#v_dcancel'); if (dc) dc.onclick = () => window.ShrikiDonations.cancelForm(d, docs, s, id => go(`${base}/doc/${id}`));
  const al = $('#v_alloc'); if (al) al.onclick = () => {
    openModal(`<div class="sh"><h2>מספר הקצאה · ${esc(DT[d.doc_type])} ${esc(d.number)}</h2><button class="x" id="mx" aria-label="סגירה">×</button></div><form id="af"><label class="f">מספר הקצאה<input name="a" value="${esc(d.allocation_number)}" inputmode="numeric" required></label><p class="note"><a href="https://www.gov.il/he/service/request-assignment-number-for-tax-invoice" target="_blank" rel="noopener">בקשת מספר הקצאה באתר רשות המסים</a></p><button class="btn">שמירה</button></form>`);
    $('#mx').onclick = closeModal;
    $('#af').onsubmit = async e => { e.preventDefault(); try { await q(sb.from('acc_documents').update({ allocation_number: String(new FormData(e.target).get('a')).trim() }).eq('id', d.id)); closeModal(); toast('נשמר'); route(); } catch (er) { fail(er); } };
  };
  const cn = $('#v_cancel'); if (cn) cn.onclick = async () => { if (!await confirmBox('ביטול מסמך', `לבטל את ${DT[d.doc_type]} ${d.number}? המסמך יישאר ברשימה כמבוטל.`, 'ביטול המסמך')) return; try { await q(sb.from('acc_documents').update({ status: 'cancelled' }).eq('id', d.id)); toast('המסמך בוטל'); route(); } catch (e) { fail(e); } };
}

/* ---- customers ---- */
async function customersPage(cid, back) {
  const [list, docs] = await Promise.all([loadContacts(cid, 'customer'), loadDocs(cid, null)]);
  const bal = c => docs.filter(d => d.contact_id === c.id && ['invoice', 'payment_request'].includes(d.doc_type) && d.status === 'issued').reduce((a, d) => a + Math.max(0, remaining(d, docs)), 0);
  view(crumb('לקוחות', 'כרטיסי הלקוחות שלך ויתרות פתוחות', back) + `<div class="row" style="margin-bottom:14px"><button class="btn" id="c_new">+ לקוח חדש</button></div><div class="card" style="padding:6px 10px">${list.length ? `<table class="stack"><thead><tr><th>שם</th><th>מס׳ עוסק</th><th>טלפון</th><th>דוא"ל</th><th class="n">יתרה פתוחה</th></tr></thead><tbody>${list.map(c => `<tr class="click" data-cid="${c.id}"><td><b>${esc(c.name)}</b>${c.is_vat_dealer ? ' <span class="tag mut">עוסק מורשה</span>' : ''}</td><td>${esc(c.tax_id)}</td><td>${esc(c.phone)}</td><td>${esc(c.email)}</td><td class="n">${money(bal(c))}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">עדיין אין לקוחות. לקוח נשמר גם אוטומטית בהפקת מסמך.</div>'}</div>`);
  const form = c => {
    openModal(`<div class="sh"><h2>${c ? 'עריכת לקוח' : 'לקוח חדש'}</h2><button class="x" id="mx" aria-label="סגירה">×</button></div><form id="cf"><div class="fg"><label class="f">שם<input name="name" required value="${esc(c?.name)}"></label><label class="f">מס׳ עוסק / ח.פ / ת.ז<input name="tax_id" value="${esc(c?.tax_id)}"></label><label class="f">טלפון<input name="phone" type="tel" value="${esc(c?.phone)}"></label><label class="f">דוא"ל<input name="email" type="email" value="${esc(c?.email)}"></label><label class="f" style="grid-column:1/-1">כתובת<input name="address" value="${esc(c?.address)}"></label></div><label class="chk" style="margin-top:12px"><input type="checkbox" name="is_vat_dealer" ${c?.is_vat_dealer ? 'checked' : ''}> עוסק מורשה / חברה</label><div class="row" style="margin-top:16px"><button class="btn">שמירה</button>${c ? '<button type="button" class="btn r" id="cdel">מחיקה</button>' : ''}</div></form>`);
    $('#mx').onclick = closeModal;
    $('#cf').onsubmit = async e => { e.preventDefault(); const f = new FormData(e.target); const row = { client_id: cid, kind: 'customer', name: String(f.get('name')).trim(), tax_id: f.get('tax_id'), phone: f.get('phone'), email: f.get('email'), address: f.get('address'), is_vat_dealer: f.get('is_vat_dealer') === 'on' }; try { c ? await q(sb.from('acc_contacts').update(row).eq('id', c.id)) : await q(sb.from('acc_contacts').insert(row)); closeModal(); toast('נשמר'); route(); } catch (er) { fail(er); } };
    const dl = $('#cdel'); if (dl) dl.onclick = async () => { if (docs.some(d => d.contact_id === c.id)) return toast('יש מסמכים על שם הלקוח — לא ניתן למחוק', true); try { await q(sb.from('acc_contacts').delete().eq('id', c.id)); closeModal(); route(); } catch (er) { fail(er); } };
  };
  $('#c_new').onclick = () => form(null);
  document.querySelectorAll('[data-cid]').forEach(r => r.onclick = () => form(list.find(c => c.id === r.dataset.cid)));
  if (S.params.new) form(null);
}

/* ---- expenses (client upload; office uses same form) ---- */
async function expenseForm(cid, s, x, after, asOffice) {
  const [cats, sups] = await Promise.all([loadCats(cid), loadContacts(cid, 'supplier')]);
  const fileUrl = x?.file_path ? await signed(x.file_path) : null;
  x = x || { exp_date: today(), supplier_name: '', category: '6990', total: '', vat_recognition_pct: 100, no_vat: false, ref_number: '', allocation_number: '', paid: true, pay_method: 'transfer', pay_date: '', notes: '' };
  const dealer = isDealer(s);
  openModal(`<div class="sh"><h2>${x.id ? 'פרטי הוצאה' : 'הוצאה חדשה'}</h2><button class="x" id="mx" aria-label="סגירה">×</button></div>
  ${fileUrl ? `<p><a href="${esc(fileUrl)}" target="_blank" rel="noopener">צפייה בקובץ שהועלה</a></p>` : ''}
  <form id="xf"><div class="fg"><label class="f">תאריך החשבונית<input type="date" name="exp_date" value="${esc(x.exp_date)}" required></label>
  <label class="f">ספק<input name="supplier_name" list="supl" value="${esc(x.supplier_name)}"><datalist id="supl">${sups.map(p => `<option value="${esc(p.name)}"></option>`).join('')}</datalist></label>
  <label class="f">סעיף הוצאה<select name="category">${cats.map(c => `<option value="${esc(c.code)}" ${x.category === c.code ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
  <label class="f">סכום כולל מע"מ<input type="number" step="any" name="total" value="${esc(x.total)}" required></label>
  ${dealer ? `<label class="f">הכרה במע"מ (%)<input type="number" step="any" name="vat_recognition_pct" value="${esc(x.vat_recognition_pct)}"></label>` : ''}
  <label class="f">מס׳ חשבונית ספק<input name="ref_number" value="${esc(x.ref_number)}"></label>${dealer ? `<label class="f">מספר הקצאה של הספק<input name="allocation_number" value="${esc(x.allocation_number)}"></label>` : ''}</div>
  ${dealer ? `<label class="chk" style="margin-top:10px"><input type="checkbox" name="no_vat" ${x.no_vat ? 'checked' : ''}> ללא מע"מ (ספק פטור, ביטוח, שכר, עמלות)</label>` : ''}
  <div class="fg" style="margin-top:10px"><label class="chk"><input type="checkbox" name="paid" ${x.paid ? 'checked' : ''}> שולם</label><label class="f">אמצעי תשלום<select name="pay_method">${Object.entries(PM).map(([k, v]) => `<option value="${k}" ${x.pay_method === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label><label class="f">תאריך תשלום (אם שונה)<input type="date" name="pay_date" value="${esc(x.pay_date || '')}"></label></div>
  <label class="f" style="margin-top:10px">הערות<input name="notes" value="${esc(x.notes)}"></label>
  ${asOffice ? `<label class="f" style="margin-top:10px">הערה ללקוח (בדחייה)<input name="review_note" value="${esc(x.review_note || '')}"></label>` : ''}
  ${x.id && x.vat_full != null ? `<p class="note">מע"מ בחשבונית ${money(x.vat_full)} · לקיזוז ${money(x.vat_deductible)} · הוצאה מוכרת ${money(x.cost)}</p>` : ''}
  <div class="row" style="margin-top:16px">${asOffice ? '<button class="btn ok" name="act" value="approve">שמירה ואישור</button><button class="btn r" name="act" value="reject">דחייה</button>' : '<button class="btn" name="act" value="save">שמירה</button>'}${x.id && x.status === 'pending' ? '<button type="button" class="btn g" id="xdel">מחיקה</button>' : ''}</div></form>`, true);
  $('#mx').onclick = closeModal;
  const fm = $('#xf');
  fm.category.onchange = () => { const c = cats.find(z => z.code === fm.category.value); if (c && fm.vat_recognition_pct) fm.vat_recognition_pct.value = c.vat_pct; if (c && fm.no_vat) fm.no_vat.checked = !!c.no_vat; };
  let act = 'save'; fm.querySelectorAll('button[name=act]').forEach(b => b.onclick = () => act = b.value);
  fm.onsubmit = async e => {
    e.preventDefault(); const f = new FormData(fm);
    const name = String(f.get('supplier_name') || '').trim();
    try {
      let sup = sups.find(p => p.name === name);
      if (!sup && name) sup = await q(sb.from('acc_contacts').insert({ client_id: cid, kind: 'supplier', name, no_vat: f.get('no_vat') === 'on' }).select().single());
      const row = { client_id: cid, exp_date: f.get('exp_date'), supplier_name: name, contact_id: sup?.id || null, category: f.get('category'), total: r2(f.get('total')), vat_recognition_pct: dealer ? +f.get('vat_recognition_pct') : 0, no_vat: f.get('no_vat') === 'on', ref_number: f.get('ref_number') || '', allocation_number: f.get('allocation_number') || '', paid: f.get('paid') === 'on', pay_method: f.get('pay_method'), pay_date: f.get('pay_date') || null, notes: f.get('notes') || '' };
      if (asOffice) { row.status = act === 'reject' ? 'rejected' : 'approved'; row.review_note = f.get('review_note') || ''; }
      if (!(row.total > 0)) return toast('יש להזין סכום', true);
      x.id ? await q(sb.from('acc_expenses').update(row).eq('id', x.id)) : await q(sb.from('acc_expenses').insert(row));
      closeModal(); toast(asOffice ? (act === 'reject' ? 'ההוצאה נדחתה' : 'ההוצאה אושרה ונרשמה בספרים') : 'נשמר'); after();
    } catch (er) { fail(er); }
  };
  const dl = $('#xdel'); if (dl) dl.onclick = async () => { if (!await confirmBox('מחיקת הוצאה', 'למחוק את ההוצאה?', 'מחיקה')) return; try { await q(sb.from('acc_expenses').delete().eq('id', x.id)); toast('נמחק'); after(); } catch (er) { fail(er); } };
}
async function uploadExpenses(cid, files) {
  let n = 0;
  for (const file of files) {
    if (file.size > 15 * 1024 * 1024) { toast(`${file.name}: קובץ גדול מ-15MB`, true); continue; }
    const safe = file.name.replace(/[^\w.\-]+/g, '_').slice(-80);
    const path = `${cid}/expenses/${uuid()}-${safe}`;
    const { error } = await sb.storage.from('acc-files').upload(path, file, { contentType: file.type || undefined });
    if (error) { fail(error); continue; }
    try { await q(sb.from('acc_expenses').insert({ client_id: cid, exp_date: today(), file_path: path, notes: file.name })); n++; } catch (e) { fail(e); }
  }
  if (n) toast(`הועלו ${n} קבצים. אפשר להשלים פרטים, או להשאיר למשרד`);
}
async function bizExpenses() {
  const c = S.client, s = S.settings, list = await loadExpenses(c.id), ym = today().slice(0, 7);
  const thumbs = await Promise.all(list.slice(0, 60).map(x => x.file_path && /\.(jpe?g|png|webp)$/i.test(x.file_path) ? signed(x.file_path) : null));
  const m = list.filter(x => x.exp_date.startsWith(ym));
  view(crumb('הוצאות', 'מצלמים קבלה או מעלים קובץ, והמשרד בודק ומאשר', '#/biz') + `<div class="drop" id="drop">${art('upload').replace('<svg', '<svg width="52" height="52"')}<b>צלמו קבלה או גררו קבצים לכאן</b><span style="color:var(--mut)">תמונה או PDF · אפשר כמה ביחד</span>
  <div class="row" style="justify-content:center;margin-top:14px"><label class="btn">צילום / בחירת קבצים<input type="file" id="xup" accept="image/*,application/pdf" capture="environment" multiple hidden></label><button class="btn o" id="xnew">הזנה ידנית</button></div></div>
  <div class="k4" style="margin:16px 0"><div class="card kpi"><small>הוצאות החודש</small><b>${money(m.reduce((a, x) => a + +x.total, 0))}</b></div>${isDealer(s) ? `<div class="card kpi"><small>מע"מ לקיזוז החודש, אחרי אישור</small><b>${money(m.filter(x => x.status === 'approved').reduce((a, x) => a + +x.vat_deductible, 0))}</b></div>` : ''}<div class="card kpi"><small>ממתינות לבדיקה</small><b>${list.filter(x => x.status === 'pending').length}</b></div></div>
  <div class="card" style="padding:6px 10px">${list.length ? `<table class="stack"><thead><tr><th></th><th>תאריך</th><th>ספק</th><th class="n">סכום</th><th>סטטוס</th></tr></thead><tbody>${list.map((x, i) => `<tr class="click" data-xid="${x.id}"><td>${thumbs[i] ? `<img class="thumb" src="${esc(thumbs[i])}" alt="">` : `<div class="thumb">${x.file_path ? 'קובץ' : '—'}</div>`}</td><td>${fdate(x.exp_date)}</td><td>${esc(x.supplier_name || x.notes || '—')}</td><td class="n">${+x.total ? money(x.total) : '—'}</td><td>${x.status === 'pending' ? '<span class="tag warn">ממתין לבדיקת המשרד</span>' : x.status === 'approved' ? '<span class="tag good">אושר</span>' : `<span class="tag bad">נדחה</span> <span class="note">${esc(x.review_note)}</span>`}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">עדיין לא הועלו הוצאות.</div>'}</div>`);
  $('#xup').onchange = async e => { const fs = [...e.target.files]; e.target.value = ''; if (fs.length) { await uploadExpenses(c.id, fs); route(); } };
  const drop = $('#drop'); drop.ondragover = e => { e.preventDefault(); }; drop.ondrop = async e => { e.preventDefault(); const fs = [...e.dataTransfer.files]; if (fs.length) { await uploadExpenses(c.id, fs); route(); } };
  $('#xnew').onclick = () => expenseForm(c.id, s, null, route);
  document.querySelectorAll('[data-xid]').forEach(r => r.onclick = () => { const x = list.find(z => z.id === r.dataset.xid); if (x.status !== 'pending') return toast('הוצאה שנבדקה על ידי המשרד אינה ניתנת לעריכה'); expenseForm(c.id, s, x, route); });
}
async function bizOffice() {
  const c = S.client;
  view(crumb('המשרד שלי', 'מי מטפל בהנהלת החשבונות שלך', '#/biz') + `<div class="card" style="max-width:720px"><div class="consent" style="margin-top:0"><div class="row"><div style="width:48px;height:48px">${art('office')}</div><div><b style="font-size:18px">${esc(CFG.officeName)}</b><div class="note" style="margin-top:2px"><span class="dot ${c.office_access ? '' : 'off'}"></span>${c.office_access ? 'מחובר' + (c.office_access_at ? ' מאז ' + fdate(c.office_access_at) : '') : 'לא מחובר'}</div></div></div>
  <p style="margin:12px 0 4px;font-weight:600">כשהמשרד מחובר, הוא יכול:</p><ul><li>לראות את המסמכים שהפקת ואת ההוצאות שהעלית</li><li>לבדוק ולאשר הוצאות ולנהל את הספרים</li><li>להכין עבורך דיווחי מע"מ, מקדמות, ניכויים וביטוח לאומי</li></ul>
  <label class="switch"><input type="checkbox" id="cons" ${c.office_access ? 'checked' : ''}> אני מאשר/ת למשרד ${esc(CFG.officeName)} גישה לנתוני העסק שלי</label><p class="note">אפשר לנתק בכל רגע. אחרי ניתוק המשרד לא רואה את הנתונים, והמסמכים שלך נשארים אצלך.</p></div></div>`);
  $('#cons').onchange = async e => {
    const g = e.target.checked;
    if (!g && !await confirmBox('ניתוק המשרד', 'המשרד לא יראה יותר את המסמכים וההוצאות שלך. להמשיך?', 'ניתוק')) { e.target.checked = true; return; }
    try { await q(sb.rpc('acc_set_office_access', { p_grant: g })); await loadMe(); toast(g ? 'המשרד חובר' : 'החיבור נותק'); route(); } catch (er) { fail(er); }
  };
}
async function settingsForm(cid, s, asOffice, back) {
  const logo = await signed(s.logo_path);
  const F = (k, l, t = 'text', x = '') => `<label class="f">${l}<input name="${k}" type="${t}" value="${esc(s[k] ?? '')}" ${x}></label>`;
  const ro = asOffice ? '' : 'disabled';
  view(crumb(asOffice ? 'פרטי מס ותיק' : 'הגדרות העסק', asOffice ? 'רק המשרד יכול לשנות את פרטי המס' : 'הפרטים שמופיעים על המסמכים שלך', back) + `<form id="sf"><div class="card"><h3 style="margin-bottom:12px">פרטי העסק על המסמכים</h3><div class="fg">${F('legal_name', 'שם העסק')}${F('address', 'כתובת')}${F('phone', 'טלפון', 'tel')}${F('email', 'דוא"ל', 'email')}${F('website', 'אתר')}</div>
  <div class="fg" style="margin-top:12px"><label class="f">פרטי בנק לתשלום<textarea name="bank_details">${esc(s.bank_details)}</textarea></label><label class="f">הערה קבועה בתחתית מסמך<textarea name="doc_footer">${esc(s.doc_footer)}</textarea></label></div>
  <div class="row" style="margin-top:12px">${logo ? `<img src="${esc(logo)}" alt="לוגו" style="max-height:56px;background:#fff;padding:4px;border-radius:8px;border:1px solid var(--line)">` : ''}<label class="btn o">${logo ? 'החלפת לוגו' : 'העלאת לוגו'}<input type="file" id="logo" accept="image/png,image/jpeg,image/webp" hidden></label></div></div>
  <div class="card" style="margin-top:14px"><h3 style="margin-bottom:12px">פרטי מס ${asOffice ? '' : '<span class="tag mut">מנוהל על ידי המשרד</span>'}</h3><div class="fg">
  <label class="f">סוג העסק<select name="entity_type" ${ro}>${Object.entries(ENT).map(([k, v]) => `<option value="${k}" ${s.entity_type === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>${F('tax_id', 'מספר עוסק / ח.פ', 'text', ro)}
  <label class="f">דיווח מע"מ<select name="vat_period" ${ro}><option value="bimonthly" ${s.vat_period === 'bimonthly' ? 'selected' : ''}>דו-חודשי</option><option value="monthly" ${s.vat_period === 'monthly' ? 'selected' : ''}>חודשי</option><option value="none" ${s.vat_period === 'none' ? 'selected' : ''}>ללא</option></select></label>
  ${F('vat_rate', 'שיעור מע"מ (%)', 'number', 'step="0.01" ' + ro)}
  <label class="f">הנהלת חשבונות<select name="bookkeeping" ${ro}><option value="single" ${s.bookkeeping === 'single' ? 'selected' : ''}>חד-צידית</option><option value="double" ${s.bookkeeping === 'double' ? 'selected' : ''}>כפולה</option></select></label>
  ${asOffice ? F('income_tax_adv_pct', 'מקדמות מס הכנסה (%)', 'number', 'step="0.1"') + F('ni_adv_monthly', 'מקדמת ביטוח לאומי לחודש (₪)', 'number') + F('withholding_file', 'תיק ניכויים') + `<label class="f">דיווח ניכויים<select name="withholding_period"><option value="none" ${s.withholding_period === 'none' ? 'selected' : ''}>אין עובדים</option><option value="monthly" ${s.withholding_period === 'monthly' ? 'selected' : ''}>חודשי</option><option value="bimonthly" ${s.withholding_period === 'bimonthly' ? 'selected' : ''}>דו-חודשי</option></select></label>` + F('alloc_min', 'סף מספר הקצאה (₪)', 'number') + F('patur_ceiling', 'תקרת עוסק פטור (₪)', 'number') + F('sec46_number', 'אישור סעיף 46 (עמותה)') + `<label class="chk"><input type="checkbox" name="client_can_issue" ${s.client_can_issue ? 'checked' : ''}> הלקוח רשאי להפיק מסמכים</label>` : ''}
  </div></div><div class="row" style="margin-top:14px"><button class="btn">שמירה</button></div></form>`);
  $('#logo').onchange = async e => { const f = e.target.files[0]; if (!f) return; if (f.size > 2 * 1024 * 1024) return toast('הלוגו גדול מדי (עד 2MB)', true); const path = `${cid}/logo/logo-${Date.now()}.${(f.name.split('.').pop() || 'png').toLowerCase()}`; const { error } = await sb.storage.from('acc-files').upload(path, f, { contentType: f.type }); if (error) return fail(error); try { await q(sb.from('acc_settings').update({ logo_path: path }).eq('client_id', cid)); toast('הלוגו נשמר'); route(); } catch (er) { fail(er); } };
  if (!asOffice) { $('#view main').insertAdjacentHTML('beforeend', '<div id="secbox"></div><div id="auditbox"></div>'); $('#secbox').insertAdjacentHTML('beforebegin', '<div id="backupbox"></div>'); window.ShrikiBackup.card('#backupbox', plansCtx(), cid); SEC.card('#secbox'); SEC.auditCard('#auditbox', cid); $('#view main').insertAdjacentHTML('beforeend', window.ShrikiLegal.footer()); }
  if (s.entity_type === 'amuta') { $('#view main').insertAdjacentHTML('beforeend', '<div id="itabox"></div>'); window.ShrikiDonations.card('#itabox', { clientId: cid, sec46: !!s.sec46_number }); }
  $('#sf').onsubmit = async e => {
    e.preventDefault(); const f = new FormData(e.target);
    const row = { legal_name: f.get('legal_name'), address: f.get('address'), phone: f.get('phone'), email: f.get('email'), website: f.get('website'), bank_details: f.get('bank_details'), doc_footer: f.get('doc_footer') };
    if (asOffice) Object.assign(row, { entity_type: f.get('entity_type'), tax_id: f.get('tax_id'), vat_period: f.get('vat_period'), vat_rate: +f.get('vat_rate'), bookkeeping: f.get('bookkeeping'), income_tax_adv_pct: +f.get('income_tax_adv_pct') || 0, ni_adv_monthly: +f.get('ni_adv_monthly') || 0, withholding_file: f.get('withholding_file') || '', withholding_period: f.get('withholding_period'), alloc_min: +f.get('alloc_min') || 5000, patur_ceiling: +f.get('patur_ceiling') || 122833, sec46_number: f.get('sec46_number') || '', client_can_issue: f.get('client_can_issue') === 'on' });
    try { await q(sb.from('acc_settings').update(row).eq('client_id', cid)); if (!asOffice) await loadMe(); toast('נשמר'); route(); } catch (er) { fail(er); }
  };
}

/* =====================================================================
   OFFICE
   ===================================================================== */
async function officeHome() {
  const y = new Date().getFullYear();
  const rows = (await q(sb.rpc('acc_office_overview', { p_year: y }))).filter(r => (r.client_status || 'active') === 'active');
  const soon = addDays(today(), 14);
  const due = await q(sb.rpc('acc_filings_board', { p_from: '2000-01-01', p_to: soon, p_kind: null }));
  const open = due.filter(f => ['open', 'prepared'].includes(f.status));
  const pend = rows.reduce((a, r) => a + +r.pending_expenses, 0), newc = rows.filter(r => r.new_connection).length, overdue = open.filter(f => f.overdue).length, miss = rows.reduce((a, r) => a + +r.missing_allocation, 0);
  const cnt = k => open.filter(f => f.kind === k).length || null;
  frame();
  view(crumb(CFG.officeName, 'לוח הבקרה של המשרד · הנהלת החשבונות של כל הלקוחות בשליטתך בלבד') +
    pillsRow([['יצירת תיק', '#/office/new'], ['יבוא תיקים', '#/office/import'], ['קליטת הוצאות', '#/office/review'], ['דיווח מע"מ', '#/office/filings?kind=vat'], ['הזמנת לקוח לפורטל', '#/office/invite']]) +
    `<div class="k4" style="margin-bottom:22px"><div class="card kpi"><small>תיקים פעילים</small><b>${rows.length}</b><em>${rows.filter(r => r.has_login).length} מחוברים לפורטל</em></div><div class="card kpi"><small>הוצאות לקליטה</small><b>${pend}</b></div><div class="card kpi"><small>דיווחים באיחור</small><b style="color:${overdue ? 'var(--bad)' : 'inherit'}">${overdue}</b></div><div class="card kpi"><small>דיווחים ב-14 הימים הקרובים</small><b>${open.length - overdue}</b></div></div>
    <div class="sect"><h2>מודולים</h2></div>` +
    tiles([['books', 'תיקי לקוחות', '#/office/files', rows.length + ' תיקים'], ['office', 'בקשות חיבור', '#/office/files', 'עסקים שאישרו גישה', newc || null], ['inbox', 'קליטת חומרים', '#/office/review', 'הוצאות לבדיקה', pend || null], ['vat', 'דיווחי מע"מ', '#/office/filings?kind=vat', null, cnt('vat')], ['advances', 'מקדמות מס הכנסה', '#/office/filings?kind=income_tax_advance', null, cnt('income_tax_advance')], ['payroll', 'שכר', '#/office/payroll', 'עובדים ותלושים'], ['payroll', 'ניכויים (102)', '#/office/filings?kind=withholding_102', null, cnt('withholding_102')], ['ni', 'ביטוח לאומי', '#/office/filings?kind=ni_advance', null, cnt('ni_advance')], ['annual', 'דוחות שנתיים', '#/office/filings?kind=annual_report'], ['reports', 'מעקב ביצוע', '#/office/filings', 'כל המועדים'], ['income', 'גביית שכר טרחה', '#/office/fees', 'חיובים ותשלומים'], ['advances', 'הוראות קבע', '#/office/standing', 'חיוב אשראי חודשי'], ['newfile', 'יצירת תיק', '#/office/new'], ['upload', 'יבוא תיקים', '#/office/import', 'מאקסל'], ['customers', 'הזמנת לקוחות', '#/office/invite', 'קישור הרשמה'], ['settings', 'הגדרות משרד', '#/office/settings']]) +
    (miss ? `<div class="banner" style="background:var(--badbg);color:var(--bad);border-color:#c2331b55">${miss} חשבוניות של לקוחות חסרות מספר הקצאה</div>` : '') +
    `<div class="banner">הלקוחות רואים רק הפקת מסמכים והעלאת הוצאות. הנהלת החשבונות, הדוחות והדיווחים זמינים רק לך.</div>`);
}
async function officeFiles() {
  const rows = await q(sb.rpc('acc_office_overview', { p_year: new Date().getFullYear() }));
  const p = S.params, st = CST[p.st] ? p.st : 'active', stOf = r => r.client_status || 'active';
  const list = rows.filter(r => stOf(r) === st && (!p.q || (r.business_name + ' ' + (r.contact_name || '')).includes(p.q)));
  const stTabs = `<div class="tabs noprint">${Object.entries(CST).map(([k, [l]]) => `<button data-href="#/office/files?st=${k}${p.q ? '&q=' + encodeURIComponent(p.q) : ''}" aria-selected="${st === k}">${l === 'פעיל' ? 'פעילים' : l === 'מוקפא' ? 'מוקפאים' : l} (${rows.filter(r => stOf(r) === k).length})</button>`).join('')}</div>`;
  const neu = rows.filter(r => r.new_connection);
  view(crumb('הנהלת חשבונות · תיקי לקוחות', 'לחיצה על תיק פותחת את כל המודולים שלו', '#/office') +
    `<form class="row" id="ff" style="margin-bottom:14px"><input name="q" placeholder="שם התיק" value="${esc(p.q || '')}" style="max-width:300px"><button class="btn g">חיפוש</button><span class="grow"></span><button type="button" class="btn" data-href="#/office/import">יבוא תיקים</button><button type="button" class="btn o" data-href="#/office/new">יצירת תיק</button></form>` + stTabs +
    (neu.length ? `<div class="card" style="margin-bottom:14px;border-color:#7c3aed66"><h3>בקשות חיבור חדשות <span class="tag vi">${neu.length}</span></h3><p class="note" style="margin-top:4px">עסקים שנרשמו להפקת חשבוניות ואישרו לך גישה</p><table class="stack" style="margin-top:8px"><thead><tr><th>עסק</th><th>סוג</th><th>איש קשר</th><th></th></tr></thead><tbody>${neu.map(r => `<tr><td><b>${esc(r.business_name)}</b></td><td>${esc(ENT[r.entity_type])}</td><td>${esc(r.contact_name)}</td><td><div class="row"><button class="btn s" data-accept="${r.client_id}">קבלה לתיק</button><button class="btn g s" data-href="#/office/file/${r.client_id}">צפייה</button></div></td></tr>`).join('')}</tbody></table></div>` : '') +
    `<div class="card" style="padding:6px 10px">${list.length ? `<div class="scroll"><table class="stack"><thead><tr><th>שם התיק</th><th>סוג</th><th>הנה"ח</th><th>פורטל</th><th class="n">הכנסות השנה</th><th>לבדיקה</th><th>הקצאה</th><th>דיווח הבא</th></tr></thead><tbody>${list.map(r => `<tr class="click" data-href="#/office/file/${r.client_id}"><td><b>${esc(r.business_name)}</b>${r.self_signup ? ' <span class="tag vi">נרשם בעצמו</span>' : ''}${stOf(r) !== 'active' ? ' ' + cstTag(stOf(r)) : ''}</td><td>${esc(ENT[r.entity_type])}</td><td>${r.bookkeeping === 'double' ? 'כפולה' : 'חד-צידית'}</td><td>${r.has_login ? '<span class="tag good">מחובר</span>' : '<span class="tag mut">לא מחובר</span>'}</td><td class="n">${money(r.revenue_ytd)}</td><td>${+r.pending_expenses ? `<span class="tag warn">${r.pending_expenses}</span>` : '—'}</td><td>${+r.missing_allocation ? `<span class="tag bad">חסר ${r.missing_allocation}</span>` : '—'}</td><td>${r.next_due ? `<span class="tag ${+r.overdue_filings ? 'bad' : ''}">${fdate(r.next_due)}</span>` : '—'}</td></tr>`).join('')}</tbody></table></div>` : (st === 'active' ? '<div class="empty">עדיין אין תיקים. אפשר ליצור תיק, לייבא מאקסל, או לשלוח ללקוחות קישור הרשמה.</div>' : `<div class="empty">אין תיקים ${st === 'paused' ? 'מוקפאים' : 'בארכיון'}.</div>`)}</div>`);
  $('#ff').onsubmit = e => { e.preventDefault(); const v = new FormData(e.target).get('q'); go('#/office/files' + '?st=' + st + (v ? '&q=' + encodeURIComponent(v) : '')); };
  document.querySelectorAll('[data-accept]').forEach(b => b.onclick = async e => { e.stopPropagation(); try { await q(sb.rpc('acc_accept_connection', { p_client: b.dataset.accept })); toast('התיק נקלט במשרד'); route(); } catch (er) { fail(er); } });
}
async function setClientStatus(c, st) {
  const name = c.business_name || c.full_name;
  const msg = st === 'paused' ? `להקפיא את התיק של ${name}? התיק לא יופיע ברשימת הפעילים, לא ייווצרו לו דיווחים חדשים ולא יחויב בשכר טרחה עד שיוחזר לפעיל.`
    : st === 'closed' ? `להעביר את התיק של ${name} לארכיון? התיק לא יופיע ברשימת הפעילים, לא ייווצרו לו דיווחים חדשים ולא יחויב בשכר טרחה. כל הנתונים נשמרים ואפשר להחזיר אותו לפעיל בכל עת.`
    : `להחזיר את התיק של ${name} לפעיל? החיובים והדיווחים יחזרו לפעול.`;
  if (!await confirmBox(st === 'active' ? 'החזרה לפעיל' : st === 'paused' ? 'הקפאת תיק' : 'העברה לארכיון', msg)) return;
  try {
    await q(sb.from('clients').update({ status: st }).eq('id', c.id));
    await q(sb.from('billing_clients').update({ status: st === 'active' ? 'active' : 'paused' }).eq('client_id', c.id).in('status', ['active', 'paused']));
    toast(st === 'active' ? 'התיק הוחזר לפעיל' : st === 'paused' ? 'התיק הוקפא' : 'התיק הועבר לארכיון'); route();
  } catch (er) { fail(er); }
}
document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-cst]'); if (b && S.fileClient) { e.stopPropagation(); setClientStatus(S.fileClient, b.dataset.cst); } });
const FILE_TABS = [['home', 'מודולים'], ['docs', 'הכנסות ומסמכים'], ['expenses', 'הוצאות'], ['ledger', 'יומן'], ['tb', 'מאזן בוחן'], ['pl', 'רווח והפסד'], ['vat', 'מע"מ ומקדמות'], ['payroll', 'שכר וניכויים'], ['filings', 'דיווחים'], ['open', 'מבנה אחיד'], ['tax', 'פרטי מס']];
async function officeFile(cid, tab) {
  const [c, s] = await Promise.all([loadClient(cid), loadSettings(cid)]);
  if (!c || !s) return view(crumb('התיק לא נמצא או שהלקוח לא אישר גישה', '', '#/office/files'));
  const base = `#/office/file/${cid}`, y = +(S.params.year || new Date().getFullYear());
  const head = crumb(s.legal_name || c.business_name, `${esc(ENT[s.entity_type])} · ${esc(s.tax_id || '')} · ${s.bookkeeping === 'double' ? 'הנהלה כפולה' : 'חד-צידית'} · ${c.user_id ? 'מחובר לפורטל' : 'לא מחובר לפורטל'}`, tab === 'home' ? '#/office/files' : base) +
    `<div class="row noprint" style="margin-bottom:12px;align-items:center;gap:8px"><span>סטטוס התיק:</span>${cstTag(c.status)}<span class="grow"></span><button class="btn o s" data-href="#/office/sign?new=${cid}">שליחת מסמך לחתימה</button><button class="btn g s" data-href="#/office/sign?f=all&c=${cid}">מסמכים חתומים</button>${Object.entries(CST).filter(([k]) => k !== (c.status || 'active')).map(([k]) => `<button class="btn ${k === 'active' ? '' : 'g'} s" data-cst="${k}">${k === 'active' ? 'החזרה לפעיל' : k === 'paused' ? 'הקפאת תיק' : 'העברה לארכיון'}</button>`).join('')}</div>` +
    `<div class="tabs noprint">${FILE_TABS.map(([k, n]) => `<button data-href="${base}/${k}" aria-selected="${tab === k}">${n}</button>`).join('')}</div>`;
  S.fileClient = c;
  if (tab === 'home') {
    const [pend, docs] = await Promise.all([loadExpenses(cid, 'pending'), loadDocs(cid, y)]);
    const miss = docs.filter(d => needAlloc(d, s)).length;
    return view(head + pillsRow(allowed(s.entity_type).slice(0, 4).map(t => [DT[t], `${base}/new?type=${t}`]).concat([['הוצאה', `${base}/expenses?new=1`], ['פקודת יומן', `${base}/ledger?new=1`]])) + `<div class="sect"><h2>מודולים</h2></div>` +
      tiles([['books', 'יומן והנהלת חשבונות', `${base}/ledger`], ['reports', 'מאזן בוחן', `${base}/tb`], ['income', 'הכנסות ומסמכים', `${base}/docs`, docs.length + ' השנה', miss || null], ['expenses', 'הוצאות', `${base}/expenses`, 'קליטה ואישור', pend.length || null], ['vat', 'מע"מ ומקדמות', `${base}/vat`], ['annual', 'רווח והפסד', `${base}/pl`], ['payroll', 'שכר וניכויים (102)', `${base}/payroll`], ['ni', 'דיווחים', `${base}/filings`], ['settings', 'פרטי מס ותיק', `${base}/tax`]]));
  }
  if (tab === 'docs') { view(head + await docsList(cid, s, base)); return bindDocFilter(base); }
  if (tab === 'expenses') {
    const list = await loadExpenses(cid);
    view(head + `<div class="row" style="margin-bottom:12px"><button class="btn" id="xnew">+ הוצאה</button><label class="btn o">העלאת קבצים<input type="file" id="xup" accept="image/*,application/pdf" multiple hidden></label></div><div class="card" style="padding:6px 10px">${list.length ? `<table class="stack"><thead><tr><th>תאריך</th><th>ספק</th><th>סעיף</th><th class="n">סכום</th><th class="n">מע"מ לקיזוז</th><th>סטטוס</th></tr></thead><tbody>${list.map(x => `<tr class="click" data-xid="${x.id}"><td>${fdate(x.exp_date)}</td><td>${esc(x.supplier_name || x.notes || '—')}</td><td>${esc(x.category)}</td><td class="n">${money(x.total)}</td><td class="n">${money(x.vat_deductible)}</td><td>${x.status === 'pending' ? '<span class="tag warn">לבדיקה</span>' : x.status === 'approved' ? '<span class="tag good">אושר</span>' : '<span class="tag bad">נדחה</span>'}${x.uploaded_by_role === 'client' ? ' <span class="tag mut">מהלקוח</span>' : ''}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">אין הוצאות.</div>'}</div>`);
    $('#xnew').onclick = () => expenseForm(cid, s, null, route, true);
    $('#xup').onchange = async e => { const fs = [...e.target.files]; e.target.value = ''; if (fs.length) { await uploadExpenses(cid, fs); route(); } };
    document.querySelectorAll('[data-xid]').forEach(r => r.onclick = () => expenseForm(cid, s, list.find(z => z.id === r.dataset.xid), route, true));
    if (S.params.new) expenseForm(cid, s, null, route, true);
    return;
  }
  if (tab === 'ledger') {
    const from = S.params.from || `${y}-01-01`, to = S.params.to || `${y}-12-31`;
    const [rows, accts, manual] = await Promise.all([loadAll(() => sb.rpc('acc_ledger', { p_client: cid, p_from: from, p_to: to }).order('entry_no').order('line_no')), q(sb.from('acc_accounts').select('code,name').or(`client_id.is.null,client_id.eq.${cid}`).order('code')), q(sb.from('acc_journal').select('*').eq('client_id', cid).is('voided_at', null).gte('entry_date', from).lte('entry_date', to).order('entry_date'))]);
    const acc = S.params.acc || '', shown = acc ? rows.filter(r => r.account === acc) : rows;
    const an = c => accts.find(a => a.code === c)?.name || c;
    let bal = 0;
    view(head + `<form class="row noprint" id="lf" style="margin-bottom:12px"><input type="date" name="from" value="${from}" style="width:auto"><input type="date" name="to" value="${to}" style="width:auto"><select name="acc" style="width:auto;max-width:280px"><option value="">כל החשבונות (יומן)</option>${accts.map(a => `<option value="${a.code}" ${a.code === acc ? 'selected' : ''}>${a.code} · ${esc(a.name)}</option>`).join('')}</select><button class="btn g">הצגה</button><button type="button" class="btn" id="jnew">+ פקודת יומן</button><button type="button" class="btn g" id="csv">ייצוא CSV</button><button type="button" class="btn g" id="lprint">הדפסה</button></form>
    <div class="card" style="padding:6px 10px"><div class="scroll">${shown.length ? `<table><thead><tr><th>מס׳</th><th>תאריך</th><th>אסמכתא</th><th>פרטים</th>${acc ? '' : '<th>חשבון</th>'}<th class="n">חובה</th><th class="n">זכות</th>${acc ? '<th class="n">יתרה</th>' : ''}</tr></thead><tbody>${shown.map(r => { bal = r2(bal + +r.debit - +r.credit); return `<tr ${r.source === 'journal' ? `class="click" data-jid="${r.source_id}"` : ''}><td>${r.entry_no}</td><td>${fdate(r.entry_date)}</td><td>${esc(r.ref)}${r.source === 'journal' ? ' <span class="tag">ידנית</span>' : ''}${r.kind === 'reversal' ? ' <span class="tag mut">נגדית</span>' : ''}</td><td>${esc(r.memo)}</td>${acc ? '' : `<td>${esc(r.account)} ${esc(an(r.account))}</td>`}<td class="n">${+r.debit ? money(r.debit) : ''}</td><td class="n">${+r.credit ? money(r.credit) : ''}</td>${acc ? `<td class="n">${money(Math.abs(bal))} ${bal < 0 ? 'זכ׳' : bal > 0 ? 'ח׳' : ''}</td>` : ''}</tr>`; }).join('')}</tbody><tfoot><tr><td colspan="${acc ? 4 : 5}">סה"כ</td><td class="n">${money(shown.reduce((a, r) => a + +r.debit, 0))}</td><td class="n">${money(shown.reduce((a, r) => a + +r.credit, 0))}</td>${acc ? '<td></td>' : ''}</tr></tfoot></table>` : '<div class="empty">אין תנועות בתקופה.</div>'}</div></div>`);
    $('#lf').onsubmit = e => { e.preventDefault(); const p = new URLSearchParams([...new FormData(e.target)].filter(([, v]) => v)); go(`${base}/ledger?${p}`); };
    $('#csv').onclick = () => csv(`יומן-${s.legal_name}-${from}-${to}.csv`, [['מספר תנועה', 'תאריך', 'אסמכתא', 'פרטים', 'חשבון', 'שם חשבון', 'חובה', 'זכות']].concat(shown.map(r => [r.entry_no, fdate(r.entry_date), r.ref, r.memo, r.account, an(r.account), r.debit, r.credit])));
    $('#lprint').onclick = () => { const R = window.ShrikiOpen, t = k => shown.reduce((a, r) => a + +r[k], 0); R.report({ title: acc ? `כרטסת חשבון ${acc} ${an(acc)}` : 'ספר תנועות יומן', business: s.legal_name, taxId: s.tax_id, period: `${fdate(from)} - ${fdate(to)}`, sections: [{ cols: [['מס׳'], ['תאריך'], ['אסמכתא'], ['פרטים'], ['חשבון'], ['חובה', 1], ['זכות', 1]], rows: shown.map(r => [`${r.entry_no}/${r.line_no}`, fdate(r.entry_date), r.ref, r.memo, `${r.account} ${an(r.account)}`, +r.debit ? R.num(r.debit) : '', +r.credit ? R.num(r.credit) : '']), foot: ['', '', '', '', 'סה"כ', R.num(t('debit')), R.num(t('credit'))] }] }); };
    const jForm = j => {
      let L = j ? JSON.parse(JSON.stringify(j.lines)) : [{ account: '', debit: '', credit: '' }, { account: '', debit: '', credit: '' }];
      const draw = () => {
        const td = r2(L.reduce((a, l) => a + (+l.debit || 0), 0)), tc = r2(L.reduce((a, l) => a + (+l.credit || 0), 0));
        openModal(`<div class="sh"><h2>${j ? 'תיקון' : ''} פקודת יומן</h2><button class="x" id="mx" aria-label="סגירה">×</button></div><div class="fg"><label class="f">תאריך<input type="date" id="j_date" value="${esc(j?.entry_date || today())}"></label><label class="f">אסמכתא<input id="j_ref" value="${esc(j?.ref || '')}"></label><label class="f">פרטים<input id="j_memo" value="${esc(j?.memo || '')}" placeholder="פחת, משיכות, שכר, הלוואה…"></label></div>
        <table class="lines" style="margin-top:12px"><thead><tr><th>חשבון</th><th style="width:120px">חובה</th><th style="width:120px">זכות</th><th style="width:40px"></th></tr></thead><tbody>${L.map((l, i) => `<tr><td><select data-jl="${i}" data-k="account"><option value="">— חשבון —</option>${accts.map(a => `<option value="${a.code}" ${l.account === a.code ? 'selected' : ''}>${a.code} · ${esc(a.name)}</option>`).join('')}</select></td><td><input type="number" step="any" data-jl="${i}" data-k="debit" value="${esc(l.debit || '')}"></td><td><input type="number" step="any" data-jl="${i}" data-k="credit" value="${esc(l.credit || '')}"></td><td>${L.length > 2 ? `<button class="x" style="width:34px;height:34px" data-jrm="${i}" aria-label="הסרה">×</button>` : ''}</td></tr>`).join('')}</tbody></table>
        <div class="row" style="justify-content:space-between;margin-top:8px"><button class="btn g s" id="j_add">+ שורה</button><span class="tag ${td === tc && td > 0 ? 'good' : 'bad'}" id="j_bal">חובה ${money(td)} · זכות ${money(tc)}</span></div>
        <div class="row" style="margin-top:16px"><button class="btn" id="j_save">שמירה</button>${j ? '<button class="btn r" id="j_del">ביטול הפקודה</button>' : ''}</div>${j ? '<p class="note">הפקודה המקורית נשארת ביומן. התיקון או הביטול נרשמים כפקודה נגדית.</p>' : ''}`, true);
        $('#mx').onclick = closeModal;
        $('#sheet').oninput = $('#sheet').onchange = e => { const t = e.target; if (t.dataset.jl != null) { L[+t.dataset.jl][t.dataset.k] = t.value; const d2 = r2(L.reduce((a, l) => a + (+l.debit || 0), 0)), c2 = r2(L.reduce((a, l) => a + (+l.credit || 0), 0)); const b = $('#j_bal'); b.textContent = `חובה ${money(d2)} · זכות ${money(c2)}`; b.className = 'tag ' + (d2 === c2 && d2 > 0 ? 'good' : 'bad'); } };
        $('#j_add').onclick = () => { L.push({ account: '', debit: '', credit: '' }); draw(); };
        document.querySelectorAll('[data-jrm]').forEach(b => b.onclick = () => { L.splice(+b.dataset.jrm, 1); draw(); });
        $('#j_save').onclick = async () => { const lines = L.filter(l => l.account && (+l.debit || +l.credit)).map(l => ({ account: l.account, debit: r2(l.debit), credit: r2(l.credit) })); const row = { client_id: cid, entry_date: $('#j_date').value, ref: $('#j_ref').value, memo: $('#j_memo').value, lines }; try { j ? await q(sb.rpc('acc_journal_fix', { p_id: j.id, p_row: row })) : await q(sb.from('acc_journal').insert(row)); closeModal(); toast('הפקודה נרשמה'); route(); } catch (e) { fail(e); } };
        const dl = $('#j_del'); if (dl) dl.onclick = async () => { try { await q(sb.rpc('acc_journal_fix', { p_id: j.id })); closeModal(); toast('הפקודה בוטלה'); route(); } catch (e) { fail(e); } };
      };
      draw();
    };
    $('#jnew').onclick = () => jForm(null);
    document.querySelectorAll('[data-jid]').forEach(r => r.onclick = () => { const j = manual.find(z => z.id === r.dataset.jid); if (j) jForm(j); });
    if (S.params.new) jForm(null);
    return;
  }
  if (tab === 'tb' || tab === 'pl') {
    const to = S.params.to || `${y}-12-31`, from = `${to.slice(0, 4)}-01-01`;
    if (tab === 'tb') {
      const rows = await q(sb.rpc('acc_trial_balance', { p_client: cid, p_to: to, p_from: from }));
      const d = rows.reduce((a, r) => a + Math.max(0, +r.balance), 0), c = rows.reduce((a, r) => a + Math.max(0, -r.balance), 0);
      view(head + `<form class="row noprint" id="tf" style="margin-bottom:12px"><label class="f" style="flex-direction:row;align-items:center;gap:8px">נכון ליום<input type="date" name="to" value="${to}" style="width:auto"></label><button class="btn g">הצגה</button><button type="button" class="btn g" id="tprint">הדפסה</button></form><div class="card" style="padding:6px 10px">${rows.length ? `<table><thead><tr><th>חשבון</th><th>שם</th><th class="n">יתרת חובה</th><th class="n">יתרת זכות</th></tr></thead><tbody>${rows.map(r => `<tr class="click" data-href="${base}/ledger?acc=${esc(r.account)}&from=${from}&to=${to}"><td>${esc(r.account)}</td><td>${esc(r.name)}</td><td class="n">${+r.balance > 0 ? money(r.balance) : ''}</td><td class="n">${+r.balance < 0 ? money(-r.balance) : ''}</td></tr>`).join('')}</tbody><tfoot><tr><td colspan="2">סה"כ <span class="tag ${Math.abs(d - c) < 0.02 ? 'good' : 'bad'}">${Math.abs(d - c) < 0.02 ? 'מאוזן' : 'לא מאוזן'}</span></td><td class="n">${money(d)}</td><td class="n">${money(c)}</td></tr></tfoot></table>` : '<div class="empty">אין יתרות.</div>'}</div>`);
    } else {
      const rows = await q(sb.rpc('acc_profit_loss', { p_client: cid, p_from: from, p_to: to }));
      const inc = rows.filter(r => r.account[0] === '4'), exp = rows.filter(r => r.account[0] !== '4');
      const ti = inc.reduce((a, r) => a + +r.amount, 0), te = exp.reduce((a, r) => a + +r.amount, 0);
      view(head + `<form class="row noprint" id="tf" style="margin-bottom:12px"><label class="f" style="flex-direction:row;align-items:center;gap:8px">עד יום<input type="date" name="to" value="${to}" style="width:auto"></label><button class="btn g">הצגה</button><button type="button" class="btn g" id="tprint">הדפסה</button></form><div class="card"><h2 style="margin-bottom:8px">דוח רווח והפסד · ${fdate(from)}–${fdate(to)}</h2><table><tbody><tr><td colspan="2"><b>הכנסות</b></td></tr>${inc.map(r => `<tr><td>${esc(r.account)} ${esc(r.name)}</td><td class="n">${money(r.amount)}</td></tr>`).join('') || '<tr><td colspan="2" class="note">אין</td></tr>'}<tr><td><b>סה"כ הכנסות</b></td><td class="n"><b>${money(ti)}</b></td></tr><tr><td colspan="2"><b>הוצאות</b></td></tr>${exp.map(r => `<tr><td>${esc(r.account)} ${esc(r.name)}</td><td class="n">${money(r.amount)}</td></tr>`).join('') || '<tr><td colspan="2" class="note">אין</td></tr>'}<tr><td><b>סה"כ הוצאות</b></td><td class="n"><b>${money(te)}</b></td></tr></tbody><tfoot><tr><td>${s.entity_type === 'amuta' ? 'עודף (גירעון)' : 'רווח (הפסד) לפני מס'}</td><td class="n">${money(ti - te)}</td></tr></tfoot></table></div>`);
    }
    $('#tprint').onclick = () => {
      const tb = $('#view .card:last-child table'); if (!tb) return toast('אין נתונים להדפסה', true);
      const cell = r => [...r.cells].flatMap(c => [c.textContent.replace(/(לא )?מאוזן$/, '').trim(), ...Array(c.colSpan - 1).fill('')]), th = tb.tHead ? cell(tb.tHead.rows[0]) : ['סעיף', 'סכום'];
      window.ShrikiOpen.report({ title: tab === 'tb' ? 'מאזן בוחן' : 'דוח רווח והפסד', business: s.legal_name, taxId: s.tax_id, period: `${fdate(from)} - ${fdate(to)}`, sections: [{ cols: th.map((t, i) => [t, i >= (tab === 'tb' ? 2 : 1)]), rows: [...tb.tBodies[0].rows].map(cell), foot: tb.tFoot ? cell(tb.tFoot.rows[0]) : null }] });
    };
    $('#tf').onsubmit = e => { e.preventDefault(); go(`${base}/${tab}?to=${new FormData(e.target).get('to')}`); };
    return;
  }
  if (tab === 'vat') {
    const step = s.vat_period === 'monthly' ? 1 : 2, now = today();
    const periods = []; for (let m = 1; m <= 12; m += step) { const from = `${y}-${pad(m)}-01`, e = new Date(y, m - 1 + step, 0); periods.push({ from, to: `${y}-${pad(e.getMonth() + 1)}-${pad(e.getDate())}`, label: step === 1 ? MONTHS[m - 1] : MONTHS[m - 1] + '–' + MONTHS[m] }); }
    let i = S.params.p != null ? +S.params.p : periods.findIndex(x => now >= x.from && now <= x.to); if (i < 0) i = 0;
    const per = periods[i], v = await q(sb.rpc('acc_vat_report', { p_client: cid, p_from: per.from, p_to: per.to }));
    view(head + `<div class="row noprint" style="margin-bottom:12px"><select id="vp" style="width:auto">${periods.map((x, j) => `<option value="${j}" ${j === i ? 'selected' : ''}>${x.label} ${y}</option>`).join('')}</select><span class="note">${isDealer(s) ? `דיווח ${step === 1 ? 'חודשי' : 'דו-חודשי'} · מע"מ ${esc(s.vat_rate)}%` : 'העסק אינו עוסק מורשה'}</span></div>
    ${+v.missing_allocation ? `<div class="alert bad">${v.missing_allocation} חשבוניות בתקופה חסרות מספר הקצאה</div>` : ''}${+v.pending_expenses ? `<div class="alert">${v.pending_expenses} הוצאות בתקופה עדיין ממתינות לקליטה</div>` : ''}
    <div class="vatbox"><div><small>עסקאות חייבות</small><b>${money(v.taxable_sales)}</b></div><div><small>מע"מ עסקאות</small><b>${money(v.output_vat)}</b></div><div><small>עסקאות פטורות / אפס</small><b>${money(v.exempt_sales)}</b></div><div><small>תשומות ציוד</small><b>${money(v.input_vat_equipment)}</b></div><div><small>תשומות אחרות</small><b>${money(v.input_vat_other)}</b></div><div class="tot"><small>${+v.vat_payable < 0 ? 'מע"מ להחזר' : 'מע"מ לתשלום'}</small><b>${money(Math.abs(v.vat_payable))}</b></div></div>
    <div class="card" style="margin-top:14px"><div class="row" style="justify-content:space-between"><div><h3>מקדמות מס הכנסה</h3><span class="note">${+v.income_tax_adv_pct ? `${v.income_tax_adv_pct}% ממחזור של ${money(v.turnover)}` : 'לא הוגדר אחוז מקדמות (בפרטי מס)'}</span></div><b style="font:600 22px Rubik">${money(v.income_tax_advance)}</b></div></div>`);
    $('#vp').onchange = e => go(`${base}/vat?p=${e.target.value}&year=${y}`);
    return;
  }
  if (tab === 'payroll') return await window.ShrikiPayroll.page(payCtx(), cid, head, base, async head => {
    const rows = await q(sb.from('acc_payroll').select('*').eq('client_id', cid).order('period', { ascending: false }));
    view(head + `<div class="row" style="margin-bottom:12px"><button class="btn" id="pnew">+ חודש שכר</button></div><div class="card" style="padding:6px 10px">${rows.length ? `<div class="scroll"><table><thead><tr><th>חודש</th><th class="n">עובדים</th><th class="n">ברוטו</th><th class="n">מס הכנסה</th><th class="n">ב"ל עובד</th><th class="n">ב"ל מעסיק</th><th class="n">מס בריאות</th><th class="n">לתשלום ב-102</th></tr></thead><tbody>${rows.map(r => `<tr class="click" data-pid="${r.id}"><td>${MONTHS[+r.period.slice(5, 7) - 1]} ${r.period.slice(0, 4)}</td><td class="n">${r.employees}</td><td class="n">${money(r.gross_wages)}</td><td class="n">${money(r.income_tax_withheld)}</td><td class="n">${money(r.ni_employee)}</td><td class="n">${money(r.ni_employer)}</td><td class="n">${money(r.health_tax)}</td><td class="n"><b>${money(+r.income_tax_withheld + +r.ni_employee + +r.ni_employer + +r.health_tax)}</b></td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">אין נתוני שכר.</div>'}</div>`);
    const pf = r => { openModal(`<div class="sh"><h2>חודש שכר</h2><button class="x" id="mx" aria-label="סגירה">×</button></div><form id="pf"><div class="fg"><label class="f">חודש<input type="month" name="period" value="${esc(r ? r.period.slice(0, 7) : today().slice(0, 7))}" required></label><label class="f">מספר עובדים<input type="number" name="employees" value="${esc(r?.employees ?? 0)}"></label><label class="f">ברוטו<input type="number" step="any" name="gross_wages" value="${esc(r?.gross_wages ?? '')}"></label><label class="f">מס הכנסה שנוכה<input type="number" step="any" name="income_tax_withheld" value="${esc(r?.income_tax_withheld ?? '')}"></label><label class="f">ב"ל עובד<input type="number" step="any" name="ni_employee" value="${esc(r?.ni_employee ?? '')}"></label><label class="f">ב"ל מעסיק<input type="number" step="any" name="ni_employer" value="${esc(r?.ni_employer ?? '')}"></label><label class="f">מס בריאות<input type="number" step="any" name="health_tax" value="${esc(r?.health_tax ?? '')}"></label></div><div class="row" style="margin-top:14px"><button class="btn">שמירה</button>${r ? '<button type="button" class="btn r" id="pdel">מחיקה</button>' : ''}</div></form>`); $('#mx').onclick = closeModal; $('#pf').onsubmit = async e => { e.preventDefault(); const f = new FormData(e.target); const row = { client_id: cid, period: f.get('period') + '-01', employees: +f.get('employees') || 0, gross_wages: +f.get('gross_wages') || 0, income_tax_withheld: +f.get('income_tax_withheld') || 0, ni_employee: +f.get('ni_employee') || 0, ni_employer: +f.get('ni_employer') || 0, health_tax: +f.get('health_tax') || 0 }; try { await q(sb.from('acc_payroll').upsert(row, { onConflict: 'client_id,period' })); closeModal(); toast('נשמר'); route(); } catch (er) { fail(er); } }; const d = $('#pdel'); if (d) d.onclick = async () => { try { await q(sb.from('acc_payroll').delete().eq('id', r.id)); closeModal(); route(); } catch (er) { fail(er); } }; };
    $('#pnew').onclick = () => pf(null); document.querySelectorAll('[data-pid]').forEach(t => t.onclick = () => pf(rows.find(z => z.id === t.dataset.pid)));
  });
  if (tab === 'filings') { const rows = (await q(sb.rpc('acc_filings_board', { p_from: '2000-01-01', p_to: '2999-12-31', p_kind: null }))).filter(f => f.client_id === cid); view(head + filingsTable(rows, false)); return bindFilings(); }
  if (tab === 'tax') { await settingsForm(cid, s, true, base); const h = $('.crumb'); if (h) h.insertAdjacentHTML('afterend', `<div class="tabs noprint">${FILE_TABS.map(([k, n]) => `<button data-href="${base}/${k}" aria-selected="${tab === k}">${n}</button>`).join('')}</div>`); return; }
  if (tab === 'open') return window.ShrikiOpen.page(openCtx(), { clients: [{ id: cid, name: s.legal_name || c.business_name }], cid, crumb: head, DT });
  if (tab === 'new') return docEditor(cid, s, base, `${base}/docs`);
  if (tab === 'doc') return docView(cid, s, base, S.route[4], `${base}/docs`);
  go(base + '/home');
}
function filingsTable(rows, withName) {
  return `<div class="card" style="padding:6px 10px">${rows.length ? `<table class="stack"><thead><tr>${withName ? '<th>תיק</th>' : ''}<th>סוג</th><th>תקופה</th><th>מועד</th><th class="n">סכום</th><th>סטטוס</th><th></th></tr></thead><tbody>${rows.map(f => { const st = FS[f.status]; const amt = f.amount ?? f.computed_amount; return `<tr>${withName ? `<td><a href="#/office/file/${f.client_id}"><b>${esc(f.business_name)}</b></a></td>` : ''}<td>${esc(FK[f.kind])}</td><td>${fdate(f.period_start)}–${fdate(f.period_end)}</td><td>${fdate(f.due_date)}</td><td class="n">${amt == null ? '—' : money(amt)}</td><td><span class="tag ${f.overdue ? 'bad' : st[1]}">${f.overdue ? 'באיחור' : st[0]}</span>${f.reference ? ` <span class="note">${esc(f.reference)}</span>` : ''}</td><td><div class="row">${f.status === 'open' ? `<button class="btn g s" data-fst="prepared" data-fid="${f.id}" data-amt="${esc(f.computed_amount ?? '')}">הוכן</button>` : ''}${['open', 'prepared'].includes(f.status) ? `<button class="btn o s" data-fst="filed" data-fid="${f.id}">דווח</button>` : ''}${f.status !== 'paid' ? `<button class="btn g s" data-fst="paid" data-fid="${f.id}">שולם</button>` : ''}</div></td></tr>`; }).join('')}</tbody></table>` : '<div class="empty">אין דיווחים. אפשר ליצור לוח דיווחים לשנה.</div>'}</div><p class="note">הסכומים מחושבים מהמסמכים, ההוצאות והשכר. הדיווח עצמו נשלח באתרי רשות המסים וביטוח לאומי, והמערכת שומרת את הסטטוס והאסמכתא.</p>`;
}
function bindFilings() {
  document.querySelectorAll('[data-fst]').forEach(b => b.onclick = async () => {
    const st = b.dataset.fst, row = { status: st, updated_at: new Date().toISOString() };
    if (st === 'prepared' && b.dataset.amt !== '') row.amount = +b.dataset.amt;
    if (st === 'filed') { const ref = prompt === undefined ? '' : ''; row.filed_at = new Date().toISOString(); openModal(`<div class="sh"><h2>סימון כדווח</h2></div><form id="ffm"><label class="f">אסמכתא / מספר אישור (לא חובה)<input name="r"></label><div class="row" style="margin-top:14px"><button class="btn">שמירה</button></div></form>`); $('#ffm').onsubmit = async e => { e.preventDefault(); row.reference = new FormData(e.target).get('r') || ref; closeModal(); try { await q(sb.from('acc_filings').update(row).eq('id', b.dataset.fid)); toast('עודכן'); route(); } catch (er) { fail(er); } }; return; }
    try { await q(sb.from('acc_filings').update(row).eq('id', b.dataset.fid)); toast('עודכן'); route(); } catch (er) { fail(er); }
  });
}
async function officeFilings() {
  const p = S.params, y = +(p.year || new Date().getFullYear()), kind = p.kind || null;
  const rows = await q(sb.rpc('acc_filings_board', { p_from: `${y - 1}-12-01`, p_to: `${y + 1}-06-30`, p_kind: kind }));
  view(crumb('מעקב ביצוע · דיווחים', 'כל הדיווחים של כל התיקים לפי מועד', '#/office') + `<div class="row noprint" style="margin-bottom:12px">${[['', 'הכול'], ...Object.entries(FK)].map(([k, n]) => `<button class="btn ${(kind || '') === k ? '' : 'g'} s" data-href="#/office/filings${k ? '?kind=' + k : ''}">${n}</button>`).join('')}<span class="grow"></span><button class="btn o s" id="gen">יצירת לוח דיווחים ל-${y}</button><button class="btn o s" id="gen2">ל-${y + 1}</button></div>` + filingsTable(rows, true));
  bindFilings();
  const gen = async yr => { try { const n = await q(sb.rpc('acc_generate_filings', { p_year: yr, p_include_past: false })); toast(`נוצרו ${n} דיווחים`); route(); } catch (e) { fail(e); } };
  $('#gen').onclick = () => gen(y); $('#gen2').onclick = () => gen(y + 1);
}
async function officeReview() {
  const rows = await q(sb.rpc('acc_office_overview', { p_year: new Date().getFullYear() }));
  const withPend = rows.filter(r => +r.pending_expenses > 0);
  const all = (await Promise.all(withPend.map(r => loadExpenses(r.client_id, 'pending').then(l => l.map(x => ({ ...x, _biz: r.business_name })))))).flat();
  if (!all.length) return view(crumb('קליטת חומרים', 'הוצאות שהלקוחות העלו וממתינות לבדיקה', '#/office') + '<div class="card empty">אין הוצאות שממתינות לבדיקה.</div>');
  const i = Math.min(+(S.params.i || 0), all.length - 1), x = all[i];
  const s = await loadSettings(x.client_id), url = await signed(x.file_path);
  const isImg = x.file_path && /\.(jpe?g|png|webp|heic)$/i.test(x.file_path);
  view(crumb('קליטת חומרים', `הוצאה ${i + 1} מתוך ${all.length} · ${esc(x._biz)}`, '#/office') + `<div class="row" style="margin-bottom:12px">${i > 0 ? `<button class="btn g s" data-href="#/office/review?i=${i - 1}">הקודמת</button>` : ''}${i < all.length - 1 ? `<button class="btn g s" data-href="#/office/review?i=${i + 1}">הבאה</button>` : ''}</div>
  <div class="review"><div class="file">${url ? (isImg ? `<img src="${esc(url)}" alt="קבלה">` : `<a class="btn o" href="${esc(url)}" target="_blank" rel="noopener">פתיחת הקובץ</a>`) : '<span class="note">לא צורף קובץ</span>'}</div><div class="card"><p>${esc(x.supplier_name || x.notes || '')} · ${fdate(x.exp_date)} · ${+x.total ? money(x.total) : 'סכום לא הוזן'}</p><button class="btn" id="rv">בדיקה, השלמת פרטים ואישור</button></div></div>`);
  $('#rv').onclick = () => expenseForm(x.client_id, s, x, () => go('#/office/review?i=' + Math.min(i, all.length - 2)), true);
}
async function officeNew() {
  view(crumb('יצירת תיק', 'פתיחת תיק ללקוח שהמשרד מנהל', '#/office/files') + `<form id="nf" class="card"><div class="fg"><label class="f">שם העסק<input name="business_name" required></label><label class="f">שם איש הקשר<input name="full_name"></label><label class="f">סוג העסק<select name="entity_type">${Object.entries(ENT).map(([k, v]) => `<option value="${k}" ${k === 'murshe' ? 'selected' : ''}>${v}</option>`).join('')}</select></label><label class="f">מספר עוסק / ח.פ<input name="business_id" inputmode="numeric"></label><label class="f">דוא"ל הלקוח (לחיבור לפורטל)<input name="email" type="email"></label><label class="f">טלפון<input name="phone" type="tel"></label></div><p class="note">כשהלקוח יירשם לפורטל עם אותו דוא"ל, הוא יקושר לתיק הזה אוטומטית.</p><div class="row" style="margin-top:14px"><button class="btn">פתיחת התיק</button></div></form>`);
  $('#nf').onsubmit = async e => {
    e.preventDefault(); const f = new FormData(e.target);
    try {
      const res = await q(sb.rpc('acc_import_clients', { p_rows: [{ business_name: f.get('business_name'), full_name: f.get('full_name'), entity_type: f.get('entity_type'), business_id: f.get('business_id'), email: f.get('email'), phone: f.get('phone') }] }));
      if (res.errors?.length) return toast(res.errors[0].error, true);
      toast(res.created ? 'התיק נפתח' : 'תיק קיים עודכן'); go('#/office/files');
    } catch (er) { fail(er); }
  };
}
const FIELDS = [['business_name', 'שם העסק', /עסק|business|חברה|שם תיק/i], ['full_name', 'איש קשר', /איש|קשר|contact|שם מלא|full/i], ['business_id', 'ח.פ / ע.מ', /עוסק|ח\.?פ|ע\.?מ|ת\.?ז|id|מספר/i], ['business_type', 'סוג עסק', /סוג|type|מעמד/i], ['email', 'דוא"ל', /מייל|דוא|mail/i], ['phone', 'טלפון', /טלפון|נייד|phone|mobile/i], ['address', 'כתובת', /כתובת|address|עיר/i], ['vat_period', 'דיווח מע"מ', /מע"?מ|vat/i], ['income_tax_adv_pct', '% מקדמות', /מקדמ|advance/i], ['withholding_file', 'תיק ניכויים', /ניכוי|withhold|102/i], ['ni_adv_monthly', 'מקדמת ב"ל', /לאומי|ni\b/i], ['notes', 'הערות', /הער|note/i]];
let IMP = null;
async function officeImport() {
  const mapSaved = (() => { try { return JSON.parse(localStorage.getItem('shriki.importMap') || '{}'); } catch (e) { return {}; } })();
  let body = `<div class="drop"><b>בחרו קובץ אקסל או CSV שיוצא מהתוכנה הקודמת</b><span style="color:var(--mut)">שורה ראשונה = כותרות העמודות</span><div class="row" style="justify-content:center;margin-top:12px"><label class="btn">בחירת קובץ<input type="file" id="imf" accept=".xlsx,.xls,.csv" hidden></label></div></div>`;
  if (IMP) {
    const heads = IMP.heads;
    body += `<form id="imm" class="card" style="margin-top:16px"><h2 style="margin-bottom:12px">התאמת עמודות · ${IMP.rows.length} שורות</h2><div class="fg">${FIELDS.map(([k, n, re]) => { const guess = mapSaved[k] && heads.includes(mapSaved[k]) ? mapSaved[k] : heads.find(h => re.test(h)) || ''; return `<label class="f">${n}<select name="${k}"><option value="">— לא לייבא —</option>${heads.map(h => `<option ${h === guess ? 'selected' : ''}>${esc(h)}</option>`).join('')}</select></label>`; }).join('')}</div>
    <div class="row" style="margin-top:14px"><button class="btn">ייבוא ${IMP.rows.length} תיקים</button></div><p class="note">תיק קיים (לפי ח.פ / ע.מ) מתעדכן ולא נוצר פעמיים. עסק שנרשם בעצמו ולא אישר גישה לא ייובא.</p></form>
    <div class="card" style="padding:6px 10px;margin-top:14px"><div class="scroll"><table><thead><tr>${heads.slice(0, 8).map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${IMP.rows.slice(0, 15).map(r => `<tr>${heads.slice(0, 8).map(h => `<td>${esc(r[h])}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div>`;
  }
  view(crumb('יבוא תיקים', 'מוציאים מהתוכנה הקודמת רשימת לקוחות לאקסל ומעלים כאן', '#/office') + body + '<div id="imres"></div>');
  $('#imf').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    if (!window.XLSX) return toast('רכיב קריאת האקסל עדיין נטען — נסו שוב בעוד רגע', true);
    const wb = XLSX.read(await f.arrayBuffer(), { type: 'array' }); const sh = wb.Sheets[wb.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json(sh, { defval: '', raw: false });
    if (!rows.length) return toast('הקובץ ריק', true);
    IMP = { heads: Object.keys(rows[0]), rows }; officeImport();
  };
  const fm = $('#imm');
  if (fm) fm.onsubmit = async e => {
    e.preventDefault(); const map = Object.fromEntries([...new FormData(fm)].filter(([, v]) => v));
    try { localStorage.setItem('shriki.importMap', JSON.stringify(map)); } catch (er) { /* ignore */ }
    const vp = v => /חודש|monthly/i.test(v) && !/דו/.test(v) ? 'monthly' : /דו|bi/i.test(v) ? 'bimonthly' : '';
    const rows = IMP.rows.map(r => { const o = {}; for (const [k, h] of Object.entries(map)) o[k] = String(r[h] ?? '').trim(); if (o.vat_period) o.vat_period = vp(o.vat_period); if (o.income_tax_adv_pct) o.income_tax_adv_pct = o.income_tax_adv_pct.replace(/[^\d.]/g, ''); if (o.ni_adv_monthly) o.ni_adv_monthly = o.ni_adv_monthly.replace(/[^\d.]/g, ''); return o; });
    let tot = { created: 0, updated: 0, skipped: 0, errors: [] };
    try { for (let i = 0; i < rows.length; i += 200) { const r = await q(sb.rpc('acc_import_clients', { p_rows: rows.slice(i, i + 200) })); tot.created += r.created; tot.updated += r.updated; tot.skipped += r.skipped; tot.errors.push(...r.errors.map(x => ({ ...x, row: x.row + i }))); } } catch (er) { return fail(er); }
    IMP = null; officeImport();
    $('#imres').innerHTML = `<div class="card" style="margin-top:14px"><h3>הייבוא הסתיים</h3><p>נוצרו ${tot.created} · עודכנו ${tot.updated} · דולגו ${tot.skipped}</p>${tot.errors.map(x => `<div class="alert bad">שורה ${x.row + 1}: ${esc(x.error)}</div>`).join('')}<a class="btn" href="#/office/files">לרשימת התיקים</a></div>`;
  };
}
function officeInvite() {
  const link = location.origin + location.pathname + '#/join';
  const msg = `שלום! מעכשיו מפיקים חשבוניות וקבלות ומעלים הוצאות במערכת שריקי פלוס של ${CFG.officeName}. להרשמה: ${link}`;
  view(crumb('הזמנת לקוחות לפורטל', 'שולחים ללקוח את הקישור, הוא נרשם ומאשר לך גישה', '#/office') + `<div class="card" style="max-width:760px"><label class="f">קישור ההרשמה<input value="${esc(link)}" readonly id="lnk"></label><div class="row" style="margin-top:12px"><button class="btn" id="cp">העתקת קישור</button><a class="btn o" href="https://wa.me/?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">שליחה בוואטסאפ</a><a class="btn g" href="mailto:?subject=${encodeURIComponent('הזמנה למערכת שריקי פלוס')}&body=${encodeURIComponent(msg)}">שליחה במייל</a></div><p class="note">לקוח שהמשרד כבר פתח לו תיק: כשהוא נרשם עם אותו דוא"ל, הוא מקושר לתיק שלו אוטומטית. לקוח חדש מופיע אצלך תחת "בקשות חיבור חדשות".</p></div>`);
  $('#cp').onclick = async () => { try { await navigator.clipboard.writeText(link); toast('הקישור הועתק'); } catch (e) { $('#lnk').select(); } };
}
const payCtx = () => ({ sb, q, S, view, crumb, esc, money, fdate, today, openModal, closeModal, confirmBox, toast, fail, go, route, loadAll, MONTHS });
const openCtx = () => ({ sb, q, loadAll, view, fail, toast });
async function officeOpen() {
  const list = await loadAll(() => sb.from('acc_settings').select('client_id,legal_name').order('legal_name').order('client_id'));
  return window.ShrikiOpen.page(openCtx(), { clients: list.map(x => ({ id: x.client_id, name: x.legal_name })), cid: S.params.c, crumb: crumb('מבנה אחיד', 'הפקת קבצים לרשות המסים', '#/office'), DT });
}
async function officeSettings() {
  let staff = null; try { staff = await q(sb.rpc('staff_list')); } catch (e) { staff = null; }
  view(crumb('הגדרות המשרד', '', '#/office') + `<div class="card"><h3>המשרד</h3><p>${esc(CFG.officeName)}</p><p class="note">מחובר/ת בתור ${esc(S.profile.email)}</p><p class="note">תוכנת ${esc(CFG.software.name)} · מהדורה ${esc(CFG.software.version)}</p></div>` + (staff ? `<div class="card" style="margin-top:14px"><h3 style="margin-bottom:10px">אנשי צוות עם גישת משרד</h3><table><tbody>${staff.map(m => `<tr><td>${esc(m.email)}${m.is_me ? ' <span class="tag">את/ה</span>' : ''}</td><td>${m.has_user ? '<span class="tag good">רשום</span>' : '<span class="tag mut">טרם נרשם</span>'}</td><td>${m.is_me ? '' : `<button class="btn r s" data-rm="${esc(m.email)}">הסרה</button>`}</td></tr>`).join('')}</tbody></table><form id="stf" class="row" style="margin-top:12px"><input name="e" type="email" placeholder="דוא״ל איש צוות" required style="max-width:300px"><button class="btn">הוספה</button></form><p class="note">איש צוות שנוסף יקבל גישת משרד כשיירשם עם הדוא"ל הזה.</p></div>` : ''));
  $('#view main').insertAdjacentHTML('beforeend', '<div id="secbox"></div><div id="auditbox"></div>');
  $('#secbox').insertAdjacentHTML('beforebegin', '<div id="backupbox"></div>'); window.ShrikiBackup.card('#backupbox', plansCtx()); $('#view main')?.insertAdjacentHTML('beforeend', window.ShrikiLegal.footer());
  SEC.card('#secbox', { office: true }); SEC.auditCard('#auditbox');
  $('#secbox').insertAdjacentHTML('afterend', '<div id="itabox"></div>'); window.ShrikiDonations.card('#itabox', { office: true });
  const f = $('#stf'); if (f) f.onsubmit = async e => { e.preventDefault(); try { await q(sb.rpc('staff_add', { p_email: new FormData(f).get('e') })); toast('נוסף'); route(); } catch (er) { fail(er); } };
  document.querySelectorAll('[data-rm]').forEach(b => b.onclick = async () => { if (!await confirmBox('הסרת איש צוות', `להסיר את ${b.dataset.rm}?`, 'הסרה')) return; try { await q(sb.rpc('staff_remove', { p_email: b.dataset.rm })); route(); } catch (er) { fail(er); } });
}
/* ---------- standing orders (הוראות קבע) through SUMIT — office only ---------- */
const SOS = { pending_card: ['ממתין לכרטיס', 'warn'], active: ['פעיל', 'good'], failed: ['דורש טיפול', 'bad'], cancelled: ['בוטל', 'mut'], finished: ['הסתיים', 'mut'] };
const fnUrl = n => CFG.supabaseUrl + '/functions/v1/' + n;
/* helpers handed to sign.js (digital signatures) */
const secCtx = () => ({ sb, q, S, esc, view, authShell, openModal, closeModal, confirmBox, toast, fail, route });
const signCtx = () => ({ sb, q, view, crumb, frame, openModal, closeModal, confirmBox, toast, fail, fdate, fnUrl, loadScript, go, route, params: S.params });
const plansCtx = () => ({ sb, q, view, crumb, esc, money, fdate, today, openModal, closeModal, confirmBox, toast, fail, go, route, csv, params: S.params, signedIn: !!S.session });
const payLink = t => location.origin + location.pathname + '#/pay/' + t;
async function sumitCall(body) {
  const { data, error } = await sb.functions.invoke('sumit', { body });
  if (error) { let m = error.message; try { const j = await error.context.json(); m = j.error || m; } catch (e) { } throw new Error(m); }
  if (data?.error) throw new Error(data.error);
  return data;
}
const firstCharge = d => { const t = new Date(); t.setHours(12); let x = new Date(t.getFullYear(), t.getMonth(), d, 12); if (x <= t) x = new Date(t.getFullYear(), t.getMonth() + 1, d, 12); return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`; };
async function officeStanding() {
  const tab = S.params.t || 'active';
  let cfg = null; try { cfg = await sumitCall({ action: 'status' }); } catch (e) { cfg = { error: e.message }; }
  const rows = await q(sb.rpc('so_board'));
  const by = k => rows.filter(r => r.status === k);
  const tabs = [['active', 'פעילות', by('active').length], ['failed', 'דורשות טיפול', by('failed').length], ['pending_card', 'ממתינות לכרטיס', by('pending_card').length], ['all', 'כל ההוראות', rows.length], ['forecast', 'צפי חיובים', null]];
  const list = tab === 'all' ? rows : by(tab);
  const live = rows.filter(r => r.status === 'active');
  const monthly = live.reduce((a, r) => a + +r.amount, 0);
  let body = '';
  if (tab === 'forecast') {
    const months = []; const now = new Date();
    for (let i = 0; i < 6; i++) { const d = new Date(now.getFullYear(), now.getMonth() + i, 1); months.push(`${d.getFullYear()}-${pad(d.getMonth() + 1)}`); }
    const cell = (r, m) => { if (!['active', 'pending_card'].includes(r.status)) return 0; const first = (r.next_date || r.start_date || '').slice(0, 7); if (!first || m < first) return 0; if (r.months) { const [y1, m1] = (r.start_date || first).split('-').map(Number), [y2, m2] = m.split('-').map(Number); if ((y2 - y1) * 12 + (m2 - m1) >= r.months) return 0; } return +r.amount; };
    const fr = rows.filter(r => ['active', 'pending_card'].includes(r.status));
    body = `<div class="card" style="padding:6px 10px">${fr.length ? `<div class="scroll"><table class="stack"><thead><tr><th>לקוח</th><th>סטטוס</th>${months.map(m => `<th class="n">${m.split('-').reverse().join('/')}</th>`).join('')}</tr></thead><tbody>${fr.map(r => `<tr><td><b>${esc(r.business_name)}</b></td><td><span class="tag ${SOS[r.status][1]}">${SOS[r.status][0]}</span></td>${months.map(m => `<td class="n">${cell(r, m) ? money(cell(r, m)) : '—'}</td>`).join('')}</tr>`).join('')}<tr><td><b>סה"כ</b></td><td></td>${months.map(m => `<td class="n"><b>${money(fr.reduce((a, r) => a + cell(r, m), 0))}</b></td>`).join('')}</tr></tbody></table></div>` : '<div class="empty">אין הוראות קבע פעילות.</div>'}</div><p class="note">הצפי כולל גם הוראות שממתינות לכרטיס. הסכומים כוללים מע"מ.</p>`;
  } else {
    body = `<div class="card" style="padding:6px 10px">${list.length ? `<div class="scroll"><table class="stack"><thead><tr><th>ת. החיוב הבא</th><th>לקוח</th><th>שירות</th><th class="n">סכום</th><th>יום חיוב</th><th>סטטוס</th><th>אמצעי תשלום</th><th class="n">נגבה</th><th></th></tr></thead><tbody>${list.map(r => `<tr><td>${r.status === 'active' || r.status === 'pending_card' ? fdate(r.next_date || r.start_date) : '—'}</td><td><b>${esc(r.business_name)}</b></td><td>${esc(r.description)}${r.months ? `<div class="note">${r.months} חיובים</div>` : ''}</td><td class="n">${money(r.amount)}</td><td>${r.charge_day} בחודש</td><td><span class="tag ${SOS[r.status][1]}">${SOS[r.status][0]}</span>${r.last_error && r.status !== 'active' ? `<div class="note" style="color:var(--bad)">${esc(r.last_error)}</div>` : ''}</td><td>${r.card_last4 ? 'כרטיס אשראי (' + esc(r.card_last4) + ')' : '—'}</td><td class="n">${money(r.paid_total)}${+r.paid_count ? `<div class="note">${r.paid_count} חיובים</div>` : ''}</td><td><div class="row">${['pending_card', 'failed'].includes(r.status) ? `<button class="btn s" data-solink="${r.id}">${r.status === 'failed' ? 'קישור להחלפת כרטיס' : 'קישור ללקוח'}</button>` : ''}${['active', 'pending_card', 'failed'].includes(r.status) ? `<button class="btn g s" data-soedit="${r.id}">עדכון</button><button class="btn r s" data-socancel="${r.id}">ביטול</button>` : ''}<button class="btn g s" data-sohist="${r.id}">היסטוריה</button></div></td></tr>`).join('')}</tbody></table></div>` : `<div class="empty">${tab === 'active' ? 'אין עדיין הוראות קבע פעילות. לוחצים "יצירת הוראת קבע", שולחים ללקוח את הקישור, והוא מזין כרטיס.' : 'אין הוראות להצגה.'}</div>`}</div>`;
  }
  view(crumb('הוראות קבע', 'חיוב חודשי אוטומטי בכרטיס אשראי דרך SUMIT · SUMIT מפיקה את חשבונית המס/קבלה בכל חיוב', '#/office/fees') +
    (cfg?.configured ? '' : `<div class="banner" style="background:var(--warnbg,#fff6e0);border-color:#d98b0055">החיבור ל-SUMIT עוד לא הושלם: חסר מפתח ה-API ב-Supabase. אפשר כבר ליצור הוראות קבע, אבל הלקוחות יוכלו להזין כרטיס רק אחרי החיבור.${cfg?.error ? ' (' + esc(cfg.error) + ')' : ''}</div>`) +
    `<div class="k4" style="margin:6px 0 18px"><div class="card kpi"><small>הוראות קבע פעילות</small><b>${live.length}</b></div><div class="card kpi"><small>גבייה חודשית צפויה</small><b>${money(monthly)}</b></div><div class="card kpi"><small>דורשות טיפול</small><b style="color:${by('failed').length ? 'var(--bad)' : 'inherit'}">${by('failed').length}</b></div><div class="card kpi"><small>ממתינות לכרטיס</small><b>${by('pending_card').length}</b></div></div>
    <div class="row noprint" style="margin-bottom:12px">${tabs.map(([k, n, c]) => `<button class="btn ${tab === k ? '' : 'g'} s" data-href="#/office/standing${k === 'active' ? '' : '?t=' + k}">${n}${c ? ` (${c})` : ''}</button>`).join('')}<span class="grow"></span><button class="btn g s" id="sosync">סנכרון עם SUMIT</button><button class="btn s" id="sonew">יצירת הוראת קבע</button></div>` + body +
    `<p class="note">כרטיסי האשראי נשמרים רק ב-SUMIT ולא בשריקי פלוס. חיובים שעברו נרשמים אוטומטית כתשלום במסך "גביית שכר טרחה" בכל סנכרון.</p>`);
  const byId = id => rows.find(r => r.id === id);
  $('#sonew').onclick = () => soForm();
  $('#sosync').onclick = async e => { e.target.disabled = true; e.target.textContent = 'מסנכרן...'; try { const r = await sumitCall({ action: 'sync' }); toast(r.recorded ? `נרשמו ${r.recorded} תשלומים חדשים` : 'הכול מעודכן'); route(); } catch (er) { fail(er); e.target.disabled = false; e.target.textContent = 'סנכרון עם SUMIT'; } };
  document.querySelectorAll('[data-solink]').forEach(b => b.onclick = () => soShare(byId(b.dataset.solink)));
  document.querySelectorAll('[data-soedit]').forEach(b => b.onclick = () => soEdit(byId(b.dataset.soedit)));
  document.querySelectorAll('[data-sohist]').forEach(b => b.onclick = () => soHistory(byId(b.dataset.sohist)));
  document.querySelectorAll('[data-socancel]').forEach(b => b.onclick = async () => { const r = byId(b.dataset.socancel); if (!await confirmBox('ביטול הוראת קבע', `לבטל את הוראת הקבע של ${r.business_name}? חיובים עתידיים לא יבוצעו. חיובים שכבר בוצעו לא מתבטלים.`, 'ביטול הוראת הקבע')) return; try { await sumitCall({ action: 'cancel', id: r.id }); toast('הוראת הקבע בוטלה'); route(); } catch (er) { fail(er); } });
  if (cfg?.configured && !S._soSynced) { S._soSynced = true; sumitCall({ action: 'sync' }).then(r => { if (r.recorded) { toast(`נרשמו ${r.recorded} תשלומים חדשים מ-SUMIT`); route(); } }).catch(() => { }); }
}
async function soForm(preClient) {
  const clients = await q(sb.rpc('fees_board'));
  const opts = clients.map(c => `<option value="${c.client_id}" data-fee="${+c.monthly || ''}" ${c.client_id === preClient ? 'selected' : ''}>${esc(c.business_name)}${c.business_id ? ' · ' + esc(c.business_id) : ''}</option>`).join('');
  openModal(`<div class="sh"><h2>יצירת הוראת קבע</h2><button class="btn g s" id="fx">סגירה</button></div>
    <form id="sof"><div class="fg"><label class="f">לקוח<select name="client_id" required><option value="">בחירת לקוח</option>${opts}</select></label><label class="f">שירות<input name="description" value="שכר טרחה חודשי - הנהלת חשבונות" required maxlength="100"></label><label class="f">סכום לחיוב כולל מע"מ<input name="amount" type="number" step="0.01" min="1" required></label><label class="f">יום החיוב בחודש<select name="charge_day">${Array.from({ length: 28 }, (_, i) => `<option ${i + 1 === 10 ? 'selected' : ''}>${i + 1}</option>`).join('')}</select></label><label class="f">תאריך החיוב הראשון<input name="start_date" type="date" required></label><label class="f">מספר חיובים<input name="months" type="number" min="1" placeholder="ריק = עד ביטול"></label></div>
    <p class="note">אחרי השמירה מקבלים קישור לשלוח ללקוח. הלקוח מזין בו את הכרטיס בדף מאובטח של SUMIT. החיוב הראשון יתבצע בתאריך שנבחר, ואחר כך כל חודש באותו יום.</p>
    <div class="row" style="margin-top:14px"><button class="btn">שמירה וקבלת קישור</button></div></form>`);
  $('#fx').onclick = closeModal;
  const f = $('#sof'), setFee = () => { const o = f.client_id.selectedOptions[0]; if (o?.dataset.fee && !f.amount.value) f.amount.value = o.dataset.fee; };
  f.client_id.onchange = setFee; setFee();
  const setStart = () => f.start_date.value = firstCharge(+f.charge_day.value); setStart(); f.charge_day.onchange = setStart;
  f.onsubmit = async e => {
    e.preventDefault(); const d = Object.fromEntries(new FormData(f));
    if (d.start_date < today()) return toast('תאריך החיוב הראשון כבר עבר', true);
    try {
      const [row] = await q(sb.from('office_standing_orders').insert({ client_id: d.client_id, description: d.description.trim(), amount: r2(d.amount), charge_day: +d.charge_day, start_date: d.start_date, months: d.months ? +d.months : null }).select());
      const c = clients.find(x => x.client_id === d.client_id);
      closeModal(); soShare({ ...row, business_name: c?.business_name || '' }); S._soAfter = true;
    } catch (er) { fail(er); }
  };
}
function soShare(r) {
  const link = payLink(r.enroll_token);
  const msg = r.status === 'failed'
    ? `שלום ${r.business_name}, החיוב החודשי בכרטיס האשראי לא עבר. אפשר לעדכן כרטיס בקישור המאובטח: ${link}\n${CFG.officeName}`
    : `שלום ${r.business_name}, לצורך חיוב חודשי של ${money(r.amount)} (${r.description}) ב-${r.charge_day} לכל חודש, אפשר להזין כרטיס אשראי בקישור המאובטח: ${link}\nהכרטיס נשמר אצל חברת הסליקה בלבד.\n${CFG.officeName}`;
  openModal(`<div class="sh"><h2>קישור להזנת כרטיס · ${esc(r.business_name)}</h2><button class="btn g s" id="fx">סגירה</button></div>
    <label class="f">הקישור<input value="${esc(link)}" readonly id="solnk"></label>
    <div class="row" style="margin-top:12px"><button class="btn" id="socp">העתקת קישור</button><a class="btn o" href="https://wa.me/?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">שליחה בוואטסאפ</a><a class="btn g" href="mailto:?subject=${encodeURIComponent('הוראת קבע - ' + CFG.officeName)}&body=${encodeURIComponent(msg)}">שליחה במייל</a></div>
    <p class="note">הקישור אישי ללקוח הזה. אפשר גם לשים אותו בכפתור באתר הראשי.</p>`);
  $('#fx').onclick = () => { closeModal(); route(); };
  $('#socp').onclick = async () => { try { await navigator.clipboard.writeText(link); toast('הקישור הועתק'); } catch (e) { $('#solnk').select(); } };
}
function soEdit(r) {
  openModal(`<div class="sh"><h2>עדכון הוראת קבע · ${esc(r.business_name)}</h2><button class="btn g s" id="fx">סגירה</button></div>
    <form id="soe"><div class="fg"><label class="f">סכום לחיוב כולל מע"מ<input name="amount" type="number" step="0.01" min="1" value="${+r.amount}" required></label><label class="f">תאריך החיוב הבא<input name="next_date" type="date" value="${esc(r.next_date || r.start_date || '')}"></label></div>
    <p class="note">השינוי נשלח ל-SUMIT ויחול מהחיוב הבא.</p><div class="row" style="margin-top:14px"><button class="btn">שמירה</button></div></form>`);
  $('#fx').onclick = closeModal;
  $('#soe').onsubmit = async e => { e.preventDefault(); const d = Object.fromEntries(new FormData(e.target)); try { await sumitCall({ action: 'update', id: r.id, amount: r2(d.amount) !== +r.amount ? r2(d.amount) : undefined, next_date: d.next_date && d.next_date !== (r.next_date || r.start_date) ? d.next_date : undefined }); toast('עודכן'); closeModal(); route(); } catch (er) { fail(er); } };
}
async function soHistory(r) {
  try {
    const ps = await q(sb.from('office_sumit_payments').select('*').eq('standing_order_id', r.id).order('paid_at', { ascending: false }));
    openModal(`<div class="sh"><h2>היסטוריית חיובים · ${esc(r.business_name)}</h2><button class="btn g s" id="fx">סגירה</button></div>
      <p class="note">${esc(r.description)} · ${money(r.amount)} ב-${r.charge_day} לחודש${r.card_last4 ? ' · כרטיס ' + esc(r.card_last4) : ''}</p>
      ${ps.length ? `<div class="scroll" style="max-height:55vh"><table class="stack"><thead><tr><th>תאריך</th><th class="n">סכום</th><th>סטטוס</th><th>אישור</th><th>מסמך SUMIT</th></tr></thead><tbody>${ps.map(p => `<tr><td>${fdate(p.paid_at)}</td><td class="n">${money(p.amount)}</td><td>${p.valid ? '<span class="tag good">עבר</span>' : `<span class="tag bad">נכשל</span> <span class="note">${esc(p.status_description || '')}</span>`}</td><td>${esc(p.auth_number || '—')}</td><td>${p.document_id ? esc(p.document_id) : '—'}</td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">עדיין אין חיובים. החיובים מופיעים כאן אחרי סנכרון עם SUMIT.</div>'}`, true);
    $('#fx').onclick = closeModal;
  } catch (er) { fail(er); }
}

/* ---------- public card page for a standing order (no login) ---------- */
const loadScript = src => new Promise((res, rej) => { if (document.querySelector(`script[src="${src}"]`)) return res(); const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('טעינת רכיב התשלום נכשלה')); document.head.appendChild(s); });
async function pagePay(token) {
  frame(true);
  const p = S.params;
  const shell = (inner, once) => { $('#view').innerHTML = `<div class="auth"><div class="art"><div class="brandlogo"><img src="brand/logo.png" alt="שריקי פלוס by Atia Shriki"></div><h1>${once ? 'תשלום מאובטח<br>בכרטיס אשראי' : 'הוראת קבע<br>בכרטיס אשראי'}</h1><ul>${(once ? ['התשלום מתבצע דרך חברת הסליקה SUMIT', 'פרטי הכרטיס לא נשמרים במשרד', 'חשבונית מס/קבלה נשלחת מיד אחרי התשלום', 'לשאלות אפשר לפנות למשרד'] : ['הכרטיס נשמר אצל חברת הסליקה SUMIT בלבד', 'החיוב מתבצע אוטומטית כל חודש ביום שנקבע', 'חשבונית מס/קבלה נשלחת אחרי כל חיוב', 'אפשר לבטל בכל עת מול המשרד']).map((b, i) => `<li><b>${i + 1}</b>${esc(b)}</li>`).join('')}</ul><p style="opacity:.8;margin:0">${esc(CFG.officeName)}</p></div><div class="form"><div class="box">${inner}</div></div></div>`; };
  if (p.r === 'ok') return shell(`<h2 style="font-size:26px">תודה!</h2><p style="margin-top:10px">${p.m === 'paid' ? 'התשלום התקבל בהצלחה. חשבונית מס/קבלה נשלחת אליך.' : p.m === 'card' ? 'הכרטיס עודכן בהצלחה. החיובים יתבצעו אוטומטית, וחשבונית מס/קבלה תישלח אחרי כל חיוב.' : 'הוראת הקבע נקלטה בהצלחה. החיובים יתבצעו אוטומטית, וחשבונית מס/קבלה תישלח אחרי כל חיוב.'}</p><p class="note">אפשר לסגור את הדף.</p>${S.session ? '<a class="btn" href="./">חזרה לשריקי פלוס</a>' : ''}`, p.m === 'paid');
  let info;
  try { const res = await fetch(fnUrl('sumit-enroll') + '?t=' + encodeURIComponent(token || '')); info = await res.json(); if (!res.ok) throw new Error(info.error || 'הקישור לא נמצא'); }
  catch (e) { return shell(`<h2 style="font-size:24px">הקישור לא תקין</h2><p class="note">${esc(e.message)}. כדאי לפנות למשרד.</p>`); }
  const once = info.kind === 'once';
  if (once && info.status !== 'open') return shell(`<h2 style="font-size:24px">${info.status === 'paid' ? 'התשלום כבר בוצע' : info.status === 'processing' ? 'התשלום בעיבוד' : 'הקישור אינו פעיל'}</h2><p class="note">${info.status === 'paid' ? 'תודה! חשבונית מס/קבלה נשלחה.' : 'לפרטים פנו למשרד.'}</p>`, true);
  if (!once && ['active', 'cancelled', 'finished'].includes(info.status)) return shell(`<h2 style="font-size:24px">${info.status === 'active' ? 'הוראת הקבע כבר פעילה' : 'הוראת הקבע אינה פעילה'}</h2><p class="note">${info.status === 'active' ? 'הכרטיס כבר נקלט' + (info.card_last4 ? ' (' + esc(info.card_last4) + ')' : '') + '. לשינוי כרטיס פנו למשרד.' : 'לפרטים פנו למשרד.'}</p>`);
  if (!info.ready) return shell(`<h2 style="font-size:24px">הדף עוד לא פעיל</h2><p class="note">המשרד משלים את החיבור לחברת הסליקה. נסו שוב מאוחר יותר.</p>`, once);
  const replace = !once && info.status === 'failed';
  const title = once ? 'תשלום בכרטיס אשראי' : replace ? 'עדכון כרטיס אשראי' : 'הזנת כרטיס להוראת קבע';
  const summary = once
    ? `<div style="margin-top:6px;font-size:22px"><b>${money(info.amount)}</b> <span class="note">כולל מע"מ</span></div>`
    : `<div style="margin-top:6px"><b>${money(info.amount)}</b> כולל מע"מ · ב-${info.charge_day} לכל חודש${info.months ? ` · ${info.months} חיובים` : ' · עד ביטול'}</div><div class="note">${replace ? 'החיוב הבא יתבצע מהכרטיס החדש' : 'החיוב הראשון: ' + fdate(info.start_date)}</div>`;
  const pays = once && info.max_payments > 1 ? `<label class="f">מספר תשלומים<select name="payments">${Array.from({ length: info.max_payments }, (_, i) => `<option value="${i + 1}">${i ? i + 1 + ' תשלומים' : 'תשלום אחד'}</option>`).join('')}</select></label>` : '';
  const consent = once ? `אני מאשר/ת חיוב של ${money(info.amount)} בכרטיס` : `אני מאשר/ת חיוב חודשי של ${money(info.amount)} בכרטיס${info.months ? `, ${info.months} חיובים` : ', עד לביטול'}`;
  shell(`<h2 style="font-size:24px">${title}</h2>${p.r === 'err' ? `<div class="alert bad" style="margin-top:10px">${esc(p.m || 'הפעולה לא הושלמה')}. אפשר לנסות שוב.</div>` : ''}
    <div class="card" style="margin:12px 0;padding:12px 14px"><b>${esc(info.business_name)}</b><div class="note">${esc(info.description)}</div>${summary}</div>
    <form data-og="form" method="post" action="${esc(fnUrl('sumit-enroll'))}" id="payf">
      <input type="hidden" name="t" value="${esc(token)}">
      <div class="og-errors alert bad" style="display:none"></div>
      <label class="f">מספר כרטיס<input data-og="cardnumber" maxlength="20" inputmode="numeric" autocomplete="cc-number" required></label>
      <div class="row" style="gap:10px;flex-wrap:nowrap"><label class="f" style="flex:1">חודש<input data-og="expirationmonth" maxlength="2" inputmode="numeric" placeholder="MM" autocomplete="cc-exp-month" required></label><label class="f" style="flex:1">שנה<input data-og="expirationyear" maxlength="4" inputmode="numeric" placeholder="YYYY" autocomplete="cc-exp-year" required></label><label class="f" style="flex:1">CVV<input data-og="cvv" maxlength="4" inputmode="numeric" autocomplete="cc-csc" required></label></div>
      <label class="f">תעודת זהות של בעל הכרטיס<input data-og="citizenid" maxlength="9" inputmode="numeric" required></label>
      ${pays}
      <label class="f">דוא"ל לקבלת החשבונית<input name="email" type="email" placeholder="לא חובה"></label>
      <label class="switch" style="margin-top:10px"><input type="checkbox" required> ${consent}</label>
      <button class="btn" style="width:100%;margin-top:16px" id="paybtn">${once ? 'תשלום ' + money(info.amount) : replace ? 'עדכון כרטיס' : 'אישור הוראת קבע'}</button>
      <p class="note" style="text-align:center">פרטי הכרטיס עוברים ישירות ל-SUMIT בחיבור מוצפן</p>
    </form>`, once);
  try {
    if (!window.jQuery) await loadScript('vendor/jquery.min.js');
    await loadScript('https://app.sumit.co.il/scripts/payments.js');
    window.OfficeGuy.Payments.BindFormSubmit({ CompanyID: info.company_id, APIPublicKey: info.public_key });
    $('#payf').addEventListener('submit', () => { const b = $('#paybtn'); setTimeout(() => { if (document.querySelector('.og-errors')?.textContent.trim()) { $('.og-errors').style.display = ''; b.textContent = 'נסו שוב'; } }, 600); b.textContent = 'שולח...'; }, true);
  } catch (e) { $('#payf').innerHTML = `<div class="alert bad">${esc(e.message)}. נסו לרענן את הדף.</div>`; }
}

/* ---------- one-time payment links + opening balances — office only ---------- */
const PLS = { open: ['ממתין לתשלום', 'warn'], processing: ['בעיבוד', 'warn'], paid: ['שולם', 'good'], cancelled: ['בוטל', 'mut'] };
const linkMsg = (name, amount, link) => `שלום ${name}, לתשלום יתרת שכר הטרחה בסך ${money(amount)} בכרטיס אשראי, בקישור המאובטח: ${link}\nחשבונית מס/קבלה תישלח מיד אחרי התשלום.\n${CFG.officeName}`;
function payLinkForm(r) {
  openModal(`<div class="sh"><h2>קישור לתשלום · ${esc(r.business_name)}</h2><button class="btn g s" id="fx">סגירה</button></div>
    <form id="plf"><div class="fg"><label class="f">סכום לתשלום כולל מע"מ<input name="amount" type="number" step="0.01" min="1" required value="${+r.balance > 0 ? r2(r.balance) : ''}"></label><label class="f">תיאור (יופיע בחשבונית)<input name="description" value="תשלום יתרת שכר טרחה ${new Date().getFullYear()}" required maxlength="100"></label><label class="f">מספר תשלומים מקסימלי<select name="max_payments">${[1, 2, 3, 4, 6, 10, 12].map(n => `<option value="${n}">${n === 1 ? 'תשלום אחד' : 'עד ' + n + ' תשלומים'}</option>`).join('')}</select></label></div>
    <p class="note">יתרה נוכחית: ${money(r.balance)}. אחרי התשלום SUMIT מפיקה חשבונית מס/קבלה, והתשלום נרשם כאן אוטומטית.</p>
    <div class="row" style="margin-top:14px"><button class="btn">יצירת קישור</button></div></form>`);
  $('#fx').onclick = closeModal;
  $('#plf').onsubmit = async e => {
    e.preventDefault(); const d = Object.fromEntries(new FormData(e.target));
    try { const [l] = await q(sb.from('office_pay_links').insert({ client_id: r.client_id, amount: r2(d.amount), description: d.description.trim(), max_payments: +d.max_payments }).select()); closeModal(); payLinkShare({ ...l, business_name: r.business_name }); } catch (er) { fail(er); }
  };
}
function payLinkShare(l) {
  const link = payLink(l.token), msg = linkMsg(l.business_name, l.amount, link);
  openModal(`<div class="sh"><h2>קישור לתשלום · ${esc(l.business_name)}</h2><button class="btn g s" id="fx">סגירה</button></div>
    <p><b>${money(l.amount)}</b> · ${esc(l.description)}</p><label class="f">הקישור<input value="${esc(link)}" readonly id="pllnk"></label>
    <div class="row" style="margin-top:12px"><button class="btn" id="plcp">העתקת קישור</button><a class="btn o" href="https://wa.me/?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">שליחה בוואטסאפ</a><a class="btn g" href="mailto:?subject=${encodeURIComponent('תשלום שכר טרחה - ' + CFG.officeName)}&body=${encodeURIComponent(msg)}">שליחה במייל</a></div>`);
  $('#fx').onclick = () => { closeModal(); route(); };
  $('#plcp').onclick = async () => { try { await navigator.clipboard.writeText(link); toast('הקישור הועתק'); } catch (e) { $('#pllnk').select(); } };
}
async function bulkPayLinks(rows) {
  const debt = rows.filter(r => +r.balance > 0.005);
  if (!debt.length) return toast('אין לקוחות עם יתרת חוב', true);
  const open = await q(sb.from('office_pay_links').select('client_id').eq('status', 'open'));
  const has = new Set(open.map(x => x.client_id)), todo = debt.filter(r => !has.has(r.client_id));
  if (!await confirmBox('קישורי תשלום לכל החייבים', `ליצור קישור תשלום לכל ${todo.length} הלקוחות עם יתרת חוב (סה"כ ${money(todo.reduce((a, r) => a + +r.balance, 0))})?${has.size ? ` ${debt.length - todo.length} לקוחות כבר קיבלו קישור פתוח ולא יקבלו נוסף.` : ''}`, 'יצירת קישורים')) return;
  try {
    if (todo.length) await q(sb.from('office_pay_links').insert(todo.map(r => ({ client_id: r.client_id, amount: r2(r.balance), description: `תשלום יתרת שכר טרחה ${new Date().getFullYear()}`, max_payments: 3 }))));
    toast(`נוצרו ${todo.length} קישורים`); go('#/office/paylinks');
  } catch (er) { fail(er); }
}
async function officePayLinks() {
  const f = S.params.f || 'open';
  const rows = await q(sb.from('office_pay_links').select('*, clients(business_name,business_id)').order('created_at', { ascending: false }));
  const list = rows.filter(r => f === 'all' || r.status === f);
  const sum = (a) => a.reduce((x, r) => x + +r.amount, 0);
  const fb = (k, n) => `<button class="btn ${f === k ? '' : 'g'} s" data-href="#/office/paylinks${k === 'open' ? '' : '?f=' + k}">${n} (${k === 'all' ? rows.length : rows.filter(r => r.status === k).length})</button>`;
  view(crumb('קישורי תשלום', 'תשלום חד-פעמי בכרטיס אשראי דרך SUMIT · חשבונית מס/קבלה נשלחת ללקוח אוטומטית', '#/office/fees') +
    `<div class="k4" style="margin-bottom:18px"><div class="card kpi"><small>ממתינים לתשלום</small><b>${money(sum(rows.filter(r => r.status === 'open')))}</b><em>${rows.filter(r => r.status === 'open').length} קישורים</em></div><div class="card kpi"><small>שולמו</small><b style="color:var(--good)">${money(sum(rows.filter(r => r.status === 'paid')))}</b><em>${rows.filter(r => r.status === 'paid').length} קישורים</em></div></div>
    <div class="row noprint" style="margin-bottom:12px">${fb('open', 'ממתינים')}${fb('paid', 'שולמו')}${fb('cancelled', 'בוטלו')}${fb('all', 'הכול')}</div>
    <div class="card" style="padding:6px 10px">${list.length ? `<div class="scroll"><table class="stack"><thead><tr><th>לקוח</th><th>תיאור</th><th class="n">סכום</th><th>סטטוס</th><th>נוצר</th><th>שולם</th><th></th></tr></thead><tbody>${list.map(r => `<tr><td><b>${esc(r.clients?.business_name || '')}</b></td><td>${esc(r.description)}${r.max_payments > 1 ? `<div class="note">עד ${r.max_payments} תשלומים</div>` : ''}</td><td class="n">${money(r.amount)}</td><td><span class="tag ${PLS[r.status][1]}">${PLS[r.status][0]}</span>${r.last_error && r.status === 'open' ? `<div class="note" style="color:var(--bad)">ניסיון אחרון: ${esc(r.last_error)}</div>` : ''}</td><td>${fdate(r.created_at.slice(0, 10))}</td><td>${r.paid_at ? fdate(r.paid_at.slice(0, 10)) + (r.card_last4 ? `<div class="note">כרטיס ${esc(r.card_last4)}</div>` : '') : '—'}${r.document_url ? `<div><a href="${esc(r.document_url)}" target="_blank" rel="noopener">חשבונית</a></div>` : ''}</td><td><div class="row">${r.status === 'open' ? `<a class="btn s" href="https://wa.me/?text=${encodeURIComponent(linkMsg(r.clients?.business_name || '', r.amount, payLink(r.token)))}" target="_blank" rel="noopener">וואטסאפ</a><button class="btn g s" data-plcopy="${r.token}">העתקה</button><button class="btn r s" data-plcancel="${r.id}">ביטול</button>` : ''}</div></td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">אין קישורים להצגה. יוצרים קישורים במסך "גביית שכר טרחה".</div>'}</div>`);
  document.querySelectorAll('[data-plcopy]').forEach(b => b.onclick = async () => { try { await navigator.clipboard.writeText(payLink(b.dataset.plcopy)); toast('הקישור הועתק'); } catch (e) { toast(payLink(b.dataset.plcopy)); } });
  document.querySelectorAll('[data-plcancel]').forEach(b => b.onclick = async () => { if (!await confirmBox('ביטול קישור', 'לבטל את הקישור? הלקוח לא יוכל לשלם בו.', 'ביטול הקישור')) return; try { await q(sb.from('office_pay_links').update({ status: 'cancelled' }).eq('id', b.dataset.plcancel).eq('status', 'open')); toast('הקישור בוטל'); route(); } catch (er) { fail(er); } });
}
async function officeOpening() {
  const rows = await q(sb.rpc('fees_board'));
  const ex = await q(sb.from('office_fees').select('client_id,amount').like('ext_ref', 'opening:%'));
  const cur = Object.fromEntries(ex.map(x => [x.client_id, +x.amount]));
  view(crumb('יתרות פתיחה', 'החוב הפתוח של כל לקוח נכון להיום · נשמר כחיוב "יתרת פתיחה"', '#/office/fees') +
    `<div class="card noprint" style="margin-bottom:14px"><b>הדבקה מאקסל</b><p class="note">מעתיקים מאקסל שתי עמודות: מספר עוסק (או שם הלקוח) וסכום, ומדביקים כאן.</p><textarea id="opaste" rows="4" style="width:100%" placeholder="313524183&#9;1200"></textarea><div class="row" style="margin-top:8px"><button class="btn g s" id="opapply">מילוי מהטקסט</button><span id="opmsg" class="note"></span></div></div>
    <div class="card" style="padding:6px 10px"><div class="scroll"><table class="stack"><thead><tr><th>לקוח</th><th>מספר עוסק</th><th class="n">שכ"ט חודשי</th><th class="n">יתרת פתיחה</th></tr></thead><tbody>${rows.map(r => `<tr><td><b>${esc(r.business_name)}</b></td><td>${esc(r.business_id || '')}</td><td class="n">${+r.monthly ? money(r.monthly) : '—'}</td><td class="n"><input type="number" step="0.01" min="0" data-op="${r.client_id}" value="${cur[r.client_id] || ''}" style="max-width:130px;text-align:left"></td></tr>`).join('')}</tbody></table></div></div>
    <div class="row" style="margin-top:14px"><button class="btn" id="opsave">שמירת יתרות</button><span class="note">שמירה חוזרת מחליפה את יתרת הפתיחה הקודמת, ולא מוסיפה עליה.</span></div>`);
  $('#opapply').onclick = () => {
    const norm = v => String(v || '').replace(/\s+/g, ' ').trim();
    let ok = 0, miss = [];
    $('#opaste').value.split(/\r?\n/).map(l => l.includes('\t') ? l.split('\t') : l.split(/[;,]/)).forEach(parts => {
      if (parts.length < 2) return; const key = norm(parts[0]), amt = parseFloat(String(parts[parts.length - 1]).replace(/[^\d.\-]/g, ''));
      if (!key || isNaN(amt)) return;
      const r = rows.find(x => (x.business_id && x.business_id.replace(/^0+/, '') === key.replace(/^0+/, '')) || norm(x.business_name) === key);
      if (!r) { miss.push(key); return; }
      const inp = document.querySelector(`[data-op="${r.client_id}"]`); if (inp) { inp.value = amt; ok++; }
    });
    $('#opmsg').textContent = `מולאו ${ok} לקוחות${miss.length ? ' · לא נמצאו: ' + miss.slice(0, 8).join(', ') + (miss.length > 8 ? '…' : '') : ''}`;
  };
  $('#opsave').onclick = async () => {
    const data = [...document.querySelectorAll('[data-op]')].map(i => ({ client_id: i.dataset.op, amount: +i.value || 0 })).filter(x => x.amount > 0 || cur[x.client_id]);
    try { const n = await q(sb.rpc('fees_set_opening', { p_rows: data })); toast(`נשמרו יתרות ל-${n} לקוחות`); go('#/office/fees?f=debt'); } catch (er) { fail(er); }
  };
}
/* ---------- office fee collection (שכר טרחה) — office only ---------- */
async function officeFees() {
  const rows = await q(sb.rpc('fees_board'));
  const p = S.params, f = p.f || 'all', cur = today().slice(0, 7);
  const debt = r => +r.balance > 0.005;
  const list = rows.filter(r => (f === 'debt' ? debt(r) : f === 'plan' ? +r.monthly > 0 : f === 'none' ? !(+r.monthly > 0) : true) && (!p.q || (r.business_name + ' ' + (r.business_id || '')).includes(p.q)));
  const sum = (a, k) => a.reduce((x, r) => x + +r[k], 0);
  const monthly = sum(rows.filter(r => r.active), 'monthly'), owed = rows.filter(debt), owedSum = owed.reduce((x, r) => x + +r.balance, 0), got = sum(rows, 'paid_this_month');
  const fb = (k, n) => `<button class="btn ${f === k ? '' : 'g'} s" data-href="#/office/fees${k === 'all' ? '' : '?f=' + k}">${n}</button>`;
  view(crumb('גביית שכר טרחה', 'חיובים ותשלומים של הלקוחות למשרד · רק את/ה רואה את המסך הזה', '#/office') +
    `<div class="k4" style="margin-bottom:18px"><div class="card kpi"><small>שכ"ט חודשי (כל התיקים)</small><b>${money(monthly)}</b><em>${rows.filter(r => +r.monthly > 0).length} תיקים עם שכ"ט</em></div><div class="card kpi"><small>יתרת חוב פתוחה</small><b style="color:${owedSum > 0 ? 'var(--bad)' : 'inherit'}">${money(owedSum)}</b></div><div class="card kpi"><small>לקוחות בחוב</small><b>${owed.length}</b></div><div class="card kpi"><small>נגבה החודש</small><b>${money(got)}</b></div></div>
    <div class="card noprint" style="margin-bottom:14px"><form id="chf" class="row"><b>חיוב חודשי</b><input type="month" name="m" value="${cur}" style="max-width:170px" required><button class="btn">חיוב שכ"ט לכל התיקים לחודש הזה</button><span class="note">לקוח שכבר חויב בחודש הזה לא יחויב שוב.</span></form></div>
    <div class="row noprint" style="margin-bottom:12px">${fb('all', 'הכול')}${fb('debt', 'בחוב')}${fb('plan', 'עם שכ"ט')}${fb('none', 'בלי שכ"ט')}<form id="fqf" class="row" style="margin:0"><input name="q" placeholder="חיפוש לקוח" value="${esc(p.q || '')}" style="max-width:200px"><button class="btn g s">חיפוש</button></form><span class="grow"></span><button class="btn s" id="fbulk">קישורי תשלום לכל החייבים</button><button class="btn o s" data-href="#/office/paylinks">קישורי תשלום</button><button class="btn o s" data-href="#/office/standing">הוראות קבע</button><button class="btn g s" data-href="#/office/opening">יתרות פתיחה</button><button class="btn g s" id="fcsv">ייצוא לאקסל</button></div>
    <div class="card" style="padding:6px 10px">${list.length ? `<div class="scroll"><table class="stack"><thead><tr><th>לקוח</th><th class="n">שכ"ט חודשי</th><th class="n">חויב</th><th class="n">שולם</th><th class="n">יתרה</th><th>תשלום אחרון</th><th>חויב עד</th><th></th></tr></thead><tbody>${list.map(r => `<tr><td><b>${esc(r.business_name)}</b>${r.business_id ? ` <span class="note">${esc(r.business_id)}</span>` : ''}${!r.active ? ' <span class="tag mut">מושהה</span>' : ''}</td><td class="n">${+r.monthly > 0 ? money(r.monthly) : '—'}</td><td class="n">${money(r.charged)}</td><td class="n">${money(r.paid)}</td><td class="n">${debt(r) ? `<span class="tag bad">${money(r.balance)}</span>${+r.monthly > 0 ? `<div class="note">כ-${Math.round(r.balance / r.monthly * 10) / 10} חודשים</div>` : ''}` : +r.balance < -0.005 ? `<span class="tag good">זכות ${money(-r.balance)}</span>` : '<span class="tag good">מאוזן</span>'}</td><td>${r.last_payment ? fdate(r.last_payment) : '—'}</td><td>${r.last_charge_period ? esc(r.last_charge_period.split('-').reverse().join('/')) : '—'}</td><td><div class="row">${debt(r) ? `<button class="btn o s" data-flink="${r.client_id}">קישור לתשלום</button>` : ''}<button class="btn s" data-fpay="${r.client_id}">רישום תשלום</button><button class="btn g s" data-fcard="${r.client_id}">כרטיס</button></div></td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">אין לקוחות להצגה.</div>'}</div>
    <p class="note">שכר הטרחה החודשי נקלט מקובץ הלקוחות שיובא. אפשר לשנות אותו בכרטיס של כל לקוח.</p>`);
  const byId = id => rows.find(r => r.client_id === id);
  $('#chf').onsubmit = async e => {
    e.preventDefault(); const m = new FormData(e.target).get('m');
    if (!await confirmBox('חיוב חודשי', `ליצור חיוב שכ"ט לחודש ${m.split('-').reverse().join('/')} לכל התיקים עם שכ"ט חודשי?`, 'חיוב')) return;
    try { const n = await q(sb.rpc('fees_charge_month', { p_period: m })); toast(n ? `נוצרו ${n} חיובים` : 'כל התיקים כבר חויבו לחודש הזה'); route(); } catch (er) { fail(er); }
  };
  $('#fqf').onsubmit = e => { e.preventDefault(); const v = new FormData(e.target).get('q'); go('#/office/fees' + (v || f !== 'all' ? '?' + new URLSearchParams({ ...(f !== 'all' ? { f } : {}), ...(v ? { q: v } : {}) }) : '')); };
  $('#fcsv').onclick = () => csv('גביית-שכט-' + today() + '.csv', [['לקוח', 'מספר עוסק', 'שכ"ט חודשי', 'חויב', 'שולם', 'יתרה', 'תשלום אחרון']].concat(list.map(r => [r.business_name, r.business_id || '', r2(r.monthly), r2(r.charged), r2(r.paid), r2(r.balance), r.last_payment || ''])));
  document.querySelectorAll('[data-fpay]').forEach(b => b.onclick = () => feePayment(byId(b.dataset.fpay)));
  document.querySelectorAll('[data-flink]').forEach(b => b.onclick = () => payLinkForm(byId(b.dataset.flink)));
  $('#fbulk').onclick = () => bulkPayLinks(rows);
  document.querySelectorAll('[data-fcard]').forEach(b => b.onclick = () => feeCard(byId(b.dataset.fcard)));
}
function feePayment(r, after) {
  const def = +r.balance > 0 ? r2(r.balance) : (+r.monthly || '');
  openModal(`<div class="sh"><h2>רישום תשלום · ${esc(r.business_name)}</h2><button class="btn g s" id="fx">סגירה</button></div>
    <form id="fpf"><div class="fg"><label class="f">סכום ששולם<input name="amount" type="number" step="0.01" min="0.01" required value="${def}"></label><label class="f">תאריך<input name="entry_date" type="date" required value="${today()}"></label><label class="f">אמצעי תשלום<select name="method">${Object.entries(PM).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label><label class="f">הערה<input name="note" placeholder="למשל: מס׳ אסמכתא"></label></div>
    <p class="note">יתרה לפני התשלום: ${money(r.balance)}</p><div class="row" style="margin-top:14px"><button class="btn">שמירה</button></div></form>`);
  $('#fx').onclick = closeModal;
  $('#fpf').onsubmit = async e => {
    e.preventDefault(); const d = Object.fromEntries(new FormData(e.target));
    try { await q(sb.from('office_fees').insert({ client_id: r.client_id, kind: 'payment', amount: r2(d.amount), entry_date: d.entry_date, method: d.method, note: d.note || null })); toast('התשלום נרשם'); closeModal(); after ? after() : route(); } catch (er) { fail(er); }
  };
}
async function feeCard(r) {
  try {
    const ents = await q(sb.from('office_fees').select('*').eq('client_id', r.client_id).order('entry_date').order('created_at'));
    let bal = 0;
    const lines = ents.map(x => { bal += (x.kind === 'charge' ? 1 : -1) * +x.amount; return { ...x, bal }; }).reverse();
    openModal(`<div class="sh"><h2>כרטיס שכ"ט · ${esc(r.business_name)}</h2><button class="btn g s" id="fx">סגירה</button></div>
      <form id="fplan" class="row" style="margin-bottom:12px"><label class="f" style="margin:0">שכ"ט חודשי<input name="monthly" type="number" step="0.01" min="0" value="${+r.monthly || 0}" style="max-width:140px"></label><label class="switch" style="margin:0"><input type="checkbox" name="active" ${r.active ? 'checked' : ''}> חיוב חודשי פעיל</label><button class="btn g s">שמירת שכ"ט</button></form>
      <div class="row" style="margin-bottom:12px"><button class="btn s" id="fpay2">רישום תשלום</button><button class="btn o s" id="fchg">חיוב ידני</button><span class="grow"></span><b>יתרה: ${bal > 0.005 ? `<span style="color:var(--bad)">${money(bal)}</span>` : money(bal)}</b></div>
      <div id="fchgbox"></div>
      ${lines.length ? `<div class="scroll" style="max-height:50vh"><table class="stack"><thead><tr><th>תאריך</th><th>פעולה</th><th>פרטים</th><th class="n">חובה</th><th class="n">זכות</th><th class="n">יתרה</th><th></th></tr></thead><tbody>${lines.map(x => `<tr><td>${fdate(x.entry_date)}</td><td>${x.kind === 'charge' ? 'חיוב' : 'תשלום'}</td><td>${x.period ? esc(x.period.split('-').reverse().join('/')) + ' ' : ''}${x.method ? esc(PM[x.method] || x.method) + ' ' : ''}${esc(x.note || '')}</td><td class="n">${x.kind === 'charge' ? money(x.amount) : ''}</td><td class="n">${x.kind === 'payment' ? money(x.amount) : ''}</td><td class="n">${money(x.bal)}</td><td><button class="btn r s" data-fdel="${x.id}" aria-label="מחיקה">מחיקה</button></td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">אין עדיין חיובים או תשלומים.</div>'}`, true);
    const reopen = async () => { const fresh = (await q(sb.rpc('fees_board'))).find(z => z.client_id === r.client_id); feeCard(fresh || r); };
    $('#fx').onclick = () => { closeModal(); route(); };
    $('#fplan').onsubmit = async e => { e.preventDefault(); const fd = new FormData(e.target); try { await q(sb.rpc('fees_set_plan', { p_client: r.client_id, p_monthly: r2(fd.get('monthly')), p_active: !!fd.get('active') })); toast('נשמר'); reopen(); } catch (er) { fail(er); } };
    $('#fpay2').onclick = () => feePayment(r, reopen);
    $('#fchg').onclick = () => {
      $('#fchgbox').innerHTML = `<form id="fcf" class="card" style="margin-bottom:12px"><div class="fg"><label class="f">סכום החיוב<input name="amount" type="number" step="0.01" min="0.01" required value="${+r.monthly || ''}"></label><label class="f">תאריך<input name="entry_date" type="date" required value="${today()}"></label><label class="f">פירוט<input name="note" placeholder="למשל: דוח שנתי 2025" required></label></div><div class="row" style="margin-top:10px"><button class="btn s">הוספת חיוב</button></div></form>`;
      $('#fcf').onsubmit = async e => { e.preventDefault(); const d = Object.fromEntries(new FormData(e.target)); try { await q(sb.from('office_fees').insert({ client_id: r.client_id, kind: 'charge', amount: r2(d.amount), entry_date: d.entry_date, note: d.note })); toast('החיוב נוסף'); reopen(); } catch (er) { fail(er); } };
    };
    document.querySelectorAll('[data-fdel]').forEach(b => b.onclick = async () => { if (!confirm('למחוק את השורה?')) return; try { await q(sb.from('office_fees').delete().eq('id', b.dataset.fdel)); toast('נמחק'); reopen(); } catch (er) { fail(er); } });
  } catch (er) { fail(er); }
}
function csv(name, rows) {
  const s = '﻿' + rows.map(r => r.map(v => { const x = String(v ?? ''); return /[",\n]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x; }).join(',')).join('\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([s], { type: 'text/csv;charset=utf-8' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/* =====================================================================
   ROUTER
   ===================================================================== */
async function route() {
  closeModal(); document.title = TITLE;
  const [path, qs] = (location.hash.slice(1) || '/').split('?');
  S.route = path.split('/').filter(Boolean); S.params = Object.fromEntries(new URLSearchParams(qs || ''));
  const r = S.route;
  window.ShrikiDonations.returned(S.params);
  try {
    if (r[0] === 'reset' || (LINK.recovery && S.session)) return pageReset();
    if (LINK.error) { LINK.error = false; toast('הקישור במייל פג או כבר נוצל. אפשר להיכנס עם הסיסמה, או לבקש קישור חדש', true); }
    if (r[0] === 'pay') return await pagePay(r[1]);
    if (r[0] === 'sign') return await window.ShrikiSign.page(r[1], signCtx());
    if (r[0] === 'plans') return await window.ShrikiPlans.page(plansCtx(), h => { frame(true); $('#view').innerHTML = h + window.ShrikiLegal.footer(); });
    if (window.ShrikiLegal.has(r[0])) return window.ShrikiLegal.page(r[0], { signedIn: !!S.session }, h => { frame(true); $('#view').innerHTML = h; });
    if (!S.session) { if (r[0] === 'join') return pageJoin(); return pageLogin(); }
    const g = await SEC.gate();
    if (g === 'challenge') return await SEC.pageChallenge();
    if (g === 'enroll') return await SEC.pageEnroll(true);
    SEC.idle();
    if (!S.profile) await loadMe();
    if (!isAdmin() && !S.client) {
      // the business details travel with the sign-up itself, so the email link works from any phone or browser
      const pend = S.session.user.user_metadata?.pending_business;
      if (pend) { try { const next = await registerBusiness(pend); await loadMe(); toast('העסק נפתח'); if (next !== '#/biz') return go(next); } catch (e) { fail(e); } }
      if (!S.client) { J.fromSession = false; J.full_name = S.profile.full_name; return pageJoin(); }
    }
    if (isAdmin()) {
      if (r[0] !== 'office') return go('#/office');
      frame();
      if (!r[1]) { await officeHome(); return window.ShrikiBackup.remind(plansCtx(), '#/office/settings'); }
      if (r[1] === 'files') return await officeFiles();
      if (r[1] === 'file') return await officeFile(r[2], r[3] || 'home');
      if (r[1] === 'filings') return await officeFilings();
      if (r[1] === 'review') return await officeReview();
      if (r[1] === 'new') return await officeNew();
      if (r[1] === 'import') return await officeImport();
      if (r[1] === 'invite') return officeInvite();
      if (r[1] === 'fees') return await officeFees();
      if (r[1] === 'standing') return await officeStanding();
      if (r[1] === 'paylinks') return await officePayLinks();
      if (r[1] === 'sign') return await window.ShrikiSign.office(signCtx());
      if (r[1] === 'plans') return await window.ShrikiPlans.office(plansCtx());
      if (r[1] === 'opening') return await officeOpening();
      if (r[1] === 'payroll') return await window.ShrikiPayroll.office(payCtx());
      if (r[1] === 'open') return await officeOpen();
      if (r[1] === 'settings') return await officeSettings();
      return go('#/office');
    }
    if (r[0] !== 'biz') return go('#/biz');
    frame();
    const c = S.client, s = S.settings;
    const dp = await window.ShrikiPlans.state(plansCtx());
    if (dp?.blocked && !['plan', 'docs', 'doc', 'office', 'open', 'settings'].includes(r[1])) return window.ShrikiPlans.blocked(plansCtx(), dp);
    if (!r[1]) { await bizHome(); $('#hs').onsubmit = e => { e.preventDefault(); go('#/biz/docs?q=' + encodeURIComponent(e.target.q.value.trim())); }; window.ShrikiBackup.remind(plansCtx(), '#/biz/settings', c.id); return window.ShrikiPlans.banner(plansCtx(), dp); }
    if (r[1] === 'docs') { view(crumb('מסמכים', 'כל המסמכים שהפקת', '#/biz') + await docsList(c.id, s, '#/biz')); return bindDocFilter('#/biz'); }
    if (r[1] === 'new') { if (!s.client_can_issue) return view(crumb('הפקת מסמכים אינה פעילה', 'פנו למשרד', '#/biz')); return await docEditor(c.id, s, '#/biz', '#/biz/docs'); }
    if (r[1] === 'doc') return await docView(c.id, s, '#/biz', r[2], '#/biz/docs');
    if (r[1] === 'customers') return await customersPage(c.id, '#/biz');
    if (r[1] === 'expenses') return await bizExpenses();
    if (r[1] === 'plan') return await window.ShrikiPlans.client(plansCtx(), dp);
    if (r[1] === 'open') return window.ShrikiOpen.page(openCtx(), { clients: [{ id: c.id, name: s.legal_name || c.business_name }], cid: c.id, crumb: crumb('מבנה אחיד', 'הפקת קבצים לרשות המסים', '#/biz'), DT });
    if (r[1] === 'office') return await bizOffice();
    if (r[1] === 'settings') return await settingsForm(c.id, s, false, '#/biz');
    return go('#/biz');
  } catch (e) { fail(e); view(`<div class="card empty">לא ניתן לטעון את המסך. ${esc(e.message || '')}</div>`); }
}

/* ---------- global events ---------- */
document.addEventListener('click', async e => {
  const h = e.target.closest('[data-href]'); if (h) { e.preventDefault(); if (/^https?:/.test(h.dataset.href)) { location.href = h.dataset.href; return; } go(h.dataset.href); return; }
  const a = e.target.closest('[data-act]');
  if (a && a.dataset.act === 'print') { window.print(); return; }
  if (a && a.dataset.act === 'logout') { await sb.auth.signOut(); S.profile = null; S.client = null; go('#/login'); }
});
document.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.classList?.contains('tile')) { e.preventDefault(); e.target.click(); } if (e.key === 'Escape') closeModal(); });
window.addEventListener('hashchange', route);
sb.auth.onAuthStateChange((ev, session) => {
  const had = !!S.session; S.session = session; SEC.reset();
  if (ev === 'PASSWORD_RECOVERY') { LINK.recovery = true; location.hash = '#/reset'; return; }
  if (ev === 'SIGNED_IN' && !had) { S.profile = null; route(); }
  if (ev === 'SIGNED_OUT') { S.profile = null; S.client = null; route(); }
  if (ev === 'MFA_CHALLENGE_VERIFIED') { S.profile = null; route(); }
});
SEC.setCtx(secCtx());
window.ShrikiDonations.setCtx({ ...secCtx(), fdate, money, PM, DT, today, r2 });
sb.auth.getSession().then(({ data }) => { S.session = data.session; route(); });
})();

/* שריקי פלוס — קבצים במבנה אחיד, גרסה 1.31 (INI.TXT, BKMVDATA.TXT)
   Pure functions, no screen and no database, so the same code runs in the browser and in the tests.
   Field numbers in the comments are the numbers in the Tax Authority's instructions. */
(root => {
'use strict';
const CONST = '&OF1.31&';
// appendix 1, all document types
const DOC_TYPES = [[100, 'הזמנה'], [200, 'תעודת משלוח'], [205, 'תעודת משלוח סוכן'], [210, 'תעודת החזרה'], [300, 'חשבונית / חשבונית עסקה'], [305, 'חשבונית מס'], [310, 'חשבונית ריכוז'], [320, 'חשבונית מס / קבלה'], [330, 'חשבונית מס זיכוי'], [340, 'חשבונית שריון'], [345, 'חשבונית סוכן'], [400, 'קבלה'], [405, 'קבלה על תרומות'], [410, 'יציאה מקופה'], [420, 'הפקדת בנק'], [500, 'הזמנת רכש'], [600, 'תעודת משלוח רכש'], [610, 'החזרת רכש'], [700, 'חשבונית מס רכש'], [710, 'זיכוי רכש'], [800, 'יתרת פתיחה'], [810, 'כניסה כללית למלאי'], [820, 'יציאה כללית מהמלאי'], [830, 'העברה בין מחסנים'], [840, 'עדכון בעקבות ספירה'], [900, 'דוח ייצור - כניסה'], [910, 'דוח ייצור - יציאה']];
const CODE = { payment_request: 300, invoice: 305, invoice_receipt: 320, credit: 330, receipt: 400, donation: 405 };   // a price quote has no code and is not a bookkeeping document
const RECORDS = [['A100', 'רשומת פתיחה'], ['B100', 'תנועות בהנהלת חשבונות'], ['B110', 'חשבון בהנהלת חשבונות'], ['C100', 'כותרת מסמך'], ['D110', 'פרטי מסמך'], ['D120', 'פרטי קבלות'], ['M100', 'פריטים במלאי'], ['Z900', 'רשומת סגירה']];
const PAY = { cash: 1, check: 2, credit: 3, transfer: 4, bit: 9, other: 9 };
const LEN = { A000: 466, A100: 95, B100: 317, B110: 376, C100: 444, D110: 339, D120: 222, Z900: 110 };

/* ---------- text: ISO-8859-8 ---------- */
const SWAP = { '״': '"', '׳': "'", '“': '"', '”': '"', '„': '"', '‘': "'", '’': "'", '–': '-', '—': '-', '−': '-', '־': '-', '…': '...', '₪': 'שח', '\u00a0': ' ', '•': '*', '·': '-' };
const clean = v => String(v ?? '').normalize('NFC').replace(/[\u0591-\u05bd\u05bf\u05c1-\u05c7\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '').replace(/[״׳“”„‘’–—−־…₪\u00a0•·]/g, c => SWAP[c]).replace(/[\x00-\x1f\x7f]+/g, ' ').replace(/[^\x20-\x7e\u05d0-\u05ea]/g, '?').trim();
function encode(s) { const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); b[i] = c < 128 ? c : c - 0x5d0 + 0xe0; } return b; }

/* ---------- fields ---------- */
const X = (v, n) => clean(v).slice(0, n).padEnd(n, ' ');
const N = (v, n) => { const d = String(v ?? '').replace(/\D/g, ''); if (d.length > n) throw new Error(`הערך ${v} ארוך מהשדה (${n} ספרות)`); return d.padStart(n, '0'); };
const r2 = n => Math.round((+n || 0) * 100 + (+n < 0 ? -1e-7 : 1e-7)) / 100;
// sign, whole digits, decimal digits, no decimal point
const S = (v, whole, dec) => { const k = Math.round(Math.abs(+v || 0) * 10 ** dec + 1e-7), d = String(k).padStart(whole + dec, '0'); if (d.length > whole + dec) throw new Error(`הסכום ${v} גדול מהשדה`); return (+v < 0 && k ? '-' : '+') + d; };
const A = v => S(v, 12, 2);
const D = v => v ? N(String(v).slice(0, 10), 8) : '00000000';
const rec = (code, parts) => { const s = parts.join(''); if (s.length !== LEN[code]) throw new Error(`רשומה ${code}: אורך ${s.length} במקום ${LEN[code]}`); return s; };
// date and time of day in Israel, whatever the time zone of the device
const il = t => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jerusalem', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(t)).map(x => [x.type, x.value])); return { date: p.year + p.month + p.day, time: p.hour + p.minute, yy: p.year.slice(2), md: p.month + p.day }; };
const taxId = v => { const d = String(v ?? '').replace(/\D/g, ''); return d.length > 9 ? '' : d; };
const validId = v => { const d = taxId(v).padStart(9, '0'); return +d > 0 && [...d].reduce((a, c, i) => { const n = +c * (i % 2 + 1); return a + (n > 9 ? n - 9 : n); }, 0) % 10 === 0; };
const random15 = () => { const b = new Uint32Array(15); crypto.getRandomValues(b); return [...b].map((x, i) => i ? x % 10 : 1 + x % 9).join(''); };

/* docs: acc_documents rows · entries: acc_entries rows · accounts: acc_period_accounts rows · contacts: acc_contacts rows
   byId: every document of the business, for "based on" references */
function build({ business, software, docs, entries, accounts, contacts, byId, from, to, drive = 'C', now = new Date(), mainId }) {
  if (!validId(business.tax_id)) throw new Error('מספר העוסק של העסק חסר או אינו תקין. יש לתקן אותו בפרטי המס');
  if (!(from && to && from <= to)) throw new Error('טווח התאריכים אינו תקין');
  const id = taxId(business.tax_id).padStart(9, '0'), t = il(now), key = mainId || random15();
  const path = `${drive}:\\OPENFRMT\\${id.slice(0, 8)}.${t.yy}\\${t.md}${t.time}`;
  const cKey = new Map(contacts.map(c => [c.id, c])), out = [], count = Object.fromEntries(RECORDS.map(r => [r[0], 0]));
  const put = (code, fields) => { out.push(rec(code, [code, N(out.length + 1, 9), id, ...fields])); count[code]++; };

  put('A100', [key, CONST, X('', 50)]);                                                          // 1103-1105

  const acct = e => ['1200', '2000'].includes(e.account) ? `${e.account}-${cKey.get(e.contact_id)?.code ?? 0}` : e.account;
  const keys = new Set(accounts.map(a => a.key)), SRC = { document: 'מסמך', expense: 'הוצאה', journal: 'פקודת יומן' };
  for (const e of entries) {
    if (!keys.has(acct(e))) throw new Error(`חשבון ${acct(e)} חסר בקובץ החשבונות`);
    put('B100', [N(e.entry_no, 10), N(e.line_no, 5), N(0, 8), X(e.kind === 'reversal' ? 'תנועה נגדית' : SRC[e.source], 15),   // 1353-1356
      X(e.ref_no, 20), N(e.ref_type, 3), X(e.reverses_no ?? '', 20), N(0, 3), X(e.memo, 50),                                  // 1357-1361
      D(e.entry_date), D(e.entry_date), X(acct(e), 15), X('', 15), +e.debit ? '1' : '2', X('ILS', 3), A(+e.debit || +e.credit), // 1362-1368
      X('', 15), X('', 12), X('', 10), X('', 10), X('', 7), il(e.posted_at).date, X('', 9), X('', 25)]);                       // 1369-1377
  }
  for (const a of accounts) {
    const c = cKey.get(a.contact_id);
    put('B110', [X(a.key, 15), X(a.name, 50), X(a.parent, 15), X(a.parent_name, 30),              // 1403-1406
      X(c?.address, 50), X('', 10), X('', 30), X('', 8), X('', 30), X('', 2),                     // 1407-1412
      X(a.key === a.parent ? '' : a.parent, 15), A(a.opening), A(a.debit), A(a.credit), N(0, 4), N(taxId(c?.tax_id), 9),  // 1413-1419
      X('', 7), X('', 15), X('', 3), X('', 16)]);                                                 // 1421-1424
  }

  const list = docs.filter(d => CODE[d.doc_type]), lines = [], pays = [];
  list.forEach((d, i) => {
    const code = CODE[d.doc_type], no = X(d.number, 20), c = d.customer || {}, link = N(i + 1, 7), day = D(d.doc_date), made = il(d.created_at);
    const k = d.vat_mode === 'incl' ? 1 + +d.vat_rate / 100 : 1, disc = r2(+d.discount / k), contact = cKey.get(d.contact_id);
    put('C100', [N(code, 3), no, made.date, made.time, X(c.name, 50), X(c.address, 50), X('', 10), X('', 30), X('', 8), X('', 30), X('', 2),   // 1203-1213
      X(c.phone, 15), N(taxId(c.tax_id), 9), D(d.due_date || d.doc_date), X('', 15), X('', 3),    // 1214-1218
      A(r2(+d.net + disc)), A(-disc), A(d.net), A(d.vat), A(d.total), X('', 12),                  // 1219-1224
      X(`1200-${contact?.code ?? 0}`, 15), X('', 10), d.status === 'cancelled' ? '1' : '0', day, X('', 7), X('', 9), link, X('', 13)]);        // 1225-1235
    const base = d.linked_doc_id && byId.get(d.linked_doc_id), bCode = base && CODE[base.doc_type];
    (d.lines || []).forEach((l, n) => lines.push([N(code, 3), no, N(n + 1, 4), N(bCode || 0, 3), X(bCode ? base.number : '', 20), '0', X('', 20),   // 1253-1259
      X(l.description, 30), X('', 50), X('', 30), X(l.unit || 'יחידה', 20), S(l.qty, 12, 4), A(r2(+l.price / k)), A(0),                              // 1260-1266
      A(r2(+l.qty * +l.price / k)), N(Math.round(+d.vat_rate * 100), 4), X('', 7), day, link, X('', 7), X('', 21)]));                               // 1267-1275
    (d.payments || []).forEach((p, n) => { const ch = p.method === 'check'; pays.push([N(code, 3), no, N(n + 1, 4), String(PAY[p.method] || 9),       // 1303-1306
      N(ch ? p.bank : 0, 10), N(ch ? p.branch : 0, 10), N(ch ? p.account : 0, 15), N(ch ? p.ref : 0, 10), ch || p.method === 'credit' ? D(p.date || d.doc_date) : N(0, 8),   // 1307-1311
      A(p.amount), '0', X('', 20), '0', X('', 7), day, link, X('', 60)]); });                     // 1312-1324
  });
  lines.forEach(f => put('D110', f)); pays.forEach(f => put('D120', f));
  put('Z900', [key, CONST, N(out.length + 1, 15), X('', 50)]);                                   // 1153-1156

  const ini = [rec('A000', ['A000', X('', 5), N(out.length, 15), id, key, CONST, N(software.registration, 8), X(software.name, 20), X(software.version, 20), N(software.producer_id, 9), X(software.producer, 20),   // 1000-1010
    '2', X(path, 50), '2', '1', N(business.entity_type === 'company' ? id : 0, 9), N(taxId(business.withholding_file), 9), X('', 10),            // 1011-1017: multi-year, double entry, balanced per entry
    X(business.legal_name, 50), X(business.address, 50), X('', 10), X('', 30), X('', 8), N(0, 4), D(from), D(to), t.date, t.time, '0', '1', X('ZIP', 20), 'ILS', '0', X('', 46)]),   // 1018-1035
    ...RECORDS.filter(([c]) => count[c]).map(([c]) => c + N(count[c], 15))];                     // 1050-1051
  const bytes = a => encode(a.map(s => s + '\r\n').join(''));
  return { ini: bytes(ini), data: bytes(out), count, total: out.length, path, key, now, summary: docSummary(docs) };
}

// printed output 2.6 (b): every type in appendix 1, zero when the software does not produce it. Cancelled documents are counted apart.
function docSummary(docs) {
  const m = new Map(DOC_TYPES.map(([c]) => [c, { n: 0, sum: 0, off: 0 }]));
  for (const d of docs) { const x = m.get(CODE[d.doc_type]); if (!x) continue; x.n++; if (d.status === 'cancelled') x.off++; x.sum = r2(x.sum + +d.total); }
  return DOC_TYPES.map(([code, name]) => ({ code, name, ...m.get(code) }));
}
// missing numbers in each series
function gaps(docs) {
  const by = {}; for (const d of docs) (by[d.doc_type] ||= []).push(d.number);
  return Object.entries(by).map(([type, a]) => { a.sort((x, y) => x - y); const have = new Set(a), miss = []; for (let i = a[0]; i < a[a.length - 1]; i++) if (!have.has(i)) miss.push(i); return { type, first: a[0], last: a[a.length - 1], n: a.length, miss }; });
}

/* ---------- ZIP with compression ---------- */
const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
async function zip(files, when = new Date()) {
  const enc = new TextEncoder(), out = [], dir = []; let pos = 0, dl = 0;
  const time = when.getHours() << 11 | when.getMinutes() << 5 | when.getSeconds() >> 1, date = (when.getFullYear() - 1980) << 9 | (when.getMonth() + 1) << 5 | when.getDate();
  for (const [name, b] of files) {
    let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); c = (c ^ 0xFFFFFFFF) >>> 0;
    const z = new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()), n = enc.encode(name);
    const head = central => { const v = new DataView(new ArrayBuffer(central ? 46 : 30)); let o = 0; const u2 = x => { v.setUint16(o, x, true); o += 2; }, u4 = x => { v.setUint32(o, x, true); o += 4; };
      u4(central ? 0x02014b50 : 0x04034b50); if (central) u2(20); u2(20); u2(0x0800); u2(8); u2(time); u2(date); u4(c); u4(z.length); u4(b.length); u2(n.length); u2(0); if (central) { u2(0); u2(0); u2(0); u4(0); u4(pos); } return new Uint8Array(v.buffer); };
    const l = head(false), h = head(true); out.push(l, n, z); dir.push(h, n); pos += l.length + n.length + z.length; dl += h.length + n.length;
  }
  const e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, dl, true); e.setUint32(16, pos, true);
  return new Uint8Array(await new Blob([...out, ...dir, new Uint8Array(e.buffer)]).arrayBuffer());
}
// INI.TXT and the compressed BKMVDATA.zip, inside the folders the instructions ask for
async function bundle(r) { const p = r.path.slice(3).replace(/\\/g, '/'); return zip([[`${p}/INI.TXT`, r.ini], [`${p}/BKMVDATA.zip`, await zip([['BKMVDATA.TXT', r.data]], r.now)]], r.now); }

root.ShrikiOpenCore = { build, bundle, docSummary, gaps, validId, DOC_TYPES, RECORDS, CODE, LEN, il };
})(globalThis);

/* שריקי פלוס — גיבוי מלא להורדה (הגדרות המשרד)
   Everything the signed-in office user may read, as one ZIP: data.xlsx, data/<table>.json, files/<bucket>/...
   Runs in the browser under the normal permissions. A new database table must be added to TABLES. */
(() => {
'use strict';
// table, sheet name, primary key (stable order for paging)
const TABLES = [['clients', 'לקוחות', 'id'], ['acc_documents', 'מסמכים', 'id'], ['acc_expenses', 'הוצאות', 'id'], ['acc_contacts', 'אנשי קשר', 'id'], ['acc_settings', 'הגדרות עסקים', 'client_id'],
  ['acc_accounts', 'חשבונות', 'id'], ['acc_journal', 'פקודות יומן', 'id'], ['acc_entries', 'תנועות בספרים', 'entry_no'], ['acc_payroll', 'שכר', 'id'], ['acc_filings', 'דיווחים', 'id'],
  ['ar_client_tax', 'דוח שנתי - לקוחות', 'client_id'], ['ar_children', 'דוח שנתי - ילדים', 'id'], ['ar_years', 'דוח שנתי - שנים', 'id'], ['ar_year_history', 'דוח שנתי - היסטוריה', 'id'],
  ['ar_client_submissions', 'דוח שנתי - טפסי לקוח', 'id'], ['ar_client_files', 'דוח שנתי - קבצי לקוח', 'id'], ['ar_attachments', 'דוח שנתי - צרופות', 'id'], ['ar_upload_links', 'דוח שנתי - קישורים', 'token'], ['ar_params', 'דוח שנתי - פרמטרים', 'year'], ['ar_settings', 'דוח שנתי - הגדרות', 'key'],
  ['office_fees', 'גביית שכט', 'id'], ['office_fee_plans', 'שכט חודשי', 'client_id'], ['office_pay_links', 'קישורי תשלום', 'id'], ['office_standing_orders', 'הוראות קבע', 'id'], ['office_sumit_payments', 'תשלומי SUMIT', 'sumit_payment_id'], ['debt_installment_requests', 'בקשות פריסה', 'id'],
  ['billing_plans', 'חיוב - מסלולים', 'id'], ['billing_clients', 'חיוב - לקוחות', 'client_id'], ['billing_charges', 'חיוב - חיובים', 'id'], ['billing_payments', 'חיוב - תשלומים', 'id'],
  ['doc_plans', 'מסלולי מנוי', 'id'], ['doc_subscriptions', 'מנויים', 'client_id'], ['doc_dues', 'חיובי מנוי', 'id'],
  ['sign_requests', 'חתימות', 'id'], ['profiles', 'משתמשים', 'id'], ['office_settings', 'הגדרות המשרד', 'key'], ['audit_logs', 'יומן פעולות', 'id'],
  ['mkt_leads', 'שיווק - פניות', 'id'], ['mkt_lead_events', 'שיווק - היסטוריה', 'id'], ['mkt_channels', 'שיווק - ערוצים', 'id'], ['mkt_posts', 'שיווק - פרסומים', 'id'], ['mkt_radar_runs', 'שיווק - סריקות', 'id'],
  // payroll. pay_secrets (encrypted ids and bank accounts) is not readable and is covered by the database backup only
  ['pay_params', 'שכר - פרמטרים', 'id'], ['pay_employers', 'שכר - מעסיקים', 'client_id'], ['pay_employees', 'שכר - עובדים', 'id'], ['pay_terms', 'שכר - תנאי העסקה', 'id'], ['pay_tax101', 'שכר - טופס 101', 'id'], ['pay_components', 'שכר - רכיבים', 'id'],
  ['pay_items', 'שכר - תוספות וניכויים', 'id'], ['pay_attendance', 'שכר - נוכחות', 'id'], ['pay_absences', 'שכר - היעדרויות', 'id'], ['pay_monthly', 'שכר - סיכומי שעות', 'id'], ['pay_reports', 'שכר - סימוני דיווח', 'id'], ['pay_runs', 'שכר - הרצות', 'id'], ['pay_results', 'שכר - תלושים', 'id']];
const BUCKETS = ['acc-files', 'ar-docs', 'sign-docs'];
const PAGE = 1000;
// what a business may back up by itself: its own records only
const OWN = ['clients', 'acc_documents', 'acc_expenses', 'acc_contacts', 'acc_settings', 'acc_accounts', 'acc_entries', 'audit_logs'];

/* ---------- small ZIP writer (no compression; PDFs and images are already compressed) ---------- */
const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = b => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
function zip(files) {
  const enc = new TextEncoder(), out = [], dir = []; let pos = 0, dirLen = 0;
  const d = new Date(), time = d.getHours() << 11 | d.getMinutes() << 5 | d.getSeconds() >> 1, date = (d.getFullYear() - 1980) << 9 | (d.getMonth() + 1) << 5 | d.getDate();
  for (const [name, data] of files) {
    const n = enc.encode(name), b = typeof data === 'string' ? enc.encode(data) : data, c = crc(b);
    const head = (sig, central) => {
      const v = new DataView(new ArrayBuffer(central ? 46 : 30)); let o = 0; const u2 = x => { v.setUint16(o, x, true); o += 2; }, u4 = x => { v.setUint32(o, x, true); o += 4; };
      u4(sig); if (central) u2(20); u2(20); u2(0x0800); u2(0); u2(time); u2(date); u4(c); u4(b.length); u4(b.length); u2(n.length); u2(0);
      if (central) { u2(0); u2(0); u2(0); u4(0); u4(pos); }
      return new Uint8Array(v.buffer);
    };
    const l = head(0x04034b50, false), h = head(0x02014b50, true);
    out.push(l, n, b); dir.push(h, n); pos += l.length + n.length + b.length; dirLen += h.length + n.length;
  }
  if (pos + dirLen > 0xFFFFFFF0 || files.length > 65535) throw new Error('הגיבוי גדול מדי להורדה אחת');
  const e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, dirLen, true); e.setUint32(16, pos, true);
  return new Blob([...out, ...dir, new Uint8Array(e.buffer)], { type: 'application/zip' });
}

async function readTable(sb, t, pk) {
  const by = x => t === 'acc_entries' ? x.order('client_id').order('entry_no').order('line_no') : x.order(pk);
  const rows = []; let total = null;
  for (;;) {
    const { data, error, count } = await by(sb.from(t).select('*', { count: 'exact' })).range(rows.length, rows.length + PAGE - 1);
    if (error) throw new Error(`קריאת ${t} נכשלה: ${error.message}`);
    total = count ?? total; rows.push(...data);
    if (!data.length || (total != null && rows.length >= total) || (total == null && data.length < PAGE)) break;
  }
  if (total != null && rows.length < total) throw new Error(`קריאת ${t} לא הושלמה`);
  return rows;
}
async function listFiles(sb, bucket, dir = '') {
  const found = [];
  for (let off = 0; ; off += PAGE) {
    const { data, error } = await sb.storage.from(bucket).list(dir, { limit: PAGE, offset: off, sortBy: { column: 'name', order: 'asc' } });
    if (error) throw new Error(`קריאת הקבצים נכשלה: ${error.message}`);
    for (const f of data) { const p = dir ? dir + '/' + f.name : f.name; if (f.id) found.push([bucket, p]); else found.push(...await listFiles(sb, bucket, p)); }
    if (data.length < PAGE) return found;
  }
}
const cell = v => v == null ? '' : typeof v === 'object' ? JSON.stringify(v).slice(0, 32000) : typeof v === 'string' ? v.slice(0, 32000) : v;

async function build(sb, step, own) {
  const TT = own ? TABLES.filter(x => OWN.includes(x[0])) : TABLES;
  const files = [], counts = [], missing = [], wb = window.XLSX.utils.book_new(); wb.Workbook = { Views: [{ RTL: true }] };
  for (let i = 0; i < TT.length; i++) {
    const [t, title, pk] = TT[i]; step(`קורא נתונים ${i + 1} מתוך ${TT.length}`);
    const rows = await readTable(sb, t, pk); counts.push([title, t, rows.length]);
    files.push([`data/${t}.json`, JSON.stringify(rows, null, 1)]);
    const keys = rows.length ? Object.keys(rows[0]) : ['אין נתונים'];
    window.XLSX.utils.book_append_sheet(wb, window.XLSX.utils.aoa_to_sheet([keys, ...rows.map(r => keys.map(k => cell(r[k])))]), title);
  }
  const list = []; if (own) list.push(...await listFiles(sb, 'acc-files', own)); else for (const b of BUCKETS) list.push(...await listFiles(sb, b));
  for (let i = 0; i < list.length; i++) {
    const [b, p] = list[i]; step(`מוריד קבצים ${i + 1} מתוך ${list.length}`);
    const { data, error } = await sb.storage.from(b).download(p);
    if (error || !data) missing.push(`${b}/${p}`); else files.push([`files/${b}/${p}`, new Uint8Array(await data.arrayBuffer())]);
  }
  step('אורז את הקובץ');
  files.unshift(['data.xlsx', new Uint8Array(window.XLSX.write(wb, { type: 'array', bookType: 'xlsx' }))]);
  files.unshift(['README.txt', '﻿' + [`גיבוי שריקי פלוס · ${new Date().toLocaleString('he-IL')}`, '', 'data.xlsx - כל הנתונים לצפייה באקסל', 'data - הנתונים המלאים לשחזור', 'files - הקבצים שהועלו', '',
    'לא כלול: מספרי זהות וחשבונות בנק של עובדים (מוצפנים במסד), סיסמאות, ועסקים שלא אישרו למשרד גישה לנתונים שלהם.', '', ...counts.map(c => `${c[0]} (${c[1]}): ${c[2]}`), `קבצים: ${list.length - missing.length} מתוך ${list.length}`, ...(missing.length ? ['', 'קבצים שלא ירדו:', ...missing] : [])].join('\r\n')]);
  return { blob: zip(files), missing, total: counts.reduce((a, c) => a + c[2], 0), got: list.length - missing.length };
}

const KEY = own => 'shriki-backup-' + own;
const readLast = async ({ sb, q }, own) => { if (own) { try { return localStorage.getItem(KEY(own)); } catch (e) { return null; } } return (await q(sb.from('office_settings').select('value').eq('key', 'last_backup_at').maybeSingle()))?.value; };
// section 25(f): a backup in the first week of every quarter
async function remind(X, href, own) {
  const d = new Date(); if (d.getMonth() % 3 || d.getDate() > 7) return;
  const v = await readLast(X, own).catch(() => null), c = document.querySelector('#view .crumb'); if (!c || v && new Date(v) >= new Date(d.getFullYear(), d.getMonth(), 1)) return;
  c.insertAdjacentHTML('afterend', `<div class="alert">השבוע הראשון ברבעון: יש לגבות את מערכת החשבונות ולשמור את הגיבוי במקום נפרד, בישראל. <a href="${href}">לגיבוי</a></div>`);
}
function card(sel, X, own) {
  const { sb, q, toast, fail, confirmBox } = X, box = document.querySelector(sel); if (!box) return;
  box.innerHTML = '<div class="card" style="margin-top:14px"><h3>גיבוי למחשב</h3><p>קובץ אחד עם כל הנתונים באקסל וכל הקבצים שהועלו. כדאי להוריד פעם בשבוע ולשמור במקום בטוח.</p><p class="note" id="bkl"></p><div class="row" style="margin-top:12px"><button class="btn" id="bkb">הורדת גיבוי מלא</button></div><p class="note">בשבוע הראשון של כל רבעון חובה לגבות, ולשמור את הגיבוי בישראל במקום נפרד.' + (own ? '' : ' לא כלול: סיסמאות, ועסקים שלא אישרו למשרד גישה.') + '</p></div>';
  const last = box.querySelector('#bkl'), b = box.querySelector('#bkb');
  const show = v => { last.textContent = v ? 'גיבוי אחרון: ' + new Date(v).toLocaleString('he-IL', { dateStyle: 'short', timeStyle: 'short' }) : 'עדיין לא הורד גיבוי'; };
  readLast(X, own).then(show).catch(() => { });
  b.onclick = async () => {
    if (!await confirmBox('הורדת גיבוי מלא', `הקובץ כולל פרטים אישיים וכספיים${own ? '' : ' של כל הלקוחות'} והוא לא מוגן בסיסמה. להוריד למכשיר הזה?`, 'הורדה')) return;
    b.disabled = true;
    try {
      const r = await build(sb, t => { b.textContent = t + '…'; }, own), d = new Date(), p = n => String(n).padStart(2, '0');
      const a = document.createElement('a'); a.href = URL.createObjectURL(r.blob); a.download = `shriki-backup-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}.zip`; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      if (r.missing.length) toast(`הגיבוי ירד, אבל ${r.missing.length} קבצים חסרים. הרשימה ב-README`, true);
      else { const now = d.toISOString(); toast(`הגיבוי ירד: ${r.total} רשומות ו-${r.got} קבצים`); show(now); if (own) { try { localStorage.setItem(KEY(own), now); } catch (e) { } } else q(sb.from('office_settings').upsert({ key: 'last_backup_at', value: now })).catch(() => { }); }
    } catch (e) { fail(e); }
    b.disabled = false; b.textContent = 'הורדת גיבוי מלא';
  };
}
window.ShrikiBackup = { card, remind, build, TABLES };
})();

/* שריקי פלוס — מסך "מבנה אחיד" ודוחות מודפסים
   Reports: business, period, kind of output, production date, page numbers and an end mark on every print. */
(() => {
'use strict';
const C = window.ShrikiOpenCore, SW = window.SHRIKI_CONFIG.software;
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = n => (Math.round((+n || 0) * 100) / 100).toLocaleString('he-IL', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const int = n => (+n || 0).toLocaleString('he-IL');
const fd = s => s ? String(s).slice(0, 10).split('-').reverse().join('/') : '';
const stamp = d => new Date(d).toLocaleString('he-IL', { timeZone: 'Asia/Jerusalem', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/* ---------- paged report. sections: { title, text, cols: [[name, isNumber]], rows, foot } ---------- */
function report({ title, business, taxId, period, sections, now = new Date(), draft }) {
  document.querySelector('#rp')?.remove();
  const box = document.createElement('div'); box.id = 'rp';
  box.innerHTML = '<div class="rpbar"><button class="btn" data-rp="print">הדפסה / שמירה כ-PDF</button><button class="btn g" data-rp="close">סגירה</button></div><div class="rppages"></div>';
  document.body.append(box); document.body.classList.add('rpon');
  const host = box.querySelector('.rppages'), pages = []; let body;
  const page = () => {
    const p = document.createElement('section'); p.className = 'rpp';
    p.innerHTML = `<header><div><b>${esc(business)}</b><span>מספר עוסק ${esc(taxId)}</span></div><div><b>${esc(title)}</b><span>${esc(period)}</span></div><div><span>הופק ${esc(stamp(now))}</span><span>${esc(SW.name)} מהדורה ${esc(SW.version)}</span></div></header>${draft ? '<div class="rpdraft">טיוטה</div>' : ''}<div class="rpb"></div><footer>עמוד</footer>`;
    host.append(p); pages.push(p); body = p.querySelector('.rpb');
  };
  const full = () => body.scrollHeight > body.clientHeight + 1;
  const add = h => { body.insertAdjacentHTML('beforeend', h); if (full() && body.children.length > 1) { body.lastElementChild.remove(); page(); body.insertAdjacentHTML('beforeend', h); } return body.lastElementChild; };
  page();
  for (const s of sections) {
    if (s.title) add(`<h3>${esc(s.title)}</h3>`);
    for (const t of [].concat(s.text || [])) add(`<p>${esc(t)}</p>`);
    if (!s.cols) continue;
    const head = `<table><thead><tr>${s.cols.map(c => `<th${c[1] ? ' class="n"' : ''}>${esc(c[0])}</th>`).join('')}</tr></thead><tbody></tbody></table>`;
    const tr = (r, tag = 'td') => `<tr>${r.map((v, i) => `<${tag}${s.cols[i][1] ? ' class="n"' : ''}>${esc(v)}</${tag}>`).join('')}</tr>`;
    let tb = add(head).querySelector('tbody');
    const row = h => { tb.insertAdjacentHTML('beforeend', h); if (full()) { tb.lastElementChild.remove(); if (!tb.children.length) tb.parentElement.remove(); page(); body.insertAdjacentHTML('beforeend', head); tb = body.lastElementChild.querySelector('tbody'); tb.insertAdjacentHTML('beforeend', h); } };
    if (s.rows.length) s.rows.forEach(r => row(tr(r))); else row(`<tr><td colspan="${s.cols.length}">אין רישומים בתקופה</td></tr>`);
    if (s.foot) row(tr(s.foot, 'th'));
  }
  add('<p class="rpend">*** סוף הפלט ***</p>');
  pages.forEach((p, i) => p.querySelector('footer').textContent = `עמוד ${i + 1} מתוך ${pages.length}`);
  box.onclick = e => { const a = e.target.dataset.rp; if (a === 'print') window.print(); if (a === 'close') { box.remove(); document.body.classList.remove('rpon'); } };
  box.scrollTop = 0;
}
window.addEventListener('hashchange', () => { document.querySelector('#rp')?.remove(); document.body.classList.remove('rpon'); });

/* ---------- printed outputs ---------- */
const head = (s, from, to) => ({ business: s.legal_name, taxId: s.tax_id, period: `${fd(from)} - ${fd(to)}` });
function print54(s, r, from, to) {
  report({ ...head(s, from, to), title: 'הפקת קבצים במבנה אחיד', now: r.now, sections: [
    { title: 'הפקת קבצים במבנה אחיד עבור:', text: [`מספר עוסק מורשה: ${s.tax_id}`, `שם בית העסק: ${s.legal_name}`] },
    { text: ['ביצוע ממשק פתוח הסתיים בהצלחה.', `הנתונים נשמרו בנתיב הבא: \u2066${r.path}\u2069`, `טווח תאריכים: ${fd(from)} עד ${fd(to)}`] },
    { title: 'פירוט סך סוגי הרשומות שנוצרו בקובץ BKMVDATA.TXT', cols: [['קוד רשומה'], ['תיאור רשומה'], ['סך רשומות', 1]], rows: C.RECORDS.filter(x => r.count[x[0]]).map(([c, n]) => [c, n, int(r.count[c])]), foot: ['', 'סה"כ', int(r.total)] },
    { text: [`הנתונים הופקו באמצעות תוכנת ${SW.name} מהדורה ${SW.version}`, `מספר תעודת רישום: ${SW.registration || 'טרם התקבל'}`, `בתאריך ${stamp(r.now).replace(',', ' בשעה')}`] }] });
}
const docsSection = sum => ({ title: 'סיכום מסמכים לפי סוג', text: 'הסכומים כוללים מע"מ. סוג שהתוכנה אינה מפיקה מופיע באפס.', cols: [['מספר המסמך'], ['סוג המסמך'], ['סה"כ כמותי', 1], ['סה"כ כספי (בש"ח)', 1]], rows: sum.map(x => [x.code, x.name + (x.off ? ` (מתוכם ${x.off} מבוטלים)` : ''), int(x.n), num(x.sum)]) });
const balanceSection = acc => { const t = k => acc.reduce((a, x) => a + (k(x) || 0), 0); return { title: 'מאזן בוחן תנועות', text: 'יתרת זכות מופיעה במינוס.', cols: [['חשבון'], ['שם החשבון'], ['יתרת פתיחה', 1], ['חובה', 1], ['זכות', 1], ['יתרת סגירה', 1]], rows: acc.map(a => [a.key, a.name, num(a.opening), num(a.debit), num(a.credit), num(a.closing)]), foot: ['', 'סה"כ', num(t(a => +a.opening)), num(t(a => +a.debit)), num(t(a => +a.credit)), num(t(a => +a.closing))] }; };
const print26 = (s, r, accounts, from, to) => report({ ...head(s, from, to), title: 'פלט לאימות נתונים - סעיף 2.6', now: r.now, sections: [docsSection(r.summary), balanceSection(accounts)] });

/* ---------- screen ---------- */
async function load(X, cid, from, to) {
  const { sb, q, loadAll } = X, rows = (t, o) => loadAll(() => { let x = sb.from(t).select('*').eq('client_id', cid); for (const k of o) x = x.order(k); return x; });
  const [s, all, contacts, entries, accounts] = await Promise.all([q(sb.from('acc_settings').select('*').eq('client_id', cid).single()), rows('acc_documents', ['created_at', 'id']), rows('acc_contacts', ['code']),
    loadAll(() => sb.from('acc_entries').select('*').eq('client_id', cid).gte('entry_date', from).lte('entry_date', to).order('entry_no').order('line_no')), loadAll(() => sb.rpc('acc_period_accounts', { p_client: cid, p_from: from, p_to: to }).order('parent').order('key'))]);
  accounts.sort((a, b) => a.key.localeCompare(b.key, 'en', { numeric: true }));
  return { s, all, contacts, entries, accounts, docs: all.filter(d => d.doc_date >= from && d.doc_date <= to) };
}
const save = (name, data, type) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type })); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); };

// clients: [{ id, name }]. One business is filled in by itself.
async function page(X, { clients, cid, crumb, DT }) {
  const { view, fail, toast } = X, y = new Date().getFullYear(), today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Jerusalem' });
  view(crumb + `<form class="card" id="of" style="max-width:760px"><h2>הפקת קבצים במבנה אחיד</h2><p class="note">קובצי INI.TXT ו-BKMVDATA.TXT בגרסה 1.31, לפי הוראות רשות המסים.</p>
   <div class="fg" style="margin-top:12px"><label class="f">בית העסק הנבחר<select name="c" required>${clients.length > 1 && !cid ? '<option value="">בחירה</option>' : ''}${clients.map(c => `<option value="${esc(c.id)}" ${c.id === cid ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
   <label class="f">מתאריך<input type="date" name="from" value="${y}-01-01" required></label><label class="f">עד תאריך<input type="date" name="to" value="${today}" max="${today}" required></label>
   <label class="f">הכונן הרצוי למיקום שמירת הנתונים<select name="d">${[...'CDEFGHIJKLMNOPQRSTUVWXYZ'].map(d => `<option>${d}</option>`).join('')}</select></label></div>
   <div class="row" style="margin-top:14px"><button class="btn">הפקת הקבצים</button></div></form><div id="ofr"></div>`);
  const f = document.querySelector('#of'), out = document.querySelector('#ofr'), btn = f.querySelector('button');
  f.oninput = () => { out.innerHTML = ''; };
  f.onsubmit = async e => {
    e.preventDefault(); const from = f.from.value, to = f.to.value; if (to > today) { toast('תאריך הסיום לא יכול להיות עתידי'); return; } btn.disabled = true; btn.textContent = 'מפיק…';
    try {
      const L = await load(X, f.c.value, from, to), r = C.build({ business: L.s, software: SW, docs: L.docs, entries: L.entries, accounts: L.accounts, contacts: L.contacts, byId: new Map(L.all.map(d => [d.id, d])), from, to, drive: f.d.value });
      const gaps = C.gaps(L.all), miss = gaps.filter(g => g.miss.length), big = r.data.length > 4 * 1024 * 1024;
      out.innerHTML = `<div class="card" style="margin-top:14px;max-width:760px"><div class="alert good">ביצוע ממשק פתוח הסתיים בהצלחה.</div><p>לשמירה: מורידים את הקובץ ומחלצים אותו לכונן ${esc(f.d.value)}. הנתיב שייווצר: <bdi dir="ltr">${esc(r.path)}</bdi></p>
       <table><thead><tr><th>קוד רשומה</th><th>תיאור רשומה</th><th class="n">סך רשומות</th></tr></thead><tbody>${C.RECORDS.filter(x => r.count[x[0]]).map(([c, n]) => `<tr><td>${c}</td><td>${n}</td><td class="n">${int(r.count[c])}</td></tr>`).join('')}</tbody><tfoot><tr><td colspan="2">סה"כ</td><td class="n">${int(r.total)}</td></tr></tfoot></table>
       ${SW.registration ? '' : '<div class="alert" style="margin-top:10px">מספר תעודת הרישום עדיין לא הוגדר, ולכן השדה בקובץ מלא באפסים.</div>'}${big ? '<div class="alert">הקובץ גדול מ-4MB. הסימולטור לא יקבל אותו. לבדיקה בסימולטור בחרו תקופה קצרה יותר.</div>' : ''}
       ${miss.length ? miss.map(g => `<div class="alert bad">${esc(DT[g.type])}: חסרים המספרים ${esc(g.miss.slice(0, 30).join(', '))}</div>`).join('') : '<div class="alert good" style="margin-top:10px">בדיקת רצף: אין מספרים חסרים בסדרות המסמכים</div>'}
       <div class="row" style="margin-top:14px"><button class="btn" data-o="zip">הורדת הקבצים</button><button class="btn g" data-o="54">הדפסת דוח ההפקה</button><button class="btn g" data-o="26">הדפסת פלט 2.6</button><button class="btn g" data-o="seq">הדפסת בדיקת רצף</button></div>
       <div class="row" style="margin-top:8px"><button class="btn g s" data-o="ini">INI.TXT</button><button class="btn g s" data-o="txt">BKMVDATA.TXT</button><span class="note">קבצים נפרדים, לבדיקה בסימולטור</span></div></div>`;
      out.onclick = async ev => { const o = ev.target.dataset.o; try {
        if (o === 'zip') save('OPENFRMT.zip', await C.bundle(r), 'application/zip');
        if (o === 'ini') save('INI.TXT', r.ini, 'application/octet-stream'); if (o === 'txt') save('BKMVDATA.TXT', r.data, 'application/octet-stream');
        if (o === '54') print54(L.s, r, from, to); if (o === '26') print26(L.s, r, L.accounts, from, to);
        if (o === 'seq') report({ ...head(L.s, '', ''), period: 'כל המסמכים', title: 'בדיקת רצף מספרי מסמכים', sections: [{ cols: [['סוג המסמך'], ['ממספר', 1], ['עד מספר', 1], ['קיימים', 1], ['מספרים חסרים']], rows: gaps.map(g => [DT[g.type], g.first, g.last, int(g.n), g.miss.length ? g.miss.join(', ') : 'אין']) }] });
      } catch (er) { fail(er); } };
      out.scrollIntoView({ behavior: 'smooth' }); toast('הקבצים מוכנים');
    } catch (er) { fail(er); }
    btn.disabled = false; btn.textContent = 'הפקת הקבצים';
  };
}
window.ShrikiOpen = { page, report, num, int, fd };
})();

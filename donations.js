/* שריקי פלוס — תרומות ישראל: דיווח קבלות על תרומה של עמותות בעלות אישור סעיף 46 לרשות המסים.
   The server side is the "ita" edge function; the report number is written only by it.
   A receipt of a section 46 charity is reported right after it is issued, and again from its screen until a number arrives. */
(() => {
'use strict';
let X = null;   // helpers from app.js: sb, esc, toast, fail, fdate, route
const setCtx = ctx => { X = ctx; };

const required = (d, s) => ['donation', 'donation_cancel'].includes(d.doc_type) && d.status === 'issued' && !!s?.sec46_number;
const missing = (d, s) => required(d, s) && !d.ita_report_number;

async function call(body) {
  const { data, error } = await X.sb.functions.invoke('ita', { body });
  if (error) {
    let msg = error.message;
    try { const j = await error.context.json(); if (j?.error) msg = j.error; } catch (e) { /* keep the generic message */ }
    throw new Error(msg);
  }
  if (data?.error) throw new Error(data.error);
  return data;
}

async function report(docId, quiet) {
  try {
    const r = await call({ action: 'report', doc_id: docId });
    X.toast(r.already ? 'הקבלה כבר דווחה · מספר דיווח ' + r.number : 'התרומה דווחה לרשות המסים · מספר דיווח ' + r.number);
    return r.number;
  } catch (e) {
    X.toast('הדיווח לרשות המסים נכשל: ' + e.message, true);
    if (!quiet) throw e;
    return null;
  }
}

/* before issuing: the Tax Authority takes one payment method per receipt */
function validate(ed, s, pays) {
  if (ed.doc_type !== 'donation' || !s?.sec46_number) return null;
  const used = [...new Set(pays.filter(p => +p.amount).map(p => p.method))];
  if (used.length > 1) return 'בעמותה עם סעיף 46 מפיקים קבלה נפרדת לכל אמצעי תשלום (דרישת רשות המסים)';
  if (used[0] === 'other') return 'אמצעי התשלום "אחר" אינו מוכר בדיווח לרשות המסים. יש לבחור מזומן, צ׳ק, אשראי, העברה או תשלום דיגיטלי';
  return null;
}

/* on the printed receipt, apart from the receipt number */
function printLine(d) {
  if (!['donation', 'donation_cancel'].includes(d.doc_type) || !d.ita_report_number) return '';
  return `<div class="al"><b>פרטי התרומה דווחו לרשות המסים</b> · מספר דיווח: ${X.esc(d.ita_report_number)} · <span dir="ltr">TAX CONFIRMATION NUMBER ${X.esc(d.ita_report_number)}</span></div>`;
}

/* on the receipt screen: state and a retry button */
function viewBox(d, s) {
  if (!required(d, s)) return '';
  if (d.ita_report_number) return `<div class="alert good noprint" style="margin-bottom:12px">דווחה לרשות המסים · מספר דיווח ${X.esc(d.ita_report_number)}${d.ita_reported_at ? ' · ' + X.esc(X.fdate(d.ita_reported_at)) : ''}</div>`;
  return `<div class="alert bad noprint" style="margin-bottom:12px"><b>הקבלה טרם דווחה לרשות המסים.</b> חובה לדווח כל קבלה על תרומה ולקבל מספר דיווח.${d.ita_error ? `<div class="note" style="margin-top:4px">${X.esc(d.ita_error)}</div>` : ''}<div class="row" style="margin-top:8px"><button class="btn s" id="v_ita">דיווח עכשיו</button></div></div>`;
}
function bindView(d) {
  const b = document.getElementById('v_ita'); if (!b) return;
  b.onclick = async () => { b.disabled = true; const n = await report(d.id, true); if (n) X.route(); else b.disabled = false; };
}

/* cancelling a donation receipt: in full (a mistake in the donor's details) or in part (a refund).
   The database keeps the original receipt's date, so the cancellation falls in the same tax year. */
function cancelForm(d, docs, s, done) {
  const { esc, money, PM, r2 } = X;
  const off = r2(docs.filter(x => x.linked_doc_id === d.id && x.doc_type === 'donation_cancel' && x.status === 'issued').reduce((a, x) => a + +x.total, 0));
  const left = r2(+d.total - off);
  if (left <= 0) return X.toast('הקבלה כבר בוטלה במלואה', true);
  if (required(d, s) && !d.ita_report_number) return X.toast('יש לדווח קודם את הקבלה המקורית לרשות המסים, ורק אז לבטל אותה', true);
  const paidBy = (d.payments || []).find(p => +p.amount)?.method || 'transfer';
  X.openModal(`<div class="sh"><h2>ביטול קבלה על תרומה ${esc(d.number)}</h2><button class="x" id="mx" aria-label="סגירה">×</button></div>
   <form id="dcf"><p class="note" style="margin-top:0">יופק מסמך "ביטול קבלה על תרומה" שמתייחס לקבלה ${esc(d.number)}${required(d, s) ? ' ומדווח לרשות המסים' : ''}. הקבלה המקורית נשארת במערכת ולא נמחקת.${off ? ` כבר בוטלו ${money(off)}.` : ''}</p>
   <label class="chk"><input type="radio" name="kind" value="full" checked> ביטול מלא (${money(left)}) — למשל טעות בשם או בת.ז של התורם</label>
   <label class="chk"><input type="radio" name="kind" value="part"> ביטול חלקי — החזר של חלק מהתרומה</label>
   <div class="fg" style="margin-top:10px"><label class="f">סכום הביטול<input name="amount" type="number" step="0.01" min="0.01" max="${left}" value="${left}" readonly></label>
   <label class="f">אמצעי ההחזר<select name="method">${Object.entries(PM).filter(([k]) => !['other', 'check'].includes(k)).map(([k, v]) => `<option value="${k}" ${k === paidBy ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></label>
   <label class="f">תאריך ההחזר<input name="date" type="date" value="${X.today()}"></label><label class="f">אסמכתא<input name="ref"></label></div>
   <label class="f" style="margin-top:8px">סיבת הביטול<input name="notes" required placeholder="למשל: טעות בשם התורם, או החזר לבקשת התורם"></label>
   <p class="note">אחרי ביטול מלא בגלל טעות, מפיקים קבלה חדשה עם הפרטים הנכונים ובתאריך המקורי.</p>
   <div class="row" style="margin-top:12px"><button class="btn r">הפקת הביטול</button></div></form>`);
  document.getElementById('mx').onclick = X.closeModal;
  const f = document.getElementById('dcf');
  f.onchange = () => { const part = f.kind.value === 'part'; f.amount.readOnly = !part; if (!part) f.amount.value = left; };
  f.onsubmit = async e => {
    e.preventDefault();
    const amount = r2(f.amount.value);
    if (!(amount > 0) || amount > left) return X.toast(`סכום הביטול צריך להיות בין 0.01 ל-${money(left)}`, true);
    if (!await X.confirmBox('ביטול קבלה על תרומה', `להפיק ביטול על סך ${money(amount)} לקבלה ${d.number}? לא ניתן לערוך את הביטול אחרי ההפקה.`, 'הפקת הביטול')) return;
    try {
      const row = { client_id: d.client_id, doc_type: 'donation_cancel', doc_date: d.doc_date, linked_doc_id: d.id, contact_id: d.contact_id, customer: d.customer, lines: [], discount: 0, vat_mode: 'exempt',
        payments: [{ method: f.method.value, amount, date: f.date.value || X.today(), ref: f.ref.value.trim() }], notes: f.notes.value.trim() };
      const n = await X.q(X.sb.from('acc_documents').insert(row).select().single());
      X.closeModal(); X.toast(`ביטול ${n.number} הופק`);
      if (required(n, s)) await report(n.id, true);
      done(n.id);
    } catch (er) { X.fail(er); }
  };
}

/* settings: connect the charity (or the office, as authorized representative) to the Tax Authority */
async function card(mountSel, opts) {
  const box = document.querySelector(mountSel); if (!box) return;
  let st = null, cn = null;
  try { st = await call({ action: 'status' }); } catch (e) { st = null; }
  if (opts.clientId) { try { cn = await X.q(X.sb.rpc('ita_my_connection', { p_client: opts.clientId })); } catch (e) { cn = null; } }
  const env = st?.env === 'production' ? '' : ' <span class="tag warn">סביבת בדיקות</span>';
  const own = opts.office ? null : cn?.own, office = cn?.office;
  let h = `<div class="card" style="margin-top:14px"><h3 style="margin-bottom:8px">דיווח תרומות לרשות המסים (תרומות ישראל)${st ? env : ''}</h3>`;
  if (!st?.configured) h += '<p class="note">החיבור למערכת תרומות ישראל עדיין לא הופעל במערכת. המשרד יעדכן כשיהיה זמין.</p>';
  else if (opts.office) {
    h += `<p>${office ? `<span class="tag good">מחובר</span> מאז ${X.esc(X.fdate(office.connected_at))}` : '<span class="tag warn">לא מחובר</span>'}</p>
      <p class="note">חיבור המשרד משמש לדיווח עבור כל עמותה שנתנה למשרד הרשאה באתר רשות המסים ("מתן הרשאה לביצוע פעולות דיגיטליות"). עמותה שהתחברה בעצמה מדווחת בחיבור שלה.</p>
      <div class="row" style="margin-top:10px"><button class="btn${office ? ' g' : ''} s" id="ita_on">${office ? 'התחברות מחדש' : 'התחברות לרשות המסים'}</button>${office ? '<button class="btn r s" id="ita_off">ניתוק</button>' : ''}</div>`;
  } else {
    h += !opts.sec46 ? '<p class="note">הדיווח נדרש רק מעמותה בעלת אישור לפי סעיף 46. הזינו את מספר האישור בהגדרות כדי להפעיל אותו.</p>'
      : `<p>${own ? `<span class="tag good">מחובר</span> מאז ${X.esc(X.fdate(own.connected_at))}` : office ? '<span class="tag good">מדווח דרך המשרד</span>' : '<span class="tag bad">לא מחובר</span>'}</p>
      <p class="note">${own ? 'כל קבלה על תרומה מדווחת אוטומטית עם ההפקה, ומספר הדיווח מודפס עליה.' : office ? 'הקבלות מדווחות דרך החיבור של המשרד. לשם כך העמותה צריכה לתת למשרד הרשאה באתר רשות המסים.' : 'בלי חיבור אי אפשר לדווח את הקבלות. ההתחברות נעשית עם פרטי הכניסה של העמותה באתר רשות המסים.'}</p>
      <div class="row" style="margin-top:10px"><button class="btn${own ? ' g' : ''} s" id="ita_on">${own ? 'התחברות מחדש' : 'התחברות לרשות המסים'}</button>${own ? '<button class="btn r s" id="ita_off">ניתוק</button>' : ''}<a class="btn g s" href="https://www.gov.il/he/service/authorize-certification-perform-digital-operations" target="_blank" rel="noopener">מתן הרשאה למשרד</a></div>`;
  }
  box.innerHTML = h + '</div>';
  const who = opts.office ? { office: true } : { client_id: opts.clientId };
  const on = document.getElementById('ita_on'); if (on) on.onclick = async () => {
    on.disabled = true;
    try { const r = await call({ action: 'connect', ...who, return_to: location.origin + location.pathname + location.hash.split('?')[0] }); location.href = r.url; }
    catch (e) { on.disabled = false; X.fail(e); }
  };
  const off = document.getElementById('ita_off'); if (off) off.onclick = async () => {
    if (!await X.confirmBox('ניתוק מרשות המסים', 'לנתק את החיבור? קבלות חדשות לא ידווחו עד להתחברות מחדש.', 'ניתוק')) return;
    try { await call({ action: 'disconnect', ...who }); X.toast('החיבור נותק'); X.route(); } catch (e) { X.fail(e); }
  };
}

/* back from the Tax Authority sign-in: #/...?ita=ok or ?ita=<message> */
function returned(params) {
  if (!params.ita) return;
  if (params.ita === 'ok') X.toast('החיבור לרשות המסים הושלם'); else X.toast('ההתחברות לרשות המסים לא הושלמה: ' + params.ita, true);
  history.replaceState(null, '', location.pathname + location.hash.replace(/[?&]ita=[^&]*/, ''));
}

window.ShrikiDonations = { setCtx, missing, required, report, validate, printLine, viewBox, bindView, cancelForm, card, returned };
})();

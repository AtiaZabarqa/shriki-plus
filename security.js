/* שריקי פלוס — אבטחת כניסה: אימות דו-שלבי (TOTP), ניתוק אחרי חוסר פעילות, יומן פעילות.
   The database enforces the rules (mfa_ok / is_admin require aal2 when a code is set up);
   this file only guides the user through the screens. */
(() => {
'use strict';
let X = null;               // helpers handed over by app.js
let cache = null;           // { token, state }
const IDLE_MIN = { staff: 30, client: 60 };
let idleT = null, idleOn = false;

const setCtx = ctx => { X = ctx; };

async function state() {
  const tok = X.S.session?.access_token || '';
  if (cache && cache.token === tok) return cache.state;
  const { data: aal } = await X.sb.auth.mfa.getAuthenticatorAssuranceLevel();
  let st = { aal: aal?.currentLevel || 'aal1', next: aal?.nextLevel || 'aal1', has_factor: aal?.nextLevel === 'aal2', is_staff: false, staff_mfa_required: false };
  try { const { data } = await X.sb.rpc('my_security_state'); if (data) st = { ...st, ...data, next: st.next }; } catch (e) { /* before the migration: nothing extra */ }
  cache = { token: tok, state: st };
  return st;
}
const reset = () => { cache = null; };

/* what has to happen before the app may load data: 'challenge' | 'enroll' | null */
async function gate() {
  const st = await state();
  if (st.next === 'aal2' && st.aal !== 'aal2') return 'challenge';
  if (st.is_staff && st.staff_mfa_required && !st.has_factor) return 'enroll';
  return null;
}

async function totpFactor() {
  const { data, error } = await X.sb.auth.mfa.listFactors();
  if (error) throw error;
  return (data?.totp || []).find(f => f.status === 'verified') || null;
}

function codeInput(id) {
  return `<label class="f">קוד בן 6 ספרות מאפליקציית האימות<input id="${id}" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required style="letter-spacing:6px;font-size:22px;text-align:center;direction:ltr"></label>`;
}

/* login step 2 */
async function pageChallenge() {
  X.authShell(`<h2 style="font-size:26px">אימות דו-שלבי</h2><p class="note" style="margin:6px 0 18px">פתחו את אפליקציית האימות (Google Authenticator, Microsoft Authenticator וכו׳) והזינו את הקוד של שריקי פלוס.</p>
   <form id="mfaf">${codeInput('mfac')}<button class="btn" style="width:100%;margin-top:16px">אימות</button></form>
   <div class="row" style="justify-content:space-between;margin-top:14px"><a href="#" id="mfaout">יציאה</a></div>`);
  setTimeout(() => document.getElementById('mfac')?.focus(), 50);
  document.getElementById('mfaout').onclick = async e => { e.preventDefault(); await X.sb.auth.signOut(); };
  document.getElementById('mfaf').onsubmit = async e => {
    e.preventDefault();
    const code = document.getElementById('mfac').value.trim();
    try {
      const f = await totpFactor(); if (!f) throw new Error('לא נמצא אמצעי אימות לחשבון');
      const { error } = await X.sb.auth.mfa.challengeAndVerify({ factorId: f.id, code });
      if (error) return X.toast(/invalid|expired/i.test(error.message) ? 'הקוד שגוי או שפג תוקפו' : error.message, true);
      reset(); X.S.profile = null; X.route();
    } catch (er) { X.fail(er); }
  };
}

/* set up a new authenticator; forced=true when the office requires it before entry */
async function pageEnroll(forced) {
  // clear half-finished attempts, otherwise a new enrolment is refused
  try { const { data } = await X.sb.auth.mfa.listFactors(); for (const f of (data?.all || []).filter(f => f.status !== 'verified')) await X.sb.auth.mfa.unenroll({ factorId: f.id }); } catch (e) { /* ignore */ }
  const { data, error } = await X.sb.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'שריקי פלוס ' + new Date().toISOString().slice(0, 10) });
  if (error) return X.fail(error);
  // the QR arrives as "data:image/svg+xml;utf-8,<svg…>" with raw markup; re-encode it so every browser shows it
  let qr = String(data.totp.qr_code || '');
  const at = qr.indexOf('<svg');
  if (at >= 0) qr = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(qr.slice(at));
  const html = `<h2 style="font-size:24px">הפעלת אימות דו-שלבי</h2>
   ${forced ? '<div class="alert">המשרד מחייב אימות דו-שלבי לכל אנשי הצוות. יש להפעיל אותו כדי להמשיך.</div>' : ''}
   <ol style="margin:10px 0 14px;padding-inline-start:20px;line-height:1.8"><li>התקינו אפליקציית אימות בטלפון (Google Authenticator או Microsoft Authenticator).</li><li>סרקו את הקוד, או הזינו את המפתח ידנית.</li><li>הזינו את הקוד בן 6 הספרות שמופיע באפליקציה.</li></ol>
   <div style="text-align:center"><img src="${X.esc(qr)}" alt="קוד QR להגדרת אימות" style="width:190px;height:190px;background:#fff;padding:8px;border-radius:12px;border:1px solid var(--line)"></div>
   <p class="note" style="text-align:center;direction:ltr;word-break:break-all;user-select:all">${X.esc(data.totp.secret)}</p>
   <form id="enf">${codeInput('enc')}<button class="btn" style="width:100%;margin-top:14px">הפעלה</button></form>
   ${forced ? '<div class="row" style="margin-top:14px"><a href="#" id="enout">יציאה</a></div>' : '<div class="row" style="margin-top:14px"><button class="btn g" id="encancel" type="button">ביטול</button></div>'}`;
  if (forced) X.authShell(html); else X.openModal(`<div class="sh"><h2>אבטחת החשבון</h2><button class="x" id="mx" aria-label="סגירה">×</button></div>${html}`);
  const mx = document.getElementById('mx'); if (mx) mx.onclick = X.closeModal;
  const cn = document.getElementById('encancel'); if (cn) cn.onclick = async () => { try { await X.sb.auth.mfa.unenroll({ factorId: data.id }); } catch (e) { /* ignore */ } X.closeModal(); };
  const out = document.getElementById('enout'); if (out) out.onclick = async e => { e.preventDefault(); await X.sb.auth.signOut(); };
  document.getElementById('enf').onsubmit = async e => {
    e.preventDefault();
    const { error: er } = await X.sb.auth.mfa.challengeAndVerify({ factorId: data.id, code: document.getElementById('enc').value.trim() });
    if (er) return X.toast(/invalid|expired/i.test(er.message) ? 'הקוד שגוי. נסו את הקוד הבא שמופיע באפליקציה' : er.message, true);
    reset(); X.closeModal(); X.toast('האימות הדו-שלבי הופעל'); X.S.profile = null; X.route();
  };
}

/* card for the settings screens (business and office) */
async function card(mountSel, opts = {}) {
  const box = document.querySelector(mountSel); if (!box) return;
  let f = null; try { f = await totpFactor(); } catch (e) { /* ignore */ }
  const st = await state();
  let h = `<div class="card" style="margin-top:14px"><h3 style="margin-bottom:8px">אבטחת החשבון</h3>
    <p>אימות דו-שלבי: ${f ? '<span class="tag good">פעיל</span>' : '<span class="tag warn">כבוי</span>'}</p>
    <p class="note">${f ? 'בכל כניסה תתבקשו להזין קוד מאפליקציית האימות. גם מי שיודע את הסיסמה לא יוכל להיכנס בלי הטלפון שלכם.' : 'מומלץ מאוד: גם אם הסיסמה תדלוף, אי אפשר יהיה להיכנס לחשבון בלי קוד מהטלפון שלכם.'}</p>
    <div class="row" style="margin-top:10px">${f ? '<button class="btn r s" id="mfaoff">כיבוי אימות דו-שלבי</button>' : '<button class="btn" id="mfaon">הפעלת אימות דו-שלבי</button>'}</div>`;
  if (opts.office) {
    h += `<hr style="margin:16px 0;border:0;border-top:1px solid var(--line)"><h3 style="margin-bottom:8px">חובת אימות דו-שלבי לצוות המשרד</h3>
      <p>${st.staff_mfa_required ? '<span class="tag good">מופעלת</span> כל איש צוות חייב קוד כדי לגשת לנתוני הלקוחות.' : '<span class="tag warn">כבויה</span> אנשי צוות יכולים להיכנס עם סיסמה בלבד.'}</p>
      ${st.staff_mfa_required ? '<button class="btn g s" id="reqoff" style="margin-top:8px">ביטול החובה</button>' : f ? '<button class="btn s" id="reqon" style="margin-top:8px">הפעלת החובה לכל הצוות</button>' : '<p class="note">כדי להפעיל את החובה, הפעילו קודם אימות דו-שלבי בחשבון שלכם.</p>'}`;
  }
  box.innerHTML = h + '</div>';
  const on = document.getElementById('mfaon'); if (on) on.onclick = () => pageEnroll(false);
  const off = document.getElementById('mfaoff'); if (off) off.onclick = async () => {
    if (st.is_staff && st.staff_mfa_required) return X.toast('המשרד מחייב אימות דו-שלבי לצוות. יש לבטל קודם את החובה.', true);
    if (!await X.confirmBox('כיבוי אימות דו-שלבי', 'לכבות את האימות הדו-שלבי? החשבון יהיה מוגן בסיסמה בלבד.', 'כיבוי')) return;
    const { error } = await X.sb.auth.mfa.unenroll({ factorId: f.id }); if (error) return X.fail(error);
    await X.sb.auth.refreshSession(); reset(); X.toast('האימות הדו-שלבי כובה'); X.route();
  };
  const setReq = v => async () => {
    if (!await X.confirmBox(v === 'on' ? 'חובת אימות לצוות' : 'ביטול החובה', v === 'on' ? 'מרגע זה כל איש צוות יידרש להפעיל אימות דו-שלבי לפני שיוכל לגשת לנתוני לקוחות. להמשיך?' : 'לבטל את חובת האימות הדו-שלבי לצוות?', 'אישור')) return;
    try { await X.q(X.sb.from('office_settings').update({ value: v }).eq('key', 'require_admin_mfa')); reset(); X.toast('נשמר'); X.route(); } catch (er) { X.fail(er); }
  };
  const ro = document.getElementById('reqon'); if (ro) ro.onclick = setReq('on');
  const rf = document.getElementById('reqoff'); if (rf) rf.onclick = setReq('off');
}

/* office: recent activity log */
const ACT = { insert: 'יצירה', update: 'עדכון', delete: 'מחיקה' };
const ENT = { clients: 'תיק לקוח', profiles: 'משתמש', acc_settings: 'פרטי עסק', acc_documents: 'מסמך', acc_expenses: 'הוצאה', acc_journal: 'פקודת יומן', acc_payroll: 'שכר', office_settings: 'הגדרות משרד', sign_requests: 'בקשת חתימה', office_standing_orders: 'הוראת קבע', office_pay_links: 'קישור תשלום', office_fees: 'שכר טרחה', office_fee_plans: 'תוכנית שכ"ט', billing_clients: 'חיוב לקוח', debt_installment_requests: 'בקשת פריסה', ar_upload_links: 'קישור העלאה' };
async function auditCard(mountSel, clientId) {
  const box = document.querySelector(mountSel); if (!box) return;
  let rows = [];
  try { let x = X.sb.from('audit_logs').select('at,actor_id,actor_role,action,entity,entity_id,client_id,changes,ip').order('at', { ascending: false }).limit(60); if (clientId) x = x.eq('client_id', clientId); rows = await X.q(x); }
  catch (e) { box.innerHTML = ''; return; }
  const who = r => r.actor_id ? (r.actor_id === X.S.session?.user?.id ? 'את/ה' : 'משתמש ' + r.actor_id.slice(0, 8)) : (r.actor_role === 'service_role' ? 'מערכת' : '—');
  const what = r => r.action === 'update' ? Object.keys(r.changes || {}).slice(0, 4).join(', ') : '';
  box.innerHTML = `<div class="card" style="margin-top:14px"><h3 style="margin-bottom:10px">יומן פעילות</h3>${rows.length ? `<table class="stack"><thead><tr><th>מתי</th><th>מי</th><th>פעולה</th><th>שדות</th><th>IP</th></tr></thead><tbody>${rows.map(r => `<tr><td>${X.esc(new Date(r.at).toLocaleString('he-IL'))}</td><td>${X.esc(who(r))}</td><td>${X.esc((ACT[r.action] || r.action) + ' · ' + (ENT[r.entity] || r.entity))}</td><td style="direction:ltr;text-align:right">${X.esc(what(r))}</td><td style="direction:ltr">${X.esc(r.ip || '')}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">אין עדיין פעילות ביומן.</div>'}</div>`;
}

/* sign out after a period without activity */
function idle() {
  if (idleOn) return; idleOn = true;
  const kick = () => {
    clearTimeout(idleT);
    if (!X?.S?.session) return;
    const min = X.S.profile?.role === 'admin' ? IDLE_MIN.staff : IDLE_MIN.client;
    idleT = setTimeout(async () => { if (!X.S.session) return; await X.sb.auth.signOut(); X.toast('נותקת מהמערכת אחרי זמן ללא פעילות', true); }, min * 60 * 1000);
  };
  ['click', 'keydown', 'touchstart', 'scroll'].forEach(ev => document.addEventListener(ev, kick, { passive: true }));
  kick();
}

window.ShrikiSecurity = { setCtx, gate, pageChallenge, pageEnroll, card, auditCard, idle, reset };
})();

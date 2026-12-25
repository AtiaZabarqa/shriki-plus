/* שריקי פלוס — מסלולי מנוי להפקת מסמכים
   Client screen: #/biz/plan. Office screen: #/office/plans.
   Rules (counting, prices, monthly charges, blocking) live in the database: docplan_* functions. */
(() => {
'use strict';
const VAT = 0.18;
const LOGO = new URL('brand/logo.png', (document.currentScript && document.currentScript.src) || location.href).href;
const css = `.asbrand{background:#fff;border:1px solid var(--line);border-radius:16px;overflow:hidden;margin-bottom:20px}.asbrand img{display:block;width:min(300px,78%);margin:20px 22px}.asbrand::after{content:"";display:block;height:6px;background:linear-gradient(90deg,#0078c2,#02d8c8)}
.plan .pr{color:var(--blue2)}.plan.cur{background:var(--soft)}
.plans{display:grid;grid-template-columns:repeat(auto-fit,minmax(235px,1fr));gap:14px}
.plan{display:flex;flex-direction:column;gap:6px}.plan.cur{border:2px solid var(--blue);padding:17px}
.plan .pr{font:600 34px/1.1 Rubik,sans-serif;margin-top:6px}.plan .pr small{font:500 15px Heebo,sans-serif;color:var(--mut)}
.plan ul{margin:8px 0 14px;padding-inline-start:18px;flex:1}.plan .btn{width:100%}
.lock{border:2px solid var(--bad);text-align:center;padding:32px 20px}.lock svg{width:56px;height:56px;color:var(--bad)}.lock .sumd{font:600 38px/1.1 Rubik,sans-serif;color:var(--blue2);margin:14px 0 4px}
.meter{height:12px;border-radius:99px;background:var(--line);overflow:hidden;margin:12px 0 8px}.meter i{display:block;height:100%;background:linear-gradient(90deg,#02d8c8,#0078c2)}.meter.over i{background:var(--warn)}
.pub{--pad:max(5vw,16px)}.pub>*{padding-inline:max(var(--pad),calc((100% - 1200px)/2))}
.pub header{display:flex;align-items:center;gap:10px;padding-block:14px;background:#fff}.pub header img{display:block;height:46px;width:auto;max-width:46vw;object-fit:contain}
.pub .hero{background:linear-gradient(135deg,#005f99,#0078c2 45%,#02b9c6);color:#fff;padding-block:clamp(32px,5vw,64px);display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,.85fr);gap:clamp(24px,5vw,64px);align-items:center}
.pub .hero h1{font-size:clamp(32px,5vw,52px);line-height:1.08}.pub .hero p{font-size:18px;margin:16px 0 22px;max-width:34em}
.pub .hero .btn{background:#fff;color:var(--blue2);border-color:#fff;min-height:50px;font-size:17px;padding-inline:26px}.pub .hero .btn.o{background:none;color:#fff}
.pub .inv{background:#fff;color:var(--ink);border-radius:14px;padding:22px;box-shadow:0 24px 60px #00304e59;transform:rotate(-2deg);max-width:370px;width:100%;justify-self:center}
.pub .inv div{display:flex;justify-content:space-between;gap:12px;padding:8px 0;border-bottom:1px solid var(--line)}.pub .inv div:last-of-type{border:0;font:600 22px Rubik,sans-serif;color:var(--blue2);padding-top:14px}.pub .inv .ok{display:inline-block;margin-top:8px}
.pub section{padding-block:clamp(30px,4.5vw,56px)}.pub section>h2{font-size:clamp(25px,3vw,34px)}.pub section>p{margin:8px 0 22px;color:var(--mut);font-size:17px}
.pub .plans{gap:16px;align-items:stretch}.pub .plan{padding:22px;position:relative}.pub .plan.best{border:2px solid var(--blue);box-shadow:0 14px 36px #0078c22e}.pub .best .flag{position:absolute;top:-14px;inset-inline-start:20px;background:var(--blue);color:#fff;border-radius:99px;padding:3px 14px;font-size:14px;font-weight:600}
.pub .plan .pr{font-size:42px}.pub .plan ul,.pub .inc{list-style:none;padding:0}.pub li{display:flex;gap:9px;padding:4px 0}.pub li::before{content:"✓";color:var(--good);font-weight:700}.pub .soon{font-size:14px;color:var(--mut);margin:0 0 14px}
.pub .white{background:#fff}.pub .inc{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:6px 28px;margin:20px 0 0;font-size:17px}
.pub ol{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:22px;list-style:none;padding:0;margin:22px 0 0;counter-reset:s}.pub ol li{display:block;counter-increment:s}.pub ol li::before{content:counter(s);display:grid;place-items:center;width:38px;height:38px;border-radius:50%;background:linear-gradient(135deg,#02d8c8,#0078c2);color:#fff;margin-bottom:10px}
.pub details{border-bottom:1px solid var(--line);padding:14px 0}.pub summary{cursor:pointer;font-weight:600;font-size:17px}.pub details p{margin:8px 0 0;max-width:65ch}
.pub .end{background:linear-gradient(135deg,#005f99,#02b9c6);color:#fff;text-align:center}.pub .end .btn{background:#fff;color:var(--blue2);border-color:#fff;margin-top:18px;min-height:50px;font-size:17px}
@media(max-width:820px){.pub .hero{grid-template-columns:1fr;padding-block:24px}.pub .inv{display:none}.pub .hero p{margin:10px 0 16px}.pub #plans{padding-top:22px}}`;
let styled = false;
const addCss = () => { if (styled) return; styled = true; const s = document.createElement('style'); s.textContent = css; document.head.append(s); };
const brand = `<div class="asbrand"><img src="${LOGO}" alt="AtiaShriki שירותי חשבונאות לכל עסק"></div>`;
const whole = t => t.replace(/\.00/, '');
const year = p => +p.monthly_price * 12;              // plans are paid once a year, in advance
const yearLine = (p, money) => `בתשלום שנתי אחד של ${whole(money(year(p)))} + מע"מ`;
const limit = p => p.doc_limit ? `עד ${p.doc_limit} מסמכים בחודש` : 'מסמכים ללא הגבלה, בכפוף למדיניות שימוש הוגן';
const feats = (p, esc) => (p.features || '').split('\n').map(t => t.trim()).filter(Boolean).map(t => /\(בקרוב\)$/.test(t) ? `<li>${esc(t.replace(/\s*\(בקרוב\)$/, ''))} <span class="tag mut">בקרוב</span></li>` : `<li>${esc(t)}</li>`).join('');

const mon = d => String(d).slice(0, 7).split('-').reverse().join('/');
const owed = me => (me?.dues || []).reduce((a, d) => a + +d.amount, 0);
// what the signed-in business owes; a failure here never locks anyone out (the database still enforces the block)
async function state(X) { try { return await X.q(X.sb.rpc('docplan_my')); } catch (e) { console.error(e); return null; } }
const bindPay = X => document.querySelectorAll('[data-pay]').forEach(b => b.onclick = async () => {
  b.disabled = true; try { X.go('#/pay/' + await X.q(X.sb.rpc('docplan_pay'))); } catch (e) { b.disabled = false; X.fail(e); }
});
const dueLines = (X, me) => me.dues.map(d => `<div>${X.esc(d.plan_name)} · ${d.yearly ? 'מנוי שנתי מ-' : ''}${mon(d.period)} · ${X.money(d.amount)}${d.extra_docs ? ` (כולל ${d.extra_docs} מסמכים נוספים)` : ''}</div>`).join('');

function blocked(X, me) {
  addCss();
  X.view(brand + `<div class="card lock"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg><h1 style="margin-top:8px">השירות חסום עד להסדרת התשלום</h1><div class="sumd">${X.money(owed(me))}</div><p class="note" style="margin:0 0 14px">כולל מע"מ</p>${dueLines(X, me)}<div class="row" style="justify-content:center;margin-top:20px"><button class="btn" data-pay>תשלום בכרטיס אשראי</button><button class="btn g" data-href="#/biz/docs">המסמכים שלי</button></div><p class="note">השירות נפתח מיד אחרי התשלום. המסמכים שכבר הפקת זמינים לצפייה ולהדפסה. שילמת בדרך אחרת? פנו למשרד.</p></div>`);
  bindPay(X);
}
function banner(X, me) {
  if (!me || me.blocked || !me.dues.length) return;
  document.querySelector('#view main').insertAdjacentHTML('afterbegin', `<div class="alert row" style="margin-bottom:16px"><span class="grow">מנוי שריקי פלוס: ${X.money(owed(me))} לתשלום עד ${X.fdate(me.dues[0].pay_by)}</span><button class="btn s" data-pay>תשלום</button></div>`);
  bindPay(X);
}

// public price page, before sign-in: #/plans
async function page(X, shell) {
  addCss();
  const { sb, q, esc, money } = X, plans = await q(sb.rpc('docplan_public'));
  const low = plans.length ? Math.min(...plans.map(p => +p.monthly_price)) : 0, best = plans.length > 2 ? plans[1].id : null;
  const to = p => X.signedIn ? '#/biz/plan' : '#/join' + (p ? '?plan=' + p.id : '');
  const split = p => { const a = (p.features || '').split('\n').map(t => t.trim()).filter(Boolean), soon = /\s*\(בקרוב\)$/; return [a.filter(t => !soon.test(t)), a.filter(t => soon.test(t)).map(t => t.replace(soon, ''))]; };
  shell(`<div class="pub"><header><img src="${LOGO}" alt="AtiaShriki"><span class="grow"></span>${X.isAdmin ? '<a class="btn o" href="#/office/plans">עריכת מחירים</a>' : ''}${X.signedIn ? `<a class="btn" href="${X.isAdmin ? '#/office' : '#/biz'}">למערכת</a>` : '<a class="btn g" href="#/login">כניסה</a>'}</header>
  <div class="hero"><div><h1>כל החשבוניות של העסק, מסודרות במקום אחד</h1><p>מפיקים חשבונית או קבלה מהטלפון או מהמחשב, ומוצאים כל מסמך בחיפוש אחד.${low ? ` מ-${whole(money(low))} לחודש + מע"מ, בתשלום שנתי.` : ''}</p><div class="row"><a class="btn" href="${to()}">פתיחת חשבון</a><button class="btn o" id="seeplans">למסלולים</button></div></div>
  <div class="inv" aria-hidden="true"><b style="font-size:19px">חשבונית מס/קבלה 20001</b><span class="note" style="display:block;margin:2px 0 8px">לדוגמה · סטודיו אור</span><div><span>עיצוב לוגו</span><span>₪1,000.00</span></div><div><span>מע"מ 18%</span><span>₪180.00</span></div><div><span>סה"כ</span><span>₪1,180.00</span></div><span class="tag good ok">שולם</span></div></div>
  <section id="plans"><h2>בוחרים לפי כמות המסמכים</h2><p>משלמים פעם בשנה. אפשר לבקש מעבר למסלול אחר בכל זמן.</p><div class="plans">${plans.map(p => { const [has, soon] = split(p); return `<div class="card plan ${p.id === best ? 'best' : ''}">${p.id === best ? '<span class="flag">המומלץ שלנו</span>' : ''}<h3 style="font-size:19px">${esc(p.name)}</h3><div class="pr">${whole(money(p.monthly_price))} <small>לחודש</small></div><span style="font-weight:600">${yearLine(p, money)}</span><span class="note" style="margin:0">${money(year(p) * (1 + VAT))} לשנה כולל מע"מ</span><ul><li><b>${limit(p)}</b></li>${has.map(t => `<li>${esc(t)}</li>`).join('')}${p.doc_limit && +p.extra_price ? `<li>מסמך נוסף: ${money(p.extra_price)} + מע"מ</li>` : ''}</ul>${soon.length ? `<p class="soon"><b>בקרוב:</b> ${soon.map(esc).join(', ')}</p>` : ''}<a class="btn ${p.id === best ? '' : 'o'}" href="${to(p)}">בחירת המסלול</a></div>`; }).join('')}</div></section>
  <section class="white"><h2>בכל מסלול מקבלים</h2><ul class="inc"><li>חשבוניות, קבלות, חשבונות עסקה והצעות מחיר, לפי סוג העסק</li><li>חיפוש לפי לקוח, מספר, סכום או תאריך</li><li>מסמכים שהופקו נשמרים ולא ניתנים למחיקה</li><li>הלוגו והפרטים של העסק על כל מסמך</li><li>ייצוא רשימת המסמכים לאקסל</li><li>אפשרות להתחבר למשרד עטיה שריקי</li></ul></section>
  <section><h2>איך מצטרפים</h2><ol><li><b>פותחים חשבון</b><br>פרטי העסק ואישור במייל.</li><li><b>המשרד מאשר את המסלול</b><br>השנה מתחילה ביום האישור.</li><li><b>משלמים ומפיקים</b><br>תשלום מאובטח בכרטיס אשראי, פעם בשנה.</li></ol></section>
  <section class="white"><h2>שאלות נפוצות</h2><details open><summary>מה קורה אם עברתי את כמות המסמכים?</summary><p>ממשיכים להפיק כרגיל. המסמכים הנוספים מתווספים לחיוב של החודש הבא, לפי המחיר שמופיע במסלול.</p></details><details><summary>איך משלמים?</summary><p>בתשלום אחד לשנה מראש. המחיר לחודש מוצג לשם השוואה. לקראת סוף השנה נפתח חיוב לשנה הבאה, לפי המחיר שיהיה בתוקף אז.</p></details><details><summary>מה קורה אם לא שילמתי בזמן?</summary><p>אחרי מועד התשלום אי אפשר להפיק מסמכים חדשים עד להסדרת התשלום. המסמכים שכבר הפקתם נשארים זמינים לצפייה ולהדפסה.</p></details><details><summary>אפשר להחליף מסלול?</summary><p>כן. שולחים בקשה מתוך המערכת, ומשלמים רק את ההפרש היחסי עד סוף השנה, בחיוב של החודש הבא. במעבר למסלול זול יותר ההפרש נזקף לזכותכם בחיובים הבאים.</p></details><details><summary>המשרד רואה את הנתונים שלי?</summary><p>רק אם אישרתם לו גישה, ואפשר לשנות את זה בכל רגע. לצורך החיוב המשרד רואה את שם העסק ואת מספר המסמכים.</p></details></section>
  <section class="end"><h2>מוכנים להתחיל?</h2><a class="btn" href="${to()}">פתיחת חשבון</a></section></div>`);
  $('#seeplans').onclick = () => $('#plans').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
  window.scrollTo(0, 0);
}

async function client(X, me) {
  addCss();
  const { sb, q, view, crumb, esc, money, fdate, confirmBox, toast, fail, route } = X;
  const plans = await q(sb.from('doc_plans').select('*').eq('active', true).order('sort'));
  if (!me) me = await q(sb.rpc('docplan_my'));
  const p = me.plan, used = me.used, lim = p?.doc_limit, over = lim ? Math.max(0, used - lim) : 0;
  const status = me.included
    ? `<h2>כלול בשירות המשרד</h2><p>הפקת המסמכים כלולה בליווי החודשי שלך, ללא תשלום נוסף.</p><p class="note">הפקת ${used} מסמכים החודש.</p>`
    : p ? `<h2>${esc(p.name)}</h2>${lim ? `<div class="meter ${over ? 'over' : ''}" role="img" aria-label="${used} מתוך ${lim} מסמכים"><i style="width:${Math.min(100, used / lim * 100)}%"></i></div><b>${used} מתוך ${lim} מסמכים החודש</b>` : `<b>${used} מסמכים החודש</b>`}
      ${over ? `<div class="alert" style="margin:12px 0 0">${over} מסמכים מעל המסלול. ${money(over * p.extra_price)} + מע"מ יתווספו לחיוב של החודש הבא.</div>` : ''}
      <p class="note">${me.legacy_price != null ? `${money(me.legacy_price)} לחודש לפני מע"מ, בתשלום חודשי` : `${whole(money(p.monthly_price))} לחודש, ${yearLine(p, money)}${me.renews_on ? ' · חידוש ב-' + fdate(me.renews_on) : ''}`}${me.start_date ? ' · פעיל מ-' + fdate(me.start_date) : ''}</p>`
    : `<h2>עדיין לא נבחר מסלול</h2><p>הפקת ${used} מסמכים החודש. בחרו מסלול, והמשרד יאשר אותו.</p>`;
  const pay = me.dues.length ? `<div class="card" style="margin-bottom:16px${me.blocked ? ';border:2px solid var(--bad)' : ''}"><div class="row"><div class="grow"><h2>${me.blocked ? 'השירות חסום עד להסדרת התשלום' : 'לתשלום עד ' + fdate(me.dues[0].pay_by)}</h2><div class="note">${dueLines(X, me)}</div></div><button class="btn" data-pay>תשלום ${money(owed(me))}</button></div></div>`
    : p && !me.included ? '<div class="alert good" style="margin-bottom:16px">אין חיובים פתוחים</div>' : '';
  const btn = x => x.id === me.plan_id && me.legacy_price == null ? '<button class="btn g" disabled>המסלול שלך</button>'
    : x.id === me.requested_plan_id ? '<button class="btn g" data-plan="">ביטול הבקשה</button>'
    : `<button class="btn ${me.plan_id ? 'o' : ''}" data-plan="${x.id}">${x.id === me.plan_id ? 'מעבר לתשלום שנתי' : me.plan_id ? 'מעבר למסלול' : 'בחירת מסלול'}</button>`;
  view(brand + crumb('המסלול שלי', '', '#/biz') + pay + `<div class="card" style="margin-bottom:22px">${status}</div>` + (me.included ? '' :
    `${me.requested_plan_id ? '<div class="alert blue">הבקשה נשלחה וממתינה לאישור המשרד.</div>' : ''}<div class="plans">${plans.map(x => `<div class="card plan ${x.id === me.plan_id ? 'cur' : ''}"><h2>${esc(x.name)}</h2><div class="pr">${whole(money(x.monthly_price))} <small>לחודש</small></div><span style="font-weight:600">${yearLine(x, money)}</span><span class="note" style="margin:0">${money(year(x) * (1 + VAT))} לשנה כולל מע"מ</span><ul><li>${limit(x)}</li>${x.doc_limit && +x.extra_price ? `<li>מסמך נוסף: ${money(x.extra_price)} + מע"מ</li>` : ''}<li>כל סוגי המסמכים כלולים</li>${feats(x, esc)}</ul>${btn(x)}</div>`).join('')}</div>`));
  bindPay(X);
  document.querySelectorAll('[data-plan]').forEach(b => b.onclick = async () => {
    const x = plans.find(v => v.id === b.dataset.plan);
    if (x && !await confirmBox(x.name, `לשלוח למשרד בקשה למסלול ${x.name} ${yearLine(x, money)}? ${me.legacy_price != null ? 'השנה תתחיל ב-1 בחודש שאחרי האישור.' : me.plan_id ? 'ההפרש היחסי עד סוף השנה יחושב בחיוב הבא.' : 'השנה מתחילה ביום האישור, והתשלום מראש לכל השנה.'} אם התשלום לא ישולם במועד, הפקת מסמכים חדשים תיחסם עד לתשלום. לצורך החיוב המשרד יראה את שם העסק ואת מספר המסמכים החודשי.`, 'שליחת בקשה')) return;
    try { await q(sb.rpc('docplan_request', { p_plan: x ? x.id : null })); toast(x ? 'הבקשה נשלחה למשרד' : 'הבקשה בוטלה'); route(); } catch (e) { fail(e); }
  });
}

const PAYM = { transfer: 'העברה בנקאית', cash: 'מזומן', check: "צ'ק", bit: 'ביט / פייבוקס', other: 'אחר', recorded: 'כבר נרשם בגביית שכ"ט' };
async function office(X) {
  addCss();
  const { sb, q, view, crumb, esc, money, fdate, openModal, closeModal, confirmBox, toast, fail, route, go, csv } = X;
  const month = /^\d{4}-\d{2}$/.test(X.params.m || '') ? X.params.m : X.today().slice(0, 7);
  const [plans, rows, gs] = await Promise.all([q(sb.from('doc_plans').select('*').order('sort')), q(sb.rpc('docplan_board', { p_month: month + '-01' })), q(sb.from('office_settings').select('*').eq('key', 'docplan_grace_days').maybeSingle())]);
  const grace = gs?.value ?? '7', sum = (a, k) => a.reduce((t, r) => t + +(r[k] || 0), 0);
  const req = rows.filter(r => r.requested_plan_id), lock = rows.filter(r => r.blocked), paid = rows.filter(r => r.due_status === 'paid'), dues = rows.filter(r => r.due);
  const name = id => plans.find(p => p.id === id)?.name || '';
  const tag = r => r.requested_plan_id ? `<span class="tag warn">ביקש/ה ${esc(name(r.requested_plan_id))}</span>` : r.included ? '<span class="tag mut">כלול בשירות</span>' : r.plan_id ? `<span class="tag">${esc(r.plan_name)}</span><div class="note" style="margin:2px 0 0">${r.legacy_price != null ? 'תשלום חודשי, ' + money(r.legacy_price) : 'חידוש ב-' + fdate(r.renews_on)}</div>` : '<span class="tag mut">ללא מסלול</span>';
  const pst = r => r.blocked ? `<span class="tag bad">חסום · חוב ${money(r.owed)}</span>` : +r.owed ? `<span class="tag warn">${money(r.owed)} עד ${fdate(r.pay_by)}</span>` : r.due_status === 'paid' ? '<span class="tag good">שולם</span>' : r.due_status === 'waived' ? '<span class="tag mut">החיוב בוטל</span>' : '—';
  view(brand + crumb('מסלולים ומנויים', '', '#/office') +
    `<div class="row" style="margin-bottom:14px;align-items:flex-end"><label class="f">חודש<input type="month" id="pm" value="${month}"></label><label class="f">ימים לתשלום לפני חסימה<input type="number" id="pg" min="0" max="28" value="${esc(grace)}" style="max-width:150px"></label><span class="grow"></span><button class="btn o" id="pcsv" ${dues.length ? '' : 'disabled'}>ייצוא חיובים</button></div>
    <div class="k4" style="margin-bottom:22px"><div class="card kpi"><small>שולם עבור החודש</small><b>${money(sum(paid, 'due'))}</b><em>כולל מע"מ</em></div><div class="card kpi"><small>חובות פתוחים</small><b>${money(sum(rows, 'owed'))}</b><em>כולל מע"מ, מכל החודשים</em></div><div class="card kpi"><small>לקוחות חסומים</small><b>${lock.length}</b></div><div class="card kpi"><small>בקשות לאישור</small><b>${req.length}</b></div></div>
    <div class="sect"><h2>המסלולים והמחירים</h2><div class="row"><a class="btn o" href="#/plans">צפייה בעמוד המחירים</a><button class="btn" id="padd">+ הוספת מסלול</button></div></div><div class="plans" style="margin-bottom:24px">${plans.map(p => `<div class="card plan"><div class="row"><h3 class="grow">${esc(p.name)}</h3>${p.active ? '' : '<span class="tag mut">מוסתר</span>'}</div><div class="pr">${whole(money(p.monthly_price))} <small>לחודש</small></div><span class="note" style="margin:0">${yearLine(p, money)}</span><ul><li>${limit(p)}</li>${p.doc_limit && +p.extra_price ? `<li>מסמך נוסף: ${money(p.extra_price)} + מע"מ</li>` : ''}${feats(p, esc)}</ul><div class="row" style="flex-wrap:nowrap"><button class="btn g s" data-edit="${p.id}">עריכת מחיר</button><button class="btn r s" data-del="${p.id}">הסרה</button></div></div>`).join('') || '<div class="card empty">אין מסלולים. לוחצים "הוספת מסלול".</div>'}</div>
    <div class="sect"><h2>לקוחות</h2><input id="pq" placeholder="חיפוש לקוח" aria-label="חיפוש לקוח" style="max-width:220px"></div><div class="card" style="padding:6px 10px"><table class="stack"><thead><tr><th>לקוח</th><th>מסלול</th><th class="n">מסמכים</th><th>תשלום</th><th>פעולה</th></tr></thead><tbody id="pb"></tbody></table></div>`);
  const draw = () => {
    const s = $('#pq').value.trim(), list = rows.filter(r => !s || (r.business || '').includes(s)), by = id => rows.find(r => r.client_id === id);
    $('#pb').innerHTML = list.map(r => `<tr><td data-l="לקוח"><b>${esc(r.business)}</b></td><td data-l="מסלול">${tag(r)}</td><td class="n" data-l="מסמכים">${r.used}${!r.included && r.doc_limit ? ' / ' + r.doc_limit : ''}</td><td data-l="תשלום">${pst(r)}</td><td data-l="פעולה"><div class="row" style="gap:6px">${+r.owed ? `<button class="btn s" data-settle="${r.client_id}">סימון כשולם</button>` : ''}<button class="btn s ${r.requested_plan_id ? '' : 'g'}" data-set="${r.client_id}">${r.requested_plan_id ? 'אישור' : 'שינוי'}</button></div></td></tr>`).join('') || '<tr><td colspan="5" class="empty">לא נמצאו לקוחות</td></tr>';
    document.querySelectorAll('[data-set]').forEach(b => b.onclick = () => setPlan(by(b.dataset.set)));
    document.querySelectorAll('[data-settle]').forEach(b => b.onclick = () => settle(by(b.dataset.settle)));
  };
  const save = async (p, msg) => { try { await q(p); closeModal(); toast(msg); route(); } catch (e) { fail(e.code === '23503' ? new Error('יש לקוחות במסלול הזה. העבירו אותם למסלול אחר, או הסתירו אותו דרך "עריכה"') : e); } };
  const head = t => `<div class="sh"><h2>${esc(t)}</h2><button type="button" class="x" id="px" aria-label="סגירה">×</button></div>`;
  function setPlan(r) {
    openModal(head(r.business) + `<form id="psf"><label class="f">מסלול<select name="p"><option value="inc">כלול בשירות המשרד</option>${plans.filter(p => p.active || p.id === r.plan_id || p.id === r.requested_plan_id).map(p => `<option value="${p.id}">${esc(p.name)} · ${whole(money(year(p)))} לשנה</option>`).join('')}<option value="">ללא מסלול</option></select></label><p class="note">${r.legacy_price != null ? `הלקוח משלם היום ${money(r.legacy_price)} בכל חודש. שמירה תעביר אותו לתשלום שנתי, מה-1 בחודש הבא.` : r.plan_id ? 'במעבר למסלול אחר ההפרש היחסי עד סוף השנה נכנס לחיוב הבא. שנה ראשונה שעוד לא שולמה, באותו חודש, תוחלף בחיוב של המסלול החדש.' : 'השנה מתחילה היום, והחיוב הוא לכל השנה מראש.'}</p><div class="row" style="margin-top:14px"><button class="btn">שמירה</button></div></form>`);
    $('#psf [name=p]').value = r.requested_plan_id || r.plan_id || (r.included ? 'inc' : ''); $('#px').onclick = closeModal;
    $('#psf').onsubmit = e => { e.preventDefault(); const v = new FormData(e.target).get('p'); save(sb.rpc('docplan_set', { p_client: r.client_id, p_plan: v && v !== 'inc' ? v : null, p_included: v === 'inc' }), 'המסלול נשמר'); };
  }
  function settle(r) {
    openModal(head(r.business) + `<form id="pst"><p>חוב פתוח: <b>${money(r.owed)}</b> כולל מע"מ</p><label class="f">איך שולם<select name="m">${Object.entries(PAYM).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label><p class="note">התשלום נרשם גם במסך "גביית שכ"ט", והלקוח נפתח מיד. תשלום בכרטיס דרך הקישור מסומן לבד.</p><div class="row" style="margin-top:14px"><button class="btn">סימון כשולם</button><button type="button" class="btn r" id="pwv">ביטול החיוב</button></div></form>`);
    $('#px').onclick = closeModal;
    const run = (m, t) => save(sb.rpc('docplan_settle', { p_client: r.client_id, p_method: m }), t);
    $('#pst').onsubmit = e => { e.preventDefault(); run(new FormData(e.target).get('m'), 'סומן כשולם'); };
    $('#pwv').onclick = async () => { if (await confirmBox('ביטול החיוב', `לבטל חוב של ${money(r.owed)} ל${r.business} בלי תשלום?`, 'ביטול החיוב')) run('waive', 'החיוב בוטל'); };
  }
  function editPlan(p) {
    const add = !p; p = p || { name: '', monthly_price: '', doc_limit: '', extra_price: 0, features: '', active: true };
    const F = (k, l, t, x = '') => `<label class="f">${l}<input name="${k}" type="${t}" value="${esc(p[k] ?? '')}" ${x}></label>`;
    openModal(head(add ? 'מסלול חדש' : p.name) + `<form id="pef"><div class="fg">${F('name', 'שם', 'text', 'required maxlength="60"')}${F('monthly_price', 'מחיר לחודש לפני מע"מ', 'number', 'min="0" step="0.01" required')}<label class="f">מחיר לשנה לפני מע"מ<input id="pyr" type="number" min="0" step="any" value="${add ? '' : +year(p).toFixed(2)}"></label>${F('doc_limit', 'מסמכים בחודש (ריק = ללא הגבלה)', 'number', 'min="1" step="1"')}${F('extra_price', 'מחיר למסמך נוסף', 'number', 'min="0" step="0.01" required')}</div><label class="f" style="margin-top:12px">מה כלול (שורה לכל סעיף, ובסוף השורה "(בקרוב)" למה שעוד לא זמין)<textarea name="features" rows="6">${esc(p.features)}</textarea></label><label class="chk" style="margin-top:14px"><input type="checkbox" name="active" ${p.active ? 'checked' : ''}> מוצג ללקוחות</label>${add ? '' : '<p class="note">המחיר מתעדכן מיד בעמוד המחירים. לקוחות קיימים משלמים אותו רק בחידוש השנתי, וחיובים שכבר נוצרו לא משתנים.</p>'}<div class="row" style="margin-top:14px"><button class="btn">${add ? 'הוספת המסלול' : 'שמירה'}</button></div></form>`);
    $('#px').onclick = closeModal;
    const mi = $('#pef [name=monthly_price]'), yi = $('#pyr'), two = n => String(+n.toFixed(2));
    mi.oninput = () => { yi.value = mi.value === '' ? '' : two(mi.value * 12); };
    yi.oninput = () => { mi.value = yi.value === '' ? '' : two(yi.value / 12); };
    yi.onchange = () => mi.oninput(); // the year is always 12 times the monthly price shown to clients
    $('#pef').onsubmit = e => {
      e.preventDefault(); const f = new FormData(e.target);
      const row = { name: f.get('name').trim(), monthly_price: +f.get('monthly_price'), doc_limit: f.get('doc_limit') ? +f.get('doc_limit') : null, extra_price: +f.get('extra_price'), features: f.get('features').trim(), active: f.get('active') === 'on' };
      if (add) save(sb.from('doc_plans').insert({ ...row, sort: Math.max(0, ...plans.map(x => x.sort)) + 1 }), 'המסלול נוסף');
      else save(sb.from('doc_plans').update(row).eq('id', p.id), 'המסלול עודכן');
    };
  }
  draw(); $('#pq').oninput = draw;
  $('#padd').onclick = () => editPlan();
  $('#pm').onchange = e => { if (e.target.value) go('#/office/plans?m=' + e.target.value); };
  $('#pg').onchange = e => { const v = Math.min(28, Math.max(0, Math.floor(+e.target.value || 0))); save(sb.from('office_settings').upsert({ key: 'docplan_grace_days', value: String(v) }), 'נשמר. חל על חיובים חדשים'); };
  document.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => editPlan(plans.find(p => p.id === b.dataset.edit)));
  document.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => { const p = plans.find(x => x.id === b.dataset.del); if (await confirmBox('הסרת מסלול', `להסיר את ${p.name}? אי אפשר לשחזר אחרי ההסרה.`, 'הסרה')) save(sb.from('doc_plans').delete().eq('id', p.id), 'המסלול הוסר'); });
  $('#pcsv').onclick = () => csv(`חיובי-מנויים-${month}.csv`, [['לקוח', 'מסלול', 'מסמכים', 'מסמכים נוספים', 'סכום כולל מע"מ', 'סטטוס'], ...dues.map(r => [r.business, r.plan_name, r.used, r.extra_docs, r.due, { open: 'פתוח', paid: 'שולם', waived: 'בוטל' }[r.due_status]])]);
}
const $ = s => document.querySelector(s);
window.ShrikiPlans = { page, client, office, state, blocked, banner };
})();

/* שריקי פלוס — installing the system as an app on a phone or a computer. Page: #/app */
(() => {
'use strict';
let ask = null; // Chrome / Edge / Android hand over the install prompt; Safari has none, so it gets instructions
const ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1), android = /Android/.test(ua);
const inApp = /FBAN|FBAV|Instagram|; wv\)|Line\//.test(ua); // a page opened inside another app cannot be installed
const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const HIDE = 'shriki_app_hidden';
const get = () => { try { return localStorage.getItem(HIDE); } catch { return null; } }, hide = () => { try { localStorage.setItem(HIDE, '1'); } catch { /* private mode */ } };
if ('serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register('sw.js').catch(e => console.error(e));
const paint = () => { const b = document.getElementById('appgo'); if (b) { b.style.display = ask ? '' : 'none'; document.getElementById('apphow').open = !ask; } };
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; paint(); });
window.addEventListener('appinstalled', () => { ask = null; hide(); document.getElementById('appbar')?.remove(); paint(); });

const steps = a => `<ol class="appsteps">${a.map(t => `<li>${t}</li>`).join('')}</ol>`;
const IOS = steps(['פותחים את הדף הזה ב-<b>Safari</b>.', 'לוחצים על <b>כפתור השיתוף</b> (ריבוע עם חץ למעלה). אם הוא לא מופיע, לוחצים קודם על שלוש הנקודות.', 'גוללים ובוחרים <b>"הוספה למסך הבית"</b>.', 'לוחצים <b>"הוספה"</b>.']);
const AND = steps(['פותחים את הדף הזה ב-<b>Chrome</b>.', 'לוחצים על <b>שלוש הנקודות</b> למעלה.', 'בוחרים <b>"התקנת האפליקציה"</b> או <b>"הוספה למסך הבית"</b>.', 'מאשרים.']);
const PC = steps(['פותחים את הדף הזה ב-<b>Chrome</b> או ב-<b>Edge</b>.', 'לוחצים על <b>סמל ההתקנה</b> בצד שורת הכתובת.', 'מאשרים.']);

function page(X, shell) {
  const how = ios ? IOS : android ? AND : PC;
  const others = [['אייפון ואייפד', IOS, ios], ['אנדרואיד', AND, android], ['מחשב', PC, !ios && !android]].filter(o => !o[2]);
  shell(`<style>.apppg{max-width:560px;margin:0 auto;padding:28px 18px}.apppg .ic{width:96px;height:96px;border-radius:22px;border:1px solid var(--line);display:block;margin-bottom:16px}.apppg h1{font-size:30px}.apppg summary{cursor:pointer;font-weight:600;font-size:17px}.apppg details{margin-top:14px}.appsteps{margin:10px 0 0;padding-inline-start:24px}.appsteps li{padding:5px 0}</style>
  <div class="apppg"><img class="ic" src="brand/app-192.png" alt="האייקון של שריקי פלוס"><h1>שריקי פלוס כאפליקציה</h1><p style="font-size:17px;margin:8px 0 18px">אייקון במסך הבית, פתיחה במסך מלא ותמיד בגרסה העדכנית. בלי חנות אפליקציות ובלי עלות.</p>
  ${installed() ? '<div class="alert good">האפליקציה כבר מותקנת ופתוחה.</div>' : `${inApp ? '<div class="alert">הדף נפתח בתוך אפליקציה אחרת. פתחו אותו קודם בדפדפן, דרך התפריט או בהעתקת הקישור.</div>' : ''}
  <button class="btn" id="appgo" style="width:100%;min-height:50px;font-size:17px;display:none">התקנת האפליקציה</button>
  <details class="card" id="apphow" open><summary>איך מתקינים</summary>${how}</details>`}
  ${others.map(o => `<details class="card"><summary>${o[0]}</summary>${o[1]}</details>`).join('')}
  <p class="note">בפתיחה הראשונה ייתכן שתידרש כניסה מחדש. האפליקציה דורשת חיבור לאינטרנט.</p>
  <div class="row"><button class="btn o" id="appcp">העתקת קישור לדף</button><a class="btn g" href="${X.signedIn ? '#/' : '#/login'}">${X.signedIn ? 'חזרה למערכת' : 'כניסה'}</a></div></div>`);
  const b = document.getElementById('appgo');
  if (b) { paint(); b.onclick = async () => { if (!ask) return; const p = ask; ask = null; await p.prompt(); paint(); }; }
  document.getElementById('appcp').onclick = async () => { const u = location.origin + location.pathname + '#/app'; try { await navigator.clipboard.writeText(u); X.toast('הקישור הועתק'); } catch { X.toast(u); } };
  window.scrollTo(0, 0);
}
// one line on the business home screen, on phones only, until installed or dismissed
function banner() {
  if (installed() || get() || !(ios || android)) return;
  document.querySelector('#view main')?.insertAdjacentHTML('afterbegin', '<div class="alert blue row" id="appbar" style="margin-bottom:14px"><span class="grow">שריקי פלוס גם כאפליקציה בטלפון</span><a class="btn s" href="#/app">התקנה</a><button class="btn g s" id="appno">לא עכשיו</button></div>');
  const n = document.getElementById('appno'); if (n) n.onclick = () => { hide(); document.getElementById('appbar').remove(); };
}
window.ShrikiApp = { page, banner, installed };
})();

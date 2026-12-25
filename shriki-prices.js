/* שריקי פלוס — price list for the office site (atia-shriki.com). Added there with one line before </body>:
     <script src="https://app.atia-shriki.com/shriki-prices.js" defer></script>
   Reads the live prices from the same public function as the app's price page, so an edit in "מסלולים ומנויים" shows in both.
   Goes into <div id="shriki-prices"></div> if the page has one, otherwise right after the home page's opening section.
   Styles live in a shadow root and cannot affect the page around it. If anything fails, nothing is shown. */
(async () => {
'use strict';
const APP = 'https://app.atia-shriki.com/', API = 'https://ugzpuuxgfzzzlhwyyhun.supabase.co/rest/v1/rpc/docplan_public', KEY = 'sb_publishable_QUovqkaNsSKxCYh44B11_Q_EeUvIRTE', VAT = 0.18;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const money = n => '₪' + (+n).toLocaleString('he-IL', { minimumFractionDigits: Number.isInteger(+(+n).toFixed(2)) ? 0 : 2, maximumFractionDigits: 2 });
function place() {
  const own = document.getElementById('shriki-prices'); if (own) return own;
  const plans = document.getElementById('plans-carousel'), h1 = document.querySelector('main h1'); if (!plans || !h1) return null;
  let hero = h1; while (hero.parentElement && !hero.parentElement.contains(plans)) hero = hero.parentElement;
  const d = document.createElement('div'); d.id = 'shriki-prices'; hero.after(d); return d;
}
const css = `:host{display:block}*{box-sizing:border-box}section{background:#f1f7fb;color:#0b162c;padding:56px 16px;font:16px/1.55 Heebo,Assistant,Arial,sans-serif;direction:rtl}
.in{max-width:1200px;margin:0 auto}h2{font-size:clamp(26px,3.4vw,36px);line-height:1.2;margin:0 0 8px;font-weight:800}.sub{margin:0 0 30px;color:#475569;font-size:17px;max-width:44em}
.g{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(240px,100%),1fr));gap:16px}.c{position:relative;display:flex;flex-direction:column;background:#fff;border:1px solid #dbe5ee;border-radius:18px;padding:24px 22px}
.c.b{border:2px solid #2563eb}.f{position:absolute;top:-14px;right:20px;background:#2563eb;color:#fff;border-radius:99px;padding:3px 14px;font-size:14px;font-weight:600}
h3{margin:0;font-size:18px;direction:ltr;text-align:right}.p{font-size:40px;font-weight:800;line-height:1.15;margin-top:6px}.p small{font-size:16px;font-weight:500;color:#475569}.y{font-weight:600}.v{font-size:14px;color:#475569}
ul{list-style:none;margin:16px 0 20px;padding:0;flex:1}li{display:flex;gap:8px;padding:4px 0}li::before{content:"✓";color:#047857;font-weight:700}
a{display:block;text-align:center;text-decoration:none;font-weight:700;border-radius:12px;padding:12px;border:1px solid #2563eb;color:#1d4ed8;background:#fff}.b a{background:#2563eb;color:#fff}a:hover{background:#1d4ed8;color:#fff}a:focus-visible{outline:3px solid #0b162c;outline-offset:2px}
.m{margin:22px 0 0;text-align:center}.m a{display:inline;border:0;padding:0;background:none;color:#1d4ed8;text-decoration:underline}`;
try {
  const r = await fetch(API, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: '{}' });
  if (!r.ok) throw new Error('prices ' + r.status);
  const plans = await r.json(); if (!Array.isArray(plans) || !plans.length) return;
  if (document.readyState === 'loading') await new Promise(ok => document.addEventListener('DOMContentLoaded', ok, { once: true }));
  const el = place(); if (!el || el.shadowRoot) return;
  const best = plans.length > 2 ? plans[1].id : null;
  const card = p => {
    const y = p.monthly_price * 12, f = (p.features || '').split('\n').map(t => t.trim()).filter(t => t && !/\(בקרוב\)$/.test(t));
    return `<div class="c ${p.id === best ? 'b' : ''}">${p.id === best ? '<span class="f">המומלץ שלנו</span>' : ''}<h3>${esc(p.name)}</h3><div class="p">${money(p.monthly_price)} <small>לחודש</small></div><div class="y">בתשלום שנתי אחד של ${money(y)} + מע"מ</div><div class="v">${money(y * (1 + VAT))} לשנה כולל מע"מ</div>
    <ul><li><b>${p.doc_limit ? `עד ${+p.doc_limit} מסמכים בחודש` : 'מסמכים ללא הגבלה, בכפוף לשימוש הוגן'}</b></li>${f.map(t => `<li>${esc(t)}</li>`).join('')}${p.doc_limit && +p.extra_price ? `<li>מסמך נוסף: ${money(p.extra_price)} + מע"מ</li>` : ''}</ul><a href="${APP}#/join?plan=${encodeURIComponent(p.id)}" aria-label="בחירת המסלול ${esc(p.name)}">בחירת המסלול</a></div>`;
  };
  el.attachShadow({ mode: 'open' }).innerHTML = `<style>${css}</style><section aria-label="מחירון שריקי פלוס"><div class="in"><h2>שריקי פלוס: מפיקים חשבוניות לבד</h2><p class="sub">מערכת להפקת חשבוניות וקבלות מהטלפון או מהמחשב. המחירים הם למערכת בלבד, בלי הנהלת חשבונות של המשרד.</p><div class="g">${plans.map(card).join('')}</div><p class="m"><a href="${APP}#/plans">כל הפרטים על שריקי פלוס</a></p></div></section>`;
} catch (e) { console.warn('shriki-prices:', e); }
})();

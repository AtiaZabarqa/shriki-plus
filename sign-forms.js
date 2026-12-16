/* שריקי פלוס — טפסים רשמיים לחתימה (טופס 18, בקשה לפריסת חוב)
   The original PDF stays untouched: text is drawn on it as high-resolution images
   (the browser shapes the Hebrew, so it prints correctly everywhere), check marks as
   vector lines, and the form fields are removed. The signature line stays empty for
   the client; on signing, the signature image is stamped there and an audit page is
   appended. No office branding is added to these forms. */
(() => {
'use strict';
const BASE = new URL('.', (document.currentScript && document.currentScript.src) || location.href).href;
// self-hosted copies (same files as the npm packages pdf-lib@1.17.1 and pdfjs-dist@3.11.174)
const PDFLIB = new URL('vendor/pdf-lib.min.js', BASE).href;
const PDFJS = new URL('vendor/pdf.min.js', BASE).href;
const PDFJS_WORKER = new URL('vendor/pdf.worker.min.js', BASE).href;
const FONT = 'Arial, "Noto Sans Hebrew", "Segoe UI", sans-serif';
const INK = '#0b2a6b';

const load = src => new Promise((res, rej) => {
  if (document.querySelector(`script[src="${src}"]`)) { const w = () => (src === PDFLIB ? window.PDFLib : window.pdfjsLib) ? res() : setTimeout(w, 80); return w(); }
  const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('טעינת רכיב ה-PDF נכשלה')); document.head.appendChild(s);
});
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const heDate = v => /^\d{4}-\d{2}-\d{2}$/.test(v || '') ? v.split('-').reverse().join('/') : (v || '');

/* ---------------- form definitions ---------------- */
const tx = (k, l, o = {}) => ({ k, l, t: 'x', ...o });
const cb = (k, l, o = {}) => ({ k, l, t: 'c', ...o });
const dt = (k, l, o = {}) => ({ k, l, t: 'd', ...o });
const table = (prefix, title, rows, cols) => ({ table: true, title, prefix, rows, cols });

const FORMS = {
  form18: {
    name: 'טופס 18 – הודעה על סגירת עסק (מע"מ)', short: 'טופס 18', file: 'forms/form18.pdf', acro: true,
    sig: { page: 1, x: 34, y: 760, w: 150, h: 34 },
    signerName: v => v.c_signer_name || v.a_owner_name, signerId: v => v.a_owner_id || v.a_business_no,
    prefill: (c, t) => {
      const priv = [t.street, t.city].filter(Boolean).join(', ');
      return {
        a_business_name: c.business_name || c.full_name, a_business_no: c.business_id, a_owner_name: c.full_name || c.business_name,
        a_owner_id: t.tz || c.business_id, a_private_address: priv || c.address, a_phone: c.phone, a_business_type: c.business_type,
        a_business_address: c.address, a_mail_after_close: [priv || c.address, c.email, c.phone].filter(Boolean).join(' · '),
        a_close_date: today(), c_date: today(), c_signer_name: c.full_name || c.business_name,
      };
    },
    sections: [
      { title: 'א. פרטים על העוסק', fields: [
        tx('a_business_name', 'שם העוסק / העסק'), tx('a_business_no', 'מספר עוסק', { comb: 9 }), tx('a_owner_name', 'שם העוסק הפורש'), tx('a_owner_id', 'ת"ז / מס\' עוסק של הפורש', { comb: 9 }),
        tx('a_private_address', 'הכתובת הפרטית'), tx('a_phone', 'טלפון לבירורים'), tx('a_business_type', 'סוג העסק שנסגר'), tx('a_business_address', 'כתובת העסק'),
        dt('a_close_date', 'תאריך הסגירה (החל מיום)'), tx('a_mail_after_close', 'מען / מייל / טלפון להתכתבות אחרי הסגירה', { wide: true }),
        cb('a_other_biz_no', 'אין לי עסק אחר (בעלים/שותף)'), cb('a_other_biz_yes', 'יש לי עסק אחר (בעלים/שותף)'), tx('a_other_biz_details', 'פרטי העסק האחר'),
        cb('a_no_new_biz', 'לא פתחתי עסק אחר'), cb('a_pensioner', 'פנסיונר'), cb('a_employee', 'שכיר'), tx('a_employer_name', 'שם המעביד'),
        cb('a_new_biz', 'פתחתי עסק אחר'), cb('a_new_self_employed', 'עצמאי יחיד'), cb('a_new_partnership', 'שותפות'), cb('a_new_company', 'חברה'),
        tx('a_new_biz_nature', 'מהות העסק החדש'), tx('a_new_biz_no', 'מספר העסק החדש', { comb: 9 }), tx('a_new_biz_address', 'מען העסק החדש'), tx('a_new_biz_city_code', 'סמל ישוב'), tx('a_new_biz_zip', 'מיקוד'),
        tx('a_buyer_name', 'העסק נקנה על ידי (שם הקונה)'), tx('a_buyer_no', 'מספר הקונה', { comb: 9 }), tx('a_buyer_address', 'כתובת הקונה', { wide: true }),
        cb('a_sold_business', 'מכרתי את העסק כולל המלאי והנכסים'), tx('a_vat_paid', 'מע"מ ששולם על המכירה (ש"ח)'), tx('a_reported_months', 'דווח בדו"ח תקופתי לחודשים'),
        cb('a_building_owned_yes', 'המבנה בבעלותי: כן'), cb('a_building_owned_no', 'המבנה בבעלותי: לא'), cb('a_building_rented', 'המבנה בשכירות'),
      ] },
      { title: 'ב. נכסים, כלי רכב, ציוד ומלאי', fields: [
        cb('b_nothing_left', 'לא נותרו ברשותי מלאי ונכסים החייבים במע"מ'), cb('b_items_left', 'נותרו ברשותי מלאי ונכסים (סעיף 137א) – כמפורט להלן'),
        table('b1', '1. נדל"ן', 2, [['desc', 'תיאור הנכס'], ['address', 'כתובת / גוש וחלקה'], ['owner', 'רשום על שם'], ['area', 'שטח מ"ר'], ['private', 'פרטי / שכירות'], ['value', 'שווי ₪']]),
        table('b2', '2. כלי רכב וציוד מכני כבד', 3, [['type', 'סוג'], ['year', 'שנת ייצור'], ['license', 'מס\' רישוי'], ['owner', 'רשום על שם'], ['engine', 'נפח מנוע'], ['private', 'פרטי / שכירות'], ['value', 'שווי ₪']]),
        table('b3', '3. מכונות וציוד תעשייתי', 3, [['type', 'סוג המכונה/הציוד'], ['year', 'שנת ייצור'], ['purpose', 'הייעוד'], ['private', 'פרטי / שכירות'], ['value', 'שווי ₪']]),
        table('b4', '4. מלאי', 2, [['type', 'סוג המלאי'], ['qty', 'כמות'], ['value', 'שווי ₪'], ['notes', 'הערות']]),
        table('b5', '5. מלאי מועבר (סעיף 20)', 3, [['type', 'סוג המלאי'], ['qty', 'כמות'], ['value', 'שווי ₪'], ['file', 'מס\' תיק המקבל']]),
      ] },
      { title: 'ג. הצהרת העוסק', fields: [
        cb('c_certificate_attached', 'תעודת עוסק מצורפת'), cb('c_certificate_lost', 'תעודת עוסק אבדה'),
        dt('c_date', 'תאריך', { p: 1 }), tx('c_signer_name', 'שם המוסמך לחתום', { p: 1 }),
      ] },
    ],
  },

  itc2550: {
    name: 'טופס 2550 – הפסקת פעילות וסגירת תיק (מס הכנסה)', short: 'טופס 2550', file: 'forms/itc2550.pdf', acro: false,
    sig: { page: 0, x: 32, y: 775, w: 98, h: 21 },
    signerName: v => v.d_name, signerId: v => v.d_id,
    prefill: (c, t) => {
      const priv = [t.street, t.city].filter(Boolean).join(', ') || c.address;
      return { to_name: c.full_name || c.business_name, to_addr: priv, file_no: t.file_no || t.tax_file || '', stop_date: today(),
        biz_addr: c.address, d_name: c.full_name || c.business_name, d_id: t.tz || c.business_id, d_addr: priv, d_phone: c.phone, d_date: today() };
    },
    // flat form: pos = [x0, x1, baseline] in points from the page's top-left; sl = the x of the two printed slashes of a date
    sections: [
      { title: 'פרטי הנישום ומשרד השומה', fields: [
        tx('to_name', 'לכבוד – שם הנישום', { pos: [398, 537, 92] }), tx('to_addr', 'לכבוד – כתובת', { pos: [398, 537, 112] }),
        tx('file_no', 'מספר תיק', { pos: [28.3, 155.9, 212], comb: 9 }), tx('branch', 'חוליה', { pos: [157, 200, 212], al: 'c' }),
        tx('wh_file', 'מספר תיק ניכויים', { pos: [28.3, 155.9, 243], comb: 9 }), tx('to_office', 'אל: פקיד השומה (משרד)', { pos: [413, 485, 206], al: 'c', sz: 8.5 }),
        tx('ao_office', 'משרד השומה (בראש הטופס)', { pos: [29, 110, 52] }), tx('ao_addr', 'כתובת משרד השומה', { pos: [29, 139, 72] }),
        tx('ao_city', 'ישוב משרד השומה', { pos: [29, 80, 92], al: 'c' }), tx('ao_zip', 'מיקוד משרד השומה', { pos: [108, 170, 92], al: 'c' }), tx('ao_phone', 'טלפון משרד השומה', { pos: [29, 141, 112], al: 'c' }),
      ] },
      { title: 'פרטים על הפסקת הפעילות', fields: [
        cb('stop_section', 'פרטים על הפסקת הפעילות', { box: [542.3, 238.9] }),
        dt('stop_date', 'תאריך ההפסקה', { sl: [490.7, 505.7], y: 286 }), dt('last_pay_date', 'תאריך אחרון לתשלום שכ"ע / תשלומים אחרים', { sl: [490.7, 505.7], y: 317 }),
        cb('r_apartment', 'השכרת דירה למגורים (ס"ת 9.5)', { box: [449.7, 262.7] }), cb('r_sold', 'מכירת העסק', { box: [304.7, 262.7] }),
        cb('r_rented', 'השכרת העסק', { box: [219.7, 262.7] }), cb('r_company', 'הקמת חברה חדשה', { box: [133.8, 262.7] }),
        cb('r_no_salaried', 'חדלתי להיות שכיר החייב בהגשת דו"ח', { box: [449.7, 276.7] }), cb('r_no_controller', 'חדלתי להיות מנהל/בעל שליטה בחברה', { box: [305.3, 276.7] }),
        tx('controller_detail', 'פירוט (מנהל/בעל שליטה)', { pos: [30, 95, 287], sz: 7.5 }), tx('biz_addr', 'כתובת העסק', { pos: [31, 458, 315], wide: true }),
      ] },
      { title: 'העסק נמכר / הושכר', fields: [
        cb('sold_section', 'העסק נמכר – פרטי הבעלים החדשים', { box: [542.3, 322.1] }),
        { row: 'הבעלים החדשים', fields: [tx('sold_first', 'שם פרטי', { pos: [442, 537, 356], sz: 8.5 }), tx('sold_last', 'שם משפחה', { pos: [344, 439, 356], sz: 8.5 }),
          tx('sold_id', 'ת"ז / ח.פ.', { pos: [241, 343, 356], comb: 9 }), dt('sold_date', 'תאריך המכירה', { sl: [193.1, 208.1], y: 357 }), tx('sold_amount', 'סכום המכירה', { pos: [30, 161, 356], al: 'c', sz: 8.5 })] },
        cb('rent_section', 'העסק הושכר – פרטי השוכר', { box: [542.3, 362.1] }),
        { row: 'השוכר', fields: [tx('rent_first', 'שם פרטי', { pos: [442, 537, 396], sz: 8.5 }), tx('rent_last', 'שם משפחה', { pos: [344, 439, 396], sz: 8.5 }),
          tx('rent_id', 'ת"ז / ח.פ.', { pos: [241, 343, 396], comb: 9 }), dt('rent_from', 'מתאריך', { sl: [189.8, 204.8], y: 397 }), dt('rent_to', 'עד תאריך', { sl: [111.9, 126.9], y: 397 }),
          tx('rent_amount', 'התשלום החודשי האחרון', { pos: [29, 92, 396], al: 'c', sz: 8 })] },
      ] },
      { title: 'עבודה כשכיר והכנסות אחרות', fields: [
        cb('emp_section', 'שכיר/ה (מצ"ב אישור מהמעביד)', { box: [542.3, 402.1] }),
        { row: 'המעביד שלי', fields: [tx('emp_name', 'שם המעביד', { pos: [345, 537, 438], sz: 8.5 }), dt('emp_start', 'תאריך התחלת העבודה', { sl: [295.1, 310.1], y: 443 }),
          tx('emp_salary', 'משכורת אחרונה ברוטו', { pos: [192, 264, 438], al: 'c', sz: 8.5 }), cb('emp_rel_yes', 'קרבה משפחתית: כן', { box: [179, 431] }),
          tx('emp_rel', 'הקרבה', { pos: [68, 143, 438], al: 'c', sz: 8 }), cb('emp_rel_no', 'קרבה משפחתית: לא', { box: [51.7, 431] })] },
        tx('emp_addr', 'כתובת המעביד', { pos: [31, 536, 468], wide: true }),
        cb('sp_emp_section', 'בן/בת זוגי שכיר/ה', { box: [542.3, 475.1] }),
        { row: 'המעביד של בן/בת הזוג', fields: [tx('sp_emp_name', 'שם המעביד', { pos: [345, 537, 511], sz: 8.5 }), dt('sp_emp_start', 'תאריך התחלת העבודה', { sl: [295.1, 310.1], y: 516 }),
          tx('sp_emp_salary', 'משכורת אחרונה ברוטו', { pos: [192, 264, 511], al: 'c', sz: 8.5 }), cb('sp_emp_rel_yes', 'קרבה משפחתית: כן', { box: [179, 504] }),
          tx('sp_emp_rel', 'הקרבה', { pos: [67, 142, 511], al: 'c', sz: 8 }), cb('sp_emp_rel_no', 'קרבה משפחתית: לא', { box: [53.3, 504] })] },
        tx('sp_emp_addr', 'כתובת המעביד של בן/בת הזוג', { pos: [31, 536, 541], wide: true }),
        cb('sp_self_section', 'בן/בת זוגי עצמאי/ת', { box: [542.3, 548.1] }),
        { row: 'העסק של בן/בת הזוג', fields: [tx('sp_biz_name', 'שם העסק / משלח היד', { pos: [345, 537, 587], sz: 8.5 }), tx('sp_biz_income', 'הכנסה שנתית (שנת המס האחרונה)', { pos: [267, 341, 587], al: 'c', sz: 8.5 }),
          tx('sp_biz_addr', 'כתובת העסק', { pos: [30, 263, 587], sz: 8.5 })] },
        cb('my_inc_section', 'הכנסות אחרות שלי (כולל פטורות)', { box: [542, 592.7] }),
        { row: 'הכנסות אחרות שלי', fields: [tx('my_src1', 'מקור הכנסה 1', { pos: [377, 536, 631], sz: 8.5 }), tx('my_amt1', 'הכנסה שנתית 1', { pos: [299, 373, 631], al: 'c', sz: 8.5 }),
          tx('my_src2', 'מקור הכנסה 2', { pos: [377, 536, 649], sz: 8.5 }), tx('my_amt2', 'הכנסה שנתית 2', { pos: [299, 373, 649], al: 'c', sz: 8.5 })] },
        cb('sp_inc_section', 'הכנסות אחרות של בן/בת הזוג', { box: [272.7, 592.7] }),
        { row: 'הכנסות אחרות של בן/בת הזוג', fields: [tx('sp_src1', 'מקור הכנסה 1', { pos: [108, 267, 631], sz: 8.5 }), tx('sp_amt1', 'הכנסה שנתית 1', { pos: [30, 104, 631], al: 'c', sz: 8.5 }),
          tx('sp_src2', 'מקור הכנסה 2', { pos: [108, 267, 649], sz: 8.5 }), tx('sp_amt2', 'הכנסה שנתית 2', { pos: [30, 104, 649], al: 'c', sz: 8.5 })] },
        cb('stop_employees', 'הפסקה של העסקת עובדים ותשלומים (סעיף 164)', { box: [527.3, 674.4] }),
        { k: 'remarks', l: 'הערות', t: 'm', lines: [705, 722], x0: 31, x1: 512 },
      ] },
      { title: 'הצהרה', fields: [
        tx('d_name', 'שם מלא', { pos: [436, 536, 767] }), tx('d_id', 'מספר זהות', { pos: [328.6, 430.6, 767], comb: 9 }),
        tx('d_addr', 'כתובת', { pos: [137, 323, 767] }), tx('d_phone', 'מספר טלפון', { pos: [31, 131, 767], al: 'c' }),
        dt('d_date', 'תאריך', { pos: [436, 536, 794], al: 'c' }),
      ] },
    ],
  },

  vatdebt: {
    name: 'בקשה לפריסת חוב (מע"מ)', short: 'פריסת חוב', file: 'forms/vat-debt.pdf', acro: false,
    sig: { page: 0, x: 90, y: 506, w: 68, h: 30 },
    signerName: v => v.name, signerId: v => v.vat_file,
    prefill: (c, t) => ({
      date: today(), name: c.full_name || c.business_name, home_addr: [t.street, t.city].filter(Boolean).join(', '),
      biz_addr: c.address, mobile: c.phone, vat_file: c.business_id, activity: c.business_type,
    }),
    // positions: x0..x1 and baseline y, in points from the top-left of the page
    sections: [
      { title: 'פרטי המבקש', fields: [
        dt('date', 'תאריך', { pos: [84, 176, 34], al: 'c' }), tx('name', 'שם המבקש', { pos: [92, 396, 94] }),
        tx('home_addr', 'כתובת מגורים', { pos: [92, 383, 120] }), tx('biz_addr', 'כתובת העסק', { pos: [92, 391, 147] }),
        tx('tel_home', 'טל\' בית', { pos: [344, 416, 174], al: 'c' }), tx('tel_biz', 'טל\' בעסק', { pos: [214, 287, 174], al: 'c' }), tx('mobile', 'נייד', { pos: [88, 170, 174], al: 'c' }),
        tx('vat_file', 'מס\' תיק במע"מ', { pos: [276, 381, 199], al: 'c' }), tx('activity', 'פעילות העסק', { pos: [88, 200, 199] }),
      ] },
      { title: 'הבקשה', fields: [
        tx('installments', 'מספר תשלומים', { pos: [327, 352, 223], al: 'c' }),
        { row: 'דוח/ות תקופתי/ים לחודשים', fields: [
          tx('per_m1', 'חודש 1', { pos: [298, 330, 249], al: 'c', sz: 8 }), tx('per_m2', 'חודש 2', { pos: [258, 290, 249], al: 'c', sz: 8 }), tx('per_m3', 'חודש 3', { pos: [220, 252, 249], al: 'c', sz: 8 }), tx('per_m4', 'חודש 4', { pos: [182, 213, 249], al: 'c', sz: 8 }), tx('per_amt', 'סכום ₪', { pos: [124, 158, 249], al: 'c', sz: 8 })] },
        { row: 'דוחות מתקנים לחודשים', fields: [
          tx('cor_m1', 'חודש 1', { pos: [298, 330, 274], al: 'c', sz: 8 }), tx('cor_m2', 'חודש 2', { pos: [258, 290, 274], al: 'c', sz: 8 }), tx('cor_m3', 'חודש 3', { pos: [220, 252, 274], al: 'c', sz: 8 }), tx('cor_m4', 'חודש 4', { pos: [182, 213, 274], al: 'c', sz: 8 }), tx('cor_amt', 'סכום ₪', { pos: [120, 157, 274], al: 'c', sz: 8 })] },
        tx('assess_amt', 'שומה / שומת מס הכנסה – סכום ₪', { pos: [254, 300, 299], al: 'c' }),
        { row: 'צ\'קים חוזרים לתקופות', fields: [
          tx('chq_m1', 'תקופה 1', { pos: [301, 333, 323], al: 'c', sz: 8 }), tx('chq_m2', 'תקופה 2', { pos: [260, 290, 323], al: 'c', sz: 8 }), tx('chq_m3', 'תקופה 3', { pos: [222, 255, 323], al: 'c', sz: 8 }), tx('chq_m4', 'תקופה 4', { pos: [184, 213, 323], al: 'c', sz: 8 }), tx('chq_amt', 'סכום ₪', { pos: [116, 149, 323], al: 'c', sz: 8 })] },
        tx('fines_amt', 'קנסות, ריבית והצמדה – סכום ₪', { pos: [254, 311, 349], al: 'c' }),
        { k: 'reasons', l: 'מהסיבות הבאות', t: 'm', lines: [387, 412, 437, 462, 487, 512], x0: 92, x1: 466 },
      ] },
    ],
  },
};
const allFields = def => def.sections.flatMap(s => s.fields.flatMap(f =>
  f.table ? Array.from({ length: f.rows }, (_, r) => f.cols.map(([c, l]) => tx(`${f.prefix}_r${r + 1}_${c}`, `${f.title} · שורה ${r + 1} · ${l}`))).flat()
  : f.row ? f.fields : [f]));

/* ---------------- office: the editable form ---------------- */
function formHtml(type) {
  const def = FORMS[type];
  const inp = f => f.t === 'c' ? `<label class="sgf-cb"><input type="checkbox" data-ff="${f.k}">${esc(f.l)}</label>`
    : f.t === 'm' ? `<label class="f sgf-wide">${esc(f.l)}<textarea data-ff="${f.k}" rows="4"></textarea></label>`
    : `<label class="f${f.wide ? ' sgf-wide' : ''}">${esc(f.l)}<input data-ff="${f.k}" ${f.t === 'd' ? 'type="date"' : ''}></label>`;
  return `<div class="sgf">${def.sections.map(s => `<details open><summary>${esc(s.title)}</summary><div class="sgf-grid">${s.fields.map(f =>
    f.table ? `<div class="sgf-wide sgf-tbl"><b>${esc(f.title)}</b><div class="scroll"><table><thead><tr>${f.cols.map(([, l]) => `<th>${esc(l)}</th>`).join('')}</tr></thead><tbody>${Array.from({ length: f.rows }, (_, r) => `<tr>${f.cols.map(([c]) => `<td><input data-ff="${f.prefix}_r${r + 1}_${c}"></td>`).join('')}</tr>`).join('')}</tbody></table></div></div>`
    : f.row ? `<div class="sgf-wide"><b>${esc(f.row)}</b><div class="sgf-row">${f.fields.map(inp).join('')}</div></div>`
    : inp(f)).join('')}</div></details>`).join('')}</div>`;
}
function css() {
  if (document.getElementById('sgf-css')) return;
  const st = document.createElement('style'); st.id = 'sgf-css';
  st.textContent = `.sgf details{border:1px solid var(--line);border-radius:12px;padding:8px 12px;margin:10px 0;background:var(--card)}
  .sgf summary{font-weight:800;cursor:pointer;padding:4px 0}
  .sgf-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:8px 12px;margin-top:8px}
  .sgf-wide{grid-column:1/-1}.sgf-row{display:grid;grid-template-columns:repeat(auto-fit,minmax(90px,1fr));gap:6px}
  .sgf-cb{display:flex;gap:8px;align-items:center;font-size:14px;cursor:pointer}.sgf-cb input{width:18px;height:18px;flex:none}
  .sgf-tbl table{width:100%;border-collapse:collapse;font-size:13px}.sgf-tbl th{font-weight:600;color:var(--mut);text-align:right;padding:2px 4px}
  .sgf-tbl td{padding:2px}.sgf-tbl input{width:100%;min-width:80px;padding:6px}
  .sgf-pages canvas{width:100%;display:block;margin:0 auto 10px;box-shadow:0 1px 6px rgba(0,0,0,.15);background:#fff}`;
  document.head.appendChild(st);
}
const readValues = root => { const v = {}; root.querySelectorAll('[data-ff]').forEach(el => { const val = el.type === 'checkbox' ? el.checked : el.value.trim(); if (val) v[el.dataset.ff] = val; }); return v; };
const writeValues = (root, v, onlyEmpty) => root.querySelectorAll('[data-ff]').forEach(el => {
  const k = el.dataset.ff; if (!(k in v)) return;
  if (el.type === 'checkbox') { if (!onlyEmpty || !el.dataset.touched) el.checked = !!v[k]; }
  else if (!onlyEmpty || !el.dataset.touched) el.value = v[k] ?? '';
});

/* ---------------- filling the original PDF ---------------- */
function textPng(text, wPt, hPt, sizePt, align) {
  const S = 5, c = document.createElement('canvas'); c.width = Math.ceil(wPt * S); c.height = Math.ceil(hPt * S);
  const x = c.getContext('2d'); let px = sizePt * S;
  x.font = `${px}px ${FONT}`;
  while (px > 5 * S && x.measureText(text).width > c.width - S) { px -= S / 2; x.font = `${px}px ${FONT}`; }
  x.fillStyle = INK; x.direction = 'rtl'; x.textBaseline = 'alphabetic';
  x.textAlign = align === 'c' ? 'center' : 'right';
  x.fillText(text, align === 'c' ? c.width / 2 : c.width - S, c.height - Math.round(hPt * S * 0.22));
  return new Promise(r => c.toBlob(b => b.arrayBuffer().then(r), 'image/png'));
}
function wrapLines(text, wPt, sizePt, max) {
  const c = document.createElement('canvas').getContext('2d'); c.font = `${sizePt * 4}px ${FONT}`;
  const out = [];
  for (const para of String(text).split('\n')) { let line = '';
    for (const w of para.split(/\s+/).filter(Boolean)) { const t = line ? line + ' ' + w : w; if (c.measureText(t).width > wPt * 4 && line) { out.push(line); line = w; } else line = t; }
    out.push(line); }
  return out.filter((l, i) => l || i < out.length - 1).slice(0, max);
}
async function fill(type, values) {
  await load(PDFLIB);
  const def = FORMS[type], { PDFDocument, rgb } = window.PDFLib;
  const bytes = await (await fetch(BASE + def.file, { cache: 'no-cache' })).arrayBuffer();
  const doc = await PDFDocument.load(bytes), pages = doc.getPages();
  const boxes = {};
  if (def.acro) {
    const form = doc.getForm();
    const pageOf = w => { const ref = w.P(); const i = pages.findIndex(p => p.ref === ref); return i < 0 ? 0 : i; };
    for (const f of form.getFields()) { const w = f.acroField.getWidgets()[0]; const r = w.getRectangle();
      const q = f.acroField.dict.get(window.PDFLib.PDFName.of('Q')); boxes[f.getName()] = { p: pageOf(w), ...r, al: q && q.asNumber && q.asNumber() === 1 ? 'c' : 'r' }; }
    // drop the interactive fields (their widgets and the AcroForm); the page content itself is not touched
    const { PDFName } = window.PDFLib, WID = PDFName.of('Widget'), SUB = PDFName.of('Subtype');
    pages.forEach(pg => { const an = pg.node.Annots(); if (!an) return;
      const keep = an.asArray().filter(r => { const d = doc.context.lookup(r); return !(d && d.get && d.get(SUB) === WID); });
      if (keep.length) pg.node.set(PDFName.of('Annots'), doc.context.obj(keep)); else pg.node.delete(PDFName.of('Annots')); });
    doc.catalog.delete(PDFName.of('AcroForm'));
  }
  const ink = rgb(0.04, 0.16, 0.42);
  for (const f of allFields(def)) {
    const v = values[f.k]; if (!v) continue;
    if (f.t === 'm') {
      const pg = pages[0], H = pg.getHeight(), w = f.x1 - f.x0;
      const lines = wrapLines(v, w, f.sz || 10, f.lines.length);
      for (let i = 0; i < lines.length; i++) { if (!lines[i]) continue;
        const img = await doc.embedPng(await textPng(lines[i], w, 13, 10, 'r'));
        pg.drawImage(img, { x: f.x0, y: H - f.lines[i] - 2, width: w, height: 13 }); }
      continue;
    }
    let b;
    if (!def.acro && f.sl) {   // date written around the two printed slashes: dd / mm / yyyy
      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v); if (!m) continue;
      const pg = pages[0], H = pg.getHeight(), [s1, s2] = f.sl, top = H - f.y - 2;
      for (const [txt, x0, x1] of [[m[3], s1 - 15, s1 - 0.5], [m[2], s1 + 3.5, s2 - 0.3], [m[1], s2 + 3.5, s2 + 26]]) {
        const img = await doc.embedPng(await textPng(txt, x1 - x0, 12, 8.5, 'c')); pg.drawImage(img, { x: x0, y: top, width: x1 - x0, height: 12 });
      }
      continue;
    }
    if (!def.acro && f.box) { const H = pages[0].getHeight(), [bx, by] = f.box; b = { p: 0, x: bx + 0.6, y: H - by - 8.6, width: 6.2, height: 6.2 }; }
    else if (def.acro) { b = boxes[f.k]; if (!b) continue; }
    else { if (!f.pos) continue; const H = pages[0].getHeight(), [x0, x1, y] = f.pos; b = { p: 0, x: x0, y: H - y - 2, width: x1 - x0, height: 12, al: f.al === 'c' ? 'c' : 'r' }; }
    const pg = pages[b.p];
    if (f.t === 'c') {
      const m = f.box ? 0.4 : 1.6, o = { thickness: f.box ? 1.1 : 1.3, color: ink };
      pg.drawLine({ start: { x: b.x + m, y: b.y + m }, end: { x: b.x + b.width - m, y: b.y + b.height - m }, ...o });
      pg.drawLine({ start: { x: b.x + m, y: b.y + b.height - m }, end: { x: b.x + b.width - m, y: b.y + m }, ...o });
      continue;
    }
    if (f.comb) {   // one digit per printed box, right-aligned to the last box
      const digits = String(v).replace(/\D/g, '').slice(-f.comb).split(''), cw = b.width / f.comb;
      for (let i = 0; i < digits.length; i++) {
        const img = await doc.embedPng(await textPng(digits[i], cw, b.height, 10, 'c'));
        pg.drawImage(img, { x: b.x + (f.comb - digits.length + i) * cw, y: b.y, width: cw, height: b.height });
      }
      continue;
    }
    const text = f.t === 'd' ? heDate(v) : String(v);
    const img = await doc.embedPng(await textPng(text, b.width, b.height, f.sz || 9.5, b.al));
    pg.drawImage(img, { x: b.x, y: b.y, width: b.width, height: b.height });
  }
  doc.setTitle(def.name); doc.setProducer('Shriki+'); doc.setCreator('Shriki+');
  return new Blob([await doc.save()], { type: 'application/pdf' });
}

/* ---------------- client: show the form, stamp the signature ---------------- */
async function renderPages(url, holder) {
  await load(PDFJS);
  window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;
  const bytes = await (await fetch(url)).arrayBuffer();
  const pdf = await window.pdfjsLib.getDocument({ data: bytes.slice(0), isEvalSupported: false }).promise; // blocks CVE-2024-4367 (JS execution from a crafted PDF)
  holder.innerHTML = '';
  const W = Math.min(holder.clientWidth || 700, 900) * Math.min(window.devicePixelRatio || 1, 2) * 1.4;
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i), vp0 = page.getViewport({ scale: 1 }), vp = page.getViewport({ scale: W / vp0.width });
    const c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height; holder.appendChild(c);
    await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
  }
  return bytes;
}
function trimmedSignature(canvas) {
  const x = canvas.getContext('2d'), { width: w, height: h } = canvas, d = x.getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (let y = 0; y < h; y++) for (let i = 0; i < w; i++) if (d[(y * w + i) * 4 + 3] > 20) { if (i < x0) x0 = i; if (i > x1) x1 = i; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 <= x0) return canvas;
  const p = 6, c = document.createElement('canvas'); c.width = x1 - x0 + 2 * p; c.height = y1 - y0 + 2 * p;
  c.getContext('2d').drawImage(canvas, x0 - p, y0 - p, c.width, c.height, 0, 0, c.width, c.height);
  return c;
}
function auditPng(lines) {
  const W = 1240, H = 1754, c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.fillStyle = '#222'; x.direction = 'rtl'; x.textAlign = 'right';
  let y = 140; x.font = `bold 34px ${FONT}`; x.fillText('נספח: תיעוד חתימה אלקטרונית', W - 100, y); y += 30;
  x.fillRect(100, y, W - 200, 2); y += 60;
  for (const [k, v, ltr] of lines) {
    x.font = `bold 24px ${FONT}`; x.direction = 'rtl'; x.textAlign = 'right'; x.fillText(k, W - 100, y); y += 36;
    x.font = `24px ${FONT}`;
    const parts = ltr ? (String(v).match(/.{1,80}/g) || ['']) : [String(v)];
    for (const part of parts) { x.direction = ltr ? 'ltr' : 'rtl'; x.textAlign = ltr ? 'left' : 'right'; x.fillText(part, ltr ? 100 : W - 100, y); y += 34; }
    y += 22;
  }
  return c.toDataURL('image/jpeg', 0.9);
}
async function stamp(type, srcBytes, sigCanvas, audit) {
  await load(PDFLIB);
  const def = FORMS[type], { PDFDocument } = window.PDFLib;
  const doc = await PDFDocument.load(srcBytes), page = doc.getPages()[def.sig.page], H = page.getHeight();
  const sig = trimmedSignature(sigCanvas), img = await doc.embedPng(sig.toDataURL('image/png'));
  const s = def.sig, k = Math.min(s.w / sig.width, s.h / sig.height), w = sig.width * k, h = sig.height * k;
  const yb = def.acro ? s.y : H - s.y - s.h;      // acro sig box is given bottom-based, flat ones top-based
  page.drawImage(img, { x: s.x + (s.w - w) / 2, y: yb + (s.h - h) / 2, width: w, height: h });
  const a = await doc.embedJpg(auditPng(audit));
  const p2 = doc.addPage([595.28, 841.89]); p2.drawImage(a, { x: 0, y: 0, width: 595.28, height: 841.89 });
  return new Blob([await doc.save()], { type: 'application/pdf' });
}

window.ShrikiForms = { FORMS, formHtml, css, readValues, writeValues, fill, renderPages, stamp };
})();

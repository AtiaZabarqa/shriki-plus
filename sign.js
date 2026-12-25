/* שריקי פלוס — מסמכים לחתימה דיגיטלית
   Office creates a signing request (sign_requests), the client signs on a public
   token page (#/sign/<token>), the PDF is generated in the browser and stored by the
   sign-doc edge function in the private sign-docs bucket. */
(() => {
'use strict';
let X = null;          // helpers handed over by app.js
let D = null;          // the document being signed
const LOGO_URL = new URL('sign-logo.jpg', (document.currentScript && document.currentScript.src) || location.href).href;
const JSPDF = new URL('vendor/jspdf.umd.min.js', (document.currentScript && document.currentScript.src) || location.href).href; // self-hosted jspdf@4.2.1
const OFFICE = {
  name:       "AtiaShriki",
  owner:      "עטיה שריקי",
  profession: "שירותי חשבונאות לכל עסק",
  taxId:      "313524183",
  license:    "",
  address:    "מורדי הגטאות 40, באר שבע",
  phone:      "050-2420269",
  whatsapp:   "0502420269",
  email:      "shrikiatia@gmail.com",
  vat:        18
};
const COLORS = { teal:"#4fb5a5", aqua:"#3a95ad", blue:"#2c6197", deep:"#1d4f8a", gray:"#474d5f", tint:"#eef7f6", tint2:"#eef3f9", line:"#dfe6ec" };
/* ============================================================ */

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const money = n => n ? "₪" + Number(n).toLocaleString("he-IL") : "";
const today = () => new Date().toLocaleDateString("he-IL");
const fmtDate = s => s ? new Date(s).toLocaleDateString("he-IL") : "";
const blank = "__________";
const DOC_NAMES = { fee:"הסכם התקשרות ושכר טרחה", rep:"ייפוי כוח לייצוג", annual:"הצהרה ואישור להגשת דוח שנתי", release:"הודעה על סיום התקשרות ושחרור מייצוג", handover:"אישור מסירת תיק חשבונאי למייצג חדש", form18:"טופס 18 – הודעה על סגירת עסק (מע\"מ)", vatdebt:"בקשה לפריסת חוב (מע\"מ)", itc2550:"טופס 2550 – הפסקת פעילות וסגירת תיק (מס הכנסה)" };
const HAND_ITEMS = ["ספרי הנהלת חשבונות וכרטסות","דוחות מע\"מ ודיווחים תקופתיים","דוחות שנתיים ושומות","דוחות ניכויים ותלושי שכר","אישורי ניהול ספרים וניכוי במקור","חשבוניות, קבלות ודפי בנק","גיבוי דיגיטלי מתוכנת הנהלת החשבונות","התכתבויות מול רשויות המס וביטוח לאומי"];
const SERVICES = ["הנהלת חשבונות שוטפת", "טיפול בדיווחי מע\"מ תקופתיים", "הכנת דוחות שנתיים למס הכנסה", "טיפול בדיווחים למוסד לביטוח לאומי", "הכנת דוחות רווח והפסד", "טיפול בהתכתבויות מול רשויות המס", "טיפול בבקשות, אישורים והסדרים מול הרשויות", "טיפול בתיקי עוסק פטור ועוסק מורשה", "שירותי חשבות שכר והכנת תלושי שכר", "טיפול בדוחות ניכויים ובדיווחים הרלוונטיים", "שירותי ייעוץ והכוונה בענייני מס וחשבונאות"];
const OFFICE_FULL = `${OFFICE.name} – ${OFFICE.owner} ${OFFICE.profession}`;

/* ==================== רכיבי תבנית ==================== */
const head = (title, sub) => `<div class="dtitle">${title}</div>${sub?`<div class="dsub">${sub}</div>`:""}<div class="ddate">${today()}</div><div class="dline"></div>`;
function parties(d, s){
  return `<div class="parties">
    <div><b>בין:</b> ${esc(OFFICE_FULL)}, ת.ז./ע.מ. ${esc(OFFICE.taxId)}, ${esc(OFFICE.address)} (להלן: "המשרד" או "נותן השירות")</div>
    <div><b>לבין:</b> ${esc(s.name || d.name || blank)}, ת.ז./ח.פ. ${esc(s.id || d.id || blank)}, כתובת: ${esc(s.addr || blank)}, טלפון: ${esc(s.phone || d.phone || blank)} (להלן: "הלקוח")</div>
  </div>`;
}
function sec(n, title, clauses){
  return `<h4><span class="num">${n}</span>${title}</h4>` +
    clauses.map((c,i) => `<div class="clause"><span class="n">${n}.${i+1}</span><span>${c}</span></div>`).join("");
}

/* ==================== תבניות המסמכים ==================== */
const TEMPLATES = {
  fee(d, s){
    const bul = list => list.map(x => `<div class="clause"><span class="n">•</span><span>${x}</span></div>`).join("");
    const svc = (d.services !== undefined ? String(d.services).split(",").filter(x => x !== "").map(i => SERVICES[+i]) : SERVICES.slice(0,8)).map(x => x + ".");
    let n = 0;
    return head("הסכם התקשרות למתן שירותים חשבונאיים,<br>ייצוג וטיפול מול רשויות המס") +
    `<div class="parties">
      <div><b>בין:</b> ${esc(OFFICE_FULL)}, ת.ז./ע.מ. ${esc(OFFICE.taxId)}, ${esc(OFFICE.address)} (להלן: "המשרד")</div>
      <div><b>לבין:</b> ${esc(s.name || d.name || blank)}, ת.ז./ח.פ. ${esc(s.id || d.id || blank)}, כתובת: ${esc(s.addr || blank)}, טלפון: ${esc(s.phone || d.phone || blank)}, דוא"ל: ${esc(s.email || d.email || blank)}</div>
      <div><b>סוג העסק:</b> ${esc(d.biz || blank)} (להלן: "הלקוח")</div>
    </div>` +
    sec(++n, "מטרת ההתקשרות", [
      `הלקוח מעוניין לקבל מהמשרד שירותים חשבונאיים, שירותי הנהלת חשבונות, הכנת דיווחים, ייעוץ וטיפול בענייניו מול רשויות המס, בהתאם לסוג השירות שהוזמן.`,
      `המשרד יספק ללקוח את השירותים בהתאם להיקף ההתקשרות, למסמכים שיועברו אליו ולהרשאות שניתנו כדין.`,
      `ההתקשרות תתבצע בהתאם להוראות הדין, להוראות רשות המסים ולכללי המקצוע החלים על נותן השירות.`
    ]) +
    `<h4><span class="num">${++n}</span>השירותים הכלולים בהתקשרות</h4><p>בהתאם לסוג העסק ולחבילת השירות שנבחרה${d.svc ? ` (${esc(d.svc)})` : ""}, השירותים כוללים:</p>` +
    bul(svc) + `<p>שירותים שאינם כלולים בחבילה יתומחרו בנפרד ובתיאום עם הלקוח.</p>` +
    sec(++n, "ייצוג מול רשויות המס", [
      `הלקוח מסמיך את המשרד, בכפוף להרשאות הנדרשות ולדין, לטפל בענייניו מול הגורמים הרלוונטיים, לרבות: רשות המסים – מס הכנסה; מע"מ; מחלקת ניכויים; המוסד לביטוח לאומי, ככל שהדבר נכלל בהרשאה ובהיקף השירות; ורשויות וגופים נוספים, ככל שהוסכם על כך.`,
      `הייצוג יתבצע באמצעות בעלי הרשאה מתאימה ובהתאם לדין.`,
      `המשרד רשאי לקבל מידע הנוגע ללקוח, להגיש מסמכים, להעביר דיווחים, לקבל הודעות ולנהל התכתבויות במסגרת ההרשאה שניתנה לו.`,
      `אין בהסכם זה לבדו כדי להחליף ייפוי כוח, הרשאה דיגיטלית או אישור נפרד הנדרשים על ידי רשות כלשהי.`,
      `המשרד אינו מתחייב לתוצאה מסוימת בהליכי שומה, החזרי מס, ביטול קנסות, בקשות או פניות לרשויות.`
    ]) +
    sec(++n, "התחייבויות הלקוח", [
      `להעביר למשרד את כל המסמכים והמידע הדרושים לצורך מתן השירותים.`,
      `למסור מידע מלא, נכון, מדויק ואמין לגבי הכנסותיו, הוצאותיו, נכסיו ופעילותו העסקית.`,
      `להעביר מסמכים במועדים שייקבעו על ידי המשרד לצורך עמידה במועדי הדיווח החוקיים.`,
      `להודיע למשרד באופן מיידי על כל שינוי בפרטי העסק, כתובת, פעילות, עובדים, חשבונות בנק או מקורות הכנסה.`,
      `לא להסתיר מידע מהותי ולא למסור מסמכים כוזבים או מטעים.`,
      `לשלם את התשלומים לרשויות המס במועד. הלקוח אחראי לחובות המס שלו, אלא אם הוסכם אחרת בכתב.`,
      `לעדכן את המשרד על כל מכתב, דרישה, קנס, הודעה או פנייה המתקבלים מרשות כלשהי.`,
      `לשתף פעולה עם המשרד ולהמציא כל מסמך נוסף שיידרש.`
    ]) +
    sec(++n, "אחריות מקצועית והסתמכות על מידע", [
      `המשרד יפעל במיומנות ובזהירות מקצועית ובהתאם להיקף השירות שהוזמן.`,
      `המשרד רשאי להסתמך על הנתונים והמסמכים שנמסרו לו על ידי הלקוח, בכפוף לחובותיו המקצועיות והחוקיות.`,
      `הלקוח יישא באחריות לנכונות המידע שמסר ולשלמותו.`,
      `אין באמור כדי לגרוע מאחריות המשרד בגין רשלנות מקצועית, הפרת חובה חוקית או כל אחריות שאינה ניתנת להתניה על פי דין.`,
      `המשרד אינו אחראי לקנסות, ריביות או חיובים הנובעים ממידע שגוי או חסר שנמסר על ידי הלקוח, מאי-העברת מסמכים במועד או מאי-תשלום חובות על ידי הלקוח, ככל שהדבר אינו נובע ממחדל של המשרד.`
    ]) +
    sec(++n, "שכר טרחה ותנאי תשלום", [
      `הלקוח ישלם למשרד שכר טרחה חודשי בהתאם לחבילת השירות שנבחרה${d.svc ? ` (${esc(d.svc)})` : ""}: ${d.feeMonthly ? money(d.feeMonthly) : blank + " ש\"ח"} בתוספת מע"מ כדין, ככל שחל.`,
      ...(d.feeAnnual ? [`עבור הכנת הדוח השנתי ישלם הלקוח שכר טרחה בסך ${money(d.feeAnnual)} בתוספת מע"מ כדין, ככל שחל, לכל שנת מס.`] : []),
      `התשלום יתבצע באמצעות העברה בנקאית, כרטיס אשראי, הוראת קבע או אמצעי תשלום אחר שיוסכם.`,
      `שירותים מיוחדים, לרבות דוחות מתקנים, הצהרות הון, ביקורות, טיפול בשומות, דיונים, השגות, בקשות מיוחדות וטיפול בתיקים מורכבים, יתומחרו בנפרד.`,
      `במקרה של פיגור בתשלום, המשרד יהיה רשאי לשלוח התראה ולפעול בהתאם להוראות ההסכם והדין.`,
      `אין בהפסקת תשלום כדי לפטור את הלקוח מתשלום עבור שירותים שכבר ניתנו.`
    ]) +
    sec(++n, "שמירת מסמכים וסודיות", [
      `המשרד מתחייב לשמור על סודיות המידע העסקי והאישי של הלקוח ולא להעבירו לצדדים שלישיים אלא בהתאם לדין, לצורך מתן השירותים או מכוח הסכמה והרשאה מתאימה.`,
      `המשרד ינקוט אמצעים סבירים לשמירה על אבטחת המידע והמסמכים.`,
      `הלקוח מאשר כי לצורך מתן השירותים ייתכן שיהיה צורך להעביר מידע לגורמים מקצועיים, לרשויות ולספקי מערכות רלוונטיים, בכפוף לדין ולהרשאות הנדרשות.`,
      `שמירת המסמכים תיעשה בהתאם לחובות החוקיות והמקצועיות החלות על המשרד.`
    ]) +
    sec(++n, "הפסקת התקשרות", [
      `כל אחד מהצדדים רשאי להביא את ההתקשרות לסיום באמצעות הודעה בכתב לצד השני.`,
      `במקרה של סיום ההתקשרות, המשרד יפעל להסדרת סיום הטיפול והייצוג בהתאם לדין ולהרשאות שניתנו.`,
      `הלקוח יהיה אחראי לדאוג להמשך טיפול בענייניו מול רשויות המס, לרבות מינוי מייצג חלופי במידת הצורך.`,
      `המשרד יעמיד לרשות הלקוח את המסמכים והמידע המגיעים לו בהתאם לדין, להסכם ולחובות שמירת המסמכים.`,
      `סיום ההתקשרות אינו מבטל חובות כספיים שנוצרו עד למועד הסיום.`
    ]) +
    sec(++n, "הגבלת היקף השירות", [
      `ההסכם מתייחס לשירותים שהוגדרו במפורש במסגרת ההתקשרות.`,
      `המשרד אינו מתחייב לטפל בהליכים משפטיים, ייצוג בבתי משפט, הליכי חקירה או הליכים מיוחדים שאינם במסגרת סמכותו המקצועית.`,
      `במקרה שבו נדרש שירות של בעל מקצוע נוסף, המשרד יהיה רשאי להמליץ ללקוח לפנות לגורם המוסמך.`
    ]) +
    `<h4><span class="num">${++n}</span>הצהרות והסכמה</h4><p>הלקוח מצהיר כי:</p>` +
    bul([`קרא את ההסכם והבין את תוכנו.`, `ידוע לו מהו היקף השירות שהוזמן ומה אינו כלול בו.`, `הוא מתחייב להעביר מידע מלא ונכון.`,
         `הוא מאשר למשרד לפעול בענייניו בהתאם להרשאות שיינתנו.`, `ידוע לו כי האחריות לתשלום חובות המס מוטלת עליו.`, `ניתנה לו האפשרות לשאול שאלות ולקבל הבהרות לפני חתימתו.`]) +
    `<h4><span class="num">${++n}</span>חתימות הצדדים</h4>
     <div class="closing"><p style="margin:0"><b>המשרד:</b> ${esc(OFFICE.owner)} – ${esc(OFFICE.name)}. ההסכם נוסח ונשלח ללקוח לחתימה מטעם המשרד ביום ${new Date(d.c || Date.now()).toLocaleDateString("he-IL")}.</p>
     <p style="margin:0"><b>הלקוח:</b> חתימת הלקוח, פרטיו ומועד החתימה מופיעים בתיבת החתימה שלהלן.</p></div>`;
  },

  rep(d, s){
    return head("ייפוי כוח לייצוג") + parties(d,s) +
    `<p>אני הח"מ, הלקוח, ממנה בזאת את ${esc(OFFICE.owner)} ו/או את ${esc(OFFICE.name)} ו/או את מי מטעמם (להלן: "המייצג") להיות בא כוחי ולייצגני, כמפורט להלן.</p>` +
    sec(1, "הגופים שמולם יינתן הייצוג", [
      `רשות המסים בישראל – מס הכנסה, מע"מ ומיסוי מקרקעין, לרבות פקידי שומה ומשרדי מע"מ.`,
      `המוסד לביטוח לאומי.`,
      `רשם החברות, רשם השותפויות ורשויות ממשלתיות ומקומיות אחרות, ככל שיידרש לצורך מתן השירותים.`
    ]) +
    sec(2, "סמכויות המייצג", [
      `להגיש בשמי דוחות, הצהרות, בקשות, השגות וכל מסמך אחר, לרבות באופן מקוון.`,
      `לקבל מידע, שומות, הודעות, אישורים ומסמכים הנוגעים אליי, ולעיין בתיקיי.`,
      `לנהל בשמי מגעים, דיונים והסדרים מול הרשויות, ולהופיע בפניהן.`,
      `לבקש ולקבל אישורים לניכוי מס במקור, אישורי ניהול ספרים ופריסות תשלום.`
    ]) +
    sec(3, "כללי", [
      `ידוע לי כי לצורך ייצוג מקוון מול רשות המסים וביטוח לאומי ייתכן שיידרש גם אישור ייפוי הכוח במערכות הרשויות עצמן, ואני מתחייב/ת לבצע את האישור לפי בקשת המייצג.`,
      `ייפוי כוח זה יעמוד בתוקפו עד לביטולו בהודעה בכתב למייצג ולרשויות הנוגעות בדבר.`
    ]);
  },

  release(d, s){
    const E = d.endDate ? fmtDate(d.endDate) : blank;
    const one = (n, title, txt) => `<h4><span class="num">${n}</span>${title}</h4><p>${txt}</p>`;
    return head("הודעה על סיום התקשרות,<br>שחרור מייצוג והעברת תיק לקוח") +
    `<div class="parties"><div><b>לכבוד:</b> ${esc(s.name || d.name || blank)}</div><div><b>ת.ז. / ח.פ.:</b> ${esc(s.id || d.id || blank)}</div></div>` +
    `<div class="subject">הנדון: הודעה על סיום התקשרות ושחרור מייצוג המשרד</div>` +
    `<p>הרינו להודיעכם בזאת כי החל מיום ${E} מסתיימת ההתקשרות המקצועית בין משרדנו, ${esc(OFFICE.owner)} – ${esc(OFFICE.profession)} (להלן: "המשרד"), לבין הלקוח.</p>` +
    `<p>בהתאם לכך, החל מהמועד האמור, המשרד מפסיק את מתן שירותי הנהלת החשבונות, הכנת הדיווחים, הטיפול השוטף והייצוג מול רשויות המס, וזאת בכפוף להוראות הדין ולהשלמת הפעולות הנדרשות לסיום ההתקשרות.</p>` +
    one(1, "סיום הייצוג והטיפול", `המשרד לא יהיה אחראי לביצוע דיווחים, הגשת מסמכים, מעקב אחר מועדי דיווח ותשלום או טיפול בפניות שיתקבלו לאחר מועד סיום ההתקשרות, למעט פעולות שהמשרד התחייב להשלים במפורש ובכתב.`) +
    one(2, "אחריות להמשך טיפול", `החל ממועד סיום ההתקשרות, האחריות להסדרת הטיפול החשבונאי והמיסויי, לרבות הגשת דוחות תקופתיים, דיווחים לרשויות המס, תשלומים, מקדמות, ניכויים וכל חובה חוקית אחרת, תחול על הלקוח ו/או על בעל המקצוע החדש שייבחר מטעמו, בהתאם לדין.`) +
    one(3, "מסירת מסמכים והעברת התיק", `המשרד יעמיד לרשות הלקוח או לנציגו המוסמך את המסמכים והנתונים המצויים ברשותו הנוגעים לתקופת הטיפול, בהתאם להוראות הדין, לחובות שמירת המסמכים ולהסדרי ההתקשרות בין הצדדים.`) +
    one(4, "חובות כספיים", d.balance
      ? `נכון למועד סיום ההתקשרות קיימת יתרת חוב בגין שירותים שניתנו בסך ${money(d.balance)}. הלקוח מתחייב להסדירה בהתאם לתנאי ההתקשרות והדין.`
      : `ככל שקיימת יתרת חוב בגין שירותים שניתנו עד למועד סיום ההתקשרות, הלקוח מתחייב להסדירה בהתאם לתנאי ההתקשרות והדין.`) +
    one(5, "הרשאות וייצוג מול רשויות", `המשרד יפעל להסדרת סיום ההרשאות והייצוג מטעמו מול רשויות המס והגורמים הרלוונטיים, בהתאם להליכים ולדרישות החלים על ביטול ייצוג והרשאות.`) +
    one(6, "אישור קבלת הודעת השחרור", `הלקוח מאשר כי קיבל את הודעת סיום ההתקשרות, ידוע לו כי עליו לדאוג להמשך טיפול בענייניו החשבונאיים והמיסויים, וכי עליו לוודא שלא יוחמצו מועדי דיווח ותשלום החלים עליו.`) +
    `<div class="closing"><p style="margin:0">בברכה,</p><p style="margin:0;font-weight:800">${esc(OFFICE.owner)}</p><p style="margin:0">${esc(OFFICE.name)} – ${esc(OFFICE.profession)} · טלפון: ${esc(OFFICE.phone)} · דוא"ל: ${esc(OFFICE.email)}</p></div>` +
    `<h4>אישור הלקוח</h4><p>אני הח"מ מאשר/ת כי קיבלתי את הודעת סיום ההתקשרות והשחרור מייצוג המשרד.</p>`;
  },

  handover(d, s){
    const H = d.handDate ? fmtDate(d.handDate) : blank;
    const items = (d.items ? String(d.items).split(",").filter(x => x !== "").map(i => HAND_ITEMS[+i]) : [])
      .concat((d.other || "").split("\n").map(x => x.trim()).filter(Boolean)).map(esc);
    const dl = (d.deadlines || "").split("\n").map(x => x.trim()).filter(Boolean).map(esc);
    const rep = `${esc(s.name || d.repName || blank)}${d.repRole && d.repRole !== "הלקוח עצמו" ? ", " + esc(d.repRole) : ""}${d.repLicense ? ", רישיון מס' " + esc(d.repLicense) : ""}, ת.ז./ח.פ. ${esc(s.id || blank)}, טלפון: ${esc(s.phone || blank)}`;
    let n = 0;
    return head("אישור מסירת תיק חשבונאי<br>למייצג חדש") +
    `<div class="parties">
      <div><b>המוסר:</b> ${esc(OFFICE_FULL)}, ת.ז./ע.מ. ${esc(OFFICE.taxId)}, ${esc(OFFICE.address)} (להלן: "המשרד")</div>
      <div><b>המקבל:</b> ${rep} (להלן: "המקבל")</div>
      <div><b>הלקוח בעל התיק:</b> ${esc(d.name || blank)}${d.id ? ", ת.ז./ח.פ. " + esc(d.id) : ""} (להלן: "הלקוח")</div>
    </div>` +
    sec(++n, "העברת התיק", [
      `בהמשך להודעה על סיום ההתקשרות בין המשרד לבין הלקוח, ולבקשת הלקוח, מסר המשרד למקבל ביום ${H} את התיק החשבונאי של הלקוח, להמשך טיפול.`,
      `אופן המסירה: ${esc(d.method || "מסירה פיזית")}.`
    ]) +
    (items.length ? sec(++n, "החומר שנמסר", items) : "") +
    sec(++n, "הצהרות המקבל", [
      `המקבל מאשר כי קיבל מהמשרד את החומר המפורט במסמך זה, וכי ניתנה לו האפשרות לבדוק אותו.`,
      `ככל שיתגלה חוסר או אי-התאמה בחומר שנמסר, המקבל יודיע על כך למשרד בכתב בתוך 14 ימים ממועד המסירה.`,
      `החל ממועד המסירה, האחריות לטיפול השוטף בענייני הלקוח, לרבות הגשת דיווחים, מעקב אחר מועדי דיווח ותשלום וייצוג מול הרשויות, עוברת למקבל ו/או ללקוח, בהתאם להסכמות ביניהם ולדין.`,
      `המקבל מתחייב לשמור על סודיות המידע שנמסר לו ולהשתמש בו לצורך הטיפול בענייני הלקוח בלבד.`
    ]) +
    (dl.length ? sec(++n, "מועדים קרובים לתשומת לב", [`המשרד מפנה את תשומת לב המקבל למועדי הדיווח והתשלום הקרובים הבאים, הידועים למשרד במועד המסירה:`, ...dl]) : "") +
    sec(++n, "שמירת העתקים ותיעוד", [
      `המשרד רשאי לשמור העתקים מהחומר שנמסר, ככל שהדבר נדרש לפי דין או לצורך התיעוד המקצועי של המשרד, תוך שמירה על סודיות.`,
      `מסמך זה מהווה תיעוד לסיום הטיפול במשרד ולהעברת החומר למקבל.`
    ]) +
    `<h4><span class="num">${++n}</span>אישור המקבל</h4>
     <div class="closing"><p style="margin:0">אני הח"מ מאשר/ת כי קיבלתי את התיק החשבונאי של הלקוח ואת החומר המפורט לעיל, וכי ידוע לי שהחל ממועד המסירה האחריות להמשך הטיפול אינה חלה עוד על המשרד.</p></div>
     <div class="foot">המסמך יישמר כחלק מתיק הלקוח ומהתיעוד המקצועי של המשרד.</div>`;
  },

  annual(d, s){
    const Y = esc(d.taxYear || "_____");
    let n = 0;
    let html = head("כתב הצהרה, התחייבות, אישור והסמכה<br>להגשת דוח שנתי למס הכנסה", `שנת המס ${Y}`) + parties(d,s) +
    (d.reportLink ? `<p>לצפייה בגרסה הסופית של הדוח: <a href="${esc(d.reportLink)}" target="_blank" rel="noopener">${esc(d.reportLink)}</a></p>` : "") +
    sec(++n, "הצהרת הלקוח בדבר נכונות ושלמות המידע", [
      `הלקוח מצהיר ומאשר כי מסר למשרד את מלוא המידע, הנתונים, המסמכים והאסמכתאות הנדרשים לצורך הכנת הדוח השנתי לשנת המס ${Y}.`,
      `הלקוח מצהיר כי כל המידע והמסמכים שנמסרו על ידו הינם נכונים, מדויקים, מלאים ומשקפים נאמנה את מצבו הכלכלי, העסקי והאישי ואת הכנסותיו והוצאותיו בשנת המס הרלוונטית.`,
      `הלקוח מאשר כי דיווח למשרד על כלל מקורות הכנסתו, לרבות הכנסות מעסק, משכורת, פעילות עצמאית, הכנסות נוספות, הכנסות מחו"ל, הכנסות מהשקעות וכל מקור הכנסה אחר, ככל שקיים.`,
      `הלקוח מתחייב כי לא הסתיר מהמשרד מידע מהותי, מסמך, הכנסה, נכס, פעילות עסקית או פרט אחר אשר עשוי להשפיע על חבות המס או על אופן הדיווח לרשויות המס.`
    ]) +
    sec(++n, "אחריות הלקוח למידע ולמסמכים", [
      `הלקוח נושא באחריות מלאה לנכונותם, לשלמותם ולאמיתותם של הנתונים והמסמכים שמסר למשרד.`,
      `הלקוח מאשר כי המשרד הסתמך על המידע והמסמכים שנמסרו על ידו לצורך הכנת הדוח, וכי המשרד אינו אחראי למידע שגוי, חסר, מטעה או בלתי מדויק שנמסר על ידי הלקוח.`,
      `הלקוח מתחייב למסור למשרד ללא דיחוי כל מידע נוסף או מסמך שיידרש לצורך השלמת הדוח או לצורך בירור מול רשויות המס.`,
      `הלקוח מאשר כי ככל שלא מסר מידע מהותי, או ככל שמסר מידע שגוי או חלקי, האחריות לתוצאות הנובעות מכך תחול עליו, בכפוף לכל דין.`
    ]) +
    sec(++n, "אישור עיון ובדיקת הדוח", [
      `הלקוח מאשר כי ניתנה לו האפשרות לעיין בגרסה הסופית של הדוח השנתי, בנתונים הכלולים בו ובתוצאות חישוב המס, ככל שהוצגו בפניו.`,
      `הלקוח מאשר כי הפרטים המופיעים בדוח תואמים את המידע והמסמכים שמסר למשרד, וכי לא ידוע לו על פרט מהותי נוסף שהיה צריך להיכלל בדוח ולא נכלל בו.`,
      `הלקוח מתחייב להודיע למשרד באופן מיידי על כל טעות, השמטה או אי-התאמה שיתגלו לאחר עיון בדוח ולפני הגשתו.`,
      `הלקוח מבין כי הגשת דוח שנתי לרשות המסים אינה מהווה אישור מצד רשות המסים לנכונות הנתונים או לקבלת עמדות המס הכלולות בו.`
    ]) +
    sec(++n, "היקף השירות והסתמכות על מידע שנמסר", [
      `הכנת הדוח מתבצעת על בסיס המידע, המסמכים וההצהרות שנמסרו על ידי הלקוח.`,
      `מובהר כי השירות אינו מהווה ביקורת חשבונאית, חקירה, אימות עצמאי של כלל הנתונים או בדיקה פורנזית של המסמכים, אלא אם הוסכם אחרת בכתב.`,
      `המשרד רשאי לבקש הבהרות, מסמכים ואסמכתאות נוספות, וכן להימנע מהגשת הדוח עד לקבלת מידע מספק במקרה שבו מתעורר ספק מהותי באשר לנכונות הנתונים.`,
      `המשרד לא יידרש לכלול בדוח נתון אשר אינו נתמך במידע או באסמכתאות מספקות, או אשר קיים לגביו חשש סביר לאי-נכונותו, והכול בכפוף להוראות הדין.`
    ]) +
    sec(++n, "אחריות בגין מידע חסר או הצהרות לא נכונות", [
      `הלקוח מאשר כי ידוע לו שמסירת מידע כוזב, השמטת הכנסות או הצגת מסמכים שאינם משקפים את המציאות עלולים לגרור השלכות אזרחיות, כספיות ואף פליליות, בהתאם להוראות הדין.`,
      `ככל שיתברר לאחר הגשת הדוח כי קיימים נתונים או מסמכים שלא נמסרו למשרד, או כי מידע שנמסר היה שגוי או חלקי, הלקוח מתחייב לשתף פעולה באופן מלא לצורך תיקון הדוח או ביצוע הפעולות הנדרשות מול רשויות המס.`,
      `אין באמור במסמך זה כדי לפטור את המשרד מאחריות מקצועית המוטלת עליו על פי דין.`
    ]) +
    sec(++n, "אישור והסמכה להגשת הדוח", [
      `הלקוח מאשר ומסמיך את המשרד לפעול בשמו לצורך הגשת הדוח השנתי לשנת המס ${Y} באמצעות המערכות המקוונות של רשות המסים, בהתאם להרשאות שניתנו כדין.`,
      `הלקוח מאשר כי חתימתו על מסמך זה מהווה אישור מצדו להגשת הגרסה הסופית של הדוח, בהתאם לנתונים שהוצגו לו ואושרו על ידו.`,
      `הלקוח מתחייב לשתף פעולה עם המשרד ולספק כל אישור, חתימה או מסמך נוסף שיידרשו לצורך השלמת הליך ההגשה.`
    ]);
    if (d.resultType === "refund") html += sec(++n, "תוצאות חישוב המס והחזר צפוי", [
      `על פי הנתונים שהועברו למשרד, הלקוח זכאי להחזר מס משוער בסך של ${money(d.resultAmount) || blank}. מובהר כי מדובר באומדן בלבד.`,
      `אין באומדן זה משום התחייבות לקבלת החזר מס, התחייבות למועד קבלתו או הבטחה בדבר סכום ההחזר הסופי.`,
      `סכום ההחזר הסופי, ככל שיאושר, ייקבע באופן בלעדי על ידי רשות המסים, לאחר בדיקותיה ובהתאם להוראות הדין.`,
      `הלקוח מודע לכך שרשות המסים רשאית לדרוש מסמכים נוספים, לערוך בדיקות, לבצע שינויים בשומה או לדחות רכיבים מסוימים בדוח בהתאם לסמכויותיה.`
    ]);
    if (d.resultType === "pay") html += sec(++n, "תוצאות חישוב המס ויתרה לתשלום", [
      `על פי הנתונים שהועברו למשרד, קיימת יתרת מס לתשלום משוערת בסך של ${money(d.resultAmount) || blank}, בתוספת הפרשי הצמדה וריבית כחוק, ככל שיחולו.`,
      `האחריות לתשלום היתרה במועד חלה על הלקוח בלבד.`,
      `הסכום הסופי ייקבע על ידי רשות המסים, אשר רשאית לדרוש מסמכים נוספים, לערוך בדיקות ולבצע שינויים בשומה בהתאם לסמכויותיה.`
    ]);
    html += `<h4><span class="num">${++n}</span>הצהרה סופית והסכמה</h4>
      <div class="closing"><p style="margin:0 0 8px">אני הח"מ מצהיר ומאשר כי קראתי את האמור במסמך זה, הבנתי את תוכנו ואת משמעותו המשפטית, ניתנה לי האפשרות להעלות שאלות ולקבל הבהרות, ואני מאשר את נכונות הפרטים וההצהרות המופיעים בו.</p>
      <p style="margin:0">אני מאשר כי חתימתי נעשית מרצוני החופשי, לאחר שהבנתי כי האחריות למסירת מידע מלא, נכון ומדויק מוטלת עליי, וכי המשרד רשאי להסתמך על הצהרותיי לצורך מתן השירות והגשת הדוח השנתי.</p></div>
      <div class="foot">המסמך יישמר כחלק מתיק הלקוח ומהתיעוד המקצועי של המשרד.</div>`;
    return html;
  }
};

/* ==================== הפקת PDF מעוצב ==================== */
async function buildPDF({ s, sigCanvas, now, hash, ip }){
  const W = 1240, H = 1754, M = 92, FONT = 'Assistant, Arial, "Noto Sans Hebrew", "Segoe UI", sans-serif';
  const BOTTOM = H - 130;
  try { await document.fonts.load(`700 24px Assistant`); await document.fonts.load(`400 24px Assistant`); } catch(e){}
  const logo = await new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = LOGO_URL; });
  const pages = []; let ctx, y;
  const font = (px, w) => ctx.font = `${w || 400} ${px}px ${FONT}`;
  const grad = (x0, x1) => { const g = ctx.createLinearGradient(x1, 0, x0, 0); g.addColorStop(0, COLORS.teal); g.addColorStop(.5, COLORS.aqua); g.addColorStop(1, COLORS.blue); return g; };
  function rr(x, yy, w, h, r, fill, stroke){ ctx.beginPath(); ctx.moveTo(x+r,yy); ctx.arcTo(x+w,yy,x+w,yy+h,r); ctx.arcTo(x+w,yy+h,x,yy+h,r); ctx.arcTo(x,yy+h,x,yy,r); ctx.arcTo(x,yy,x+w,yy,r); ctx.closePath();
    if (fill){ ctx.fillStyle = fill; ctx.fill(); } if (stroke){ ctx.strokeStyle = stroke; ctx.lineWidth = 2; ctx.stroke(); } }

  function newPage(){
    const c = document.createElement("canvas"); c.width = W; c.height = H; pages.push(c);
    ctx = c.getContext("2d"); ctx.fillStyle = "#fff"; ctx.fillRect(0,0,W,H);
    ctx.fillStyle = grad(0, W); ctx.fillRect(0, 0, W, 10);                     // פס עליון
    if (logo) { const h = 74, w = logo.width * h / logo.height; ctx.drawImage(logo, W - M - w, 40, w, h); }
    ctx.direction = "ltr"; ctx.textAlign = "left"; ctx.fillStyle = COLORS.gray;
    font(19, 600); ctx.fillText(OFFICE.phone, M, 60);
    font(19); ctx.fillText(OFFICE.email, M, 86);
    ctx.direction = "rtl"; ctx.textAlign = "left"; ctx.fillText(OFFICE.address, M, 112);
    ctx.fillStyle = grad(M, W - M); ctx.fillRect(M, 134, W - 2*M, 3);
    y = 175;
  }
  function wrap(text, maxW){
    const out = [];
    for (const para of String(text).split("\n")) {
      let line = "";
      for (let w of para.split(/\s+/).filter(Boolean)) {
        while (ctx.measureText(w).width > maxW) { let k = w.length; while (k > 1 && ctx.measureText(w.slice(0,k)).width > maxW) k--;
          if (line) { out.push(line); line = ""; } out.push(w.slice(0,k)); w = w.slice(k); }
        const t = line ? line + " " + w : w;
        if (ctx.measureText(t).width > maxW && line) { out.push(line); line = w; } else line = t;
      }
      if (line) out.push(line);
    }
    return out;
  }
  const ensure = h => { if (y + h > BOTTOM) newPage(); };
  function text(str, { size = 22, weight = 400, indent = 0, right = 0, gap = 10, align = "right", color = COLORS.gray, dir = "rtl", lh = 1.6, width } = {}){
    font(size, weight); const L = Math.round(size * lh);
    const maxW = width || (W - 2*M - indent - right);
    for (const ln of wrap(str, maxW)) {
      ensure(L); ctx.fillStyle = color; ctx.direction = dir;
      ctx.textAlign = align === "center" ? "center" : (dir === "ltr" ? "left" : "right");
      const x = align === "center" ? W/2 : (dir === "ltr" ? M + right : W - M - indent - right);
      ctx.fillText(ln, x, y + size); y += L;
    }
    y += gap;
  }
  const measure = (str, size, weight, maxW) => { font(size, weight); return wrap(str, maxW).length * Math.round(size * 1.6); };
  const clean = el => el.textContent.replace(/\s+/g, " ").trim();

  newPage();
  const root = document.createElement("div"); root.innerHTML = TEMPLATES[D.t](D, s);
  for (const el of root.children) {
    const cl = el.classList;
    if (cl.contains("dtitle")) {
      el.innerHTML.split(/<br\s*\/?>/i).forEach(t => text(t.replace(/<[^>]+>/g,""), { size: 36, weight: 800, align: "center", color: COLORS.deep, gap: 0, lh: 1.4 }));
      y += 6;
    }
    else if (cl.contains("dsub")) text(clean(el), { size: 25, weight: 700, align: "center", color: COLORS.teal, gap: 0 });
    else if (cl.contains("ddate")) text(clean(el), { size: 18, align: "center", color: "#8a92a3", gap: 4 });
    else if (cl.contains("dline")) { ctx.fillStyle = grad(W/2 - 60, W/2 + 60); rr(W/2 - 60, y, 120, 5, 2.5, grad(W/2 - 60, W/2 + 60)); y += 30; }
    else if (cl.contains("parties")) {
      const rows = [...el.children].map(clean), inner = W - 2*M - 60;
      const h = rows.reduce((a, r) => a + measure(r, 21, 400, inner) + 8, 0) + 28;
      ensure(h);
      rr(M, y, W - 2*M, h, 14, COLORS.tint); ctx.fillStyle = COLORS.teal; ctx.fillRect(W - M - 7, y, 7, h);
      y += 16; rows.forEach(r => text(r, { size: 21, right: 32, indent: 0, width: inner, color: COLORS.gray, gap: 8 }));
      y += 22;
    }
    else if (el.tagName === "H4") {
      const num = el.querySelector(".num")?.textContent || "", title = clean(el).replace(new RegExp("^" + num), "").trim();
      ensure(110); y += 14;
      const cx = W - M - 20, cy = y + 20;
      if (num) { ctx.beginPath(); ctx.arc(cx, cy, 20, 0, Math.PI*2); ctx.fillStyle = grad(cx - 20, cx + 20); ctx.fill();
        ctx.fillStyle = "#fff"; font(20, 800); ctx.textAlign = "center"; ctx.direction = "ltr"; ctx.fillText(num, cx, cy + 7); }
      ctx.fillStyle = COLORS.deep; font(26, 800); ctx.textAlign = "right"; ctx.direction = "rtl"; ctx.fillText(title, num ? W - M - 54 : W - M, cy + 9);
      y += 50; ctx.fillStyle = COLORS.line; ctx.fillRect(M, y, W - 2*M, 2); y += 16;
    }
    else if (cl.contains("clause")) {
      const n = el.children[0].textContent, t = clean(el.children[1]);
      font(21); ensure(36);
      ctx.fillStyle = COLORS.teal; font(21, 800); ctx.direction = "ltr"; ctx.textAlign = "right"; ctx.fillText(n, W - M, y + 21);
      text(t, { size: 21, indent: 52, gap: 6 });
    }
    else if (el.tagName === "OL") {
      [...el.children].forEach((li, i) => { font(21); ensure(36);
        ctx.fillStyle = COLORS.teal; font(21, 800); ctx.direction = "ltr"; ctx.textAlign = "right"; ctx.fillText(`${i+1}.`, W - M, y + 21);
        text(clean(li), { size: 21, indent: 40, gap: 6 }); });
    }
    else if (cl.contains("closing")) {
      const ps = [...el.querySelectorAll("p")].map(clean), inner = W - 2*M - 50;
      const h = ps.reduce((a, p) => a + measure(p, 21, 400, inner) + 8, 0) + 26;
      ensure(h); rr(M, y, W - 2*M, h, 14, COLORS.tint2); y += 14;
      ps.forEach(p => text(p, { size: 21, right: 25, width: inner, gap: 8 })); y += 16;
    }
    else if (cl.contains("subject")) text(clean(el), { size: 23, weight: 800, color: COLORS.deep, gap: 12 });
    else if (cl.contains("foot")) text(clean(el), { size: 18, align: "center", color: "#8a92a3", gap: 6 });
    else text(clean(el), { size: 21, gap: 12 });
  }

  // תיבת חתימה
  const boxH = 290; ensure(boxH + 20); y += 12;
  rr(M, y, W - 2*M, boxH, 16, "#fff", COLORS.line);
  ctx.fillStyle = grad(M, W - M); ctx.fillRect(M + 16, y, W - 2*M - 32, 4);
  const top = y; y += 26;
  text(D.t === "handover" ? "פרטי חתימת המייצג החדש (המקבל)" : "פרטי חתימת הלקוח", { size: 22, weight: 800, color: COLORS.deep, right: 28, gap: 6 });
  const half = (W - 2*M) / 2 - 40;
  [["שם מלא", s.name], ["תעודת זהות / ח.פ.", s.id], ["טלפון", s.phone || "—"], ["תאריך ושעה", now.toLocaleString("he-IL")]].forEach(([k, v]) => {
    font(20, 700); ctx.fillStyle = COLORS.teal; ctx.direction = "rtl"; ctx.textAlign = "right"; ctx.fillText(k + ":", W - M - 28, y + 20);
    const kw = ctx.measureText(k + ":").width + 12;
    font(20); ctx.fillStyle = COLORS.gray; ctx.fillText(v, W - M - 28 - kw, y + 20); y += 36;
  });
  // החתימה עצמה בצד שמאל של התיבה
  const sh = 150, sw = Math.min(half, sigCanvas.width * sh / sigCanvas.height), sx = M + 30 + (half - sw) / 2;
  ctx.drawImage(sigCanvas, sx, top + 46, sw, sh);
  ctx.fillStyle = COLORS.gray; ctx.fillRect(M + 30, top + 46 + sh + 8, half, 2);
  font(18, 600); ctx.fillStyle = "#8a92a3"; ctx.textAlign = "center"; ctx.fillText(D.t === "handover" ? "חתימת המקבל" : "חתימת הלקוח", M + 30 + half/2, top + 46 + sh + 36);
  y = top + boxH + 18;

  // תיעוד דיגיטלי
  ensure(150);
  const aTop = y; rr(M, y, W - 2*M, 140, 12, "#f6f8fa"); y += 14;
  text("תיעוד חתימה אלקטרונית", { size: 18, weight: 800, color: COLORS.blue, right: 22, gap: 0 });
  text(`מזהה מסמך: ${D.i || "—"} · נחתם: ${now.toLocaleString("he-IL")} · הקישור נוצר: ${new Date(D.c || now).toLocaleString("he-IL")} · כתובת IP: ${ip}`, { size: 16, right: 22, color: "#555", gap: 0 });
  text(`UTC ${now.toISOString()} · ${navigator.userAgent}`, { size: 14, dir: "ltr", right: 22, color: "#666", gap: 0, width: W - 2*M - 44 });
  text(`SHA-256: ${hash}`, { size: 14, dir: "ltr", right: 22, color: "#666", gap: 0, width: W - 2*M - 44 });
  y = Math.max(y, aTop + 140) + 10;

  // כותרת תחתונה ומספור
  const { jsPDF } = window.jspdf;
  const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
  pages.forEach((c, i) => {
    const x = c.getContext("2d");
    const g = x.createLinearGradient(W - M, 0, M, 0); g.addColorStop(0, COLORS.teal); g.addColorStop(1, COLORS.blue);
    x.fillStyle = g; x.fillRect(M, H - 92, W - 2*M, 2);
    x.font = `400 16px ${FONT}`; x.fillStyle = "#8a92a3"; x.direction = "rtl";
    x.textAlign = "right"; x.fillText(`${OFFICE.name} – ${OFFICE.owner} · ${OFFICE.profession}`, W - M, H - 62);
    x.textAlign = "left"; x.fillText(`עמוד ${i + 1} מתוך ${pages.length}`, M, H - 62);
    x.fillStyle = g; x.fillRect(0, H - 10, W, 10);
    if (i) pdf.addPage();
    pdf.addImage(c.toDataURL("image/jpeg", 0.92), "JPEG", 0, 0, 210, 297);
  });
  return pdf.output("blob");
}


const STATUS = { open: ['ממתין לחתימה', 'warn'], signed: ['נחתם', 'good'], cancelled: ['בוטל', 'mut'], expired: ['פג תוקף', 'mut'] };
const stOf = r => r.status === 'open' && new Date(r.expires_at) < new Date() ? 'expired' : r.status;
const signLink = t => location.origin + location.pathname + '#/sign/' + t;
const SHORT = { fee: 'הסכם התקשרות', rep: 'ייפוי כוח', annual: 'דוח שנתי', release: 'שחרור מייצוג', handover: 'מסירת תיק', form18: 'טופס 18', vatdebt: 'פריסת חוב', itc2550: 'טופס 2550' };
const isForm = t => !!(window.ShrikiForms && window.ShrikiForms.FORMS[t]);

/* ---------- styles (logo colors, scoped to .sg) ---------- */
function css() {
  if (document.getElementById('sg-css')) return;
  const st = document.createElement('style'); st.id = 'sg-css';
  st.textContent = `
  .sg{--teal:#4fb5a5;--aqua:#3a95ad;--sblue:#2c6197;--deep:#1d4f8a;--gray:#474d5f;--tint:#eef7f6;--tint2:#eef3f9;--grad:linear-gradient(90deg,#4fb5a5,#3a95ad 50%,#2c6197);min-height:100vh;background:#f2f6f8;color:#2a3040}
  .sg-top{background:#fff;text-align:center;padding:18px 16px 14px;box-shadow:0 2px 14px rgba(29,79,138,.07);position:relative}
  .sg-top::after{content:"";position:absolute;inset:auto 0 0 0;height:4px;background:var(--grad)}
  .sg-top img{height:54px;max-width:86%}.sg-top span{display:block;margin-top:6px;color:var(--gray);font-weight:600}
  .sg-main{max-width:780px;margin:0 auto;padding:20px 14px 40px}
  .sg-card{background:#fff;border-radius:16px;padding:22px;margin-bottom:18px;box-shadow:0 4px 22px rgba(29,79,138,.07);border:1px solid #edf1f5}
  .sg-card h2{font-size:1.15rem;margin:0 0 14px;color:var(--deep);display:flex;align-items:center;gap:10px}
  .sg-card h2::before{content:"";width:6px;height:22px;border-radius:4px;background:linear-gradient(180deg,var(--teal),var(--sblue))}
  .sg label.f{color:var(--gray)}
  .sg-btn{display:flex;align-items:center;justify-content:center;width:100%;border:0;border-radius:11px;padding:15px;font-weight:700;font-size:1.06rem;cursor:pointer;background:var(--grad);color:#fff;margin-top:12px;box-shadow:0 4px 14px rgba(44,97,151,.25)}
  .sg-btn.wa{background:#25a35a}.sg-btn.lt{background:var(--tint2);color:var(--sblue);box-shadow:none}
  .sg-btn:disabled{opacity:.4;cursor:not-allowed;box-shadow:none}
  .sg-pad{border:2px dashed #b9d7d3;border-radius:14px;background:repeating-linear-gradient(0deg,#fff 0 46px,#f3f8f8 46px 47px);touch-action:none;position:relative;margin-top:6px}
  .sg-pad::after{content:"חתמו כאן";position:absolute;bottom:10px;right:14px;color:#b0c4c8;font-size:.85rem;pointer-events:none}
  .sg-pad canvas{width:100%;height:200px;display:block;border-radius:14px}
  .sg-check{display:flex;gap:10px;align-items:flex-start;margin:12px 0;background:#fbfcfd;border:1px solid #e2e8ee;border-radius:10px;padding:10px 12px}
  .sg-check input{width:20px;height:20px;margin-top:3px;accent-color:#2c6197;flex:none}
  .sg-ok{width:64px;height:64px;border-radius:50%;background:var(--grad);color:#fff;font-size:2rem;display:flex;align-items:center;justify-content:center;margin:4px auto 10px}
  .sg-foot{text-align:center;color:#6b7385;font-size:.82rem;padding-bottom:24px}
  .sg-doc{font-size:1rem;line-height:1.65}
  .sg-doc .dtitle{text-align:center;margin:0 0 4px;color:var(--deep);font:800 1.3rem/1.35 Rubik,Heebo,sans-serif}
  .sg-doc .dsub{text-align:center;color:var(--teal);font-weight:700}
  .sg-doc .ddate{text-align:center;color:#6b7385;font-size:.88rem;margin:4px 0 14px}
  .sg-doc .dline{height:3px;border-radius:3px;background:var(--grad);width:90px;margin:0 auto 18px}
  .sg-doc .parties{background:var(--tint);border-right:4px solid var(--teal);border-radius:10px;padding:12px 14px;margin-bottom:16px;font-size:.95rem}
  .sg-doc .parties div+div{margin-top:6px}
  .sg-doc h4{display:flex;align-items:center;gap:10px;margin:22px 0 10px;color:var(--deep);font-size:1.05rem;padding-bottom:6px;border-bottom:1px solid #e2e8ee}
  .sg-doc h4 .num{flex:none;width:28px;height:28px;border-radius:50%;background:var(--grad);color:#fff;display:inline-flex;align-items:center;justify-content:center;font-size:.85rem}
  .sg-doc .clause{display:flex;gap:10px;margin:0 0 9px}.sg-doc .clause .n{flex:none;min-width:30px;color:var(--teal);font-weight:800}
  .sg-doc .closing{background:var(--tint2);border-radius:10px;padding:12px 14px;margin-top:10px}
  .sg-doc .subject{font-weight:800;color:var(--deep);margin:4px 0 12px}
  .sg-doc .foot{margin-top:16px;text-align:center;color:#6b7385;font-size:.85rem}
  .sg-items{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:6px 14px;margin-top:6px}
  .sg-items label{display:flex;gap:8px;align-items:center;font-size:14px;cursor:pointer}
  .sg-items input{width:18px;height:18px;flex:none}
  .sg-types{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px;margin-bottom:12px}
  .sg-types button{border:1.5px solid var(--line);background:var(--card);border-radius:12px;padding:10px 6px;font-weight:700;cursor:pointer;line-height:1.3}
  .sg-types button small{display:block;font-weight:400;color:var(--mut);font-size:12px}
  .sg-types button[aria-pressed="true"]{border-color:transparent;background:linear-gradient(90deg,#4fb5a5,#2c6197);color:#fff}
  .sg-types button[aria-pressed="true"] small{color:#e6f4f2}`;
  document.head.appendChild(st);
}

/* =====================================================================
   PUBLIC SIGNING PAGE  #/sign/<token>
   ===================================================================== */
let hasInk = false, pdfBlob = null, pdfName = '';
const $ = id => document.getElementById(id);
const val = id => (($(id) || {}).value || '').trim();
const signerData = () => ({ name: val('sName'), id: val('sId'), addr: val('sAddr'), phone: val('sPhone'), email: val('sEmail') });
const renderDoc = () => { if ($('sgDoc')) $('sgDoc').innerHTML = TEMPLATES[D.t](D, signerData()); };

async function page(token, ctx) {
  X = ctx; css(); X.frame(true);
  const shell = (inner, sub) => { document.getElementById('view').innerHTML = `<div class="sg"><div class="sg-top"><img src="${LOGO_URL}" alt="${esc(OFFICE.name)}"><span>${esc(sub || 'חתימה דיגיטלית')}</span></div><div class="sg-main">${inner}</div><div class="sg-foot">${esc(OFFICE.name)} – ${esc(OFFICE.owner)} · ${esc(OFFICE.address)} · ${esc(OFFICE.phone)}</div></div>`; window.scrollTo({ top: 0 }); };
  const msg = (t, p) => shell(`<div class="sg-card" style="text-align:center"><h2 style="justify-content:center">${esc(t)}</h2><p>${esc(p)}</p></div>`);
  let info;
  try { const res = await fetch(X.fnUrl('sign-doc') + '?t=' + encodeURIComponent(token || '')); info = await res.json(); if (!res.ok) throw new Error(info.error || 'הקישור לא נמצא'); }
  catch (e) { return msg('הקישור אינו תקין', e.message + '. נא לפנות למשרד לקבלת קישור חדש.'); }
  if (info.status === 'signed') return msg('המסמך כבר נחתם', `${DOC_NAMES[info.doc_type] || ''} נחתם בתאריך ${new Date(info.signed_at).toLocaleString('he-IL')}. תודה!`);
  if (info.status === 'cancelled') return msg('הבקשה בוטלה', 'הבקשה לחתימה בוטלה על ידי המשרד. לפרטים נא לפנות למשרד.');
  if (info.status === 'expired') return msg('תוקף הקישור פג', 'נא לפנות למשרד לקבלת קישור חדש.');

  if (info.source_url) return pdfPage(token, info, shell);
  const c = info.client || {}, p = info.payload || {};
  D = { ...p, t: info.doc_type, i: info.doc_no, c: info.created_at,
        name: p.name || c.business_name || c.full_name || '', id: p.id || c.business_id || '', phone: p.phone || c.phone || '', email: p.email || c.email || '', addr: p.addr || c.address || '' };
  const ho = D.t === 'handover';
  shell(`${p.note ? `<div class="sg-card" style="background:var(--tint);border-color:#d5ece8">${esc(p.note)}</div>` : ''}
    <div class="sg-card"><div class="sg-doc" id="sgDoc"></div></div>
    <div class="sg-card" id="sgSign">
      <h2>${ho ? 'פרטי המקבל וחתימה' : 'פרטים וחתימה'}</h2>
      <div class="fg"><label class="f">שם מלא / שם העסק<input id="sName" autocomplete="name"></label><label class="f">תעודת זהות / ח.פ.<input id="sId" inputmode="numeric"></label>
      <label class="f">כתובת<input id="sAddr" autocomplete="street-address"></label><label class="f">טלפון<input id="sPhone" inputmode="tel" autocomplete="tel"></label>
      <label class="f">דוא"ל<input id="sEmail" type="email" dir="ltr" autocomplete="email"></label></div>
      <label class="f" style="margin-top:12px">חתימה</label>
      <div class="sg-pad"><canvas id="sgPad"></canvas></div>
      <button class="btn g s" id="sgClear" type="button" style="margin-top:8px">ניקוי חתימה</button>
      ${D.t === 'annual' ? `<label class="sg-check"><input type="checkbox" id="sgFinal"><span>עיינתי בגרסה הסופית של הדוח השנתי ואני מאשר/ת את הגשתה כפי שהיא.</span></label>` : ''}
      <label class="sg-check"><input type="checkbox" id="sgAgree"><span>קראתי את המסמך, הבנתי את תוכנו ואת משמעותו המשפטית, ואני מסכים/ה לו. ידוע לי שחתימתי האלקטרונית מחייבת כמו חתימה בכתב יד.</span></label>
      <button class="sg-btn" id="sgGo" disabled>חתימה ושליחה למשרד</button>
      <p class="note" id="sgMsg" style="text-align:center"></p>
    </div>
    <div class="sg-card" id="sgDone" hidden style="text-align:center"><div class="sg-ok">✓</div><h2 style="justify-content:center">המסמך נחתם ונשלח למשרד</h2><p>עותק חתום נשמר במשרד. אפשר להוריד עותק גם לעצמכם:</p><button class="sg-btn lt" id="sgDl">הורדת המסמך החתום (PDF)</button></div>`,
    DOC_NAMES[D.t] + ' – לחתימה דיגיטלית');
  document.title = DOC_NAMES[D.t] + ' – ' + OFFICE.name;
  if (ho) { $('sName').value = p.repName || ''; $('sPhone').value = p.repPhone || ''; }
  else { $('sName').value = D.name; $('sId').value = D.id; $('sPhone').value = D.phone; $('sEmail').value = D.email; $('sAddr').value = D.addr; }
  ['sName', 'sId', 'sAddr', 'sPhone', 'sEmail'].forEach(id => $(id).addEventListener('input', () => { renderDoc(); updateBtn(); }));
  renderDoc(); setupPad();
  $('sgAgree').onchange = updateBtn; if ($('sgFinal')) $('sgFinal').onchange = updateBtn;
  $('sgGo').onclick = () => doSign(token, info);
  X.loadScript(JSPDF).catch(() => {});
}

/* official PDF form: show the filled form as is, sign under it */
async function pdfPage(token, info, shell) {
  const F = window.ShrikiForms, p = info.payload || {};
  D = { t: info.doc_type, i: info.doc_no, c: info.created_at, name: p.signerName || '' };
  F.css();
  shell(`${p.note ? `<div class="sg-card" style="background:var(--tint);border-color:#d5ece8">${esc(p.note)}</div>` : ''}
    <div class="sg-card"><h2>${esc(info.title || DOC_NAMES[info.doc_type])}</h2><p class="note">נא לעיין בטופס שמולא עבורך. החתימה תוטבע על קו החתימה של הטופס.</p><div class="sgf-pages" id="sgPages"><p class="note">טוען את הטופס...</p></div></div>
    <div class="sg-card" id="sgSign"><h2>פרטי החותם וחתימה</h2>
      <div class="fg"><label class="f">שם מלא<input id="sName" autocomplete="name"></label><label class="f">תעודת זהות / מספר עוסק<input id="sId" inputmode="numeric"></label></div>
      <label class="f" style="margin-top:12px">חתימה</label><div class="sg-pad"><canvas id="sgPad"></canvas></div>
      <button class="btn g s" id="sgClear" type="button" style="margin-top:8px">ניקוי חתימה</button>
      <label class="sg-check"><input type="checkbox" id="sgAgree"><span>קראתי את הטופס ואני מאשר/ת את נכונות הפרטים שבו. ידוע לי שחתימתי האלקטרונית מחייבת כמו חתימה בכתב יד.</span></label>
      <button class="sg-btn" id="sgGo" disabled>חתימה ושליחה למשרד</button><p class="note" id="sgMsg" style="text-align:center"></p></div>
    <div class="sg-card" id="sgDone" hidden style="text-align:center"><div class="sg-ok">✓</div><h2 style="justify-content:center">הטופס נחתם ונשלח למשרד</h2><button class="sg-btn lt" id="sgDl">הורדת הטופס החתום (PDF)</button></div>`,
    (info.title || DOC_NAMES[info.doc_type]) + ' – לחתימה');
  document.title = (info.title || DOC_NAMES[info.doc_type]);
  $('sName').value = p.signerName || ''; $('sId').value = p.signerId || '';
  ['sName', 'sId'].forEach(id => $(id).addEventListener('input', updateBtn));
  setupPad(); $('sgAgree').onchange = updateBtn;
  let src;
  try { src = await F.renderPages(info.source_url, $('sgPages')); }
  catch (e) { console.error(e); $('sgPages').innerHTML = '<p class="note">לא ניתן להציג את הטופס. נא לרענן את הדף.</p>'; return; }
  $('sgGo').onclick = async () => {
    const btn = $('sgGo'); btn.disabled = true; btn.textContent = 'מטביע חתימה ושולח...';
    try {
      const s = signerData(), now = new Date(), hash = await (async () => { const b = await crypto.subtle.digest('SHA-256', src); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); })();
      const blob = await F.stamp(info.doc_type, src, $('sgPad'), [
        ['מסמך', `${info.title || DOC_NAMES[info.doc_type]} · מזהה ${info.doc_no}`],
        ['החותם', `${s.name} · ת.ז./מס' עוסק ${s.id}`],
        ['מועד החתימה', now.toLocaleString('he-IL') + ` (UTC ${now.toISOString()})`],
        ['כתובת IP', info.ip || 'לא זמינה', true],
        ['מכשיר', navigator.userAgent, true],
        ['טביעת אצבע של הטופס הממולא לפני החתימה (SHA-256)', hash, true],
      ]);
      pdfBlob = blob; pdfName = `${(info.title || DOC_NAMES[info.doc_type]).replace(/[\\/:*?"<>|]/g, '')} - ${s.name} - ${now.toISOString().slice(0, 10)}.pdf`;
      const res = await fetch(X.fnUrl('sign-doc'), { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ t: token, doc_hash: hash, pdf: await toB64(blob), signer: { ...s, agree: true } }) });
      const out = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(out.error || 'השליחה נכשלה');
      $('sgSign').hidden = true; $('sgDone').hidden = false; $('sgDone').scrollIntoView({ behavior: 'smooth' });
      $('sgDl').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(pdfBlob); a.download = pdfName; document.body.appendChild(a); a.click(); a.remove(); };
    } catch (e) { console.error(e); X.toast((e && e.message) || 'אירעה שגיאה. נא לנסות שוב.', true); btn.disabled = false; btn.textContent = 'חתימה ושליחה למשרד'; }
  };
}

function setupPad() {
  const c = $('sgPad'), ctx = c.getContext('2d');
  const size = () => { const r = c.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    c.width = r.width * dpr; c.height = r.height * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineWidth = 2.6; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = COLORS.deep; hasInk = false; updateBtn(); };
  size(); let lastW = c.getBoundingClientRect().width;
  window.addEventListener('resize', () => { const w = c.getBoundingClientRect().width; if (Math.abs(w - lastW) > 2 && $('sgPad') === c) { lastW = w; size(); } });
  let drawing = false, last = null;
  const pos = e => { const r = c.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  c.addEventListener('pointerdown', e => { drawing = true; last = pos(e); c.setPointerCapture(e.pointerId); e.preventDefault(); });
  c.addEventListener('pointermove', e => { if (!drawing) return; const p = pos(e);
    ctx.beginPath(); ctx.moveTo(last.x, last.y); ctx.lineTo(p.x, p.y); ctx.stroke(); last = p; if (!hasInk) { hasInk = true; updateBtn(); } e.preventDefault(); });
  ['pointerup', 'pointercancel'].forEach(ev => c.addEventListener(ev, () => drawing = false));
  $('sgClear').onclick = size;
}
function updateBtn() {
  if (!$('sgGo')) return;
  const s = signerData();
  const ok = hasInk && $('sgAgree').checked && s.name && s.id && (!$('sgFinal') || $('sgFinal').checked);
  $('sgGo').disabled = !ok;
  $('sgMsg').textContent = ok ? '' : 'יש למלא שם ות.ז., לחתום ולסמן את תיבות האישור.';
}
async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}
const toB64 = async blob => { const a = new Uint8Array(await blob.arrayBuffer()); let s = ''; for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode.apply(null, a.subarray(i, i + 0x8000)); return btoa(s); };

async function doSign(token, info) {
  const btn = $('sgGo'); btn.disabled = true; btn.textContent = 'מפיק ושולח את המסמך...';
  try {
    await X.loadScript(JSPDF);
    for (let i = 0; i < 100 && !window.jspdf; i++) await new Promise(r => setTimeout(r, 100));
    if (!window.jspdf) throw new Error('טעינת רכיב ה-PDF נכשלה. נא לרענן את הדף.');
    const s = signerData(), now = new Date();
    const hash = await sha256($('sgDoc').innerText + '|' + JSON.stringify(s) + '|' + now.toISOString() + '|' + D.i);
    pdfName = `${DOC_NAMES[D.t]} - ${D.t === 'handover' ? D.name : s.name} - ${now.toISOString().slice(0, 10)}.pdf`.replace(/[\\/:*?"<>|]/g, '');
    pdfBlob = await buildPDF({ s, sigCanvas: $('sgPad'), now, hash, ip: info.ip || 'לא זמין' });
    const res = await fetch(X.fnUrl('sign-doc'), { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ t: token, doc_hash: hash, pdf: await toB64(pdfBlob), signer: { ...s, agree: true, final_ok: !!$('sgFinal')?.checked } }) });
    const out = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(out.error || 'השליחה נכשלה');
    $('sgSign').hidden = true; $('sgDone').hidden = false; $('sgDone').scrollIntoView({ behavior: 'smooth' });
    $('sgDl').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(pdfBlob); a.download = pdfName; document.body.appendChild(a); a.click(); a.remove(); };
  } catch (e) { console.error(e); X.toast((e && e.message) || 'אירעה שגיאה. נא לנסות שוב.', true); btn.disabled = false; btn.textContent = 'חתימה ושליחה למשרד'; }
}

/* =====================================================================
   OFFICE  #/office/sign
   ===================================================================== */
async function office(ctx) {
  X = ctx; css();
  const { sb, q, view, crumb, fdate } = X, f = X.params.f || 'open';
  const rows = await q(sb.from('sign_requests').select('id,token,doc_no,doc_type,title,status,created_at,viewed_at,signed_at,expires_at,signer,signer_ip,pdf_path,payload,client_id,clients(business_name,full_name,business_id,phone)').order('created_at', { ascending: false }).limit(1000));
  rows.forEach(r => r.st = stOf(r));
  const list = rows.filter(r => (f === 'all' || r.st === f) && (!X.params.c || r.client_id === X.params.c));
  const cnt = k => rows.filter(r => r.st === k).length;
  const fb = (k, n) => `<button class="btn ${f === k ? '' : 'g'} s" data-href="#/office/sign${k === 'open' ? '' : '?f=' + k}">${n} (${k === 'all' ? rows.length : cnt(k)})</button>`;
  view(crumb('מסמכים לחתימה', 'הסכמי התקשרות, ייפויי כוח, אישורי דוח שנתי, שחרור ומסירת תיק · הלקוח חותם בקישור, והמסמך החתום נשמר כאן', '#/office') +
    `<div class="k4" style="margin-bottom:18px"><div class="card kpi"><small>ממתינים לחתימה</small><b>${cnt('open')}</b><em>${rows.filter(r => r.st === 'open' && r.viewed_at).length} נצפו</em></div><div class="card kpi"><small>נחתמו</small><b style="color:var(--good)">${cnt('signed')}</b><em>${rows.filter(r => r.st === 'signed' && r.signed_at > new Date(Date.now() - 30 * 864e5).toISOString()).length} ב-30 הימים האחרונים</em></div></div>
    <div class="row noprint" style="margin-bottom:12px">${fb('open', 'ממתינים')}${fb('signed', 'נחתמו')}${fb('expired', 'פג תוקף')}${fb('cancelled', 'בוטלו')}${fb('all', 'הכול')}<span class="grow"></span><button class="btn" id="sgNew">+ בקשת חתימה חדשה</button></div>
    <div class="card" style="padding:6px 10px">${list.length ? `<div class="scroll"><table class="stack"><thead><tr><th>לקוח</th><th>מסמך</th><th>סטטוס</th><th>נשלח</th><th>נחתם</th><th></th></tr></thead><tbody>${list.map(r => `<tr><td><b>${esc(r.clients?.business_name || r.clients?.full_name || '')}</b>${r.clients?.business_id ? ` <span class="note">${esc(r.clients.business_id)}</span>` : ''}</td><td>${esc(r.title || DOC_NAMES[r.doc_type])}<div class="note">${esc(r.doc_no)}</div></td><td><span class="tag ${STATUS[r.st][1]}">${STATUS[r.st][0]}</span>${r.st === 'open' ? `<div class="note">${r.viewed_at ? 'נצפה ' + fdate(r.viewed_at) : 'טרם נפתח'}</div>` : ''}</td><td>${fdate(r.created_at)}</td><td>${r.signed_at ? new Date(r.signed_at).toLocaleString('he-IL', { dateStyle: 'short', timeStyle: 'short' }) + `<div class="note">${esc(r.signer?.name || '')}</div>` : '—'}</td><td><div class="row">${r.st === 'signed' ? `<button class="btn s" data-sgpdf="${r.id}">צפייה במסמך</button>` : ''}${r.st === 'open' ? `<button class="btn o s" data-sgshare="${r.id}">שליחה</button><button class="btn g s" data-sgcopy="${r.id}">העתקה</button><button class="btn r s" data-sgcancel="${r.id}">ביטול</button>` : ''}</div></td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">אין מסמכים להצגה.</div>'}</div>`);
  const byId = id => rows.find(r => r.id === id);
  $('sgNew').onclick = () => newRequest(X);
  document.querySelectorAll('[data-sgshare]').forEach(b => b.onclick = () => share(byId(b.dataset.sgshare)));
  document.querySelectorAll('[data-sgcopy]').forEach(b => b.onclick = async () => { const l = signLink(byId(b.dataset.sgcopy).token); try { await navigator.clipboard.writeText(l); X.toast('הקישור הועתק'); } catch (e) { X.toast(l); } });
  document.querySelectorAll('[data-sgcancel]').forEach(b => b.onclick = async () => { if (!await X.confirmBox('ביטול בקשה', 'לבטל את הבקשה לחתימה? הקישור יפסיק לעבוד.', 'ביטול הבקשה')) return; try { await q(sb.from('sign_requests').update({ status: 'cancelled' }).eq('id', b.dataset.sgcancel).eq('status', 'open')); X.toast('הבקשה בוטלה'); X.route(); } catch (er) { X.fail(er); } });
  document.querySelectorAll('[data-sgpdf]').forEach(b => b.onclick = () => details(byId(b.dataset.sgpdf)));
  if (X.params.new) newRequest(X, X.params.new);
}

async function details(r) {
  const { sb, openModal, closeModal } = X;
  const { data } = await sb.storage.from('sign-docs').createSignedUrl(r.pdf_path, 3600);
  const s = r.signer || {};
  openModal(`<div class="sh"><h2>${esc(r.title || DOC_NAMES[r.doc_type])}</h2><button class="btn g s" id="fx">סגירה</button></div>
    <div class="card" style="padding:12px 14px;margin-bottom:12px"><b>${esc(r.clients?.business_name || '')}</b> · ${esc(r.doc_no)}
    <div class="note">נחתם ע"י ${esc(s.name)} (ת.ז./ח.פ. ${esc(s.id)})${s.phone ? ' · ' + esc(s.phone) : ''}${s.email ? ' · ' + esc(s.email) : ''}</div>
    <div class="note">${new Date(r.signed_at).toLocaleString('he-IL')} · כתובת IP: ${esc(r.signer_ip || '—')}</div></div>
    <div class="row">${data?.signedUrl ? `<a class="btn" href="${esc(data.signedUrl)}" target="_blank" rel="noopener">פתיחת ה-PDF החתום</a><a class="btn g" href="${esc(data.signedUrl)}&download=${encodeURIComponent((r.title || 'מסמך') + ' - ' + (r.clients?.business_name || '') + '.pdf')}">הורדה</a>` : '<span class="note">הקובץ לא נמצא</span>'}</div>`);
  $('fx').onclick = closeModal;
}

function share(r) {
  const { openModal, closeModal } = X;
  const ho = r.doc_type === 'handover', p = r.payload || {};
  const name = ho ? (p.repName || '') : (r.clients?.full_name || r.clients?.business_name || '');
  const phone = ho ? (p.repPhone || '') : (r.clients?.phone || '');
  const link = signLink(r.token);
  const msg = `שלום ${name},\nמצורף קישור לחתימה דיגיטלית על ${r.title || DOC_NAMES[r.doc_type]}:\n${link}\n\nתודה,\n${OFFICE.owner} – ${OFFICE.name}`;
  const wa = n => { n = String(n || '').replace(/\D/g, ''); if (n.startsWith('0')) n = '972' + n.slice(1); return n; };
  openModal(`<div class="sh"><h2>שליחה לחתימה · ${esc(r.clients?.business_name || '')}</h2><button class="btn g s" id="fx">סגירה</button></div>
    <p><b>${esc(r.title || DOC_NAMES[r.doc_type])}</b> · ${esc(r.doc_no)}${ho ? ` · נשלח למייצג החדש: ${esc(p.repName || '')}` : ''}</p>
    <label class="f">הקישור<input value="${esc(link)}" readonly dir="ltr"></label>
    <div class="row" style="margin-top:12px"><a class="btn" href="https://wa.me/${wa(phone)}?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">שליחה בוואטסאפ</a><button class="btn o" id="sgcp">העתקת קישור</button><a class="btn g" href="mailto:${esc(ho ? '' : (r.clients?.email || ''))}?subject=${encodeURIComponent((r.title || DOC_NAMES[r.doc_type]) + ' – לחתימה')}&body=${encodeURIComponent(msg)}">שליחה במייל</a><a class="btn g" href="${esc(link)}" target="_blank" rel="noopener">תצוגה מקדימה</a></div>
    <p class="note" style="margin-top:12px">הקישור בתוקף 60 יום. אחרי החתימה המסמך נשמר אוטומטית במסך "מסמכים לחתימה".</p>`);
  $('fx').onclick = () => { closeModal(); X.route(); };
  $('sgcp').onclick = async () => { try { await navigator.clipboard.writeText(link); X.toast('הקישור הועתק'); } catch (e) { X.toast(link); } };
}

/* Engagement-agreement check, shown on the cards that create or send a payment link.
   Informs only: it never blocks sending the link. */
async function agreementBox(ctx, clientId, el) {
  if (!el) return;
  if (!clientId) { el.innerHTML = ''; return; }
  const { sb, q, fdate } = ctx, seq = el.dataset.seq = String(+(el.dataset.seq || 0) + 1);
  const live = () => el.isConnected && el.dataset.seq === seq;
  const box = (cls, tag, text, actions) => { el.innerHTML = `<div class="card" style="padding:10px 14px;margin:0 0 14px"><div class="row"><b>הסכם התקשרות</b><span class="tag ${cls}">${tag}</span><span class="grow"></span>${actions || ''}</div><div class="note" style="margin-top:4px">${text}</div></div>`; };
  box('mut', 'בבדיקה', 'בודק אם יש הסכם התקשרות חתום...');
  try {
    const rows = await q(sb.from('sign_requests').select('id,token,doc_no,doc_type,title,status,created_at,viewed_at,signed_at,expires_at,signer,pdf_path,payload,client_id,clients(business_name,full_name,business_id,phone,email)').eq('client_id', clientId).eq('doc_type', 'fee').order('created_at', { ascending: false }));
    const signed = rows.filter(r => r.status === 'signed').sort((a, b) => a.signed_at < b.signed_at ? 1 : -1)[0];
    const open = rows.find(r => stOf(r) === 'open');
    let url = '';
    if (signed && signed.pdf_path) { try { const { data } = await sb.storage.from('sign-docs').createSignedUrl(signed.pdf_path, 3600); url = data?.signedUrl || ''; } catch (e) { /* the status still shows without the file */ } }
    if (!live()) return;
    if (signed) return box('good', 'יש הסכם חתום', `נחתם ב-${fdate(signed.signed_at)}${signed.signer?.name ? ' ע"י ' + esc(signed.signer.name) : ''} · ${esc(signed.doc_no)}`, url ? `<a class="btn g s" href="${esc(url)}" target="_blank" rel="noopener">פתיחת ההסכם</a>` : '');
    if (open) {
      box('warn', 'ממתין לחתימה', `נשלח ב-${fdate(open.created_at)} · ${open.viewed_at ? 'הלקוח פתח ועוד לא חתם' : 'הלקוח עוד לא פתח'}`, '<button type="button" class="btn o s" data-agr>שליחת ההסכם שוב</button>');
      el.querySelector('[data-agr]').onclick = () => { X = ctx; css(); share(open); };
      return;
    }
    box('bad', 'אין הסכם חתום', `לא נמצא במערכת הסכם התקשרות חתום ללקוח הזה.${rows.some(r => stOf(r) === 'expired') ? ' הסכם שנשלח בעבר פג תוקף.' : ''} אפשר לשלוח את הקישור גם בלי הסכם.`, '<button type="button" class="btn o s" data-agr>שליחת הסכם לחתימה</button>');
    el.querySelector('[data-agr]').onclick = () => newRequest(ctx, clientId).catch(ctx.fail);
  } catch (e) { console.error(e); if (live()) box('mut', 'לא נבדק', 'לא הצלחנו לבדוק אם יש הסכם. אפשר לבדוק במסך "מסמכים לחתימה".'); }
}

async function newRequest(ctx, presetId) {
  X = ctx; css();
  const { sb, q, openModal, closeModal } = X;
  const clients = await q(sb.from('clients').select('id,business_name,full_name,business_id,phone,email,status').order('business_name'));
  const cl = clients.filter(c => c.status !== 'closed' || c.id === presetId);
  const label = c => `${c.business_name || c.full_name}${c.business_id ? ' · ' + c.business_id : ''}`;
  const pre = clients.find(c => c.id === presetId);
  const year = new Date().getFullYear() - 1, iso = new Date().toISOString().slice(0, 10);
  let t = 'fee';
  openModal(`<div class="sh"><h2>בקשת חתימה חדשה</h2><button class="btn g s" id="fx">סגירה</button></div>
    <div class="sg-types" id="sgT">${[['fee', 'הסכם התקשרות', 'שכר טרחה'], ['rep', 'ייפוי כוח', 'ייצוג'], ['annual', 'דוח שנתי', 'הצהרה ואישור'], ['release', 'שחרור', 'סיום התקשרות'], ['handover', 'מסירת תיק', 'למייצג החדש'], ['form18', 'טופס 18', 'סגירת עסק במע"מ'], ['vatdebt', 'פריסת חוב', 'בקשה למע"מ'], ['itc2550', 'טופס 2550', 'סגירת תיק במס הכנסה']].map(([k, a, b]) => `<button type="button" data-t="${k}" aria-pressed="${k === t}">${a}<small>${b}</small></button>`).join('')}</div>
    <form id="sgf">
      <label class="f">חיפוש לקוח<input id="sgq" type="search" placeholder="הקלידו שם או מספר עוסק" autocomplete="off"></label>
      <label class="f">לקוח<select name="client" id="sgcl" required></select></label>
      <div data-for="fee"><div class="fg">
        <label class="f">סוג העסק<select name="biz">${['עוסק פטור', 'עוסק מורשה', 'חברה', 'עמותה', 'שכיר / אחר'].map(x => `<option ${x === 'עוסק מורשה' ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
        <label class="f">סוג השירות / החבילה<input name="svc" placeholder="לדוגמה: חבילת עוסק מורשה מלאה"></label>
        <label class="f">שכר טרחה חודשי (₪, לפני מע"מ)<input name="feeMonthly" type="number" step="0.01" min="0"></label>
        <label class="f">שכר טרחה לדוח שנתי (₪, אופציונלי)<input name="feeAnnual" type="number" step="0.01" min="0"></label></div>
        <label class="f" style="margin-top:10px">השירותים הכלולים</label><div class="sg-items">${SERVICES.map((x, i) => `<label><input type="checkbox" name="svcs" value="${i}" ${i < 8 ? 'checked' : ''}>${esc(x)}</label>`).join('')}</div></div>
      <div data-for="annual" hidden><div class="fg">
        <label class="f">שנת המס<input name="taxYear" type="number" value="${year}"></label>
        <label class="f">תוצאת חישוב המס<select name="resultType"><option value="">לא לציין</option><option value="refund">החזר מס משוער</option><option value="pay">יתרה לתשלום</option></select></label>
        <label class="f">סכום (₪)<input name="resultAmount" type="number" step="0.01" min="0"></label>
        <label class="f">קישור לגרסה הסופית של הדוח<input name="reportLink" dir="ltr" placeholder="https://..."></label></div></div>
      <div data-for="release" hidden><div class="fg">
        <label class="f">מועד סיום ההתקשרות<input name="endDate" type="date" value="${iso}"></label>
        <label class="f">יתרת חוב פתוחה (₪, אופציונלי)<input name="balance" type="number" step="0.01" min="0"></label></div></div>
      ${window.ShrikiForms ? ['form18', 'vatdebt', 'itc2550'].map(k => `<div data-for="${k}" data-pdf="${k}" hidden><p class="note">הטופס הרשמי יישלח כמו שהוא, בלי לוגו ובלי שינוי במראה. הפרטים שמולאו מתיק הלקוח ניתנים לעריכה. קו החתימה נשאר ריק ללקוח.</p>${window.ShrikiForms.formHtml(k)}<button type="button" class="btn g s" data-preview="${k}" style="margin-top:6px">תצוגה מקדימה של הטופס הממולא</button></div>`).join('') : ''}
      <div data-for="handover" hidden><p class="note">הלקוח שבחרת הוא בעל התיק. המייצג החדש הוא זה שיחתום על קבלת החומר.</p><div class="fg">
        <label class="f">שם המייצג החדש<input name="repName"></label>
        <label class="f">תפקיד<select name="repRole"><option>רואה חשבון</option><option>יועץ מס</option><option>מנהל/ת חשבונות</option><option>הלקוח עצמו</option></select></label>
        <label class="f">מס' רישיון (אופציונלי)<input name="repLicense"></label>
        <label class="f">נייד המייצג החדש<input name="repPhone" inputmode="tel"></label>
        <label class="f">תאריך המסירה<input name="handDate" type="date" value="${iso}"></label>
        <label class="f">אופן המסירה<select name="method"><option>מסירה פיזית</option><option>העברה דיגיטלית</option><option>מסירה פיזית ודיגיטלית</option></select></label></div>
        <label class="f" style="margin-top:10px">החומר שנמסר</label><div class="sg-items">${HAND_ITEMS.map((x, i) => `<label><input type="checkbox" name="items" value="${i}" checked>${esc(x)}</label>`).join('')}</div>
        <label class="f">חומר נוסף (שורה לכל פריט)<textarea name="other" rows="2"></textarea></label>
        <label class="f">מועדי דיווח ותשלום קרובים (שורה לכל מועד)<textarea name="deadlines" rows="2" placeholder="דוח מע&quot;מ לחודשים 11-12 – עד 15.1"></textarea></label></div>
      <label class="f" style="margin-top:10px">הודעה אישית שתופיע בראש הדף (אופציונלי)<textarea name="note" rows="2"></textarea></label>
      <div class="row" style="margin-top:14px"><button class="btn">יצירת קישור לחתימה</button><span class="note">פרטי הלקוח (שם, מספר עוסק, טלפון, מייל וכתובת) נלקחים מהתיק.</span></div>
    </form>`, true);
  $('fx').onclick = closeModal;
  const fillClients = () => {
    const v = $('sgq').value.trim(), cur = $('sgcl').value || (pre ? pre.id : '');
    const hits = cl.filter(c => !v || label(c).includes(v) || (c.full_name || '').includes(v));
    $('sgcl').innerHTML = `<option value="">${hits.length ? `בחרו לקוח (${hits.length})` : 'לא נמצאו לקוחות'}</option>` + hits.map(c => `<option value="${c.id}" ${c.id === cur ? 'selected' : ''}>${esc(label(c))}</option>`).join('');
    if (v && hits.length === 1) $('sgcl').value = hits[0].id;
  };
  $('sgq').oninput = () => { fillClients(); prefillForms(); }; fillClients();
  /* official PDF forms: prefill from the client's file, keep the office's edits */
  const F = window.ShrikiForms; if (F) F.css();
  const taxCache = {};
  const prefillForms = async () => {
    const c = cl.find(x => x.id === $('sgcl').value); if (!F || !c) return;
    if (!(c.id in taxCache)) { try { const { data } = await sb.from('ar_client_tax').select('tz,street,city,zip,file_no,tax_file').eq('client_id', c.id).maybeSingle(); taxCache[c.id] = data || {}; } catch (e) { taxCache[c.id] = {}; } }
    document.querySelectorAll('#sgf [data-pdf]').forEach(box => F.writeValues(box, F.FORMS[box.dataset.pdf].prefill(c, taxCache[c.id]), true));
  };
  document.querySelectorAll('#sgf [data-ff]').forEach(el => el.addEventListener('input', () => el.dataset.touched = '1'));
  $('sgcl').addEventListener('change', prefillForms); prefillForms();
  document.querySelectorAll('#sgf [data-preview]').forEach(b => b.onclick = async () => {
    const w = window.open('', '_blank'); b.disabled = true;
    try { const blob = await F.fill(b.dataset.preview, F.readValues(b.closest('[data-pdf]'))); const u = URL.createObjectURL(blob); if (w) w.location = u; else window.open(u, '_blank'); }
    catch (er) { if (w) w.close(); X.fail(er); } finally { b.disabled = false; }
  });
  const sync = () => { document.querySelectorAll('#sgT [data-t]').forEach(b => b.setAttribute('aria-pressed', b.dataset.t === t)); document.querySelectorAll('#sgf [data-for]').forEach(d => d.hidden = d.dataset.for !== t); };
  document.querySelectorAll('#sgT [data-t]').forEach(b => b.onclick = () => { t = b.dataset.t; sync(); });
  $('sgf').onsubmit = async e => {
    e.preventDefault();
    const fd = new FormData(e.target), g = k => String(fd.get(k) || '').trim();
    const c = cl.find(x => x.id === g('client'));
    if (!c) return X.toast('יש לבחור לקוח מהרשימה', true);
    const p = { note: g('note') };
    if (t === 'fee') Object.assign(p, { biz: g('biz'), svc: g('svc'), feeMonthly: g('feeMonthly'), feeAnnual: g('feeAnnual'), services: fd.getAll('svcs').join(',') });
    if (t === 'annual') Object.assign(p, { taxYear: g('taxYear'), resultType: g('resultType'), resultAmount: g('resultAmount'), reportLink: g('reportLink') });
    if (t === 'release') Object.assign(p, { endDate: g('endDate'), balance: g('balance') });
    if (t === 'handover') {
      if (!g('repName')) return X.toast('יש למלא את שם המייצג החדש', true);
      Object.assign(p, { repName: g('repName'), repRole: g('repRole'), repLicense: g('repLicense'), repPhone: g('repPhone'), handDate: g('handDate'), method: g('method'), items: fd.getAll('items').join(','), other: g('other'), deadlines: g('deadlines') });
    }
    Object.keys(p).forEach(k => p[k] === '' && k !== 'services' && k !== 'items' && delete p[k]);
    const title = DOC_NAMES[t] + (t === 'annual' && p.taxYear ? ' ' + p.taxYear : '');
    const btn = e.target.querySelector('button.btn:not([data-preview])');
    let source_path = null;
    try {
      if (isForm(t)) {
        btn.disabled = true; btn.textContent = 'ממלא את הטופס...';
        const def = F.FORMS[t], values = F.readValues(document.querySelector(`#sgf [data-pdf="${t}"]`));
        Object.assign(p, { values, signerName: def.signerName(values) || '', signerId: def.signerId(values) || '' });
        const blob = await F.fill(t, values);
        source_path = `${c.id}/draft-${t}-${Date.now()}.pdf`;
        const { error } = await sb.storage.from('sign-docs').upload(source_path, blob, { contentType: 'application/pdf', upsert: false });
        if (error) throw error;
      }
      const [r] = await q(sb.from('sign_requests').insert({ client_id: c.id, doc_type: t, title, payload: p, source_path }).select('id,token,doc_no,doc_type,title,payload,client_id'));
      share({ ...r, clients: c });
    } catch (er) { X.fail(er); btn.disabled = false; btn.textContent = 'יצירת קישור לחתימה'; }
  };
}

window.ShrikiSign = { page, office, newRequest, agreementBox, DOC_NAMES };
})();

// Shriki+ — תרומות ישראל: reports donation receipts of section 46 charities to the Tax Authority.
// Spec: "מודל תרומות – תיאור ה-API's", edition 4.0, 12/2025 (Donations/v1/Report).
//
// Deployed with verify_jwt = false: the OAuth callback arrives from the Tax Authority without our token,
// so every other action checks the caller's Supabase token itself.
//
// Secrets (Supabase → Edge Functions → Secrets):
//   ITA_CLIENT_ID, ITA_CLIENT_SECRET   the application registered in the Tax Authority developer portal (required)
//   ITA_ENV                            "sandbox" (default) or "production"
//   ITA_SOFTWARE_NUMBER                8-digit software registration number; if empty, the charity's number without its check digit
//   ITA_AUTH_URL, ITA_TOKEN_URL, ITA_SCOPE   override the OAuth endpoints if the portal gives different ones
//   ITA_PAY_ROWS_KEY                   name of the payment-rows field (table 2.2) as it appears in the portal schema
//   APP_URL                            where the app lives (default https://app.atia-shriki.com/)
import { createClient } from "npm:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const env = (k: string, d = "") => Deno.env.get(k) ?? d;

const ENV = env("ITA_ENV", "sandbox") === "production" ? "production" : "sandbox";
const BASE = ENV === "production" ? "https://openapi.taxes.gov.il/shaam/production" : "https://ita-api.taxes.gov.il/shaam/tsandbox";
const AUTH_URL = env("ITA_AUTH_URL", BASE + "/longtimetoken/oauth2/authorize");
const TOKEN_URL = env("ITA_TOKEN_URL", BASE + "/longtimetoken/oauth2/token");
const SCOPE = env("ITA_SCOPE", "scope");
const REPORT_URL = BASE + "/Donations/v1/Report";
const CHECK46_URL = BASE + "/Charity/v1/check46Clause";
const APP_URL = env("APP_URL", "https://app.atia-shriki.com/");
const SELF = env("SUPABASE_URL") + "/functions/v1/ita";

const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
const userClient = (auth: string) => createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });

// our payment methods → method_Payment
const METHOD: Record<string, string> = { cash: "01", check: "02", credit: "03", transfer: "04", bit: "10" };
const digits = (v: unknown) => String(v ?? "").replace(/\D/g, "");
const r2 = (n: unknown) => Math.round(Number(n || 0) * 100) / 100;
const ilDate = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "Asia/Jerusalem" });
const configured = () => !!(env("ITA_CLIENT_ID") && env("ITA_CLIENT_SECRET"));

/* ---------- OAuth ---------- */
async function tokenRequest(params: Record<string, string>) {
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Authorization: "Basic " + btoa(env("ITA_CLIENT_ID") + ":" + env("ITA_CLIENT_SECRET")) },
    body: new URLSearchParams(params),
    signal: AbortSignal.timeout(25_000),
  });
  const t = await res.json().catch(() => ({}));
  if (!res.ok || !t.access_token) throw new Error("רשות המסים לא אישרה את ההתחברות" + (t.error_description ? ": " + t.error_description : ""));
  return t as { access_token: string; refresh_token?: string; expires_in?: number };
}

// the charity's own connection, else the office's (authorized representative)
async function connectionFor(clientId: string) {
  const { data } = await db.from("ita_connections").select("*").eq("env", ENV).or(`client_id.eq.${clientId},client_id.is.null`);
  const c = (data ?? []).sort((a, b) => (a.client_id ? 0 : 1) - (b.client_id ? 0 : 1))[0];
  if (!c) throw new Error("אין חיבור לרשות המסים. יש להתחבר בהגדרות העמותה");
  if (c.expires_at && new Date(c.expires_at).getTime() < Date.now() + 60_000) {
    if (!c.refresh_token) throw new Error("פג תוקף החיבור לרשות המסים. יש להתחבר מחדש בהגדרות");
    const t = await tokenRequest({ grant_type: "refresh_token", refresh_token: c.refresh_token, scope: SCOPE }).catch(() => null);
    if (!t) throw new Error("פג תוקף החיבור לרשות המסים. יש להתחבר מחדש בהגדרות");
    const upd = { access_token: t.access_token, refresh_token: t.refresh_token ?? c.refresh_token, expires_at: t.expires_in ? new Date(Date.now() + t.expires_in * 1000).toISOString() : null };
    await db.from("ita_connections").update(upd).eq("id", c.id);
    Object.assign(c, upd);
  }
  return c;
}

/* ---------- report one receipt ---------- */
function payload(d: any, s: any, base: any) {
  const charity = digits(s.tax_id);
  if (charity.length !== 9) throw new Error("מספר העמותה בהגדרות חייב להיות בן 9 ספרות");
  const pays = (d.payments ?? []).filter((p: any) => +p.amount);
  const methods = [...new Set(pays.map((p: any) => p.method))];
  if (methods.length !== 1) throw new Error("רשות המסים מחייבת קבלה נפרדת לכל אמצעי תשלום");
  const method = METHOD[methods[0] as string];
  if (!method) throw new Error("אמצעי התשלום \"אחר\" אינו מוכר בדיווח. יש לבחור מזומן, צ׳ק, אשראי, העברה או תשלום דיגיטלי");
  const donor = digits(d.customer?.tax_id);
  const p: Record<string, unknown> = {
    number_association_Charity: charity,
    ID_Donation: d.id,
    number_Receipt: String(d.number),
    identity_Donor: donor ? donor.padStart(9, "0").slice(-9) : "999999999",   // no ID: anonymous; can be assigned later
    name_Donor: String(d.customer?.name || "תורם").slice(0, 64),
    date_Receipt: d.doc_date,
    date_issuance_Receipt: ilDate(d.created_at),
    NIS_in_Amount: r2(d.total),
    type_Document: d.doc_type === "donation_cancel" ? "410" : "405",
    method_Payment: method,
    Accounting_software_number: digits(env("ITA_SOFTWARE_NUMBER")) || charity.slice(0, 8),
  };
  // a cancellation names the report number of the receipt it cancels
  if (d.doc_type === "donation_cancel") p.number_document_Base = String(base.ita_report_number);
  if (method === "03" || method === "10") p.Last_4_credit_card_digits = "9999";
  if (method === "02") {
    const rows = pays.map((x: any) => ({
      number_Bank: digits(x.bank), number_branch_Bank: digits(x.branch), number_account_Bank: digits(x.account),
      number_Check: digits(x.ref), date_Check: x.date || d.doc_date, amount_Check: r2(x.amount),
    }));
    const key = env("ITA_PAY_ROWS_KEY");
    if (!key) throw new Error("דיווח קבלה בצ׳קים עדיין לא הוגדר (ITA_PAY_ROWS_KEY)");
    p[key] = rows;
  }
  return p;
}

async function report(docId: string) {
  const { data: d } = await db.from("acc_documents").select("*").eq("id", docId).single();
  if (!d) throw new Error("המסמך לא נמצא");
  if (!["donation", "donation_cancel"].includes(d.doc_type) || d.status !== "issued") throw new Error("מדווחים רק קבלה על תרומה או ביטול שלה");
  if (d.ita_report_number) return { number: d.ita_report_number, already: true };
  const { data: s } = await db.from("acc_settings").select("*").eq("client_id", d.client_id).single();
  if (!s?.sec46_number) throw new Error("לעמותה אין מספר אישור סעיף 46 בהגדרות");
  const save = (row: Record<string, unknown>) => db.from("acc_documents").update(row).eq("id", d.id);
  try {
    let base = null;
    if (d.doc_type === "donation_cancel") {
      ({ data: base } = await db.from("acc_documents").select("id, ita_report_number").eq("id", d.linked_doc_id).single());
      if (!base?.ita_report_number) throw new Error("הקבלה המקורית טרם דווחה. יש לדווח אותה קודם");
    }
    const body = payload(d, s, base);
    const c = await connectionFor(d.client_id);
    const res = await fetch(REPORT_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json", Authorization: "Bearer " + c.access_token },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(30_000),
    });
    const r = await res.json().catch(() => ({}));
    // duplicate: the Tax Authority already holds this receipt and names its number
    const dup = /ConfirmationNumber is (\d+)/i.exec(JSON.stringify(r));
    const num = r?.Confirmation_number ? String(r.Confirmation_number) : dup ? dup[1] : "";
    if (num && num !== "0") {
      await save({ ita_report_number: num, ita_status: "reported", ita_error: null, ita_reported_at: new Date().toISOString() });
      return { number: num };
    }
    const why = res.status === 401 ? "החיבור לרשות המסים פג או אינו תקין. יש להתחבר מחדש"
      : res.status === 403 || res.status === 406 ? "למשתמש שהתחבר אין הרשאה לדווח עבור העמותה הזו. יש לתת הרשאה באתר רשות המסים"
      : (r?.Message?.errors ?? []).map((e: any) => `${e.param}: ${e.msg}`).join(" · ") || (typeof r?.Message === "string" ? r.Message : "") || `רשות המסים החזירה שגיאה (${res.status})`;
    throw new Error(why);
  } catch (e) {
    await save({ ita_status: "error", ita_error: (e as Error).message.slice(0, 500) });
    throw e;
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  const url = new URL(req.url);
  try {
    /* OAuth callback from the Tax Authority */
    if (req.method === "GET" && url.searchParams.has("state")) {
      const state = url.searchParams.get("state")!;
      const { data: st } = await db.from("ita_oauth_states").delete().eq("state", state).select().maybeSingle();
      const back = (ok: boolean, msg = "") => Response.redirect((st?.return_to || APP_URL) + (st?.return_to?.includes("?") ? "&" : "?") + "ita=" + (ok ? "ok" : encodeURIComponent(msg || "error")), 302);
      if (!st || Date.now() - new Date(st.created_at).getTime() > 15 * 60_000) return back(false, "פג תוקף ההתחברות, נסו שוב");
      const code = url.searchParams.get("code");
      if (!code) return back(false, url.searchParams.get("error_description") || "ההתחברות בוטלה");
      const t = await tokenRequest({ grant_type: "authorization_code", code, redirect_uri: SELF, scope: SCOPE });
      const row = { client_id: st.client_id, env: ENV, access_token: t.access_token, refresh_token: t.refresh_token ?? null, expires_at: t.expires_in ? new Date(Date.now() + t.expires_in * 1000).toISOString() : null, connected_by: st.user_id, connected_at: new Date().toISOString() };
      await db.from("ita_connections").delete().eq("env", ENV).filter("client_id", st.client_id ? "eq" : "is", st.client_id ?? null);
      const { error } = await db.from("ita_connections").insert(row);
      return error ? back(false, "שמירת החיבור נכשלה") : back(true);
    }

    const auth = req.headers.get("Authorization") ?? "";
    const user = userClient(auth);
    const { data: u } = await user.auth.getUser();
    if (!u?.user) return json({ error: "יש להתחבר למערכת" }, 401);
    const b = await req.json().catch(() => ({}));
    // the caller may act for a charity only if the database lets them read its settings (RLS)
    const canClient = async (cid: string) => !!(await user.from("acc_settings").select("client_id").eq("client_id", cid).maybeSingle()).data;

    if (b.action === "status") return json({ configured: configured(), env: ENV });

    if (b.action === "connect") {
      if (!configured()) return json({ error: "החיבור לרשות המסים עדיין לא הוגדר במערכת" }, 400);
      if (b.office) { const { data: a } = await user.rpc("is_admin"); if (a !== true) return json({ error: "אין הרשאה" }, 403); }
      else if (!b.client_id || !(await canClient(b.client_id))) return json({ error: "אין הרשאה" }, 403);
      const state = crypto.randomUUID() + crypto.randomUUID().replaceAll("-", "");
      const returnTo = String(b.return_to || APP_URL);
      if (!returnTo.startsWith(APP_URL)) return json({ error: "כתובת חזרה לא תקינה" }, 400);
      await db.from("ita_oauth_states").delete().lt("created_at", new Date(Date.now() - 3600_000).toISOString());
      await db.from("ita_oauth_states").insert({ state, client_id: b.office ? null : b.client_id, user_id: u.user.id, return_to: returnTo });
      const q = new URLSearchParams({ response_type: "code", client_id: env("ITA_CLIENT_ID"), redirect_uri: SELF, scope: SCOPE, state });
      return json({ url: AUTH_URL + "?" + q });
    }

    if (b.action === "disconnect") {
      if (b.office) { const { data: a } = await user.rpc("is_admin"); if (a !== true) return json({ error: "אין הרשאה" }, 403); }
      else if (!b.client_id || !(await canClient(b.client_id))) return json({ error: "אין הרשאה" }, 403);
      await db.from("ita_connections").delete().eq("env", ENV).filter("client_id", b.office ? "is" : "eq", b.office ? null : b.client_id);
      return json({ ok: true });
    }

    if (b.action === "report") {
      // RLS decides whether this user may see the receipt at all
      const { data: d } = await user.from("acc_documents").select("id").eq("id", b.doc_id).maybeSingle();
      if (!d) return json({ error: "המסמך לא נמצא" }, 404);
      if (!configured()) return json({ error: "החיבור לרשות המסים עדיין לא הוגדר במערכת" }, 400);
      return json(await report(d.id));
    }

    if (b.action === "check46") {
      const res = await fetch(CHECK46_URL, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ Charity_association_number: digits(b.number) }), signal: AbortSignal.timeout(20_000) });
      return json(await res.json().catch(() => ({})), res.ok ? 200 : 502);
    }
    return json({ error: "פעולה לא מוכרת" }, 400);
  } catch (e) {
    console.error("ita", e);
    return json({ error: (e as Error).message || "שגיאה" }, 500);
  }
});

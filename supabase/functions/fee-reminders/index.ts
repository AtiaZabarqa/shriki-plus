// Shriki+ — email reminders for open one-time payment links (office only).
// POST { action: "status" }                → is sending configured
// POST { action: "preview" }               → open links with each client's email
// POST { action: "send", ids: [linkId…] }  → email each chosen client a reminder with its pay link
// Sends through Resend from notifications@atia-shriki.com.
// Secrets: RESEND_API_KEY (required); REMINDER_FROM, SITE_URL (optional).
import { createClient } from "npm:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const env = (k: string, d = "") => Deno.env.get(k) ?? d;
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const money = (n: unknown) => "₪" + Number(n || 0).toLocaleString("he-IL", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
const okEmail = (e: unknown) => typeof e === "string" && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e.trim());
const FROM = () => env("REMINDER_FROM", "עטיה שריקי – משרד לשירותי ראיית חשבון <notifications@atia-shriki.com>");
const BRAND = "עטיה שריקי · משרד לשירותי ראיית חשבון";

function mail(name: string, amount: unknown, description: string, link: string) {
  const subject = `תזכורת: תשלום שכר טרחה בסך ${money(amount)}`;
  const html = `<!DOCTYPE html><html lang="he" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(subject)}</title></head>
<body style="margin:0;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif;direction:rtl;text-align:right">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:16px;padding:28px;color:#0f172a;line-height:1.7;font-size:15px;direction:rtl;text-align:right"><tr><td>
<div style="font-weight:900;font-size:18px;color:#1e3a8a;margin-bottom:6px">${esc(BRAND)}</div>
<h1 style="font-size:20px;margin:12px 0 16px">תזכורת לתשלום שכר טרחה</h1>
<p style="margin:0 0 12px">שלום ${esc(name)},</p>
<p style="margin:0 0 12px">רצינו להזכיר שעדיין פתוחה אצלנו יתרה לתשלום:</p>
<table role="presentation" style="font-size:15px;margin:0 0 12px">
<tr><td style="padding:4px 0 4px 12px;color:#64748b">סכום</td><td style="padding:4px 0"><b>${esc(money(amount))}</b> כולל מע"מ</td></tr>
<tr><td style="padding:4px 0 4px 12px;color:#64748b">עבור</td><td style="padding:4px 0">${esc(description)}</td></tr>
</table>
<p style="margin:0 0 12px">אפשר לשלם בכרטיס אשראי בקישור המאובטח, גם בתשלומים. חשבונית מס/קבלה נשלחת מיד אחרי התשלום.</p>
<p style="margin:28px 0;text-align:center"><a href="${esc(link)}" style="background:#2563eb;color:#ffffff;text-decoration:none;font-weight:bold;padding:14px 28px;border-radius:12px;display:inline-block">לתשלום מאובטח</a></p>
<p style="font-size:12px;color:#64748b">אם הכפתור לא עובד, אפשר להעתיק את הקישור לדפדפן:<br><span style="direction:ltr;unicode-bidi:embed;word-break:break-all">${esc(link)}</span></p>
<p style="margin:0 0 12px">אם כבר שילמת, תודה רבה, ואפשר להתעלם מהודעה זו.</p>
<hr style="border:none;border-top:1px solid #e2e8f0;margin:24px 0 12px">
<p style="font-size:12px;color:#64748b;margin:0">לשאלות אפשר להשיב למייל זה או לפנות למשרד.</p>
</td></tr></table></td></tr></table></body></html>`;
  return { subject, html };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  try {
    const auth = req.headers.get("Authorization") ?? "";
    const user = createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
    const { data: isAdmin } = await user.rpc("is_admin");
    if (isAdmin !== true) return json({ error: "אין הרשאה" }, 403);
    const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
    const b = await req.json().catch(() => ({}));
    const configured = !!env("RESEND_API_KEY");

    if (b.action === "status") return json({ configured });

    const { data: links, error } = await db.from("office_pay_links")
      .select("id,token,amount,description,last_reminder_at,reminder_count,clients(business_name,full_name,email)")
      .eq("status", "open").order("amount", { ascending: false });
    if (error) throw error;
    const rows = (links ?? []).map((l: any) => ({
      id: l.id, token: l.token, amount: l.amount, description: l.description,
      last_reminder_at: l.last_reminder_at, reminder_count: l.reminder_count,
      name: l.clients?.business_name || l.clients?.full_name || "", email: (l.clients?.email || "").trim(),
    }));

    if (b.action === "preview") return json({ configured, rows });

    if (b.action === "send") {
      if (!configured) return json({ error: "חסר מפתח שליחת מיילים (RESEND_API_KEY) ב-Supabase" }, 400);
      const ids = new Set<string>(Array.isArray(b.ids) ? b.ids.map(String) : []);
      const site = env("SITE_URL", "https://app.atia-shriki.com").replace(/\/$/, "");
      const res = { sent: 0, skipped: [] as string[], failed: [] as string[] };
      for (const r of rows.filter((x) => ids.has(x.id))) {
        if (!okEmail(r.email)) { res.skipped.push(r.name); continue; }
        const m = mail(r.name, r.amount, r.description, `${site}/#/pay/${r.token}`);
        const out = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: { Authorization: `Bearer ${env("RESEND_API_KEY")}`, "Content-Type": "application/json" },
          body: JSON.stringify({ from: FROM(), to: [r.email], subject: m.subject, html: m.html, reply_to: env("REMINDER_REPLY_TO") || undefined }),
          signal: AbortSignal.timeout(20_000),
        }).catch((e) => e as Error);
        if (out instanceof Error || !out.ok) {
          const why = out instanceof Error ? out.message : (await out.text()).slice(0, 200);
          console.error("fee-reminders send", r.id, why);
          res.failed.push(r.name);
          continue;
        }
        await db.from("office_pay_links").update({ last_reminder_at: new Date().toISOString(), reminder_count: (r.reminder_count || 0) + 1 }).eq("id", r.id);
        res.sent++;
        await new Promise((ok) => setTimeout(ok, 250)); // stay well under Resend's rate limit
      }
      return json(res);
    }
    return json({ error: "פעולה לא מוכרת" }, 400);
  } catch (e) {
    console.error("fee-reminders", e);
    return json({ error: (e as Error).message || "שגיאה" }, 500);
  }
});

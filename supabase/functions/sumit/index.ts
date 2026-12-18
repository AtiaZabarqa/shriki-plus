// Shriki+ — office-only SUMIT actions for standing orders (הוראות קבע).
// Called from the office screens with the signed-in user's token; refuses anyone who is not office staff.
// Secrets (Supabase → Edge Functions → Secrets): SUMIT_API_KEY (required), SUMIT_COMPANY_ID (optional).
import { createClient } from "npm:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const env = (k: string, d?: string) => Deno.env.get(k) ?? d ?? "";

async function sumit(path: string, body: Record<string, unknown>) {
  const key = env("SUMIT_API_KEY");
  if (!key) throw new Error("מפתח ה-API של SUMIT עדיין לא הוגדר");
  const res = await fetch("https://api.sumit.co.il" + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ Credentials: { CompanyID: Number(env("SUMIT_COMPANY_ID", "243727951")), APIKey: key }, ...body }),
    signal: AbortSignal.timeout(25_000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data?.Status !== 0) throw new Error(data?.UserErrorMessage || data?.TechnicalErrorDetails || `SUMIT ${path} נכשל (${res.status})`);
  return data.Data ?? {};
}

const day = (d: Date) => d.toISOString().slice(0, 10);
const asDate = (v: unknown) => (typeof v === "string" && v.length >= 10 ? v.slice(0, 10) : null);
// RecurringCustomerItemStatus → our status
const mapStatus = (s: number) =>
  s === 1 || s === 13 ? "cancelled" : s === 9 ? "finished" : s === 3 || s === 11 || s === 14 ? "failed" : "active";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  try {
    const auth = req.headers.get("Authorization") ?? "";
    const user = createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
    const { data: isAdmin } = await user.rpc("is_admin");
    if (isAdmin !== true) return json({ error: "אין הרשאה" }, 403);
    const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
    const b = await req.json().catch(() => ({}));

    if (b.action === "status") return json({ configured: !!env("SUMIT_API_KEY"), public_key: !!env("SUMIT_PUBLIC_KEY") });

    if (b.action === "cancel" || b.action === "update") {
      const { data: o } = await db.from("office_standing_orders").select("*").eq("id", b.id).single();
      if (!o) return json({ error: "הוראת הקבע לא נמצאה" }, 404);
      if (!o.sumit_item_id) {
        // not enrolled yet: nothing exists in SUMIT
        if (b.action === "cancel") await db.from("office_standing_orders").update({ status: "cancelled", cancelled_at: new Date().toISOString() }).eq("id", o.id);
        else await db.from("office_standing_orders").update({ ...(b.amount ? { amount: b.amount } : {}), ...(b.next_date ? { start_date: b.next_date } : {}) }).eq("id", o.id);
        return json({ ok: true });
      }
      const customer = { ID: o.sumit_customer_id, SearchMode: 1 };
      if (b.action === "cancel") {
        await sumit("/billing/recurring/cancel/", { Customer: customer, RecurringCustomerItemID: o.sumit_item_id });
        await db.from("office_standing_orders").update({ status: "cancelled", cancelled_at: new Date().toISOString() }).eq("id", o.id);
      } else {
        await sumit("/billing/recurring/update/", {
          Customer: customer, RecurringCustomerItemID: o.sumit_item_id,
          ...(b.amount ? { UnitPrice: Number(b.amount) } : {}), ...(b.next_date ? { NextPaymentDate: b.next_date } : {}),
        });
        await db.from("office_standing_orders").update({ ...(b.amount ? { amount: b.amount } : {}), ...(b.next_date ? { next_date: b.next_date } : {}) }).eq("id", o.id);
      }
      return json({ ok: true });
    }

    if (b.action === "sync") {
      const { data: orders } = await db.from("office_standing_orders").select("*").not("sumit_customer_id", "is", null);
      const byItem = new Map<number, any>(), byCust = new Map<number, any>();
      for (const o of orders ?? []) { if (o.sumit_item_id) byItem.set(Number(o.sumit_item_id), o); byCust.set(Number(o.sumit_customer_id), o); }
      let recorded = 0, seen = 0;
      if (byCust.size) {
        const from = new Date(Date.now() - 62 * 864e5), to = new Date(Date.now() + 864e5);
        for (let start = 0; start < 20000; start += 1000) {
          const d = await sumit("/billing/payments/list/", { Date_From: day(from), Date_To: day(to), Valid: null, StartIndex: start });
          for (const p of d.Payments ?? []) {
            const ids: number[] = (p.RecurringCustomerItemIDs ?? []).map(Number);
            const o = ids.map((i) => byItem.get(i)).find(Boolean);
            if (!o) continue;
            seen++;
            const paidAt = asDate(p.Date) ?? day(new Date());
            await db.from("office_sumit_payments").upsert({
              sumit_payment_id: p.ID, standing_order_id: o.id, client_id: o.client_id, paid_at: paidAt, amount: p.Amount,
              valid: !!p.ValidPayment, status: p.Status, status_description: p.StatusDescription, auth_number: p.AuthNumber,
              document_id: p.DocumentID || null, raw: p, synced_at: new Date().toISOString(),
            });
            if (p.ValidPayment) {
              const ref = `sumit:${p.ID}`;
              const { data: ex } = await db.from("office_fees").select("id").eq("ext_ref", ref).maybeSingle();
              if (!ex) {
                const { error } = await db.from("office_fees").insert({
                  client_id: o.client_id, kind: "payment", entry_date: paidAt, amount: p.Amount, method: "credit", ext_ref: ref,
                  note: `הוראת קבע SUMIT${p.DocumentID ? " · מסמך " + p.DocumentID : ""}${p.AuthNumber ? " · אישור " + p.AuthNumber : ""}`,
                });
                if (!error) recorded++;
              }
              if (!o.last_charge_date || paidAt > o.last_charge_date) {
                o.last_charge_date = paidAt;
                await db.from("office_standing_orders").update({ last_charge_date: paidAt }).eq("id", o.id);
              }
            }
          }
          if (!d.HasNextPage) break;
        }
        // refresh each order's state from SUMIT
        for (const custId of byCust.keys()) {
          const d = await sumit("/billing/recurring/listforcustomer/", { Customer: { ID: custId, SearchMode: 1 }, IncludeInactive: true });
          for (const it of d.RecurringItems ?? []) {
            const o = byItem.get(Number(it.ID));
            if (!o) continue;
            const st = mapStatus(Number(it.Status));
            await db.from("office_standing_orders").update({
              sumit_status: Number(it.Status), status: o.status === "cancelled" ? "cancelled" : st,
              next_date: asDate(it.Date_NextBilling), amount: it.UnitPrice ?? o.amount,
              last_error: st === "failed" ? "החיוב האחרון נכשל" : null, synced_at: new Date().toISOString(),
            }).eq("id", o.id);
          }
        }
      }
      return json({ ok: true, seen, recorded });
    }
    return json({ error: "פעולה לא מוכרת" }, 400);
  } catch (e) {
    console.error("sumit", e);
    return json({ error: (e as Error).message || "שגיאה" }, 500);
  }
});

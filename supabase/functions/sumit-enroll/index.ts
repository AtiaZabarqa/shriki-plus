// Shriki+ — public endpoint behind the client's standing-order link (app.atia-shriki.com/#/pay/<token>).
// GET  ?t=<token>  → what the client is signing up for (no personal data beyond the business name).
// POST (form)      → receives SUMIT's one-time card token ("og-token"), creates the standing order in SUMIT,
//                    then sends the browser back to the Shriki+ page with the result.
// The card number never reaches this function: SUMIT's payments.js swaps it for og-token in the browser.
// Secrets: SUMIT_API_KEY, SUMIT_PUBLIC_KEY (required); SUMIT_COMPANY_ID, SITE_URL (optional).
import { createClient } from "npm:@supabase/supabase-js@2";

const env = (k: string, d?: string) => Deno.env.get(k) ?? d ?? "";
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type, apikey, authorization" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const today = () => new Date(Date.now() + 2 * 36e5).toISOString().slice(0, 10); // Israel date (approx.)

async function sumit(path: string, body: Record<string, unknown>) {
  const res = await fetch("https://api.sumit.co.il" + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ Credentials: { CompanyID: Number(env("SUMIT_COMPANY_ID", "243727951")), APIKey: env("SUMIT_API_KEY") }, ...body }),
    signal: AbortSignal.timeout(30_000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data?.Status !== 0) throw new Error(data?.UserErrorMessage || "החיוב לא אושר. כדאי לבדוק את פרטי הכרטיס");
  return data.Data ?? {};
}

// one-time payment link: charge once, SUMIT issues the invoice/receipt, record the payment in the fee ledger
async function payOnce(db: any, t: string, token: string, email: string, count: number, back: (r: string, m?: string) => Response) {
  const { data: l } = await db.from("office_pay_links").select("*").eq("token", t).maybeSingle();
  if (!l) return back("err", "הקישור לא נמצא");
  if (l.status !== "open") return back(l.status === "paid" ? "ok" : "err", l.status === "paid" ? "" : "הקישור אינו פעיל");
  const { data: lock } = await db.from("office_pay_links").update({ status: "processing", last_error: null }).eq("id", l.id).eq("status", "open").select("id");
  if (!lock?.length) return back("ok");
  const { data: c } = await db.from("clients").select("business_name,business_id,email").eq("id", l.client_id).single();
  const payerEmail = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ? email : (c?.email ?? "");
  const n = Math.min(Math.max(1, Math.floor(count || 1)), l.max_payments || 1);
  try {
    const d = await sumit("/billing/payments/charge/", {
      Customer: { ExternalIdentifier: `shriki-${l.client_id}`, SearchMode: 2, Name: c?.business_name || "לקוח", CompanyNumber: c?.business_id || null, EmailAddress: payerEmail || null },
      SingleUseToken: token,
      Items: [{ Item: { Name: l.description }, Quantity: 1, UnitPrice: Number(l.amount), Description: l.description }],
      VATIncluded: true,
      ...(n > 1 ? { Payments_Count: n } : {}),
      SendDocumentByEmail: !!payerEmail,
    });
    const pay = d.Payment ?? {};
    if (!pay.ValidPayment) {
      await db.from("office_pay_links").update({ status: "open", last_error: pay.StatusDescription || "החיוב לא אושר" }).eq("id", l.id);
      return back("err", pay.StatusDescription || "החיוב לא אושר");
    }
    await db.from("office_pay_links").update({
      status: "paid", paid_at: new Date().toISOString(), sumit_customer_id: d.CustomerID ?? pay.CustomerID ?? null,
      sumit_payment_id: pay.ID ?? null, document_id: d.DocumentID ?? pay.DocumentID ?? null, document_url: d.DocumentDownloadURL ?? null,
      card_last4: pay.PaymentMethod?.CreditCard_LastDigits ?? null, payer_email: payerEmail || null, last_error: null,
    }).eq("id", l.id);
    const ref = `sumit:${pay.ID ?? l.id}`;
    const { data: ex } = await db.from("office_fees").select("id").eq("ext_ref", ref).maybeSingle();
    if (!ex) await db.from("office_fees").insert({
      client_id: l.client_id, kind: "payment", entry_date: today(), amount: Number(pay.Amount ?? l.amount), method: "credit", ext_ref: ref,
      note: `קישור תשלום SUMIT${n > 1 ? " · " + n + " תשלומים" : ""}${(d.DocumentID ?? pay.DocumentID) ? " · מסמך " + (d.DocumentID ?? pay.DocumentID) : ""}${pay.AuthNumber ? " · אישור " + pay.AuthNumber : ""}`,
    });
    return back("ok", "paid");
  } catch (e) {
    await db.from("office_pay_links").update({ status: "open", last_error: (e as Error).message }).eq("id", l.id);
    return back("err", (e as Error).message);
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
  const site = env("SITE_URL", "https://app.atia-shriki.com").replace(/\/$/, "");

  if (req.method === "GET") {
    const t = new URL(req.url).searchParams.get("t") ?? "";
    if (!UUID.test(t)) return json({ error: "קישור לא תקין" }, 404);
    const { data: o } = await db.from("office_standing_orders").select("description,amount,charge_day,start_date,months,status,card_last4,client_id").eq("enroll_token", t).maybeSingle();
    if (!o) {
      const { data: l } = await db.from("office_pay_links").select("description,amount,max_payments,status,client_id").eq("token", t).maybeSingle();
      if (!l) return json({ error: "הקישור לא נמצא" }, 404);
      const { data: c } = await db.from("clients").select("business_name").eq("id", l.client_id).single();
      return json({
        kind: "once", business_name: c?.business_name ?? "", description: l.description, amount: l.amount, max_payments: l.max_payments,
        status: l.status, company_id: Number(env("SUMIT_COMPANY_ID", "243727951")), public_key: env("SUMIT_PUBLIC_KEY"),
        ready: !!env("SUMIT_API_KEY") && !!env("SUMIT_PUBLIC_KEY"),
      });
    }
    const { data: c } = await db.from("clients").select("business_name").eq("id", o.client_id).single();
    return json({ kind: "recurring",
      business_name: c?.business_name ?? "", description: o.description, amount: o.amount, charge_day: o.charge_day,
      start_date: o.start_date, months: o.months, status: o.status, card_last4: o.card_last4,
      company_id: Number(env("SUMIT_COMPANY_ID", "243727951")), public_key: env("SUMIT_PUBLIC_KEY"),
      ready: !!env("SUMIT_API_KEY") && !!env("SUMIT_PUBLIC_KEY"),
    });
  }

  if (req.method !== "POST") return new Response("method not allowed", { status: 405 });
  const form = await req.formData().catch(() => null);
  const t = String(form?.get("t") ?? "");
  const back = (r: string, m = "") => Response.redirect(`${site}/#/pay/${encodeURIComponent(t)}?r=${r}${m ? "&m=" + encodeURIComponent(m.slice(0, 200)) : ""}`, 303);
  try {
    if (!UUID.test(t)) return back("err", "קישור לא תקין");
    const token = String(form?.get("og-token") ?? "");
    if (!token) return back("err", "פרטי הכרטיס לא נקלטו. נסו שוב");
    const email = String(form?.get("email") ?? "").trim().slice(0, 150);
    const { data: o } = await db.from("office_standing_orders").select("*").eq("enroll_token", t).maybeSingle();
    if (!o) return await payOnce(db, t, token, email, Number(form?.get("payments") ?? 1), back);
    const { data: c } = await db.from("clients").select("business_name,business_id,email").eq("id", o.client_id).single();
    const payerEmail = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ? email : (c?.email ?? "");

    if (o.status === "pending_card") {
      // reserve the order first, so a double submit cannot create two standing orders
      const { data: lock } = await db.from("office_standing_orders").update({ status: "active", last_error: "בתהליך הקמה" })
        .eq("id", o.id).eq("status", "pending_card").select("id");
      if (!lock?.length) return back("ok");
      try {
        const start = o.start_date < today() ? today() : o.start_date;
        const d = await sumit("/billing/recurring/charge/", {
          Customer: { ExternalIdentifier: `shriki-${o.client_id}`, SearchMode: 2, Name: c?.business_name || "לקוח", CompanyNumber: c?.business_id || null, EmailAddress: payerEmail || null },
          SingleUseToken: token,
          Items: [{
            Item: { Name: o.description, Duration_Months: 1 }, Quantity: 1, UnitPrice: Number(o.amount),
            Date_Start: start, Duration_Months: 1, Recurrence: o.months ?? 0, Description: o.description,
          }],
          VATIncluded: true,
          UpdateCustomerByEmail: !!payerEmail,
        });
        const pay = d.Payment;
        const failedNow = pay && pay.ValidPayment === false;
        await db.from("office_standing_orders").update({
          sumit_customer_id: d.CustomerID ?? pay?.CustomerID ?? null,
          sumit_item_id: (d.RecurringCustomerItemIDs ?? pay?.RecurringCustomerItemIDs ?? [])[0] ?? null,
          card_last4: pay?.PaymentMethod?.CreditCard_LastDigits ?? null,
          payer_email: payerEmail || null, enrolled_at: new Date().toISOString(), next_date: start,
          status: failedNow ? "failed" : "active", last_error: failedNow ? (pay.StatusDescription || "החיוב הראשון נכשל") : null,
        }).eq("id", o.id);
        if (failedNow) return back("err", pay.StatusDescription || "החיוב הראשון לא אושר");
        return back("ok");
      } catch (e) {
        await db.from("office_standing_orders").update({ status: "pending_card", last_error: (e as Error).message }).eq("id", o.id);
        throw e;
      }
    }

    if (o.status === "failed" && o.sumit_customer_id) {
      // replace the card of an existing standing order
      const d = await sumit("/billing/paymentmethods/setforcustomer/", { Customer: { ID: o.sumit_customer_id, SearchMode: 1 }, SingleUseToken: token });
      await db.from("office_standing_orders").update({
        status: "active", last_error: null, card_last4: d?.PaymentMethod?.CreditCard_LastDigits ?? o.card_last4,
      }).eq("id", o.id);
      return back("ok", "card");
    }
    return back("ok");
  } catch (e) {
    console.error("sumit-enroll", e);
    return back("err", (e as Error).message || "שגיאה");
  }
});

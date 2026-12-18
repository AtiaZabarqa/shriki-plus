// sign-doc: public digital-signature endpoint (Shriki+)
// GET  ?t=<token>  -> document data for the signing page (+ the signer's IP, marks viewed_at)
//                     for official PDF forms also a short-lived URL of the filled, unsigned form
// POST {t, signer, pdf(base64), doc_hash} -> stores the signed PDF and closes the request
// Access is by unguessable 64-hex token only; everything else is service-role on the server.
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type, authorization, apikey, x-client-info",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const BUCKET = "sign-docs";
const MAX_PDF = 10 * 1024 * 1024;

const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const ipOf = (req: Request) =>
  (req.headers.get("cf-connecting-ip") || req.headers.get("x-real-ip") || (req.headers.get("x-forwarded-for") || "").split(",")[0] || "").trim().slice(0, 64);
const str = (v: unknown, n = 200) => String(v ?? "").trim().slice(0, n);
const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");

async function getReq(t: string | null) {
  if (!t || !/^[a-f0-9]{64}$/.test(t)) return null;
  const { data } = await db.from("sign_requests").select("*").eq("token", t).maybeSingle();
  return data;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    if (req.method === "GET") {
      const r = await getReq(new URL(req.url).searchParams.get("t"));
      if (!r) return json({ error: "הקישור אינו תקף" }, 404);
      if (r.status === "cancelled") return json({ status: "cancelled" });
      if (r.status === "signed") return json({ status: "signed", signed_at: r.signed_at, doc_type: r.doc_type, title: r.title });
      if (new Date(r.expires_at) < new Date()) return json({ status: "expired" });
      const { data: c } = await db.from("clients").select("full_name,business_name,business_id,phone,email,address").eq("id", r.client_id).maybeSingle();
      let source_url: string | null = null;
      if (r.source_path) {
        const { data: su } = await db.storage.from(BUCKET).createSignedUrl(r.source_path, 7200);
        source_url = su?.signedUrl ?? null;
        if (!source_url) return json({ error: "הטופס לא נמצא" }, 404);
      }
      if (!r.viewed_at) await db.from("sign_requests").update({ viewed_at: new Date().toISOString() }).eq("id", r.id);
      return json({ status: "open", doc_type: r.doc_type, title: r.title, doc_no: r.doc_no, payload: r.payload, created_at: r.created_at, client: c ?? {}, source_url, ip: ipOf(req), now: new Date().toISOString() });
    }
    if (req.method !== "POST") return json({ error: "method" }, 405);

    const body = await req.json();
    const r = await getReq(body?.t);
    if (!r) return json({ error: "הקישור אינו תקף" }, 404);
    if (r.status !== "open") return json({ error: r.status === "signed" ? "המסמך כבר נחתם" : "הבקשה בוטלה" }, 409);
    if (new Date(r.expires_at) < new Date()) return json({ error: "תוקף הקישור פג" }, 410);

    const s = body.signer || {};
    const signer = { name: str(s.name), id: str(s.id, 20), addr: str(s.addr), phone: str(s.phone, 30), email: str(s.email, 120), final_ok: !!s.final_ok, agree: !!s.agree };
    if (!signer.name || !signer.id || !signer.agree) return json({ error: "חסרים פרטי חותם" }, 400);
    if (typeof body.pdf !== "string") return json({ error: "חסר קובץ" }, 400);
    const bytes = Uint8Array.from(atob(body.pdf), (ch) => ch.charCodeAt(0));
    if (bytes.length < 500 || bytes.length > MAX_PDF) return json({ error: "גודל הקובץ אינו תקין" }, 400);
    if (String.fromCharCode(...bytes.slice(0, 5)) !== "%PDF-") return json({ error: "הקובץ אינו PDF" }, 400);

    const pdf_sha256 = hex(await crypto.subtle.digest("SHA-256", bytes));
    const path = `${r.client_id}/${r.doc_type}-${r.doc_no}.pdf`;
    const { error: upErr } = await db.storage.from(BUCKET).upload(path, bytes, { contentType: "application/pdf", upsert: false });
    if (upErr) throw upErr;

    const { data: done, error } = await db.from("sign_requests").update({
      status: "signed", signed_at: new Date().toISOString(), signer,
      signer_ip: ipOf(req), signer_ua: str(req.headers.get("user-agent"), 400),
      doc_hash: str(body.doc_hash, 64), pdf_sha256, pdf_path: path,
    }).eq("id", r.id).eq("status", "open").select("signed_at").maybeSingle();
    if (error) throw error;
    if (!done) { await db.storage.from(BUCKET).remove([path]); return json({ error: "המסמך כבר נחתם" }, 409); }
    return json({ ok: true, signed_at: done.signed_at, pdf_sha256 });
  } catch (e) {
    console.error(e);
    return json({ error: "שגיאת שרת" }, 500);
  }
});

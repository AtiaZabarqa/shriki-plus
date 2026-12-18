// annual-upload: secure client upload for annual reports (Shriki+)
// GET  ?t=<token>                          -> client name + tax year
// POST {t, action:"sign", files:[...]}     -> signed upload URLs (files go straight to storage)
// POST {t, action:"submit", payload, files} -> saves submission, files, pending expenses, and syncs to the annual report
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type, authorization, apikey, x-client-info",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});
const BUCKET = "acc-files";
const MAX_FILES = 300;
const MAX_SIZE = 25 * 1024 * 1024;
const SECTIONS = ["income", "expense", "f106", "pension", "resident", "withholding", "assets"];

const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : 0; };
const isDate = (v: unknown) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
const ext = (name: string) => { const m = /\.([a-z0-9]{1,6})$/i.exec(name || ""); return m ? m[1].toLowerCase() : "bin"; };

async function getLink(t: string | null) {
  if (!t || !/^[a-f0-9]{64}$/.test(t)) return null;
  const { data } = await db.from("ar_upload_links")
    .select("client_id, year, expires_at, revoked").eq("token", t).maybeSingle();
  if (!data || data.revoked || new Date(data.expires_at) < new Date()) return null;
  return data as { client_id: string; year: number };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    if (req.method === "GET") {
      const link = await getLink(new URL(req.url).searchParams.get("t"));
      if (!link) return json({ error: "הקישור אינו תקף" }, 403);
      const { data: c } = await db.from("clients").select("full_name").eq("id", link.client_id).maybeSingle();
      const { data: tax } = await db.from("ar_client_tax").select("tz").eq("client_id", link.client_id).maybeSingle();
      return json({ client_name: c?.full_name ?? "", tz: tax?.tz ?? "", year: link.year });
    }
    if (req.method !== "POST") return json({ error: "method" }, 405);

    const body = await req.json();
    const link = await getLink(body?.t);
    if (!link) return json({ error: "הקישור אינו תקף" }, 403);
    const { client_id, year } = link;
    const files: any[] = Array.isArray(body.files) ? body.files : [];
    if (files.length > MAX_FILES) return json({ error: "יותר מדי קבצים בשליחה אחת" }, 400);

    if (body.action === "sign") {
      const uploads = [];
      for (const f of files) {
        if (!SECTIONS.includes(f.section)) return json({ error: "סוג מסמך לא מוכר" }, 400);
        if (!(f.size > 0) || f.size > MAX_SIZE) return json({ error: `הקובץ ${f.name} גדול מדי` }, 400);
        const id = crypto.randomUUID();
        const path = f.section === "expense"
          ? `${client_id}/expenses/annual-${year}/${id}.${ext(f.name)}`
          : `${client_id}/annual/${year}/${f.section}/${id}.${ext(f.name)}`;
        const { data, error } = await db.storage.from(BUCKET).createSignedUploadUrl(path);
        if (error) throw error;
        uploads.push({ ref: String(f.ref), path: data.path, signedUrl: data.signedUrl });
      }
      return json({ uploads });
    }

    if (body.action === "submit") {
      const okPrefix = [`${client_id}/expenses/annual-${year}/`, `${client_id}/annual/${year}/`];
      for (const f of files) {
        if (typeof f.path !== "string" || !okPrefix.some((p) => f.path.startsWith(p)) || f.path.includes(".."))
          return json({ error: "נתיב קובץ לא תקין" }, 400);
      }
      const payload = body.payload && typeof body.payload === "object" ? body.payload : {};
      const { data: sub, error: e1 } = await db.from("ar_client_submissions")
        .insert({ client_id, year, payload, files_count: files.length }).select("id").single();
      if (e1) throw e1;

      const byRef = new Map(files.map((f) => [String(f.ref), f]));
      const expenseIdByRef = new Map<string, string>();
      const note = `הועלה ע"י הלקוח בטופס הדוח השנתי ${year}`;

      const rows: any[] = Array.isArray(payload?.sections?.expense) ? payload.sections.expense : [];
      for (const r of rows) {
        const f = r.file ? byRef.get(String(r.file)) : null;
        const { data: ex, error } = await db.from("acc_expenses").insert({
          client_id,
          exp_date: isDate(r.date) ? r.date : `${year}-12-31`,
          supplier_name: String(r.supplier ?? "").slice(0, 200),
          total: num(r.amount),
          ref_number: String(r.doc_no ?? "").slice(0, 100),
          notes: [note, r.category && `קטגוריה: ${r.category}`, num(r.vat) && `מע"מ: ${num(r.vat)}`].filter(Boolean).join(" · "),
          file_path: f?.path ?? null,
          status: "pending", uploaded_by_role: "client", uploaded_by: null,
        }).select("id").single();
        if (error) throw error;
        if (f) expenseIdByRef.set(String(f.ref), ex.id);
      }
      for (const f of files) {
        if (f.section !== "expense" || expenseIdByRef.has(String(f.ref))) continue;
        const { data: ex, error } = await db.from("acc_expenses").insert({
          client_id, exp_date: `${year}-12-31`, total: 0,
          notes: `${note} · ממתין לסיווג · ${String(f.file_name ?? "").slice(0, 150)}`,
          file_path: f.path, status: "pending", uploaded_by_role: "client", uploaded_by: null,
        }).select("id").single();
        if (error) throw error;
        expenseIdByRef.set(String(f.ref), ex.id);
      }

      if (files.length) {
        const { error: e2 } = await db.from("ar_client_files").insert(files.map((f) => ({
          submission_id: sub.id, client_id, year,
          section: SECTIONS.includes(f.section) ? f.section : "income",
          owner: f.owner === "spouse" ? "spouse" : "self",
          file_path: f.path, file_name: String(f.file_name ?? "").slice(0, 200),
          mime: f.mime ? String(f.mime).slice(0, 100) : null, size: Number(f.size) || null,
          meta: f.meta && typeof f.meta === "object" ? f.meta : {},
          expense_id: expenseIdByRef.get(String(f.ref)) ?? null,
        })));
        if (e2) throw e2;
      }
      await db.from("ar_upload_links").update({ last_used_at: new Date().toISOString() }).eq("token", body.t);
      // merge the client's answers into the annual report (additive only)
      const { error: e3 } = await db.rpc("ar_sync_submission_internal", { p_sub: sub.id });
      if (e3) console.error("sync to report failed", e3);
      return json({ ok: true, submission_id: sub.id, files: files.length });
    }
    return json({ error: "פעולה לא מוכרת" }, 400);
  } catch (e) {
    console.error(e);
    return json({ error: "שגיאת שרת" }, 500);
  }
});

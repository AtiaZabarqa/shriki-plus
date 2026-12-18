// Reads a Form 106 (Israeli annual salary statement) with Claude and returns the amounts by field.
// Only signed-in office admins may call it. The Anthropic key lives in the ANTHROPIC_API_KEY secret.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const FIELDS: Record<string, string> = {
  sal: "Gross salary for tax (משכורת) — code 158 (registered spouse) or 172 (spouse)",
  shift: "Shift work income (עבודה במשמרות) — code 068 / 069",
  grant: "Pension/annuity or income after death (קצבאות) — code 258 / 272",
  bl: "National Insurance employee deduction (ביטוח לאומי) — code 030 / 089",
  insured: "Insured income for pension (הכנסה מבוטחת) — code 244 / 245",
  empdep: "Employer deposits to pension (הפקדות המעביד לקיצבה) — code 248 / 249",
  recup: "Participation in recuperation reduction (השתתפות בהפחתת דמי הבראה) — code 011 / 012",
  kfl: "Fixed salary for study fund (משכורת קבועה קפ\"ל) — code 218 / 219",
  disinc: "Exempt disabled income (הכנסת נכה פטורה) — code 109 / 309",
  pself: "Self-employed provident deposit (קופת גמל כעמית עצמאי) — code 135 / 180",
  pemp: "Employee pension deposits (קצבה כעמית שכיר / קופת גמל) — code 045 / 086",
  don: "Donations (תרומות) — code 037 / 237",
  wsal: "Income tax withheld (מס שנוכה / ניכוי במקור) — code 042",
};
const props: Record<string, unknown> = {
  employer: { type: "string", description: "Employer name as printed" },
  employer_file: { type: "string", description: "Employer deductions file number (תיק ניכויים), digits only, or empty" },
  employee_id: { type: "string", description: "Employee ID number (מספר זהות), digits only, or empty" },
  employee_name: { type: "string", description: "Employee name as printed, or empty" },
  tax_year: { type: "integer", description: "Tax year of the form" },
  months: { type: "integer", description: "Number of months worked, if printed" },
};
for (const [k, d] of Object.entries(FIELDS)) props[k] = { type: ["number", "null"], description: d + ". Whole shekels; null if the field is absent or empty." };

const TOOL = {
  name: "submit_106",
  description: "Return every Form 106 found in the document.",
  input_schema: {
    type: "object",
    properties: {
      forms: { type: "array", items: { type: "object", properties: props, required: ["employer"] } },
      notes: { type: "string", description: "Anything unclear or unreadable, in Hebrew" },
    },
    required: ["forms"],
  },
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  try {
    const auth = req.headers.get("Authorization") ?? "";
    const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
    const { data: admin } = await sb.rpc("is_admin");
    if (admin !== true) return json({ error: "not allowed" }, 403);

    const key = Deno.env.get("ANTHROPIC_API_KEY");
    if (!key) return json({ error: "missing ANTHROPIC_API_KEY" }, 500);

    const { data, mediaType } = await req.json();
    if (!data || !mediaType) return json({ error: "no file" }, 400);
    if (data.length > 14_000_000) return json({ error: "file too large" }, 413);
    const block = mediaType === "application/pdf"
      ? { type: "document", source: { type: "base64", media_type: "application/pdf", data } }
      : { type: "image", source: { type: "base64", media_type: mediaType, data } };

    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({
        model: Deno.env.get("ANTHROPIC_MODEL") ?? "claude-sonnet-5-5",
        max_tokens: 2000,
        tools: [TOOL],
        tool_choice: { type: "tool", name: "submit_106" },
        messages: [{
          role: "user",
          content: [block, {
            type: "text",
            text: "This is an Israeli Form 106 (טופס 106, annual salary and tax deduction statement), possibly several forms. " +
              "Read each form and return the annual amounts by field, matching each value by its printed field code (קוד/שדה) and label. " +
              "Use whole shekels, no commas. Never guess a number: if a field is missing, empty or unreadable, return null and say so in notes.",
          }],
        }],
      }),
    });
    const out = await r.json();
    if (!r.ok) return json({ error: out?.error?.message ?? "ai error" }, 502);
    const use = (out.content ?? []).find((c: { type: string }) => c.type === "tool_use");
    return json(use?.input ?? { forms: [], notes: "לא זוהה טופס" });
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});

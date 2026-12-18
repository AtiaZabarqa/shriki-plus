// Serves official Tax Authority form PDFs (fixed allowlist) to the signed-in office app, with CORS.
const BASE = 'https://www.gov.il/BlobFolder/service/reporting-and-payment-2025-annual-tax-report-for-individuals/he/';
const ALLOW: Record<string, string> = {
  'Service_Pages_Income_tax_annual-report-2026_itc1301-2025.pdf': BASE + 'Service_Pages_Income_tax_annual-report-2026_itc1301-2025.pdf',
  'Service_Pages_Income_tax_annual-report-2026_1320-2025.pdf': BASE + 'Service_Pages_Income_tax_annual-report-2026_1320-2025.pdf',
  'Service_Pages_Income_tax_annual-report-2026_itc1342.pdf': BASE + 'Service_Pages_Income_tax_annual-report-2026_itc1342.pdf',
};
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' };
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const url = new URL(req.url);
  let f = url.searchParams.get('f') || '';
  if (!f && req.method === 'POST') { try { f = (await req.json()).f || ''; } catch { /* ignore */ } }
  const src = ALLOW[f];
  if (!src) return new Response(JSON.stringify({ error: 'unknown form' }), { status: 404, headers: { ...cors, 'Content-Type': 'application/json' } });
  const r = await fetch(src, { headers: { 'User-Agent': 'Mozilla/5.0', 'Accept': 'application/pdf' } });
  if (!r.ok) return new Response(JSON.stringify({ error: 'source ' + r.status }), { status: 502, headers: { ...cors, 'Content-Type': 'application/json' } });
  const buf = await r.arrayBuffer();
  const head = new Uint8Array(buf.slice(0, 5));
  if (String.fromCharCode(...head) !== '%PDF-') return new Response(JSON.stringify({ error: 'not a pdf' }), { status: 502, headers: { ...cors, 'Content-Type': 'application/json' } });
  return new Response(buf, { headers: { ...cors, 'Content-Type': 'application/pdf', 'Cache-Control': 'private, max-age=86400' } });
});

'use strict';
/* Local test stack: a real PostgreSQL + PostgREST behind the same addresses Supabase uses, and the app itself.
   Needs: POSTGREST=/path/to/postgrest and a database prepared with tests/payroll/reset-db.sh. Test data only. */
const http = require('node:http'), fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto'), { spawn } = require('node:child_process');
const ROOT = path.join(__dirname, '../..'), SECRET = 'local-test-secret-local-test-secret-0123', PGRST = 3055, PORT = +process.env.PORT || 3056;
const b64 = o => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url');
const jwt = (sub, x = {}) => { const h = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub, role: 'authenticated', aal: 'aal1', aud: 'authenticated', exp: 4102444800, ...x }); return h + '.' + crypto.createHmac('sha256', SECRET).update(h).digest('base64url'); };
const U = { office: '00000000-0000-0000-0000-0000000000a1', client: '00000000-0000-0000-0000-0000000000b1', other: '00000000-0000-0000-0000-0000000000c1' };
const C = { a: '10000000-0000-0000-0000-00000000000a', b: '10000000-0000-0000-0000-00000000000b', closed: '10000000-0000-0000-0000-00000000000c' };
const TYPES = { '.js': 'application/javascript', '.css': 'text/css', '.html': 'text/html; charset=utf-8', '.png': 'image/png', '.ico': 'image/x-icon' };
async function start() {
  const conf = `/tmp/pgrst-${process.pid}.conf`;
  fs.writeFileSync(conf, `db-uri = "postgres://authenticator:local@127.0.0.1:${process.env.PGPORT || 5544}/pay"\ndb-schemas = "public"\ndb-anon-role = "anon"\njwt-secret = "${SECRET}"\nserver-port = ${PGRST}\ndb-max-rows = 1000\n`);
  const child = spawn(process.env.POSTGREST || 'postgrest', [conf], { stdio: 'ignore' });
  const srv = http.createServer((q, s) => {
    const u = new URL(q.url, 'http://x'), cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' };
    if (q.method === 'OPTIONS') { s.writeHead(204, cors); return s.end(); }
    if (u.pathname.startsWith('/rest/v1/')) { const h = { ...q.headers }; delete h.host; const p = http.request({ port: PGRST, path: q.url.slice(8), method: q.method, headers: h }, r => { s.writeHead(r.statusCode, { ...r.headers, ...cors }); r.pipe(s); }); p.on('error', () => { s.writeHead(502); s.end(); }); return q.pipe(p); }
    if (u.pathname === '/auth/v1/user') { s.writeHead(200, { 'content-type': 'application/json', ...cors }); return s.end(JSON.stringify({ id: U.office, email: 'office@example.test', aud: 'authenticated', role: 'authenticated', factors: [] })); }
    const f = path.join(ROOT, path.normalize(u.pathname === '/' ? '/index.html' : u.pathname)); if (!f.startsWith(ROOT) || !fs.existsSync(f)) { s.writeHead(404); return s.end(); }
    s.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); s.end(u.pathname === '/config.js' ? fs.readFileSync(f, 'utf8').replace(/https:\/\/[a-z]+\.supabase\.co/, `http://127.0.0.1:${PORT}`) : fs.readFileSync(f));
  });
  await new Promise(r => srv.listen(PORT, r));
  for (let i = 0; i < 60; i++) { try { const r = await fetch(`http://127.0.0.1:${PGRST}/`); if (r.status < 500) break; } catch (e) { } await new Promise(r => setTimeout(r, 200)); }
  return { url: `http://127.0.0.1:${PORT}`, stop() { child.kill(); srv.close(); srv.closeAllConnections(); fs.rmSync(conf, { force: true }); } };
}
const api = (url, token) => async (method, p, body, headers = {}) => { const r = await fetch(url + '/rest/v1/' + p, { method, headers: { ...(token ? { authorization: 'Bearer ' + token } : {}), 'content-type': 'application/json', prefer: 'return=representation', ...headers }, body: body === undefined ? undefined : JSON.stringify(body) }); const t = await r.text(); return { status: r.status, data: t ? JSON.parse(t) : null }; };
module.exports = { start, api, jwt, U, C };
if (require.main === module) start().then(s => console.log(s.url));

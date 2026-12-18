#!/bin/bash
# Sets up the trial copy of Shriki Plus on a fresh Ubuntu server, with SAMPLE DATA ONLY.
# Run as root:  bash copy-server/install.sh      Safe to run again if it stopped half way.
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive
umask 077
HERE=$(cd "$(dirname "$0")" && pwd); REPO=$(dirname "$HERE"); DIR=/opt/shriki-copy
mkdir -p $DIR; exec > >(tee -a /var/log/shriki-copy.log) 2>&1
trap 'echo "STOPPED at line $LINENO. Log: /var/log/shriki-copy.log"' ERR
step() { echo "== $(date +%T) $*"; }
retry() { local n=0; until "$@"; do n=$((n+1)); [ $n -ge 6 ] && return 1; sleep $((n*10)); done; }

step "1/7 system packages and security updates"
# small servers (2GB): add 4GB of disk-backed memory so the database and services fit
if [ ! -f /swapfile ] && [ "$(awk '/MemTotal/{print $2}' /proc/meminfo)" -lt 7000000 ]; then
  fallocate -l 4G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile && echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi
retry apt-get update -q
apt-get install -yq docker.io docker-compose-v2 curl openssl python3 unattended-upgrades iptables-persistent >/dev/null
systemctl enable --now docker
# Oracle images block everything but SSH on the server itself
for p in 80 443; do iptables -C INPUT -p tcp --dport $p -j ACCEPT 2>/dev/null || iptables -I INPUT 1 -p tcp --dport $p -j ACCEPT; done
iptables-save -t filter | grep -vE 'DOCKER|docker|br-' > /etc/iptables/rules.v4

step "2/7 settings and keys (created here, they never leave this server)"
mkdir -p $DIR/data/{db,files,site,caddy} $DIR/db
cp "$HERE"/docker-compose.yml "$HERE"/Caddyfile $DIR/; cp "$HERE"/db/*.sql $DIR/db/
chmod 755 $DIR $DIR/db $DIR/data $DIR/data/site; chmod 644 $DIR/db/*.sql $DIR/Caddyfile
if [ ! -s $DIR/.env ]; then
  IP=$(retry curl -fsS4 https://checkip.amazonaws.com); HOST=${COPY_HOST:-${IP//./-}.sslip.io}
  python3 - "$HOST" > $DIR/.env.new <<'PY'
import sys,secrets,hmac,hashlib,base64,json,time
b=lambda x:base64.urlsafe_b64encode(x).rstrip(b'=').decode()
s=secrets.token_hex(32)
def key(role):
    n=int(time.time()); h=b(b'{"alg":"HS256","typ":"JWT"}')+'.'+b(json.dumps({'role':role,'iss':'supabase','iat':n,'exp':n+5*365*86400}).encode())
    return h+'.'+b(hmac.new(s.encode(),h.encode(),hashlib.sha256).digest())
print(f"COPY_HOST={sys.argv[1]}\nPOSTGRES_PASSWORD={secrets.token_hex(24)}\nJWT_SECRET={s}\nANON_KEY={key('anon')}\nSERVICE_ROLE_KEY={key('service_role')}")
PY
  mv $DIR/.env.new $DIR/.env
fi
. $DIR/.env

step "3/7 site files, pointed at this server"
tar -C "$REPO" --exclude=.git --exclude=copy-server --exclude=supabase --exclude=CNAME -cf - . | tar -C $DIR/data/site -xf -
python3 - $DIR/data/site "$COPY_HOST" "$ANON_KEY" <<'PY'
import sys,re
d,h,k=sys.argv[1:]
p=d+'/config.js'; s=open(p,encoding='utf8').read()
s,a=re.subn(r"supabaseUrl: '[^']*'",f"supabaseUrl: 'https://{h}'",s); s,b=re.subn(r"supabaseKey: '[^']*'",f"supabaseKey: '{k}'",s)
assert a==b==1,'config.js changed'
open(p,'w',encoding='utf8').write(s)
p=d+'/index.html'; s=open(p,encoding='utf8').read()
bar='<div class="np" style="background:#b42318;color:#fff;text-align:center;padding:6px;font-weight:700">העתק ניסיון · נתוני דוגמה בלבד · לא להפקת מסמכים אמיתיים</div><style>@media print{.np{display:none}}</style>'
if 'העתק ניסיון' not in s: s=s.replace('<body>','<body>\n'+bar,1)
assert 'העתק ניסיון' in s
open(p,'w',encoding='utf8').write(s)
PY
# the page's own security policy names the live system: point it here, so the browser blocks any call to the live one
sed -i "s/ugzpuuxgfzzzlhwyyhun\.supabase\.co/$COPY_HOST/g" $DIR/data/site/*.js
if grep -rlq 'ugzpuuxgfzzzlhwyyhun' $DIR/data/site; then echo "still points at the live system"; exit 1; fi
chmod -R a+rX $DIR/data/site

step "4/7 starting the services (first time downloads about 2GB)"
cd $DIR; dc="docker compose"
retry $dc pull -q; $dc up -d db; for i in $(seq 90); do $dc exec -T db pg_isready -q -U postgres -h localhost && break; sleep 4; done
$dc up -d
sql() { $dc exec -T -e PGPASSWORD="$POSTGRES_PASSWORD" db psql -q -v ON_ERROR_STOP=1 -h localhost -U "$1" -d postgres -At "${@:2}"; }
for i in $(seq 90); do [ "$(sql supabase_admin -c "select (to_regclass('auth.mfa_factors') is not null and to_regclass('storage.objects') is not null and exists(select 1 from information_schema.columns where table_schema='storage' and table_name='buckets' and column_name='allowed_mime_types'))" 2>/dev/null || true)" = t ] && break; [ $i = 90 ] && { echo "sign-in or files service did not start"; $dc logs --tail 30 auth storage; exit 1; }; sleep 4; done
sleep 10

step "5/7 database"
done_() { [ "$(sql supabase_admin -c "select to_regclass('public.$1') is not null")" = t ]; }
if ! done_ clients; then sql postgres -1 < db/1-structure.sql; fi
if [ "$(sql supabase_admin -c "select count(*) from storage.buckets")" = 0 ]; then sql supabase_admin -1 < db/2-system.sql; fi
sql postgres -1 < db/3-reference.sql
if ! done_ acc_entries; then sql postgres -1 < "$REPO/supabase/migrations/20261217090000_registry_compliance.sql" >/dev/null; fi
sql postgres -c "notify pgrst,'reload schema'"

step "6/7 sample sign-ins and sample records"
if [ ! -s /root/shriki-copy-login.txt ]; then
  : > /root/login.new
  for who in office business; do
    pw=$(openssl rand -base64 15 | tr '+/' 'xy')
    body=$(printf '{"email":"%s@example.test","password":"%s","email_confirm":true}' $who "$pw")
    code=$(docker run --rm -i --network shriki-copy_default curlimages/curl:latest -s -o /dev/null -w '%{http_code}' -X POST http://auth:9999/admin/users -H "Authorization: Bearer $SERVICE_ROLE_KEY" -H 'Content-Type: application/json' -d @- <<<"$body")
    [ "$code" = 200 ] || { echo "could not create sign-in $who ($code)"; exit 1; }
    echo "$who@example.test   $pw" >> /root/login.new
  done
  mv /root/login.new /root/shriki-copy-login.txt
fi
if [ "$(sql supabase_admin -c "select count(*) from public.clients")" = 0 ]; then sql postgres -1 < db/4-sample.sql >/dev/null; fi

step "7/7 nightly backup and checks"
cat > /etc/cron.daily/shriki-copy-backup <<'B'
#!/bin/bash
set -e; umask 077; d=/var/backups/shriki-copy; mkdir -p $d; cd /opt/shriki-copy; t=$(date +%F)
docker compose exec -T db sh -c 'pg_dump -U supabase_admin -h localhost -Fc postgres' > $d/db-$t.dump.part; mv $d/db-$t.dump.part $d/db-$t.dump
tar -czf $d/files-$t.tgz -C data files; find $d -type f -mtime +14 -delete
B
chmod 700 /etc/cron.daily/shriki-copy-backup; /etc/cron.daily/shriki-copy-backup
ok=1; chk() { if [ "$2" = "$3" ]; then echo "PASS $1"; else echo "FAIL $1: got '$2', expected '$3'"; ok=0; fi; }
U=https://$COPY_HOST; for i in $(seq 30); do curl -fs -o /dev/null $U/ && break; sleep 6; done
c() { curl -s -o /dev/null -w '%{http_code}' "$@"; }
chk "site opens over https" "$(c $U/)" 200
chk "sign-in service" "$(c $U/auth/v1/health)" 200
chk "files service" "$(c $U/storage/v1/status)" 200
chk "no sign-in, no client data" "$(c "$U/rest/v1/clients?select=id" -H "Authorization: Bearer $ANON_KEY")" 401
chk "sign-up closed" "$(c -X POST $U/auth/v1/signup -H 'Content-Type: application/json' -d '{"email":"x@example.test","password":"x-Password-123"}')" 422
chk "charges and reminders off" "$(c -X POST $U/functions/v1/sumit)" 503
chk "ledger balances" "$(sql postgres -c 'select sum(debit)-sum(credit) from public.acc_entries')" 0.00
echo; [ $ok = 1 ] && echo "READY: $U" || echo "FINISHED WITH FAILURES: $U"
echo "Sample sign-ins are in /root/shriki-copy-login.txt"

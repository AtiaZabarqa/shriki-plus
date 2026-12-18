# Signs in as each sample user and checks what each one can see. Passwords stay on the server.
import json, urllib.request as u
K = dict(l.split('=', 1) for l in open('/opt/shriki-copy/.env').read().split())
H, A = 'https://' + K['COPY_HOST'], K['ANON_KEY']
for ln in open('/root/shriki-copy-login.txt'):
    e, p = ln.split()
    r = u.Request(H + '/auth/v1/token?grant_type=password', json.dumps({'email': e, 'password': p}).encode(), {'apikey': A, 'Content-Type': 'application/json'})
    try: t = json.load(u.urlopen(r))['access_token']
    except Exception as x: print('FAIL sign-in', e.split('@')[0], x); continue
    print('PASS sign-in', e.split('@')[0])
    for tb in ('clients', 'acc_documents', 'acc_entries', 'office_fees'):
        q = u.Request(H + '/rest/v1/' + tb + '?select=id&limit=1', headers={'apikey': A, 'Authorization': 'Bearer ' + t, 'Prefer': 'count=exact'})
        try: print('   ', tb, u.urlopen(q).headers.get('content-range'))
        except Exception as x: print('   ', tb, 'refused', getattr(x, 'code', x))

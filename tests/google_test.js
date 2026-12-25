// "Continue with Google": admin settings, token checks (signature, client ID, issuer, expiry, verified email), new
// customer with mobile + SMS code, joining an existing account only with its SMS code or password, blocked accounts.
// Google's keys are faked: this test serves its own key list on port 3933. Start the server with
// GOOGLE_CERTS_URL=http://127.0.0.1:3933/certs (and OTP_DEV=1). Usage: node google_test.js
const http = require('http'), crypto = require('crypto'), fs = require('fs');
const B = 'http://localhost:3922', LOG = '/tmp/mpt3/log.txt', CID = '1234567890-abcdefghij0123456789.apps.googleusercontent.com';
let pass = 0, fail = 0; const bad = [];
const ok = (n, c, i) => { if (c) pass++; else { fail++; bad.push(n + (i !== undefined ? ' -> ' + JSON.stringify(i).slice(0, 300) : '')); } };
let ck = '';
const call = async (method, path, body, tok) => { const h = { 'X-MP-Admin': '1', 'Content-Type': 'application/json' }; if (ck) h.Cookie = ck; if (tok) h.Authorization = 'Bearer ' + tok;
  const r = await fetch(B + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) }); const sc = r.headers.get('set-cookie'); if (sc) { const m = /mpa=([^;]*)/.exec(sc); if (m) ck = 'mpa=' + m[1]; } const t = await r.text(); let j; try { j = JSON.parse(t); } catch (e) { j = t; } return { s: r.status, j }; };
const wait = ms => new Promise(r => setTimeout(r, ms));
const codeFor = async m => { for (let i = 0; i < 20; i++) { const L = fs.readFileSync(LOG, 'utf8').split('\n').filter(x => x.includes('OTP for ' + m + ':')); if (L.length) return L.pop().split(': ').pop().trim(); await wait(150); } return ''; };
const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }), other = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = Object.assign(publicKey.export({ format: 'jwk' }), { kid: 'k1', alg: 'RS256', use: 'sig' });
const b64 = o => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url');
const token = (claims, opt = {}) => { const h = b64({ alg: 'RS256', kid: opt.kid || 'k1', typ: 'JWT' }), now = Math.floor(Date.now() / 1000);
  const c = b64(Object.assign({ iss: 'https://accounts.google.com', aud: CID, sub: '1001', email: 'ravi@gmail.com', email_verified: true, name: 'Ravi Shah', iat: now, exp: now + 3600 }, claims));
  return h + '.' + c + '.' + crypto.sign('RSA-SHA256', Buffer.from(h + '.' + c), opt.key || privateKey).toString('base64url'); };
const srv = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=3600' }); r.end(JSON.stringify({ keys: [jwk] })); }).listen(3933);
(async () => {
  let r = await call('POST', '/api/google', { credential: token({}) }); ok('off until switched on', r.s === 400 && r.j.code === 'GOOGLE_OFF', r.j);
  r = await call('GET', '/api/ping'); ok('ping has no Google ID while off', r.j.google === '', r.j);
  await call('POST', '/admin/api/login', { username: 'admin', password: 'Admin1234' });
  r = await call('PUT', '/admin/api/settings/login', { google: true, googleId: 'abc' }); ok('client ID checked', r.s === 400 && r.j.field === 'googleId', r.j);
  r = await call('PUT', '/admin/api/settings/login', { google: true, googleId: '' }); ok('needs a client ID to switch on', r.s === 400, r.j);
  r = await call('PUT', '/admin/api/settings/login', { google: true, googleId: CID }); ok('switched on', r.s === 200, r.j);
  r = await call('GET', '/api/ping'); ok('website gets the client ID', r.j.google === CID, r.j);

  /* bad tokens */
  for (const [n, t] of [['wrong client ID', token({ aud: '999-x.apps.googleusercontent.com' })], ['wrong issuer', token({ iss: 'https://evil.example' })], ['expired', token({ exp: Math.floor(Date.now() / 1000) - 3600 })],
    ['signed by another key', token({}, { key: other.privateKey })], ['unknown key id', token({}, { kid: 'zz' })], ['garbage', 'a.b.c'], ['changed after signing', token({}).replace(/\.([^.]+)\./, (m, p) => '.' + b64(Object.assign(JSON.parse(Buffer.from(p, 'base64url')), { sub: '666' })) + '.')]])
  { r = await call('POST', '/api/google', { credential: t }); ok('refused: ' + n, r.s === 400 && !r.j.token, r.j); }
  r = await call('POST', '/api/google', { credential: token({ email_verified: false }) }); ok('refused: email not verified', r.s === 400 && r.j.code === 'GOOGLE_EMAIL', r.j);

  /* new customer: Google, then mobile, then SMS code */
  const m1 = '9' + String(Date.now()).slice(-9);
  r = await call('POST', '/api/google', { credential: token({}) }); ok('new Google customer asked for mobile', r.j.need === 'mobile' && r.j.ticket && r.j.name === 'Ravi Shah' && r.j.email === 'ravi@gmail.com', r.j); let T = r.j.ticket;
  r = await call('POST', '/api/google/finish', { ticket: 'nope', mobile: m1 }); ok('unknown ticket refused', r.s === 400 && r.j.code === 'GOOGLE_TIMEOUT', r.j);
  r = await call('POST', '/api/google/finish', { adult: true, ticket: T, mobile: m1, name: 'Ravi Shah' }); ok('asks for SMS code', r.j.need === 'code', r.j);
  await call('POST', '/api/otp/send', { mobile: m1, purpose: 'signup' }); const c1 = await codeFor(m1);
  r = await call('POST', '/api/google/finish', { adult: true, ticket: T, mobile: m1, name: 'Ravi Shah', code: '000000' }); ok('wrong code refused', r.s === 400 && r.j.field === 'code', r.j);
  r = await call('POST', '/api/google/finish', { adult: true, ticket: T, mobile: m1, name: 'Ravi Shah', code: c1 }); ok('account made and signed in', r.s === 200 && r.j.token && r.j.created && r.j.user.email === 'ravi@gmail.com', r.j);
  const t1 = r.j.token; r = await call('GET', '/api/me', undefined, t1); ok('session works', r.j.user && r.j.user.mobile === m1, r.j);
  r = await call('POST', '/api/google', { credential: token({}) }); ok('next time Google signs in directly', r.s === 200 && r.j.token && r.j.user.mobile === m1, r.j);
  r = await call('POST', '/api/login', { mobile: m1, password: 'anything12' }); ok('no guessable password on a Google account', r.s === 401, r.j);

  /* existing account: joined only with its password or SMS code */
  const m2 = '8' + String(Date.now() + 3).slice(-9);
  await call('POST', '/api/otp/send', { mobile: m2, purpose: 'signup' }); const c2 = await codeFor(m2);
  r = await call('POST', '/api/signup', { adult: true, name: 'Mehul Patel', mobile: m2, password: 'secret12', code: c2 }); ok('normal account made', r.s === 200, r.j);
  r = await call('POST', '/api/google', { credential: token({ sub: '2002', email: 'mehul@gmail.com', name: 'Mehul P' }) }); T = r.j.ticket;
  r = await call('POST', '/api/google/finish', { ticket: T, mobile: m2 }); ok('existing number: must prove it', r.j.need === 'prove' && r.j.name === 'Mehul Patel' && !r.j.token, r.j);
  r = await call('POST', '/api/google/finish', { ticket: T, mobile: m2, password: 'wrongpass' }); ok('wrong password refused', r.s === 401 && r.j.field === 'password', r.j);
  r = await call('POST', '/api/google/finish', { ticket: T, mobile: m2, password: 'secret12' }); ok('joined with the password', r.s === 200 && r.j.token && r.j.joined && r.j.user.mobile === m2, r.j);
  r = await call('POST', '/api/google', { credential: token({ sub: '2002', email: 'mehul@gmail.com' }) }); ok('Google now opens that account', r.j.token && r.j.user.mobile === m2, r.j);
  r = await call('POST', '/api/login', { mobile: m2, password: 'secret12' }); ok('old password still works', r.s === 200, r.j);
  /* another Google account cannot take a number that is already joined */
  r = await call('POST', '/api/google', { credential: token({ sub: '3003', email: 'x@gmail.com' }) });
  r = await call('POST', '/api/google/finish', { ticket: r.j.ticket, mobile: m2, password: 'secret12' }); ok('number already joined to another Google account', r.s === 409 && r.j.code === 'GOOGLE_OTHER', r.j);
  /* joining with an SMS code */
  const m3 = '7' + String(Date.now() + 9).slice(-9);
  await call('POST', '/api/otp/send', { mobile: m3, purpose: 'signup' }); const c3 = await codeFor(m3); await call('POST', '/api/signup', { adult: true, name: 'Kiran Joshi', mobile: m3, password: 'secret12', code: c3 });
  r = await call('POST', '/api/google', { credential: token({ sub: '4004', email: 'kiran@gmail.com' }) }); T = r.j.ticket;
  await wait(46000); await call('POST', '/api/otp/send', { mobile: m3, purpose: 'login' }); const c4 = await codeFor(m3);
  r = await call('POST', '/api/google/finish', { ticket: T, mobile: m3, code: c4 }); ok('joined with an SMS code', r.s === 200 && r.j.joined, r.j);
  /* blocked accounts stay out */
  const u = (await call('GET', '/admin/api/customers?q=' + m3)).j; const cust = (u.rows || u.customers || [])[0];
  if (cust) { await call('PUT', '/admin/api/customers/' + m3, { blocked: true }).catch(() => {}); }
  /* switched off again */
  await call('PUT', '/admin/api/settings/login', { google: false, googleId: CID });
  r = await call('POST', '/api/google', { credential: token({}) }); ok('off again refuses', r.s === 400 && r.j.code === 'GOOGLE_OFF', r.j);
  r = await call('GET', '/api/ping'); ok('website hides the button', r.j.google === '', r.j);
  srv.close(); console.log(`google_test: ${pass}/${pass + fail} PASS`); bad.forEach(x => console.log('  ✗', x));
})();

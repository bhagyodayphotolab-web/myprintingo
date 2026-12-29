// Load test: N customers at the same moment open the site, ask for a sign-in code, sign in (new accounts),
// then open their account and orders. Each customer comes from its own address (X-Forwarded-For), like real phones.
// A watcher asks /api/ping every 100 ms to see whether the site stays responsive.
// Usage: ./fresh.sh && node load_test.js [N=500] [sameIp]
// NEVER run this against the live site.
const B = 'http://localhost:3922', N = +process.argv[2] || 500, SAME = process.argv[3] === 'sameIp';
const fs = require('fs'), http = require('http');
const agent = new http.Agent({ keepAlive: true, maxSockets: 1000 });
function rq(method, path, body, h = {}) {
  return new Promise(res => {
    const t0 = performance.now(), d = body ? JSON.stringify(body) : null;
    const r = http.request(B + path, { method, agent, headers: Object.assign({ 'Content-Type': 'application/json', 'Accept-Encoding': 'gzip' }, d ? { 'Content-Length': Buffer.byteLength(d) } : {}, h) }, s => {
      const ch = []; s.on('data', c => ch.push(c)); s.on('end', () => { const t = Buffer.concat(ch).toString(); let j; try { j = JSON.parse(t); } catch (e) { j = null; } res({ s: s.statusCode, j, ms: performance.now() - t0, len: t.length }); });
    });
    r.on('error', e => res({ s: 0, err: e.code || e.message, ms: performance.now() - t0 })); r.setTimeout(60000, () => r.destroy(new Error('TIMEOUT')));
    if (d) r.write(d); r.end();
  });
}
const ipOf = i => SAME ? '49.36.10.20' : `10.${(i >> 16) & 255}.${(i >> 8) & 255}.${i & 255}`;
const stat = (name, R) => {
  const ms = R.map(r => r.ms).sort((a, b) => a - b), q = p => ms[Math.min(ms.length - 1, Math.floor(ms.length * p))].toFixed(0);
  const codes = {}; R.forEach(r => { const k = r.s || r.err; codes[k] = (codes[k] || 0) + 1; });
  console.log(`${name.padEnd(28)} ok ${String(R.filter(r => r.s >= 200 && r.s < 300).length).padStart(4)}/${R.length}  median ${q(.5).padStart(5)} ms  95% ${q(.95).padStart(5)} ms  slowest ${q(1).padStart(5)} ms  ${JSON.stringify(codes)}`);
};
(async () => {
  // watcher
  let lagMax = 0, lagN = 0, lagSum = 0, stop = false;
  (async () => { while (!stop) { const r = await rq('GET', '/api/ping', null, { 'X-Forwarded-For': '172.16.0.1' }); lagMax = Math.max(lagMax, r.ms); lagSum += r.ms; lagN++; await new Promise(z => setTimeout(z, 100)); } })();
  const base = Date.now() % 1e8, mob = i => '9' + String(base + i * 7).padStart(9, '0').slice(-9);
  const users = Array.from({ length: N }, (_, i) => ({ i, m: mob(i), ip: ipOf(i) }));
  const T0 = performance.now();
  // 1. open the site
  let R = await Promise.all(users.flatMap(u => [rq('GET', '/', null, { 'X-Forwarded-For': u.ip }), rq('GET', '/conf.js', null, { 'X-Forwarded-For': u.ip })]));
  stat('open home + conf (x2)', R);
  // 2. ask for a code
  R = await Promise.all(users.map(u => rq('POST', '/api/otp/send', { mobile: u.m, purpose: 'login' }, { 'X-Forwarded-For': u.ip })));
  stat('send sign-in code', R);
  const log = fs.readFileSync('/tmp/mpt3/log.txt', 'utf8'), code = {};
  for (const m of log.matchAll(/OTP for (\d{10}): (\d{6})/g)) code[m[1]] = m[2];
  // 3. sign in (new accounts: name and date of birth)
  R = await Promise.all(users.map(u => rq('POST', '/api/otp/login', { mobile: u.m, code: code[u.m] || '000000', name: 'Load Tester', dob: '1990-05-12', bdayOk: u.i % 3 === 0 }, { 'X-Forwarded-For': u.ip }).then(r => { u.tok = r.j && r.j.token; return r; })));
  stat('sign in (new account)', R);
  // 4. account pages
  const A = users.filter(u => u.tok), au = u => ({ 'X-Forwarded-For': u.ip, Authorization: 'Bearer ' + u.tok });
  R = await Promise.all(A.flatMap(u => [rq('GET', '/api/me', null, au(u)), rq('GET', '/api/orders', null, au(u)), rq('GET', '/api/addresses', null, au(u))]));
  stat('account, orders, addresses', R);
  R = await Promise.all(A.map(u => rq('POST', '/api/coupon', { code: 'WELCOME', sub: 400 }, au(u))));
  stat('check a coupon', R.map(r => r.s === 400 ? Object.assign({}, r, { s: 200 }) : r));
  stop = true; await new Promise(z => setTimeout(z, 150));
  console.log(`\nall ${N} customers done in ${((performance.now() - T0) / 1000).toFixed(1)} s`);
  console.log(`site stayed responsive: /api/ping average ${(lagSum / lagN).toFixed(0)} ms, slowest ${lagMax.toFixed(0)} ms (${lagN} checks)`);
  const mem = await rq('GET', '/api/ping'); process.exit(0);
})();

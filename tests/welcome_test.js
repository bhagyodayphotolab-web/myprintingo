// Welcome offer on the first order: admin settings, discount checked on the server, only once. Usage: node welcome_test.js
const B = 'http://localhost:3922';
let pass = 0, fail = 0; const bad = [];
const ok = (n, c, i) => { if (c) pass++; else { fail++; bad.push(n + (i !== undefined ? ' -> ' + JSON.stringify(i).slice(0, 300) : '')); } };
let ck = '';
const call = async (method, path, body, tok) => { const h = { 'X-MP-Admin': '1' }; if (ck) h.Cookie = ck; if (tok) h.Authorization = 'Bearer ' + tok; let b; if (body instanceof FormData) b = body; else if (body !== undefined) { h['Content-Type'] = 'application/json'; b = JSON.stringify(body); }
  const r = await fetch(B + path, { method, headers: h, body: b }); const sc = r.headers.get('set-cookie'); if (sc) { const m = /mpa=([^;]*)/.exec(sc); if (m) ck = 'mpa=' + m[1]; } const t = await r.text(); let j; try { j = JSON.parse(t); } catch (e) { j = t; } return { s: r.status, j }; };
const conf = async () => JSON.parse((await (await fetch(B + '/conf.js')).text()).replace(/^window\.MPCONF=/, '').replace(/;$/, ''));
const C = require('/tmp/mpt3/public/catalog.js');
(async () => {
  let r = await call('POST', '/admin/api/login', { username: 'admin', password: 'Admin1234' }); ok('admin login', r.s === 200);
  r = await call('GET', '/admin/api/welcome-offer'); ok('shop welcome offer (5%, up to ₹299)', r.s === 200 && r.j.offer.on && r.j.offer.pct === 5 && r.j.offer.max === 299, r.j);
  r = await call('PUT', '/admin/api/welcome-offer', { on: true, pct: 80 }); ok('pct checked', r.s === 400 && r.j.field === 'pct', r.j);
  r = await call('PUT', '/admin/api/welcome-offer', { on: true, pct: 10, max: 25, min: 0, withCoupon: false }); ok('turned on', r.s === 200 && r.j.offer.on, r.j);
  const cf = await conf(); ok('website gets it', cf.WELCOME && cf.WELCOME.on && cf.WELCOME.pct === 10, cf.WELCOME); C.configure(cf);
  const mob = '6' + String(Date.now()).slice(-9); r = await call('POST', '/api/signup', { adult: true, name: 'New Person', mobile: mob, password: 'secret12' }); const tok = r.j.token;
  r = await call('GET', '/api/welcome', undefined, tok); ok('new customer can use it', r.j.ok === true, r.j);
  const items = [{ id: 'mug', qi: 0, n: 1, files: [] }], place = o => { const fd = new FormData(); fd.append('order', JSON.stringify(o)); return call('POST', '/api/orders', fd, tok); };
  const tw = C.totals(items, { pickup: true, welcome: true }); ok('10% capped at ₹25', tw.wdisc === 25, tw);
  r = await place({ items, total: C.totals(items, { pickup: true }).total, payMode: 'cod', delivery: 'pickup', welcome: true }); ok('total must include welcome discount', r.s === 409, r.j);
  r = await place({ items, total: tw.total, payMode: 'cod', delivery: 'pickup', welcome: true, coupon: 'ANY1' }); ok('no coupon with welcome', r.s === 400 && r.j.code === 'WELCOME', r.j);
  r = await place({ items, total: tw.total, payMode: 'cod', delivery: 'pickup', welcome: true }); ok('first order gets discount', r.s === 200 && r.j.order.wdisc === 25, r.j); const oid = r.j.order && r.j.order.id;
  r = await call('GET', '/api/welcome', undefined, tok); ok('used up after first order', r.j.ok === false, r.j);
  r = await place({ items, total: tw.total, payMode: 'cod', delivery: 'pickup', welcome: true, key: 'w2' + Date.now() }); ok('second order refused', r.s === 400 && r.j.code === 'WELCOME', r.j);
  r = await call('GET', `/admin/api/orders/${oid}`); ok('admin sees discount', r.j.order && r.j.order.wdisc === 25, r.j.order && r.j.order.wdisc);
  r = await fetch(B + `/admin/invoice/${oid}`, { headers: { Cookie: ck } }); const html = await r.text(); ok('bill shows welcome offer', /Welcome offer/.test(html));
  r = await call('GET', '/admin/api/welcome-offer'); ok('stats', r.j.month.orders === 1 && r.j.month.discount === 25 && r.j.month.signups >= 1, r.j.month);
  console.log(`welcome_test: ${pass}/${pass + fail} PASS`); bad.forEach(b => console.log('  ✗ ' + b)); process.exit(fail ? 1 : 0);
})();

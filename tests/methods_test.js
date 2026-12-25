// Delivery ways: own delivery person, Porter, courier (Gujarat / other states, free above), pickup. Usage: node methods_test.js
const B = 'http://localhost:3922';
let pass = 0, fail = 0; const bad = [];
const ok = (n, c, i) => { if (c) pass++; else { fail++; bad.push(n + (i !== undefined ? ' -> ' + JSON.stringify(i).slice(0, 300) : '')); } };
let ck = '';
const call = async (method, path, body, tok) => {
  const h = { 'X-MP-Admin': '1' }; if (ck) h.Cookie = ck; if (tok) h.Authorization = 'Bearer ' + tok;
  let b; if (body instanceof FormData) b = body; else if (body !== undefined) { h['Content-Type'] = 'application/json'; b = JSON.stringify(body); }
  const r = await fetch(B + path, { method, headers: h, body: b }); const sc = r.headers.get('set-cookie'); if (sc) { const m = /mpa=([^;]*)/.exec(sc); if (m) ck = 'mpa=' + m[1]; }
  const t = await r.text(); let j; try { j = JSON.parse(t); } catch (e) { j = { _text: t.slice(0, 100) }; } return { s: r.status, j };
};
const conf = async () => { const t = await (await fetch(B + '/conf.js')).text(); return JSON.parse(t.replace(/^window\.MPCONF=/, '').replace(/;$/, '')); };
const C = require('/tmp/mpt3/public/catalog.js');
const order = async (tok, o) => { const fd = new FormData(); fd.append('order', JSON.stringify(o)); return call('POST', '/api/orders', fd, tok); };
(async () => {
  let r = await call('POST', '/admin/api/login', { username: 'admin', password: 'Admin1234' }); ok('admin login', r.s === 200, r.j);
  r = await call('GET', '/admin/api/settings'); const M0 = r.j.settings.methods; ok('methods settings exist', M0 && M0.courierOn === true && M0.feeGuj === 79 && M0.feeOther === 199 && M0.courierFree === 999, M0);
  const put = b => call('PUT', '/admin/api/settings/methods', Object.assign({}, M0, b));
  r = await put({ track: 'http://x' }); ok('bad tracking link', r.s === 400 && r.j.field === 'track', r.j);
  r = await put({ feeGuj: -5 }); ok('negative fee', r.s === 400 && r.j.field === 'feeGuj', r.j);
  r = await put({ dGuj: 5, dOther: 2 }); ok('other states faster than Gujarat', r.s === 400 && r.j.field === 'dOther', r.j);
  r = await put({ porterFee: 90, feeGuj: 70, feeOther: 120, courierFree: 1500, track: 'https://track.example/{no}', courierCod: false, porterCod: true }); ok('save methods', r.s === 200, r.j);
  let cf = await conf(); ok('website gets new charges', cf.SHIP.porter.fee === 90 && cf.SHIP.courier.feeGuj === 70 && cf.SHIP.courier.feeOther === 120 && cf.SHIP.courier.free === 1500, cf.SHIP);
  C.configure(cf);
  // customer
  const mob = '9' + String(Date.now()).slice(-9);
  r = await call('POST', '/api/signup', { adult: true, name: 'Test Buyer', mobile: mob, password: 'secret12' }); const tok = r.j.token; ok('signup', !!tok, r.j);
  const items = [{ id: 'mug', qi: 0, n: 1 }], sub = C.totals(items, {}).sub;
  const A = pin => ({ label: 'Home', house: '12 Shiv Park', area: 'Main Road', pin, city: pin.startsWith('363') ? '' : 'Mumbai', how: 'type' });
  const go = (pin, ship, pay, extra) => { const t = C.totals(items, { pin, method: ship }); return order(tok, Object.assign({ items, total: t.total, payMode: pay || 'cod', delivery: 'standard', address: A(pin), ship }, extra || {})); };
  r = await call('POST', '/api/addresses', A('400001'), tok); ok('Mumbai address accepted (courier all India)', r.s === 200, r.j);
  r = await go('400001', 'local'); ok('local delivery refused in Mumbai', r.s === 400 && r.j.field === 'delivery', r.j);
  r = await go('400001', 'courier', 'cod'); ok('courier cash on delivery refused', r.s === 400 && r.j.code === 'NO_COD', r.j);
  r = await go('400001', 'courier', 'online'); ok('courier other state ₹120', r.s === 200 && r.j.order.ship === 120 && r.j.order.shipBy === 'courier', r.j);
  r = await go('380001', 'courier', 'online'); ok('courier Gujarat ₹70', r.s === 200 && r.j.order.ship === 70, r.j);
  const big = [{ id: 'prt', qi: 12, fi: 0, n: 2 }], tb = C.totals(big, { pin: '400001', method: 'courier' });
  r = await order(tok, { items: big, total: tb.total, payMode: 'online', delivery: 'standard', address: A('400001'), ship: 'courier' }); ok('courier free above ₹1500', r.s === 200 && r.j.order.ship === 0 && tb.sub >= 1500, [r.j.order && r.j.order.ship, tb.sub]);
  r = await go('363001', 'porter', 'cod'); ok('porter in city ₹90 with COD', r.s === 200 && r.j.order.ship === 90 && r.j.order.shipName, r.j);
  r = await go('363001', 'courier', 'online'); ok('courier not offered inside city', r.s === 400 && r.j.field === 'delivery', r.j);
  r = await go('363001', 'porter', 'cod', { delivery: 'urgent' }); ok('urgent only with own delivery', r.s === 400 && r.j.code === 'URGENT', r.j);
  r = await go('363001', 'local', 'cod'); ok('own delivery still works', r.s === 200 && r.j.order.shipBy === 'local' && r.j.order.ship === C.totals(items, { pin: '363001' }).ship, r.j);
  // courier order: tracking number needed before "out"
  r = await go('400001', 'courier', 'online'); if (!r.j.order) { console.log(JSON.stringify(r)); bad.forEach(b => console.log('  ✗ ' + b)); process.exit(1); } const cid = r.j.order.id;
  r = await call('POST', `/admin/api/orders/${cid}/status`, { status: 'confirmed' }); ok('confirm courier order', r.s === 200, r.j);
  r = await call('POST', `/admin/api/orders/${cid}/status`, { status: 'out', partnerName: 'DTDC' }); ok('sent needs tracking number', r.s === 400 && r.j.field === 'awb', r.j);
  r = await call('POST', `/admin/api/orders/${cid}/status`, { status: 'out', partnerName: 'DTDC', awb: 'x y' }); ok('bad tracking number', r.s === 400 && r.j.field === 'awb', r.j);
  r = await call('POST', `/admin/api/orders/${cid}/status`, { status: 'out', partnerName: 'DTDC', awb: 'd12345678' }); ok('sent with tracking', r.s === 200, r.j);
  r = await call('GET', '/api/orders', undefined, tok); const co = (r.j.orders || []).find(o => o.id === cid); ok('customer sees tracking number', co && co.partner && co.partner.awb === 'D12345678', co && co.partner);
  ok('customer never sees the courier company', co && !JSON.stringify(co.partner).includes('DTDC'), co && co.partner);
  ok('tracking link for the company', co && /dtdc/.test(co.partner.track || ''), co && co.partner);
  r = await call('GET', `/admin/api/orders/${cid}`); ok('admin sees the company', r.j.order && r.j.order.partner.company === 'DTDC', r.j.order && r.j.order.partner);
  r = await call('POST', `/admin/api/orders/${cid}/status`, { status: 'out', partnerCo: 'Fake Express', awb: 'D12345678' }); ok('company must be from the list', r.s === 400 && r.j.field === 'partnerCo', r.j);
  r = await put({ porterName: 'Porter delivery' }); ok('company name blocked in public name', r.s === 400 && /company name/.test(r.j.error), r.j);
  // Gujarat only, then courier off
  r = await put({ porterFee: 90, feeGuj: 70, feeOther: 120, courierFree: 1500, cover: 'gujarat' }); ok('courier Gujarat only', r.s === 200, r.j);
  r = await go('400001', 'courier', 'online'); ok('Mumbai refused when Gujarat only', r.s === 400, r.j);
  r = await call('POST', '/api/addresses', Object.assign(A('380015'), { city: '' }), tok); ok('outside city needs city name', r.s === 400 && r.j.field === 'city', r.j);
  r = await call('POST', '/api/addresses', A('380015'), tok); ok('Ahmedabad still accepted', r.s === 200, r.j);
  r = await put({ courierOn: false, porterOn: false }); ok('courier and porter off', r.s === 200, r.j);
  r = await call('POST', '/api/addresses', A('380001'), tok); ok('Ahmedabad refused when courier off', r.s === 400 && r.j.field === 'pin', r.j);
  r = await go('363001', 'porter', 'cod'); ok('porter refused when off', r.s === 400 && r.j.field === 'delivery', r.j);
  r = await put({}); ok('restore', r.s === 200, r.j);
  console.log(`methods_test: ${pass}/${pass + fail} PASS`); bad.forEach(b => console.log('  ✗ ' + b)); process.exit(fail ? 1 : 0);
})();

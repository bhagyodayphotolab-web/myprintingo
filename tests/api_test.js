// Backend validation and error-handling tests. Usage: node api_test.js http://localhost:3922
const B = process.argv[2] || 'http://localhost:3922';
const C = require('/tmp/mpt3/public/catalog.js');
const fs = require('fs');
let pass = 0, fail = 0; const bad = [];
const ok = (name, cond, info) => { if (cond) pass++; else { fail++; bad.push(name + (info ? ' -> ' + JSON.stringify(info).slice(0, 300) : '')); } };
const req = async (method, path, body, tok, raw) => {
  const h = {}; if (tok) h.Authorization = 'Bearer ' + tok;
  let b; if (raw !== undefined) { b = raw; h['Content-Type'] = 'application/json'; } else if (body !== undefined) { b = JSON.stringify(body); h['Content-Type'] = 'application/json'; }
  const r = await fetch(B + path, { method, headers: h, body: b }); const t = await r.text(); let j; try { j = JSON.parse(t); } catch (e) { j = { _text: t.slice(0, 80) }; }
  return { s: r.status, j };
};
const post = (p, b, t) => req('POST', p, b, t);
const order = async (tok, o, files) => {
  const fd = new FormData(); fd.append('order', typeof o === 'string' ? o : JSON.stringify(o));
  (files || []).forEach(([name, buf, type]) => fd.append('files', new Blob([buf], { type: type || 'application/octet-stream' }), name));
  const r = await fetch(B + '/api/orders', { method: 'POST', headers: tok ? { Authorization: 'Bearer ' + tok } : {}, body: fd });
  const t = await r.text(); let j; try { j = JSON.parse(t); } catch (e) { j = { _text: t.slice(0, 80) }; } return { s: r.status, j };
};
const JPG = Buffer.concat([Buffer.from('ffd8ffe000104a464946', 'hex'), Buffer.alloc(2000, 1)]);
const PNG = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(500, 1)]);
const addr = { label: 'Home', house: '12 Shiv Park', area: 'Wadhwan Road', pin: '363001', how: 'type' };
(async () => {
  const M = '9' + String(Date.now()).slice(-9), M2 = '8' + String(Date.now()).slice(-9);
  // ---- signup ----
  let r = await post('/api/signup', { adult: true,}); ok('signup empty -> name error', r.s === 400 && r.j.field === 'name', r);
  r = await post('/api/signup', { adult: true, name: 'R', mobile: M, password: 'secret12' }); ok('signup short name', r.s === 400 && r.j.field === 'name' && /too short/.test(r.j.error), r);
  r = await post('/api/signup', { adult: true, name: 'Ravi<b>', mobile: M, password: 'secret12' }); ok('signup bad chars name', r.s === 400 && r.j.field === 'name', r);
  r = await post('/api/signup', { adult: true, name: 'Ravi Patel', mobile: '12345', password: 'secret12' }); ok('signup short mobile', r.s === 400 && r.j.field === 'mobile', r);
  r = await post('/api/signup', { adult: true, name: 'Ravi Patel', mobile: '5123456789', password: 'secret12' }); ok('signup mobile starting 5', r.s === 400 && r.j.field === 'mobile', r);
  r = await post('/api/signup', { adult: true, name: 'Ravi Patel', mobile: M, password: '123' }); ok('signup short password', r.s === 400 && r.j.field === 'password', r);
  r = await post('/api/signup', { adult: true, name: 'Ravi Patel', mobile: M, password: 'x'.repeat(65) }); ok('signup long password', r.s === 400 && r.j.field === 'password', r);
  r = await post('/api/signup', { adult: true, name: 'Ravi Patel', mobile: M, password: M }); ok('signup password = mobile', r.s === 400 && r.j.field === 'password', r);
  r = await post('/api/signup', { adult: true, name: '  Ravi   Patel ', mobile: '+91 ' + M, password: 'secret12' }); ok('signup valid (+91, extra spaces)', r.s === 200 && r.j.token && r.j.user.name === 'Ravi Patel' && r.j.user.mobile === M, r);
  const tok = r.j.token;
  r = await post('/api/signup', { adult: true, name: 'Ravi Patel', mobile: M, password: 'secret12' }); ok('signup duplicate -> 409', r.s === 409 && r.j.field === 'mobile', r);
  r = await req('POST', '/api/signup', null, null, '{bad json'); ok('broken JSON -> friendly 400', r.s === 400 && r.j.code === 'BAD_JSON', r);
  r = await req('POST', '/api/signup', null, null, JSON.stringify({ name: 'x'.repeat(300000) })); ok('huge body -> 413', r.s === 413, r);
  // ---- login ----
  r = await post('/api/login', { mobile: '', password: '' }); ok('login empty', r.s === 400 && r.j.field === 'mobile', r);
  r = await post('/api/login', { mobile: M, password: '' }); ok('login no password', r.s === 400 && r.j.field === 'password', r);
  r = await post('/api/login', { mobile: M2, password: 'secret12' }); ok('login unknown number', r.s === 401 && r.j.field === 'mobile', r);
  r = await post('/api/login', { mobile: M, password: 'wrongpass' }); ok('login wrong password', r.s === 401 && r.j.field === 'password', r);
  r = await post('/api/login', { mobile: M, password: 'secret12' }); ok('login ok', r.s === 200 && r.j.token, r);
  // ---- session ----
  r = await req('GET', '/api/me'); ok('no token -> SESSION', r.s === 401 && r.j.code === 'SESSION', r);
  r = await req('GET', '/api/me', undefined, 'deadbeef'); ok('bad token -> SESSION', r.s === 401 && r.j.code === 'SESSION', r);
  r = await req('GET', '/api/me', undefined, tok); ok('me ok', r.s === 200 && r.j.user.mobile === M, r);
  // ---- OTP ----
  r = await post('/api/otp/send', { mobile: '123' }); ok('otp bad mobile', r.s === 400 && r.j.field === 'mobile', r);
  r = await post('/api/otp/send', { mobile: M2, purpose: 'reset' }); ok('otp reset unknown', r.s === 404 && r.j.field === 'mobile', r);
  r = await post('/api/otp/send', { mobile: M, purpose: 'login' }); ok('otp send ok', r.s === 200, r);
  r = await post('/api/otp/send', { mobile: M, purpose: 'login' }); ok('otp resend too soon -> wait', r.s === 429 && /seconds/.test(r.j.error), r);
  r = await post('/api/otp/login', { mobile: M, code: '12' }); ok('otp short code', r.s === 400 && r.j.field === 'code', r);
  r = await post('/api/otp/login', { mobile: M, code: '000000' }); ok('otp wrong code shows tries left', r.s === 400 && r.j.field === 'code' && /tries left/.test(r.j.error), r);
  r = await post('/api/otp/login', { mobile: M2, code: '000000' }); ok('otp new user: no code sent, no name step', r.s === 400 && r.j.field === 'code', r);
  await post('/api/otp/send', { mobile: M2, purpose: 'login' }); await new Promise(z => setTimeout(z, 300));
  const c2 = (() => { const m = [...fs.readFileSync('/tmp/mpt3/log.txt', 'utf8').matchAll(new RegExp('OTP for ' + M2 + ': (\\d{6})', 'g'))]; return m.length ? m[m.length - 1][1] : ''; })();
  r = await post('/api/otp/login', { mobile: M2, code: '000000' }); ok('otp new user: wrong code refused before name', r.s === 400 && r.j.field === 'code', r);
  r = await post('/api/otp/login', { mobile: M2, code: c2 }); ok('otp new user needs name', r.j.needName === true, r);
  r = await post('/api/otp/login', { mobile: M2, code: c2, name: 'Neha Shah' }); ok('otp new user must confirm 18+', r.s === 400 && r.j.field === 'adult', r);
  r = await post('/api/otp/login', { mobile: M2, code: c2, name: '1', adult: true }); ok('otp new user bad name', r.s === 400 && r.j.field === 'name', r);
  r = await post('/api/otp/login', { mobile: M2, code: c2, name: 'Neha Shah', adult: true }); ok('otp new user: same code still works with the name', r.s === 200 && r.j.token, r);
  r = await post('/api/otp/reset', { mobile: M, code: '123456', password: '1' }); ok('reset weak password', r.s === 400 && r.j.field === 'password', r);
  const logOtp = () => { const m = [...fs.readFileSync('/tmp/mpt3/log.txt', 'utf8').matchAll(new RegExp('OTP for ' + M + ': (\\d{6})', 'g'))]; return m.length ? m[m.length - 1][1] : ''; };
  r = await post('/api/otp/login', { mobile: M, code: logOtp() }); ok('otp correct code signs in', r.s === 200 && r.j.token, r);
  r = await post('/api/otp/login', { mobile: M, code: logOtp() }); ok('otp code cannot be reused', r.s === 400 && r.j.field === 'code', r);
  // ---- addresses ----
  r = await post('/api/addresses', {}, tok); ok('address empty -> house', r.s === 400 && r.j.field === 'house', r);
  r = await post('/api/addresses', Object.assign({}, addr, { area: 'x' }), tok); ok('address short area', r.s === 400 && r.j.field === 'area', r);
  r = await post('/api/addresses', Object.assign({}, addr, { pin: '012345' }), tok); ok('address pin outside (courier covers India, so use a non-Indian pin)', r.s === 400 && r.j.field === 'pin', r);
  r = await post('/api/addresses', Object.assign({}, addr, { landmark: 'x'.repeat(121) }), tok); ok('address long landmark rejected (not cut)', r.s === 400 && r.j.field === 'landmark', r);
  r = await post('/api/addresses', Object.assign({}, addr, { rphone: '12345' }), tok); ok('address bad receiver phone', r.s === 400 && r.j.field === 'rphone', r);
  r = await post('/api/addresses', Object.assign({}, addr, { rname: 'R2D2' }), tok); ok('address bad receiver name', r.s === 400 && r.j.field === 'rname', r);
  r = await post('/api/addresses', Object.assign({}, addr, { how: 'map', lat: 51.5, lng: -0.12 }), tok); ok('address map pin outside India', r.s === 400 && r.j.field === 'map', r);
  r = await post('/api/addresses', addr, tok); ok('address ok', r.s === 200 && r.j.address.id, r); const aid = r.j.address && r.j.address.id;
  r = await req('PUT', '/api/addresses/nope', addr, tok); ok('address update missing -> 404', r.s === 404, r);
  r = await req('DELETE', '/api/addresses/nope', undefined, tok); ok('address delete missing -> 404', r.s === 404, r);
  r = await req('GET', '/api/geo/search?q=ab', undefined, tok); ok('geo search too short', r.s === 400 && r.j.field === 'q', r);
  r = await req('GET', '/api/geo/reverse?lat=999&lng=1', undefined, tok); ok('geo reverse bad location', r.s === 400, r);
  // ---- orders ----
  const items = [{ id: 'pp', qi: 0, n: 1 }], total = C.totals(items, {}).total;
  const base = { items, total, payMode: 'cod', delivery: 'standard', address: addr };
  r = await order(null, base); ok('order without login -> SESSION', r.s === 401 && r.j.code === 'SESSION', r);
  r = await order(tok, '{oops'); ok('order unreadable', r.s === 400 && r.j.code === 'BAD_ORDER', r);
  r = await order(tok, Object.assign({}, base, { items: [] })); ok('order empty cart', r.s === 400 && r.j.code === 'EMPTY', r);
  r = await order(tok, Object.assign({}, base, { items: [{ id: 'zzz', qi: 0, n: 1 }] })); ok('order unknown product', r.s === 400 && r.j.code === 'GONE', r);
  r = await order(tok, Object.assign({}, base, { items: [{ id: 'pp', qi: 99, n: 1 }] })); ok('order bad pack', r.s === 400 && r.j.field === 'cart', r);
  r = await order(tok, Object.assign({}, base, { items: [{ id: 'pp', qi: 0, n: 0 }] })); ok('order qty 0', r.s === 400 && /between 1 and 500/.test(r.j.error), r);
  r = await order(tok, Object.assign({}, base, { items: [{ id: 'pp', qi: 0, n: 501 }] })); ok('order qty 501', r.s === 400, r);
  r = await order(tok, Object.assign({}, base, { items: [{ id: 'pp', qi: 0, n: 1, txt: 'x'.repeat(901) }] })); ok('order long text rejected', r.s === 400 && /too long/.test(r.j.error), r);
  r = await order(tok, Object.assign({}, base, { items: [{ id: 'pp', qi: 0, n: 1, txt: 'hi <script>' }] })); ok('order text bad chars', r.s === 400, r);
  r = await order(tok, Object.assign({}, base, { total: 1 })); ok('order price tamper -> 409', r.s === 409 && r.j.code === 'PRICE', r);
  r = await order(tok, Object.assign({}, base, { payMode: 'bitcoin' })); ok('order unknown pay mode', r.s === 400 && r.j.field === 'payMode', r);
  r = await order(tok, Object.assign({}, base, { delivery: 'drone' })); ok('order unknown delivery', r.s === 400 && r.j.field === 'delivery', r);
  r = await order(tok, Object.assign({}, base, { address: null })); ok('order no address', r.s === 400 && r.j.field === 'address', r);
  r = await order(tok, Object.assign({}, base, { address: Object.assign({}, addr, { pin: '1' }) })); ok('order bad address pin', r.s === 400 && r.j.field === 'pin', r);
  r = await order(tok, Object.assign({}, base, { delivery: 'urgent' })); ok('order urgent with typed address refused', r.s === 400 && r.j.code === 'URGENT', r);
  r = await order(tok, base, [['0__virus.exe', Buffer.alloc(100, 1)]]); ok('order .exe rejected', r.s === 400 && r.j.field === 'files' && /not a photo/.test(r.j.error), r);
  r = await order(tok, base, [['0__empty.jpg', Buffer.alloc(0)]]); ok('order empty file rejected', r.s === 400 && /empty/.test(r.j.error), r);
  r = await order(tok, base, [['0__fake.jpg', Buffer.from('hello this is text not jpg')]]); ok('order fake jpg rejected', r.s === 400 && r.j.code === 'BAD_FILE', r);
  r = await order(tok, base, [['5__a.jpg', JPG]]); ok('order file for missing item', r.s === 400 && /not linked/.test(r.j.error), r);
  r = await order(tok, base, [['0__big.jpg', Buffer.concat([JPG, Buffer.alloc(51 * 1048576)])]]); ok('order file over 50 MB -> 413', r.s === 413 && r.j.field === 'files', r);
  const many = Array.from({ length: 61 }, (_, i) => ['0__p' + i + '.jpg', JPG]);
  r = await order(tok, base, many); ok('order 61 files rejected', r.s === 400 && /up to 60/.test(r.j.error), r);
  fs.mkdirSync('/tmp/mpt3/data/uploads', { recursive: true });
  const before = fs.readdirSync('/tmp/mpt3/data/tmp').length;
  ok('rejected uploads leave no temp files', before === 0, before);
  const key = 'k' + Date.now();
  r = await order(tok, Object.assign({}, base, { key }), [['0__me.jpg', JPG, 'image/jpeg'], ['0__me2.png', PNG, 'image/png']]); ok('order valid with 2 photos', r.s === 200 && r.j.order && r.j.order.saved.length === 2, r);
  const oid = r.j.order && r.j.order.id;
  r = await order(tok, Object.assign({}, base, { key }), [['0__me.jpg', JPG]]); ok('same order sent twice -> same order back', r.s === 200 && r.j.duplicate && r.j.order.id === oid, r);
  r = await req('GET', '/api/orders', undefined, tok); ok('only one order saved for duplicate', r.j.orders.filter(o => o.id === oid).length === 1 && r.j.orders.length === 1, r.j.orders && r.j.orders.length);
  r = await req('GET', '/api/orders/NOPE', undefined, tok); ok('order not found', r.s === 404, r);
  // ---- payment ----
  r = await post('/api/pay/start', { id: oid }, tok); ok('pay start on COD order refused', r.s === 400 && r.j.code === 'NOT_PENDING', r);
  r = await post('/api/pay/start', { id: 'NOPE' }, tok); ok('pay start unknown order', r.s === 404, r);
  r = await order(tok, Object.assign({}, base, { payMode: 'online' })); const pid = r.j.order && r.j.order.id; ok('online order saved as pending', r.s === 200 && r.j.order.status === 'pending', r);
  r = await post('/api/pay/verify', { id: pid, razorpay_order_id: 'x', razorpay_payment_id: 'y', razorpay_signature: 'z' }, tok); ok('pay verify fake signature refused with order no.', r.s === 400 && r.j.code === 'PAY_CHECK' && r.j.error.includes(pid), r);
  r = await post('/api/pay/start', { id: pid }, tok); ok('pay start with bad Razorpay keys -> friendly 502', r.s === 502 && r.j.code === 'PAY_START', r);
  // ---- quote ----
  r = await post('/api/quote', { name: 'Shop Owner', mobile: '98250', product: 'Flex banner', qty: 500 }); ok('quote bad mobile', r.s === 400 && r.j.field === 'mobile', r);
  r = await post('/api/quote', { name: 'Shop Owner', mobile: M, product: 'Flex banner', qty: 50 }); ok('quote qty below 100', r.s === 400 && r.j.field === 'qty', r);
  r = await post('/api/quote', { name: 'Shop Owner', mobile: M, product: 'Nothing', qty: 500 }); ok('quote unknown product', r.s === 400 && r.j.field === 'product', r);
  r = await post('/api/quote', { name: 'Shop Owner', mobile: M, email: 'bad@', product: 'Flex banner', qty: 500 }); ok('quote bad email', r.s === 400 && r.j.field === 'email', r);
  r = await post('/api/quote', { name: 'Shop Owner', mobile: M, email: 'a@b.in', product: 'Flex banner', qty: 500, note: '3x6 ft' }); ok('quote ok', r.s === 200, r);
  r = await post('/api/quote', { name: 'Shop Owner', mobile: M, product: 'Flex banner', qty: 500 }); ok('quote duplicate', r.s === 409, r);
  // ---- misc ----
  r = await req('GET', '/api/nothing'); ok('unknown API -> JSON 404', r.s === 404 && r.j.code === 'NOT_FOUND', r);
  r = await req('GET', '/nothing-here'); ok('unknown page -> friendly 404', r.s === 404 && /doctype/.test(r.j._text || ''), r);
  r = await post('/api/logout', {}, tok); r = await req('GET', '/api/orders', undefined, tok); ok('after logout token is expired', r.s === 401 && r.j.code === 'SESSION', r);
  console.log(`\nPASS ${pass}  FAIL ${fail}`); bad.forEach(b => console.log(' ✗ ' + b));
})().catch(e => { console.error('TEST CRASH', e); process.exit(1); });

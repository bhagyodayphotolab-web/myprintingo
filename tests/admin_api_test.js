// Admin panel API tests: login, sessions, CSRF guard, role permissions on the server, CRUD, validation, website reflecting changes.
// Usage: node admin_api_test.js http://localhost:3922   (server started with ADMIN_PASSWORD=Admin1234)
const B = process.argv[2] || 'http://localhost:3922';
let pass = 0, fail = 0; const bad = [];
const ok = (n, c, i) => { if (c) pass++; else { fail++; bad.push(n + (i !== undefined ? ' -> ' + JSON.stringify(i).slice(0, 260) : '')); } };
function client() {
  let ck = '';
  const call = async (method, path, body, opt) => {
    opt = opt || {}; const h = {}; if (ck) h.Cookie = ck; if (!opt.noCsrf) h['X-MP-Admin'] = '1';
    let b; if (body instanceof FormData) b = body; else if (body !== undefined) { h['Content-Type'] = 'application/json'; b = typeof body === 'string' ? body : JSON.stringify(body); }
    const r = await fetch(B + path, { method, headers: h, body: b, redirect: 'manual' });
    const sc = r.headers.get('set-cookie'); if (sc) { const m = /mpa=([^;]*)/.exec(sc); if (m) ck = m[1] ? 'mpa=' + m[1] : ''; }
    const t = await r.text(); let j; try { j = JSON.parse(t); } catch (e) { j = { _text: t.slice(0, 120) }; } return { s: r.status, j, h: r.headers };
  };
  return { call, get: p => call('GET', '/admin/api' + p), post: (p, b) => call('POST', '/admin/api' + p, b === undefined ? {} : b), put: (p, b) => call('PUT', '/admin/api' + p, b), del: p => call('DELETE', '/admin/api' + p), login: (u, pw) => call('POST', '/admin/api/login', { username: u, password: pw }) };
}
const conf = async () => { const t = await (await fetch(B + '/conf.js')).text(); return JSON.parse(t.replace(/^window\.MPCONF=/, '').replace(/;$/, '')); };
(async () => {
  const A = client();
  // ---- login and session ----
  let r = await A.login('', ''); ok('login empty -> username error', r.s === 400 && r.j.field === 'username', r.j);
  r = await A.login('admin', 'wrong'); ok('login wrong password', r.s === 401 && r.j.field === 'password', r.j);
  r = await A.get('/me'); ok('no session -> 401 SESSION', r.s === 401 && r.j.code === 'SESSION', r.j);
  r = await A.login('admin', 'Admin1234'); ok('login ok + httpOnly cookie', r.s === 200 && /HttpOnly/.test(r.h.get('set-cookie')) && /SameSite=Strict/.test(r.h.get('set-cookie')), r.h.get('set-cookie'));
  r = await A.call('POST', '/admin/api/notifications/seen', {}, { noCsrf: true }); ok('change without safety header blocked (CSRF)', r.s === 403 && r.j.code === 'CSRF', r.j);
  r = await A.get('/dashboard?range=30'); ok('dashboard has all figures', r.s === 200 && ['orders', 'revenue', 'customers', 'products', 'pending', 'processing', 'completed', 'cancelled'].every(k => k in r.j.kpi) && Array.isArray(r.j.series) && r.j.best.length > 0, r.j.kpi);
  r = await A.get('/search?q=ravi'); ok('global search finds customer', r.s === 200 && r.j.groups.some(g => g.module === 'Customers' && g.items.length), r.j);
  r = await A.get('/notifications'); ok('notifications list low stock', r.j.items.some(n => n.key === 'stock'), r.j);
  r = await A.call('GET', '/admin/api/nothing'); ok('unknown admin API -> JSON 404', r.s === 404 && r.j.code === 'NOT_FOUND', r.j);
  r = await A.call('POST', '/admin/api/coupons', '{bad', {}); ok('broken JSON -> friendly 400', r.s === 400 && r.j.code === 'BAD_JSON', r.j);
  // ---- products ----
  r = await A.post('/products', { id: 'X', n: 'A' }); ok('product: bad code', r.s === 400 && r.j.field === 'id', r.j);
  const base = { id: 'photo-book', n: 'Photo book', cat: 'Gifts', d: 'A printed photo book with 20 pages.', u: 'pcs', bg: '#ffeedd', ic: 'photo', q: [[1, 999, '20 pages'], [1, 1499, '40 pages']], track: true, stock: 10, low: 3, active: true, sort: 50 };
  r = await A.post('/products', Object.assign({}, base, { cat: 'Nope' })); ok('product: unknown category', r.s === 400 && r.j.field === 'cat', r.j);
  r = await A.post('/products', Object.assign({}, base, { q: [] })); ok('product: no price', r.s === 400 && r.j.field === 'q', r.j);
  r = await A.post('/products', Object.assign({}, base, { q: [[1, 0]] })); ok('product: zero price', r.s === 400 && /price/.test(r.j.error), r.j);
  r = await A.post('/products', Object.assign({}, base, { q: [[1, 10, 'a'], [1, 10, 'a']] })); ok('product: duplicate options', r.s === 400 && /same/.test(r.j.error), r.j);
  r = await A.post('/products', Object.assign({}, base, { bg: 'red' })); ok('product: bad colour', r.s === 400 && r.j.field === 'bg', r.j);
  r = await A.post('/products', Object.assign({}, base, { images: ['../../etc/passwd'] })); ok('product: bad image path', r.s === 400 && r.j.field === 'images', r.j);
  r = await A.post('/products', Object.assign({}, base, { featured: true, qsLabel: 'Book', blurb: 'Your best photos in a book.' })); ok('product: 5th featured refused', r.s === 400 && r.j.field === 'featured', r.j);
  r = await A.post('/products', base); ok('product added', r.s === 200 && r.j.product.id === 'photo-book', r.j);
  r = await A.post('/products', base); ok('product: duplicate code', r.s === 400 && r.j.field === 'id', r.j);
  let c = await conf(); ok('website shows new product', c.P.some(p => p.id === 'photo-book' && p.q[0][1] === 999), c.P.map(p => p.id));
  ok('website config has no stock numbers or secrets', !JSON.stringify(c).includes('"left"') && !JSON.stringify(c).includes('rzpSecret'), '');
  const prod = (await A.get('/products/photo-book')).j.product;
  r = await A.put('/products/photo-book', Object.assign({}, base, { q: [[1, 1099, '20 pages']], updated: prod.updated })); ok('product price edited', r.s === 200, r.j);
  r = await A.put('/products/photo-book', Object.assign({}, base, { updated: prod.updated })); ok('stale edit refused (someone else changed it)', r.s === 409 && r.j.code === 'STALE', r.j);
  c = await conf(); ok('website shows new price', c.P.find(p => p.id === 'photo-book').q[0][1] === 1099);
  r = await A.post('/products/photo-book/stock', { mode: 'add', qty: -20 }); ok('stock cannot go below 0', r.s === 400 && r.j.field === 'qty', r.j);
  r = await A.post('/products/photo-book/stock', { mode: 'set', qty: 0 }); ok('stock set to 0', r.s === 200 && r.j.stock === 0, r.j);
  c = await conf(); ok('website marks product out of stock', c.P.find(p => p.id === 'photo-book').oos === true);
  // customer cannot order an out-of-stock product
  const su = await (await fetch(B + '/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ mobile: '9876543210', password: 'secret123' }) })).json();
  const placeOrder = async (o) => { const fd = new FormData(); fd.append('order', JSON.stringify(o)); const x = await fetch(B + '/api/orders', { method: 'POST', headers: { authorization: 'Bearer ' + su.token }, body: fd }); return { s: x.status, j: await x.json() }; };
  const CAT = require('/tmp/mpt3/public/catalog.js'); CAT.configure(await conf());
  r = await placeOrder({ items: [{ id: 'photo-book', qi: 0, n: 1 }], total: CAT.totals([{ id: 'photo-book', qi: 0, n: 1 }], { pickup: true }).total, payMode: 'cod', delivery: 'pickup' }); ok('out of stock order refused', r.s === 409 && r.j.code === 'STOCK', r.j);
  await A.post('/products/photo-book/stock', { mode: 'set', qty: 5 }); CAT.configure(await conf());
  r = await placeOrder({ items: [{ id: 'photo-book', qi: 0, n: 2 }], total: CAT.totals([{ id: 'photo-book', qi: 0, n: 2 }], { pickup: true }).total, payMode: 'cod', delivery: 'pickup' }); ok('order with stock works', r.s === 200, r.j);
  const stockOrder = r.j.order && r.j.order.id;
  ok('stock went down by 2', (await A.get('/products/photo-book')).j.product.stock === 3);
  r = await A.post('/products/bulk', { ids: ['photo-book'], action: 'hide' }); c = await conf(); ok('bulk hide removes it from website', r.s === 200 && !c.P.some(p => p.id === 'photo-book'), r.j);
  // ---- categories ----
  r = await A.post('/categories', { name: 'Gifts' }); ok('category duplicate name', r.s === 400 && r.j.field === 'name', r.j);
  r = await A.post('/categories', { name: 'Albums', color: '#123456', size: 'k4' }); const catId = r.j.id; ok('category added', r.s === 200 && catId, r.j);
  r = await A.post('/categories', { name: 'Wedding albums', parent_id: catId }); const subId = r.j.id; ok('sub-category added', r.s === 200, r.j);
  r = await A.del('/categories/' + catId); ok('category with sub-category cannot be deleted', r.s === 409, r.j);
  r = await A.put('/categories/' + (await A.get('/categories')).j.rows.find(x => x.name === 'Gifts').id, { name: 'Gift items', color: '#ffd400', size: 'k3' }); ok('category renamed', r.s === 200, r.j);
  c = await conf(); ok('rename moves products to new name', c.P.filter(p => p.cat === 'Gift items').length >= 2 && !c.P.some(p => p.cat === 'Gifts'), c.P.map(p => p.cat));
  r = await A.del('/categories/' + (await A.get('/categories')).j.rows.find(x => x.name === 'Gift items').id); ok('category with products cannot be deleted', r.s === 409 && r.j.code === 'IN_USE', r.j);
  await A.del('/categories/' + subId); r = await A.del('/categories/' + catId); ok('empty category deleted', r.s === 200, r.j);
  // ---- masters ----
  r = await A.post('/masters/unit', { name: 'pcs' }); ok('unit duplicate', r.s === 400, r.j);
  r = await A.del('/masters/unit/' + (await A.get('/masters/unit')).j.rows.find(x => x.name === 'pcs').id); ok('unit in use cannot be deleted', r.s === 409, r.j);
  r = await A.post('/masters/brand', { name: 'Canon' }); ok('brand added', r.s === 200, r.j);
  const fin = (await A.get('/masters/attribute')).j.rows.find(x => x.system === 'finish');
  r = await A.put('/masters/attribute/' + fin.id, { name: 'Finish', values: 'Print, Glass' }); ok('finish must keep 3 values', r.s === 400 && r.j.field === 'values', r.j);
  r = await A.put('/masters/attribute/' + fin.id, { name: 'Finish', values: 'Plain print, Glass frame, Laminated' }); c = await conf(); ok('finish renamed on website', r.s === 200 && c.FIN[0] === 'Plain print', c.FIN);
  r = await A.post('/masters/printsize', { size: 'abc', print: 1, glass: 1, lam: 0 }); ok('print size bad format', r.s === 400 && r.j.field === 'size', r.j);
  const ps = (await A.get('/masters/printsize')).j.rows.find(x => x.size === '4x6');
  r = await A.put('/masters/printsize/' + ps.id, { size: '4x6', print: 25, glass: 160, lam: 20 }); c = await conf(); ok('print price change shows on website', c.PR['4x6'][0] === 25, c.PR['4x6']);
  r = await A.post('/masters/offer', { min: 100, off: 200 }); ok('offer bigger than order refused', r.s === 400 && r.j.field === 'off', r.j);
  r = await A.post('/masters/slide', { src: 'uploads/x.exe', t: 'Hi there', l: '#home' }); ok('slide bad picture refused', r.s === 400 && r.j.field === 'src', r.j);
  r = await A.post('/masters/slide', { src: 'img/acrylic.jpg', t: 'Acrylic sale', l: 'javascript:alert(1)' }); ok('slide javascript: link refused', r.s === 400 && r.j.field === 'l', r.j);
  r = await A.post('/masters/marquee', { text: 'Diwali offers are live' }); c = await conf(); ok('scrolling line shows on website', c.CONTENT.marquee.includes('Diwali offers are live'), c.CONTENT.marquee);
  // ---- uploads ----
  const png = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(300, 1)]);
  let fd = new FormData(); fd.append('files', new Blob([png], { type: 'image/png' }), 'a.png'); r = await A.post('/upload', fd); ok('picture upload ok', r.s === 200 && /^uploads\/.+\.png$/.test(r.j.files[0]), r.j);
  fd = new FormData(); fd.append('files', new Blob([Buffer.from('<svg onload=alert(1)>')], { type: 'image/svg+xml' }), 'x.svg'); r = await A.post('/upload', fd); ok('fake/SVG picture refused', r.s === 400, r.j);
  fd = new FormData(); fd.append('files', new Blob([Buffer.concat([png, Buffer.alloc(6 * 1048576)])], { type: 'image/png' }), 'big.png'); r = await A.post('/upload', fd); ok('picture over 5 MB refused', r.s === 413, r.j);
  // ---- coupons ----
  r = await A.post('/coupons', { code: 'a', type: 'pct', value: 10 }); ok('coupon bad code', r.s === 400 && r.j.field === 'code', r.j);
  r = await A.post('/coupons', { code: 'SAVE95', type: 'pct', value: 95 }); ok('coupon over 90% refused', r.s === 400 && r.j.field === 'value', r.j);
  r = await A.post('/coupons', { code: 'BAD', type: 'flat', value: 10, start: '2026-12-10', end: '2026-12-01' }); ok('coupon end before start refused', r.s === 400 && r.j.field === 'end', r.j);
  r = await A.post('/coupons', { code: 'FEST10', type: 'pct', value: 10, max: 100, min: 200, perUser: 1 }); ok('coupon added', r.s === 200, r.j);
  r = await (await fetch(B + '/api/coupon', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + su.token }, body: JSON.stringify({ code: 'fest10', sub: 100 }) })).json(); ok('coupon min order message', /₹200 or more/.test(r.error || ''), r);
  r = await (await fetch(B + '/api/coupon', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + su.token }, body: JSON.stringify({ code: 'FEST10', sub: 500 }) })).json(); ok('coupon valid for customer', r.coupon && r.coupon.value === 10, r);
  const cpItems = [{ id: 'mug', qi: 1, n: 1 }], cpT = CAT.totals(cpItems, { pickup: true, coupon: r.coupon });
  r = await placeOrder({ items: cpItems, total: cpT.total, payMode: 'cod', delivery: 'pickup', coupon: 'FEST10' }); ok('order with coupon: discount applied on server', r.s === 200 && r.j.order.cdisc === cpT.cdisc && r.j.order.cdisc > 0, r.j);
  r = await placeOrder({ items: cpItems, total: cpT.total, payMode: 'cod', delivery: 'pickup', coupon: 'FEST10' }); ok('coupon once per customer', r.s === 400 && r.j.code === 'COUPON', r.j);
  r = await A.get('/coupons/FEST10'); ok('coupon use recorded', r.j.coupon.used === 1 && r.j.uses.length === 1, r.j);
  // ---- orders ----
  const L = (await A.get('/orders?status=confirmed&per=50')).j; const oid = L.rows.find(o => o.delivery !== 'pickup').id;
  r = await A.get('/orders?q=Ravi'); ok('orders search', r.s === 200 && r.j.rows.every(o => o.name.includes('Ravi')), r.j.total);
  r = await A.get('/orders?status=completed'); ok('orders filter by group', r.j.rows.every(o => o.status === 'delivered'));
  r = await A.get('/orders?per=10&page=2'); ok('orders pagination', r.j.page === 2 && r.j.rows.length <= 10, r.j.page);
  r = await A.post(`/orders/${oid}/status`, { status: 'out' }); ok('out for delivery needs delivery person', r.s === 400 && r.j.field === 'partnerName', r.j);
  r = await A.post(`/orders/${oid}/status`, { status: 'out', partnerName: 'Raju', partnerPhone: '123' }); ok('bad delivery mobile refused', r.s === 400 && r.j.field === 'partnerPhone', r.j);
  r = await A.post(`/orders/${oid}/status`, { status: 'out', partnerName: 'Raju Bhai', partnerPhone: '9825000001' }); ok('status updated', r.s === 200, r.j);
  r = await fetch(B + '/api/orders/' + oid, { headers: { authorization: 'Bearer ' + su.token } }).then(x => x.json()).catch(() => ({})); ok('customer sees new status and partner (when their order)', !r.order || (r.order.status === 'out' && r.order.partner.name === 'Raju Bhai'), r.order && r.order.status);
  r = await A.post(`/orders/${oid}/note`, { text: '' }); ok('empty note refused', r.s === 400, r.j);
  r = await A.post(`/orders/${oid}/note`, { text: 'Customer wants matte paper' }); ok('note added', r.s === 200 && r.j.notes[0].text.includes('matte'), r.j);
  r = await A.post(`/orders/${oid}/refund`, { amount: 10, reason: 'test' }); ok('refund of cash order refused', r.s === 400, r.j);
  r = await A.post('/orders/bulk-status', { ids: [oid, 'NOPE'], status: 'delivered' }); ok('bulk status reports partial failure', r.s === 200 && r.j.done.includes(oid) && r.j.failed.length === 1, r.j);
  r = await A.post(`/orders/${stockOrder}/status`, { status: 'cancelled' }); ok('cancel order', r.s === 200, r.j);
  ok('cancel puts stock back', (await A.get('/products/photo-book')).j.product.stock === 5);
  r = await A.post(`/orders/${stockOrder}/status`, { status: 'printing' }); ok('cancelled order cannot move again', r.s === 400, r.j);
  r = await A.call('GET', '/admin/api/orders.csv?status=completed'); ok('orders CSV export', r.s === 200 && /text\/csv/.test(r.h.get('content-type')) && r.j._text.includes('Order,Date'), r.h.get('content-type'));
  r = await A.call('GET', `/admin/invoice/${oid}?f=80`); ok('thermal invoice page opens', r.s === 200 && /html/.test(r.h.get('content-type')), r.s);
  // ---- customers ----
  r = await A.get('/customers?q=9876'); ok('customer search', r.j.rows.length === 1 && r.j.rows[0].n > 0, r.j);
  r = await A.put('/customers/9876543210', { name: 'R', note: '' }); ok('customer bad name', r.s === 400 && r.j.field === 'name', r.j);
  r = await A.post('/customers/9876543210/block', { blocked: true }); ok('customer blocked', r.s === 200);
  r = await fetch(B + '/api/me', { headers: { authorization: 'Bearer ' + su.token } }); ok('blocked customer signed out', r.status === 401);
  r = await (await fetch(B + '/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ mobile: '9876543210', password: 'secret123' }) })).json(); ok('blocked customer cannot sign in', /on hold/.test(r.error || ''), r);
  await A.post('/customers/9876543210/block', { blocked: false });
  su.token = (await (await fetch(B + '/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ mobile: '9876543210', password: 'secret123' }) })).json()).token; ok('unblocked customer can sign in again', !!su.token);
  r = await A.del('/customers/9876543210'); ok('customer with orders cannot be deleted', r.s === 409, r.j);
  // ---- pages ----
  r = await A.post('/pages', { slug: 'Bad Slug', title: 'X', body: 'short' }); ok('page bad address', r.s === 400 && r.j.field === 'slug', r.j);
  r = await A.post('/pages', { slug: 'faq', title: 'FAQ', body: '<script>alert(1)</script> hello world', published: true }); ok('page with script refused', r.s === 400 && r.j.field === 'body', r.j);
  r = await A.post('/pages', { slug: 'faq', title: 'Questions', body: 'How long does printing take?\n\nUsually two hours.', published: true, footer: true }); c = await conf(); ok('page published on website', r.s === 200 && c.CONTENT.pages.some(p => p.slug === 'faq'), r.j);
  // ---- settings ----
  r = await A.get('/settings'); ok('secrets are masked', /^••••/.test(r.j.settings.payment.rzpSecret), r.j.settings.payment.rzpSecret);
  const pay = r.j.settings.payment;
  r = await A.put('/settings/payment', Object.assign({}, pay, { rzpKey: 'bad' })); ok('bad Razorpay key refused', r.s === 400 && r.j.field === 'rzpKey', r.j);
  r = await A.put('/settings/payment', Object.assign({}, pay, { online: false, cod: false, studio: false })); ok('at least one payment method', r.s === 400, r.j);
  r = await A.put('/settings/contact', { phone: '+91 98250 11111', whatsapp: '98250 11111', email: 'shop@myprinting.in', address: '5, Station Road, Surendranagar', hoursText: 'Mon to Sat, 9 am to 9 pm' }); c = await conf(); ok('contact change reaches website', r.s === 200 && c.SITE.whatsapp === '919825011111' && c.SITE.email === 'shop@myprinting.in', c.SITE);
  r = await A.put('/settings/contact', { phone: '1', whatsapp: '1', email: 'x', address: 'a', hoursText: 'b' }); ok('bad contact refused', r.s === 400, r.j);
  const sh = (await A.get('/settings')).j.settings.shipping;
  r = await A.put('/settings/shipping', Object.assign({}, sh, { fee: 30 })); c = await conf(); ok('delivery fee change reaches website', r.s === 200 && c.DELIVERY === 30, c.DELIVERY);
  r = await A.put('/settings/shipping', Object.assign({}, sh, { open: 20, close: 10 })); ok('closing before opening refused', r.s === 400 && r.j.field === 'close', r.j);
  r = await A.put('/settings/shipping', Object.assign({}, sh, { home: false, pickup: false })); ok('need one delivery method', r.s === 400, r.j);
  r = await A.put('/settings/tax', { gst: 15 }); ok('GST must be a valid slab', r.s === 400, r.j);
  r = await A.put('/settings/site', { name: 'MYPRINTING.IN', legal: 'ADRITI ENTERPRISE', gstin: '24ABCDE1234F1Z5' }); ok('GSTIN saved', r.s === 200, r.j);
  r = await A.put('/settings/site', { name: 'MYPRINTING.IN', legal: 'ADRITI ENTERPRISE', gstin: '123' }); ok('bad GSTIN refused', r.s === 400 && r.j.field === 'gstin', r.j);
  const gen = (await A.get('/settings')).j.settings.general;
  r = await A.put('/settings/general', Object.assign({}, gen, { keepDays: 3 })); ok('shorter photo keep time needs confirmation', r.s === 409 && r.j.code === 'CONFIRM', r.j);
  r = await A.put('/settings/general', Object.assign({}, gen, { open: false, closedMsg: 'Closed for Diwali, back on 3 Nov' })); c = await conf(); ok('shop closed reaches website', !c.SITE.open, c.SITE.open);
  r = await placeOrder({ items: [{ id: 'pp', qi: 0, n: 1 }], total: 1, payMode: 'cod', delivery: 'pickup' }); ok('orders refused while closed', r.s === 503 && r.j.code === 'CLOSED', r.j);
  await A.put('/settings/general', Object.assign({}, gen, { open: true }));
  // ---- users, roles, permissions on the server ----
  r = await A.post('/roles', { name: 'Packers', perms: {} }); ok('role needs a permission', r.s === 400, r.j);
  r = await A.post('/roles', { name: 'Packers', note: 'Orders only', perms: { orders: ['edit'], dashboard: ['view'] } }); const roleId = r.j.id; ok('role added', r.s === 200, r.j);
  ok('edit permission adds view automatically', (await A.get('/roles')).j.rows.find(x => x.id === roleId).perms.orders.includes('view'));
  r = await A.put('/roles/1', { name: 'Hack', perms: { orders: ['view'] } }); ok('Super Admin role cannot be changed', r.s === 400, r.j);
  r = await A.post('/users', { name: 'Packer One', username: 'packer', role_id: roleId, password: 'short' }); ok('weak admin password refused', r.s === 400 && r.j.field === 'password', r.j);
  r = await A.post('/users', { name: 'Packer One', username: 'packer', role_id: roleId, password: 'Packer1234' }); ok('password with the username refused', r.s === 400 && r.j.field === 'password', r.j);
  r = await A.post('/users', { name: 'Packer One', username: 'packer', role_id: roleId, password: 'Shipit2026' }); ok('admin user added', r.s === 200, r.j);
  r = await A.post('/users', { name: 'Packer Two', username: 'packer', role_id: roleId, password: 'Shipit2026' }); ok('duplicate username refused', r.s === 400 && r.j.field === 'username', r.j);
  const U = client(); await U.login('packer', 'Shipit2026');
  r = await U.get('/orders'); ok('new user must change password first', r.s === 403 && r.j.code === 'MUST_CHANGE', r.j);
  r = await U.post('/me/password', { current: 'Shipit2026', next: 'Shipit2026', confirm: 'Shipit2026' }); ok('cannot reuse the same password', r.s === 400, r.j);
  r = await U.post('/me/password', { current: 'Shipit2026', next: 'Packing2026x', confirm: 'Packing2026x' }); ok('password changed', r.s === 200, r.j);
  r = await U.get('/orders'); ok('packer can see orders', r.s === 200);
  r = await U.get('/products'); ok('packer cannot see products (server blocks)', r.s === 403 && r.j.code === 'FORBIDDEN', r.j);
  r = await U.post('/products', base); ok('packer cannot add products', r.s === 403);
  r = await U.get('/settings'); ok('packer cannot see settings', r.s === 403);
  r = await U.get('/users'); ok('packer cannot see admin users', r.s === 403);
  r = await U.call('GET', '/admin/api/orders.csv'); ok('packer cannot export (no export permission)', r.s === 403);
  r = await U.post(`/orders/${oid}/status`, { status: 'cancelled' }); ok('packer cannot cancel (no manage permission)', r.s === 403 && /cannot cancel/.test(r.j.error), r.j);
  r = await U.get('/search?q=a'); ok('search shows only allowed modules', r.s === 200 && !(r.j.groups || []).some(g => ['Products', 'Customers', 'Pages'].includes(g.module)), r.j);
  r = await A.put('/roles/' + roleId, { name: 'Packers', perms: { dashboard: ['view'], orders: ['view'], products: ['view'] } }); r = await U.get('/products'); ok('new permissions work at once', r.s === 200, r.j);
  const UL = await A.get('/users'); const users = UL.j.rows || [], me = users.find(x => x.username === 'admin'), pk = users.find(x => x.username === 'packer');
  r = await A.put('/users/' + me.id, { name: 'Owner', username: 'admin', role_id: roleId, active: true }); ok('cannot change own role', r.s === 400, r.j);
  r = await A.del('/users/' + me.id); ok('cannot delete yourself', r.s === 400, r.j);
  r = await A.del('/roles/' + roleId); ok('role in use cannot be deleted', r.s === 409, r.j);
  r = await A.put('/users/' + pk.id, { name: 'Packer One', username: 'packer', role_id: roleId, active: false }); r = await U.get('/orders'); ok('switched-off admin is signed out', r.s === 401 && r.j.code === 'SESSION', r.j);
  // lockout
  const X = client(); for (let i = 0; i < 5; i++) await X.login('packer', 'nope' + i); r = await X.login('packer', 'Packing2026x'); ok('account locked after 5 wrong passwords', r.s === 429 && r.j.code === 'LOCKED', r.j);
  r = await A.del('/users/' + pk.id); ok('admin user deleted', r.s === 200, r.j);
  // ---- audit ----
  r = await A.get('/audit?module=products'); ok('activity log records product changes', r.j.rows.some(a => a.action === 'add' && a.entity === 'photo-book'), r.j.total);
  r = await A.get('/audit?action=login-failed'); ok('failed logins are logged', r.j.total >= 5, r.j.total);
  r = await A.call('GET', '/admin/api/audit.csv'); ok('activity log CSV', r.s === 200 && /csv/.test(r.h.get('content-type')));
  r = await A.post('/logout'); r = await A.get('/me'); ok('sign out ends the session', r.s === 401, r.j);
  console.log(`\nPASS ${pass}  FAIL ${fail}`); bad.forEach(b => console.log(' ✗ ' + b));
})().catch(e => { console.error('TEST CRASH', e); process.exit(1); });

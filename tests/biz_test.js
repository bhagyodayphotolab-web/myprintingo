// Business accounts: request, approval, price groups (category % and quantity prices), business-only products, pay later, GSTIN/PO. Usage: node biz_test.js
const B = 'http://localhost:3922';
let pass = 0, fail = 0; const bad = [];
const ok = (n, c, i) => { if (c) pass++; else { fail++; bad.push(n + (i !== undefined ? ' -> ' + JSON.stringify(i).slice(0, 300) : '')); } };
let ck = '';
const call = async (method, path, body, tok) => { const h = { 'X-MP-Admin': '1' }; if (ck) h.Cookie = ck; if (tok) h.Authorization = 'Bearer ' + tok; let b; if (body instanceof FormData) b = body; else if (body !== undefined) { h['Content-Type'] = 'application/json'; b = JSON.stringify(body); }
  const r = await fetch(B + path, { method, headers: h, body: b }); const sc = r.headers.get('set-cookie'); if (sc) { const m = /mpa=([^;]*)/.exec(sc); if (m) ck = 'mpa=' + m[1]; } const t = await r.text(); let j; try { j = JSON.parse(t); } catch (e) { j = { _t: t.slice(0, 80) }; } return { s: r.status, j }; };
const conf = async () => JSON.parse((await (await fetch(B + '/conf.js')).text()).replace(/^window\.MPCONF=/, '').replace(/;$/, ''));
const C = require('/tmp/mpt3/public/catalog.js');
(async () => {
  let r = await call('POST', '/admin/api/login', { username: 'admin', password: 'Admin1234' }); ok('admin login', r.s === 200);
  const mob = '9' + String(Date.now()).slice(-9); r = await call('POST', '/api/signup', { adult: true, name: 'Ravi Shah', mobile: mob, password: 'secret12' }); const tok = r.j.token;
  r = await call('GET', '/api/biz/me', undefined, tok); ok('no business account yet', r.j.biz === null && r.j.types.includes('School'));
  r = await call('POST', '/api/biz/apply', { org: 'ab', type: 'School', contact: 'Ravi Shah', city: 'Wadhwan' }, tok); ok('name checked', r.s === 400 && r.j.field === 'bOrg', r.j);
  r = await call('POST', '/api/biz/apply', { org: 'Sun School', type: 'School', contact: 'Ravi Shah', city: 'Wadhwan', gstin: '12345' }, tok); ok('GSTIN checked', r.s === 400 && r.j.field === 'bGstin', r.j);
  r = await call('POST', '/api/biz/apply', { org: 'Sun Rise School', type: 'School', contact: 'Ravi Shah', city: 'Surendranagar', gstin: '24ABCDE1234F1Z5', need: '500 ID cards' }, tok); ok('request sent', r.s === 200 && r.j.status === 'pending', r.j);
  r = await call('GET', '/api/biz/me', undefined, tok); ok('waiting, no special prices', r.j.biz.status === 'pending' && r.j.rules === null, r.j);
  // price group
  r = await call('POST', '/admin/api/price-groups', { name: 'Schools', pct: { 'Passport & Photos': 10 }, slabs: [{ id: 'mug', qi: 0, min: 10, price: 199 }, { id: 'flex', qi: 0, min: 1, price: 12 }] }); ok('price group made', r.s === 200, r.j); const gid = r.j.id;
  r = await call('POST', '/admin/api/price-groups', { name: 'Bad', slabs: [{ id: 'mug', qi: 0, min: 0, price: 10 }] }); ok('bad slab refused', r.s === 400, r.j);
  // business-only product
  r = await call('GET', '/admin/api/products/visa'); const vp = r.j.product; const body = Object.assign({}, vp, { vis: 'groups', groups: [gid], updated: vp.updated, about: vp.about || [], images: vp.images || [] });
  r = await call('PUT', '/admin/api/products/visa', body); ok('visa photos only for Schools group', r.s === 200, r.j);
  let cf = await conf(); ok('hidden from the public', !cf.P.some(p => p.id === 'visa'));
  r = await call('GET', '/admin/api/biz?status=pending'); ok('admin sees the request', r.j.rows.some(x => x.mobile === mob && x.org === 'Sun Rise School' && x.need === '500 ID cards'), r.j.rows && r.j.rows.length);
  const row = r.j.rows.find(x => x.mobile === mob);
  r = await call('PUT', '/admin/api/biz/' + mob, Object.assign({}, row, { status: 'active', grp: '' })); ok('needs a group to approve', r.s === 400 && r.j.field === 'grp', r.j);
  r = await call('PUT', '/admin/api/biz/' + mob, Object.assign({}, row, { status: 'active', grp: gid, credit: true, limit: 1000 })); ok('approved with pay later ₹1000', r.s === 200, r.j);
  r = await call('GET', '/api/biz/me', undefined, tok); ok('customer gets rules and hidden product', r.j.biz.status === 'active' && r.j.rules.slabs.length === 2 && r.j.products.some(p => p.id === 'visa') && r.j.biz.credit, r.j);
  const rules = r.j.rules; C.configure(await conf()); r.j.products.forEach(p => C.P.push(p));
  const place = (items, extra) => { const t = C.totals(items, { pickup: true, biz: rules }); const fd = new FormData(); fd.append('order', JSON.stringify(Object.assign({ items, total: t.total, payMode: 'cod', delivery: 'pickup' }, extra || {}))); return call('POST', '/api/orders', fd, tok).then(x => Object.assign(x, { t })); };
  r = await place([{ id: 'mug', qi: 0, n: 10, files: [] }, { id: 'pp', qi: 0, n: 2, files: [] }], { po: 'PO-778' });
  ok('business prices: 10 mugs at ₹199, passport 10% off', r.s === 200 && r.j.order.items[0].amount === 1990 && r.j.order.items[1].amount === 90, r.j.order && r.j.order.items.map(i => i.amount));
  ok('bill details saved', r.j.order && r.j.order.biz.org === 'Sun Rise School' && r.j.order.biz.gstin === '24ABCDE1234F1Z5' && r.j.order.biz.po === 'PO-778', r.j.order && r.j.order.biz);
  const inv = C.invoice(r.j.order); ok('GSTIN and PO on the bill', inv.includes('24ABCDE1234F1Z5') && inv.includes('PO-778') && inv.includes('Sun Rise School'));
  r = await place([{ id: 'visa', qi: 0, n: 1, files: [] }]); ok('business-only product can be ordered', r.s === 200, r.j);
  r = await place([{ id: 'mug', qi: 0, n: 1, files: [] }], { payMode: 'credit' }); ok('pay later order', r.s === 200 && r.j.order.payStatus === 'credit' && r.j.order.status === 'confirmed', r.j); const cid = r.j.order && r.j.order.id;
  r = await place([{ id: 'mug', qi: 0, n: 4, files: [] }], { payMode: 'credit' }); ok('over the pay later limit refused', r.s === 400 && r.j.code === 'NO_CREDIT', r.j);
  r = await call('POST', `/admin/api/orders/${cid}/credit-paid`); ok('admin marks money received', r.s === 200, r.j);
  r = await call('GET', '/api/biz/me', undefined, tok); ok('limit free again', r.j.biz.used === 0, r.j.biz);
  // a normal customer
  const mob2 = '8' + String(Date.now()).slice(-9); r = await call('POST', '/api/signup', { adult: true, name: 'Normal Buyer', mobile: mob2, password: 'secret12' }); const tok2 = r.j.token;
  const fd = new FormData(); const it = [{ id: 'visa', qi: 0, n: 1, files: [] }]; fd.append('order', JSON.stringify({ items: it, total: 100, payMode: 'cod', delivery: 'pickup' }));
  r = await call('POST', '/api/orders', fd, tok2); ok('public cannot order business-only product', r.s === 400 && r.j.code === 'GONE', r.j);
  const fd2 = new FormData(); const it2 = [{ id: 'mug', qi: 0, n: 10, files: [] }]; fd2.append('order', JSON.stringify({ items: it2, total: C.totals(it2, { pickup: true, biz: rules }).total, payMode: 'cod', delivery: 'pickup' }));
  r = await call('POST', '/api/orders', fd2, tok2); ok('public cannot get business price', r.s === 409, r.j);
  const fd3 = new FormData(); fd3.append('order', JSON.stringify({ items: it2, total: C.totals(it2, { pickup: true }).total, payMode: 'credit', delivery: 'pickup' }));
  r = await call('POST', '/api/orders', fd3, tok2); ok('public cannot pay later', r.s === 400 && r.j.code === 'NO_CREDIT', r.j);
  // admin can add a business account directly
  const mob3 = '7' + String(Date.now()).slice(-9);
  r = await call('POST', '/admin/api/biz', { mobile: mob3, org: 'Shree Factory', type: 'Factory', contact: 'Manoj', city: 'Wadhwan', grp: gid }); ok('admin adds account directly', r.s === 200, r.j);
  r = await call('DELETE', '/admin/api/price-groups/' + gid); ok('group in use cannot be deleted', r.s === 409, r.j);
  console.log(`biz_test: ${pass}/${pass + fail} PASS`); bad.forEach(b => console.log('  ✗ ' + b)); process.exit(fail ? 1 : 0);
})();

// Student offer: admin settings, discount rules on the server, ID card, monthly limit, coupon rule, admin check. Usage: node student_test.js
const B = 'http://localhost:3922', fs = require('fs');
let pass = 0, fail = 0; const bad = [];
const ok = (n, c, i) => { if (c) pass++; else { fail++; bad.push(n + (i !== undefined ? ' -> ' + JSON.stringify(i).slice(0, 300) : '')); } };
let ck = '';
const call = async (method, path, body, tok) => { const h = { 'X-MP-Admin': '1' }; if (ck) h.Cookie = ck; if (tok) h.Authorization = 'Bearer ' + tok; let b; if (body instanceof FormData) b = body; else if (body !== undefined) { h['Content-Type'] = 'application/json'; b = JSON.stringify(body); }
  const r = await fetch(B + path, { method, headers: h, body: b }); const sc = r.headers.get('set-cookie'); if (sc) { const m = /mpa=([^;]*)/.exec(sc); if (m) ck = 'mpa=' + m[1]; } const t = await r.text(); let j; try { j = JSON.parse(t); } catch (e) { j = { _t: t.slice(0, 80) }; } return { s: r.status, j }; };
const conf = async () => JSON.parse((await (await fetch(B + '/conf.js')).text()).replace(/^window\.MPCONF=/, '').replace(/;$/, ''));
const C = require('/tmp/mpt3/public/catalog.js'), card = fs.readFileSync('/tmp/exin/white.jpg');
(async () => {
  let r = await call('POST', '/admin/api/login', { username: 'admin', password: 'Admin1234' }); ok('admin login', r.s === 200);
  r = await call('GET', '/admin/api/student-offer'); ok('student offer off by default (10%, up to ₹200 when switched on)', r.j.offer && r.j.offer.on === false && r.j.offer.pct === 10 && r.j.offer.max === 200, r.j.offer);
  r = await call('PUT', '/admin/api/student-offer', Object.assign({}, r.j.offer, { on: true, ids: [], cats: [] })); ok('on with nothing ticked = every product', r.s === 200, r.j);
  r = await call('PUT', '/admin/api/student-offer', { on: true, pct: 10, max: 15, min: 0, ids: ['exam'], cats: [], idCard: true, withCoupon: false, withOffer: true, perMonth: 2, from: '', to: '' }); ok('turn on', r.s === 200, r.j);
  const cf = await conf(); ok('website gets the offer', cf.STUDENT.on && cf.STUDENT.pct === 10 && cf.STUDENT.max === 15, cf.STUDENT); C.configure(cf);
  const mob = '9' + String(Date.now()).slice(-9); r = await call('POST', '/api/signup', { adult: true, name: 'Stu Dent', mobile: mob, password: 'secret12' }); const tok = r.j.token;
  const items = [{ id: 'exam', qi: 2, n: 2, txt: 'Exam: NEET (UG) · Name on photo: Stu Dent · Photo date: 10.12.2026', files: [] }, { id: 'mug', qi: 0, n: 1, files: [] }];
  const stu = { name: 'Stu Dent', school: 'Sir J. High School', cls: '12th Science', city: 'Surendranagar' };
  const place = (o, withCard) => { const fd = new FormData(); fd.append('order', JSON.stringify(o)); if (withCard) fd.append('files', new Blob([card], { type: 'image/jpeg' }), 'idcard__card.jpg'); return call('POST', '/api/orders', fd, tok); };
  const t = C.totals(items, { pickup: true, student: true }); ok('discount 10% capped at ₹15', t.sdisc === 15, t);
  const base = { items, total: t.total, payMode: 'cod', delivery: 'pickup', student: stu };
  r = await place(base, false); ok('ID card needed', r.s === 400 && r.j.field === 'stCard', r.j);
  r = await place(Object.assign({}, base, { student: Object.assign({}, stu, { school: 'ab' }) }), true); ok('school name checked', r.s === 400 && r.j.field === 'stSchool', r.j);
  r = await place(Object.assign({}, base, { total: C.totals(items, { pickup: true }).total }), true); ok('total must include discount', r.s === 409, r.j);
  r = await place(base, true); ok('student order placed', r.s === 200 && r.j.order.sdisc === 15 && r.j.order.student.status === 'pending' && r.j.order.student.card, r.j); const oid = r.j.order && r.j.order.id;
  r = await place(Object.assign({}, base, { coupon: 'ANY' }), true); ok('no coupon with student offer', r.s === 400 && r.j.field === 'coupon', r.j);
  r = await place(Object.assign({}, base, { key: 'k2' + Date.now() }), true); ok('second order this month ok', r.s === 200, r.j);
  r = await place(Object.assign({}, base, { key: 'k3' + Date.now() }), true); ok('third order this month refused', r.s === 400 && r.j.code === 'STUDENT_LIMIT', r.j);
  const only = [{ id: 'mug', qi: 0, n: 1, files: [] }]; r = await place({ items: only, total: C.totals(only, { pickup: true }).total, payMode: 'cod', delivery: 'pickup', student: stu }, true); ok('not for other products', r.s === 400 && r.j.code === 'STUDENT', r.j);
  r = await call('GET', `/admin/api/orders/${oid}`); ok('admin sees student details', r.j.order.student.school === 'Sir J. High School' && r.j.order.sdisc === 15, r.j.order && r.j.order.student);
  r = await call('POST', `/admin/api/orders/${oid}/student`, { status: 'ok' }); ok('mark ID fine', r.s === 200 && r.j.student.status === 'ok', r.j);
  r = await call('GET', '/admin/api/orders?student=1'); ok('student orders filter', r.j.rows && r.j.rows.length === 2 && r.j.rows.every(x => x.student), r.j.rows && r.j.rows.length);
  r = await call('GET', '/admin/api/student-offer/stats'); ok('stats', r.j.month.orders === 2 && r.j.month.discount === 30 && r.j.pending === 1, r.j.month);
  r = await call('GET', `/admin/api/orders/${oid}/file/${r.j.rows.length ? 'student_idcard.jpg' : ''}`); ok('ID card can be opened', r.s === 200);
  r = await call('PUT', '/admin/api/student-offer', { on: false, pct: 10, max: 15, ids: ['exam'], cats: [], idCard: true, perMonth: 2 }); ok('switch off', r.s === 200);
  r = await place(Object.assign({}, base, { key: 'k4' + Date.now() }), true); ok('off = refused', r.s === 400 && r.j.code === 'STUDENT', r.j);
  console.log(`student_test: ${pass}/${pass + fail} PASS`); bad.forEach(b => console.log('  ✗ ' + b)); process.exit(fail ? 1 : 0);
})();

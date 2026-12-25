// Franchise branches: orders go to the branch of their pin code or city, branch staff see only theirs, head office sees all. Usage: node branch_test.js
const B = 'http://localhost:3922';
let pass = 0, fail = 0; const bad = [];
const ok = (n, c, i) => { if (c) pass++; else { fail++; bad.push(n + (i !== undefined ? ' -> ' + JSON.stringify(i).slice(0, 300) : '')); } };
const jar = {};
const call = async (method, path, body, who) => { const h = { 'X-MP-Admin': '1' }; if (who && jar[who]) h.Cookie = jar[who]; if (who && who.tok) h.Authorization = 'Bearer ' + who.tok; let b; if (body instanceof FormData) b = body; else if (body !== undefined) { h['Content-Type'] = 'application/json'; b = JSON.stringify(body); }
  const r = await fetch(B + path, { method, headers: h, body: b }); const sc = r.headers.get('set-cookie'); if (sc && typeof who === 'string') { const m = /mpa=([^;]*)/.exec(sc); if (m) jar[who] = 'mpa=' + m[1]; } const t = await r.text(); let j; try { j = JSON.parse(t); } catch (e) { j = t; } return { s: r.status, j }; };
const C = require('/tmp/mpt3/public/catalog.js');
(async () => {
  let r = await call('POST', '/admin/api/login', { username: 'admin', password: 'Admin1234' }, 'own'); ok('owner login', r.s === 200);
  r = await call('POST', '/admin/api/branches', { name: 'MYPRINTING Mumbai', city: 'Mumbai', pins: '400001, 400002', owner: 'R. Shah', phone: '9876500011', share: 20 }, 'own'); ok('branch added', r.s === 200, r.j); const bid = r.j.id;
  r = await call('POST', '/admin/api/branches', { name: 'Bad', pins: '12' }, 'own'); ok('pin checked', r.s === 400 && r.j.field === 'pins', r.j);
  r = await call('POST', '/admin/api/branches', { name: 'MYPRINTING Pune', city: 'Pune' }, 'own'); const bid2 = r.j.id;
  r = await call('GET', '/admin/api/roles', undefined, 'own'); const role = r.j.rows.find(x => x.name === 'Branch manager'); ok('branch manager role exists', !!role, r.j.rows.map(x => x.name));
  r = await call('POST', '/admin/api/users', { name: 'Mumbai Staff', username: 'mumbai1', role_id: role.id, password: 'Branch1234x', branch_id: bid }, 'own'); ok('branch staff added', r.s === 200, r.j);
  // customer orders
  const cf = JSON.parse((await (await fetch(B + '/conf.js')).text()).replace(/^window\.MPCONF=/, '').replace(/;$/, '')); C.configure(cf);
  const mob = '9' + String(Date.now()).slice(-9), tok = (await call('POST', '/api/signup', { adult: true, name: 'Branch Buyer', mobile: mob, password: 'secret12' })).j.token, me = { tok };
  const items = [{ id: 'mug', qi: 0, n: 1 }], A = (pin, city) => ({ label: 'Home', house: '12 Shiv Park', area: 'Main Road', pin, city, how: 'type' });
  const order = (pin, city) => { const t = C.totals(items, { pin, method: 'courier' }); const fd = new FormData(); fd.append('order', JSON.stringify({ items, total: t.total, payMode: 'online', delivery: 'standard', address: A(pin, city), ship: 'courier', key: 'k' + pin + Math.random() })); return call('POST', '/api/orders', fd, me); };
  r = await order('400001', 'Mumbai'); ok("Mumbai pin order", r.s === 200, r.j); if (r.s !== 200) console.log(JSON.stringify(r.j)); const o1 = r.j.order && r.j.order.id;
  r = await order('411001', 'Pune'); ok('Pune city order', r.s === 200, r.j); const o2 = r.j.order && r.j.order.id;
  r = await order('380015', 'Ahmedabad'); const o3 = r.j.order && r.j.order.id;
  r = await call('GET', `/admin/api/orders/${o1}`, undefined, 'own'); ok('pin → Mumbai branch', r.j.order.branch === bid && r.j.order.branchName === 'MYPRINTING Mumbai', r.j.order && r.j.order.branch);
  r = await call('GET', `/admin/api/orders/${o2}`, undefined, 'own'); ok('city → Pune branch', r.j.order.branch === bid2, r.j.order && r.j.order.branch);
  r = await call('GET', `/admin/api/orders/${o3}`, undefined, 'own'); ok('other → head office', !r.j.order.branch, r.j.order && r.j.order.branch);
  // branch staff
  r = await call('POST', '/admin/api/login', { username: 'mumbai1', password: 'Branch1234x' }, 'br'); ok('branch staff login', r.s === 200, r.j);
  r = await call('POST', '/admin/api/me/password', { current: 'Branch1234x', next: 'Branch5678y', confirm: 'Branch5678y' }, 'br'); ok('branch staff sets own password', r.s === 200, r.j);
  r = await call('GET', '/admin/api/orders', undefined, 'br'); ok('branch sees only its orders', r.s === 200 && r.j.rows.length >= 1 && r.j.rows.every(x => x.id === o1), r.j.rows ? r.j.rows.map(x => x.id) : r.j);
  r = await call('GET', `/admin/api/orders/${o2}`, undefined, 'br'); ok('branch cannot open other orders', r.s === 404, r.j);
  r = await call('POST', `/admin/api/orders/${o2}/status`, { status: 'printing' }, 'br'); ok('branch cannot change other orders', r.s === 404, r.j);
  r = await call('POST', `/admin/api/orders/${o1}/status`, { status: 'confirmed' }, 'br'); ok('branch updates its order', r.s === 200, r.j);
  r = await call('GET', '/admin/api/dashboard', undefined, 'br'); ok('branch dashboard', r.s === 200, r.j);
  r = await call('GET', '/admin/api/customers', undefined, 'br'); ok('branch cannot see all customers', r.s === 403, r.s);
  // head office
  r = await call('GET', '/admin/api/orders?branch=' + bid2, undefined, 'own'); ok('owner filters by branch', r.j.rows.every(x => x.id === o2), r.j.rows.map(x => x.id));
  r = await call('GET', '/admin/api/branches', undefined, 'own'); const mb = r.j.rows.find(x => x.id === bid); ok('owner sees branch numbers', mb && mb.month.orders === 1 && mb.month.today === 1 && mb.staff === 1 && r.j.main.orders >= 1, r.j);
  r = await call('POST', `/admin/api/orders/${o3}/branch`, { branch: bid }, 'own'); ok('owner moves order', r.s === 200, r.j);
  r = await call('GET', '/admin/api/orders', undefined, 'br'); if (!r.j.rows) console.log('BR', r.s, JSON.stringify(r.j)); ok('moved order shows in branch', r.j.rows.some(x => x.id === o3), r.j.rows.map(x => x.id));
  r = await call('POST', `/admin/api/orders/${o3}/branch`, { branch: null }, 'br'); ok('branch cannot move orders', r.s === 403 || r.s === 404, r.s);
  r = await call('PUT', `/admin/api/branches/${bid2}`, { name: 'MYPRINTING Pune', city: 'Pune', active: false }, 'own'); ok('branch switched off', r.s === 200, r.j);
  r = await order('411002', 'Pune'); r = await call('GET', `/admin/api/orders/${r.j.order.id}`, undefined, 'own'); ok('off branch gets no orders', !r.j.order.branch, r.j.order.branch);
  console.log(`branch_test: ${pass}/${pass + fail} PASS`); bad.forEach(b => console.log('  ✗ ' + b)); process.exit(fail ? 1 : 0);
})();

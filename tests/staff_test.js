// Staff management tests: ready-made roles, staff with sign-in, auto assignment, restricted access
// (own orders, money, photos), task flow with quality check and reprint, outsourcing, vendors,
// attendance, leave, salary, reports and switching staff off.
// Usage: node staff_test.js   (server from fresh.sh seed, ADMIN_PASSWORD=Admin1234)
const B = process.argv[2] || 'http://localhost:3922';
let pass = 0, fail = 0; const bad = [];
const ok = (n, c, i) => { if (c) pass++; else { fail++; bad.push(n + (i !== undefined ? ' -> ' + JSON.stringify(i).slice(0, 300) : '')); } };
function client() {
  let ck = '';
  const call = async (method, path, body) => {
    const h = { 'X-MP-Admin': '1' }; if (ck) h.Cookie = ck; let b; if (body !== undefined) { h['Content-Type'] = 'application/json'; b = JSON.stringify(body); }
    const r = await fetch(B + path, { method, headers: h, body: b, redirect: 'manual' });
    const sc = r.headers.get('set-cookie'); if (sc) { const m = /mpa=([^;]*)/.exec(sc); if (m) ck = m[1] ? 'mpa=' + m[1] : ''; }
    const t = await r.text(); let j; try { j = JSON.parse(t); } catch (e) { j = { _text: t.slice(0, 200) }; } return { s: r.status, j, t };
  };
  return { call, get: p => call('GET', '/admin/api' + p), post: (p, b) => call('POST', '/admin/api' + p, b || {}), put: (p, b) => call('PUT', '/admin/api' + p, b), del: p => call('DELETE', '/admin/api' + p), login: (u, pw) => call('POST', '/admin/api/login', { username: u, password: pw }) };
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function staffLogin(u, pw) { const c = client(); await c.login(u, pw); await c.post('/me/password', { current: pw, next: pw + 'x9', confirm: pw + 'x9' }); await c.login(u, pw + 'x9'); return c; }
(async () => {
  const A = client(); await A.login('admin', 'Admin1234');
  let r = await A.get('/roles'); const roles = Object.fromEntries(r.j.rows.map(x => [x.name, x]));
  ok('8 ready-made roles exist', ['Super Admin', 'Order Manager', 'Photo Editor', 'Printing Operator', 'Production Manager', 'Customer Support', 'Dispatch Manager', 'Accountant'].every(n => roles[n]), Object.keys(roles));
  ok('new actions in the permission matrix', ['approve', 'assign', 'own'].every(a => r.j.actions.includes(a)) && r.j.labels.add === 'Create', r.j.actions);
  ok('old roles kept order money and photos', (roles['Order Staff'].perms.finance || []).includes('view') && (roles['Order Staff'].perms.photos || []).includes('view'), roles['Order Staff'].perms);
  ok('printing operator: restricted, no money', (roles['Printing Operator'].perms.orders || []).includes('own') && !roles['Printing Operator'].perms.finance, roles['Printing Operator'].perms);
  r = await A.post('/roles', { name: 'Night shift', perms: { production: ['assign'], staff: ['approve'] } }); ok('custom role: view added automatically', r.s === 200, r.j);
  r = await A.get('/roles'); const ns = r.j.rows.find(x => x.name === 'Night shift'); ok('custom role saved with view', ns && ns.perms.production.includes('view') && ns.perms.staff.includes('view'), ns && ns.perms);

  // ---- staff with sign-in ----
  r = await A.post('/staff', { name: 'Kiran Printer', username: 'kiran', password: 'Print2026', role_id: roles['Printing Operator'].id, dept: 'printing', designation: 'Printer', joined: '2026-12-01', salary: 15000, mobile: '9876500011', address: 'Wadhwan' });
  ok('add staff (login + profile)', r.s === 200 && r.j.id, r.j); const kid = r.j.id;
  r = await A.post('/staff', { name: 'Bad', username: 'b', password: 'x', role_id: 1 }); ok('bad staff refused with field', r.s === 400 && r.j.field, r.j);
  r = await A.post('/staff', { name: 'Meena Editor', username: 'meena', password: 'Edit2026a', role_id: roles['Photo Editor'].id, dept: 'photo', salary: 12000 }); const mid = r.j.id;
  r = await A.post('/staff', { name: 'Dev Packer', username: 'dev', password: 'Pack2026a', role_id: roles['Dispatch Manager'].id, dept: 'dispatch', manager_id: kid }); const did = r.j.id;
  r = await A.post('/staff', { name: 'Asha Accounts', username: 'asha', password: 'Acct2026a', role_id: roles['Accountant'].id, dept: 'accounts', salary: 20000 }); const aid = r.j.id;
  r = await A.get('/staff'); ok('staff list with profile', r.s === 200 && r.j.rows.find(x => x.id === kid && x.deptName === 'Printing & Production' && x.salary === 15000), r.j.rows && r.j.rows[0]);
  r = await A.get('/staff?dept=photo'); ok('staff filter by department', r.j.rows.length === 1 && r.j.rows[0].name === 'Meena Editor', r.j.rows.map(x => x.name));
  r = await A.get('/staff/' + did); ok('staff profile: reporting manager', r.j.staff.managerName === 'Kiran Printer', r.j.staff);
  r = await A.put('/staff/' + did, { manager_id: did }); ok('cannot report to self', r.s === 400 && r.j.field === 'manager_id', r.j);

  // ---- automatic assignment ----
  const rules = (await A.get('/assign-rules')).j; ok('default rule: passport & photos → photo editing', rules.rows.some(x => x.cat === 'Passport & Photos' && x.dept === 'photo'), rules.rows);
  r = await A.get('/work'); const all = r.j.open; ok('confirmed orders got tasks automatically', all.length > 0, r.j.kpi);
  const ppTask = all.find(t => t.dept === 'photo'), prTask = all.find(t => t.dept === 'printing');
  ok('photo order → photo editor (least busy)', ppTask && ppTask.user_id === mid, ppTask);
  ok('other order → printing operator', prTask && prTask.user_id === kid, prTask);

  // ---- restricted access ----
  const K = await staffLogin('kiran', 'Print2026');
  r = await K.get('/orders?per=100'); ok('printing operator sees only own orders', r.s === 200 && r.j.rows.length > 0 && r.j.rows.every(o => all.some(t => t.order_id === o.id && t.user_id === kid)), r.j.total);
  ok('money hidden in list', r.j.sum === null && r.j.rows.every(o => o.total === null), r.j.rows && r.j.rows[0]);
  const other = all.find(t => t.user_id !== kid); r = await K.get('/orders/' + other.order_id); ok('cannot open someone else\'s order', r.s === 404, r.j);
  r = await K.get('/orders/' + prTask.order_id); ok('own order opens, money hidden', r.s === 200 && r.j.order.total === null && r.j.order.payMode === 'hidden' && r.j.canRefund === 0, r.j.order && r.j.order.total);
  r = await K.get('/payments'); ok('no payments page', r.s === 403, r.j);
  r = await K.call('GET', '/admin/invoice/' + prTask.order_id); ok('no bill for no-money role', r.s === 403, r.s);
  r = await K.get('/dashboard'); ok('dashboard without money', r.s === 200 && r.j.kpi.revenue === null, r.j.kpi);
  const S = await staffLogin('asha', 'Acct2026a');
  r = await S.get('/orders/' + prTask.order_id); ok('accountant: money yes, photos no', r.s === 200 && r.j.order.total > 0 && r.j.order.photosHidden === true && r.j.order.files.length === 0, r.j.order && { t: r.j.order.total, p: r.j.order.photosHidden });
  r = await S.get('/orders/' + prTask.order_id + '/file/x.jpg'); ok('accountant cannot download photos', r.s === 403, r.j);
  r = await S.put('/orders/' + prTask.order_id + '/production', { mode: 'inhouse' }); ok('accountant cannot change production', r.s === 403, r.j);

  // ---- task flow with quality check ----
  r = await K.post(`/tasks/${ppTask.id}/start`); ok('cannot start someone else\'s task', r.s === 403, r.j);
  r = await K.post(`/tasks/${prTask.id}/start`); ok('start own task', r.s === 200, r.j);
  r = await A.get('/orders/' + prTask.order_id); ok('order moved to Printing', r.j.order.status === 'printing', r.j.order.status);
  r = await K.post(`/tasks/${prTask.id}/done`, {}); ok('printing needs quality check', r.s === 400 && r.j.field === 'qc', r.j);
  r = await K.post(`/tasks/${prTask.id}/done`, { qc: 'reject' }); ok('reject needs a reason', r.s === 400 && r.j.field === 'note', r.j);
  r = await K.post(`/tasks/${prTask.id}/done`, { qc: 'reject', note: 'Colours too dark' }); ok('rejected → reprint task', r.s === 200 && r.j.next, r.j);
  let w = (await A.get(`/orders/${prTask.order_id}/work`)).j; const re = w.tasks.find(t => t.id === r.j.next);
  ok('reprint back with same printer', re && re.dept === 'printing' && re.user_id === kid && /Reprint/.test(re.note), re);
  ok('reprint counted', w.prod.reprints === 1 && w.prod.qc.length === 1, w.prod);
  r = await K.post(`/tasks/${re.id}/done`, { qc: 'pass' }); ok('pass → packing task', r.s === 200 && r.j.next, r.j);
  w = (await A.get(`/orders/${prTask.order_id}/work`)).j; const pk = w.tasks.find(t => t.id === r.j.next); ok('packing given to dispatch staff', pk && pk.dept === 'dispatch' && pk.user_id === did, pk);
  ok('order history shows the work', w.history.some(h => /quality check passed/.test(h.summary)) && w.history.some(h => /REJECTED/.test(h.summary)), w.history.map(h => h.summary));
  const D = await staffLogin('dev', 'Pack2026a');
  r = await D.post(`/tasks/${pk.id}/done`, {}); ok('packing done', r.s === 200, r.j);
  r = await A.get('/orders/' + prTask.order_id); ok('order now Packed', r.j.order.status === 'ready', r.j.order.status);

  // ---- manual assignment and reassignment ----
  r = await A.post(`/tasks/${ppTask.id}/assign`, { user_id: kid, note: 'Meena on leave' }); ok('reassign task', r.s === 200, r.j);
  w = (await A.get(`/orders/${ppTask.order_id}/work`)).j; ok('reassigned with time and who', w.tasks.find(t => t.id === ppTask.id).user_id === kid && w.history.some(h => /moved from Meena Editor to Kiran Printer/.test(h.summary)), w.history.map(h => h.summary));
  r = await K.post(`/tasks/${ppTask.id}/assign`, { user_id: mid }); ok('printer cannot reassign', r.s === 403, r.j);
  r = await A.post(`/orders/${ppTask.order_id}/tasks`, { dept: 'support', note: 'Call customer about photo' }); ok('manual task for support', r.s === 200, r.j);
  r = await A.post(`/orders/${ppTask.order_id}/tasks`, { dept: 'nope' }); ok('bad department refused', r.s === 400 && r.j.field === 'dept', r.j);
  r = await A.get('/work?dept=support'); ok('support board shows the task (nobody yet)', r.j.open.some(t => t.order_id === ppTask.order_id && !t.user_id) && r.j.kpi.unassigned >= 1, r.j.kpi);
  const sup = r.j.open.find(t => t.order_id === ppTask.order_id);
  r = await D.post(`/tasks/${sup.id}/take`); ok('staff can take unassigned work', r.s === 200, r.j);
  r = await K.post(`/tasks/${sup.id}/take`); ok('cannot take taken work', r.s === 400, r.j);

  // ---- vendors and outsourcing ----
  r = await A.post('/vendors', { name: 'Shree Flex', phone: '9825011223', city: 'Rajkot', services: 'Flex, standees' }); ok('add vendor', r.s === 200, r.j); const vid = r.j.id;
  r = await A.post('/vendors', { name: 'X', phone: '12' }); ok('bad vendor refused', r.s === 400, r.j);
  const ot = (await A.get('/work?dept=printing')).j.open.find(t => t.order_id !== prTask.order_id);
  r = await A.put(`/orders/${ot.order_id}/production`, { mode: 'outsource' }); ok('outsource needs vendor', r.s === 400 && r.j.field === 'vendor_id', r.j);
  r = await A.put(`/orders/${ot.order_id}/production`, { mode: 'outsource', vendor_id: vid, cost: 450, vstatus: 'sent', due_day: '2026-12-30' }); ok('outsourced', r.s === 200, r.j);
  w = (await A.get(`/orders/${ot.order_id}/work`)).j; ok('printing work moved to outsourcing', w.tasks.some(t => t.dept === 'outsource' && ['open', 'doing'].includes(t.status)) && !w.tasks.some(t => t.dept === 'printing' && ['open', 'doing'].includes(t.status)) && w.prod.cost === 450 && w.prod.vendorName === 'Shree Flex', w);
  r = await K.get('/orders/' + ot.order_id + '/work'); if (r.s === 200) ok('vendor cost hidden from no-money role', r.j.prod.cost === null, r.j.prod); else ok('no-money role kept out', r.s === 403 || r.s === 404, r.s);
  const os = w.tasks.find(t => t.dept === 'outsource');
  r = await A.post(`/tasks/${os.id}/done`, { qc: 'pass', note: 'Received fine' }); ok('vendor print received and checked', r.s === 200, r.j);
  r = await A.get('/vendors'); ok('vendor totals', r.j.rows[0].orders === 1 && r.j.rows[0].cost === 450, r.j.rows[0]);
  r = await A.del('/vendors/' + vid); ok('vendor with orders cannot be deleted', r.s === 400, r.j);

  // ---- attendance, leave, salary ----
  const today = new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10), m = today.slice(0, 7);
  r = await A.post('/attendance', { day: today, marks: [{ user_id: kid, status: 'present', in_t: '09:30', out_t: '20:00' }, { user_id: mid, status: 'absent' }, { user_id: did, status: 'half' }] }); ok('mark attendance', r.s === 200 && r.j.n === 3, r.j);
  r = await A.post('/attendance', { day: today, user_id: kid, status: 'present', in_t: '20:00', out_t: '09:00' }); ok('out before in refused', r.s === 400 && r.j.field === 'out_t', r.j);
  r = await A.post('/attendance', { day: '2099-01-01', user_id: kid, status: 'present' }); ok('future attendance refused', r.s === 400, r.j);
  r = await A.get('/attendance?month=' + m); ok('attendance month', r.j.marks.length === 3, r.j.marks.length);
  r = await K.post('/leaves', { from_day: '2026-12-28', to_day: '2026-12-29', type: 'casual', reason: 'Family function' }); ok('staff asks leave', r.s === 200, r.j); const lid = r.j.id;
  r = await K.post('/leaves', { from_day: '2026-12-29', to_day: '2026-12-29', type: 'sick', reason: 'Overlap test' }); ok('overlapping leave refused', r.s === 400, r.j);
  r = await K.post(`/leaves/${lid}/decide`, { status: 'approved' }); ok('staff cannot approve', r.s === 403, r.j);
  r = await K.get('/leaves'); ok('staff sees only own leave', r.j.rows.length === 1 && !r.j.all, r.j);
  r = await A.post(`/leaves/${lid}/decide`, { status: 'approved', reply: 'OK' }); ok('admin approves', r.s === 200, r.j);
  r = await A.get('/attendance?month=2026-12'); ok('approved leave marked in attendance', r.j.marks.filter(x => x.user_id === kid && x.status === 'leave').length === 2, r.j.marks.filter(x => x.user_id === kid));
  r = await K.get('/salaries'); ok('printer cannot see salaries', r.s === 403, r.j);
  r = await K.get('/staff'); ok('printer cannot see staff list', r.s === 403, r.j);
  r = await S.get('/salaries?month=' + m); const ms = r.j.rows && r.j.rows.find(x => x.user_id === mid); ok('accountant sees salary suggestion (absent deducted)', r.s === 200 && ms && ms.suggest.absent === 1 && ms.suggest.deduct > 0, ms);
  r = await S.post('/salaries', { user_id: mid, month: m, bonus: 500 }); ok('salary made', r.s === 200 && r.j.net === 12000 - ms.suggest.deduct + 500, r.j);
  r = await S.post('/salaries', { user_id: mid, month: m, advance: 99999 }); ok('negative net refused', r.s === 400, r.j);
  const slip = (await S.get('/salaries?month=' + m)).j.rows.find(x => x.user_id === mid).slip;
  r = await S.post(`/salaries/${slip.id}/paid`, { method: 'upi' }); ok('salary marked paid', r.s === 200, r.j);
  r = await S.post('/salaries', { user_id: mid, month: m, bonus: 1 }); ok('paid salary locked', r.s === 400, r.j);
  r = await D.get('/staff/' + kid); ok('dispatch (no staff access) blocked', r.s === 403, r.j);

  // ---- reports ----
  for (const k of ['staff', 'completed', 'pending', 'attendance', 'printing', 'outsourcing']) { r = await A.get('/team-reports/' + k); ok('report ' + k, r.s === 200 && Array.isArray(r.j.rows) && r.j.head.length, r.j); }
  r = await A.get('/team-reports/staff'); ok('performance counts tasks and rejects', r.j.rows.some(x => x[0] === 'Kiran Printer' && x[1] >= 2 && x[4] === 1), r.j.rows);
  r = await A.call('GET', '/admin/api/team-reports/attendance?csv=1'); ok('report CSV download', r.s === 200 && /Present/.test(r.t), r.t.slice(0, 80));
  r = await K.get('/team-reports/staff'); ok('printer cannot see reports', r.s === 403, r.j);

  // ---- switching staff off ----
  r = await A.post(`/staff/${kid}/deactivate`); ok('switch off staff', r.s === 200 && r.j.sessions >= 1, r.j);
  r = await K.get('/orders'); ok('switched-off staff signed out at once', r.s === 401, r.j);
  r = await K.login('kiran', 'Print2026x9'); ok('switched-off staff cannot sign in', r.s === 403, r.j);
  r = await A.post(`/staff/1/deactivate`); ok('cannot switch off yourself', r.s === 400, r.j);
  r = await A.get('/audit?module=staff'); ok('staff actions in activity log', r.j.total >= 5, r.j.total);

  console.log(`staff_test: ${pass}/${pass + fail} PASS`); bad.forEach(b => console.log('  ✗ ' + b)); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('TEST CRASH', e); process.exit(1); });

// MYPRINTINGO staff management: staff profiles, attendance, leave, salary, order assignment to
// departments, in-house / outsourced production with vendors, quality checks and team reports.
// Mounted on the admin router (/admin/api), so admin login, sessions, roles and the activity log are reused.
const DEPTS = [
  ['photo', 'Photo Editing'], ['orders', 'Order Processing'], ['printing', 'Printing & Production'], ['outsource', 'Outsourcing'],
  ['dispatch', 'Packing & Dispatch'], ['support', 'Customer Support'], ['accounts', 'Accounts'], ['management', 'Management']
];
const BOARD_DEPTS = ['photo', 'orders', 'printing', 'outsource', 'dispatch', 'support'];
const DEPT_NAME = Object.fromEntries(DEPTS);
/* what comes after a finished task */
const NEXT = { orders: 'printing', photo: 'printing', printing: 'dispatch', outsource: 'dispatch' };
const TASK_ST = ['open', 'doing', 'done', 'cancelled'];
const VSTATUS = [['sent', 'Sent to vendor'], ['working', 'Vendor printing'], ['ready', 'Ready at vendor'], ['received', 'Received back'], ['rejected', 'Rejected, sent back']];
const LEAVE_TYPES = [['casual', 'Casual leave'], ['sick', 'Sick leave'], ['paid', 'Paid leave'], ['unpaid', 'Unpaid leave']];
const ATT = [['present', 'Present'], ['absent', 'Absent'], ['half', 'Half day'], ['leave', 'On leave'], ['holiday', 'Holiday / week off']];

module.exports = function mountStaff(R, X) {
  const { db, need, can, H, log, UserError, now, J, V, check, str, int, B, csv, when, dayStart, CAT, store, setStatus, orderOut } = X;

  db.exec(`
  CREATE TABLE IF NOT EXISTS order_tasks (id INTEGER PRIMARY KEY AUTOINCREMENT, order_id TEXT NOT NULL, dept TEXT NOT NULL, user_id INTEGER, status TEXT NOT NULL DEFAULT 'open', title TEXT, note TEXT, created INTEGER NOT NULL, assigned_at INTEGER, assigned_by TEXT, started_at INTEGER, done_at INTEGER, auto INTEGER NOT NULL DEFAULT 0);
  CREATE INDEX IF NOT EXISTS order_tasks_o ON order_tasks(order_id);
  CREATE INDEX IF NOT EXISTS order_tasks_u ON order_tasks(user_id, status);
  CREATE INDEX IF NOT EXISTS order_tasks_d ON order_tasks(dept, status);
  CREATE TABLE IF NOT EXISTS order_prod (order_id TEXT PRIMARY KEY, mode TEXT NOT NULL DEFAULT 'inhouse', vendor_id INTEGER, cost INTEGER NOT NULL DEFAULT 0, vstatus TEXT, sent_at INTEGER, due_day TEXT, back_at INTEGER, qc TEXT NOT NULL DEFAULT '[]', reprints INTEGER NOT NULL DEFAULT 0, note TEXT, updated INTEGER);
  CREATE TABLE IF NOT EXISTS vendors (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, contact TEXT, phone TEXT, city TEXT, services TEXT, note TEXT, active INTEGER NOT NULL DEFAULT 1, created INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS assign_rules (id INTEGER PRIMARY KEY AUTOINCREMENT, cat TEXT NOT NULL, dept TEXT NOT NULL, user_id INTEGER, active INTEGER NOT NULL DEFAULT 1, created INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS attendance (user_id INTEGER NOT NULL, day TEXT NOT NULL, status TEXT NOT NULL, in_t TEXT, out_t TEXT, note TEXT, by TEXT, t INTEGER NOT NULL, PRIMARY KEY (user_id, day));
  CREATE TABLE IF NOT EXISTS leaves (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, from_day TEXT NOT NULL, to_day TEXT NOT NULL, type TEXT NOT NULL, reason TEXT, status TEXT NOT NULL DEFAULT 'pending', created INTEGER NOT NULL, decided_by TEXT, decided_at INTEGER, reply TEXT);
  CREATE TABLE IF NOT EXISTS salaries (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, month TEXT NOT NULL, base INTEGER NOT NULL, days INTEGER NOT NULL, absent REAL NOT NULL DEFAULT 0, deduct INTEGER NOT NULL DEFAULT 0, bonus INTEGER NOT NULL DEFAULT 0, advance INTEGER NOT NULL DEFAULT 0, net INTEGER NOT NULL, paid INTEGER NOT NULL DEFAULT 0, paid_on INTEGER, method TEXT, note TEXT, created INTEGER NOT NULL, by TEXT, UNIQUE(user_id, month));
  `);
  try { db.exec('ALTER TABLE admin_users ADD COLUMN profile TEXT'); } catch (e) { }

  /* default rules: passport and photo products start with photo editing, everything else with printing */
  if (!store.getS('seed_staff_rules', null)) {
    if (!db.prepare('SELECT COUNT(*) n FROM assign_rules').get().n) { db.prepare('INSERT INTO assign_rules (cat, dept, user_id, active, created) VALUES (?,?,NULL,1,?)').run('Passport & Photos', 'photo', now()); db.prepare('INSERT INTO assign_rules (cat, dept, user_id, active, created) VALUES (?,?,NULL,1,?)').run('Shraddhanjali', 'photo', now()); }
    store.setS('seed_staff_rules', 1);
  }

  /* ---------- small helpers ---------- */
  const fin = req => can(req.admin, 'finance', 'view');
  const istMid = d => Date.parse(String(d) + 'T00:00:00+05:30');
  const istDay = t => new Date((t == null ? now() : t) + 5.5 * 3600e3).toISOString().slice(0, 10);
  const okDay = (s, label, field, optional) => { const v = String(s || '').trim(); if (!v && optional) return ''; if (!/^\d{4}-\d\d-\d\d$/.test(v) || dayStart(v) == null) throw new UserError(`${label} is not a correct date.`, field); return v; };
  const okMonth = (s, field) => { const v = String(s || '').trim(); if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(v)) throw new UserError('Please choose a month.', field || 'month'); return v; };
  const daysIn = m => new Date(+m.slice(0, 4), +m.slice(5, 7), 0).getDate();
  const okTime = (s, label, field) => { const v = String(s || '').trim(); if (!v) return ''; if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) throw new UserError(`${label} should look like 09:30.`, field); return v; };
  const pick = (v, list, label, field) => { const s = String(v || ''); if (!list.some(x => x[0] === s)) throw new UserError(`Please choose the ${label} from the list.`, field); return s; };
  const userRow = id => db.prepare('SELECT * FROM admin_users WHERE id=?').get(+id);
  const profOf = u => J(u && u.profile, {});
  const nameOf = id => { const u = id && userRow(id); return u ? u.name : ''; };
  const who = req => `${req.admin.name} (${req.admin.username})`;
  const orderOf = id => { const r = db.prepare('SELECT * FROM orders WHERE id=?').get(String(id)); if (!r) throw new UserError('This order was not found. It may have been removed.', null, 404, 'NOT_FOUND'); return r; };
  const branchOk = (req, r) => { if (req.admin.branch && r.branch !== req.admin.branch) throw new UserError('This order was not found. It may have been removed.', null, 404, 'NOT_FOUND'); };
  const deptOf = u => profOf(u).dept || '';
  /* staff of a department who can take work now (active login, not on leave today) */
  const onLeaveToday = uid => { const d = istDay(); return !!db.prepare("SELECT 1 FROM attendance WHERE user_id=? AND day=? AND status IN ('absent','leave')").get(uid, d) || !!db.prepare("SELECT 1 FROM leaves WHERE user_id=? AND status='approved' AND from_day<=? AND to_day>=?").get(uid, d, d); };
  const deptStaff = dept => db.prepare('SELECT * FROM admin_users WHERE active=1').all().filter(u => deptOf(u) === dept && !onLeaveToday(u.id));
  const openCount = uid => db.prepare("SELECT COUNT(*) n FROM order_tasks WHERE user_id=? AND status IN ('open','doing')").get(uid).n;
  const leastBusy = dept => { const L = deptStaff(dept).map(u => ({ u, n: openCount(u.id) })).sort((a, b) => a.n - b.n || a.u.id - b.u.id); return L.length ? L[0].u.id : null; };
  const taskOut = (t, withOrder) => {
    const o = Object.assign({}, t, { deptName: DEPT_NAME[t.dept] || t.dept, userName: nameOf(t.user_id), auto: !!t.auto });
    if (withOrder) { const r = db.prepare('SELECT id, created, status, data, branch FROM orders WHERE id=?').get(t.order_id); if (r) { const d = J(r.data, {}); o.order = { id: r.id, created: r.created, status: r.status, name: d.name, delivery: d.delivery, eta: d.eta, items: (d.items || []).map(i => `${i.name || i.id}${i.opt ? ' (' + i.opt + ')' : ''} × ${i.n || 1}`).join(', '), qty: (d.items || []).reduce((s, i) => s + (i.n || 1), 0), branch: r.branch || null }; } }
    return o;
  };
  const prodRow = id => db.prepare('SELECT * FROM order_prod WHERE order_id=?').get(id);
  const prodOut = (p, req) => { if (!p) return { mode: 'inhouse', vendor_id: null, cost: 0, vstatus: '', qc: [], reprints: 0 }; const o = Object.assign({}, p, { qc: J(p.qc, []), vendorName: p.vendor_id ? ((db.prepare('SELECT name FROM vendors WHERE id=?').get(p.vendor_id) || {}).name || '') : '' }); if (!fin(req)) o.cost = null; return o; };
  const ensureProd = id => { if (!prodRow(id)) db.prepare("INSERT INTO order_prod (order_id, mode, updated) VALUES (?, 'inhouse', ?)").run(id, now()); return prodRow(id); };

  /* create a task for an order; picks a person by rule or by who has the least open work */
  function addTask(orderId, dept, opts) {
    const o = opts || {}; let uid = o.user_id || null;
    if (!uid && o.rule && o.rule.user_id) { const ru = userRow(o.rule.user_id); if (ru && ru.active) uid = ru.id; }
    if (!uid && o.auto !== false) uid = leastBusy(dept);
    const t = now(), r = db.prepare('INSERT INTO order_tasks (order_id, dept, user_id, status, title, note, created, assigned_at, assigned_by, auto) VALUES (?,?,?,?,?,?,?,?,?,?)')
      .run(orderId, dept, uid, 'open', o.title || '', o.note || '', t, uid ? t : null, o.by || 'Automatic', o.manual ? 0 : 1);
    db.prepare('INSERT INTO audit (t, user_id, user_name, module, action, entity, summary, ip) VALUES (?,?,?,?,?,?,?,?)').run(t, o.byId || null, o.by || 'Automatic', 'production', 'assign', orderId, `${DEPT_NAME[dept]} task${uid ? ' given to ' + nameOf(uid) : ' added (nobody free, waiting to be taken)'}${o.note ? ' · ' + o.note : ''}`, o.ip || 'server');
    return r.lastInsertRowid;
  }
  /* first department for a new order, from the assignment rules (product category) */
  function firstDept(r) {
    const d = J(r.data, {}), cats = (d.items || []).map(i => { const p = CAT.product(i.id); return p ? p.cat : ''; });
    const rules = db.prepare('SELECT * FROM assign_rules WHERE active=1 ORDER BY id').all();
    for (const ru of rules) if (cats.includes(ru.cat)) return { dept: ru.dept, rule: ru };
    return { dept: 'printing', rule: null };
  }
  /* new confirmed orders get their first task automatically */
  function sweep() {
    const S = store.getS('staff', {}); if (S.auto === false) return 0;
    const since = now() - 30 * 864e5, L = db.prepare("SELECT * FROM orders WHERE status IN ('confirmed','printing') AND created >= ? AND NOT EXISTS (SELECT 1 FROM order_tasks t WHERE t.order_id=orders.id) ORDER BY created LIMIT 50").all(since);
    for (const r of L) { const f = firstDept(r); addTask(r.id, f.dept, { rule: f.rule }); }
    /* automatic work still waiting for a person (nobody was free, or the person was switched off) */
    for (const t of db.prepare("SELECT * FROM order_tasks WHERE status='open' AND user_id IS NULL AND auto=1 ORDER BY created LIMIT 100").all()) {
      const uid = leastBusy(t.dept); if (!uid) continue;
      if (db.prepare('UPDATE order_tasks SET user_id=?, assigned_at=? WHERE id=? AND user_id IS NULL').run(uid, now(), t.id).changes)
        db.prepare('INSERT INTO audit (t, user_name, module, action, entity, summary, ip) VALUES (?,?,?,?,?,?,?)').run(now(), 'Automatic', 'production', 'assign', t.order_id, `${DEPT_NAME[t.dept]} work given to ${nameOf(uid)}`, 'server');
    }
    return L.length;
  }
  setTimeout(() => { try { sweep(); } catch (e) { console.error('Staff assign:', e.message); } }, 3000);
  setInterval(() => { try { sweep(); } catch (e) { console.error('Staff assign:', e.message); } }, 30e3).unref();

  /* only people with "Restricted (only assigned)" orders access are limited to their own tasks */
  const ownOnly = req => !req.admin.perms['*'] && (req.admin.perms.orders || []).includes('own');
  const canTouch = (req, t) => t.user_id === req.admin.id || can(req.admin, 'production', 'assign') || can(req.admin, 'production', 'edit');

  /* ===================== work: tasks and department boards ===================== */
  R.get('/work/meta', need('production', 'view'), (req, res) => res.json({ depts: DEPTS, boards: BOARD_DEPTS, vstatus: VSTATUS, staff: db.prepare('SELECT * FROM admin_users WHERE active=1 ORDER BY name').all().map(u => ({ id: u.id, name: u.name, dept: deptOf(u) })), auto: store.getS('staff', {}).auto !== false }));
  R.get('/work', need('production', 'view'), H((req, res) => {
    sweep();
    const q = req.query, w = [], a = [], dept = String(q.dept || ''), mine = q.mine === '1' || ownOnly(req);
    if (dept) { if (!DEPT_NAME[dept]) throw new UserError('Unknown department.', 'dept'); w.push('t.dept=?'); a.push(dept); }
    if (mine) { w.push('t.user_id=?'); a.push(req.admin.id); }
    if (+q.user) { w.push('t.user_id=?'); a.push(+q.user); }
    if (req.admin.branch) { w.push('o.branch=?'); a.push(req.admin.branch); }
    const W = w.length ? 'AND ' + w.join(' AND ') : '', base = `FROM order_tasks t JOIN orders o ON o.id=t.order_id WHERE 1=1 ${W}`;
    const open = db.prepare(`SELECT t.* ${base} AND t.status IN ('open','doing') ORDER BY CASE WHEN json_extract(o.data,'$.delivery')='urgent' THEN 0 ELSE 1 END, t.created LIMIT 300`).all(...a).map(t => taskOut(t, true));
    const today = istMid(istDay()), from7 = now() - 7 * 864e5;
    const done = db.prepare(`SELECT t.* ${base} AND t.status='done' ORDER BY t.done_at DESC LIMIT 40`).all(...a).map(t => taskOut(t, true));
    const st = db.prepare(`SELECT COUNT(*) n, SUM(CASE WHEN t.done_at >= ? THEN 1 ELSE 0 END) today, AVG(CASE WHEN t.done_at IS NOT NULL THEN t.done_at - COALESCE(t.started_at, t.assigned_at, t.created) END) avgms ${base} AND t.status='done' AND t.done_at >= ?`).get(today, ...a, from7);
    const perf = db.prepare(`SELECT t.user_id, COUNT(*) n, AVG(t.done_at - COALESCE(t.started_at, t.assigned_at, t.created)) avgms ${base} AND t.status='done' AND t.done_at >= ? GROUP BY t.user_id ORDER BY n DESC`).all(...a, from7).map(x => ({ user_id: x.user_id, name: nameOf(x.user_id) || 'Not assigned', done: x.n, avgMin: Math.round((x.avgms || 0) / 60e3) }));
    res.json({
      dept, deptName: DEPT_NAME[dept] || 'My work', mine,
      kpi: { mine: open.filter(t => t.user_id === req.admin.id).length, open: open.filter(t => t.status === 'open').length, doing: open.filter(t => t.status === 'doing').length, unassigned: open.filter(t => !t.user_id).length, late: open.filter(t => now() - (t.assigned_at || t.created) > 24 * 3600e3).length, doneToday: st.today || 0, done7: st.n || 0, avgMin: Math.round((st.avgms || 0) / 60e3) },
      open, done, perf
    });
  }));
  /* the work panel on an order page */
  R.get('/orders/:id/work', need('production', 'view'), H((req, res) => {
    const r = orderOf(req.params.id); branchOk(req, r);
    const tasks = db.prepare('SELECT * FROM order_tasks WHERE order_id=? ORDER BY id').all(r.id).map(t => taskOut(t));
    if (ownOnly(req) && !tasks.some(t => t.user_id === req.admin.id)) throw new UserError('This order is not assigned to you.', null, 403, 'FORBIDDEN');
    const history = db.prepare("SELECT t, user_name, module, action, summary FROM audit WHERE entity=? ORDER BY t DESC LIMIT 200").all(r.id).filter(h => fin(req) || !['refund'].includes(h.action));
    res.json({ tasks, prod: prodOut(prodRow(r.id), req), history, vendors: db.prepare('SELECT id, name, city FROM vendors WHERE active=1 ORDER BY name').all(), depts: DEPTS, vstatus: VSTATUS, staff: db.prepare('SELECT * FROM admin_users WHERE active=1 ORDER BY name').all().map(u => ({ id: u.id, name: u.name, dept: deptOf(u) })) });
  }));
  /* add a task by hand (or reassign = new person on an open task) */
  R.post('/orders/:id/tasks', need('production', 'assign'), H((req, res) => {
    const r = orderOf(req.params.id), b = B(req); branchOk(req, r);
    if (['cancelled'].includes(r.status)) throw new UserError('This order is cancelled.', 'dept');
    const dept = pick(b.dept, DEPTS, 'department', 'dept'), uid = b.user_id ? +b.user_id : null;
    if (uid) { const u = userRow(uid); if (!u || !u.active) throw new UserError('Please choose an active staff member.', 'user_id'); }
    const note = str(b.note, 'note', 0, 200, 'note', true);
    const id = addTask(r.id, dept, { user_id: uid, note, by: who(req), byId: req.admin.id, ip: req.ip, manual: true, auto: !uid && bool(b.auto) });
    res.json({ id });
  }));
  const bool = v => v === true || v === 'true' || v === 1 || v === '1';
  const getTask = (req, id) => { const t = db.prepare('SELECT * FROM order_tasks WHERE id=?').get(+id); if (!t) throw new UserError('This task was not found.', null, 404, 'NOT_FOUND'); branchOk(req, orderOf(t.order_id)); return t; };
  R.post('/tasks/:id/assign', need('production', 'assign'), H((req, res) => {
    const t = getTask(req, req.params.id), b = B(req); if (!['open', 'doing'].includes(t.status)) throw new UserError('Only open work can be given to someone else.');
    const uid = b.user_id ? +b.user_id : null; if (uid) { const u = userRow(uid); if (!u || !u.active) throw new UserError('Please choose an active staff member.', 'user_id'); }
    if (uid === t.user_id) throw new UserError('This work is already with this person.', 'user_id');
    const reason = str(b.note, 'reason', 0, 200, 'note', true);
    db.prepare("UPDATE order_tasks SET user_id=?, assigned_at=?, assigned_by=?, status='open', started_at=NULL, auto=0 WHERE id=?").run(uid, uid ? now() : null, who(req), t.id);
    log(req, 'production', 'assign', t.order_id, `${DEPT_NAME[t.dept]} work moved from ${nameOf(t.user_id) || 'nobody'} to ${nameOf(uid) || 'nobody (waiting)'}${reason ? ' · ' + reason : ''}`);
    res.json({ ok: true });
  }));
  /* take an unassigned task from your department board */
  R.post('/tasks/:id/take', need('production', 'view'), H((req, res) => {
    const t = getTask(req, req.params.id); if (t.user_id) throw new UserError(`This work is already with ${nameOf(t.user_id)}.`);
    if (!['open', 'doing'].includes(t.status)) throw new UserError('This work is finished.');
    db.prepare('UPDATE order_tasks SET user_id=?, assigned_at=?, assigned_by=? WHERE id=? AND user_id IS NULL').run(req.admin.id, now(), who(req), t.id);
    log(req, 'production', 'assign', t.order_id, `${req.admin.name} took the ${DEPT_NAME[t.dept]} work`); res.json({ ok: true });
  }));
  R.post('/tasks/:id/start', need('production', 'view'), H((req, res) => {
    const t = getTask(req, req.params.id); if (!canTouch(req, t)) throw new UserError('This work is given to someone else.', null, 403, 'FORBIDDEN');
    if (t.status !== 'open') throw new UserError(t.status === 'doing' ? 'This work is already started.' : 'This work is finished.');
    db.prepare("UPDATE order_tasks SET status='doing', started_at=?, user_id=COALESCE(user_id, ?), assigned_at=COALESCE(assigned_at, ?) WHERE id=?").run(now(), req.admin.id, now(), t.id);
    const r = orderOf(t.order_id);
    if (['printing', 'outsource'].includes(t.dept) && r.status === 'confirmed') { setStatus(r.id, 'printing'); log(req, 'orders', 'status', r.id, 'Confirmed → Printing (work started)'); }
    log(req, 'production', 'start', t.order_id, `Started ${DEPT_NAME[t.dept]} work`); res.json({ ok: true });
  }));
  /* finish a task; printing and outsourcing need a quality check: pass moves on, reject makes a reprint */
  R.post('/tasks/:id/done', need('production', 'view'), H((req, res) => {
    const t = getTask(req, req.params.id), b = B(req); if (!canTouch(req, t)) throw new UserError('This work is given to someone else.', null, 403, 'FORBIDDEN');
    if (!['open', 'doing'].includes(t.status)) throw new UserError('This work is already finished.');
    const r = orderOf(t.order_id), qcNeeded = ['printing', 'outsource'].includes(t.dept), note = str(b.note, 'note', 0, 200, 'note', true);
    let qc = '';
    if (qcNeeded) { qc = String(b.qc || ''); if (!['pass', 'reject'].includes(qc)) throw new UserError('Please do the quality check: passed or rejected.', 'qc'); if (qc === 'reject' && !note) throw new UserError('Please write why the print was rejected.', 'note'); }
    const t0 = now();
    db.prepare("UPDATE order_tasks SET status='done', done_at=?, started_at=COALESCE(started_at, assigned_at, created), user_id=COALESCE(user_id, ?), note=CASE WHEN ?<>'' THEN ? ELSE note END WHERE id=?").run(t0, req.admin.id, note, note, t.id);
    if (qcNeeded) {
      const p = ensureProd(r.id), L = J(p.qc, []); L.push({ t: t0, task: t.id, dept: t.dept, result: qc, reason: note, by: req.admin.name, user_id: t.user_id || req.admin.id });
      db.prepare('UPDATE order_prod SET qc=?, reprints=reprints+?, updated=? WHERE order_id=?').run(JSON.stringify(L), qc === 'reject' ? 1 : 0, t0, r.id);
      if (t.dept === 'outsource') db.prepare('UPDATE order_prod SET vstatus=?, back_at=COALESCE(back_at, ?) WHERE order_id=?').run(qc === 'reject' ? 'rejected' : 'received', t0, r.id);
    }
    log(req, 'production', 'done', r.id, `Finished ${DEPT_NAME[t.dept]} work${qcNeeded ? (qc === 'pass' ? ' · quality check passed' : ' · REJECTED: ' + note) : ''}`);
    let next = null;
    if (r.status !== 'cancelled') {
      if (qc === 'reject') next = addTask(r.id, t.dept, { user_id: t.user_id, note: 'Reprint: ' + note, by: who(req), byId: req.admin.id, ip: req.ip });
      else if (NEXT[t.dept] && !db.prepare("SELECT 1 FROM order_tasks WHERE order_id=? AND dept=? AND status IN ('open','doing')").get(r.id, NEXT[t.dept])) next = addTask(r.id, NEXT[t.dept], { by: 'Automatic' });
      if (t.dept === 'dispatch' && ['confirmed', 'printing'].includes(r.status)) { setStatus(r.id, 'ready'); log(req, 'orders', 'status', r.id, `${r.status === 'printing' ? 'Printing' : 'Confirmed'} → Packed (packing done)`); }
    }
    res.json({ ok: true, next });
  }));
  R.post('/tasks/:id/cancel', need('production', 'assign'), H((req, res) => {
    const t = getTask(req, req.params.id); if (!['open', 'doing'].includes(t.status)) throw new UserError('This work is already finished.');
    db.prepare("UPDATE order_tasks SET status='cancelled', done_at=? WHERE id=?").run(now(), t.id); log(req, 'production', 'delete', t.order_id, `Removed the ${DEPT_NAME[t.dept]} task`); res.json({ ok: true });
  }));

  /* ---------- in-house or outsourced production ---------- */
  R.put('/orders/:id/production', need('production', 'edit'), H((req, res) => {
    const r = orderOf(req.params.id), b = B(req); branchOk(req, r); const old = prodOut(ensureProd(r.id), req);
    const mode = ['inhouse', 'outsource'].includes(b.mode) ? b.mode : null; if (!mode) throw new UserError('Please choose in-house or outsourced.', 'mode');
    let vendor = null, vstatus = null, cost = old.cost == null ? (prodRow(r.id).cost) : old.cost, due = '';
    if (mode === 'outsource') {
      vendor = +b.vendor_id; const v = vendor && db.prepare('SELECT * FROM vendors WHERE id=? AND active=1').get(vendor); if (!v) throw new UserError('Please choose the vendor.', 'vendor_id');
      vstatus = pick(b.vstatus || 'sent', VSTATUS, 'vendor status', 'vstatus');
      if (fin(req)) cost = b.cost === '' || b.cost == null ? 0 : int(b.cost, 0, 1000000, 'Vendor cost (₹)', 'cost');
      due = okDay(b.due_day, 'Expected date', 'due_day', true);
    }
    const note = str(b.note, 'note', 0, 200, 'note', true), t = now();
    db.prepare('UPDATE order_prod SET mode=?, vendor_id=?, vstatus=?, cost=?, due_day=?, note=?, sent_at=CASE WHEN ?=\'outsource\' THEN COALESCE(sent_at, ?) ELSE NULL END, back_at=CASE WHEN ? IN (\'received\') THEN COALESCE(back_at, ?) ELSE back_at END, updated=? WHERE order_id=?')
      .run(mode, vendor, vstatus, mode === 'outsource' ? cost : 0, due, note, mode, t, vstatus, t, t, r.id);
    /* moving between in-house and outsourced moves the open printing work too */
    const from = mode === 'outsource' ? 'printing' : 'outsource', to = mode === 'outsource' ? 'outsource' : 'printing';
    const ot = db.prepare("SELECT * FROM order_tasks WHERE order_id=? AND dept=? AND status IN ('open','doing')").get(r.id, from);
    if (ot && old.mode !== mode) { db.prepare("UPDATE order_tasks SET status='cancelled', done_at=? WHERE id=?").run(t, ot.id); addTask(r.id, to, { by: who(req), byId: req.admin.id, ip: req.ip, note: mode === 'outsource' ? 'Outsourced' : 'Back to in-house printing' }); }
    if (mode === 'outsource' && r.status === 'confirmed') setStatus(r.id, 'printing');
    log(req, 'production', 'edit', r.id, mode === 'outsource' ? `Outsourced to ${(db.prepare('SELECT name FROM vendors WHERE id=?').get(vendor) || {}).name} · ${VSTATUS.find(x => x[0] === vstatus)[1]}${fin(req) && cost ? ' · cost ₹' + cost : ''}` : 'Printing in-house');
    res.json({ ok: true });
  }));

  /* ---------- vendors ---------- */
  const vClean = b => ({ name: str(b.name, 'vendor name', 2, 60, 'name'), contact: str(b.contact, 'contact person', 0, 60, 'contact', true), phone: b.phone ? (check(V.mobile(b.phone, 'mobile number'), 'phone'), V.mobileOf(b.phone)) : '', city: str(b.city, 'city', 0, 40, 'city', true), services: str(b.services, 'what they print', 0, 200, 'services', true), note: str(b.note, 'note', 0, 200, 'note', true), active: b.active === undefined ? 1 : (bool(b.active) ? 1 : 0) });
  R.get('/vendors', need('production', 'view'), (req, res) => {
    const F = fin(req), rows = db.prepare('SELECT * FROM vendors ORDER BY active DESC, name').all().map(v => { const s = db.prepare("SELECT COUNT(*) n, COALESCE(SUM(cost),0) c, SUM(CASE WHEN vstatus IN ('sent','working','ready') THEN 1 ELSE 0 END) open FROM order_prod WHERE vendor_id=? AND mode='outsource'").get(v.id); return Object.assign(v, { active: !!v.active, orders: s.n, open: s.open || 0, cost: F ? s.c : null }); });
    res.json({ rows });
  });
  R.post('/vendors', need('production', 'add'), H((req, res) => { const x = vClean(B(req)); const r = db.prepare('INSERT INTO vendors (name, contact, phone, city, services, note, active, created) VALUES (?,?,?,?,?,?,?,?)').run(x.name, x.contact, x.phone, x.city, x.services, x.note, x.active, now()); log(req, 'production', 'add', 'vendor ' + r.lastInsertRowid, `Added vendor ${x.name}`); res.json({ id: r.lastInsertRowid }); }));
  R.put('/vendors/:id', need('production', 'edit'), H((req, res) => { const id = +req.params.id; if (!db.prepare('SELECT 1 FROM vendors WHERE id=?').get(id)) throw new UserError('This vendor was not found.', null, 404, 'NOT_FOUND'); const x = vClean(B(req)); db.prepare('UPDATE vendors SET name=?, contact=?, phone=?, city=?, services=?, note=?, active=? WHERE id=?').run(x.name, x.contact, x.phone, x.city, x.services, x.note, x.active, id); log(req, 'production', 'edit', 'vendor ' + id, `Edited vendor ${x.name}`); res.json({ ok: true }); }));
  R.delete('/vendors/:id', need('production', 'delete'), H((req, res) => { const id = +req.params.id, v = db.prepare('SELECT * FROM vendors WHERE id=?').get(id); if (!v) throw new UserError('This vendor was not found.', null, 404, 'NOT_FOUND'); if (db.prepare('SELECT 1 FROM order_prod WHERE vendor_id=?').get(id)) throw new UserError('This vendor has orders. Switch it off instead of deleting, so the records stay.'); db.prepare('DELETE FROM vendors WHERE id=?').run(id); log(req, 'production', 'delete', 'vendor ' + id, `Deleted vendor ${v.name}`); res.json({ ok: true }); }));

  /* ---------- assignment rules (product category → first department, optional person) ---------- */
  R.get('/assign-rules', need('production', 'view'), (req, res) => res.json({ rows: db.prepare('SELECT * FROM assign_rules ORDER BY id').all().map(r => Object.assign(r, { active: !!r.active, deptName: DEPT_NAME[r.dept], userName: nameOf(r.user_id) })), cats: [...new Set(db.prepare('SELECT data FROM products WHERE deleted=0').all().map(p => J(p.data, {}).cat).filter(Boolean))].sort(), depts: DEPTS, staff: db.prepare('SELECT id, name FROM admin_users WHERE active=1 ORDER BY name').all(), auto: store.getS('staff', {}).auto !== false }));
  const ruleClean = b => { const cat = str(b.cat, 'category', 1, 60, 'cat'), dept = pick(b.dept, DEPTS, 'department', 'dept'), uid = b.user_id ? +b.user_id : null; if (uid && !userRow(uid)) throw new UserError('Please choose a staff member from the list.', 'user_id'); return { cat, dept, uid, active: b.active === undefined ? 1 : (bool(b.active) ? 1 : 0) }; };
  R.post('/assign-rules', need('production', 'assign'), H((req, res) => { const x = ruleClean(B(req)); if (db.prepare('SELECT 1 FROM assign_rules WHERE cat=?').get(x.cat)) throw new UserError('There is already a rule for this category. Edit it instead.', 'cat'); const r = db.prepare('INSERT INTO assign_rules (cat, dept, user_id, active, created) VALUES (?,?,?,?,?)').run(x.cat, x.dept, x.uid, x.active, now()); log(req, 'production', 'add', 'rule ' + r.lastInsertRowid, `Rule: ${x.cat} → ${DEPT_NAME[x.dept]}${x.uid ? ' · ' + nameOf(x.uid) : ''}`); res.json({ id: r.lastInsertRowid }); }));
  R.put('/assign-rules/:id', need('production', 'assign'), H((req, res) => { const id = +req.params.id; if (!db.prepare('SELECT 1 FROM assign_rules WHERE id=?').get(id)) throw new UserError('This rule was not found.', null, 404, 'NOT_FOUND'); const x = ruleClean(B(req)); if (db.prepare('SELECT 1 FROM assign_rules WHERE cat=? AND id<>?').get(x.cat, id)) throw new UserError('There is already a rule for this category.', 'cat'); db.prepare('UPDATE assign_rules SET cat=?, dept=?, user_id=?, active=? WHERE id=?').run(x.cat, x.dept, x.uid, x.active, id); log(req, 'production', 'edit', 'rule ' + id, `Rule: ${x.cat} → ${DEPT_NAME[x.dept]}${x.uid ? ' · ' + nameOf(x.uid) : ''}`); res.json({ ok: true }); }));
  R.delete('/assign-rules/:id', need('production', 'assign'), H((req, res) => { const id = +req.params.id, r = db.prepare('SELECT * FROM assign_rules WHERE id=?').get(id); if (!r) throw new UserError('This rule was not found.', null, 404, 'NOT_FOUND'); db.prepare('DELETE FROM assign_rules WHERE id=?').run(id); log(req, 'production', 'delete', 'rule ' + id, `Removed rule for ${r.cat}`); res.json({ ok: true }); }));
  R.put('/assign-auto', need('production', 'assign'), H((req, res) => { const on = bool(B(req).auto); store.setS('staff', Object.assign({}, store.getS('staff', {}), { auto: on })); log(req, 'production', 'edit', '', `Automatic assignment ${on ? 'on' : 'off'}`); res.json({ ok: true }); }));

  /* ===================== staff (HR) ===================== */
  const salaryOK = req => can(req.admin, 'staff', 'manage');
  const staffOut = (u, req) => {
    const p = profOf(u), role = db.prepare('SELECT name, system FROM roles WHERE id=?').get(u.role_id) || {};
    const o = { id: u.id, username: u.username, name: u.name, email: u.email || '', mobile: u.mobile || '', active: !!u.active, role_id: u.role_id, role: role.name || '?', system: !!role.system, last_login: u.last_login, created: u.created,
      dept: p.dept || '', deptName: DEPT_NAME[p.dept] || '', designation: p.designation || '', manager_id: p.manager_id || null, managerName: nameOf(p.manager_id), address: p.address || '', joined: p.joined || '', emergency: p.emergency || '', salary: salaryOK(req) ? (p.salary || 0) : null,
      open: openCount(u.id), doneMonth: db.prepare("SELECT COUNT(*) n FROM order_tasks WHERE user_id=? AND status='done' AND done_at >= ?").get(u.id, istMid(istDay().slice(0, 8) + '01')).n };
    return o;
  };
  const profClean = (b, req, old, uid) => {
    const p = Object.assign({}, old);
    if (b.dept !== undefined) p.dept = b.dept ? pick(b.dept, DEPTS, 'department', 'dept') : '';
    if (b.designation !== undefined) p.designation = str(b.designation, 'designation', 0, 60, 'designation', true);
    if (b.manager_id !== undefined) { const m = b.manager_id ? +b.manager_id : null; if (m && (!userRow(m) || m === uid)) throw new UserError('Please choose another person as reporting manager.', 'manager_id'); p.manager_id = m; }
    if (b.address !== undefined) p.address = str(b.address, 'address', 0, 200, 'address', true);
    if (b.emergency !== undefined) p.emergency = str(b.emergency, 'emergency contact', 0, 80, 'emergency', true);
    if (b.joined !== undefined) p.joined = okDay(b.joined, 'Joining date', 'joined', true);
    if (b.salary !== undefined && salaryOK(req)) p.salary = b.salary === '' || b.salary == null ? 0 : int(b.salary, 0, 10000000, 'Monthly salary (₹)', 'salary');
    return p;
  };
  R.get('/staff', need('staff', 'view'), (req, res) => {
    const q = req.query, s = V.squash(q.q).toLowerCase();
    let rows = db.prepare('SELECT * FROM admin_users ORDER BY active DESC, name').all();
    if (req.admin.branch) rows = rows.filter(u => u.branch_id === req.admin.branch);
    rows = rows.map(u => staffOut(u, req)).filter(u => (!s || (u.name + ' ' + u.username + ' ' + u.mobile + ' ' + u.designation).toLowerCase().includes(s)) && (!q.dept || u.dept === q.dept) && (!q.status || (q.status === 'active') === u.active) && (!+q.role || u.role_id === +q.role));
    res.json({ rows, depts: DEPTS, roles: db.prepare('SELECT id, name, system FROM roles ORDER BY id').all(), salary: salaryOK(req), today: istDay(), present: db.prepare("SELECT COUNT(*) n FROM attendance WHERE day=? AND status IN ('present','half')").get(istDay()).n, leaves: db.prepare("SELECT COUNT(*) n FROM leaves WHERE status='pending'").get().n });
  });
  R.get('/staff/:id', need('staff', 'view'), H((req, res) => {
    const u = userRow(req.params.id); if (!u || (req.admin.branch && u.branch_id !== req.admin.branch)) throw new UserError('This staff member was not found.', null, 404, 'NOT_FOUND');
    const m = istDay().slice(0, 7);
    res.json({ staff: staffOut(u, req), depts: DEPTS, roles: db.prepare('SELECT id, name, system FROM roles ORDER BY id').all(), people: db.prepare('SELECT id, name FROM admin_users WHERE active=1 AND id<>? ORDER BY name').all(u.id),
      attendance: db.prepare('SELECT * FROM attendance WHERE user_id=? AND day LIKE ? ORDER BY day').all(u.id, m + '%'), leaves: db.prepare('SELECT * FROM leaves WHERE user_id=? ORDER BY from_day DESC LIMIT 20').all(u.id),
      salaries: salaryOK(req) ? db.prepare('SELECT * FROM salaries WHERE user_id=? ORDER BY month DESC LIMIT 24').all(u.id) : null,
      tasks: db.prepare("SELECT * FROM order_tasks WHERE user_id=? ORDER BY CASE WHEN status IN ('open','doing') THEN 0 ELSE 1 END, COALESCE(done_at, created) DESC LIMIT 30").all(u.id).map(t => taskOut(t)),
      activity: db.prepare('SELECT t, module, action, entity, summary FROM audit WHERE user_id=? ORDER BY t DESC LIMIT 30').all(u.id), month: m });
  }));
  /* new staff = a login (username + temporary password + role) and an HR profile, in one step */
  R.post('/staff', need('staff', 'add'), H((req, res) => {
    if (!can(req.admin, 'users', 'add')) throw new UserError('Your role cannot create sign-ins. Ask the owner.', null, 403, 'FORBIDDEN');
    const b = B(req), x = X.cleanUser(b); X.guardSuper(req, x.role); const pe = X.pwRule(b.password, x.username); if (pe) throw new UserError(pe, 'password');
    if (req.admin.branch) x.branch = req.admin.branch;
    const prof = profClean(b, req, {}, 0);
    const r = db.prepare('INSERT INTO admin_users (username, name, email, mobile, role_id, hash, active, must_change, created, branch_id, profile) VALUES (?,?,?,?,?,?,?,1,?,?,?)').run(x.username, x.name, x.email, x.mobile, x.role.id, X.hash(String(b.password)), x.active ? 1 : 0, now(), x.branch, JSON.stringify(prof));
    log(req, 'staff', 'add', r.lastInsertRowid, `Added staff ${x.name} (${x.username}) · ${x.role.name}${prof.dept ? ' · ' + DEPT_NAME[prof.dept] : ''}`); res.json({ id: r.lastInsertRowid });
  }));
  R.put('/staff/:id', need('staff', 'edit'), H((req, res) => {
    const id = +req.params.id, u = userRow(id); if (!u || (req.admin.branch && u.branch_id !== req.admin.branch)) throw new UserError('This staff member was not found.', null, 404, 'NOT_FOUND');
    const b = B(req), old = profOf(u), p = profClean(b, req, old, id);
    /* login fields (name, role, active) only with Admin users permission; the same safety rules as Admin users */
    if (['username', 'role_id', 'active', 'email', 'mobile', 'name'].some(k => b[k] !== undefined)) {
      if (!can(req.admin, 'users', 'edit')) throw new UserError('Your role cannot change sign-in details or roles.', null, 403, 'FORBIDDEN');
      const cur = { username: u.username, name: u.name, email: u.email, mobile: u.mobile, role_id: u.role_id, active: !!u.active, branch_id: u.branch_id }, x = X.cleanUser(Object.assign(cur, b), id);
      X.userEditGuard(req, u, x);
      db.prepare('UPDATE admin_users SET username=?, name=?, email=?, mobile=?, role_id=?, active=? WHERE id=?').run(x.username, x.name, x.email, x.mobile, x.role.id, x.active ? 1 : 0, id);
      if (!x.active) db.prepare('DELETE FROM admin_sessions WHERE user_id=?').run(id);
      if (!!u.active !== x.active) log(req, 'staff', 'edit', id, `${x.name} ${x.active ? 'switched on' : 'switched OFF (signed out at once)'}`);
    }
    db.prepare('UPDATE admin_users SET profile=? WHERE id=?').run(JSON.stringify(p), id);
    const ch = Object.keys(p).filter(k => JSON.stringify(p[k]) !== JSON.stringify(old[k])).map(k => k === 'salary' ? 'salary' : k);
    log(req, 'staff', 'edit', id, `Edited staff ${u.name}${ch.length ? ': ' + ch.join(', ') : ''}`); res.json({ ok: true });
  }));
  /* switch off at once: no sign-in, all sessions end, their open work goes back to the department */
  R.post('/staff/:id/deactivate', need('staff', 'edit'), H((req, res) => {
    if (!can(req.admin, 'users', 'edit')) throw new UserError('Your role cannot switch off sign-ins.', null, 403, 'FORBIDDEN');
    const id = +req.params.id, u = userRow(id); if (!u || (req.admin.branch && u.branch_id !== req.admin.branch)) throw new UserError('This staff member was not found.', null, 404, 'NOT_FOUND');
    X.userEditGuard(req, u, { active: false, role: db.prepare('SELECT * FROM roles WHERE id=?').get(u.role_id) });
    db.prepare('UPDATE admin_users SET active=0 WHERE id=?').run(id); const s = db.prepare('DELETE FROM admin_sessions WHERE user_id=?').run(id).changes;
    const back = db.prepare("UPDATE order_tasks SET user_id=NULL, assigned_at=NULL, status='open', started_at=NULL WHERE user_id=? AND status IN ('open','doing')").run(id).changes;
    log(req, 'staff', 'edit', id, `Switched OFF ${u.name} · ${s} session(s) ended · ${back} open task(s) returned to the department`); res.json({ ok: true, sessions: s, tasks: back });
  }));

  /* ---------- attendance ---------- */
  R.get('/attendance', need('staff', 'view'), H((req, res) => {
    const m = req.query.month ? okMonth(req.query.month) : istDay().slice(0, 7);
    let L = db.prepare('SELECT * FROM admin_users WHERE active=1 ORDER BY name').all(); if (req.admin.branch) L = L.filter(u => u.branch_id === req.admin.branch);
    const rows = db.prepare('SELECT * FROM attendance WHERE day LIKE ?').all(m + '%');
    res.json({ month: m, days: daysIn(m), today: istDay(), statuses: ATT, staff: L.map(u => ({ id: u.id, name: u.name, dept: deptOf(u) })), marks: rows, canEdit: can(req.admin, 'staff', 'edit') });
  }));
  R.post('/attendance', need('staff', 'edit'), H((req, res) => {
    const b = B(req), day = okDay(b.day, 'Date', 'day'); if (day > istDay()) throw new UserError('You cannot mark attendance for a future date.', 'day');
    const list = Array.isArray(b.marks) ? b.marks.slice(0, 300) : [b]; let n = 0;
    for (const x of list) {
      const uid = +x.user_id, u = userRow(uid); if (!u) throw new UserError('Please choose a staff member from the list.', 'user_id');
      if (!x.status) { n += db.prepare('DELETE FROM attendance WHERE user_id=? AND day=?').run(uid, day).changes; continue; }
      const st = pick(x.status, ATT, 'attendance', 'status'), tin = okTime(x.in_t, 'In time', 'in_t'), tout = okTime(x.out_t, 'Out time', 'out_t');
      if (tin && tout && tout <= tin) throw new UserError(`${u.name}: out time must be after in time.`, 'out_t');
      db.prepare('INSERT INTO attendance (user_id, day, status, in_t, out_t, note, by, t) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(user_id, day) DO UPDATE SET status=excluded.status, in_t=excluded.in_t, out_t=excluded.out_t, note=excluded.note, by=excluded.by, t=excluded.t')
        .run(uid, day, st, tin, tout, str(x.note, 'note', 0, 120, 'note', true), req.admin.name, now()); n++;
    }
    log(req, 'staff', 'edit', 'attendance ' + day, `Marked attendance for ${day} (${n} staff)`); res.json({ ok: true, n });
  }));

  /* ---------- leave: anyone asks for themselves; Approve permission decides ---------- */
  const leaveOut = l => Object.assign(l, { name: nameOf(l.user_id), typeName: (LEAVE_TYPES.find(x => x[0] === l.type) || [0, l.type])[1], days: Math.round((dayStart(l.to_day) - dayStart(l.from_day)) / 864e5) + 1 });
  R.get('/leaves', H((req, res) => {
    const all = can(req.admin, 'staff', 'view'), st = String(req.query.status || '');
    const rows = db.prepare(`SELECT * FROM leaves WHERE 1=1 ${all ? '' : 'AND user_id=' + (+req.admin.id)} ${['pending', 'approved', 'rejected', 'cancelled'].includes(st) ? `AND status='${st}'` : ''} ORDER BY CASE WHEN status='pending' THEN 0 ELSE 1 END, from_day DESC LIMIT 200`).all().map(leaveOut);
    res.json({ rows, types: LEAVE_TYPES, all, canApprove: can(req.admin, 'staff', 'approve'), staff: all ? db.prepare('SELECT id, name FROM admin_users WHERE active=1 ORDER BY name').all() : [] });
  }));
  R.post('/leaves', H((req, res) => {
    const b = B(req), from = okDay(b.from_day, 'From date', 'from_day'), to = okDay(b.to_day || b.from_day, 'To date', 'to_day'); if (to < from) throw new UserError('“To” date must be on or after the “from” date.', 'to_day');
    if (Math.round((dayStart(to) - dayStart(from)) / 864e5) > 60) throw new UserError('Leave can be at most 60 days at a time.', 'to_day');
    let uid = req.admin.id; if (b.user_id && +b.user_id !== uid) { if (!can(req.admin, 'staff', 'edit')) throw new UserError('You can only ask leave for yourself.', 'user_id', 403, 'FORBIDDEN'); uid = +b.user_id; if (!userRow(uid)) throw new UserError('Please choose a staff member.', 'user_id'); }
    if (db.prepare("SELECT 1 FROM leaves WHERE user_id=? AND status IN ('pending','approved') AND from_day<=? AND to_day>=?").get(uid, to, from)) throw new UserError('There is already a leave for these dates.', 'from_day');
    const type = pick(b.type, LEAVE_TYPES, 'leave type', 'type'), reason = str(b.reason, 'reason', 3, 300, 'reason');
    const r = db.prepare('INSERT INTO leaves (user_id, from_day, to_day, type, reason, status, created) VALUES (?,?,?,?,?,?,?)').run(uid, from, to, type, reason, 'pending', now());
    log(req, 'staff', 'add', 'leave ' + r.lastInsertRowid, `Leave asked for ${nameOf(uid)}: ${from}${to !== from ? ' to ' + to : ''} (${type})`); res.json({ id: r.lastInsertRowid });
  }));
  R.post('/leaves/:id/decide', need('staff', 'approve'), H((req, res) => {
    const l = db.prepare('SELECT * FROM leaves WHERE id=?').get(+req.params.id); if (!l) throw new UserError('This leave was not found.', null, 404, 'NOT_FOUND');
    const b = B(req), st = b.status === 'approved' ? 'approved' : b.status === 'rejected' ? 'rejected' : null; if (!st) throw new UserError('Please approve or reject.', 'status');
    if (l.status !== 'pending') throw new UserError(`This leave is already ${l.status}.`);
    if (l.user_id === req.admin.id && !req.admin.perms['*']) throw new UserError('You cannot approve your own leave. Ask your manager.', null, 403, 'FORBIDDEN');
    const reply = str(b.reply, 'reply', 0, 200, 'reply', true);
    db.prepare('UPDATE leaves SET status=?, decided_by=?, decided_at=?, reply=? WHERE id=?').run(st, req.admin.name, now(), reply, l.id);
    if (st === 'approved') { const ins = db.prepare("INSERT INTO attendance (user_id, day, status, note, by, t) VALUES (?,?,'leave',?,?,?) ON CONFLICT(user_id, day) DO UPDATE SET status='leave', note=excluded.note, by=excluded.by, t=excluded.t"); for (let d = istMid(l.from_day); d <= istMid(l.to_day); d += 864e5) ins.run(l.user_id, istDay(d + 12 * 3600e3), l.type, req.admin.name, now()); }
    log(req, 'staff', 'approve', 'leave ' + l.id, `Leave ${st} for ${nameOf(l.user_id)} (${l.from_day} to ${l.to_day})`); res.json({ ok: true });
  }));
  R.post('/leaves/:id/cancel', H((req, res) => {
    const l = db.prepare('SELECT * FROM leaves WHERE id=?').get(+req.params.id); if (!l) throw new UserError('This leave was not found.', null, 404, 'NOT_FOUND');
    if (l.user_id !== req.admin.id && !can(req.admin, 'staff', 'approve')) throw new UserError('You can only cancel your own leave.', null, 403, 'FORBIDDEN');
    if (l.status !== 'pending') throw new UserError('Only a leave that is still waiting can be cancelled.');
    db.prepare("UPDATE leaves SET status='cancelled', decided_at=? WHERE id=?").run(now(), l.id); log(req, 'staff', 'edit', 'leave ' + l.id, `Leave cancelled for ${nameOf(l.user_id)}`); res.json({ ok: true });
  }));

  /* ---------- salary (Special actions on Staff = salary and payroll) ---------- */
  /* suggestion: monthly salary minus absent days (half day = ½, unpaid leave = 1); unmarked days count as worked */
  const salarySuggest = (u, m) => {
    const base = profOf(u).salary || 0, days = daysIn(m), A = db.prepare('SELECT status, note FROM attendance WHERE user_id=? AND day LIKE ?').all(u.id, m + '%');
    const absent = A.reduce((s, a) => s + (a.status === 'absent' ? 1 : a.status === 'half' ? 0.5 : a.status === 'leave' && a.note === 'unpaid' ? 1 : 0), 0);
    const deduct = Math.round(base / days * absent);
    return { base, days, absent, deduct, present: A.filter(a => a.status === 'present').length, half: A.filter(a => a.status === 'half').length, leave: A.filter(a => a.status === 'leave').length, marked: A.length };
  };
  R.get('/salaries', need('staff', 'manage'), H((req, res) => {
    const m = req.query.month ? okMonth(req.query.month) : istDay().slice(0, 7);
    let L = db.prepare('SELECT * FROM admin_users ORDER BY active DESC, name').all(); if (req.admin.branch) L = L.filter(u => u.branch_id === req.admin.branch);
    const saved = Object.fromEntries(db.prepare('SELECT * FROM salaries WHERE month=?').all(m).map(s => [s.user_id, s]));
    const rows = L.filter(u => u.active || saved[u.id]).map(u => ({ user_id: u.id, name: u.name, dept: deptOf(u), suggest: salarySuggest(u, m), slip: saved[u.id] || null }));
    res.json({ month: m, rows, totals: { net: rows.reduce((s, r) => s + (r.slip ? r.slip.net : 0), 0), paid: rows.reduce((s, r) => s + (r.slip && r.slip.paid ? r.slip.net : 0), 0) } });
  }));
  R.post('/salaries', need('staff', 'manage'), H((req, res) => {
    const b = B(req), m = okMonth(b.month), u = userRow(b.user_id); if (!u) throw new UserError('Please choose a staff member.', 'user_id');
    if (m > istDay().slice(0, 7)) throw new UserError('You cannot make a salary for a future month.', 'month');
    const old = db.prepare('SELECT * FROM salaries WHERE user_id=? AND month=?').get(u.id, m); if (old && old.paid) throw new UserError('This salary is already paid and locked.');
    const sg = salarySuggest(u, m), base = int(b.base == null || b.base === '' ? sg.base : b.base, 0, 10000000, 'Monthly salary', 'base'), deduct = int(b.deduct == null || b.deduct === '' ? sg.deduct : b.deduct, 0, 10000000, 'Deduction', 'deduct');
    const bonus = b.bonus === '' || b.bonus == null ? 0 : int(b.bonus, 0, 10000000, 'Bonus', 'bonus'), advance = b.advance === '' || b.advance == null ? 0 : int(b.advance, 0, 10000000, 'Advance taken', 'advance');
    const net = base - deduct + bonus - advance; if (net < 0) throw new UserError('Net salary cannot be below zero. Check the deduction and advance.', 'deduct');
    const note = str(b.note, 'note', 0, 200, 'note', true);
    db.prepare('INSERT INTO salaries (user_id, month, base, days, absent, deduct, bonus, advance, net, note, created, by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(user_id, month) DO UPDATE SET base=excluded.base, days=excluded.days, absent=excluded.absent, deduct=excluded.deduct, bonus=excluded.bonus, advance=excluded.advance, net=excluded.net, note=excluded.note, by=excluded.by')
      .run(u.id, m, base, sg.days, sg.absent, deduct, bonus, advance, net, note, now(), req.admin.name);
    log(req, 'staff', 'manage', u.id, `Salary ${m} for ${u.name}: ₹${net}`); res.json({ ok: true, net });
  }));
  R.post('/salaries/:id/paid', need('staff', 'manage'), H((req, res) => {
    const s = db.prepare('SELECT * FROM salaries WHERE id=?').get(+req.params.id); if (!s) throw new UserError('This salary was not found.', null, 404, 'NOT_FOUND'); if (s.paid) throw new UserError('Already marked paid.');
    const method = pick(B(req).method || 'bank', [['bank', 'Bank transfer'], ['upi', 'UPI'], ['cash', 'Cash'], ['cheque', 'Cheque']], 'payment method', 'method');
    db.prepare('UPDATE salaries SET paid=1, paid_on=?, method=? WHERE id=?').run(now(), method, s.id); log(req, 'staff', 'manage', s.user_id, `Salary ${s.month} paid to ${nameOf(s.user_id)}: ₹${s.net} by ${method}`); res.json({ ok: true });
  }));

  /* ---------- the signed-in person's own work and leave ---------- */
  R.get('/me/work', H((req, res) => {
    const L = db.prepare("SELECT * FROM order_tasks WHERE user_id=? AND status IN ('open','doing') ORDER BY created").all(req.admin.id).map(t => taskOut(t, true));
    res.json({ open: L, doneToday: db.prepare("SELECT COUNT(*) n FROM order_tasks WHERE user_id=? AND status='done' AND done_at >= ?").get(req.admin.id, istMid(istDay())).n, dept: deptOf(userRow(req.admin.id)) });
  }));

  /* ===================== reports ===================== */
  const range = q => { const f = q.from ? okDay(q.from, 'From date', 'from') : istDay(now() - 29 * 864e5), t = q.to ? okDay(q.to, 'To date', 'to') : istDay(); if (t < f) throw new UserError('“To” must be on or after “from”.', 'to'); return { f, t, a: istMid(f), b: istMid(t) + 864e5 }; };
  const reports = {
    staff: (q, req) => { const r = range(q), rows = db.prepare("SELECT user_id, dept, COUNT(*) n, AVG(done_at - COALESCE(started_at, assigned_at, created)) ms FROM order_tasks WHERE status='done' AND done_at >= ? AND done_at < ? AND user_id IS NOT NULL GROUP BY user_id, dept").all(r.a, r.b);
      const rej = {}; db.prepare("SELECT qc FROM order_prod WHERE updated >= ?").all(r.a).forEach(p => J(p.qc, []).forEach(x => { if (x.result === 'reject' && x.t >= r.a && x.t < r.b) rej[x.user_id] = (rej[x.user_id] || 0) + 1; }));
      const by = {}; rows.forEach(x => { const o = by[x.user_id] = by[x.user_id] || { name: nameOf(x.user_id), done: 0, ms: 0, depts: {} }; o.done += x.n; o.ms += (x.ms || 0) * x.n; o.depts[DEPT_NAME[x.dept]] = x.n; });
      const orders = Object.fromEntries(db.prepare("SELECT user_id, COUNT(DISTINCT order_id) n FROM order_tasks WHERE status='done' AND done_at >= ? AND done_at < ? GROUP BY user_id").all(r.a, r.b).map(x => [x.user_id, x.n]));
      const open = Object.fromEntries(db.prepare("SELECT user_id, COUNT(*) n FROM order_tasks WHERE status IN ('open','doing') GROUP BY user_id").all().map(x => [x.user_id, x.n]));
      return { title: 'Staff performance', from: r.f, to: r.t, head: ['Staff', 'Tasks done', 'Orders worked on', 'Average time (min)', 'Rejected prints', 'Open now', 'By department'], rows: Object.entries(by).map(([id, o]) => [o.name, o.done, orders[id] || 0, Math.round(o.ms / Math.max(1, o.done) / 60e3), rej[id] || 0, open[id] || 0, Object.entries(o.depts).map(([k, v]) => `${k} ${v}`).join(', ')]).sort((a, b) => b[1] - a[1]) }; },
    completed: (q) => { const r = range(q); return { title: 'Orders completed per employee (packing done)', from: r.f, to: r.t, head: ['Staff', 'Orders packed', 'Items'], rows: db.prepare("SELECT t.user_id, COUNT(DISTINCT t.order_id) n, GROUP_CONCAT(o.data, '\u0001') d FROM order_tasks t JOIN orders o ON o.id=t.order_id WHERE t.dept='dispatch' AND t.status='done' AND t.done_at >= ? AND t.done_at < ? GROUP BY t.user_id ORDER BY n DESC").all(r.a, r.b).map(x => [nameOf(x.user_id) || 'Not assigned', x.n, String(x.d || '').split('\u0001').reduce((s, d) => s + (J(d, {}).items || []).reduce((k, i) => k + (i.n || 1), 0), 0)]) }; },
    pending: () => ({ title: 'Pending work', head: ['Order', 'Department', 'With', 'Status', 'Waiting (hours)', 'Note'], rows: db.prepare("SELECT * FROM order_tasks WHERE status IN ('open','doing') ORDER BY created").all().map(t => [t.order_id, DEPT_NAME[t.dept], nameOf(t.user_id) || 'Nobody yet', t.status === 'doing' ? 'In progress' : 'Not started', Math.round((now() - (t.assigned_at || t.created)) / 3600e3), t.note || '']) }),
    attendance: (q, req) => { const m = q.month ? okMonth(q.month) : istDay().slice(0, 7), S = salaryOK(req), sal = Object.fromEntries(db.prepare('SELECT * FROM salaries WHERE month=?').all(m).map(s => [s.user_id, s]));
      return { title: `Attendance${S ? ' and salary' : ''} · ${m}`, month: m, head: ['Staff', 'Present', 'Half day', 'Absent', 'Leave', 'Holiday', 'Not marked', ...(S ? ['Monthly salary', 'Deduction', 'Net', 'Paid'] : [])], rows: db.prepare('SELECT * FROM admin_users WHERE active=1 ORDER BY name').all().map(u => { const A = db.prepare('SELECT status FROM attendance WHERE user_id=? AND day LIKE ?').all(u.id, m + '%'), c = s => A.filter(a => a.status === s).length, s = sal[u.id]; return [u.name, c('present'), c('half'), c('absent'), c('leave'), c('holiday'), daysIn(m) - A.length, ...(S ? [profOf(u).salary || 0, s ? s.deduct : '', s ? s.net : '', s ? (s.paid ? 'Yes' : 'No') : 'Not made'] : [])]; }) }; },
    printing: (q) => { const r = range(q), by = {}; db.prepare("SELECT t.done_at, t.dept, o.data FROM order_tasks t JOIN orders o ON o.id=t.order_id WHERE t.dept IN ('printing','outsource') AND t.status='done' AND t.done_at >= ? AND t.done_at < ?").all(r.a, r.b).forEach(x => { const k = istDay(x.done_at), o = by[k] = by[k] || { inh: 0, out: 0, items: 0 }; o[x.dept === 'printing' ? 'inh' : 'out']++; o.items += (J(x.data, {}).items || []).reduce((s, i) => s + (i.n || 1), 0); });
      const rej = {}; db.prepare('SELECT qc FROM order_prod').all().forEach(p => J(p.qc, []).forEach(x => { if (x.result === 'reject' && x.t >= r.a && x.t < r.b) { const k = istDay(x.t); rej[k] = (rej[k] || 0) + 1; } }));
      return { title: 'Printing productivity', from: r.f, to: r.t, head: ['Day', 'Printed in-house (orders)', 'Outsourced (orders)', 'Items printed', 'Rejected / reprints'], rows: Object.keys(Object.assign({}, by, rej)).sort().reverse().map(k => [k, (by[k] || {}).inh || 0, (by[k] || {}).out || 0, (by[k] || {}).items || 0, rej[k] || 0]) }; },
    outsourcing: (q, req) => { const r = range(q), F = fin(req); return { title: 'Outsourcing expenses', from: r.f, to: r.t, head: ['Vendor', 'Orders sent', 'Still at vendor', 'Rejected', ...(F ? ['Total cost (₹)'] : [])], rows: db.prepare("SELECT v.name, COUNT(*) n, SUM(CASE WHEN p.vstatus IN ('sent','working','ready') THEN 1 ELSE 0 END) open, SUM(CASE WHEN p.vstatus='rejected' THEN 1 ELSE 0 END) rej, COALESCE(SUM(p.cost),0) c FROM order_prod p JOIN vendors v ON v.id=p.vendor_id WHERE p.mode='outsource' AND p.sent_at >= ? AND p.sent_at < ? GROUP BY v.id ORDER BY c DESC").all(r.a, r.b).map(x => [x.name, x.n, x.open || 0, x.rej || 0, ...(F ? [x.c] : [])]) }; }
  };
  R.get('/team-reports/:kind', need('reports', 'view'), H((req, res) => {
    const f = reports[req.params.kind]; if (!f) throw new UserError('Unknown report.', null, 404, 'NOT_FOUND');
    if (req.params.kind === 'outsourcing' && !can(req.admin, 'production', 'view') && !fin(req)) throw new UserError('Your role cannot see outsourcing.', null, 403, 'FORBIDDEN');
    const d = f(req.query, req);
    if (req.query.csv === '1') { if (!can(req.admin, 'reports', 'export')) throw new UserError('Your role cannot download reports.', null, 403, 'FORBIDDEN'); log(req, 'reports', 'export', req.params.kind, `Downloaded report: ${d.title}`); return csv(res, 'report-' + req.params.kind, d.head, d.rows); }
    res.json(d);
  }));

  return { sweep, DEPTS, ownOnly };
};

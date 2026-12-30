// MYPRINTINGO admin panel backend: /admin (app) and /admin/api (data).
// Own login (not the customer login), roles with module-wise permissions checked on every request,
// activity log of every change, CSV export, search, notifications and dashboard figures.
const express = require('express');
const multer = require('multer');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const MODULES = [
  ['dashboard', 'Dashboard', ['view']],
  ['orders', 'Orders', ['view', 'edit', 'export', 'manage', 'own']],
  ['customers', 'Customers', ['view', 'edit', 'delete', 'export', 'manage']],
  ['products', 'Products and stock', ['view', 'add', 'edit', 'delete', 'export']],
  ['catalog', 'Categories, brands, units, attributes, print sizes', ['view', 'add', 'edit', 'delete']],
  ['marketing', 'Offers, coupons, banners and home page', ['view', 'add', 'edit', 'delete', 'export']],
  ['pages', 'Pages and website content', ['view', 'add', 'edit', 'delete']],
  ['quotes', 'Bulk quote requests', ['view', 'edit', 'delete', 'export']],
  ['settings', 'Settings: shipping, payment, tax, invoice, website', ['view', 'edit']],
  ['branches', 'Branches (franchise)', ['view', 'add', 'edit']],
  ['users', 'Admin users', ['view', 'add', 'edit', 'delete']],
  ['roles', 'Roles and permissions', ['view', 'add', 'edit', 'delete']],
  ['audit', 'Activity log', ['view', 'export']],
  ['staff', 'Staff: profiles, attendance, leave, salary', ['view', 'add', 'edit', 'approve', 'export', 'manage']],
  ['production', 'Work assignment, production, vendors', ['view', 'add', 'edit', 'delete', 'assign', 'approve', 'export']],
  ['reports', 'Team reports', ['view', 'export']],
  ['photos', 'Customer photos (restricted)', ['view']],
  ['finance', 'Money: totals, payments, costs (restricted)', ['view']]
];
const ACTIONS = ['view', 'add', 'edit', 'delete', 'approve', 'assign', 'export', 'manage', 'own'];
const ACTION_LABEL = { add: 'Create', own: 'Restricted' };
const ACTION_HELP = { view: 'See', add: 'Create new', edit: 'Change', delete: 'Delete', approve: 'Approve (leave, quality check)', assign: 'Give work to staff, reassign', export: 'Download CSV', manage: 'Special actions (orders: cancel and refund; customers: block; staff: salary and payroll)', own: 'Restricted access: orders only shows the orders given to this person' };
const ART_KEYS = ['passport', 'visa', 'photo', 'tee', 'cap', 'mug', 'frame', 'banner', 'standee', 'bag', 'pillow', 'heart', 'bottle', 'keychain', 'calendar', 'clock', 'pen', 'phone', 'lunchbox', 'badge', 'mousepad', 'wallet', 'bedsheet', 'canopy', 'plaque', 'carving', 'tile', 'chocolate', 'cutout', 'polo', 'piggy', 'curtain'];
const ORDER_STATUSES = ['pending', 'confirmed', 'printing', 'ready', 'out', 'delivered', 'cancelled'];
const STATUS_NAME = { pending: 'Waiting for payment', confirmed: 'Confirmed', printing: 'Printing', ready: 'Packed', out: 'Out for delivery', delivered: 'Delivered', cancelled: 'Cancelled' };
const GROUPS = { pendingpay: ['pending'], processing: ['confirmed', 'printing', 'ready', 'out'], completed: ['delivered'], cancelled: ['cancelled'], active: ['pending', 'confirmed', 'printing', 'ready', 'out'] };
const SPECIAL = { pp: 'passport cropping', shr: 'shraddhanjali designer', mug: '360° mug designer', cframe: 'frame designer', prt: 'size and finish table' };
const IDLE_MS = 2 * 3600e3, MAX_MS = 12 * 3600e3;

module.exports = function mountAdmin(app, X) {
  const { db, CAT, store, V, LIM, J, bad, send, UserError, check, limit, orderOut, setStatus, RZP, UPLOADS } = X;
  const PUB = path.join(__dirname, 'public'), UPL = process.env.SITE_UPLOADS || path.join(PUB, 'uploads');
  fs.mkdirSync(UPL, { recursive: true });

  db.exec(`
  CREATE TABLE IF NOT EXISTS roles (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE, note TEXT, perms TEXT NOT NULL, system INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS admin_users (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT NOT NULL UNIQUE, name TEXT NOT NULL, email TEXT, mobile TEXT, role_id INTEGER NOT NULL, hash TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, must_change INTEGER NOT NULL DEFAULT 0, fails INTEGER NOT NULL DEFAULT 0, locked_until INTEGER NOT NULL DEFAULT 0, seen INTEGER NOT NULL DEFAULT 0, last_login INTEGER, created INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS admin_sessions (token TEXT PRIMARY KEY, user_id INTEGER NOT NULL, created INTEGER NOT NULL, last INTEGER NOT NULL, ip TEXT, ua TEXT);
  CREATE TABLE IF NOT EXISTS audit (id INTEGER PRIMARY KEY AUTOINCREMENT, t INTEGER NOT NULL, user_id INTEGER, user_name TEXT, module TEXT, action TEXT, entity TEXT, summary TEXT, details TEXT, ip TEXT);
  CREATE INDEX IF NOT EXISTS audit_t ON audit(t DESC);
  `);
  try { db.exec('ALTER TABLE admin_users ADD COLUMN branch_id INTEGER'); } catch (e) { }
  const allPerms = () => Object.fromEntries(MODULES.map(([m, , acts]) => [m, acts.slice()]));
  const pick = (m, acts) => acts;
  if (!db.prepare('SELECT COUNT(*) n FROM roles').get().n) {
    const add = (name, note, perms, sys) => db.prepare('INSERT INTO roles (name, note, perms, system, created) VALUES (?,?,?,?,?)').run(name, note, JSON.stringify(perms), sys ? 1 : 0, Date.now());
    add('Super Admin', 'Full access to everything. Cannot be changed.', { '*': true }, true);
    const mgr = allPerms(); delete mgr.users; delete mgr.roles; mgr.settings = ['view']; mgr.audit = ['view'];
    add('Store Manager', 'Runs the shop: orders, customers, products, offers and content. No admin users or payment keys.', mgr);
    add('Order Staff', 'Handles daily orders and customer calls.', { dashboard: ['view'], orders: ['view', 'edit', 'export'], customers: ['view'], products: ['view'], quotes: ['view', 'edit'] });
    add('Viewer', 'Can look at everything but change nothing.', Object.fromEntries(MODULES.map(([m]) => [m, ['view']])));
  }
  const superRole = db.prepare("SELECT id FROM roles WHERE system=1 ORDER BY id LIMIT 1").get().id;
  /* a ready role for franchise staff: only their branch's orders */
  if (!db.prepare("SELECT 1 FROM roles WHERE name='Branch manager'").get()) db.prepare('INSERT INTO roles (name, note, perms, system, created) VALUES (?,?,?,0,?)').run('Branch manager', 'Franchise / branch staff. Give them a branch in Admin users; they see only that branch.', JSON.stringify({ dashboard: ['view'], orders: ['view', 'edit', 'export'] }), Date.now());
  /* staff management: ready-made roles, and existing roles keep what they could do before */
  if (!store.getS('seed_staff_roles', null)) {
    const R0 = (name, note, perms) => { if (!db.prepare('SELECT 1 FROM roles WHERE lower(name)=lower(?)').get(name)) db.prepare('INSERT INTO roles (name, note, perms, system, created) VALUES (?,?,?,0,?)').run(name, note, JSON.stringify(perms), Date.now()); };
    for (const r of db.prepare('SELECT * FROM roles WHERE system=0').all()) {
      const p = J(r.perms, {}), add = (m, a) => { p[m] = [...new Set([...(p[m] || []), ...a])]; };
      if ((p.orders || []).includes('view')) { add('photos', ['view']); add('finance', ['view']); add('production', ['view']); }
      if (r.name === 'Store Manager') { add('production', ['view', 'add', 'edit', 'delete', 'assign', 'approve', 'export']); add('reports', ['view', 'export']); add('staff', ['view', 'approve']); }
      if (r.name === 'Viewer') { add('staff', ['view']); add('reports', ['view']); }
      db.prepare('UPDATE roles SET perms=? WHERE id=?').run(JSON.stringify(p), r.id);
    }
    R0('Order Manager', 'Runs daily orders: status, assignment, customers and quotes. Sees money.', { dashboard: ['view'], orders: ['view', 'edit', 'export', 'manage'], customers: ['view', 'edit'], quotes: ['view', 'edit'], products: ['view'], production: ['view', 'edit', 'assign', 'approve'], photos: ['view'], finance: ['view'], reports: ['view'], staff: ['view'] });
    R0('Photo Editor', 'Edits customer photos. Sees only orders given to them. No money.', { dashboard: ['view'], orders: ['view', 'edit', 'own'], products: ['view'], production: ['view'], photos: ['view'] });
    R0('Printing Operator', 'Prints orders given to them and does the quality check. No money.', { dashboard: ['view'], orders: ['view', 'own'], products: ['view'], production: ['view'], photos: ['view'] });
    R0('Production Manager', 'Plans printing, outsourcing and vendors; gives work to staff. No payments.', { dashboard: ['view'], orders: ['view', 'edit', 'export'], products: ['view'], production: ['view', 'add', 'edit', 'delete', 'assign', 'approve', 'export'], photos: ['view'], reports: ['view', 'export'], staff: ['view', 'approve'] });
    R0('Customer Support', 'Answers customers: orders, customers and quotes. No photos, no money.', { dashboard: ['view'], orders: ['view'], customers: ['view', 'edit'], quotes: ['view', 'edit'], products: ['view'], production: ['view'] });
    R0('Dispatch Manager', 'Packs and sends orders, prints bills, hands over to riders and couriers.', { dashboard: ['view'], orders: ['view', 'edit'], customers: ['view'], products: ['view'], production: ['view', 'edit'], finance: ['view'] });
    R0('Accountant', 'Money, payments, salaries and reports. Cannot change orders.', { dashboard: ['view'], orders: ['view', 'export'], customers: ['view'], production: ['view'], finance: ['view'], reports: ['view', 'export'], staff: ['view', 'export', 'manage'] });
    store.setS('seed_staff_roles', 1);
  }

  if (!db.prepare('SELECT COUNT(*) n FROM admin_users').get().n) {
    const envPw = process.env.ADMIN_PASSWORD || '', pw = envPw || crypto.randomBytes(6).toString('base64url');
    db.prepare('INSERT INTO admin_users (username, name, role_id, hash, active, must_change, created) VALUES (?,?,?,?,1,?,?)').run('admin', 'Owner', superRole, bcrypt.hashSync(pw, 10), envPw ? 0 : 1, Date.now());
    console.log(envPw ? 'Admin panel: sign in at /admin with username "admin" and your ADMIN_PASSWORD.' : `Admin panel first login: username "admin", password "${pw}". You will be asked to change it.`);
  }

  /* forgotten owner password: set ADMIN_RESET_PASSWORD on the server, restart, sign in, then remove it again */
  if (process.env.ADMIN_RESET_PASSWORD) {
    const np = String(process.env.ADMIN_RESET_PASSWORD);
    if (np.length < 8) console.log('ADMIN_RESET_PASSWORD must be at least 8 characters. Nothing was changed.');
    else {
      const u = db.prepare("SELECT id FROM admin_users WHERE username='admin'").get();
      if (u) db.prepare('UPDATE admin_users SET hash=?, active=1, must_change=1, fails=0, locked_until=0, role_id=? WHERE id=?').run(bcrypt.hashSync(np, 10), superRole, u.id);
      else db.prepare('INSERT INTO admin_users (username, name, role_id, hash, active, must_change, created) VALUES (?,?,?,?,1,1,?)').run('admin', 'Owner', superRole, bcrypt.hashSync(np, 10), Date.now());
      try { db.prepare("INSERT INTO audit (t, user_id, user_name, module, action, entity, summary, ip) VALUES (?,?,?,?,?,?,?,?)").run(Date.now(), null, 'Server', 'users', 'edit', 'admin', 'Owner password reset from the server setting ADMIN_RESET_PASSWORD', 'server'); } catch (e) { }
      console.log('Admin password for "admin" was reset from ADMIN_RESET_PASSWORD. Sign in, choose a new password, then REMOVE ADMIN_RESET_PASSWORD from the server settings.');
    }
  }

  /* ---------- helpers ---------- */
  const now = () => Date.now();
  const ip = req => req.ip || '';
  const rolePerms = role => role && role.system ? { '*': true } : J(role && role.perms, {});
  const can = (u, mod, act) => !!u && (u.perms['*'] || (u.perms[mod] || []).includes(act));
  /* restricted information: money (finance) and customer photos; "own" = only orders given to this person */
  const finOK = req => can(req.admin, 'finance', 'view'), photoOK = req => can(req.admin, 'photos', 'view');
  const ownOnly = req => !!req.admin && !req.admin.perms['*'] && (req.admin.perms.orders || []).includes('own');
  const mineSQL = "id IN (SELECT order_id FROM order_tasks WHERE user_id=?)";
  const MONEY = ['total', 'sub', 'gst', 'ship', 'disc', 'cdisc', 'sdisc', 'wdisc', 'refunded', 'bizDisc', 'credit'];
  const scrub = o => { MONEY.forEach(k => { if (k in o) o[k] = null; }); o.refunds = []; o.payMode = 'hidden'; o.payStatus = 'hidden'; o.rzpOrder = ''; o.rzpPayment = ''; (o.items || []).forEach(i => { i.amount = null; }); o.moneyHidden = true; return o; };
  const log = (req, mod, action, entity, summary, details) => db.prepare('INSERT INTO audit (t, user_id, user_name, module, action, entity, summary, details, ip) VALUES (?,?,?,?,?,?,?,?,?)')
    .run(now(), req.admin ? req.admin.id : null, req.admin ? `${req.admin.name} (${req.admin.username})` : 'system', mod, action, entity == null ? '' : String(entity), summary || '', details ? JSON.stringify(details).slice(0, 4000) : '', ip(req));
  const cookie = req => { const m = /(?:^|;\s*)mpa=([a-f0-9]{64})/.exec(req.get('cookie') || ''); return m ? m[1] : ''; };
  const setCookie = (req, res, tok, age) => res.append('Set-Cookie', `mpa=${tok}; Path=/admin; HttpOnly; SameSite=Strict; Max-Age=${age}${req.secure ? '; Secure' : ''}`);
  const userOut = r => { const role = db.prepare('SELECT * FROM roles WHERE id=?').get(r.role_id); return { id: r.id, username: r.username, name: r.name, email: r.email || '', mobile: r.mobile || '', role_id: r.role_id, role: role ? role.name : '?', system: !!(role && role.system), active: !!r.active, mustChange: !!r.must_change, last_login: r.last_login, created: r.created, branch: r.branch_id || null, branchName: r.branch_id ? ((db.prepare('SELECT name FROM branches WHERE id=?').get(r.branch_id) || {}).name || '') : '', perms: rolePerms(role) }; };
  const int = (v, min, max, label, field) => { const n = Number(v); if (v === '' || v == null || !Number.isInteger(n)) throw new UserError(`${label} must be a whole number.`, field); if (n < min || n > max) throw new UserError(`${label} must be between ${min.toLocaleString('en-IN')} and ${max.toLocaleString('en-IN')}.`, field); return n; };
  const num = (v, min, max, label, field) => { const n = Number(v); if (v === '' || v == null || !Number.isFinite(n)) throw new UserError(`${label} must be a number.`, field); if (n < min || n > max) throw new UserError(`${label} must be between ${min} and ${max}.`, field); return n; };
  const str = (v, label, min, max, field, optional) => { const s = V.squash(v); if (!s && optional) return ''; if (!s) throw new UserError(`Please enter the ${label}.`, field); if (s.length < min) throw new UserError(`The ${label} is too short (at least ${min} characters).`, field); if (s.length > max) throw new UserError(`The ${label} is too long (at most ${max} characters).`, field); if (/[<>{}\u0000-\u001f]/.test(s)) throw new UserError(`The ${label} cannot have < > { } characters.`, field); return s; };
  const longText = (v, label, max, field) => { const s = String(v == null ? '' : v).replace(/\r/g, '').trim(); if (s.length > max) throw new UserError(`The ${label} is too long (at most ${max} characters).`, field); if (/<\s*\/?\s*(script|iframe|object|embed|style)/i.test(s)) throw new UserError(`The ${label} cannot contain HTML code.`, field); return s; };
  const bool = v => v === true || v === 'true' || v === 1 || v === '1' || v === 'on';
  const color = (v, field) => { const s = String(v || '').trim(); if (!/^#[0-9a-f]{6}$/i.test(s)) throw new UserError('Please choose a colour like #e6007e.', field); return s.toLowerCase(); };
  const link = (v, field, optional) => { const s = String(v || '').trim(); if (!s && optional) return ''; if (!/^(#[\w-]+|https:\/\/[^\s<>"]+|\/[\w\-./]*)$/.test(s) || s.length > 300) throw new UserError('Link must start with # (a page on this website), / or https://', field); return s; };
  const imgUrl = (v, field) => { const s = String(v || '').trim(); if (!/^(img|uploads)\/[\w\-./]+\.(jpe?g|png|webp|gif)$/i.test(s) || s.includes('..')) throw new UserError('Please upload the picture again.', field); return s; };
  const paging = q => { const per = [10, 20, 50, 100].includes(+q.per) ? +q.per : 20, page = Math.max(1, Math.floor(+q.page) || 1); return { per, page, off: (page - 1) * per }; };
  const dayStart = s => { const t = new Date(String(s) + 'T00:00:00').getTime(); return Number.isFinite(t) ? t : null; };
  const csv = (res, name, head, rows) => {
    const cell = v => { let s = v == null ? '' : String(v); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    res.set('Content-Type', 'text/csv; charset=utf-8').set('Content-Disposition', `attachment; filename="${name}-${new Date().toISOString().slice(0, 10)}.csv"`);
    res.send('﻿' + [head, ...rows].map(r => r.map(cell).join(',')).join('\r\n'));
  };
  const when = t => t ? new Date(t).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
  const changed = () => store.apply();

  /* ---------- auth ---------- */
  function adminAuth(req, res, next) {
    const tok = cookie(req), s = tok && db.prepare('SELECT * FROM admin_sessions WHERE token=?').get(tok), t = now();
    if (!s) return bad(res, 401, 'Please sign in to the admin panel.', null, 'SESSION');
    if (t - s.last > IDLE_MS || t - s.created > MAX_MS) { db.prepare('DELETE FROM admin_sessions WHERE token=?').run(tok); return bad(res, 401, 'You were signed out because the session ended. Please sign in again.', null, 'SESSION'); }
    const u = db.prepare('SELECT * FROM admin_users WHERE id=?').get(s.user_id);
    if (!u || !u.active) { db.prepare('DELETE FROM admin_sessions WHERE token=?').run(tok); return bad(res, 401, 'Your admin account is switched off. Please ask the owner.', null, 'SESSION'); }
    if (req.method !== 'GET' && req.get('x-mp-admin') !== '1') return bad(res, 403, 'This request was blocked for safety. Please refresh the admin page.', null, 'CSRF');
    if (t - s.last > 60e3) db.prepare('UPDATE admin_sessions SET last=? WHERE token=?').run(t, tok);
    req.admin = userOut(u); req.adminToken = tok;
    if (u.must_change && !/^\/(me|me\/password|logout)$/.test(req.path)) return bad(res, 403, 'Please set a new password first.', null, 'MUST_CHANGE');
    next();
  }
  const need = (mod, act) => (req, res, next) => can(req.admin, mod, act) ? next() : bad(res, 403, `Your role (${req.admin.role}) cannot ${act === 'view' ? 'see' : act} ${MODULES.find(m => m[0] === mod)[1].toLowerCase()}. Please ask the owner for access.`, null, 'FORBIDDEN');
  const R = express.Router();
  R.use(express.json({ limit: '1mb' }));
  R.use((err, req, res, next) => err.type === 'entity.parse.failed' ? bad(res, 400, 'The form could not be read. Please refresh the page.', null, 'BAD_JSON') : err.type === 'entity.too.large' ? bad(res, 413, 'This form is too large.', null, 'TOO_LARGE') : next(err));
  const B = req => (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) ? req.body : {};
  const H = fn => (req, res) => { try { const r = fn(req, res); if (r && r.then) r.catch(e => send(res, e)); } catch (e) { send(res, e); } };

  R.post('/login', limit('adminlogin', 20, 15), H((req, res) => {
    const b = B(req), un = String(b.username || '').trim().toLowerCase(), pw = String(b.password || '');
    if (!un) throw new UserError('Please enter your username.', 'username');
    if (!pw) throw new UserError('Please enter your password.', 'password');
    const u = db.prepare('SELECT * FROM admin_users WHERE username=?').get(un);
    if (u && u.locked_until > now()) throw new UserError(`Too many wrong passwords. This account is locked for ${Math.ceil((u.locked_until - now()) / 60e3)} more minutes.`, null, 429, 'LOCKED');
    if (!u || !bcrypt.compareSync(pw, u.hash)) {
      if (u) { const f = u.fails + 1; db.prepare('UPDATE admin_users SET fails=?, locked_until=? WHERE id=?').run(f >= 5 ? 0 : f, f >= 5 ? now() + 15 * 60e3 : 0, u.id); }
      db.prepare('INSERT INTO audit (t, user_name, module, action, summary, ip) VALUES (?,?,?,?,?,?)').run(now(), un, 'auth', 'login-failed', 'Wrong username or password', ip(req));
      throw new UserError('The username or password is not correct.', 'password', 401, 'BAD_LOGIN');
    }
    if (!u.active) throw new UserError('Your admin account is switched off. Please ask the owner.', null, 403, 'INACTIVE');
    const tok = crypto.randomBytes(32).toString('hex');
    db.prepare('INSERT INTO admin_sessions (token, user_id, created, last, ip, ua) VALUES (?,?,?,?,?,?)').run(tok, u.id, now(), now(), ip(req), String(req.get('user-agent') || '').slice(0, 200));
    db.prepare('UPDATE admin_users SET fails=0, locked_until=0, last_login=? WHERE id=?').run(now(), u.id);
    db.prepare('DELETE FROM admin_sessions WHERE created < ?').run(now() - MAX_MS);
    setCookie(req, res, tok, MAX_MS / 1000);
    req.admin = userOut(u); log(req, 'auth', 'login', u.id, 'Signed in');
    res.json({ me: req.admin });
  }));
  R.use(adminAuth);
  R.get('/me', (req, res) => res.json({ me: req.admin, modules: MODULES, actions: ACTIONS, help: ACTION_HELP, labels: ACTION_LABEL }));
  R.post('/logout', (req, res) => { db.prepare('DELETE FROM admin_sessions WHERE token=?').run(req.adminToken); log(req, 'auth', 'logout', req.admin.id, 'Signed out'); setCookie(req, res, '', 0); res.json({ ok: true }); });
  const pwRule = (pw, un) => { const p = String(pw || ''); if (p.length < 8) return 'The password must be at least 8 characters.'; if (p.length > 64) return 'The password must be under 64 characters.'; if (!/[a-z]/i.test(p) || !/\d/.test(p)) return 'The password must have letters and numbers.'; if (un && p.toLowerCase().includes(un.toLowerCase())) return 'The password cannot contain the username.'; return ''; };
  R.post('/me/password', H((req, res) => {
    const b = B(req), u = db.prepare('SELECT * FROM admin_users WHERE id=?').get(req.admin.id);
    if (!bcrypt.compareSync(String(b.current || ''), u.hash)) throw new UserError('Your current password is not correct.', 'current');
    check(pwRule(b.next, u.username), 'next');
    if (b.next !== b.confirm) throw new UserError('The two new passwords are not the same.', 'confirm');
    if (bcrypt.compareSync(String(b.next), u.hash)) throw new UserError('Please choose a password different from the current one.', 'next');
    db.prepare('UPDATE admin_users SET hash=?, must_change=0 WHERE id=?').run(bcrypt.hashSync(String(b.next), 10), u.id);
    db.prepare('DELETE FROM admin_sessions WHERE user_id=? AND token<>?').run(u.id, req.adminToken);
    log(req, 'users', 'password', u.id, 'Changed own password'); res.json({ ok: true, me: userOut(db.prepare('SELECT * FROM admin_users WHERE id=?').get(u.id)) });
  }));

  /* ---------- dashboard, notifications, search ---------- */
  const allOrders = (from) => db.prepare(`SELECT * FROM orders ${from ? 'WHERE created >= ?' : ''} ORDER BY created DESC`).all(...(from ? [from] : [])).map(orderOut);
  const refunded = o => (o.refunds || []).reduce((s, r) => s + (r.amount || 0), 0);
  function notifications() {
    const t = now(), L = [], keep = X.KEEP_DAYS_NOW();
    const act = db.prepare("SELECT * FROM orders WHERE status NOT IN ('delivered','cancelled') ORDER BY created DESC LIMIT 500").all().map(orderOut);
    const urg = act.filter(o => o.delivery === 'urgent' && o.status !== 'pending');
    if (urg.length) L.push({ key: 'urgent', level: 'high', title: `${urg.length} urgent order${urg.length > 1 ? 's' : ''} to deliver`, text: urg.slice(0, 3).map(o => `${o.id} (${o.name})`).join(', '), link: '#/orders?delivery=urgent&status=active', t: urg[0].created });
    if (X.RID) { const ra = X.RID.pendingApps(); if (ra.n) L.push({ key: 'riderapp', level: 'high', title: `${ra.n} new rider application${ra.n > 1 ? 's' : ''}`, text: 'Check the photos and call them, then approve or reject.', link: '#/riders/applications', t: ra.t || now() }); }
    if (X.SMP) { const sp = X.SMP.pending(); const ch = sp.filter(x => x.status === 'changes'), ap = sp.filter(x => x.status === 'approved');
      if (ch.length) L.push({ key: 'samplech', level: 'high', title: `${ch.length} customer${ch.length > 1 ? 's' : ''} asked for changes in the sample`, text: ch.slice(0, 3).map(x => x.order_id).join(', '), link: '#/orders/' + ch[0].order_id, t: now() });
      if (ap.length) L.push({ key: 'sampleok', level: 'info', title: `${ap.length} sample${ap.length > 1 ? 's' : ''} approved by the customer`, text: ap.slice(0, 3).map(x => x.order_id).join(', ') + ' · ready to print', link: '#/orders/' + ap[0].order_id, t: now() }); }
    const fresh = act.filter(o => o.status === 'confirmed');
    if (fresh.length) L.push({ key: 'new', level: 'info', title: `${fresh.length} new order${fresh.length > 1 ? 's' : ''} waiting to be printed`, text: 'Move them to Printing when you start.', link: '#/orders?status=confirmed', t: fresh[0].created });
    const unpaid = act.filter(o => o.status === 'pending' && t - o.created > 3600e3);
    if (unpaid.length) L.push({ key: 'unpaid', level: 'warn', title: `${unpaid.length} online order${unpaid.length > 1 ? 's' : ''} not paid for over an hour`, text: 'They are cancelled automatically if not paid in time.', link: '#/orders?status=pendingpay', t: unpaid[0].created });
    const exp = act.filter(o => !o.filesDeleted && (o.saved || []).length && t - o.created > (keep - 1) * 864e5);
    if (exp.length) L.push({ key: 'photos', level: 'high', title: `Photos of ${exp.length} order${exp.length > 1 ? 's' : ''} will be deleted within a day`, text: 'Download them now if the order is not printed yet.', link: '#/orders?expiring=1', t: exp[0].created });
    const low = db.prepare('SELECT * FROM products WHERE deleted=0').all().map(store.productOut).filter(p => p.track && p.stock <= (p.low || 0));
    if (low.length) L.push({ key: 'stock', level: low.some(p => !(p.stock > 0)) ? 'high' : 'warn', title: `${low.length} product${low.length > 1 ? 's' : ''} low or out of stock`, text: low.slice(0, 4).map(p => `${p.n}: ${p.stock || 0} left`).join(', '), link: '#/products?status=low', t: t });
    const q = db.prepare("SELECT COUNT(*) n, MAX(created) t FROM quotes WHERE status='new'").get();
    if (q.n) L.push({ key: 'quotes', level: 'info', title: `${q.n} new bulk quote request${q.n > 1 ? 's' : ''}`, text: 'Call or WhatsApp them with a price.', link: '#/quotes?status=new', t: q.t });
    const S = k => store.getS(k, {});
    const pi = db.prepare("SELECT COUNT(*) n, MAX(created) t FROM payments WHERE issue IS NOT NULL AND issue!='' AND (reviewed IS NULL OR reviewed=0)").get();
    if (pi && pi.n) L.push({ key: 'payissue', level: 'high', title: `${pi.n} payment${pi.n > 1 ? 's' : ''} need checking`, text: 'Paid twice, wrong amount, or a payment with no order. Check and refund if needed.', link: '#/payments?tab=issues', t: pi.t });
    if (!RZP().on) L.push({ key: 'rzp', level: 'warn', title: 'Online payment is off', text: 'Add your Razorpay keys in Settings › Payment to accept UPI and cards.', link: '#/settings/payment', t: 0 });
    if (process.env.MP_DATA_SAFE === '0') L.push({ key: 'datadisk', level: 'high', title: 'Data may be wiped on the next deploy', text: `Orders, customers and settings are saved in ${process.env.MP_DATA_DIR}, on the same disk as the website code. On Voroa, add a persistent disk with mount path /data to this service (no other change needed). On your own VPS this is fine: set DATA_PERSISTENT=1 to hide this.`, link: '#/', t: 0 });
    if (!S('site').owner) L.push({ key: 'owner', level: 'high', title: 'Owner name missing on policy pages', text: 'Terms, Contact us and Privacy show “[full legal name]”. Add the owner (proprietor) name in Settings › Website & brand before applying to Razorpay.', link: '#/settings/site', t: 0 });
    if (!S('site').gstin) L.push({ key: 'gstin', level: 'info', title: 'GSTIN is missing on bills', text: 'Add it in Settings › Website so bills show “Tax invoice”.', link: '#/settings/site', t: 0 });
    if (!S('general').open) L.push({ key: 'closed', level: 'warn', title: 'The shop is closed for orders', text: 'Customers can browse but cannot order.', link: '#/settings/general', t: 0 });
    return L;
  }
  R.get('/notifications', need('dashboard', 'view'), (req, res) => { const L = notifications(), seen = db.prepare('SELECT seen FROM admin_users WHERE id=?').get(req.admin.id).seen; res.json({ items: L, unread: L.filter(n => n.t > seen || n.level === 'high').length }); });
  R.post('/notifications/seen', (req, res) => { db.prepare('UPDATE admin_users SET seen=? WHERE id=?').run(now(), req.admin.id); res.json({ ok: true }); });

  R.get('/dashboard', need('dashboard', 'view'), (req, res) => {
    const range = ['7', '30', '90', '365', 'all'].includes(req.query.range) ? req.query.range : '30';
    const BR = req.admin.branch || (+req.query.branch || null), inBr = o => !BR || o.branch === BR;
    const t = now(), from = range === 'all' ? 0 : t - (+range) * 864e5, list = allOrders(from).filter(inBr), prevFrom = range === 'all' ? 0 : from - (+range) * 864e5;
    const prev = range === 'all' ? [] : db.prepare('SELECT * FROM orders WHERE created >= ? AND created < ?').all(prevFrom, from).map(orderOut).filter(inBr);
    const counts = st => list.filter(o => st.includes(o.status)).length;
    const earning = L => L.filter(o => !['cancelled', 'pending'].includes(o.status)).reduce((s, o) => s + o.total - refunded(o), 0);
    const rev = earning(list), prevRev = earning(prev);
    /* revenue and orders per day (or per month for long ranges) */
    const monthly = range === '365' || range === 'all', buckets = new Map();
    const key = ts => { const d = new Date(ts); return monthly ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` : d.toISOString().slice(0, 10); };
    if (!monthly) for (let d = new Date(from); d <= new Date(t); d.setDate(d.getDate() + 1)) buckets.set(key(d.getTime()), { rev: 0, orders: 0 });
    else { const start = range === 'all' ? (list.length ? list[list.length - 1].created : t) : from; for (let d = new Date(new Date(start).getFullYear(), new Date(start).getMonth(), 1); d <= new Date(t); d.setMonth(d.getMonth() + 1)) buckets.set(key(d.getTime()), { rev: 0, orders: 0 }); }
    list.forEach(o => { const b = buckets.get(key(o.created)); if (!b) return; b.orders++; if (!['cancelled', 'pending'].includes(o.status)) b.rev += o.total - refunded(o); });
    const best = {};
    list.filter(o => o.status !== 'cancelled').forEach(o => (o.items || []).forEach(i => { const b = best[i.id] = best[i.id] || { id: i.id, name: i.name || i.id, qty: 0, amount: 0, orders: 0 }; b.qty += i.n || 1; b.amount += i.amount || 0; b.orders++; }));
    const mix = (f) => { const m = {}; list.filter(o => o.status !== 'cancelled').forEach(o => { const k = f(o); m[k] = (m[k] || 0) + 1; }); return m; };
    const prods = db.prepare('SELECT * FROM products WHERE deleted=0').all().map(store.productOut);
    const out = {
      range, kpi: {
        orders: list.length, prevOrders: prev.length, revenue: rev, prevRevenue: prevRev, avg: list.length ? Math.round(rev / Math.max(1, list.filter(o => !['cancelled', 'pending'].includes(o.status)).length)) : 0,
        customers: db.prepare('SELECT COUNT(*) n FROM users').get().n, newCustomers: db.prepare('SELECT COUNT(*) n FROM users WHERE created >= ?').get(from).n,
        products: prods.filter(p => p.active).length, hidden: prods.filter(p => !p.active).length,
        pending: counts(GROUPS.pendingpay), processing: counts(GROUPS.processing), completed: counts(GROUPS.completed), cancelled: counts(GROUPS.cancelled),
        refunds: list.reduce((s, o) => s + refunded(o), 0), quotes: db.prepare("SELECT COUNT(*) n FROM quotes WHERE status='new'").get().n
      },
      series: [...buckets.entries()].map(([k, v]) => ({ k, rev: v.rev, orders: v.orders })),
      byStatus: Object.fromEntries(ORDER_STATUSES.map(s => [s, list.filter(o => o.status === s).length])),
      best: Object.values(best).sort((a, b) => b.amount - a.amount).slice(0, 6),
      payMix: mix(o => o.payMode === 'online' ? 'Online' : o.delivery === 'pickup' ? 'Pay at studio' : 'Cash on delivery'),
      delMix: mix(o => o.delivery === 'pickup' ? 'Pickup' : o.delivery === 'urgent' ? 'Urgent' : 'Standard'),
      recent: allOrders().slice(0, 8).map(o => ({ id: o.id, name: o.name, mobile: o.mobile, total: o.total, status: o.status, created: o.created, delivery: o.delivery, payMode: o.payMode, payStatus: o.payStatus })),
      customers: db.prepare('SELECT mobile, name, created FROM users ORDER BY created DESC LIMIT 6').all(),
      lowStock: prods.filter(p => p.track && p.stock <= (p.low || 0)).map(p => ({ id: p.id, name: p.n, stock: p.stock || 0, low: p.low || 0 })),
      notes: notifications().slice(0, 6)
    };
    if (!finOK(req)) { ['revenue', 'prevRevenue', 'avg', 'refunds'].forEach(k => { out.kpi[k] = null; }); out.series.forEach(x => { x.rev = null; }); out.best.forEach(x => { x.amount = null; }); out.recent.forEach(x => { x.total = null; x.payMode = 'hidden'; x.payStatus = 'hidden'; }); out.moneyHidden = true; }
    if (ownOnly(req)) out.recent = out.recent.filter(x => db.prepare('SELECT 1 FROM order_tasks WHERE order_id=? AND user_id=?').get(x.id, req.admin.id));
    res.json(out);
  });

  R.get('/search', need('dashboard', 'view'), (req, res) => {
    const q = V.squash(req.query.q).toLowerCase(); if (q.length < 2) return res.json({ q, groups: [] });
    const like = '%' + q.replace(/[%_]/g, '') + '%', G = [];
    if (can(req.admin, 'orders', 'view')) G.push({ module: 'Orders', items: db.prepare(`SELECT * FROM orders WHERE (lower(id) LIKE ? OR mobile LIKE ? OR lower(data) LIKE ?)${ownOnly(req) ? ' AND ' + mineSQL : ''}${req.admin.branch ? ' AND branch=' + (+req.admin.branch) : ''} ORDER BY created DESC LIMIT 6`).all(like, like, like, ...(ownOnly(req) ? [req.admin.id] : [])).map(orderOut).map(o => finOK(req) ? o : scrub(o)).map(o => ({ title: `${o.id} · ${o.name}`, sub: `${o.total == null ? '' : '₹' + o.total + ' · '}${STATUS_NAME[o.status] || o.status} · ${when(o.created)}`, link: `#/orders/${o.id}` })) });
    if (can(req.admin, 'customers', 'view')) G.push({ module: 'Customers', items: db.prepare('SELECT * FROM users WHERE lower(name) LIKE ? OR mobile LIKE ? ORDER BY created DESC LIMIT 6').all(like, like).map(u => ({ title: u.name, sub: u.mobile, link: `#/customers/${u.mobile}` })) });
    if (can(req.admin, 'products', 'view')) G.push({ module: 'Products', items: db.prepare('SELECT * FROM products WHERE deleted=0 AND (lower(id) LIKE ? OR lower(data) LIKE ?) LIMIT 6').all(like, like).map(store.productOut).map(p => ({ title: p.n, sub: `${p.cat}${p.active ? '' : ' · hidden'}`, link: `#/products/${p.id}` })) });
    if (can(req.admin, 'quotes', 'view')) G.push({ module: 'Bulk quotes', items: db.prepare('SELECT * FROM quotes WHERE lower(name) LIKE ? OR mobile LIKE ? OR lower(product) LIKE ? ORDER BY created DESC LIMIT 6').all(like, like, like).map(x => ({ title: `${x.name} · ${x.product}`, sub: `${x.mobile} · ${x.qty} pcs`, link: `#/quotes?q=${encodeURIComponent(x.mobile)}` })) });
    if (can(req.admin, 'marketing', 'view')) G.push({ module: 'Coupons', items: db.prepare('SELECT * FROM coupons WHERE lower(code) LIKE ? LIMIT 6').all(like).map(c => ({ title: c.code, sub: J(c.data, {}).desc || '', link: `#/coupons/${c.code}` })) });
    if (can(req.admin, 'pages', 'view')) G.push({ module: 'Pages', items: db.prepare('SELECT * FROM pages WHERE lower(slug) LIKE ? OR lower(data) LIKE ? LIMIT 6').all(like, like).map(p => ({ title: J(p.data, {}).title, sub: '/' + p.slug, link: `#/pages/${p.slug}` })) });
    res.json({ q, groups: G.filter(g => g.items.length) });
  });

  /* ---------- orders ---------- */
  function orderFilter(q, req) {
    const w = [], a = [];
    const st = String(q.status || '');
    if (GROUPS[st]) { w.push(`status IN (${GROUPS[st].map(() => '?').join(',')})`); a.push(...GROUPS[st]); }
    else if (ORDER_STATUSES.includes(st)) { w.push('status=?'); a.push(st); }
    if (['online', 'cod'].includes(q.mode)) { w.push('pay_mode=?'); a.push(q.mode); }
    if (['paid', 'pending', 'cod', 'refunded'].includes(q.pay)) { w.push('pay_status=?'); a.push(q.pay); }
    if (['urgent', 'standard', 'pickup'].includes(q.delivery)) { w.push("json_extract(data,'$.delivery')=?"); a.push(q.delivery); }
    const f = dayStart(q.from), to = dayStart(q.to);
    if (f) { w.push('created >= ?'); a.push(f); } if (to) { w.push('created < ?'); a.push(to + 864e5); }
    if (q.customer) { w.push('mobile=?'); a.push(String(q.customer)); }
    if (q.product) { w.push("data LIKE ?"); a.push(`%"id":"${String(q.product).replace(/[^\w-]/g, '')}"%`); }
    if (q.student === '1') w.push("json_extract(data,'$.student') IS NOT NULL");
    if (q.expiring === '1') { w.push("files_deleted=0 AND created < ? AND status NOT IN ('delivered','cancelled') AND json_array_length(json_extract(data,'$.saved')) > 0"); a.push(now() - (X.KEEP_DAYS_NOW() - 1) * 864e5); }
    const s = V.squash(q.q).toLowerCase();
    if (s) { w.push('(lower(id) LIKE ? OR mobile LIKE ? OR lower(data) LIKE ?)'); a.push(`%${s}%`, `%${s}%`, `%${s}%`); }
    const sort = { created: 'created', total: 'total', status: 'status', id: 'id' }[q.sort] || 'created', dir = q.dir === 'asc' ? 'ASC' : 'DESC';
    if (req && req.admin && ownOnly(req)) { w.push(mineSQL); a.push(req.admin.id); }
    if (req && req.admin && req.admin.branch) { w.push('branch=?'); a.push(req.admin.branch); } else if (q.branch === 'main') w.push('branch IS NULL'); else if (+q.branch) { w.push('branch=?'); a.push(+q.branch); }
    return { where: w.length ? 'WHERE ' + w.join(' AND ') : '', a, order: `ORDER BY ${sort} ${dir}` };
  }
  const orderRow = o => ({ id: o.id, created: o.created, name: o.name, mobile: o.mobile, total: o.total, status: o.status, payMode: o.payMode, payStatus: o.payStatus, delivery: o.delivery, student: o.student ? (o.student.status || 'pending') : '', shipBy: o.shipBy || '', shipName: o.shipName || '', items: (o.items || []).length, qty: (o.items || []).reduce((s, i) => s + (i.n || 1), 0), files: (o.saved || []).length, refunded: refunded(o), eta: o.eta, partner: o.partner });
  /* branch staff only reach their own branch's orders */
  R.use('/orders/:id', (req, res, next) => { if (req.admin && ownOnly(req) && req.params.id !== 'bulk-status' && !db.prepare('SELECT 1 FROM order_tasks WHERE order_id=? AND user_id=?').get(String(req.params.id), req.admin.id)) return bad(res, 404, 'This order is not given to you.', null, 'NOT_FOUND'); next(); });
  R.use('/orders/:id', (req, res, next) => { if (req.admin && req.admin.branch && req.params.id !== 'bulk-status') { const r = db.prepare('SELECT branch FROM orders WHERE id=?').get(String(req.params.id)); if (r && r.branch !== req.admin.branch) return bad(res, 404, 'This order was not found. It may have been removed.', null, 'NOT_FOUND'); } next(); });
  R.get('/orders', need('orders', 'view'), (req, res) => {
    const f = orderFilter(req.query, req), p = paging(req.query);
    const total = db.prepare(`SELECT COUNT(*) n FROM orders ${f.where}`).get(...f.a).n;
    const F = finOK(req), rows = db.prepare(`SELECT * FROM orders ${f.where} ${f.order} LIMIT ? OFFSET ?`).all(...f.a, p.per, p.off).map(orderOut).map(o => F ? o : scrub(o)).map(orderRow);
    const sum = F ? db.prepare(`SELECT COALESCE(SUM(total),0) s FROM orders ${f.where}`).get(...f.a).s : null;
    res.json({ rows, total, page: p.page, per: p.per, sum, moneyHidden: !F });
  });
  R.get('/orders.csv', need('orders', 'export'), (req, res) => {
    const f = orderFilter(req.query, req), ids = String(req.query.ids || '').split(',').filter(Boolean);
    let rows = db.prepare(`SELECT * FROM orders ${f.where} ${f.order} LIMIT 20000`).all(...f.a).map(orderOut);
    if (ids.length) rows = rows.filter(o => ids.includes(o.id));
    if (!finOK(req)) rows = rows.map(scrub);
    log(req, 'orders', 'export', '', `Downloaded ${rows.length} orders as CSV`);
    csv(res, 'orders', ['Order', 'Date', 'Customer', 'Mobile', 'Items', 'Subtotal', 'Offer', 'Coupon', 'GST', 'Delivery fee', 'Total', 'Refunded', 'Payment', 'Payment status', 'Delivery', 'Status', 'Address', 'Delivery person'],
      rows.map(o => [o.id, when(o.created), o.name, o.mobile, (o.items || []).map(i => `${i.name} (${i.opt || ''}) x${i.n}`).join('; '), o.sub, o.disc || 0, o.cdisc || 0, o.gst, o.ship, o.total, refunded(o), o.payMode, o.payStatus, o.delivery, STATUS_NAME[o.status] || o.status,
        o.address ? [o.address.house, o.address.area, o.address.landmark, o.address.pin].filter(Boolean).join(', ') : 'Pickup', o.partner ? `${o.partner.name} ${o.partner.phone}` : '']));
  });
  const getOrder = id => { const r = db.prepare('SELECT * FROM orders WHERE id=?').get(String(id)); if (!r) throw new UserError('This order was not found. It may have been removed.', null, 404, 'NOT_FOUND'); return r; };
  R.get('/orders/:id', need('orders', 'view'), H((req, res) => {
    const r = getOrder(req.params.id), o = orderOut(r), u = db.prepare('SELECT mobile, name, email, created, blocked FROM users WHERE mobile=?').get(r.mobile);
    const n = db.prepare('SELECT COUNT(*) n, COALESCE(SUM(total),0) s FROM orders WHERE mobile=?').get(r.mobile);
    o.refunds = J(r.refunds, []); o.notes = J(r.notes, []); o.refunded = refunded(o); o.cos = { porter: coNames('porterCos'), courier: coNames('courierCos') };
    o.files = (o.saved || []).map(f => Object.assign({}, f, { exists: !r.files_deleted && fs.existsSync(path.join(UPLOADS, r.id, f.file)) }));
    o.edited = Object.fromEntries(Object.entries(o.edited || {}).map(([k, v]) => [k, Object.assign({}, v, { exists: !r.files_deleted && fs.existsSync(path.join(UPLOADS, r.id, v.file)) })]));
    o.km = CAT.studioKm(o.address); o.rzpOrder = r.rzp_order || ''; o.rzpPayment = r.rzp_payment || '';
    const F = finOK(req), canRefund = F && o.payMode === 'online' && o.payStatus !== 'pending' ? o.total - o.refunded : 0;
    if (!photoOK(req)) { o.files = []; o.edited = {}; o.photosHidden = true; if (o.student) o.student.card = ''; }
    if (!F) scrub(o);
    res.json({ order: o, customer: u ? Object.assign(u, { orders: n.n, spent: F ? n.s : null }) : null, statuses: STATUS_NAME, canRefund, rzpOn: RZP().on });
  }));
  const coNames = k => (store.getS('methods', {})[k] || []).map(x => String(x).split('=')[0].trim()).filter(Boolean);
  const coTrack = (co, awb) => { const line = (store.getS('methods', {}).courierCos || []).find(x => String(x).split('=')[0].trim() === co); let u = line && line.includes('=') ? line.slice(line.indexOf('=') + 1).trim() : ''; if (!u) u = store.getS('methods', {}).track || ''; if (!u || !awb) return ''; return u.includes('{no}') ? u.replace('{no}', encodeURIComponent(awb)) : u; };
  function changeStatus(req, r, s, pn, pp, awb, co) {
    const o = orderOut(r), id = r.id, P0 = o.partner || {}, courier = o.shipBy === 'courier', porter = o.shipBy === 'porter';
    if (!ORDER_STATUSES.includes(s) || s === 'pending') throw new UserError('Please choose a status from the list.', 'status');
    if (r.status === 'cancelled' && s !== 'cancelled') throw new UserError(`${id} is cancelled and cannot be moved again. Ask the customer to place a new order.`, 'status');
    if (s === 'cancelled' && !can(req.admin, 'orders', 'manage')) throw new UserError('Your role cannot cancel orders.', 'status', 403, 'FORBIDDEN');
    pn = V.squash(pn); pp = String(pp || '').trim(); co = V.squash(co);
    if (courier && !co && pn) { co = pn; pn = ''; }
    if (!courier) check(V.name(pn, 'delivery person name', true), 'partnerName'); check(V.mobile(pp, 'delivery person mobile', true), 'partnerPhone');
    if (co) { const L = coNames(courier ? 'courierCos' : 'porterCos'); if (co.length > 40 || (L.length && !L.includes(co))) throw new UserError('Please choose the company from the list.', 'partnerCo'); }
    awb = String(awb || '').trim().toUpperCase(); if (awb && !/^[A-Z0-9-]{4,30}$/.test(awb)) throw new UserError('Tracking number should be 4 to 30 letters or digits.', 'awb');
    if (s === 'out' && courier && !co && !(P0.company || P0.name)) throw new UserError(`${id}: please choose the courier company before marking it sent.`, 'partnerCo');
    if (s === 'out' && courier && !awb && !P0.awb) throw new UserError(`${id}: please add the courier tracking number before marking it sent.`, 'awb');
    if (s === 'out' && !courier && o.delivery !== 'pickup' && !pn && !P0.name) throw new UserError(`${id}: please add the delivery person name and mobile before “Out for delivery”.`, 'partnerName');
    if (r.pay_mode === 'online' && r.pay_status === 'pending' && !['cancelled', 'confirmed'].includes(s)) throw new UserError(`${id} is an online order that is not paid yet. You can only cancel it, or mark it confirmed if the money reached you.`, 'status');
    const before = r.status;
    if (before !== s) setStatus(id, s);
    if (s === 'confirmed' && r.pay_mode === 'online' && r.pay_status === 'pending') db.prepare("UPDATE orders SET pay_status='paid' WHERE id=?").run(id);
    if (pn || pp || awb || co) {
      const P = { name: courier ? '' : (pn || P0.name || ''), phone: pp ? V.mobileOf(pp) : P0.phone || '' }, company = co || P0.company || (courier ? P0.name : '') || '';
      if (company) P.company = company; const a = awb || P0.awb; if (a) { P.awb = a; const t = coTrack(company, a); if (t) P.track = t; }
      db.prepare('UPDATE orders SET partner=? WHERE id=?').run(JSON.stringify(P), id);
    }
    if (s === 'cancelled' && before !== 'cancelled') store.stockMove(o.items || [], +1);
    log(req, 'orders', 'status', id, `${STATUS_NAME[before]} → ${STATUS_NAME[s]}${co ? ` · ${co}` : ''}${pn ? ` · delivery: ${pn}` : ''}${awb ? ` · tracking ${awb}` : ''}`);
  }
  R.post('/orders/:id/status', need('orders', 'edit'), H((req, res) => { const b = B(req), r = getOrder(req.params.id); changeStatus(req, r, String(b.status || ''), b.partnerName, b.partnerPhone, b.awb, b.partnerCo); res.json({ ok: true }); }));
  R.post('/orders/bulk-status', need('orders', 'edit'), H((req, res) => {
    const b = B(req), ids = Array.isArray(b.ids) ? b.ids.slice(0, 200).map(String) : [];
    if (!ids.length) throw new UserError('Please tick at least one order.');
    const done = [], failed = [];
    for (const id of ids) { try { const r = getOrder(id); if (req.admin.branch && r.branch !== req.admin.branch) throw new UserError('This order is not in your branch.'); changeStatus(req, r, String(b.status || ''), '', ''); done.push(id); } catch (e) { failed.push({ id, error: e.message }); } }
    res.json({ done, failed });
  }));
  R.post('/orders/:id/note', need('orders', 'edit'), H((req, res) => {
    const r = getOrder(req.params.id), text = longText(B(req).text, 'note', 500, 'text'); if (!text) throw new UserError('Please type the note.', 'text');
    const notes = J(r.notes, []); notes.unshift({ t: now(), by: req.admin.name, text }); db.prepare('UPDATE orders SET notes=? WHERE id=?').run(JSON.stringify(notes.slice(0, 100)), r.id);
    log(req, 'orders', 'note', r.id, 'Added a note'); res.json({ notes });
  }));
  R.post('/orders/:id/refund', need('orders', 'manage'), need('finance', 'view'), H(async (req, res) => {
    const b = B(req), r = getOrder(req.params.id), o = orderOut(r), list = J(r.refunds, []), done = list.reduce((s, x) => s + x.amount, 0);
    if (r.pay_mode !== 'online' || r.pay_status === 'pending') throw new UserError('Only paid online orders can be refunded here. For cash orders, return the cash and add a note.');
    const max = r.total - done; if (max <= 0) throw new UserError('This order is already fully refunded.');
    const amount = int(b.amount, 1, max, `Refund amount (up to ₹${max})`, 'amount'), reason = str(b.reason, 'reason', 3, 200, 'reason');
    const method = b.method === 'razorpay' ? 'razorpay' : 'manual', Z = RZP(); let ref = str(b.ref, 'reference', 0, 80, 'ref', true);
    if (method === 'razorpay') {
      if (!Z.on) throw new UserError('Razorpay keys are not set. Choose “Already refunded another way”.', 'method');
      if (!r.rzp_payment) throw new UserError('No Razorpay payment is linked to this order.', 'method');
      const x = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(r.rzp_payment)}/refund`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Basic ' + Buffer.from(Z.key + ':' + Z.secret).toString('base64') }, body: JSON.stringify({ amount: amount * 100, notes: { order: r.id, reason } }) }).catch(() => null);
      const j = x ? await x.json().catch(() => ({})) : {};
      if (!x || !x.ok || !j.id) throw new UserError(`Razorpay did not accept the refund: ${(j.error && j.error.description) || 'could not reach Razorpay'}. Nothing was refunded.`, 'amount', 502, 'RZP');
      ref = j.id; var rst = j.status || 'pending';
    }
    list.push({ t: now(), amount, reason, method, ref, status: method === 'razorpay' ? rst : 'done', by: req.admin.name });
    db.prepare('UPDATE orders SET refunds=?, pay_status=? WHERE id=?').run(JSON.stringify(list), done + amount >= r.total ? 'refunded' : r.pay_status, r.id);
    log(req, 'orders', 'refund', r.id, `Refunded ₹${amount} (${method === 'razorpay' ? 'Razorpay ' + ref : 'manual'}): ${reason}`);
    if (X.OM) setImmediate(() => X.OM.send(r.id, 'refund', { amount, method, ref, n: list.length }));
    res.json({ refunds: list });
  }));
  /* exam photos and similar: the admin can upload an edited version of the customer's photo, or go back to the original */
  const upEd = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1048576, files: 1 } });
  R.post('/orders/:id/edited/:item', need('orders', 'edit'), need('photos', 'view'), (req, res) => upEd.single('file')(req, res, err => H((req, res) => {
    if (err) throw new UserError(err.code === 'LIMIT_FILE_SIZE' ? 'The edited photo can be up to 20 MB.' : 'Please choose one photo.', 'file', err.code === 'LIMIT_FILE_SIZE' ? 413 : 400);
    const r = getOrder(req.params.id), o = orderOut(r), item = parseInt(req.params.item, 10);
    if (!(item >= 0 && item < (o.items || []).length)) throw new UserError('This item is not in the order.', 'item', 404);
    if (r.files_deleted) throw new UserError('Photos of this order were already deleted after the keep time.', 'file', 409);
    const f = req.file; if (!f) throw new UserError('Please choose the edited photo.', 'file');
    const b = f.buffer, ext = b[0] === 0xff && b[1] === 0xd8 ? 'jpg' : b[0] === 0x89 && b[1] === 0x50 ? 'png' : '';
    if (!ext) throw new UserError('Please upload the edited photo as JPG or PNG.', 'file');
    const dir = path.join(UPLOADS, r.id); fs.mkdirSync(dir, { recursive: true });
    const ed = o.edited || {}, old = ed[item]; if (old && old.file) try { fs.unlinkSync(path.join(dir, path.basename(old.file))); } catch (e) { }
    const file = `edited_item${item + 1}_${Date.now().toString(36)}.${ext}`; fs.writeFileSync(path.join(dir, file), b);
    ed[item] = { file, size: f.size, by: req.admin.name || req.admin.username, at: Date.now() };
    const d = J(r.data, {}); d.edited = ed; db.prepare('UPDATE orders SET data=? WHERE id=?').run(JSON.stringify(d), r.id);
    log(req, 'orders', 'photo', r.id, `Edited photo uploaded for item ${item + 1}`); res.json({ edited: ed });
  })(req, res)));
  R.delete('/orders/:id/edited/:item', need('orders', 'edit'), H((req, res) => {
    const r = getOrder(req.params.id), d = J(r.data, {}), item = String(parseInt(req.params.item, 10)), ed = d.edited || {};
    if (ed[item]) { try { fs.unlinkSync(path.join(UPLOADS, r.id, path.basename(ed[item].file))); } catch (e) { } delete ed[item]; d.edited = ed; db.prepare('UPDATE orders SET data=? WHERE id=?').run(JSON.stringify(d), r.id); log(req, 'orders', 'photo', r.id, `Back to the customer's original photo for item ${+item + 1}`); }
    res.json({ edited: ed });
  }));
  R.post('/orders/:id/student', need('orders', 'edit'), H((req, res) => {
    const r = getOrder(req.params.id), d = J(r.data, {}), st = String(req.body.status || '');
    if (!d.student) throw new UserError('This order does not use the student offer.', null, 404);
    if (!['ok', 'bad', 'pending'].includes(st)) throw new UserError('Please choose verified or not valid.', 'status');
    d.student.status = st; d.student.by = req.admin.name; d.student.at = Date.now(); db.prepare('UPDATE orders SET data=? WHERE id=?').run(JSON.stringify(d), r.id);
    log(req, 'orders', 'student', r.id, st === 'ok' ? 'Student ID verified' : st === 'bad' ? 'Student ID not valid' : 'Student ID check reset'); res.json({ student: d.student });
  }));
  /* ---------- business accounts ---------- */
  const bizRow = r => { const d = J(r.data, {}); const u = db.prepare('SELECT name FROM users WHERE mobile=?').get(r.mobile) || {}; const g = r.grp ? db.prepare("SELECT data FROM masters WHERE type='pricegroup' AND id=?").get(r.grp) : null;
    const st = db.prepare("SELECT COUNT(*) n, COALESCE(SUM(total),0) s, COALESCE(SUM(CASE WHEN pay_mode='credit' AND pay_status='credit' AND status!='cancelled' THEN total ELSE 0 END),0) due FROM orders WHERE mobile=?").get(r.mobile);
    return Object.assign(d, { mobile: r.mobile, name: u.name || '', status: r.status, grp: r.grp, group: g ? J(g.data, {}).name : '', created: r.created, updated: r.updated, orders: st.n, spent: st.s, due: st.due }); };
  R.get('/biz', need('customers', 'view'), (req, res) => { const q = req.query, w = [], a = []; if (q.status) { w.push('status=?'); a.push(String(q.status)); }
    let rows = db.prepare(`SELECT * FROM biz ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY CASE status WHEN 'pending' THEN 0 ELSE 1 END, created DESC LIMIT 500`).all(...a).map(bizRow);
    if (q.q) { const t = String(q.q).toLowerCase(); rows = rows.filter(r => [r.org, r.mobile, r.contact, r.city, r.name].join(' ').toLowerCase().includes(t)); }
    res.json({ rows, total: rows.length, pending: db.prepare("SELECT COUNT(*) n FROM biz WHERE status='pending'").get().n, groups: store.masters('pricegroup', true).map(g => ({ id: g.id, name: g.name, active: g.active })) }); });
  const bizClean = (b, old) => { const sq = v => V.squash(v), o = { org: sq(b.org), type: String(b.type || ''), contact: sq(b.contact), gstin: String(b.gstin || '').trim().toUpperCase(), email: String(b.email || '').trim().toLowerCase(), city: sq(b.city), need: sq(b.need || (old && old.need) || ''), credit: bool(b.credit), limit: int(b.limit || 0, 0, 10000000, 'Pay later limit (₹)', 'limit'), note: str(b.note, 'note', 0, 300, 'note', true) };
    if (o.org.length < 3 || o.org.length > 100) throw new UserError('Please type the full name of the school, college or company.', 'org');
    if (!['School', 'College', 'Coaching class', 'Factory', 'Company / office', 'Hospital / clinic', 'Shop', 'Other'].includes(o.type)) throw new UserError('Please choose the kind of place.', 'type');
    if (o.gstin && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(o.gstin)) throw new UserError('The GST number does not look right (15 letters and digits).', 'gstin');
    if (o.email) check(V.email(o.email), 'email'); if (o.contact.length < 2) throw new UserError('Please type the contact person.', 'contact'); return o; };
  R.post('/biz', need('customers', 'manage'), H((req, res) => {
    const b = B(req), mobile = V.mobileOf(b.mobile); if (!mobile) throw new UserError('Please type a 10 digit mobile number.', 'mobile');
    if (db.prepare('SELECT 1 FROM biz WHERE mobile=?').get(mobile)) throw new UserError('This mobile number already has a business account.', 'mobile', 409);
    const d = bizClean(b), grp = b.grp ? parseInt(b.grp, 10) : null; if (grp && !db.prepare("SELECT 1 FROM masters WHERE type='pricegroup' AND id=?").get(grp)) throw new UserError('Please choose a price group.', 'grp');
    if (!db.prepare('SELECT 1 FROM users WHERE mobile=?').get(mobile)) db.prepare('INSERT INTO users (mobile, name, hash, created) VALUES (?,?,?,?)').run(mobile, d.contact, '!nopw:' + crypto.randomBytes(12).toString('hex'), Date.now());
    db.prepare("INSERT INTO biz (mobile, data, status, grp, created, updated) VALUES (?,?, 'active', ?, ?, ?)").run(mobile, JSON.stringify(d), grp, Date.now(), Date.now());
    log(req, 'customers', 'business', mobile, `Business account made: ${d.org}`); res.json({ ok: true, mobile });
  }));
  R.put('/biz/:mobile', need('customers', 'manage'), H((req, res) => {
    const r = db.prepare('SELECT * FROM biz WHERE mobile=?').get(req.params.mobile); if (!r) throw new UserError('Business account not found.', null, 404);
    const b = B(req), d = bizClean(b, J(r.data, {})), st = ['pending', 'active', 'rejected', 'blocked'].includes(b.status) ? b.status : r.status, grp = b.grp ? parseInt(b.grp, 10) : null;
    if (st === 'active' && !grp) throw new UserError('Choose a price group before approving.', 'grp'); if (grp && !db.prepare("SELECT 1 FROM masters WHERE type='pricegroup' AND id=?").get(grp)) throw new UserError('Please choose a price group.', 'grp');
    db.prepare('UPDATE biz SET data=?, status=?, grp=?, updated=? WHERE mobile=?').run(JSON.stringify(Object.assign(J(r.data, {}), d)), st, grp, Date.now(), r.mobile);
    log(req, 'customers', 'business', r.mobile, `${d.org}: ${st}${grp ? '' : ''}${d.credit ? ` · pay later up to ₹${d.limit}` : ''}`); res.json({ ok: true });
  }));
  /* price groups */
  const grpClean = b => { const name = str(b.name, 'group name', 2, 40, 'name'), pct = {}, slabs = [];
    Object.entries(b.pct || {}).forEach(([c, v]) => { const n = +v; if (!CAT.P.some(p => p.cat === c)) return; if (!(n >= 0 && n <= 90)) throw new UserError(`${c}: discount must be 0 to 90%.`, 'pct'); if (n) pct[c] = Math.round(n * 10) / 10; });
    (Array.isArray(b.slabs) ? b.slabs : []).forEach((x, k) => { const p = CAT.product(x.id); if (!p) throw new UserError(`Row ${k + 1}: please choose a product.`, 'slabs'); const qi = parseInt(x.qi, 10); if (!(qi >= 0 && qi < p.q.length)) throw new UserError(`Row ${k + 1}: please choose the option.`, 'slabs');
      const min = parseInt(x.min, 10), price = +x.price; if (!(min >= 1 && min <= 100000)) throw new UserError(`Row ${k + 1}: “from quantity” must be 1 or more.`, 'slabs'); if (!(price > 0 && price <= 1000000)) throw new UserError(`Row ${k + 1}: please type the price.`, 'slabs');
      if (slabs.some(s => s.id === p.id && s.qi === qi && s.min === min)) throw new UserError(`Row ${k + 1}: the same product, option and quantity is listed twice.`, 'slabs'); slabs.push({ id: p.id, qi, min, price: Math.round(price * 100) / 100 }); });
    if (slabs.length > 300) throw new UserError('Please keep to 300 price rows per group.', 'slabs'); return { name, pct, slabs, note: str(b.note, 'note', 0, 200, 'note', true) }; };
  R.get('/price-groups', need('customers', 'view'), (req, res) => res.json({ rows: store.masters('pricegroup', true).map(g => Object.assign(g, { members: db.prepare('SELECT COUNT(*) n FROM biz WHERE grp=?').get(g.id).n })), products: CAT.P.map(p => ({ id: p.id, n: p.n, cat: p.cat, sqft: !!p.sqft, q: p.q.map(t => t[2] || `${t[0]} ${p.u}`), price: p.q.map(t => t[1]) })), cats: [...new Set(CAT.P.map(p => p.cat))] }));
  R.post('/price-groups', need('customers', 'manage'), H((req, res) => { const d = grpClean(B(req)), sort = db.prepare("SELECT COALESCE(MAX(sort),0)+1 m FROM masters WHERE type='pricegroup'").get().m; const r = db.prepare("INSERT INTO masters (type, data, sort, active) VALUES ('pricegroup', ?, ?, 1)").run(JSON.stringify(d), sort); changed(); log(req, 'customers', 'pricegroup', r.lastInsertRowid, `Price group made: ${d.name}`); res.json({ id: r.lastInsertRowid }); }));
  R.put('/price-groups/:id', need('customers', 'manage'), H((req, res) => { const r = db.prepare("SELECT * FROM masters WHERE type='pricegroup' AND id=?").get(req.params.id); if (!r) throw new UserError('Price group not found.', null, 404); const b = B(req), d = grpClean(b); db.prepare('UPDATE masters SET data=?, active=? WHERE id=?').run(JSON.stringify(d), b.active === false ? 0 : 1, r.id); changed(); log(req, 'customers', 'pricegroup', r.id, `Price group changed: ${d.name}`); res.json({ ok: true }); }));
  R.delete('/price-groups/:id', need('customers', 'manage'), H((req, res) => { const n = db.prepare('SELECT COUNT(*) n FROM biz WHERE grp=?').get(req.params.id).n; if (n) throw new UserError(`${n} business account${n > 1 ? 's use' : ' uses'} this group. Move them to another group first.`, null, 409); db.prepare("DELETE FROM masters WHERE type='pricegroup' AND id=?").run(req.params.id); changed(); log(req, 'customers', 'pricegroup', req.params.id, 'Price group deleted'); res.json({ ok: true }); }));
  /* pay later orders: mark the money as received */
  R.post('/orders/:id/credit-paid', need('orders', 'edit'), H((req, res) => { const r = getOrder(req.params.id); if (r.pay_mode !== 'credit' || r.pay_status !== 'credit') throw new UserError('This order is not waiting for a pay-later payment.', null, 409); db.prepare("UPDATE orders SET pay_status='paid' WHERE id=?").run(r.id); log(req, 'orders', 'paid', r.id, `Pay later money received: ₹${r.total}`); res.json({ ok: true }); }));
  /* welcome offer for a customer's first order */
  R.get('/welcome-offer', need('marketing', 'view'), (req, res) => {
    const mon = new Date(); mon.setDate(1); mon.setHours(0, 0, 0, 0);
    const L = db.prepare("SELECT data FROM orders WHERE created>=? AND status!='cancelled' AND json_extract(data,'$.welcome')=1").all(mon.getTime()).map(r => J(r.data, {}));
    const signups = db.prepare('SELECT COUNT(*) n FROM users WHERE created>=?').get(mon.getTime());
    res.json({ offer: store.getS('welcome', {}), month: { orders: L.length, discount: L.reduce((s, d) => s + (+d.wdisc || 0), 0), signups: signups ? signups.n : 0 } });
  });
  R.put('/welcome-offer', need('marketing', 'edit'), H((req, res) => {
    const b = B(req), pct = Math.round(+b.pct), max = Math.round(+b.max || 0), min = Math.round(+b.min || 0);
    if (!(pct >= 1 && pct <= 50)) return bad(res, 400, 'Please type a discount from 1% to 50%.', 'pct');
    if (!(max >= 0 && max <= 100000)) return bad(res, 400, 'Please type the most discount from 0 to 100000.', 'max');
    if (!(min >= 0 && min <= 100000)) return bad(res, 400, 'Please type the smallest order from 0 to 100000.', 'min');
    const next = { on: b.on === true, pct, max, min, withCoupon: b.withCoupon === true, label: String(b.label || '').replace(/[<>]/g, '').trim().slice(0, 60) };
    store.setS('welcome', next); changed(); log(req, 'marketing', 'edit', 'welcome-offer', `Welcome offer ${next.on ? 'on' : 'off'} · ${pct}%${max ? ' up to ₹' + max : ''}`); res.json({ offer: next });
  }));
  R.get('/student-offer', need('marketing', 'view'), (req, res) => res.json({ offer: Object.assign({}, store.getS('student', {})), products: CAT.P.map(p => ({ id: p.id, n: p.n, cat: p.cat })), cats: [...new Set(CAT.P.map(p => p.cat))] }));
  R.put('/student-offer', need('marketing', 'edit'), H((req, res) => {
    const old = store.getS('student', {}), next = Object.assign({}, old, SET.student(B(req), old)); store.setS('student', next); changed();
    log(req, 'marketing', 'edit', 'student-offer', `Student offer ${next.on ? 'on' : 'off'} · ${next.pct}%${next.max ? ' up to ₹' + next.max : ''}`); res.json({ ok: true });
  }));
  R.get('/student-offer/stats', need('marketing', 'view'), H((req, res) => {
    const m = new Date(); m.setDate(1); m.setHours(0, 0, 0, 0);
    const rows = db.prepare("SELECT id, created, status, total, data FROM orders WHERE json_extract(data,'$.student') IS NOT NULL ORDER BY created DESC LIMIT 200").all().map(r => { const d = J(r.data, {}); return { id: r.id, created: r.created, status: r.status, total: r.total, sdisc: d.sdisc || 0, name: d.student.name, school: d.student.school, cls: d.student.cls, check: d.student.status || 'pending' }; });
    const mon = rows.filter(x => x.created >= m.getTime() && x.status !== 'cancelled');
    res.json({ month: { orders: mon.length, discount: mon.reduce((s, x) => s + x.sdisc, 0) }, pending: rows.filter(x => x.check === 'pending' && x.status !== 'cancelled').length, rows: rows.slice(0, 50) });
  }));
  R.get('/orders/:id/file/:name', need('orders', 'view'), need('photos', 'view'), (req, res) => {
    const p = path.join(UPLOADS, path.basename(req.params.id), path.basename(req.params.name));
    if (!fs.existsSync(p)) return bad(res, 404, 'This photo is not available any more. Photos are deleted after the keep time.', null, 'NOT_FOUND');
    log(req, 'orders', 'download', req.params.id, req.params.name); res.download(p);
  });

  /* ---------- customers ---------- */
  function custFilter(q) {
    const w = [], a = [], s = V.squash(q.q).toLowerCase();
    if (s) { w.push('(lower(u.name) LIKE ? OR u.mobile LIKE ?)'); a.push(`%${s}%`, `%${s}%`); }
    if (q.status === 'blocked') w.push('u.blocked=1'); if (q.status === 'active') w.push('u.blocked=0');
    if (q.has === 'yes') w.push('n > 0'); if (q.has === 'no') w.push('n = 0');
    const f = dayStart(q.from), to = dayStart(q.to); if (f) { w.push('u.created >= ?'); a.push(f); } if (to) { w.push('u.created < ?'); a.push(to + 864e5); }
    const sort = { name: 'u.name', created: 'u.created', orders: 'n', spent: 's', last: 'last' }[q.sort] || 'u.created', dir = q.dir === 'asc' ? 'ASC' : 'DESC';
    return { sql: `SELECT * FROM (SELECT u.mobile, u.name, u.created, u.blocked, u.note, u.last_login, COUNT(o.id) n, COALESCE(SUM(CASE WHEN o.status NOT IN ('cancelled','pending') THEN o.total ELSE 0 END),0) s, MAX(o.created) last FROM users u LEFT JOIN orders o ON o.mobile=u.mobile GROUP BY u.mobile) u ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY ${sort} ${dir}`, a };
  }
  R.get('/customers', need('customers', 'view'), (req, res) => {
    const f = custFilter(req.query), p = paging(req.query);
    const total = db.prepare(`SELECT COUNT(*) c FROM (${f.sql})`).get(...f.a).c;
    res.json({ rows: db.prepare(`${f.sql} LIMIT ? OFFSET ?`).all(...f.a, p.per, p.off).map(r => Object.assign(r, { blocked: !!r.blocked })), total, page: p.page, per: p.per });
  });
  R.get('/customers.csv', need('customers', 'export'), (req, res) => {
    const f = custFilter(req.query), ids = String(req.query.ids || '').split(',').filter(Boolean);
    let rows = db.prepare(f.sql).all(...f.a); if (ids.length) rows = rows.filter(r => ids.includes(r.mobile));
    log(req, 'customers', 'export', '', `Downloaded ${rows.length} customers as CSV`);
    csv(res, 'customers', ['Name', 'Mobile', 'Joined', 'Orders', 'Spent', 'Last order', 'Status', 'Note'], rows.map(r => [r.name, r.mobile, when(r.created), r.n, r.s, when(r.last), r.blocked ? 'Blocked' : 'Active', r.note || '']));
  });
  const getCust = m => { const u = db.prepare('SELECT * FROM users WHERE mobile=?').get(String(m)); if (!u) throw new UserError('This customer was not found.', null, 404, 'NOT_FOUND'); return u; };
  R.get('/customers/:mobile', need('customers', 'view'), H((req, res) => {
    const u = getCust(req.params.mobile), orders = db.prepare('SELECT * FROM orders WHERE mobile=? ORDER BY created DESC').all(u.mobile).map(orderOut).map(orderRow);
    res.json({ customer: { mobile: u.mobile, name: u.name, email: u.email || '', verified: !!u.verified, created: u.created, blocked: !!u.blocked, note: u.note || '', last_login: u.last_login, sessions: db.prepare('SELECT COUNT(*) n FROM sessions WHERE mobile=?').get(u.mobile).n },
      addresses: db.prepare('SELECT * FROM addresses WHERE mobile=? ORDER BY created DESC').all(u.mobile).map(r => Object.assign(J(r.data, {}), { id: r.id })), orders,
      stats: { orders: orders.length, spent: orders.filter(o => !['cancelled', 'pending'].includes(o.status)).reduce((s, o) => s + o.total, 0), cancelled: orders.filter(o => o.status === 'cancelled').length } });
  }));
  R.put('/customers/:mobile', need('customers', 'edit'), H((req, res) => {
    const u = getCust(req.params.mobile), b = B(req); check(V.name(b.name), 'name'); const note = str(b.note, 'note', 0, 300, 'note', true);
    db.prepare('UPDATE users SET name=?, note=? WHERE mobile=?').run(V.squash(b.name), note, u.mobile);
    log(req, 'customers', 'edit', u.mobile, `Name: ${u.name} → ${V.squash(b.name)}${note !== (u.note || '') ? ' · note changed' : ''}`); res.json({ ok: true });
  }));
  const setBlock = (req, m, on) => { const u = getCust(m); db.prepare('UPDATE users SET blocked=? WHERE mobile=?').run(on ? 1 : 0, u.mobile); if (on) db.prepare('DELETE FROM sessions WHERE mobile=?').run(u.mobile); log(req, 'customers', on ? 'block' : 'unblock', u.mobile, `${on ? 'Blocked' : 'Unblocked'} ${u.name}`); };
  R.post('/customers/:mobile/block', need('customers', 'manage'), H((req, res) => { setBlock(req, req.params.mobile, bool(B(req).blocked)); res.json({ ok: true }); }));
  R.post('/customers/:mobile/logout', need('customers', 'manage'), H((req, res) => { const u = getCust(req.params.mobile), n = db.prepare('DELETE FROM sessions WHERE mobile=?').run(u.mobile).changes; log(req, 'customers', 'signout', u.mobile, `Signed out of ${n} device(s)`); res.json({ ok: true, n }); }));
  R.post('/customers/bulk', need('customers', 'manage'), H((req, res) => {
    const b = B(req), ids = Array.isArray(b.ids) ? b.ids.slice(0, 500).map(String) : []; if (!ids.length) throw new UserError('Please tick at least one customer.');
    if (!['block', 'unblock'].includes(b.action)) throw new UserError('Please choose an action.');
    const done = [], failed = []; ids.forEach(m => { try { setBlock(req, m, b.action === 'block'); done.push(m); } catch (e) { failed.push({ id: m, error: e.message }); } }); res.json({ done, failed });
  }));
  R.delete('/customers/:mobile', need('customers', 'delete'), H((req, res) => {
    const u = getCust(req.params.mobile), n = db.prepare('SELECT COUNT(*) n FROM orders WHERE mobile=?').get(u.mobile).n;
    if (n) throw new UserError(`${u.name} has ${n} order${n > 1 ? 's' : ''}, so the account is kept for your records. You can block it instead.`, null, 409, 'IN_USE');
    ['sessions', 'addresses'].forEach(t => db.prepare(`DELETE FROM ${t} WHERE mobile=?`).run(u.mobile)); db.prepare('DELETE FROM users WHERE mobile=?').run(u.mobile);
    log(req, 'customers', 'delete', u.mobile, `Deleted ${u.name}`); res.json({ ok: true });
  }));

  /* ---------- products ---------- */
  const units = () => store.masters('unit', true).map(m => m.name), brands = () => store.masters('brand', true).map(m => m.name);
  const catRows = () => db.prepare('SELECT * FROM categories ORDER BY sort, id').all();
  function cleanProduct(b, isNew, old) {
    const d = {};
    const id = isNew ? String(b.id || '').trim().toLowerCase() : old.id;
    if (isNew) { if (!/^[a-z0-9][a-z0-9-]{1,29}$/.test(id)) throw new UserError('The product code must be 2–30 small letters, numbers or hyphens, like “photo-book”.', 'id'); if (db.prepare('SELECT 1 FROM products WHERE id=?').get(id)) throw new UserError('A product with this code already exists (it may be deleted). Please use another code.', 'id'); }
    d.n = str(b.n, 'product name', 2, 80, 'n');
    const cats = catRows(), top = cats.find(c => !c.parent_id && c.name === b.cat); if (!top) throw new UserError('Please choose a category.', 'cat'); d.cat = top.name;
    d.sub = b.sub ? (cats.find(c => c.parent_id === top.id && c.name === b.sub) || { name: '' }).name : ''; if (b.sub && !d.sub) throw new UserError('This sub-category is not under the chosen category.', 'sub');
    d.d = str(b.d, 'description', 10, 400, 'd');
    d.about = (Array.isArray(b.about) ? b.about : String(b.about || '').split('\n')).map(x => V.squash(x)).filter(Boolean);
    if (d.about.length > 8) throw new UserError('Please keep “About this item” to 8 lines or fewer.', 'about'); d.about.forEach(x => { if (x.length > 160) throw new UserError('Each “About this item” line must be under 160 characters.', 'about'); if (/[<>{}]/.test(x)) throw new UserError('“About this item” cannot have < > { } characters.', 'about'); });
    d.tag = str(b.tag, 'badge', 0, 24, 'tag', true); d.bg = color(b.bg || '#e7e8ec', 'bg');
    d.ic = ART_KEYS.includes(b.ic) ? b.ic : 'photo';
    d.u = units().includes(b.u) ? b.u : (() => { throw new UserError('Please choose a unit.', 'u'); })();
    d.brand = b.brand ? (brands().includes(b.brand) ? b.brand : (() => { throw new UserError('Please choose a brand from the list.', 'brand'); })()) : '';
    d.hsn = String(b.hsn || '').trim(); if (d.hsn && !/^\d{4,8}$/.test(d.hsn)) throw new UserError('HSN code must be 4 to 8 digits.', 'hsn');
    /* GST: empty = the shop rate; clothes can have a higher rate above a price per piece */
    const RATES = [0, 3, 5, 18, 40], rt = (v, f, lab) => { if (v === '' || v == null) return undefined; const n = +v; if (!RATES.includes(n)) throw new UserError(lab + ' must be 0, 3, 5, 18 or 40 percent.', f); return n; };
    d.gst = rt(b.gst, 'gst', 'GST rate'); d.gstHi = d.gst == null ? undefined : rt(b.gstHi, 'gstHi', 'Higher GST rate');
    if (d.gstHi != null) { if (d.gstHi <= d.gst) throw new UserError('The higher rate must be more than the GST rate.', 'gstHi'); d.gstLim = int(b.gstLim === '' || b.gstLim == null ? 2500 : b.gstLim, 1, 1000000, 'Price limit per piece', 'gstLim'); } else d.gstLim = undefined;
    d.days = int(b.days === '' || b.days == null ? 1 : b.days, 1, 30, 'Delivery time (days)', 'days');
    d.fin = isNew ? false : !!(old.data && old.data.fin);
    if (!d.fin) {
      const q = Array.isArray(b.q) ? b.q : []; if (!q.length) throw new UserError('Please add at least one price option.', 'q'); if (q.length > 12) throw new UserError('Please keep to 12 price options or fewer.', 'q');
      d.q = q.map((r, i) => { const qty = int(r[0], 1, 100000, `Option ${i + 1}: quantity`), price = int(r[1], 1, 1000000, `Option ${i + 1}: price`), lab = str(r[2], `option ${i + 1} label`, 0, 40, 'q', true); return lab ? [qty, price, lab] : [qty, price]; });
      const keys = d.q.map(r => r.join('|')); if (new Set(keys).size !== keys.length) throw new UserError('Two price options are the same. Please change or remove one.', 'q');
    }
    /* who sees the product: everyone, or only chosen business price groups */
    d.vis = b.vis === 'groups' ? 'groups' : 'all'; d.groups = d.vis === 'groups' ? (Array.isArray(b.groups) ? b.groups : []).map(x => parseInt(x, 10)).filter(x => db.prepare("SELECT 1 FROM masters WHERE type='pricegroup' AND id=?").get(x)) : [];
    if (d.vis === 'groups' && !d.groups.length) throw new UserError('Choose at least one business price group that can see this product, or show it to everyone.', 'groups');
    /* sold by size: options are materials and their price is per sq ft */
    d.sqft = !d.fin && bool(b.sqft);
    if (d.sqft) { d.sq = { min: int(b.sqMin || 0, 0, 100000, 'Minimum charge (₹)', 'sqMin'), eyelet: int(b.sqEyelet || 0, 0, 10000, 'Eyelets charge (₹)', 'sqEyelet'), design: int(b.sqDesign || 0, 0, 100000, '“Design by us” charge (₹)', 'sqDesign'), maxW: int(b.sqMaxW || 10, 1, 100, 'Largest shorter side (ft)', 'sqMaxW'), maxH: int(b.sqMaxH || 50, 1, 500, 'Largest longer side (ft)', 'sqMaxH') };
      if (d.sq.maxH < d.sq.maxW) throw new UserError('The longest side must be at least the shorter side.', 'sqMaxH'); d.q.forEach((r, i) => { if (!r[2]) throw new UserError(`Option ${i + 1}: please type the material name (like Star flex).`, 'q'); }); } else delete d.sq;
    /* photo album: options are sizes; the price includes the first sheets, extra sheets, cover, paper and gift box cost more */
    d.alb = !d.fin && !d.sqft && bool(b.alb);
    if (d.alb) {
      const A0 = (b.al && typeof b.al === 'object' ? b.al : (old && old.data && old.data.al)) || {}, pick = (k, ak) => b[k] == null || b[k] === '' ? A0[ak] : b[k];
      const lines = (v, f, lab) => { const L = (Array.isArray(v) ? v.map(x => Array.isArray(x) ? (+x[1] ? x[0] + ' = ' + x[1] : x[0]) : x) : String(v || '').split('\n')).map(x => V.squash(x)).filter(Boolean); if (!L.length) throw new UserError(`Please add at least one ${lab}.`, f); if (L.length > 8) throw new UserError(`Please keep to 8 ${lab}s or fewer.`, f);
        return L.map((x, i) => { const m = /^(.{1,40}?)\s*(?:=\s*\+?\s*₹?\s*(\d{1,6}))?$/.exec(x); if (!m || /[<>{}=]/.test(m[1])) throw new UserError(`${lab} line ${i + 1}: write it like “Leather = 700” (name, then = and the extra price, or just the name for no extra price).`, f); return [m[1].trim(), +(m[2] || 0)]; }); };
      const min = int(pick('albMin', 'min'), 1, 200, 'Sheets in the price', 'albMin'), max = int(pick('albMax', 'max'), 1, 200, 'Most sheets', 'albMax'), step = int(pick('albStep', 'step') || 1, 1, 50, 'Sheets go up by', 'albStep');
      if (max < min) throw new UserError('“Most sheets” must be at least the sheets in the price.', 'albMax');
      const per = String([].concat(pick('albPer', 'per') == null ? '' : pick('albPer', 'per')).join(',')).split(/[,\s]+/).filter(Boolean).map((x, i) => int(x, 0, 100000, `Extra sheet price ${i + 1}`, 'albPer'));
      if (!per.length) throw new UserError('Please type the price of one extra sheet (one number, or one for each size, with commas).', 'albPer');
      if (per.length > 1 && per.length !== d.q.length) throw new UserError(`Please type one extra sheet price for each of the ${d.q.length} sizes, or just one number for all.`, 'albPer');
      d.q.forEach((r, i) => { if (!r[2]) throw new UserError(`Option ${i + 1}: please type the size (like 12×36 in).`, 'q'); if (r[0] !== 1) throw new UserError(`Option ${i + 1}: the quantity of an album option must be 1.`, 'q'); });
      d.al = { min, max, step, per, covers: lines(pick('albCovers', 'covers'), 'albCovers', 'cover'), papers: lines(pick('albPapers', 'papers'), 'albPapers', 'paper'), box: int(pick('albBox', 'box') || 0, 0, 100000, 'Gift box price', 'albBox'), own: int(pick('albOwn', 'own') || 0, 0, 100000, '“Ready pages” discount', 'albOwn') };
    } else delete d.al;
    d.images = (Array.isArray(b.images) ? b.images : []).map(x => imgUrl(x, 'images')); if (d.images.length > 8) throw new UserError('Up to 8 photos per product.', 'images');
    { const od = old && old.data || {}; if (Array.isArray(od.oimg) && JSON.stringify(od.images || []) === JSON.stringify(d.images)) d.oimg = od.oimg; else delete d.oimg; }
    d.featured = bool(b.featured); d.popular = bool(b.popular); d.urgent = bool(b.urgent); d.fast = bool(b.fast);
    if (d.featured) { d.qsLabel = str(b.qsLabel, 'short name for “Start here”', 2, 24, 'qsLabel'); d.blurb = str(b.blurb, 'one-line pitch', 10, 120, 'blurb'); } else { d.qsLabel = str(b.qsLabel, 'short name', 0, 24, 'qsLabel', true); d.blurb = str(b.blurb, 'one-line pitch', 0, 120, 'blurb', true); }
    d.track = bool(b.track); d.low = d.track ? int(b.low === '' || b.low == null ? 0 : b.low, 0, 100000, 'Low stock alert level', 'low') : 0;
    const stock = d.track ? int(b.stock === '' || b.stock == null ? 0 : b.stock, 0, 1000000, 'Stock', 'stock') : null;
    const sort = int(b.sort === '' || b.sort == null ? 0 : b.sort, 0, 9999, 'Sort order', 'sort'), active = b.active === undefined ? true : bool(b.active);
    if (d.featured) { const n = db.prepare("SELECT COUNT(*) n FROM products WHERE deleted=0 AND id<>? AND json_extract(data,'$.featured')=1").get(id).n; if (n >= 4) throw new UserError('“Start here” on the home page shows 4 products. Please untick another featured product first.', 'featured'); }
    return { id, d, stock, sort, active };
  }
  const prodRow = p => { const from = p.fin ? Math.min(...Object.values(CAT.PR).map(r => r[0])) : Math.min(...(p.q || [[0, 0]]).map(r => r[1])); return { id: p.id, n: p.n, cat: p.cat, sub: p.sub || '', from, active: p.active, featured: !!p.featured, popular: !!p.popular, track: !!p.track, stock: p.stock, low: p.low || 0, image: (p.images || [])[0] || '', ic: p.ic, bg: p.bg, sort: p.sort, special: SPECIAL[p.id] || '', options: p.fin ? Object.keys(CAT.PR).length : (p.q || []).length, updated: p.updated }; };
  function prodList(q) {
    let L = db.prepare('SELECT * FROM products WHERE deleted=0 ORDER BY sort, id').all().map(store.productOut);
    const s = V.squash(q.q).toLowerCase(); if (s) L = L.filter(p => (p.id + ' ' + p.n + ' ' + p.cat + ' ' + (p.d || '')).toLowerCase().includes(s));
    if (q.cat) L = L.filter(p => p.cat === q.cat);
    if (q.status === 'active') L = L.filter(p => p.active); if (q.status === 'hidden') L = L.filter(p => !p.active);
    if (q.status === 'low') L = L.filter(p => p.track && p.stock <= (p.low || 0)); if (q.status === 'oos') L = L.filter(p => p.track && !(p.stock > 0));
    if (q.featured === '1') L = L.filter(p => p.featured); if (q.popular === '1') L = L.filter(p => p.popular);
    const k = q.sort, dir = q.dir === 'desc' ? -1 : 1;
    if (k === 'name') L.sort((a, b) => a.n.localeCompare(b.n) * dir); if (k === 'stock') L.sort((a, b) => ((a.stock == null ? 1e9 : a.stock) - (b.stock == null ? 1e9 : b.stock)) * dir);
    if (k === 'price') L.sort((a, b) => (prodRow(a).from - prodRow(b).from) * dir); if (k === 'updated') L.sort((a, b) => (a.updated - b.updated) * dir);
    return L;
  }
  /* ---------- prices by Excel: download the price list, change prices, upload it back ---------- */
  const ExcelJS = require('exceljs');
  R.get('/products/prices.xlsx', need('products', 'view'), H(async (req, res) => {
    const wb = new ExcelJS.Workbook(); wb.creator = 'MYPRINTINGO admin';
    const hd = (ws, cols) => { ws.columns = cols; const r = ws.getRow(1); r.font = { name: 'Arial', bold: true, color: { argb: 'FFFFFFFF' } }; r.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF13294B' } }; r.height = 22; ws.views = [{ state: 'frozen', ySplit: 1 }]; };
    const yel = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF4CC' } };
    const ws = wb.addWorksheet('Prices');
    hd(ws, [{ header: 'Product ID', key: 'id', width: 20 }, { header: 'Product name', key: 'n', width: 36 }, { header: 'Category', key: 'cat', width: 22 }, { header: 'Option no', key: 'o', width: 10 }, { header: 'Quantity', key: 'qty', width: 10 }, { header: 'Option label', key: 'l', width: 28 }, { header: 'Price (₹)', key: 'p', width: 12 }, { header: 'On website', key: 'on', width: 12 }]);
    db.prepare('SELECT * FROM products WHERE deleted=0 ORDER BY sort, id').all().map(store.productOut).filter(p => !p.fin).forEach(p => (p.q || []).forEach((q, i) => {
      const row = ws.addRow({ id: p.id, n: p.n, cat: p.cat, o: i + 1, qty: q[0], l: q[2] || '', p: q[1], on: p.active ? 'Yes' : 'No' });
      ['qty', 'l', 'p'].forEach(k => { row.getCell(k).fill = yel; }); row.font = { name: 'Arial', size: 10 }; row.getCell('p').numFmt = '#,##0';
    }));
    /* photo albums: everything that changes the album price, one row each */
    const aw = wb.addWorksheet('Album options');
    hd(aw, [{ header: 'Product ID', key: 'id', width: 18 }, { header: 'Product name', key: 'n', width: 22 }, { header: 'Setting', key: 's', width: 24 }, { header: 'No', key: 'o', width: 6 }, { header: 'Name', key: 'nm', width: 30 }, { header: 'Price (₹)', key: 'p', width: 12 }, { header: 'What it means', key: 'h', width: 60 }]);
    db.prepare('SELECT * FROM products WHERE deleted=0 ORDER BY sort, id').all().map(store.productOut).filter(p => p.alb && p.al).forEach(p => { const A = p.al, per = [].concat(A.per == null ? [] : A.per);
      const add = (st, o, nm, pr, h, nameEdit) => { const r = aw.addRow({ id: p.id, n: p.n, s: st, o, nm, p: pr, h }); r.font = { name: 'Arial', size: 10 }; r.getCell('p').fill = yel; if (nameEdit) r.getCell('nm').fill = yel; r.getCell('p').numFmt = '#,##0'; };
      add('Sheets in the size price', 1, '', A.min, 'The size price (Prices sheet) includes this many sheets. 1 sheet = 2 pages.');
      add('Most sheets', 1, '', A.max, 'The most sheets a customer can choose.');
      add('Sheets go up by', 1, '', A.step, 'Steps in the sheets list, like 5 → 20, 25, 30…');
      (per.length > 1 ? p.q.map((q, i) => [q[2] || 'Size ' + (i + 1), per[i] != null ? per[i] : per[per.length - 1]]) : [['All sizes', per[0] || 0]]).forEach(([nm, pr], i) => add('Extra sheet price', i + 1, nm, pr, 'Price of one more sheet above the sheets in the size price.'));
      (A.covers || []).forEach((c, i) => add('Cover', i + 1, c[0], c[1], 'Extra price for this cover (0 = included).', true));
      (A.papers || []).forEach((c, i) => add('Paper', i + 1, c[0], c[1], 'Extra price for this paper (0 = included).', true));
      add('Gift box and bag', 1, '', A.box || 0, '0 = not offered.');
      add('Ready pages discount', 1, '', A.own || 0, 'Less when the customer sends ready designed pages.');
    });
    const ps = wb.addWorksheet('Print sizes');
    hd(ps, [{ header: 'Size', key: 's', width: 10 }, { header: 'Print price (₹)', key: 'print', width: 16 }, { header: 'Glass frame price (₹)', key: 'glass', width: 20 }, { header: 'Lamination extra (₹)', key: 'lam', width: 20 }]);
    store.masters('printsize', true).forEach(m => { const r = ps.addRow({ s: m.size, print: +m.print, glass: +m.glass, lam: +m.lam }); ['print', 'glass', 'lam'].forEach(k => r.getCell(k).fill = yel); r.font = { name: 'Arial', size: 10 }; });
    const al = wb.addWorksheet('All products (info)');
    hd(al, [{ header: 'Product ID', key: 'id', width: 20 }, { header: 'Product name', key: 'n', width: 36 }, { header: 'Category', key: 'cat', width: 22 }, { header: 'Sub-category', key: 'sub', width: 18 }, { header: 'Description', key: 'd', width: 60 }, { header: 'Unit', key: 'u', width: 10 }, { header: 'Options', key: 'opts', width: 10 }, { header: 'Lowest price (₹)', key: 'lo', width: 16 }, { header: 'Photos', key: 'img', width: 40 }, { header: 'On website', key: 'on', width: 12 }]);
    db.prepare('SELECT * FROM products WHERE deleted=0 ORDER BY sort, id').all().map(store.productOut).forEach(p => { const pr = (p.q || []).map(q => +q[1]).filter(n => n > 0); const r = al.addRow({ id: p.id, n: p.n, cat: p.cat, sub: p.sub || '', d: p.d || '', u: p.u || 'pcs', opts: p.fin ? 'Print sizes' : (p.q || []).length, lo: pr.length ? Math.min(...pr) : '', img: (p.images || []).join(', '), on: p.active ? 'Yes' : 'No' }); r.font = { name: 'Arial', size: 10 }; r.alignment = { vertical: 'top', wrapText: true }; });
    const hw = wb.addWorksheet('How to use'); hw.getColumn(1).width = 110;
    ['How to change prices with this file', '', '1. Change only the yellow cells: Price, and if you want, Quantity and Option label.', '2. Do not change Product ID or Option no. They tell the website which price to change.', '3. Prices are in rupees, before GST, whole numbers only.', '4. To add a new option or product, use the product page in the admin panel. Photo albums: change their extras (sheets, covers, papers, gift box) in the yellow cells of the “Album options” sheet. To add a new cover or paper, use the product page.', '5. Save the file, then in the admin panel go to Products → Upload prices (Excel). Or put it in the 03-price-excel folder on the server named prices.xlsx: it goes live within a minute and the result is written in RESULT.txt there.', '   The sheet “All products (info)” is only for reading; changes there are not saved.', '6. You will see every change before it is saved. Nothing changes until you press “Save these changes”.', '', 'Print sizes sheet: prices for Photo printing (all sizes).'].forEach((t, i) => { const c = hw.getCell(i + 1, 1); c.value = t; c.font = { name: 'Arial', size: i ? 11 : 14, bold: !i, color: { argb: i ? 'FF333333' : 'FF13294B' } }; });
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="MYPRINTINGO-prices-${new Date().toISOString().slice(0, 10)}.xlsx"`);
    log(req, 'products', 'export', null, 'Downloaded the price list (Excel)'); await wb.xlsx.write(res); res.end();
  }));
  /* read a price Excel; with apply=true save the changes (used by the upload button and by the price-update folder) */
  async function importPrices(buf, apply, who) {
    if (buf.slice(0, 2).toString() !== 'PK') throw new UserError('This is not an Excel (.xlsx) file. In Excel use File → Save As → Excel Workbook (.xlsx).', 'file');
    const wb = new ExcelJS.Workbook(); try { await wb.xlsx.load(buf); } catch (e) { throw new UserError('This Excel file could not be read. Please download the price list again and make your changes in it.', 'file'); }
    const val = c => { let v = c && c.value; if (v && typeof v === 'object') v = v.result != null ? v.result : v.text != null ? v.text : Array.isArray(v.richText) ? v.richText.map(x => x.text).join('') : ''; return v == null ? '' : v; };
    const headMap = (ws, need2) => { const r = ws.getRow(1), m = {}; r.eachCell((c, i) => { m[String(val(c)).trim().toLowerCase().replace(/\s*\(₹\)/, '')] = i; }); return need2.every(k => m[k]) ? m : null; };
    const errors = [], changes = [], prodNew = {}, sizeNew = {};
    const ws = wb.getWorksheet('Prices') || wb.worksheets[0], H1 = ws && headMap(ws, ['product id', 'option no', 'price']);
    if (!H1) throw new UserError('The “Prices” sheet must have the columns Product ID, Option no and Price. Please download the price list again and use that file.', 'file');
    const prods = Object.fromEntries(db.prepare('SELECT * FROM products WHERE deleted=0').all().map(r => [r.id, store.productOut(r)]));
    const asInt = (v, lo, hi) => { const s = String(v).replace(/[₹,\s]/g, ''); if (s === '' || !/^\d+(\.0+)?$/.test(s)) return null; const n = Math.round(+s); return n >= lo && n <= hi ? n : null; };
    let rows = 0;
    ws.eachRow((row, rn) => { if (rn === 1) return; const id = String(val(row.getCell(H1['product id']))).trim(); if (!id) return; rows++;
      if (rows > 2000) { if (rows === 2001) errors.push({ row: rn, msg: 'Only the first 2,000 rows are read.' }); return; }
      const p = prods[id]; if (!p) return errors.push({ row: rn, msg: `Product ID “${id.slice(0, 30)}” was not found. Do not change the Product ID column.` });
      if (p.fin) return errors.push({ row: rn, msg: `${p.n} uses the Print sizes sheet for its prices.` });
      const o = asInt(val(row.getCell(H1['option no'])), 1, 100); if (!o || o > p.q.length) return errors.push({ row: rn, msg: `${p.n}: option no must be between 1 and ${p.q.length}. To add a new option, use the product page.` });
      const pr = asInt(val(row.getCell(H1.price)), 1, 1000000); if (pr == null) return errors.push({ row: rn, msg: `${p.n}, option ${o}: the price must be a whole number between 1 and 10,00,000.` });
      const q = (prodNew[id] = prodNew[id] || JSON.parse(JSON.stringify(p.q)))[o - 1], before = p.q[o - 1];
      let qty = before[0]; if (H1.quantity) { const raw = val(row.getCell(H1.quantity)); if (String(raw).trim() !== '') { qty = asInt(raw, 1, 100000); if (qty == null) return errors.push({ row: rn, msg: `${p.n}, option ${o}: quantity must be a whole number between 1 and 1,00,000.` }); } }
      let lab = before[2] || ''; if (H1['option label']) { lab = String(val(row.getCell(H1['option label']))).replace(/\s+/g, ' ').trim(); if (lab.length > 40) return errors.push({ row: rn, msg: `${p.n}, option ${o}: the label can be up to 40 characters.` }); if (/[<>{}]/.test(lab)) return errors.push({ row: rn, msg: `${p.n}, option ${o}: the label cannot have < > { }.` }); }
      const un = (p.u || 'pcs') === 'pcs' ? 'pieces' : p.u, lbl = before[2] || `${before[0]} ${before[0] === 1 ? un.replace(/ies$/, 'y').replace(/s$/, '') : un}`;
      if (pr !== before[1]) changes.push({ row: rn, id, name: p.n, opt: lbl, what: 'Price', from: before[1], to: pr });
      if (qty !== before[0]) changes.push({ row: rn, id, name: p.n, opt: lbl, what: 'Quantity', from: before[0], to: qty });
      if (lab !== (before[2] || '')) changes.push({ row: rn, id, name: p.n, opt: lbl, what: 'Label', from: before[2] || '—', to: lab || '—' });
      q[0] = qty; q[1] = pr; if (lab) q[2] = lab; else q.length = 2;
    });
    const albNew = {}, aws = wb.getWorksheet('Album options'), H3 = aws && headMap(aws, ['product id', 'setting', 'no', 'price']);
    if (aws && H3) aws.eachRow((row, rn) => { if (rn === 1) return; const id = String(val(row.getCell(H3['product id']))).trim(); if (!id) return; const p = prods[id], at = { row: rn, sheet: 'Album options' };
      if (!p || !p.alb || !p.al) return errors.push(Object.assign(at, { msg: `“${id.slice(0, 30)}” is not a photo album. Do not change the Product ID column.` }));
      const A = (albNew[id] = albNew[id] || JSON.parse(JSON.stringify(p.al))), st = String(val(row.getCell(H3.setting))).trim().toLowerCase(), o = asInt(val(row.getCell(H3.no)), 1, 50) || 1;
      const pr = asInt(val(row.getCell(H3.price)), 0, 1000000); if (pr == null) return errors.push(Object.assign(at, { msg: `${p.n}, ${st}: the price must be a whole number (0 or more).` }));
      const nm = H3.name ? String(val(row.getCell(H3.name))).replace(/\s+/g, ' ').trim() : '';
      const set = (what, before, after, apply) => { if (before !== after) changes.push({ row: rn, sheet: 'Album options', id, name: p.n, opt: what, what: 'Album', from: before, to: after }); apply(); };
      if (st === 'sheets in the size price' || st === 'most sheets' || st === 'sheets go up by') { const k = st === 'most sheets' ? 'max' : st === 'sheets go up by' ? 'step' : 'min'; if (pr < 1 || pr > 200) return errors.push(Object.assign(at, { msg: `${p.n}: ${st} must be between 1 and 200.` })); set(st, A[k], pr, () => { A[k] = pr; }); }
      else if (st === 'extra sheet price') { const per = [].concat(A.per == null ? [] : A.per); if (o > Math.max(1, per.length)) return errors.push(Object.assign(at, { msg: `${p.n}: extra sheet price no ${o} is not there.` })); set(`extra sheet ${nm || o}`, per[o - 1], pr, () => { per[o - 1] = pr; A.per = per; }); }
      else if (st === 'cover' || st === 'paper') { const L = st === 'cover' ? A.covers : A.papers; if (!L || !L[o - 1]) return errors.push(Object.assign(at, { msg: `${p.n}: ${st} no ${o} is not there. To add one, use the product page.` }));
        if (!nm || nm.length > 40 || /[<>{}=]/.test(nm)) return errors.push(Object.assign(at, { msg: `${p.n}, ${st} ${o}: please type a name up to 40 characters, without < > { } =.` }));
        set(`${st} ${o} name`, L[o - 1][0], nm, () => { L[o - 1][0] = nm; }); set(`${st} ${nm}`, L[o - 1][1], pr, () => { L[o - 1][1] = pr; }); }
      else if (st === 'gift box and bag') set('gift box', A.box || 0, pr, () => { A.box = pr; });
      else if (st === 'ready pages discount') set('ready pages discount', A.own || 0, pr, () => { A.own = pr; });
      else errors.push(Object.assign(at, { msg: `${p.n}: “${st.slice(0, 30)}” is not a setting this sheet knows. Do not change the Setting column.` }));
    });
    Object.entries(albNew).forEach(([id, A]) => { if (A.max < A.min) errors.push({ row: 0, sheet: 'Album options', msg: `${prods[id].n}: most sheets (${A.max}) is less than the sheets in the size price (${A.min}).` }); });
    const ps = wb.getWorksheet('Print sizes'), H2 = ps && headMap(ps, ['size', 'print price']);
    if (ps && H2) { const cur = Object.fromEntries(store.masters('printsize', true).map(m => [m.size, m]));
      ps.eachRow((row, rn) => { if (rn === 1) return; const s = String(val(row.getCell(H2.size))).trim().toLowerCase().replace(/\s|×|\*/g, 'x'); if (!s) return; const m = cur[s]; if (!m) return errors.push({ row: rn, sheet: 'Print sizes', msg: `Size “${s.slice(0, 12)}” was not found. Add new sizes in Print sizes & prices.` });
        const nv = {}; for (const [k, h, lo] of [['print', 'print price', 1], ['glass', 'glass frame price', 1], ['lam', 'lamination extra', 0]]) { if (!H2[h]) { nv[k] = +m[k]; continue; } const n = asInt(val(row.getCell(H2[h])), lo, 100000); if (n == null) return errors.push({ row: rn, sheet: 'Print sizes', msg: `${s}: ${h} must be a whole number${lo ? ' above 0' : ''}.` }); nv[k] = n; if (n !== +m[k]) changes.push({ row: rn, sheet: 'Print sizes', id: 'size ' + s, name: 'Photo printing ' + s, opt: s, what: h[0].toUpperCase() + h.slice(1), from: +m[k], to: n }); }
        sizeNew[m.id] = nv; }); }
        if (apply) {
      if (errors.length) throw new UserError(`The file has ${errors.length} mistake${errors.length > 1 ? 's' : ''}. Please fix ${errors.length > 1 ? 'them' : 'it'} and upload again. Nothing was changed.`, 'file', 400, 'ROWS');
      if (!changes.length) throw new UserError('No prices are different from the website, so there is nothing to save.', 'file');
      db.transaction(() => {
        Object.entries(prodNew).forEach(([id, q]) => { if (JSON.stringify(q) === JSON.stringify(prods[id].q)) return; const r = db.prepare('SELECT data FROM products WHERE id=?').get(id), d = J(r.data, {}); d.q = q; db.prepare('UPDATE products SET data=?, updated=? WHERE id=?').run(JSON.stringify(d), now(), id); });
        Object.entries(albNew).forEach(([id, A]) => { if (JSON.stringify(A) === JSON.stringify(prods[id].al)) return; const r = db.prepare('SELECT data FROM products WHERE id=?').get(id), d = J(r.data, {}); d.al = A; db.prepare('UPDATE products SET data=?, updated=? WHERE id=?').run(JSON.stringify(d), now(), id); });
        Object.entries(sizeNew).forEach(([mid, nv]) => { const r = db.prepare('SELECT data FROM masters WHERE id=?').get(+mid), d = Object.assign(J(r.data, {}), nv); db.prepare('UPDATE masters SET data=? WHERE id=?').run(JSON.stringify(d), +mid); });
      })();
      changed(); log(who, 'products', 'edit', null, `Changed ${changes.length} price${changes.length > 1 ? 's' : ''} from Excel`, { changes: changes.slice(0, 300) });
    }
    return { changes, errors: errors.slice(0, 200), applied: apply ? changes.length : 0 };
  }

  /* price-update folder: put a price Excel named prices.xlsx in the "price-update" folder next to server.js.
     Within a minute the prices are checked and saved (or the mistakes are listed), the result is written to
     price-update/RESULT.txt and the file is moved to price-update/done/. The admin panel upload works the same way. */
  const PU = process.env.PRICE_DIR || path.join(__dirname, 'price-update');
  try { fs.mkdirSync(path.join(PU, 'done'), { recursive: true }); } catch (e) { }
  let puBusy = false;
  async function priceFolder() {
    if (puBusy) return; const f = path.join(PU, 'prices.xlsx'); if (!fs.existsSync(f)) return;
    if (Date.now() - fs.statSync(f).mtimeMs < 5000) return;          // still being copied
    puBusy = true; const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 16);
    let txt;
    try {
      const buf = fs.readFileSync(f);
      if (buf.slice(0, 2).toString() !== 'PK') throw new UserError('This is not an Excel (.xlsx) file.');
      const pre = await importPrices(buf, false);
      if (pre.errors.length) txt = `NOTHING WAS CHANGED. The file has ${pre.errors.length} mistake(s):\n` + pre.errors.map(e => `- ${e.sheet || 'Prices'} row ${e.row}: ${e.msg}`).join('\n') + '\n\nFix them and put the file here again as prices.xlsx.';
      else if (!pre.changes.length) txt = 'No price is different from the website. Nothing to change.';
      else { const r = await importPrices(buf, true, { admin: { id: null, name: 'Price-update folder', username: 'excel' }, ip: 'server' }); txt = `DONE: ${r.applied} change(s) saved and live on the website.\n` + r.changes.map(c => `- ${c.name} ${c.opt ? '(' + c.opt + ')' : ''}: ${c.what} ${c.from} → ${c.to}`).join('\n'); }
    } catch (e) { txt = 'NOTHING WAS CHANGED: ' + (e.message || 'the file could not be read.'); }
    try { fs.renameSync(f, path.join(PU, 'done', stamp + '-prices.xlsx')); } catch (e) { }
    fs.writeFileSync(path.join(PU, 'RESULT.txt'), `Price update ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}\n\n${txt}\n`);
    puBusy = false;
  }
  setInterval(() => priceFolder().catch(() => { puBusy = false; }), process.env.FAST ? 2000 : 60000).unref();
  setTimeout(() => priceFolder().catch(() => { puBusy = false; }), 3000).unref();
  const upX = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1048576, files: 1 } });
  R.post('/products/prices-import', need('products', 'edit'), (req, res, next) => upX.single('file')(req, res, err => {
    if (err) return bad(res, err.code === 'LIMIT_FILE_SIZE' ? 413 : 400, err.code === 'LIMIT_FILE_SIZE' ? 'The Excel file can be up to 5 MB.' : 'The file could not be uploaded. Please try again.', 'file');
    next();
  }), H(async (req, res) => {
    const f = req.file; if (!f) throw new UserError('Please choose the Excel file (.xlsx).', 'file');
    res.json(await importPrices(f.buffer, req.query.apply === '1', req));
  }));
  R.get('/products', need('products', 'view'), (req, res) => { const L = prodList(req.query), p = paging(req.query); res.json({ rows: L.slice(p.off, p.off + p.per).map(prodRow), total: L.length, page: p.page, per: p.per }); });
  R.get('/products.csv', need('products', 'export'), (req, res) => {
    const ids = String(req.query.ids || '').split(',').filter(Boolean); let L = prodList(req.query); if (ids.length) L = L.filter(p => ids.includes(p.id));
    log(req, 'products', 'export', '', `Downloaded ${L.length} products as CSV`);
    csv(res, 'products', ['Code', 'Name', 'Category', 'Sub-category', 'Price options', 'Lowest price', 'Unit', 'Stock', 'Low alert', 'Visible', 'Featured', 'HSN'], L.map(p => [p.id, p.n, p.cat, p.sub || '', p.fin ? 'Print size table' : (p.q || []).map(r => `${r[2] || r[0]}: ₹${r[1]}`).join('; '), prodRow(p).from, p.u, p.track ? p.stock : 'Not tracked', p.track ? p.low : '', p.active ? 'Yes' : 'No', p.featured ? 'Yes' : 'No', p.hsn || '']));
  });
  const getProd = id => { const r = db.prepare('SELECT * FROM products WHERE id=? AND deleted=0').get(String(id)); if (!r) throw new UserError('This product was not found. It may have been deleted.', null, 404, 'NOT_FOUND'); return store.productOut(r); };
  R.get('/products/:id', need('products', 'view'), H((req, res) => {
    const p = getProd(req.params.id), sold = db.prepare("SELECT COUNT(*) n FROM orders WHERE data LIKE ? AND status<>'cancelled'").get(`%"id":"${p.id}"%`).n;
    res.json({ product: p, special: SPECIAL[p.id] || '', orders: sold, PR: CAT.PR, FIN: CAT.FIN, meta: { cats: catRows().map(c => ({ id: c.id, name: c.name, parent_id: c.parent_id, active: !!c.active })), units: units(), brands: brands(), art: ART_KEYS } });
  }));
  R.get('/product-meta', need('products', 'view'), (req, res) => res.json({ cats: catRows().map(c => ({ id: c.id, name: c.name, parent_id: c.parent_id, active: !!c.active })), units: units(), brands: brands(), art: ART_KEYS }));
  R.post('/products', need('products', 'add'), H((req, res) => {
    const x = cleanProduct(B(req), true);
    db.prepare('INSERT INTO products (id, data, sort, active, deleted, stock, updated) VALUES (?,?,?,?,0,?,?)').run(x.id, JSON.stringify(x.d), x.sort, x.active ? 1 : 0, x.stock, now());
    changed(); log(req, 'products', 'add', x.id, `Added ${x.d.n}`); res.json({ product: getProd(x.id) });
  }));
  R.put('/products/:id', need('products', 'edit'), H((req, res) => {
    const old = getProd(req.params.id), r = db.prepare('SELECT * FROM products WHERE id=?').get(old.id), x = cleanProduct(B(req), false, { id: old.id, data: J(r.data, {}) });
    if (r.updated && B(req).updated && +B(req).updated !== r.updated) throw new UserError('Someone else changed this product while you were editing. Please reload it and make your change again.', null, 409, 'STALE');
    db.prepare('UPDATE products SET data=?, sort=?, active=?, stock=?, updated=? WHERE id=?').run(JSON.stringify(x.d), x.sort, x.active ? 1 : 0, x.stock, now(), old.id);
    const diff = ['n', 'cat', 'd', 'tag', 'u', 'brand', 'featured', 'track'].filter(k => JSON.stringify(old[k]) !== JSON.stringify(x.d[k]));
    if (JSON.stringify(old.q) !== JSON.stringify(x.d.q)) diff.push('prices'); if (old.stock !== x.stock) diff.push(`stock ${old.stock ?? '-'} → ${x.stock ?? '-'}`); if (old.active !== x.active) diff.push(x.active ? 'shown' : 'hidden');
    changed(); log(req, 'products', 'edit', old.id, `Edited ${x.d.n}${diff.length ? ': ' + diff.join(', ') : ''}`, { before: { q: old.q, stock: old.stock, active: old.active } }); res.json({ product: getProd(old.id) });
  }));
  R.post('/products/:id/stock', need('products', 'edit'), H((req, res) => {
    const p = getProd(req.params.id), b = B(req); if (!p.track) throw new UserError('Stock is not tracked for this product. Turn on “Track stock” first.');
    const qty = int(b.qty, b.mode === 'add' ? -100000 : 0, 1000000, 'Quantity', 'qty'), next = b.mode === 'add' ? (p.stock || 0) + qty : qty;
    if (next < 0) throw new UserError(`Stock cannot go below 0 (now ${p.stock || 0}).`, 'qty');
    const note = str(b.note, 'note', 0, 120, 'note', true);
    db.prepare('UPDATE products SET stock=?, updated=? WHERE id=?').run(next, now(), p.id); changed();
    log(req, 'products', 'stock', p.id, `${p.n}: stock ${p.stock || 0} → ${next}${note ? ' (' + note + ')' : ''}`); res.json({ stock: next });
  }));
  function delProduct(req, id) {
    const p = getProd(id), n = db.prepare('SELECT COUNT(*) n FROM orders WHERE data LIKE ?').get(`%"id":"${p.id}"%`).n;
    if (n) db.prepare('UPDATE products SET deleted=1, active=0, updated=? WHERE id=?').run(now(), p.id); else db.prepare('DELETE FROM products WHERE id=?').run(p.id);
    log(req, 'products', 'delete', p.id, `Deleted ${p.n}${n ? ` (kept for ${n} old order${n > 1 ? 's' : ''})` : ''}`);
  }
  R.delete('/products/:id', need('products', 'delete'), H((req, res) => { delProduct(req, req.params.id); changed(); res.json({ ok: true }); }));
  R.post('/products/bulk', need('products', 'edit'), H((req, res) => {
    const b = B(req), ids = Array.isArray(b.ids) ? b.ids.slice(0, 200).map(String) : []; if (!ids.length) throw new UserError('Please tick at least one product.');
    const acts = { show: 'active=1', hide: 'active=0' }, done = [], failed = [];
    if (b.action === 'delete' && !can(req.admin, 'products', 'delete')) throw new UserError('Your role cannot delete products.', null, 403, 'FORBIDDEN');
    if (!['show', 'hide', 'delete', 'popular', 'unpopular'].includes(b.action)) throw new UserError('Please choose an action.');
    ids.forEach(id => { try {
      if (b.action === 'delete') delProduct(req, id);
      else if (acts[b.action]) { const p = getProd(id); db.prepare(`UPDATE products SET ${acts[b.action]}, updated=? WHERE id=?`).run(now(), p.id); log(req, 'products', b.action, p.id, `${b.action === 'show' ? 'Shown' : 'Hidden'}: ${p.n}`); }
      else { const p = getProd(id), r = db.prepare('SELECT data FROM products WHERE id=?').get(p.id), d = J(r.data, {}); d.popular = b.action === 'popular'; db.prepare('UPDATE products SET data=?, updated=? WHERE id=?').run(JSON.stringify(d), now(), p.id); log(req, 'products', 'edit', p.id, `${d.popular ? 'Marked' : 'Unmarked'} popular: ${p.n}`); }
      done.push(id); } catch (e) { failed.push({ id, error: e.message }); } });
    changed(); res.json({ done, failed });
  }));

  /* ---------- image upload (products, banners, logo) ---------- */
  const up = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1048576, files: 8 } });
  R.post('/upload', (req, res, next) => (can(req.admin, 'products', 'edit') || can(req.admin, 'products', 'add') || can(req.admin, 'marketing', 'edit') || can(req.admin, 'marketing', 'add') || can(req.admin, 'settings', 'edit')) ? next() : bad(res, 403, 'Your role cannot upload pictures.', null, 'FORBIDDEN'), (req, res) => {
    up.array('files', 8)(req, res, err => {
      if (err) return bad(res, err.code === 'LIMIT_FILE_SIZE' ? 413 : 400, err.code === 'LIMIT_FILE_SIZE' ? 'Each picture can be up to 5 MB. Please make it smaller.' : err.code === 'LIMIT_FILE_COUNT' ? 'Up to 8 pictures at a time.' : 'The picture could not be uploaded. Please try again.', 'files');
      const out = [];
      for (const f of req.files || []) {
        const h = f.buffer.slice(0, 12).toString('hex'), ext = h.startsWith('ffd8ff') ? 'jpg' : h.startsWith('89504e47') ? 'png' : h.startsWith('52494646') && f.buffer.slice(8, 12).toString() === 'WEBP' ? 'webp' : h.startsWith('474946') ? 'gif' : '';
        if (!ext) return bad(res, 400, `“${f.originalname}” is not a JPG, PNG, WebP or GIF picture.`, 'files');
        const name = `uploads/${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
        fs.writeFileSync(path.join(UPL, path.basename(name)), f.buffer); out.push(name);
      }
      if (!out.length) return bad(res, 400, 'Please choose a picture.', 'files');
      log(req, 'uploads', 'upload', '', `Uploaded ${out.length} picture(s)`, out); res.json({ files: out });
    });
  });

  /* ---------- categories and sub-categories ---------- */
  R.get('/categories', need('catalog', 'view'), (req, res) => {
    const P = db.prepare('SELECT data FROM products WHERE deleted=0').all().map(r => J(r.data, {}));
    res.json({ rows: catRows().map(c => Object.assign(J(c.data, {}), { id: c.id, name: c.name, parent_id: c.parent_id, sort: c.sort, active: !!c.active, products: P.filter(p => c.parent_id ? p.sub === c.name : p.cat === c.name).length })) });
  });
  function cleanCat(b, id) {
    const name = str(b.name, 'name', 2, 40, 'name'), parent = b.parent_id ? +b.parent_id : null, all = catRows();
    if (parent && !all.some(c => c.id === parent && !c.parent_id)) throw new UserError('Please choose a main category as the parent.', 'parent_id');
    if (parent && id && parent === id) throw new UserError('A category cannot be inside itself.', 'parent_id');
    if (id && parent && all.some(c => c.parent_id === id)) throw new UserError('This category has sub-categories, so it must stay a main category.', 'parent_id');
    if (all.some(c => c.id !== id && c.name.toLowerCase() === name.toLowerCase() && (c.parent_id || null) === parent)) throw new UserError('A category with this name already exists here.', 'name');
    return { name, parent, data: { blurb: str(b.blurb, 'short line', 0, 80, 'blurb', true), color: color(b.color || '#111114', 'color'), size: ['big1', 'k2', 'k3', 'k4'].includes(b.size) ? b.size : 'k4' }, sort: int(b.sort === '' || b.sort == null ? 0 : b.sort, 0, 9999, 'Sort order', 'sort'), active: b.active === undefined ? true : bool(b.active) };
  }
  R.post('/categories', need('catalog', 'add'), H((req, res) => { const x = cleanCat(B(req)); const r = db.prepare('INSERT INTO categories (name, parent_id, data, sort, active) VALUES (?,?,?,?,?)').run(x.name, x.parent, JSON.stringify(x.data), x.sort, x.active ? 1 : 0); changed(); log(req, 'catalog', 'add', 'category ' + r.lastInsertRowid, `Added category ${x.name}`); res.json({ id: r.lastInsertRowid }); }));
  R.put('/categories/:id', need('catalog', 'edit'), H((req, res) => {
    const id = +req.params.id, old = db.prepare('SELECT * FROM categories WHERE id=?').get(id); if (!old) throw new UserError('This category was not found.', null, 404, 'NOT_FOUND');
    const x = cleanCat(B(req), id);
    db.prepare('UPDATE categories SET name=?, parent_id=?, data=?, sort=?, active=? WHERE id=?').run(x.name, x.parent, JSON.stringify(x.data), x.sort, x.active ? 1 : 0, id);
    if (old.name !== x.name) { const k = old.parent_id ? 'sub' : 'cat'; db.prepare('SELECT id, data FROM products').all().forEach(r => { const d = J(r.data, {}); if (d[k] === old.name) { d[k] = x.name; db.prepare('UPDATE products SET data=? WHERE id=?').run(JSON.stringify(d), r.id); } }); }
    changed(); log(req, 'catalog', 'edit', 'category ' + id, `Category ${old.name}${old.name !== x.name ? ' → ' + x.name : ''}${!!old.active !== x.active ? (x.active ? ' shown' : ' hidden') : ''}`); res.json({ ok: true });
  }));
  R.delete('/categories/:id', need('catalog', 'delete'), H((req, res) => {
    const id = +req.params.id, c = db.prepare('SELECT * FROM categories WHERE id=?').get(id); if (!c) throw new UserError('This category was not found.', null, 404, 'NOT_FOUND');
    if (db.prepare('SELECT COUNT(*) n FROM categories WHERE parent_id=?').get(id).n) throw new UserError(`${c.name} has sub-categories. Delete or move them first.`, null, 409, 'IN_USE');
    const k = c.parent_id ? 'sub' : 'cat', n = db.prepare('SELECT data FROM products WHERE deleted=0').all().filter(r => J(r.data, {})[k] === c.name).length;
    if (n) throw new UserError(`${n} product${n > 1 ? 's use' : ' uses'} ${c.name}. Move ${n > 1 ? 'them' : 'it'} to another category first.`, null, 409, 'IN_USE');
    db.prepare('DELETE FROM categories WHERE id=?').run(id); changed(); log(req, 'catalog', 'delete', 'category ' + id, `Deleted category ${c.name}`); res.json({ ok: true });
  }));

  /* ---------- simple masters: units, brands, attributes, print sizes, offers, marquee, slides ---------- */
  const MASTER = {
    unit: { mod: 'catalog', name: 'unit', clean: (b) => ({ name: str(b.name, 'unit name', 1, 20, 'name') }), key: d => d.name.toLowerCase(),
      used: d => db.prepare('SELECT data FROM products WHERE deleted=0').all().filter(r => J(r.data, {}).u === d.name).length },
    brand: { mod: 'catalog', name: 'brand', clean: (b) => ({ name: str(b.name, 'brand name', 2, 40, 'name'), note: str(b.note, 'note', 0, 120, 'note', true) }), key: d => d.name.toLowerCase(),
      used: d => db.prepare('SELECT data FROM products WHERE deleted=0').all().filter(r => J(r.data, {}).brand === d.name).length },
    attribute: { mod: 'catalog', name: 'attribute', clean: (b, old) => {
      const vals = (Array.isArray(b.values) ? b.values : String(b.values || '').split(',')).map(x => V.squash(x)).filter(Boolean);
      if (!vals.length) throw new UserError('Please add at least one value, separated by commas.', 'values'); if (vals.length > 30) throw new UserError('Up to 30 values.', 'values');
      vals.forEach(v => { if (v.length > 30 || /[<>{}]/.test(v)) throw new UserError('Each value must be under 30 characters without < > { }.', 'values'); });
      if (new Set(vals.map(v => v.toLowerCase())).size !== vals.length) throw new UserError('Two values are the same.', 'values');
      if (old && old.system === 'finish' && vals.length !== 3) throw new UserError('The Finish attribute must keep exactly 3 values (only print, glass frame, lamination) because the print price table has 3 columns. You can rename them.', 'values');
      return Object.assign({ name: str(b.name, 'attribute name', 2, 30, 'name'), values: vals }, old && old.system ? { system: old.system } : {}); }, key: d => d.name.toLowerCase(), locked: d => d.system ? 'The Finish attribute is used by the print price table and cannot be deleted.' : '' },
    printsize: { mod: 'catalog', name: 'print size', clean: (b) => {
      const size = String(b.size || '').trim().toLowerCase().replace(/\s|×|\*/g, 'x'); if (!/^\d{1,2}x\d{1,2}$/.test(size)) throw new UserError('Size must be like 8x12 (width x height in inches).', 'size');
      return { size, print: int(b.print, 1, 100000, 'Print price', 'print'), glass: int(b.glass, 1, 100000, 'Glass frame price', 'glass'), lam: int(b.lam, 0, 100000, 'Lamination extra', 'lam') }; }, key: d => d.size,
      locked: () => store.masters('printsize', true).length <= 1 ? 'At least one print size is needed.' : '' },
    offer: { mod: 'marketing', name: 'offer', clean: (b) => { const min = int(b.min, 1, 1000000, 'Order above (₹)', 'min'), off = b.off === '' || b.off == null ? 0 : int(b.off, 0, 100000, 'Discount (₹)', 'off'), pct = b.pct === '' || b.pct == null ? 0 : int(b.pct, 0, 90, 'Discount (%)', 'pct'), max = b.max === '' || b.max == null ? 0 : int(b.max, 0, 100000, 'Most discount (₹)', 'max'); if (!off === !pct) throw new UserError('Fill either Discount (₹) or Discount (%), not both.', off ? 'pct' : 'off'); if (off && off >= min) throw new UserError('The discount must be less than the order amount.', 'off'); return { min, off, pct, max: pct ? max : 0 }; }, key: d => String(d.min) },
    marquee: { mod: 'marketing', name: 'scrolling line', clean: (b) => ({ text: str(b.text, 'text', 3, 60, 'text') }), key: d => d.text.toLowerCase() },
    frametheme: { mod: 'catalog', name: 'frame theme', clean: (b) => {
      const src = imgUrl(b.src, 'src'); if (!/\.(png|webp)$/i.test(src)) throw new UserError('Please upload a PNG or WebP picture with a see-through (transparent) photo window. JPG pictures cannot be see-through.', 'src');
      const pc = (v, label, f, lo) => { const n = Number(v); if (v === '' || v == null || !Number.isFinite(n)) throw new UserError(`${label} must be a number.`, f); if (n < lo || n > 100) throw new UserError(`${label} must be between ${lo} and 100.`, f); return Math.round(n * 100) / 100; };
      const x = pc(b.x, 'Window left', 'x', 0), y = pc(b.y, 'Window top', 'y', 0), w = pc(b.w, 'Window width', 'w', 10), h = pc(b.h, 'Window height', 'h', 10);
      if (x + w > 100.01) throw new UserError('Left + width goes past the right edge. Make the window narrower or move it left.', 'w');
      if (y + h > 100.01) throw new UserError('Top + height goes past the bottom edge. Make the window shorter or move it up.', 'h');
      const ids = [...new Set((Array.isArray(b.ids) ? b.ids : String(b.ids || '').split(',')).map(v => String(v).trim()).filter(Boolean))];
      if (!ids.length) throw new UserError('Please tick at least one product that offers this theme.', 'ids');
      const known = new Set(db.prepare('SELECT id FROM products WHERE deleted=0').all().map(r => r.id)); const miss = ids.filter(i => !known.has(i));
      if (miss.length) throw new UserError('This product was not found: ' + miss.join(', ').slice(0, 60) + '. Please tick again.', 'ids');
      return { name: str(b.name, 'theme name', 2, 30, 'name'), src, x, y, w, h, ids }; }, key: d => d.name.toLowerCase() },
    area: { mod: 'settings', name: 'delivery area', clean: (b, old) => {
      const pins = [...new Set(String(Array.isArray(b.pins) ? b.pins.join(',') : b.pins || '').split(/[\s,;]+/).map(x => x.trim()).filter(Boolean))];
      if (!pins.length) throw new UserError('Please enter at least one pincode, like 363001.', 'pins');
      const badPin = pins.find(p => !/^\d{3,6}$/.test(p)); if (badPin) throw new UserError(`“${badPin.slice(0, 12)}” is not a pincode. Use 6 digits like 363001, or the first 3 to 5 digits to cover many pincodes.`, 'pins');
      if (pins.length > 60) throw new UserError('Up to 60 pincodes per area. Use the first digits (like 3630) to cover many.', 'pins');
      const others = db.prepare("SELECT id, data FROM masters WHERE type='area'").all().filter(r => !old || r.id !== old.id).map(r => J(r.data, {}));
      for (const o of others) { const dup = pins.find(p => (o.pins || []).includes(p)); if (dup) throw new UserError(`Pincode ${dup} is already in “${o.name}”. Remove it there first.`, 'pins'); }
      const fee = b.fee === '' || b.fee == null ? null : int(b.fee, 0, 5000, 'Delivery charge', 'fee');
      const has = ['lat', 'lng', 'km'].filter(k => b[k] !== '' && b[k] != null);
      if (has.length && has.length < 3) throw new UserError('For the map circle, fill in latitude, longitude and distance. Or leave all three empty.', has.length ? ['lat', 'lng', 'km'].find(k => !has.includes(k)) : 'lat');
      const circle = has.length === 3 ? { lat: num(b.lat, 6, 38, 'Latitude', 'lat'), lng: num(b.lng, 68, 98, 'Longitude', 'lng'), km: num(b.km, 0.5, 100, 'Distance (km)', 'km') } : { lat: null, lng: null, km: null };
      return Object.assign({ name: str(b.name, 'area name', 2, 40, 'name'), pins, fee, urgent: bool(b.urgent) }, circle); }, key: d => d.name.toLowerCase() },
    slide: { mod: 'marketing', name: 'slide', clean: (b) => ({ src: imgUrl(b.src, 'src'), t: str(b.t, 'caption', 3, 60, 't'), l: link(b.l, 'l') }), key: d => d.src + d.t }
  };
  const mGet = (type, id) => { const r = db.prepare('SELECT * FROM masters WHERE id=? AND type=?').get(+id, type); if (!r) throw new UserError('This item was not found. It may have been deleted.', null, 404, 'NOT_FOUND'); return Object.assign(J(r.data, {}), { id: r.id, sort: r.sort, active: !!r.active }); };
  const mType = (req) => { const t = MASTER[req.params.type]; if (!t) throw new UserError('Unknown list.', null, 404, 'NOT_FOUND'); return t; };
  R.get('/masters/:type', H((req, res) => { const t = mType(req); if (!can(req.admin, t.mod, 'view')) return bad(res, 403, 'Your role cannot see this list.', null, 'FORBIDDEN'); res.json(Object.assign({ rows: store.masters(req.params.type, true).map(d => Object.assign(d, { used: t.used ? t.used(d) : 0 })) }, req.params.type === 'frametheme' ? { products: db.prepare('SELECT id, data FROM products WHERE deleted=0 ORDER BY sort, id').all().map(r => ({ id: r.id, n: J(r.data, {}).n || r.id })) } : {})); }));
  R.post('/masters/:type', H((req, res) => {
    const t = mType(req); if (!can(req.admin, t.mod, 'add')) return bad(res, 403, `Your role cannot add a ${t.name}.`, null, 'FORBIDDEN');
    const b = B(req), d = t.clean(b), all = store.masters(req.params.type, true); if (all.some(x => t.key(x) === t.key(d))) throw new UserError(`This ${t.name} already exists.`, Object.keys(d)[0]);
    if (all.length >= 200) throw new UserError('This list is full (200 items).');
    const sort = all.length ? Math.max(...all.map(x => x.sort)) + 1 : 0, r = db.prepare('INSERT INTO masters (type, data, sort, active) VALUES (?,?,?,?)').run(req.params.type, JSON.stringify(d), sort, b.active === undefined || bool(b.active) ? 1 : 0);
    changed(); log(req, t.mod, 'add', `${req.params.type} ${r.lastInsertRowid}`, `Added ${t.name}: ${d.name || d.text || d.size || d.t || ('₹' + d.off + ' off above ₹' + d.min)}`); res.json({ id: r.lastInsertRowid });
  }));
  R.put('/masters/:type/:id', H((req, res) => {
    const t = mType(req); if (!can(req.admin, t.mod, 'edit')) return bad(res, 403, `Your role cannot change a ${t.name}.`, null, 'FORBIDDEN');
    const old = mGet(req.params.type, req.params.id), b = B(req), d = t.clean(b, old);
    if (store.masters(req.params.type, true).some(x => x.id !== old.id && t.key(x) === t.key(d))) throw new UserError(`This ${t.name} already exists.`, Object.keys(d)[0]);
    if (req.params.type === 'unit' && old.name !== d.name) db.prepare('SELECT id, data FROM products').all().forEach(r => { const x = J(r.data, {}); if (x.u === old.name) { x.u = d.name; db.prepare('UPDATE products SET data=? WHERE id=?').run(JSON.stringify(x), r.id); } });
    if (req.params.type === 'brand' && old.name !== d.name) db.prepare('SELECT id, data FROM products').all().forEach(r => { const x = J(r.data, {}); if (x.brand === old.name) { x.brand = d.name; db.prepare('UPDATE products SET data=? WHERE id=?').run(JSON.stringify(x), r.id); } });
    db.prepare('UPDATE masters SET data=?, active=? WHERE id=?').run(JSON.stringify(d), b.active === undefined || bool(b.active) ? 1 : 0, old.id);
    changed(); log(req, t.mod, 'edit', `${req.params.type} ${old.id}`, `Changed ${t.name}`, { before: old, after: d }); res.json({ ok: true });
  }));
  R.delete('/masters/:type/:id', H((req, res) => {
    const t = mType(req); if (!can(req.admin, t.mod, 'delete')) return bad(res, 403, `Your role cannot delete a ${t.name}.`, null, 'FORBIDDEN');
    const old = mGet(req.params.type, req.params.id), lock = t.locked && t.locked(old); if (lock) throw new UserError(lock, null, 409, 'IN_USE');
    const n = t.used ? t.used(old) : 0; if (n) throw new UserError(`${n} product${n > 1 ? 's use' : ' uses'} this ${t.name}. Change ${n > 1 ? 'them' : 'it'} first.`, null, 409, 'IN_USE');
    db.prepare('DELETE FROM masters WHERE id=?').run(old.id); changed(); log(req, t.mod, 'delete', `${req.params.type} ${old.id}`, `Deleted ${t.name}`, old); res.json({ ok: true });
  }));
  R.post('/masters/:type/order', H((req, res) => {
    const t = mType(req); if (!can(req.admin, t.mod, 'edit')) return bad(res, 403, 'Your role cannot change the order.', null, 'FORBIDDEN');
    const ids = Array.isArray(B(req).ids) ? B(req).ids.map(Number) : []; ids.forEach((id, i) => db.prepare('UPDATE masters SET sort=? WHERE id=? AND type=?').run(i, id, req.params.type));
    changed(); log(req, t.mod, 'reorder', req.params.type, `Changed the order of ${t.name}s`); res.json({ ok: true });
  }));

  /* ---------- coupons ---------- */
  const cpOut = r => Object.assign(J(r.data, {}), { code: r.code, active: !!r.active, used: r.used, created: r.created });
  function cleanCoupon(b, isNew) {
    const code = String(b.code || '').trim().toUpperCase(); if (!/^[A-Z0-9_-]{3,20}$/.test(code)) throw new UserError('The code must be 3–20 capital letters or numbers, like DIWALI10.', 'code');
    const type = b.type === 'pct' ? 'pct' : 'flat', value = type === 'pct' ? int(b.value, 1, 90, 'Percent off', 'value') : int(b.value, 1, 100000, 'Rupees off', 'value');
    const d = { desc: str(b.desc, 'description', 0, 80, 'desc', true), type, value, max: type === 'pct' && b.max !== '' && b.max != null ? int(b.max, 1, 100000, 'Maximum discount', 'max') : 0, min: b.min === '' || b.min == null ? 0 : int(b.min, 0, 1000000, 'Minimum order', 'min'),
      start: b.start ? String(b.start) : '', end: b.end ? String(b.end) : '', limit: b.limit === '' || b.limit == null ? 0 : int(b.limit, 1, 1000000, 'Total uses', 'limit'), perUser: b.perUser === '' || b.perUser == null ? 0 : int(b.perUser, 1, 100, 'Uses per customer', 'perUser') };
    if (type === 'flat' && d.min && d.value >= d.min) throw new UserError('The rupees off must be less than the minimum order.', 'value');
    [['start', 'Start date'], ['end', 'End date']].forEach(([k, l]) => { if (d[k] && !dayStart(d[k])) throw new UserError(`${l} is not a correct date.`, k); });
    if (d.start && d.end && d.end < d.start) throw new UserError('The end date must be on or after the start date.', 'end');
    if (isNew && db.prepare('SELECT 1 FROM coupons WHERE code=?').get(code)) throw new UserError('This coupon code already exists.', 'code');
    return { code, d, active: b.active === undefined ? true : bool(b.active) };
  }
  R.get('/coupons', need('marketing', 'view'), (req, res) => { let L = db.prepare('SELECT * FROM coupons ORDER BY created DESC').all().map(cpOut); const s = V.squash(req.query.q).toUpperCase(); if (s) L = L.filter(c => c.code.includes(s) || (c.desc || '').toUpperCase().includes(s)); if (req.query.status === 'active') L = L.filter(c => c.active); if (req.query.status === 'off') L = L.filter(c => !c.active); const p = paging(req.query); res.json({ rows: L.slice(p.off, p.off + p.per), total: L.length, page: p.page, per: p.per }); });
  R.get('/coupons.csv', need('marketing', 'export'), (req, res) => { const L = db.prepare('SELECT * FROM coupons ORDER BY created DESC').all().map(cpOut); log(req, 'marketing', 'export', '', `Downloaded ${L.length} coupons`); csv(res, 'coupons', ['Code', 'Description', 'Type', 'Value', 'Max discount', 'Min order', 'Start', 'End', 'Total uses allowed', 'Per customer', 'Used', 'Active'], L.map(c => [c.code, c.desc, c.type === 'pct' ? 'Percent' : 'Rupees', c.value, c.max || '', c.min || '', c.start, c.end, c.limit || 'No limit', c.perUser || 'No limit', c.used, c.active ? 'Yes' : 'No'])); });
  R.get('/coupons/:code', need('marketing', 'view'), H((req, res) => { const r = db.prepare('SELECT * FROM coupons WHERE code=?').get(String(req.params.code).toUpperCase()); if (!r) throw new UserError('This coupon was not found.', null, 404, 'NOT_FOUND'); res.json({ coupon: cpOut(r), uses: db.prepare('SELECT * FROM coupon_uses WHERE code=? ORDER BY t DESC LIMIT 50').all(r.code) }); }));
  R.post('/coupons', need('marketing', 'add'), H((req, res) => { const x = cleanCoupon(B(req), true); db.prepare('INSERT INTO coupons (code, data, active, used, created) VALUES (?,?,?,0,?)').run(x.code, JSON.stringify(x.d), x.active ? 1 : 0, now()); log(req, 'marketing', 'add', 'coupon ' + x.code, `Added coupon ${x.code}`); res.json({ code: x.code }); }));
  R.put('/coupons/:code', need('marketing', 'edit'), H((req, res) => { const code = String(req.params.code).toUpperCase(), r = db.prepare('SELECT * FROM coupons WHERE code=?').get(code); if (!r) throw new UserError('This coupon was not found.', null, 404, 'NOT_FOUND'); const x = cleanCoupon(Object.assign({}, B(req), { code }), false); { const od = J(r.data, {}); if (od.only) { x.d.only = od.only; x.d.bday = od.bday; } } db.prepare('UPDATE coupons SET data=?, active=? WHERE code=?').run(JSON.stringify(x.d), x.active ? 1 : 0, code); log(req, 'marketing', 'edit', 'coupon ' + code, `Changed coupon ${code}${!!r.active !== x.active ? (x.active ? ' (switched on)' : ' (switched off)') : ''}`); res.json({ ok: true }); }));
  R.delete('/coupons/:code', need('marketing', 'delete'), H((req, res) => { const code = String(req.params.code).toUpperCase(), r = db.prepare('SELECT * FROM coupons WHERE code=?').get(code); if (!r) throw new UserError('This coupon was not found.', null, 404, 'NOT_FOUND'); db.prepare('DELETE FROM coupons WHERE code=?').run(code); log(req, 'marketing', 'delete', 'coupon ' + code, `Deleted coupon ${code} (used ${r.used} times)`); res.json({ ok: true }); }));

  /* ---------- pages ---------- */
  const pgOut = r => Object.assign(J(r.data, {}), { slug: r.slug, published: !!r.published, updated: r.updated });
  R.get('/pages', need('pages', 'view'), (req, res) => res.json({ rows: db.prepare('SELECT * FROM pages ORDER BY slug').all().map(pgOut) }));
  R.get('/pages/:slug', need('pages', 'view'), H((req, res) => { const r = db.prepare('SELECT * FROM pages WHERE slug=?').get(req.params.slug); if (!r) throw new UserError('This page was not found.', null, 404, 'NOT_FOUND'); res.json({ page: pgOut(r) }); }));
  const cleanPage = (b, isNew) => { const slug = String(b.slug || '').trim().toLowerCase(); if (!/^[a-z0-9][a-z0-9-]{1,39}$/.test(slug)) throw new UserError('The web address must be 2–40 small letters, numbers or hyphens, like “refund-policy”.', 'slug'); if (isNew && db.prepare('SELECT 1 FROM pages WHERE slug=?').get(slug)) throw new UserError('A page with this address already exists.', 'slug'); const body = longText(b.body, 'page text', 20000, 'body'); if (body.length < 10) throw new UserError('Please write the page text (at least 10 characters).', 'body'); return { slug, d: { title: str(b.title, 'title', 2, 80, 'title'), body, footer: bool(b.footer) }, published: bool(b.published) }; };
  R.post('/pages', need('pages', 'add'), H((req, res) => { const x = cleanPage(B(req), true); db.prepare('INSERT INTO pages (slug, data, published, updated) VALUES (?,?,?,?)').run(x.slug, JSON.stringify(x.d), x.published ? 1 : 0, now()); changed(); log(req, 'pages', 'add', x.slug, `Added page ${x.d.title}`); res.json({ slug: x.slug }); }));
  R.put('/pages/:slug', need('pages', 'edit'), H((req, res) => { const r = db.prepare('SELECT * FROM pages WHERE slug=?').get(req.params.slug); if (!r) throw new UserError('This page was not found.', null, 404, 'NOT_FOUND'); const x = cleanPage(Object.assign({}, B(req), { slug: r.slug }), false); db.prepare('UPDATE pages SET data=?, published=?, updated=? WHERE slug=?').run(JSON.stringify(x.d), x.published ? 1 : 0, now(), r.slug); changed(); log(req, 'pages', 'edit', r.slug, `Edited page ${x.d.title}`); res.json({ ok: true }); }));
  R.delete('/pages/:slug', need('pages', 'delete'), H((req, res) => { const r = db.prepare('SELECT * FROM pages WHERE slug=?').get(req.params.slug); if (!r) throw new UserError('This page was not found.', null, 404, 'NOT_FOUND'); db.prepare('DELETE FROM pages WHERE slug=?').run(r.slug); changed(); log(req, 'pages', 'delete', r.slug, `Deleted page ${J(r.data, {}).title}`); res.json({ ok: true }); }));

  /* ---------- bulk quotes ---------- */
  const QS = ['new', 'contacted', 'quoted', 'won', 'lost'];
  function quoteList(q) { let L = db.prepare('SELECT * FROM quotes ORDER BY created DESC').all(); const s = V.squash(q.q).toLowerCase(); if (s) L = L.filter(x => (x.name + ' ' + x.mobile + ' ' + x.product + ' ' + (x.email || '') + ' ' + (x.note || '')).toLowerCase().includes(s)); if (QS.includes(q.status)) L = L.filter(x => (x.status || 'new') === q.status); return L.map(x => Object.assign(x, { status: x.status || 'new' })); }
  R.get('/city-requests', need('quotes', 'view'), (req, res) => {
    let rows = []; try { rows = db.prepare('SELECT * FROM city_requests ORDER BY created DESC LIMIT 2000').all(); } catch (e) { }
    const by = {}; for (const r of rows) { const k = (r.city || 'PIN ' + r.pin).toLowerCase(); const x = by[k] || (by[k] = { city: r.city || '', pins: new Set(), n: 0, people: new Set(), value: 0, last: 0 }); x.n++; x.pins.add(r.pin); x.people.add(r.mobile); x.value += r.total || 0; x.last = Math.max(x.last, r.created); }
    res.json({ cities: Object.values(by).map(x => ({ city: x.city, pins: [...x.pins], requests: x.n, people: x.people.size, value: x.value, last: x.last })).sort((a, b) => b.people - a.people), rows: rows.slice(0, 300) });
  });
  R.get('/quotes', need('quotes', 'view'), (req, res) => { const L = quoteList(req.query), p = paging(req.query); res.json({ rows: L.slice(p.off, p.off + p.per), total: L.length, page: p.page, per: p.per, statuses: QS }); });
  R.get('/quotes.csv', need('quotes', 'export'), (req, res) => { const L = quoteList(req.query); log(req, 'quotes', 'export', '', `Downloaded ${L.length} quote requests`); csv(res, 'quotes', ['Date', 'Name', 'Mobile', 'Email', 'Product', 'Quantity', 'Details', 'Status', 'Our note'], L.map(x => [when(x.created), x.name, x.mobile, x.email, x.product, x.qty, x.note, x.status, x.admin_note || ''])); });
  R.put('/quotes/:id', need('quotes', 'edit'), H((req, res) => { const r = db.prepare('SELECT * FROM quotes WHERE id=?').get(+req.params.id); if (!r) throw new UserError('This request was not found.', null, 404, 'NOT_FOUND'); const b = B(req); if (!QS.includes(b.status)) throw new UserError('Please choose a status.', 'status'); const note = str(b.admin_note, 'note', 0, 300, 'admin_note', true); db.prepare('UPDATE quotes SET status=?, admin_note=?, done=? WHERE id=?').run(b.status, note, ['won', 'lost'].includes(b.status) ? 1 : 0, r.id); log(req, 'quotes', 'edit', 'quote ' + r.id, `${r.name}: ${r.status || 'new'} → ${b.status}`); res.json({ ok: true }); }));
  R.post('/quotes/bulk', need('quotes', 'edit'), H((req, res) => { const b = B(req), ids = Array.isArray(b.ids) ? b.ids.map(Number) : []; if (!ids.length) throw new UserError('Please tick at least one request.'); if (b.action === 'delete') { if (!can(req.admin, 'quotes', 'delete')) throw new UserError('Your role cannot delete requests.', null, 403, 'FORBIDDEN'); ids.forEach(id => db.prepare('DELETE FROM quotes WHERE id=?').run(id)); log(req, 'quotes', 'delete', '', `Deleted ${ids.length} quote requests`); return res.json({ done: ids, failed: [] }); } if (!QS.includes(b.action)) throw new UserError('Please choose a status.'); ids.forEach(id => db.prepare('UPDATE quotes SET status=?, done=? WHERE id=?').run(b.action, ['won', 'lost'].includes(b.action) ? 1 : 0, id)); log(req, 'quotes', 'edit', '', `Marked ${ids.length} requests as ${b.action}`); res.json({ done: ids, failed: [] }); }));
  R.delete('/quotes/:id', need('quotes', 'delete'), H((req, res) => { const r = db.prepare('SELECT * FROM quotes WHERE id=?').get(+req.params.id); if (!r) throw new UserError('This request was not found.', null, 404, 'NOT_FOUND'); db.prepare('DELETE FROM quotes WHERE id=?').run(r.id); log(req, 'quotes', 'delete', 'quote ' + r.id, `Deleted request from ${r.name}`); res.json({ ok: true }); }));

  /* ---------- settings ---------- */
  const SECRET_KEYS = { payment: ['rzpSecret', 'rzpWebhook'], notify: ['smtpPass', 'sms'] };
  const mask = v => v ? '•••• ' + String(v).slice(-4) : '';
  const SET = {
    site: b => ({ name: str(b.name, 'website name', 2, 40, 'name'), tagline: str(b.tagline, 'tagline', 0, 80, 'tagline', true), by: str(b.by, '“operated by” line', 0, 80, 'by', true), legal: str(b.legal, 'legal business name', 2, 80, 'legal'), gstin: (() => { const g = String(b.gstin || '').trim().toUpperCase(); if (g && !/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(g)) throw new UserError('GSTIN must be 15 characters, like 24ABCDE1234F1Z5.', 'gstin'); return g; })(), web: str(b.web, 'website address', 0, 60, 'web', true), owner: str(b.owner, 'owner (proprietor) name', 0, 80, 'owner', true), grievanceName: str(b.grievanceName, 'grievance officer name', 0, 80, 'grievanceName', true), grievanceEmail: (() => { const e = String(b.grievanceEmail || '').trim(); if (e) check(V.email(e), 'grievanceEmail'); return e; })(), grievancePhone: (() => { const v = String(b.grievancePhone || '').replace(/[\s-]/g, ''); if (v && !/^(\+91)?[6-9]\d{9}$|^0\d{9,11}$/.test(v)) throw new UserError('Grievance officer phone must be a 10 digit mobile or a landline with STD code.', 'grievancePhone'); return v; })(), logo: b.logo ? imgUrl(b.logo, 'logo') : '', theme: (() => { const t = b.theme || 'navy'; if (!['navy', 'green'].includes(t)) throw new UserError('Please choose a colour theme from the list.', 'theme'); return t; })() }),
    contact: b => { check(V.mobile(b.whatsapp, 'WhatsApp number'), 'whatsapp'); check(V.email(b.email), 'email'); return { phone: str(b.phone, 'phone to show', 10, 20, 'phone'), whatsapp: '91' + V.mobileOf(b.whatsapp), email: String(b.email).trim(), address: str(b.address, 'address', 10, 160, 'address'), hoursText: str(b.hoursText, 'opening hours', 3, 60, 'hoursText') }; },
    social: b => Object.fromEntries(['google', 'facebook', 'instagram', 'youtube', 'x', 'linkedin'].map(k => { const v = String(b[k] || '').trim(); if (v && (!/^https:\/\/[^\s<>"]+$/.test(v) || v.length > 300)) throw new UserError('Social links must start with https:// and be at most 300 characters.', k); return [k, v]; })),
    shipping: b => { const o = { home: bool(b.home), fee: int(b.fee, 0, 5000, 'Delivery charge', 'fee'), pickup: bool(b.pickup), urgent: bool(b.urgent), urgentKm: num(b.urgentKm, 0.5, 50, 'Urgent delivery distance (km)', 'urgentKm'), urgentMins: int(b.urgentMins, 10, 300, 'Urgent delivery time (minutes)', 'urgentMins'), zoneName: str(b.zoneName, 'city name', 2, 40, 'zoneName'), areaTitle: str(b.areaTitle, 'footer heading', 0, 70, 'areaTitle', true), footAreas: (() => { const L = (Array.isArray(b.footAreas) ? b.footAreas : String(b.footAreas || '').split('\n')).map(x => V.squash(x)).filter(Boolean); if (L.length > 20) throw new UserError('Please list up to 20 areas.', 'footAreas'); if (L.some(x => x.length > 40 || /[<>{}]/.test(x))) throw new UserError('Each area name can be up to 40 letters.', 'footAreas'); return L; })(), zoneLat: num(b.zoneLat, 6, 38, 'City centre latitude', 'zoneLat'), zoneLng: num(b.zoneLng, 68, 98, 'City centre longitude', 'zoneLng'), zoneKm: num(b.zoneKm, 1, 100, 'Delivery area radius (km)', 'zoneKm'), pin: String(b.pin || '').trim(), studioLat: num(b.studioLat, 6, 38, 'Studio latitude', 'studioLat'), studioLng: num(b.studioLng, 68, 98, 'Studio longitude', 'studioLng'), studioAddress: str(b.studioAddress, 'studio address', 10, 160, 'studioAddress'), open: num(b.open, 0, 23.5, 'Opening hour', 'open'), close: num(b.close, 0.5, 24, 'Closing hour', 'close'), areas: (Array.isArray(b.areas) ? b.areas : String(b.areas || '').split(',')).map(x => V.squash(x)).filter(Boolean).slice(0, 30) };
      if (!/^\d{1,6}$/.test(o.pin)) throw new UserError('Pincode start must be 1 to 6 digits, like 363.', 'pin'); if (o.close <= o.open) throw new UserError('Closing hour must be after opening hour.', 'close'); if (!o.home && !o.pickup) throw new UserError('Keep at least one of home delivery or pickup switched on.', 'home'); if (CAT.studioKm ? false : false) return o;
      const d = (() => { const R2 = 6371, r = x => x * Math.PI / 180, a = Math.sin(r(o.studioLat - o.zoneLat) / 2) ** 2 + Math.cos(r(o.zoneLat)) * Math.cos(r(o.studioLat)) * Math.sin(r(o.studioLng - o.zoneLng) / 2) ** 2; return 2 * R2 * Math.asin(Math.sqrt(a)); })();
      if (d > o.zoneKm) throw new UserError(`The studio is ${d.toFixed(1)} km from the city centre, outside the ${o.zoneKm} km delivery area. Please check the numbers.`, 'studioLat'); return o; },
    payment: (b, old) => { const o = { online: bool(b.online), cod: bool(b.cod), studio: bool(b.studio), rzpKey: String(b.rzpKey || '').trim(), rzpSecret: keepSecret(b.rzpSecret, old.rzpSecret), rzpWebhook: keepSecret(b.rzpWebhook, old.rzpWebhook), pendingHours: int(b.pendingHours, 1, 168, 'Cancel unpaid orders after (hours)', 'pendingHours') };
      if (o.rzpKey && !/^rzp_(test|live)_[A-Za-z0-9]{8,32}$/.test(o.rzpKey)) throw new UserError('Razorpay Key ID looks like rzp_live_XXXXXXXX. Please copy it again from Razorpay › Settings › API keys.', 'rzpKey');
      if (o.rzpKey && !o.rzpSecret) throw new UserError('Please add the Razorpay Key Secret too.', 'rzpSecret'); if (o.online && !(o.rzpKey && o.rzpSecret)) throw new UserError('To switch on online payment, add the Razorpay Key ID and Key Secret.', 'rzpKey');
      if (!o.online && !o.cod && !o.studio) throw new UserError('Keep at least one way to pay switched on.', 'cod'); return o; },
    tax: b => { const g = num(b.gst, 0, 40, 'GST rate (%)', 'gst'); if (![0, 3, 5, 18, 40].includes(g)) throw new UserError('GST rate must be 0, 3, 5, 18 or 40 percent.', 'gst'); const hsn = String(b.hsn || '').trim(); if (hsn && !/^\d{4,8}$/.test(hsn)) throw new UserError('HSN code must be 4 to 8 digits.', 'hsn'); return { gst: g, hsn, inclusive: false }; },
    invoice: b => ({ title: str(b.title, 'invoice title', 0, 30, 'title', true), footer: str(b.footer, 'footer note', 0, 160, 'footer', true), signatory: str(b.signatory, 'signatory line', 0, 40, 'signatory', true), thermal: ['58', '80'].includes(String(b.thermal)) ? String(b.thermal) : '80', customerBill: ['thermal', 'a4', 'both'].includes(b.customerBill) ? b.customerBill : 'thermal' }),
    notify: (b, old) => { const o = { email: String(b.email || '').trim(), onOrder: bool(b.onOrder), onQuote: bool(b.onQuote), smtpHost: String(b.smtpHost || '').trim(), smtpPort: int(b.smtpPort || 587, 1, 65535, 'SMTP port', 'smtpPort'), smtpUser: String(b.smtpUser || '').trim(), smtpPass: keepSecret(b.smtpPass, old.smtpPass), smtpFrom: String(b.smtpFrom || '').trim(), sms: keepSecret(b.sms, old.sms), otpVia: ['sms', 'whatsapp', 'wa_sms'].includes(b.otpVia) ? b.otpVia : 'sms', waPhoneId: (() => { const v = String(b.waPhoneId || '').replace(/\s/g, ''); if (v && !/^\d{6,25}$/.test(v)) throw new UserError('WhatsApp phone number ID is a long number from Fast2SMS › WhatsApp › Manage numbers.', 'waPhoneId'); return v; })(), waTemplate: (() => { const v = String(b.waTemplate || '').trim(); if (v && !/^\d{1,12}$/.test(v)) throw new UserError('Template ID is the number shown next to the approved template in Fast2SMS.', 'waTemplate'); return v; })(), waVars: (() => { const v = String(b.waVars || '{code}').trim() || '{code}'; if (!v.includes('{code}') || v.length > 80) throw new UserError('Template values must contain {code}, like {code} or {code}|{code}.', 'waVars'); return v; })(), custMail: b.custMail === undefined ? old.custMail !== false : bool(b.custMail) }; if (o.otpVia !== 'sms' && !(o.waPhoneId && o.waTemplate)) throw new UserError('To send codes on WhatsApp, add the WhatsApp phone number ID and the template ID.', o.waPhoneId ? 'waTemplate' : 'waPhoneId');
      if (o.email) check(V.email(o.email), 'email'); if (o.smtpFrom) check(V.email(o.smtpFrom), 'smtpFrom'); if (o.smtpHost && !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(o.smtpHost)) throw new UserError('SMTP server looks like smtp.gmail.com.', 'smtpHost');
      if ((o.onOrder || o.onQuote) && o.email && !o.smtpHost) throw new UserError('To send emails, add the SMTP server details (from your email provider).', 'smtpHost'); return o; },
    student: b => { const ids = (Array.isArray(b.ids) ? b.ids : []).map(String).filter(id => CAT.product(id)), cats = (Array.isArray(b.cats) ? b.cats : []).map(String).filter(c => CAT.P.some(p => p.cat === c));
      const d = v => { v = String(v || '').trim(); if (v && !/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new UserError('Please choose a date from the calendar.', 'from'); return v; }, from = d(b.from), to = d(b.to);
      if (from && to && to < from) throw new UserError('The end date is before the start date.', 'to');
      const o = { on: bool(b.on), pct: int(b.pct, 1, 90, 'Discount (%)', 'pct'), max: int(b.max || 0, 0, 100000, 'Most discount (₹)', 'max'), min: int(b.min || 0, 0, 100000, 'Smallest order (₹)', 'min'), ids, cats, from, to, idCard: bool(b.idCard), withCoupon: bool(b.withCoupon), withOffer: bool(b.withOffer), perMonth: int(b.perMonth || 0, 0, 100, 'Times a month', 'perMonth'), label: str(b.label, 'banner text', 0, 60, 'label', true) };
      return o; }, /* no product or category ticked = the offer is on every product */
    methods: b => { const t = (k, l, mx) => str(b[k], l, 0, mx, k, true), o = {
        localName: str(b.localName, 'name for our home delivery', 2, 40, 'localName'), localNote: t('localNote', 'home delivery note', 120), free: int(b.free || 0, 0, 100000, 'Free home delivery above (₹)', 'free'), pickupName: str(b.pickupName, 'name for studio pickup', 2, 40, 'pickupName'),
        porterOn: bool(b.porterOn), porterName: str(b.porterName, 'Porter name', 2, 40, 'porterName'), porterFee: int(b.porterFee, 0, 5000, 'Porter charge (₹)', 'porterFee'), porterFree: int(b.porterFree || 0, 0, 100000, 'Free Porter above (₹)', 'porterFree'), porterCod: bool(b.porterCod), porterNote: t('porterNote', 'Porter note', 120),
        courierOn: bool(b.courierOn), courierName: str(b.courierName, 'courier name', 2, 40, 'courierName'), cover: b.cover === 'gujarat' ? 'gujarat' : 'india',
        feeGuj: int(b.feeGuj, 0, 5000, 'Courier charge in Gujarat (₹)', 'feeGuj'), feeOther: int(b.feeOther, 0, 5000, 'Courier charge in other states (₹)', 'feeOther'), courierFree: int(b.courierFree || 0, 0, 100000, 'Free courier above (₹)', 'courierFree'),
        dGuj: int(b.dGuj, 1, 30, 'Courier days in Gujarat', 'dGuj'), dOther: int(b.dOther, 1, 30, 'Courier days in other states', 'dOther'), courierCod: bool(b.courierCod), courierNote: t('courierNote', 'courier note', 120), soonMsg: t('soonMsg', 'message for other cities', 160), track: String(b.track || '').trim(), porterCos: coList(b.porterCos, 'porterCos'), courierCos: coList(b.courierCos, 'courierCos') };
      const pub = [o.porterName, o.porterNote, o.courierName, o.courierNote, o.localName, o.localNote].join(' ').toLowerCase(), cos = [...o.porterCos, ...o.courierCos].map(x => x.split('=')[0].trim().toLowerCase()).filter(x => x.length > 2);
      const leak = cos.find(c => new RegExp('(^|[^a-z])' + c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '($|[^a-z])').test(pub)); if (leak) throw new UserError(`“${leak}” is a delivery company name. Customers should not see it, so please remove it from the names and notes. Keep it only in the company list.`, /porter/.test(leak) ? 'porterName' : 'courierNote');
      if (o.track && (!/^https:\/\/[^\s<>"]+$/.test(o.track) || !o.track.includes('{no}') || o.track.length > 200)) throw new UserError('Tracking link must start with https:// and contain {no} where the tracking number goes.', 'track');
      if (o.dOther < o.dGuj) throw new UserError('Other states usually take at least as long as Gujarat. Please check the days.', 'dOther'); return o; },
    login: b => { const id = String(b.googleId || '').trim(); if (id && !/^[0-9]{6,20}-[a-z0-9]{10,64}\.apps\.googleusercontent\.com$/.test(id)) throw new UserError('The Google Client ID looks like 1234567890-abc123def456.apps.googleusercontent.com. Copy it from Google Cloud › Credentials.', 'googleId');
      if (bool(b.google) && !id) throw new UserError('To switch on Google sign in, add the Google Client ID first.', 'googleId'); return { google: bool(b.google), googleId: id }; },
    general: b => ({ open: bool(b.open), closedMsg: str(b.closedMsg, 'closed message', 0, 160, 'closedMsg', true), keepDays: int(b.keepDays, 1, 30, 'Keep photos for (days)', 'keepDays'), topbar: str(b.topbar, 'top bar text', 0, 120, 'topbar', true), heroPill: str(b.heroPill, 'small line above the headline', 0, 60, 'heroPill', true), heroTitle: str(b.heroTitle, 'headline', 10, 80, 'heroTitle'), heroLead: str(b.heroLead, 'line under the headline', 10, 220, 'heroLead') })
  };
  /* admin-only list of delivery companies: "Name" or "Name = https://tracking link with {no}" */
  function coList(v, k) { const L = (Array.isArray(v) ? v : String(v || '').split('\n')).map(x => String(x).trim()).filter(Boolean); if (L.length > 20) throw new UserError('Keep up to 20 companies.', k);
    L.forEach(x => { const [n, u] = x.split('=').map(y => y.trim()); if (!n || n.length > 40 || !/^[\w .&'()-]+$/.test(n)) throw new UserError(`Company name “${n || x}” should be 1 to 40 letters.`, k); if (u && (!/^https:\/\/[^\s<>"]+$/.test(u) || u.length > 200)) throw new UserError(`Tracking link for ${n} must start with https://`, k); }); return L; }
  function keepSecret(v, old) { const s = String(v == null ? '' : v).trim(); if (!s || s.startsWith('••••')) return old || ''; if (s === '-') return ''; return s; }
  const SET_PERM = { login: 'settings', payment: 'settings', notify: 'settings', site: 'settings', contact: 'settings', social: 'settings', shipping: 'settings', methods: 'settings', student: 'marketing', tax: 'settings', invoice: 'settings', general: 'settings' };
  R.get('/settings', need('settings', 'view'), (req, res) => {
    const out = {}; for (const k in SET) { const v = Object.assign({}, store.getS(k, {})); (SECRET_KEYS[k] || []).forEach(s => { v[s] = mask(v[s]); }); out[k] = v; }
    res.json({ settings: out, rzpOn: RZP().on });
  });
  R.put('/settings/:group', need('settings', 'edit'), H((req, res) => {
    const g = req.params.group; if (!SET[g]) throw new UserError('Unknown settings group.', null, 404, 'NOT_FOUND');
    const old = store.getS(g, {}), next = Object.assign({}, old, SET[g](B(req), old));
    if (g === 'general' && old.keepDays && next.keepDays < old.keepDays && !bool(B(req).confirmShorter)) throw new UserError(`Making the photo keep time shorter (${old.keepDays} → ${next.keepDays} days) deletes older photos at the next hourly clean-up. Tick “I understand” to confirm.`, 'keepDays', 409, 'CONFIRM');
    store.setS(g, next); changed();
    const diff = Object.keys(next).filter(k => JSON.stringify(old[k]) !== JSON.stringify(next[k])).map(k => (SECRET_KEYS[g] || []).includes(k) ? `${k} (changed)` : k);
    log(req, 'settings', 'edit', g, `Settings › ${g}: ${diff.join(', ') || 'no change'}`); res.json({ ok: true });
  }));
  /* customer order emails: preview any order's email, and send one again */
  const MAIL_KINDS = ['placed', 'printing', 'ready', 'out', 'delivered', 'cancelled', 'refund'];
  app.get('/admin/email-preview/:id', (req, res, next) => adminAuth(req, { status: c => ({ json: j => res.status(c).send(j.error) }) }, next), (req, res) => {
    if (!can(req.admin, 'orders', 'view') || !finOK(req)) return res.status(403).send('Your role cannot see order emails.');
    const k = MAIL_KINDS.includes(req.query.kind) ? req.query.kind : 'placed', h = X.OM && X.OM.preview(String(req.params.id), k);
    if (!h) return res.status(404).send('Order not found'); res.set('Cache-Control', 'no-store').type('html').send(h);
  });
  R.post('/orders/:id/email', need('orders', 'edit'), H(async (req, res) => {
    const r = getOrder(req.params.id), k = String(B(req).kind || ''); if (!MAIL_KINDS.includes(k) || k === 'refund') throw new UserError('Please choose which email to send.', 'kind');
    const o = orderOut(r), to = o.email || (db.prepare('SELECT email FROM users WHERE mobile=?').get(r.mobile) || {}).email;
    if (!to) throw new UserError('This customer has no email address.', 'kind');
    const n = store.getS('notify', {}); if (!n.smtpHost) throw new UserError('Email is not set up. Add the SMTP details in Settings › Notifications.', 'kind');
    if (n.custMail === false) throw new UserError('Customer emails are switched off in Settings › Notifications.', 'kind');
    db.prepare("DELETE FROM mail_log WHERE order_id=? AND kind IN (?, 'pickup')").run(r.id, k);
    const ok = await X.OM.send(r.id, k); if (!ok) throw new UserError('The email could not be sent. See the activity history on this order for the reason.', 'kind', 502, 'MAIL');
    log(req, 'orders', 'email', r.id, `Sent the “${k}” email again to ${to}`); res.json({ ok: true, to });
  }));
  R.post('/settings/test-email', need('settings', 'edit'), H(async (req, res) => {
    const n = store.getS('notify', {}); if (!n.email || !n.smtpHost) throw new UserError('Please save the notification email and SMTP server first.');
    await mail(n.email, `Test email from ${store.getS('site', {}).name} admin panel`, 'If you can read this, new order and quote emails will reach you.').catch(e => { throw new UserError(`The email could not be sent: ${e.message}. Please check the SMTP details.`, 'smtpHost', 502, 'SMTP'); });
    log(req, 'settings', 'test-email', '', 'Sent a test email'); res.json({ ok: true });
  }));

  /* ---------- admin users and roles ---------- */
  const superCount = () => db.prepare('SELECT COUNT(*) n FROM admin_users u JOIN roles r ON r.id=u.role_id WHERE r.system=1 AND u.active=1').get().n;
  R.get('/users', need('users', 'view'), (req, res) => res.json({ rows: db.prepare('SELECT * FROM admin_users ORDER BY created').all().map(u => Object.assign(userOut(u), { perms: undefined, sessions: db.prepare('SELECT COUNT(*) n FROM admin_sessions WHERE user_id=?').get(u.id).n, locked: u.locked_until > now() })), roles: db.prepare('SELECT id, name, system FROM roles ORDER BY id').all() }));
  function cleanUser(b, id) {
    const username = String(b.username || '').trim().toLowerCase(); if (!/^[a-z0-9._-]{3,30}$/.test(username)) throw new UserError('Username must be 3–30 small letters, numbers, dots, dashes or underscores.', 'username');
    if (db.prepare('SELECT 1 FROM admin_users WHERE username=? AND id<>?').get(username, id || 0)) throw new UserError('This username is taken.', 'username');
    check(V.name(b.name), 'name'); check(V.email(b.email, true), 'email'); check(V.mobile(b.mobile, 'mobile number', true), 'mobile');
    const role = db.prepare('SELECT * FROM roles WHERE id=?').get(+b.role_id); if (!role) throw new UserError('Please choose a role.', 'role_id');
    const branch = b.branch_id ? +b.branch_id : null; if (branch && !db.prepare('SELECT 1 FROM branches WHERE id=?').get(branch)) throw new UserError('Please choose a branch from the list.', 'branch_id');
    return { username, name: V.squash(b.name), email: String(b.email || '').trim(), mobile: b.mobile ? V.mobileOf(b.mobile) : '', role, active: b.active === undefined ? true : bool(b.active), branch };
  }
  const guardSuper = (req, role) => { if (role.system && !req.admin.perms['*']) throw new UserError('Only a Super Admin can give the Super Admin role.', 'role_id', 403, 'FORBIDDEN'); };
  R.post('/users', need('users', 'add'), H((req, res) => {
    const b = B(req), x = cleanUser(b); guardSuper(req, x.role); check(pwRule(b.password, x.username), 'password');
    if (req.admin.branch) x.branch = req.admin.branch;
    const r = db.prepare('INSERT INTO admin_users (username, name, email, mobile, role_id, hash, active, must_change, created) VALUES (?,?,?,?,?,?,?,1,?)').run(x.username, x.name, x.email, x.mobile, x.role.id, bcrypt.hashSync(String(b.password), 10), x.active ? 1 : 0, now());
    db.prepare('UPDATE admin_users SET branch_id=? WHERE id=?').run(x.branch, r.lastInsertRowid);
    log(req, 'users', 'add', r.lastInsertRowid, `Added admin ${x.name} (${x.username}) as ${x.role.name}${x.branch ? ' · branch ' + x.branch : ''}`); res.json({ id: r.lastInsertRowid });
  }));
  R.put('/users/:id', need('users', 'edit'), H((req, res) => {
    const id = +req.params.id, old = db.prepare('SELECT * FROM admin_users WHERE id=?').get(id); if (!old) throw new UserError('This admin user was not found.', null, 404, 'NOT_FOUND');
    const x = cleanUser(B(req), id), oldRole = db.prepare('SELECT * FROM roles WHERE id=?').get(old.role_id); guardSuper(req, x.role); if (oldRole.system && !req.admin.perms['*']) throw new UserError('Only a Super Admin can change a Super Admin.', null, 403, 'FORBIDDEN');
    if (id === req.admin.id && (!x.active || x.role.id !== old.role_id)) throw new UserError('You cannot switch off or change the role of your own account. Ask another Super Admin.', 'role_id');
    if (oldRole.system && old.active && (!x.role.system || !x.active) && superCount() <= 1) throw new UserError('This is the last active Super Admin. Make someone else Super Admin first.', 'role_id');
    if (req.admin.branch) x.branch = req.admin.branch;
    db.prepare('UPDATE admin_users SET username=?, name=?, email=?, mobile=?, role_id=?, active=?, branch_id=? WHERE id=?').run(x.username, x.name, x.email, x.mobile, x.role.id, x.active ? 1 : 0, x.branch, id);
    if (!x.active) db.prepare('DELETE FROM admin_sessions WHERE user_id=?').run(id);
    log(req, 'users', 'edit', id, `Edited admin ${x.name}${old.role_id !== x.role.id ? ` · role ${oldRole.name} → ${x.role.name}` : ''}${!!old.active !== x.active ? (x.active ? ' · switched on' : ' · switched off') : ''}`); res.json({ ok: true });
  }));
  R.post('/users/:id/password', need('users', 'edit'), H((req, res) => {
    const id = +req.params.id, u = db.prepare('SELECT * FROM admin_users WHERE id=?').get(id); if (!u) throw new UserError('This admin user was not found.', null, 404, 'NOT_FOUND');
    if (db.prepare('SELECT system FROM roles WHERE id=?').get(u.role_id).system && !req.admin.perms['*']) throw new UserError('Only a Super Admin can reset a Super Admin password.', null, 403, 'FORBIDDEN');
    check(pwRule(B(req).password, u.username), 'password');
    db.prepare('UPDATE admin_users SET hash=?, must_change=1, fails=0, locked_until=0 WHERE id=?').run(bcrypt.hashSync(String(B(req).password), 10), id); db.prepare('DELETE FROM admin_sessions WHERE user_id=?').run(id);
    log(req, 'users', 'password', id, `Reset password for ${u.name}`); res.json({ ok: true });
  }));
  R.post('/users/:id/logout', need('users', 'edit'), H((req, res) => { const id = +req.params.id, n = db.prepare('DELETE FROM admin_sessions WHERE user_id=? AND token<>?').run(id, req.adminToken).changes; log(req, 'users', 'signout', id, `Signed out ${n} session(s)`); res.json({ ok: true, n }); }));
  R.delete('/users/:id', need('users', 'delete'), H((req, res) => {
    const id = +req.params.id, u = db.prepare('SELECT * FROM admin_users WHERE id=?').get(id); if (!u) throw new UserError('This admin user was not found.', null, 404, 'NOT_FOUND');
    if (id === req.admin.id) throw new UserError('You cannot delete your own account.');
    const role = db.prepare('SELECT * FROM roles WHERE id=?').get(u.role_id); if (role.system && !req.admin.perms['*']) throw new UserError('Only a Super Admin can delete a Super Admin.', null, 403, 'FORBIDDEN');
    if (role.system && u.active && superCount() <= 1) throw new UserError('This is the last active Super Admin and cannot be deleted.');
    db.prepare('DELETE FROM admin_sessions WHERE user_id=?').run(id); db.prepare('DELETE FROM admin_users WHERE id=?').run(id); log(req, 'users', 'delete', id, `Deleted admin ${u.name} (${u.username})`); res.json({ ok: true });
  }));
  R.get('/roles', need('roles', 'view'), (req, res) => res.json({ rows: db.prepare('SELECT * FROM roles ORDER BY id').all().map(r => ({ id: r.id, name: r.name, note: r.note || '', system: !!r.system, perms: rolePerms(r), users: db.prepare('SELECT COUNT(*) n FROM admin_users WHERE role_id=?').get(r.id).n })), modules: MODULES, actions: ACTIONS, help: ACTION_HELP, labels: ACTION_LABEL }));
  function cleanRole(b, id) {
    const name = str(b.name, 'role name', 2, 40, 'name'); if (db.prepare('SELECT 1 FROM roles WHERE lower(name)=lower(?) AND id<>?').get(name, id || 0)) throw new UserError('A role with this name exists.', 'name');
    const src = b.perms && typeof b.perms === 'object' ? b.perms : {}, perms = {};
    MODULES.forEach(([m, , acts]) => { const a = (Array.isArray(src[m]) ? src[m] : []).filter(x => acts.includes(x)); if (a.length && !a.includes('view')) a.unshift('view'); if (a.length) perms[m] = [...new Set(a)]; });
    if (!Object.keys(perms).length) throw new UserError('Please tick at least one permission.', 'perms');
    return { name, note: str(b.note, 'description', 0, 160, 'note', true), perms };
  }
  R.post('/roles', need('roles', 'add'), H((req, res) => { const x = cleanRole(B(req)); const r = db.prepare('INSERT INTO roles (name, note, perms, system, created) VALUES (?,?,?,0,?)').run(x.name, x.note, JSON.stringify(x.perms), now()); log(req, 'roles', 'add', r.lastInsertRowid, `Added role ${x.name}`, x.perms); res.json({ id: r.lastInsertRowid }); }));
  R.put('/roles/:id', need('roles', 'edit'), H((req, res) => { const id = +req.params.id, r = db.prepare('SELECT * FROM roles WHERE id=?').get(id); if (!r) throw new UserError('This role was not found.', null, 404, 'NOT_FOUND'); if (r.system) throw new UserError('The Super Admin role always has full access and cannot be changed.'); const x = cleanRole(B(req), id); db.prepare('UPDATE roles SET name=?, note=?, perms=? WHERE id=?').run(x.name, x.note, JSON.stringify(x.perms), id); log(req, 'roles', 'edit', id, `Changed role ${x.name}`, { before: J(r.perms, {}), after: x.perms }); res.json({ ok: true }); }));
  R.delete('/roles/:id', need('roles', 'delete'), H((req, res) => { const id = +req.params.id, r = db.prepare('SELECT * FROM roles WHERE id=?').get(id); if (!r) throw new UserError('This role was not found.', null, 404, 'NOT_FOUND'); if (r.system) throw new UserError('The Super Admin role cannot be deleted.'); const n = db.prepare('SELECT COUNT(*) n FROM admin_users WHERE role_id=?').get(id).n; if (n) throw new UserError(`${n} admin user${n > 1 ? 's have' : ' has'} this role. Give ${n > 1 ? 'them' : 'them'} another role first.`, null, 409, 'IN_USE'); db.prepare('DELETE FROM roles WHERE id=?').run(id); log(req, 'roles', 'delete', id, `Deleted role ${r.name}`); res.json({ ok: true }); }));

  /* ---------- activity log ---------- */
  function auditList(q) { const w = [], a = []; if (q.user) { w.push('user_id=?'); a.push(+q.user); } if (q.module) { w.push('module=?'); a.push(String(q.module)); } if (q.action) { w.push('action=?'); a.push(String(q.action)); } const f = dayStart(q.from), to = dayStart(q.to); if (f) { w.push('t >= ?'); a.push(f); } if (to) { w.push('t < ?'); a.push(to + 864e5); } const s = V.squash(q.q).toLowerCase(); if (s) { w.push('(lower(summary) LIKE ? OR lower(entity) LIKE ? OR lower(user_name) LIKE ?)'); a.push(`%${s}%`, `%${s}%`, `%${s}%`); } return { where: w.length ? 'WHERE ' + w.join(' AND ') : '', a }; }
  R.get('/audit', need('audit', 'view'), (req, res) => { const f = auditList(req.query), p = paging(req.query); res.json({ rows: db.prepare(`SELECT * FROM audit ${f.where} ORDER BY t DESC LIMIT ? OFFSET ?`).all(...f.a, p.per, p.off), total: db.prepare(`SELECT COUNT(*) n FROM audit ${f.where}`).get(...f.a).n, page: p.page, per: p.per, users: db.prepare('SELECT id, name FROM admin_users').all(), modules: [...MODULES.map(m => m[0]), 'auth', 'uploads'] }); });
  R.get('/audit.csv', need('audit', 'export'), (req, res) => { const f = auditList(req.query), L = db.prepare(`SELECT * FROM audit ${f.where} ORDER BY t DESC LIMIT 50000`).all(...f.a); log(req, 'audit', 'export', '', `Downloaded ${L.length} log entries`); csv(res, 'activity-log', ['When', 'Who', 'Area', 'Action', 'Item', 'What happened', 'IP'], L.map(x => [when(x.t), x.user_name, x.module, x.action, x.entity, x.summary, x.ip])); });

  /* ---------- branches (franchise) ---------- */
  const brOut = b => Object.assign({ id: b.id, name: b.name, active: !!b.active, created: b.created }, J(b.data, {}));
  function cleanBranch(b) {
    const name = V.squash(b.name); if (name.length < 2 || name.length > 60) throw new UserError('Please type the branch name (2 to 60 letters).', 'name');
    const pins = (Array.isArray(b.pins) ? b.pins : String(b.pins || '').split(/[\s,]+/)).map(x => String(x).trim()).filter(Boolean);
    const badPin = pins.find(p => !/^[1-9]\d{5}$/.test(p)); if (badPin) throw new UserError(`“${badPin}” is not a 6 digit pin code.`, 'pins');
    if (b.phone) check(V.mobile(b.phone, 'phone number', true), 'phone'); if (b.email) check(V.email(b.email, true), 'email');
    const pct = +b.share || 0; if (pct < 0 || pct > 100) throw new UserError('Owner share must be 0 to 100%.', 'share');
    return { name, data: { city: V.squash(b.city).slice(0, 40), pins: [...new Set(pins)].slice(0, 300), owner: V.squash(b.owner).slice(0, 60), phone: b.phone ? V.mobileOf(b.phone) : '', email: String(b.email || '').trim().slice(0, 80), address: V.squash(b.address).slice(0, 200), share: pct, note: V.squash(b.note).slice(0, 300) }, active: b.active === undefined ? true : bool(b.active) };
  }
  R.get('/branches', need('branches', 'view'), (req, res) => {
    const mon = new Date(); mon.setDate(1); mon.setHours(0, 0, 0, 0); const day = new Date(); day.setHours(0, 0, 0, 0);
    const stat = where => { const r = db.prepare(`SELECT COUNT(*) n, COALESCE(SUM(CASE WHEN status NOT IN ('cancelled','pending') THEN total END),0) amt, SUM(CASE WHEN created>=? THEN 1 ELSE 0 END) today, SUM(CASE WHEN status NOT IN ('delivered','cancelled') THEN 1 ELSE 0 END) open, SUM(CASE WHEN status='delivered' THEN 1 ELSE 0 END) done FROM orders WHERE created>=? AND ${where}`).get(day.getTime(), mon.getTime()); return { orders: r.n, amount: r.amt, today: r.today || 0, open: r.open || 0, delivered: r.done || 0 }; };
    const rows = db.prepare('SELECT * FROM branches ORDER BY name').all().filter(b => !req.admin.branch || b.id === req.admin.branch).map(b => Object.assign(brOut(b), { month: stat('branch=' + (+b.id)), staff: db.prepare('SELECT COUNT(*) n FROM admin_users WHERE branch_id=?').get(b.id).n }));
    res.json({ rows, main: req.admin.branch ? null : stat('branch IS NULL') });
  });
  R.post('/branches', need('branches', 'add'), H((req, res) => { if (req.admin.branch) throw new UserError('Only the head office can add branches.', null, 403, 'FORBIDDEN'); const x = cleanBranch(B(req)); const r = db.prepare('INSERT INTO branches (name, data, active, created) VALUES (?,?,?,?)').run(x.name, JSON.stringify(x.data), x.active ? 1 : 0, now()); log(req, 'branches', 'add', r.lastInsertRowid, `Added branch ${x.name} (${x.data.city})`); res.json({ id: r.lastInsertRowid }); }));
  R.put('/branches/:id', need('branches', 'edit'), H((req, res) => { if (req.admin.branch) throw new UserError('Only the head office can change branches.', null, 403, 'FORBIDDEN'); const id = +req.params.id; if (!db.prepare('SELECT 1 FROM branches WHERE id=?').get(id)) throw new UserError('This branch was not found.', null, 404, 'NOT_FOUND'); const x = cleanBranch(B(req)); db.prepare('UPDATE branches SET name=?, data=?, active=? WHERE id=?').run(x.name, JSON.stringify(x.data), x.active ? 1 : 0, id); log(req, 'branches', 'edit', id, `Changed branch ${x.name}${x.active ? '' : ' (switched off)'}`); res.json({ ok: true }); }));
  R.post('/orders/:id/branch', need('orders', 'manage'), H((req, res) => {
    if (req.admin.branch) throw new UserError('Only the head office can move orders between branches.', null, 403, 'FORBIDDEN');
    const r = getOrder(req.params.id), to = B(req).branch ? +B(req).branch : null; if (to && !db.prepare('SELECT 1 FROM branches WHERE id=?').get(to)) throw new UserError('Please choose a branch from the list.', 'branch');
    db.prepare('UPDATE orders SET branch=? WHERE id=?').run(to, r.id); log(req, 'orders', 'edit', r.id, `Moved order ${r.id} to ${to ? 'branch ' + to : 'head office'}`); res.json({ ok: true });
  }));
  if (X.PAY) X.PAY.admin(R, { need, H, log, UserError });
  if (X.BES) X.BES.admin(R, { need, H, log });
  if (X.RID) X.RID.admin(R, { need, H, log, UserError, now });
  if (X.BDAY) X.BDAY.admin(R, { need, H, log, UserError, now });
  if (X.SMP) X.SMP.admin(R, { need, H, log, UserError, multer });
  /* staff management, work assignment, production, vendors and team reports */
  const userEditGuard = (req, old, x) => {
    const oldRole = db.prepare('SELECT * FROM roles WHERE id=?').get(old.role_id) || {};
    guardSuper(req, x.role); if (oldRole.system && !req.admin.perms['*']) throw new UserError('Only a Super Admin can change a Super Admin.', null, 403, 'FORBIDDEN');
    if (old.id === req.admin.id && (!x.active || x.role.id !== old.role_id)) throw new UserError('You cannot switch off or change the role of your own account. Ask another Super Admin.', 'role_id');
    if (oldRole.system && old.active && (!x.role.system || !x.active) && superCount() <= 1) throw new UserError('This is the last active Super Admin. Make someone else Super Admin first.', 'role_id');
  };
  X.STAFF = require('./staff')(R, { db, need, can, H, log, UserError, now, J, V, check, str, int, B, csv, when, dayStart, CAT, store, setStatus, orderOut, cleanUser, guardSuper, pwRule, hash: p => bcrypt.hashSync(p, 10), userEditGuard });
  R.use((req, res) => bad(res, 404, 'This admin action was not found. Please refresh the page.', null, 'NOT_FOUND'));
  app.use('/admin/api', R);

  /* invoice print page (A4 or thermal), opened from the order page */
  app.get('/admin/invoice/:id', (req, res, next) => adminAuth(req, { status: c => ({ json: j => res.status(c).send(`<!doctype html><meta charset="utf-8"><body style="font:16px system-ui;padding:40px">${j.error} <a href="/admin">Open the admin panel</a>`) }) }, next), (req, res) => {
    if (!can(req.admin, 'orders', 'view')) return res.status(403).send('Your role cannot see orders.');
    if (!finOK(req)) return res.status(403).send('Your role cannot see bills (money is hidden for your role).');
    if (ownOnly(req) && !db.prepare('SELECT 1 FROM order_tasks WHERE order_id=? AND user_id=?').get(String(req.params.id), req.admin.id)) return res.status(404).send('Order not found');
    const r = db.prepare('SELECT * FROM orders WHERE id=?').get(req.params.id); if (!r) return res.status(404).send('Order not found');
    const def = store.getS('invoice', {}).thermal || '80', f = ['80', '58', 'a4'].includes(req.query.f) ? req.query.f : 'a4', th = f !== 'a4', id = encodeURIComponent(r.id), h = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const tab = (k, l) => `<a href="/admin/invoice/${id}?f=${k}"${k === f ? ' class="on"' : ''}>${l}</a>`;
    log(req, 'orders', 'invoice', r.id, `Opened ${th ? 'thermal' : 'A4'} bill`);
    res.send(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Invoice ${h(r.id)}</title>
  <style>body{margin:20px;background:#eef1f6;font:15px system-ui}.pg{background:#fff;max-width:${th ? 'max-content' : '820px'};margin:0 auto;padding:${th ? '0' : '28px'};box-shadow:0 2px 12px rgba(0,0,0,.08)}.bar{max-width:820px;margin:0 auto 12px;display:flex;gap:6px;align-items:center;flex-wrap:wrap}
  .bar a{padding:7px 12px;border:1.5px solid #cbd5e1;border-radius:8px;color:#0f172a;text-decoration:none;background:#fff}.bar a.on{background:#4f46e5;color:#fff;border-color:#4f46e5}.bar button{font:inherit;padding:8px 16px;border-radius:8px;border:0;background:#0f172a;color:#fff;cursor:pointer}.bar #dl{margin-left:auto;background:#4f46e5}
  @media print{body{margin:0;background:#fff}.pg{box-shadow:none;padding:0;max-width:none}.bar{display:none}@page{${th ? `size:${f}mm 297mm;margin:0` : 'size:A4;margin:12mm'}}}${CAT.INV_CSS}${CAT.THERM_CSS}</style>
  <div class="bar">${tab('a4', 'A4 bill')}${tab('80', 'Thermal 80 mm' + (def === '80' ? ' ★' : ''))}${tab('58', 'Thermal 58 mm' + (def === '58' ? ' ★' : ''))}<button id="dl" onclick="dl()">Download PDF</button><button class="pr" onclick="print()">Print</button></div>
  <div class="pg">${th ? CAT.thermal(orderOut(r), +f) : CAT.invoice(orderOut(r))}</div><style id="pz"></style><script>${th ? `(function(){var e=document.querySelector('.thr');document.getElementById('pz').textContent='@media print{@page{size:${f}mm '+(Math.ceil(e.offsetHeight*25.4/96)+6)+'mm;margin:0}}'})();` : ''}function dl(){var b=document.getElementById('dl'),pg=document.querySelector('.pg'),go=function(){var src=${th ? "document.querySelector('.thr')||pg" : 'pg'};b.disabled=true;b.textContent='Making PDF…';html2pdf().set({margin:${th ? 2 : 8},filename:'Invoice-${h(r.id)}.pdf',image:{type:'jpeg',quality:.96},html2canvas:{scale:2,backgroundColor:'#ffffff'},jsPDF:{unit:'mm',format:${th ? `[${+f},Math.ceil(src.offsetHeight*25.4/96)+8]` : "'a4'"},orientation:'portrait'}}).from(src).save().then(function(){b.disabled=false;b.textContent='Download PDF'})};if(window.html2pdf)return go();var s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/html2pdf.js@0.10.2/dist/html2pdf.bundle.min.js';s.onload=go;s.onerror=function(){alert('PDF download could not load. Use Print and choose Save as PDF.')};document.head.appendChild(s)}
  ${req.query.p === '1' ? 'onload=function(){print()};' : ''}${req.query.dl === '1' ? 'onload=function(){dl()};' : ''}</script>`);
  });
  /* the admin app itself */
  app.get(['/admin', '/admin/'], (req, res) => res.set('Cache-Control', 'no-cache').sendFile(path.join(__dirname, 'admin-ui', 'index.html')));
  app.use('/admin/assets', express.static(path.join(__dirname, 'admin-ui'), { maxAge: 0 }));

  /* ---------- email notifications ---------- */
  let mailer = null, mailerKey = '';
  function mail(to, subject, text) {
    const n = store.getS('notify', {}); if (!n.smtpHost) return Promise.reject(new Error('SMTP not set'));
    const k = [n.smtpHost, n.smtpPort, n.smtpUser, n.smtpPass].join('|');
    if (!mailer || mailerKey !== k) { mailer = require('nodemailer').createTransport({ host: n.smtpHost, port: +n.smtpPort || 587, secure: +n.smtpPort === 465, auth: n.smtpUser ? { user: n.smtpUser, pass: n.smtpPass } : undefined, connectionTimeout: 10000 }); mailerKey = k; }
    return mailer.sendMail({ from: n.smtpFrom || n.smtpUser, to, subject, text });
  }
  global.mpNotify = (event, d) => {
    const n = store.getS('notify', {}); if (!n.email || !n.smtpHost) return;
    if (event === 'order' && d.branch) { const b = db.prepare('SELECT * FROM branches WHERE id=?').get(d.branch), e = b && J(b.data, {}).email; if (e) mail(e, `New order ${d.id} for ${b.name} · ₹${d.total}`, `${d.name} (${d.mobile}) placed order ${d.id} for ₹${d.total}.\nOpen it in the admin panel.`).catch(x => console.error('Branch email failed:', x.message)); }
    if (event === 'order' && n.onOrder) mail(n.email, `New order ${d.id}${d.branchName ? ' · ' + d.branchName : ''} · ₹${d.total}${d.delivery === 'urgent' ? ' · URGENT' : ''}`, `${d.name} (${d.mobile}) placed order ${d.id} for ₹${d.total}.\n\n${(d.items || []).map(i => `- ${i.name} (${i.opt || ''}) x ${i.n}`).join('\n')}\n\nDelivery: ${d.delivery}. Payment: ${d.payMode}.\nOpen the admin panel: /admin#/orders/${d.id}`).catch(e => console.error('Order email failed:', e.message));
    if (event === 'biz' && n.onQuote) mail(n.email, `New business account request: ${d.org}`, `${d.contact} (${d.mobile}) asked for a business account.\n${d.org} · ${d.type} · ${d.city}${d.gstin ? ' · GSTIN ' + d.gstin : ''}\n${d.need || ''}\n\nApprove it in the admin panel: Business accounts.`).catch(e => console.error('Business email failed:', e.message));
    if (event === 'quote' && n.onQuote) mail(n.email, `New bulk quote request: ${d.product} x ${d.qty}`, `${d.name} (${d.mobile}) asked for ${d.qty} x ${d.product}.\n${d.note || ''}`).catch(e => console.error('Quote email failed:', e.message));
  };
};

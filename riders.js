// Own delivery riders (like quick-commerce apps): the admin adds riders and gives each order to a rider.
// Each rider opens a private link on the phone (/rider.html?k=...) that lists their orders, with call / map buttons,
// "Picked up" and "Delivered" (the customer tells the rider a 4-digit delivery code), and live location sharing.
// The customer's order page shows the rider, the delivery code and where the rider was last seen.
const crypto = require('crypto');

module.exports = function riders(app, X) {
  const { db, bad, body, J, setStatus, orderOut, V } = X;
  db.exec('CREATE TABLE IF NOT EXISTS riders (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, mobile TEXT NOT NULL, data TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, token TEXT NOT NULL, created INTEGER NOT NULL)');
  for (const c of ['rider INTEGER', 'dotp TEXT', 'rloc TEXT', 'rcash INTEGER', 'rsettled INTEGER']) { try { db.exec('ALTER TABLE orders ADD COLUMN ' + c); } catch (e) { } }

  const tok = () => crypto.randomBytes(18).toString('base64url');
  const otp = () => String(crypto.randomInt(1000, 10000));
  const out = r => Object.assign({ id: r.id, name: r.name, mobile: r.mobile, active: !!r.active, created: r.created }, J(r.data, {}));
  const byKey = k => { k = String(k || ''); return k.length >= 20 ? db.prepare('SELECT * FROM riders WHERE token=? AND active=1').get(k) : null; };
  const OPEN = "('confirmed','printing','ready','out')";
  const near = (a, b) => { if (!a || !b || a.lat == null || b.lat == null) return null; const R = 6371, d = x => x * Math.PI / 180, dl = d(b.lat - a.lat), dn = d(b.lng - a.lng), h = Math.sin(dl / 2) ** 2 + Math.cos(d(a.lat)) * Math.cos(d(b.lat)) * Math.sin(dn / 2) ** 2; return Math.round(2 * R * Math.asin(Math.sqrt(h)) * 10) / 10; };

  /* ---------- rider's phone ---------- */
  const rider = (req, res) => { const r = byKey(req.query.k || body(req).k); if (!r) bad(res, 401, 'This rider link is not valid any more. Please ask the shop for a new link.', null, 'RIDER'); return r; };
  const riderOrder = o => { const a = o.address || {}; return { id: o.id, status: o.status, name: o.name, mobile: o.mobile, address: [a.house, a.area, a.landmark, a.city, a.pin].filter(Boolean).join(', '), lat: a.lat, lng: a.lng, items: (o.items || []).reduce((s, i) => s + (+i.n || 0), 0), total: o.total, collect: o.payStatus === 'paid' ? 0 : o.total, eta: o.eta, urgent: o.delivery === 'urgent' }; };
  app.get('/api/rider/me', (req, res) => {
    const r = rider(req, res); if (!r) return;
    const L = db.prepare(`SELECT * FROM orders WHERE rider=? AND status IN ${OPEN} ORDER BY eta`).all(r.id).map(orderOut).map(riderOrder);
    const day = new Date(); day.setHours(0, 0, 0, 0);
    const done = db.prepare("SELECT COUNT(*) n, COALESCE(SUM(total),0) s FROM orders WHERE rider=? AND status='delivered' AND json_extract(history,'$[#-1].t')>=?").get(r.id, day.getTime());
    const cash = db.prepare("SELECT COUNT(*) n, COALESCE(SUM(rcash),0) s FROM orders WHERE rider=? AND rcash>0 AND rsettled IS NULL").get(r.id);
    res.json({ rider: { name: r.name, vehicle: J(r.data, {}).vehicle || '' }, orders: L, today: { delivered: done.n }, cash: { orders: cash.n, amount: cash.s } });
  });
  const mine = (req, res, r) => { const o = db.prepare('SELECT * FROM orders WHERE id=? AND rider=?').get(String(req.params.id || ''), r.id); if (!o) bad(res, 404, 'This order is not given to you.', null, 'NOT_FOUND'); return o; };
  app.post('/api/rider/orders/:id/picked', (req, res) => {
    const r = rider(req, res); if (!r) return; const o = mine(req, res, r); if (!o) return;
    if (!['confirmed', 'printing', 'ready', 'out'].includes(o.status)) return bad(res, 400, 'This order cannot be picked up now.', null, 'STATUS');
    if (o.status !== 'out') setStatus(o.id, 'out'); res.json({ ok: true });
  });
  app.post('/api/rider/orders/:id/delivered', (req, res) => {
    const r = rider(req, res); if (!r) return; const o = mine(req, res, r); if (!o) return;
    if (o.status !== 'out') return bad(res, 400, 'Tap “Picked up” first.', null, 'STATUS');
    const code = String(body(req).otp || '').trim();
    if (!o.dotp || code !== o.dotp) return bad(res, 400, 'The delivery code is not correct. Ask the customer for the 4-digit code on their order page.', 'otp', 'OTP');
    const n = J(o.notes, []); const oo = orderOut(o); if (oo.payStatus !== 'paid') n.unshift({ t: Date.now(), by: 'Rider ' + r.name, text: `Collected ₹${o.total} cash on delivery` });
    setStatus(o.id, 'delivered', { notes: JSON.stringify(n), rcash: oo.payStatus !== 'paid' ? Math.round(+o.total || 0) : 0 }); res.json({ ok: true });
  });
  /* customer not at home, wrong address, refused...: the order goes back to the shop with the reason */
  const WHY = { away: 'Customer not available', phone: 'Customer not picking up the phone', address: 'Address not found', refused: 'Customer refused the order', later: 'Customer asked for another time', other: 'Other reason' };
  app.post('/api/rider/orders/:id/failed', (req, res) => {
    const r = rider(req, res); if (!r) return; const o = mine(req, res, r); if (!o) return;
    if (o.status !== 'out') return bad(res, 400, 'Only an order on the way can be marked “could not deliver”.', null, 'STATUS');
    const b = body(req), why = WHY[b.why]; if (!why) return bad(res, 400, 'Please choose a reason.', 'why', 'WHY');
    const extra = V.squash(b.note).slice(0, 200), n = J(o.notes, []);
    n.unshift({ t: Date.now(), by: 'Rider ' + r.name, text: `Could not deliver: ${why}${extra ? ' (' + extra + ')' : ''}. Order brought back to the shop.` });
    db.prepare("UPDATE orders SET status='ready', notes=?, rider=NULL, rloc=NULL WHERE id=?").run(JSON.stringify(n), o.id);
    const h = J(o.history, []); h.push({ s: 'ready', t: Date.now(), note: 'Delivery failed: ' + why }); db.prepare('UPDATE orders SET history=? WHERE id=?').run(JSON.stringify(h), o.id);
    res.json({ ok: true });
  });
  app.post('/api/rider/location', (req, res) => {
    const r = rider(req, res); if (!r) return; const b = body(req), lat = +b.lat, lng = +b.lng;
    if (!(lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180)) return bad(res, 400, 'Location could not be read.', null, 'LOC');
    const loc = JSON.stringify({ lat: Math.round(lat * 1e5) / 1e5, lng: Math.round(lng * 1e5) / 1e5, t: Date.now() });
    const d = J(r.data, {}); d.loc = J(loc, {}); db.prepare('UPDATE riders SET data=? WHERE id=?').run(JSON.stringify(d), r.id);
    db.prepare("UPDATE orders SET rloc=? WHERE rider=? AND status='out'").run(loc, r.id); res.json({ ok: true });
  });

  /* what the customer sees on the order page */
  const forCustomer = (r, o) => {
    if (!r.rider || !['out', 'ready', 'printing', 'confirmed'].includes(r.status)) return o;
    o.dcode = r.status === 'out' || r.status === 'ready' ? (r.dotp || '') : '';
    const L = J(r.rloc, null); if (L && r.status === 'out' && Date.now() - L.t < 2 * 3600e3) { o.rloc = L; const a = o.address || {}; o.rkm = near(L, a); }
    return o;
  };

  /* ---------- admin ---------- */
  function admin(R, A) {
    const { need, H, log, UserError, now } = A;
    const clean = b => {
      const name = V.squash(b.name); if (name.length < 2 || name.length > 60) throw new UserError('Please type the rider name.', 'name');
      const m = String(b.mobile || '').replace(/\D/g, '').replace(/^91(?=\d{10}$)/, ''); if (!/^[6-9]\d{9}$/.test(m)) throw new UserError('Please type a 10 digit mobile number.', 'mobile');
      const br = b.branch ? +b.branch : null; if (br && !db.prepare('SELECT 1 FROM branches WHERE id=?').get(br)) throw new UserError('Please choose a branch from the list.', 'branch');
      return { name, mobile: m, data: { vehicle: V.squash(b.vehicle).slice(0, 40), area: V.squash(b.area).slice(0, 80), branch: br, note: V.squash(b.note).slice(0, 200) }, active: b.active === undefined ? true : !!b.active && b.active !== 'false' };
    };
    R.get('/riders', need('orders', 'view'), (req, res) => {
      const day = new Date(); day.setHours(0, 0, 0, 0);
      const rows = db.prepare('SELECT * FROM riders ORDER BY active DESC, name').all().map(r => { const o = out(r); if (req.admin.branch && o.branch !== req.admin.branch) return null;
        const st = db.prepare(`SELECT SUM(CASE WHEN status IN ${OPEN} THEN 1 ELSE 0 END) open, SUM(CASE WHEN status='delivered' AND json_extract(history,'$[#-1].t')>=? THEN 1 ELSE 0 END) today, COALESCE(SUM(CASE WHEN rcash>0 AND rsettled IS NULL THEN rcash ELSE 0 END),0) cash FROM orders WHERE rider=?`).get(day.getTime(), r.id);
        return Object.assign(o, { open: st.open || 0, today: st.today || 0, cash: st.cash || 0, link: '/rider.html?k=' + r.token }); }).filter(Boolean);
      res.json({ rows });
    });
    R.post('/riders', need('orders', 'manage'), H((req, res) => { const x = clean(body(req)); if (req.admin.branch) x.data.branch = req.admin.branch; const r = db.prepare('INSERT INTO riders (name, mobile, data, active, token, created) VALUES (?,?,?,?,?,?)').run(x.name, x.mobile, JSON.stringify(x.data), x.active ? 1 : 0, tok(), now()); log(req, 'orders', 'add', 'rider-' + r.lastInsertRowid, `Added delivery rider ${x.name}`); res.json({ id: r.lastInsertRowid }); }));
    R.put('/riders/:id', need('orders', 'manage'), H((req, res) => { const id = +req.params.id, old = db.prepare('SELECT * FROM riders WHERE id=?').get(id); if (!old) throw new UserError('This rider was not found.', null, 404, 'NOT_FOUND'); const x = clean(body(req)); x.data.loc = J(old.data, {}).loc; if (req.admin.branch) x.data.branch = req.admin.branch; db.prepare('UPDATE riders SET name=?, mobile=?, data=?, active=? WHERE id=?').run(x.name, x.mobile, JSON.stringify(x.data), x.active ? 1 : 0, id); log(req, 'orders', 'edit', 'rider-' + id, `Changed delivery rider ${x.name}${x.active ? '' : ' (switched off)'}`); res.json({ ok: true }); }));
    R.post('/riders/:id/new-link', need('orders', 'manage'), H((req, res) => { const id = +req.params.id; if (!db.prepare('SELECT 1 FROM riders WHERE id=?').get(id)) throw new UserError('This rider was not found.', null, 404, 'NOT_FOUND'); const t = tok(); db.prepare('UPDATE riders SET token=? WHERE id=?').run(t, id); log(req, 'orders', 'edit', 'rider-' + id, 'Made a new rider link (old link stopped)'); res.json({ link: '/rider.html?k=' + t }); }));
    /* the rider handed over the cash collected on delivery */
    R.post('/riders/:id/cash-received', need('orders', 'manage'), H((req, res) => {
      const id = +req.params.id, r = db.prepare('SELECT * FROM riders WHERE id=?').get(id); if (!r) throw new UserError('This rider was not found.', null, 404, 'NOT_FOUND');
      if (req.admin.branch && J(r.data, {}).branch !== req.admin.branch) throw new UserError('This rider is not in your branch.', null, 403, 'FORBIDDEN');
      const s = db.prepare('SELECT COUNT(*) n, COALESCE(SUM(rcash),0) s FROM orders WHERE rider=? AND rcash>0 AND rsettled IS NULL').get(id);
      if (!s.n) throw new UserError('This rider has no cash to hand over.', null, 400, 'NONE');
      db.prepare('UPDATE orders SET rsettled=? WHERE rider=? AND rcash>0 AND rsettled IS NULL').run(now(), id);
      log(req, 'orders', 'edit', 'rider-' + id, `Received ₹${s.s} cash from rider ${r.name} (${s.n} orders)`); res.json({ ok: true, amount: s.s, orders: s.n });
    }));
    R.get('/orders/:id/rider', need('orders', 'view'), (req, res) => {
      const o = db.prepare('SELECT rider, dotp, rloc, status FROM orders WHERE id=?').get(String(req.params.id)); if (!o) return bad(res, 404, 'This order was not found.', null, 'NOT_FOUND');
      const r = o.rider ? db.prepare('SELECT id, name, mobile FROM riders WHERE id=?').get(o.rider) : null;
      res.json({ rider: r, dcode: o.dotp || '', loc: J(o.rloc, null) });
    });
    /* give an order to a rider: fills the delivery person and makes the customer's delivery code */
    R.post('/orders/:id/rider', need('orders', 'edit'), H((req, res) => {
      const o = db.prepare('SELECT * FROM orders WHERE id=?').get(String(req.params.id)); if (!o) throw new UserError('This order was not found.', null, 404, 'NOT_FOUND');
      const oo = orderOut(o); if (oo.delivery === 'pickup' || oo.shipBy === 'courier') throw new UserError('Riders are for our own delivery, not pickup or courier orders.', 'rider');
      if (['delivered', 'cancelled'].includes(o.status)) throw new UserError('This order is already finished.', 'rider');
      const rid = body(req).rider ? +body(req).rider : null;
      if (!rid) { db.prepare('UPDATE orders SET rider=NULL WHERE id=?').run(o.id); log(req, 'orders', 'edit', o.id, `Took rider off order ${o.id}`); return res.json({ ok: true }); }
      const r = db.prepare('SELECT * FROM riders WHERE id=? AND active=1').get(rid); if (!r) throw new UserError('Please choose an active rider.', 'rider');
      if (req.admin.branch && J(r.data, {}).branch && J(r.data, {}).branch !== req.admin.branch) throw new UserError('This rider is not in your branch.', 'rider');
      const P = Object.assign({}, J(o.partner, {}), { name: r.name, phone: r.mobile });
      db.prepare('UPDATE orders SET rider=?, partner=?, dotp=COALESCE(dotp, ?) WHERE id=?').run(r.id, JSON.stringify(P), otp(), o.id);
      log(req, 'orders', 'edit', o.id, `Gave order ${o.id} to rider ${r.name}`); res.json({ ok: true, dcode: db.prepare('SELECT dotp FROM orders WHERE id=?').get(o.id).dotp });
    }));
  }
  return { admin, forCustomer };
};

// Own delivery riders (like quick-commerce apps): the admin adds riders; orders go to riders by hand from the order page,
// or by themselves: when an order is ready the nearest online rider gets an offer on the phone (with sound and a
// notification) and has a few seconds to accept it, then it goes to the next rider.
// Each rider opens a private link on the phone (/rider.html?k=...): go online, accept orders, map and call buttons,
// "Picked up", "Reached", "Delivered" (the customer tells the rider a 4-digit delivery code), cash or UPI, a photo of
// the parcel, live location, and what the rider earned. The customer's order page shows the rider on a map.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
let webpush = null; try { webpush = require('web-push'); } catch (e) { }

/* what the shop sets in Admin → Delivery riders → Delivery app settings */
const DEF = {
  auto: true,            // send orders to riders by themselves
  offerAt: 'ready',      // 'ready' (packed), 'printing' or 'confirmed'
  urgentEarly: true,     // urgent orders are offered as soon as they are confirmed
  acceptSecs: 30,        // seconds the rider has to accept
  maxKm: 10,             // only riders this close to the studio (0 = any distance)
  maxOpen: 2,            // orders a rider can carry at the same time
  cashLimit: 3000,       // no new cash orders when the rider holds more cash than this (0 = no limit)
  payBase: 25,           // ₹ per delivery
  payFreeKm: 5,          // km included in the base pay
  payKm: 5,              // ₹ for every km after that
  payUrgent: 10,         // extra ₹ for an urgent delivery
  track: true,           // customer sees the rider on a map
  speedKmh: 20,          // used for "arriving in N minutes"
  locSecs: 15,           // how often the rider's phone sends its location
  photo: 'optional',     // photo of the parcel at the door: 'off', 'optional', 'required'
  upi: '',               // shop UPI id; the rider shows a QR code so the customer can pay by UPI
  upiName: 'MYPRINTINGO',
  signup: true           // people can apply to become riders from the rider app
};
const OFFER_AT = { ready: ['ready'], printing: ['printing', 'ready'], confirmed: ['confirmed', 'printing', 'ready'] };

module.exports = function riders(app, X) {
  const { db, bad, body, J, setStatus, orderOut, V, CAT, store, DATA } = X;
  const limit = X.limit || (() => (q, r, n) => n()), checkOtp = X.checkOtp || (() => 'Codes are not available.'), otpOn = X.otpOn || (() => false);
  db.exec('CREATE TABLE IF NOT EXISTS riders (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, mobile TEXT NOT NULL, data TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, token TEXT NOT NULL, created INTEGER NOT NULL)');
  db.exec('CREATE TABLE IF NOT EXISTS rider_offers (id INTEGER PRIMARY KEY AUTOINCREMENT, oid TEXT NOT NULL, rider INTEGER NOT NULL, created INTEGER NOT NULL, expires INTEGER NOT NULL, status TEXT NOT NULL)');
  db.exec('CREATE INDEX IF NOT EXISTS rider_offers_oid ON rider_offers(oid)');
  for (const c of ['rider INTEGER', 'dotp TEXT', 'rloc TEXT', 'rcash INTEGER', 'rsettled INTEGER', 'rpay INTEGER', 'rpaid INTEGER', 'rdone INTEGER', 'rreach INTEGER', 'rupi INTEGER', 'rkm REAL', 'rproof TEXT']) { try { db.exec('ALTER TABLE orders ADD COLUMN ' + c); } catch (e) { } }
  db.exec('CREATE TABLE IF NOT EXISTS rider_apps (id INTEGER PRIMARY KEY AUTOINCREMENT, mobile TEXT NOT NULL, name TEXT NOT NULL, data TEXT NOT NULL, status TEXT NOT NULL, reason TEXT, token TEXT NOT NULL, rider INTEGER, created INTEGER NOT NULL, updated INTEGER NOT NULL)');
  const DOCS = path.join(DATA || path.join(__dirname, 'data'), 'rider-docs'); fs.mkdirSync(DOCS, { recursive: true });
  const PROOF = path.join(DATA || path.join(__dirname, 'data'), 'rider-proof'); fs.mkdirSync(PROOF, { recursive: true });

  const cfg = () => { const v = Object.assign({}, DEF, store.getS('riderApp', {})); if (!OFFER_AT[v.offerAt]) v.offerAt = 'ready'; return v; };
  const tok = () => crypto.randomBytes(18).toString('base64url');
  const otp = () => String(crypto.randomInt(1000, 10000));
  const out = r => Object.assign({ id: r.id, name: r.name, mobile: r.mobile, active: !!r.active, created: r.created }, J(r.data, {}));
  const byKey = k => { k = String(k || ''); return k.length >= 20 ? db.prepare('SELECT * FROM riders WHERE token=? AND active=1').get(k) : null; };
  const OPEN = "('confirmed','printing','ready','out')";
  const near = (a, b) => { if (!a || !b || a.lat == null || b.lat == null) return null; const R = 6371, d = x => x * Math.PI / 180, dl = d(b.lat - a.lat), dn = d(b.lng - a.lng), h = Math.sin(dl / 2) ** 2 + Math.cos(d(a.lat)) * Math.cos(d(b.lat)) * Math.sin(dn / 2) ** 2; return Math.round(2 * R * Math.asin(Math.sqrt(h)) * 10) / 10; };
  const STUDIO = () => ({ lat: CAT.STUDIO.lat, lng: CAT.STUDIO.lng, address: CAT.STUDIO.address });
  /* road distance is longer than a straight line; 1.3 is a fair guess inside a town */
  const roadKm = (a, b) => { const k = near(a, b); return k == null ? null : Math.round(k * 1.3 * 10) / 10; };
  const tripKm = o => roadKm(STUDIO(), (o.address || {}));
  const payFor = (o, c) => { c = c || cfg(); const km = tripKm(o) || 0; return Math.round((+c.payBase || 0) + Math.max(0, km - (+c.payFreeKm || 0)) * (+c.payKm || 0) + (o.delivery === 'urgent' ? (+c.payUrgent || 0) : 0)); };
  /* the day in India, whatever the server's clock zone is */
  const dayStart = (back = 0) => { const n = Date.now() + 5.5 * 3600e3; return n - (n % 864e5) - 5.5 * 3600e3 - back * 864e5; };
  const monthStart = () => { const d = new Date(Date.now() + 5.5 * 3600e3); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) - 5.5 * 3600e3; };
  const DONE = "COALESCE(rdone, json_extract(history,'$[#-1].t'))";
  const setData = (r, f) => { const d = J(r.data, {}); f(d); db.prepare('UPDATE riders SET data=? WHERE id=?').run(JSON.stringify(d), r.id); return d; };

  /* ---------- phone notifications (web push) ---------- */
  let vapid = null;
  const pushReady = () => {
    if (!webpush) return false; if (vapid) return true;
    let v = store.getS('riderVapid', null); if (!v || !v.publicKey) { v = webpush.generateVAPIDKeys(); store.setS('riderVapid', v); }
    try { webpush.setVapidDetails('https://myprintingo.com', v.publicKey, v.privateKey); vapid = v; return true; } catch (e) { return false; }
  };
  const push = (r, msg) => {
    const subs = J(r.data, {}).push || []; if (!subs.length || !pushReady()) return;
    for (const s of subs) webpush.sendNotification(s, JSON.stringify(msg), { TTL: 90, urgency: 'high' }).catch(e => {
      if (e && (e.statusCode === 404 || e.statusCode === 410)) { const now = db.prepare('SELECT * FROM riders WHERE id=?').get(r.id); if (now) setData(now, d => { d.push = (d.push || []).filter(x => x.endpoint !== s.endpoint); }); }
    });
  };

  /* ---------- giving an order to a rider (by the admin, or the rider accepts an offer) ---------- */
  const assign = (o, r) => {
    const P = Object.assign({}, J(o.partner, {}), { name: r.name, phone: r.mobile });
    db.prepare('UPDATE orders SET rider=?, partner=?, dotp=COALESCE(dotp, ?) WHERE id=?').run(r.id, JSON.stringify(P), otp(), o.id);
    db.prepare("UPDATE rider_offers SET status='cancelled' WHERE oid=? AND status='offered'").run(o.id);
  };

  /* ---------- automatic offers ---------- */
  const want = c => { const s = OFFER_AT[c.offerAt]; return { all: s, urgent: c.urgentEarly ? OFFER_AT.confirmed : s }; };
  const waiting = c => {
    const w = want(c), q = a => a.map(x => `'${x}'`).join(',');
    return db.prepare(`SELECT * FROM orders WHERE rider IS NULL AND COALESCE(json_extract(data,'$.delivery'),'standard')!='pickup' AND COALESCE(json_extract(data,'$.shipBy'),'local')='local'
      AND (status IN (${q(w.all)}) OR (json_extract(data,'$.delivery')='urgent' AND status IN (${q(w.urgent)}))) ORDER BY CASE WHEN json_extract(data,'$.delivery')='urgent' THEN 0 ELSE 1 END, created`).all();
  };
  const freshMs = r => (J(r.data, {}).push || []).length ? 15 * 60e3 : 3 * 60e3; // a phone that can get notifications may sleep a little longer
  function sweep() {
    const c = cfg(), now = Date.now();
    db.prepare("UPDATE rider_offers SET status='expired' WHERE status='offered' AND expires<?").run(now);
    db.prepare("UPDATE rider_offers SET status='cancelled' WHERE status='offered' AND oid IN (SELECT id FROM orders WHERE rider IS NOT NULL OR status IN ('delivered','cancelled'))").run();
    if (!c.auto) return;
    const L = waiting(c); if (!L.length) return;
    const RS = db.prepare('SELECT * FROM riders WHERE active=1').all().filter(r => { const d = J(r.data, {}); return d.online && d.seen && now - d.seen < freshMs(r); });
    if (!RS.length) return;
    const busy = new Set(db.prepare("SELECT rider FROM rider_offers WHERE status='offered'").all().map(x => x.rider));
    const st = STUDIO();
    for (const row of L) {
      if (db.prepare("SELECT 1 FROM rider_offers WHERE oid=? AND status='offered'").get(row.id)) continue;
      const o = orderOut(row), collect = o.payStatus === 'paid' ? 0 : Math.round(+o.total || 0);
      const tried = new Set(db.prepare("SELECT rider FROM rider_offers WHERE oid=? AND created>?").all(row.id, now - 5 * 60e3).map(x => x.rider));
      const C = RS.filter(r => !busy.has(r.id) && !tried.has(r.id)).map(r => {
        const d = J(r.data, {}); if (row.branch && d.branch && d.branch !== row.branch) return null;
        const s = db.prepare(`SELECT SUM(CASE WHEN status IN ${OPEN} THEN 1 ELSE 0 END) open, COALESCE(SUM(CASE WHEN rcash>0 AND rsettled IS NULL THEN rcash ELSE 0 END),0) cash FROM orders WHERE rider=?`).get(r.id);
        if ((s.open || 0) >= (+c.maxOpen || 1)) return null;
        if (collect && +c.cashLimit > 0 && s.cash + collect > +c.cashLimit) return null;
        const loc = d.loc && now - d.loc.t < 15 * 60e3 ? d.loc : null, km = loc ? near(loc, st) : null;
        if (km != null && +c.maxKm > 0 && km > +c.maxKm) return null;
        return { r, km: km == null ? 999 : km, open: s.open || 0 };
      }).filter(Boolean).sort((a, b) => a.open - b.open || a.km - b.km);
      if (!C.length) continue;
      const pick = C[0].r, secs = Math.max(10, Math.min(120, +c.acceptSecs || 30));
      db.prepare("INSERT INTO rider_offers (oid, rider, created, expires, status) VALUES (?,?,?,?, 'offered')").run(row.id, pick.id, now, now + secs * 1000);
      busy.add(pick.id);
      push(pick, { title: 'નવો ઓર્ડર / New order', body: `Earn ₹${payFor(o, c)}${collect ? ` · collect ₹${collect} cash` : ''}${o.delivery === 'urgent' ? ' · URGENT' : ''}`, tag: 'offer', url: '/rider.html' });
    }
  }
  const SW = setInterval(() => { try { sweep(); } catch (e) { console.error('rider offers:', e.message); } }, 4000); if (SW.unref) SW.unref();
  /* parcel photos are kept 60 days */
  const clean = () => { try { for (const f of fs.readdirSync(PROOF)) { const p = path.join(PROOF, f); if (fs.statSync(p).mtimeMs < Date.now() - 60 * 864e5) fs.rmSync(p, { force: true }); } } catch (e) { } };
  clean(); const CL = setInterval(clean, 6 * 3600e3); if (CL.unref) CL.unref();

  /* ---------- rider's phone ---------- */
  const rider = (req, res) => { const r = byKey(req.query.k || body(req).k); if (!r) bad(res, 401, 'This rider link is not valid any more. Please ask the shop for a new link.', null, 'RIDER'); return r; };
  const areaOf = a => [a.area, a.city || '', a.pin].filter(Boolean).join(', ');
  const riderOrder = (o, row) => { const a = o.address || {}; return { id: o.id, status: o.status, name: o.name, mobile: o.mobile, address: [a.house, a.area, a.landmark, a.city, a.pin].filter(Boolean).join(', '), lat: a.lat, lng: a.lng, items: (o.items || []).reduce((s, i) => s + (+i.n || 0), 0), total: o.total, collect: o.payStatus === 'paid' ? 0 : o.total, eta: o.eta, urgent: o.delivery === 'urgent', km: tripKm(o), earn: payFor(o), reached: !!row.rreach }; };
  const legalOut = () => { const L = (store.getConfig() || {}).LEGAL || {}, g = L.grievance || {}; return { legal: L.legal || '', address: L.address || '', phone: g.phone || L.phone || '', email: g.email || L.email || '', name: g.name || L.owner || '', whatsapp: String(((store.getConfig() || {}).SITE || {}).whatsapp || '') }; };
  app.get('/api/rider/me', (req, res) => {
    const r = rider(req, res); if (!r) return; const c = cfg(), now = Date.now();
    const d = setData(r, x => { x.seen = now; });
    const L = db.prepare(`SELECT * FROM orders WHERE rider=? AND status IN ${OPEN} ORDER BY eta`).all(r.id).map(row => riderOrder(orderOut(row), row));
    const t0 = dayStart();
    const done = db.prepare(`SELECT COUNT(*) n, COALESCE(SUM(rpay),0) s FROM orders WHERE rider=? AND status='delivered' AND ${DONE}>=?`).get(r.id, t0);
    const cash = db.prepare("SELECT COUNT(*) n, COALESCE(SUM(rcash),0) s FROM orders WHERE rider=? AND rcash>0 AND rsettled IS NULL").get(r.id);
    let offer = null; const of = db.prepare("SELECT * FROM rider_offers WHERE rider=? AND status='offered' AND expires>? ORDER BY id DESC").get(r.id, now);
    if (of) { const row = db.prepare('SELECT * FROM orders WHERE id=?').get(of.oid); if (row) { const o = orderOut(row), a = o.address || {}; offer = { id: of.id, order: o.id, secs: Math.ceil((of.expires - now) / 1000), total: c.acceptSecs, earn: payFor(o, c), km: tripKm(o), toStudio: d.loc ? roadKm(d.loc, STUDIO()) : null, area: areaOf(a), lat: a.lat, lng: a.lng, collect: o.payStatus === 'paid' ? 0 : Math.round(+o.total || 0), urgent: o.delivery === 'urgent', items: (o.items || []).reduce((s, i) => s + (+i.n || 0), 0), status: o.status }; } }
    res.json({ rider: { name: r.name, mobile: r.mobile, vehicle: d.vehicle || '', online: !!d.online, lang: d.lang || '', photo: !!d.appId, area: d.area || '', upi: d.upi || '', shift: d.shift || '' }, orders: L, offer, today: { delivered: done.n, earned: done.s }, cash: { orders: cash.n, amount: cash.s },
      app: { studio: STUDIO(), legal: legalOut(), photo: c.photo, upi: c.upi ? { id: c.upi, name: c.upiName || 'MYPRINTINGO' } : null, locSecs: Math.max(5, Math.min(120, +c.locSecs || 15)), auto: !!c.auto, push: pushReady() ? vapid.publicKey : null, pay: { base: +c.payBase || 0, freeKm: +c.payFreeKm || 0, perKm: +c.payKm || 0, urgent: +c.payUrgent || 0 } } });
  });
  app.post('/api/rider/online', (req, res) => {
    const r = rider(req, res); if (!r) return; const on = !!body(req).on && body(req).on !== 'false';
    setData(r, d => { d.online = on; d.seen = Date.now(); if (on) d.since = Date.now(); });
    if (!on) db.prepare("UPDATE rider_offers SET status='skipped' WHERE rider=? AND status='offered'").run(r.id);
    res.json({ ok: true, online: on });
  });
  app.post('/api/rider/push', (req, res) => {
    const r = rider(req, res); if (!r) return; const s = body(req).sub;
    if (!s || typeof s.endpoint !== 'string' || !/^https:\/\//.test(s.endpoint) || !s.keys || !s.keys.p256dh || !s.keys.auth) return bad(res, 400, 'Notifications could not be switched on.', null, 'PUSH');
    const sub = { endpoint: s.endpoint.slice(0, 600), keys: { p256dh: String(s.keys.p256dh).slice(0, 200), auth: String(s.keys.auth).slice(0, 100) } };
    setData(r, d => { d.push = [sub].concat((d.push || []).filter(x => x.endpoint !== sub.endpoint)).slice(0, 3); }); res.json({ ok: true });
  });
  const myOffer = (req, res, r) => { const of = db.prepare("SELECT * FROM rider_offers WHERE id=? AND rider=?").get(+req.params.id, r.id); if (!of) bad(res, 404, 'This offer was not found.', null, 'NOT_FOUND'); return of; };
  app.post('/api/rider/offers/:id/accept', (req, res) => {
    const r = rider(req, res); if (!r) return; const of = myOffer(req, res, r); if (!of) return;
    if (of.status !== 'offered' || of.expires < Date.now()) return bad(res, 400, 'Time is over. This order went to another rider.', null, 'GONE');
    const o = db.prepare('SELECT * FROM orders WHERE id=?').get(of.oid);
    if (!o || o.rider || ['delivered', 'cancelled'].includes(o.status)) { db.prepare("UPDATE rider_offers SET status='cancelled' WHERE id=?").run(of.id); return bad(res, 400, 'This order is not available any more.', null, 'GONE'); }
    assign(o, r); db.prepare("UPDATE rider_offers SET status='accepted' WHERE id=?").run(of.id);
    const n = J(o.notes, []); n.unshift({ t: Date.now(), by: 'Rider ' + r.name, text: 'Accepted the delivery in the rider app' }); db.prepare('UPDATE orders SET notes=? WHERE id=?').run(JSON.stringify(n), o.id);
    res.json({ ok: true, order: o.id });
  });
  app.post('/api/rider/offers/:id/skip', (req, res) => {
    const r = rider(req, res); if (!r) return; const of = myOffer(req, res, r); if (!of) return;
    if (of.status === 'offered') db.prepare("UPDATE rider_offers SET status='skipped' WHERE id=?").run(of.id);
    setTimeout(() => { try { sweep(); } catch (e) { } }, 50); res.json({ ok: true });
  });
  const mine = (req, res, r) => { const o = db.prepare('SELECT * FROM orders WHERE id=? AND rider=?').get(String(req.params.id || ''), r.id); if (!o) bad(res, 404, 'This order is not given to you.', null, 'NOT_FOUND'); return o; };
  app.post('/api/rider/orders/:id/picked', (req, res) => {
    const r = rider(req, res); if (!r) return; const o = mine(req, res, r); if (!o) return;
    if (!['confirmed', 'printing', 'ready', 'out'].includes(o.status)) return bad(res, 400, 'This order cannot be picked up now.', null, 'STATUS');
    if (o.status !== 'out') setStatus(o.id, 'out'); res.json({ ok: true });
  });
  app.post('/api/rider/orders/:id/reached', (req, res) => {
    const r = rider(req, res); if (!r) return; const o = mine(req, res, r); if (!o) return;
    if (o.status !== 'out') return bad(res, 400, 'Tap “Picked up” first.', null, 'STATUS');
    db.prepare('UPDATE orders SET rreach=COALESCE(rreach, ?) WHERE id=?').run(Date.now(), o.id); res.json({ ok: true });
  });
  const up = multer({ storage: multer.memoryStorage(), limits: { fileSize: 12 * 1048576, files: 1 } });
  app.post('/api/rider/orders/:id/delivered', (req, res, next) => up.single('photo')(req, res, err => err ? bad(res, 400, err.code === 'LIMIT_FILE_SIZE' ? 'The photo is too big (12 MB at most).' : 'The photo could not be uploaded.', 'photo', 'PHOTO') : next()), (req, res) => {
    const r = rider(req, res); if (!r) return; const o = mine(req, res, r); if (!o) return; const c = cfg(), b = body(req);
    if (o.status !== 'out') return bad(res, 400, 'Tap “Picked up” first.', null, 'STATUS');
    const code = String(b.otp || '').trim();
    if (!o.dotp || code !== o.dotp) return bad(res, 400, 'The delivery code is not correct. Ask the customer for the 4-digit code on their order page.', 'otp', 'OTP');
    const f = req.file; if (f && !/^image\/(jpeg|png|webp)$/.test(f.mimetype)) return bad(res, 400, 'Please take a photo (JPG or PNG).', 'photo', 'PHOTO');
    if (!f && c.photo === 'required') return bad(res, 400, 'Please take a photo of the parcel at the door.', 'photo', 'PHOTO');
    const oo = orderOut(o), due = oo.payStatus !== 'paid' ? Math.round(+o.total || 0) : 0, upi = due && b.pay === 'upi';
    const n = J(o.notes, []); if (due) n.unshift({ t: Date.now(), by: 'Rider ' + r.name, text: upi ? `Customer paid ₹${due} by UPI to the shop. Please check it in the bank.` : `Collected ₹${due} cash on delivery` });
    let proof = null; if (f) { proof = o.id.replace(/[^\w-]/g, '') + '-' + Date.now() + (f.mimetype === 'image/png' ? '.png' : f.mimetype === 'image/webp' ? '.webp' : '.jpg'); fs.writeFileSync(path.join(PROOF, proof), f.buffer); }
    const now = Date.now();
    setStatus(o.id, 'delivered', { notes: JSON.stringify(n), rcash: upi ? 0 : due, rupi: upi ? due : null, rpay: payFor(oo, c), rkm: tripKm(oo), rdone: now, rproof: proof });
    res.json({ ok: true, earned: payFor(oo, c) });
  });
  /* customer not at home, wrong address, refused...: the order goes back to the shop with the reason */
  const WHY = { away: 'Customer not available', phone: 'Customer not picking up the phone', address: 'Address not found', refused: 'Customer refused the order', later: 'Customer asked for another time', other: 'Other reason' };
  app.post('/api/rider/orders/:id/failed', (req, res) => {
    const r = rider(req, res); if (!r) return; const o = mine(req, res, r); if (!o) return;
    if (o.status !== 'out') return bad(res, 400, 'Only an order on the way can be marked “could not deliver”.', null, 'STATUS');
    const b = body(req), why = WHY[b.why]; if (!why) return bad(res, 400, 'Please choose a reason.', 'why', 'WHY');
    const extra = V.squash(b.note).slice(0, 200), n = J(o.notes, []);
    n.unshift({ t: Date.now(), by: 'Rider ' + r.name, text: `Could not deliver: ${why}${extra ? ' (' + extra + ')' : ''}. Order brought back to the shop.` });
    db.prepare("UPDATE orders SET status='ready', notes=?, rider=NULL, rloc=NULL, rreach=NULL WHERE id=?").run(JSON.stringify(n), o.id);
    /* the same rider is not offered this order again for a while */
    db.prepare("INSERT INTO rider_offers (oid, rider, created, expires, status) VALUES (?,?,?,?, 'failed')").run(o.id, r.id, Date.now(), Date.now());
    const h = J(o.history, []); h.push({ s: 'ready', t: Date.now(), note: 'Delivery failed: ' + why }); db.prepare('UPDATE orders SET history=? WHERE id=?').run(JSON.stringify(h), o.id);
    res.json({ ok: true });
  });
  app.post('/api/rider/location', (req, res) => {
    const r = rider(req, res); if (!r) return; const b = body(req), lat = +b.lat, lng = +b.lng;
    if (!(lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) || b.lat === undefined || b.lng === undefined) return bad(res, 400, 'Location could not be read.', null, 'LOC');
    const loc = JSON.stringify({ lat: Math.round(lat * 1e5) / 1e5, lng: Math.round(lng * 1e5) / 1e5, t: Date.now() });
    setData(r, d => { d.loc = J(loc, {}); d.seen = Date.now(); });
    db.prepare("UPDATE orders SET rloc=? WHERE rider=? AND status='out'").run(loc, r.id); res.json({ ok: true });
  });
  const earnRows = (rid, from) => db.prepare(`SELECT COUNT(*) n, COALESCE(SUM(rpay),0) s, COALESCE(SUM(rkm),0) km FROM orders WHERE rider=? AND status='delivered' AND ${DONE}>=?`).get(rid, from);
  app.get('/api/rider/earnings', (req, res) => {
    const r = rider(req, res); if (!r) return;
    const L = db.prepare(`SELECT id, rpay, rkm, rcash, rupi, rpaid, ${DONE} t, data FROM orders WHERE rider=? AND status='delivered' ORDER BY t DESC LIMIT 40`).all(r.id)
      .map(x => { const a = J(x.data, {}).address || {}; return { id: x.id, t: x.t, earn: x.rpay || 0, km: x.rkm, cash: x.rcash || 0, upi: x.rupi || 0, paid: !!x.rpaid, area: a.area || a.city || '' }; });
    const unpaid = db.prepare("SELECT COUNT(*) n, COALESCE(SUM(rpay),0) s FROM orders WHERE rider=? AND status='delivered' AND rpay>0 AND rpaid IS NULL").get(r.id);
    res.json({ today: earnRows(r.id, dayStart()), week: earnRows(r.id, dayStart(6)), month: earnRows(r.id, monthStart()), unpaid: { orders: unpaid.n, amount: unpaid.s }, list: L });
  });


  /* ---------- joining as a rider (like the sign-up in quick-commerce rider apps) ---------- */
  const VEH = { bike: 'Motorcycle', scooter: 'Scooter', ev: 'Electric scooter', cycle: 'Cycle' };
  const SHIFT = { full: 'Full day', morning: 'Morning', evening: 'Evening', weekend: 'Weekends' };
  const LANGS = ['gu', 'hi', 'en'];
  const isRider = m => !!db.prepare('SELECT 1 FROM riders WHERE mobile=? AND active=1').get(String(m || ''));
  const mob = m => String(m || '').replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '');
  const docExt = t => t === 'image/png' ? '.png' : t === 'image/webp' ? '.webp' : '.jpg';
  const upDocs = multer({ storage: multer.memoryStorage(), limits: { fileSize: 12 * 1048576, files: 3 } }).fields([{ name: 'selfie', maxCount: 1 }, { name: 'dl', maxCount: 1 }, { name: 'idproof', maxCount: 1 }]);
  app.get('/api/rider/join-info', (req, res) => { const c = cfg(); res.json({ signup: !!c.signup, otp: otpOn(), pay: { base: c.payBase, freeKm: c.payFreeKm, perKm: c.payKm, urgent: c.payUrgent }, legal: legalOut() }); });
  app.post('/api/rider/apply', limit('riderapply', 20, 60), (req, res, next) => upDocs(req, res, err => err ? bad(res, 400, err.code === 'LIMIT_FILE_SIZE' ? 'A photo is too big (12 MB at most).' : 'The photos could not be uploaded.', null, 'PHOTO') : next()), (req, res) => {
    const c = cfg(), b = body(req), F = req.files || {}, e = (msg, field) => bad(res, 400, msg, field, 'CHECK');
    if (!c.signup) return bad(res, 403, 'The shop is not taking new riders right now.', null, 'CLOSED');
    const m = mob(b.mobile); if (!/^[6-9]\d{9}$/.test(m)) return e('Please type a 10 digit mobile number.', 'mobile');
    if (isRider(m)) return bad(res, 409, 'This number is already a MYPRINTINGO rider. Please use “I am already a rider”.', 'mobile', 'EXISTS');
    const name = V.squash(b.name); if (name.length < 3 || name.length > 60 || !/^[\p{L} .'-]+$/u.test(name)) return e('Please type your full name.', 'name');
    const area = V.squash(b.area).slice(0, 80); if (area.length < 2) return e('Please type your area or city.', 'area');
    const vt = VEH[b.vehicleType] ? b.vehicleType : null; if (!vt) return e('Please choose your vehicle.', 'vehicleType');
    const vno = String(b.vehicleNo || '').toUpperCase().replace(/[^A-Z0-9]/g, ''), dl = String(b.dlNo || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (vt !== 'cycle' && !/^[A-Z]{2}\d{1,2}[A-Z]{0,3}\d{3,4}$/.test(vno)) return e('Please type the vehicle number, like GJ13AB1234.', 'vehicleNo');
    if (vt !== 'cycle' && !/^[A-Z]{2}\d{2}[A-Z0-9]{9,13}$/.test(dl)) return e('Please type the driving licence number, like GJ1320190012345.', 'dlNo');
    const upi = String(b.upi || '').trim(); if (upi && !/^[\w.\-]{2,60}@[a-zA-Z][\w.\-]{1,40}$/.test(upi)) return e('Please type a correct UPI id, like name@okaxis, or leave it empty.', 'upi');
    const em = mob(b.emergency); if (b.emergency && !/^[6-9]\d{9}$/.test(em)) return e('Please type a 10 digit number for the emergency contact.', 'emergency');
    if (em && em === m) return e('The emergency contact should be another person’s number.', 'emergency');
    const shift = SHIFT[b.shift] ? b.shift : 'full', lang = LANGS.includes(b.lang) ? b.lang : 'gu';
    /* riders give a date of birth; the age is worked out and must be 18+ (older apps may still send the tick) */
    let dob = '', bdayOk = false;
    if (b.dob) { let r; try { r = X.BDAY.checkDob(b.dob); } catch (er) { return e(er.message, 'dob'); } if (r.age < 18) return e(`You are ${r.age}. Riders must be 18 years or older.`, 'dob'); dob = r.dob; bdayOk = b.bdayOk === true || b.bdayOk === 'true' || b.bdayOk === '1' || b.bdayOk === 'on'; }
    else if (!(b.adult === true || b.adult === 'true' || b.adult === '1' || b.adult === 'on')) return e('Please choose your date of birth. Riders must be 18 years or older.', 'dob');
    if (!(b.agree === true || b.agree === 'true' || b.agree === '1' || b.agree === 'on')) return e('Please tick that you agree to the rider rules.', 'agree');
    const img = f => f && /^image\/(jpeg|png|webp)$/.test(f.mimetype);
    const sf = (F.selfie || [])[0], df = (F.dl || [])[0], idf = (F.idproof || [])[0];
    if (!img(sf)) return e('Please take your photo (selfie).', 'selfie');
    if (!img(idf)) return e('Please add a photo of your Aadhaar or another ID card.', 'idproof');
    if (vt !== 'cycle' && !img(df)) return e('Please add a photo of your driving licence.', 'dl');
    /* the SMS code is checked last, so a mistake in the form does not use it up */
    let verified = false;
    if (otpOn()) { const err = checkOtp(m, 'rider', b.code); if (err) return e(err, 'code'); verified = true; }
    const now = Date.now();
    /* one open application per number: a new one replaces the old */
    for (const old of db.prepare("SELECT id FROM rider_apps WHERE mobile=? AND status='pending'").all(m)) { db.prepare("UPDATE rider_apps SET status='replaced', updated=? WHERE id=?").run(now, old.id); }
    const data = { area, vehicleType: vt, vehicleNo: vno, dlNo: dl, upi, emergency: em || '', shift, lang, verified, docs: {}, dob, bdayOk };
    const t = tok(), r = db.prepare("INSERT INTO rider_apps (mobile, name, data, status, token, created, updated) VALUES (?,?,?, 'pending', ?,?,?)").run(m, name, JSON.stringify(data), t, now, now), id = r.lastInsertRowid;
    for (const [k, f] of [['selfie', sf], ['dl', df], ['idproof', idf]]) if (f) { const n = `app${id}-${k}${docExt(f.mimetype)}`; fs.writeFileSync(path.join(DOCS, n), f.buffer); data.docs[k] = n; }
    db.prepare('UPDATE rider_apps SET data=? WHERE id=?').run(JSON.stringify(data), id);
    res.json({ ok: true, app: t });
  });
  app.get('/api/rider/apply/status', (req, res) => {
    const t = String(req.query.t || ''); const a = t.length >= 20 ? db.prepare('SELECT * FROM rider_apps WHERE token=?').get(t) : null;
    if (!a) return bad(res, 404, 'Application not found.', null, 'NOT_FOUND');
    const out = { status: a.status, name: a.name, reason: a.reason || '', created: a.created };
    if (a.status === 'approved' && a.rider) { const r = db.prepare('SELECT token, active FROM riders WHERE id=?').get(a.rider); if (r && r.active) out.key = r.token; }
    res.json(out);
  });
  /* a rider on a new phone: mobile number + SMS code gives the rider's key */
  app.post('/api/rider/login', limit('riderlogin', 20, 15), (req, res) => {
    if (!otpOn()) return bad(res, 400, 'Login by SMS code is not available yet. Please ask the shop to send your app link on WhatsApp.', null, 'NO_OTP');
    const b = body(req), m = mob(b.mobile); if (!/^[6-9]\d{9}$/.test(m)) return bad(res, 400, 'Please type a 10 digit mobile number.', 'mobile', 'CHECK');
    const r = db.prepare('SELECT * FROM riders WHERE mobile=? AND active=1').get(m); if (!r) return bad(res, 404, 'No working rider with this number.', 'mobile', 'NO_RIDER');
    const err = checkOtp(m, 'riderlogin', b.code); if (err) return bad(res, 400, err, 'code', 'CODE');
    res.json({ key: r.token });
  });
  app.post('/api/rider/lang', (req, res) => { const r = rider(req, res); if (!r) return; const l = body(req).lang; if (!LANGS.includes(l)) return bad(res, 400, 'Language not found.', null, 'LANG'); setData(r, d => { d.lang = l; }); res.json({ ok: true }); });
  app.get('/api/rider/photo', (req, res) => {
    const r = byKey(req.query.k); if (!r) return res.status(404).end(); const a = J(r.data, {}).appId ? db.prepare('SELECT data FROM rider_apps WHERE id=?').get(J(r.data, {}).appId) : null;
    const n = a && J(a.data, {}).docs && J(a.data, {}).docs.selfie; if (!n || !fs.existsSync(path.join(DOCS, n))) return res.status(404).end();
    res.set('Cache-Control', 'private, max-age=86400'); res.sendFile(path.join(DOCS, n));
  });

  /* what the customer sees on the order page */
  const forCustomer = (r, o) => {
    if (!r.rider || !['out', 'ready', 'printing', 'confirmed', 'delivered'].includes(r.status)) return o;
    const c = cfg(), rd = db.prepare('SELECT name, data FROM riders WHERE id=?').get(r.rider);
    if (r.status !== 'delivered') { if (rd) o.rider = { name: rd.name, vehicle: J(rd.data, {}).vehicle || '' }; }
    if (r.status === 'delivered') return o;
    o.dcode = r.status === 'out' || r.status === 'ready' ? (r.dotp || '') : '';
    if (r.rreach && r.status === 'out') o.rarrived = true;
    const L = J(r.rloc, null);
    if (c.track && L && r.status === 'out' && Date.now() - L.t < 2 * 3600e3) {
      o.rloc = L; const a = o.address || {}; o.rkm = near(L, a);
      if (o.rkm != null) o.reta = Math.max(1, Math.round(o.rkm * 1.3 / Math.max(5, +c.speedKmh || 20) * 60) + 1);
    }
    return o;
  };

  /* ---------- admin ---------- */
  /* Digital Asset Links: lets the Play Store rider app (a Trusted Web Activity) open this site full screen */
  app.get('/.well-known/assetlinks.json', (req, res) => {
    const c = cfg(), fp = String(c.androidSha || '').split('\n').filter(Boolean);
    res.set('Cache-Control', 'public, max-age=300').json(c.androidPkg && fp.length ? [{ relation: ['delegate_permission/common.handle_all_urls'], target: { namespace: 'android_app', package_name: c.androidPkg, sha256_cert_fingerprints: fp } }] : []);
  });
  function admin(R, A) {
    const { need, H, log, UserError, now } = A;
    const clean = b => {
      const name = V.squash(b.name); if (name.length < 2 || name.length > 60) throw new UserError('Please type the rider name.', 'name');
      const m = String(b.mobile || '').replace(/\D/g, '').replace(/^91(?=\d{10}$)/, ''); if (!/^[6-9]\d{9}$/.test(m)) throw new UserError('Please type a 10 digit mobile number.', 'mobile');
      const br = b.branch ? +b.branch : null; if (br && !db.prepare('SELECT 1 FROM branches WHERE id=?').get(br)) throw new UserError('Please choose a branch from the list.', 'branch');
      return { name, mobile: m, data: { vehicle: V.squash(b.vehicle).slice(0, 40), area: V.squash(b.area).slice(0, 80), branch: br, note: V.squash(b.note).slice(0, 200) }, active: b.active === undefined ? true : !!b.active && b.active !== 'false' };
    };
    const keep = (old, x) => { const d = J(old.data, {}); for (const k of ['loc', 'online', 'seen', 'since', 'push', 'appId', 'vehicleType', 'vehicleNo', 'dlNo', 'upi', 'emergency', 'shift', 'lang']) if (d[k] !== undefined) x.data[k] = d[k]; };
    const live = (r, t0) => {
      const o = out(r); delete o.push;
      const st = db.prepare(`SELECT SUM(CASE WHEN status IN ${OPEN} THEN 1 ELSE 0 END) open, SUM(CASE WHEN status='delivered' AND ${DONE}>=? THEN 1 ELSE 0 END) today, COALESCE(SUM(CASE WHEN status='delivered' AND ${DONE}>=? THEN rpay ELSE 0 END),0) earnedToday, COALESCE(SUM(CASE WHEN rcash>0 AND rsettled IS NULL THEN rcash ELSE 0 END),0) cash, COALESCE(SUM(CASE WHEN status='delivered' AND rpay>0 AND rpaid IS NULL THEN rpay ELSE 0 END),0) unpaid FROM orders WHERE rider=?`).get(t0, t0, r.id);
      const d = J(r.data, {});
      return Object.assign(o, { open: st.open || 0, today: st.today || 0, earnedToday: st.earnedToday || 0, cash: st.cash || 0, unpaid: st.unpaid || 0, online: !!(d.online && d.seen && Date.now() - d.seen < freshMs(r)), notify: !!(d.push || []).length, link: '/rider.html?k=' + r.token });
    };
    R.get('/riders', need('orders', 'view'), (req, res) => {
      const t0 = dayStart();
      const rows = db.prepare('SELECT * FROM riders ORDER BY active DESC, name').all().map(r => { if (req.admin.branch && J(r.data, {}).branch !== req.admin.branch) return null; return live(r, t0); }).filter(Boolean);
      res.json({ rows, auto: cfg().auto });
    });
    R.get('/riders/settings', need('orders', 'view'), (req, res) => res.json({ settings: cfg(), push: !!webpush }));
    R.put('/riders/settings', need('orders', 'manage'), H((req, res) => {
      const b = body(req), c = cfg(), n = (k, lo, hi, msg) => { if (b[k] === undefined || b[k] === '') return c[k]; const v = +b[k]; if (!isFinite(v) || v < lo || v > hi) throw new UserError(msg, k); return Math.round(v * 10) / 10; };
      const yes = k => b[k] === undefined ? c[k] : (b[k] === true || b[k] === 'true' || b[k] === 1 || b[k] === '1' || b[k] === 'on');
      const upi = String(b.upi === undefined ? c.upi : b.upi || '').trim(); if (upi && !/^[\w.\-]{2,60}@[a-zA-Z][\w.\-]{1,40}$/.test(upi)) throw new UserError('Please type a correct UPI id, like myprintingo@okaxis.', 'upi');
      const v = {
        auto: yes('auto'), offerAt: OFFER_AT[b.offerAt] ? b.offerAt : c.offerAt, urgentEarly: yes('urgentEarly'),
        acceptSecs: n('acceptSecs', 10, 120, 'Time to accept can be 10 to 120 seconds.'), maxKm: n('maxKm', 0, 100, 'Distance can be 0 to 100 km.'), maxOpen: n('maxOpen', 1, 10, 'Orders at a time can be 1 to 10.'),
        cashLimit: n('cashLimit', 0, 100000, 'Cash limit can be 0 to ₹1,00,000.'),
        payBase: n('payBase', 0, 5000, 'Pay per delivery can be ₹0 to ₹5,000.'), payFreeKm: n('payFreeKm', 0, 100, 'Kilometres can be 0 to 100.'), payKm: n('payKm', 0, 500, 'Pay per km can be ₹0 to ₹500.'), payUrgent: n('payUrgent', 0, 5000, 'Urgent extra can be ₹0 to ₹5,000.'),
        track: yes('track'), speedKmh: n('speedKmh', 5, 80, 'Speed can be 5 to 80 km per hour.'), locSecs: n('locSecs', 5, 120, 'Location can be sent every 5 to 120 seconds.'),
        androidPkg: (() => { const x = String(b.androidPkg === undefined ? (c.androidPkg || '') : b.androidPkg || '').trim(); if (x && !/^[a-zA-Z][\w]*(\.[a-zA-Z][\w]*)+$/.test(x)) throw new UserError('Package name looks like com.myprintingo.rider.', 'androidPkg'); return x.slice(0, 100); })(),
        androidSha: (() => { const L = String(b.androidSha === undefined ? (c.androidSha || '') : b.androidSha || '').split(/[\s,]+/).map(x => x.trim().toUpperCase()).filter(Boolean); for (const x of L) if (!/^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(x)) throw new UserError('Each fingerprint is 32 pairs like AB:CD:… (copy it from Play Console › App signing).', 'androidSha'); return [...new Set(L)].slice(0, 4).join('\n'); })(),
        photo: ['off', 'optional', 'required'].includes(b.photo) ? b.photo : c.photo, upi, signup: yes('signup'), upiName: V.squash(b.upiName === undefined ? c.upiName : b.upiName).slice(0, 40) || 'MYPRINTINGO'
      };
      store.setS('riderApp', v); log(req, 'orders', 'edit', 'rider-settings', 'Changed delivery app settings'); res.json({ ok: true, settings: v });
    }));

    /* people who applied in the rider app */
    const appOut = a => { const d = J(a.data, {}); return { id: a.id, mobile: a.mobile, name: a.name, status: a.status, reason: a.reason || '', created: a.created, updated: a.updated, rider: a.rider, area: d.area, vehicleType: d.vehicleType, vehicle: VEH[d.vehicleType] || '', vehicleNo: d.vehicleNo, dlNo: d.dlNo, upi: d.upi, emergency: d.emergency, shift: SHIFT[d.shift] || '', lang: d.lang, verified: !!d.verified, docs: Object.keys(d.docs || {}), already: isRider(a.mobile), age: d.dob ? (() => { try { return X.BDAY.checkDob(d.dob).age; } catch (e) { return null; } })() : null }; };
    R.get('/riders/applications', need('orders', 'view'), (req, res) => {
      const st = ['pending', 'approved', 'rejected'].includes(req.query.status) ? req.query.status : 'pending';
      res.json({ rows: db.prepare('SELECT * FROM rider_apps WHERE status=? ORDER BY created DESC LIMIT 200').all(st).map(appOut), pending: db.prepare("SELECT COUNT(*) n FROM rider_apps WHERE status='pending'").get().n });
    });
    R.get('/riders/applications/:id/doc/:kind', need('orders', 'manage'), (req, res) => {
      const a = db.prepare('SELECT * FROM rider_apps WHERE id=?').get(+req.params.id), n = a && (J(a.data, {}).docs || {})[req.params.kind];
      if (!n || !fs.existsSync(path.join(DOCS, path.basename(n)))) return bad(res, 404, 'This photo was not found.', null, 'NOT_FOUND');
      res.set('Cache-Control', 'private, no-store'); res.sendFile(path.join(DOCS, path.basename(n)));
    });
    R.post('/riders/applications/:id/approve', need('orders', 'manage'), H((req, res) => {
      const a = db.prepare('SELECT * FROM rider_apps WHERE id=?').get(+req.params.id); if (!a) throw new UserError('This application was not found.', null, 404, 'NOT_FOUND');
      if (a.status !== 'pending') throw new UserError('This application is already ' + a.status + '.', null, 400, 'DONE');
      if (isRider(a.mobile)) throw new UserError('A working rider already has this mobile number.', null, 409, 'EXISTS');
      const d = J(a.data, {}), rd = { dob: d.dob || '', bdayOk: !!d.bdayOk, vehicle: [VEH[d.vehicleType], d.vehicleNo].filter(Boolean).join(' · '), vehicleType: d.vehicleType, vehicleNo: d.vehicleNo, dlNo: d.dlNo, area: d.area, upi: d.upi, emergency: d.emergency, shift: d.shift, lang: d.lang, appId: a.id, branch: req.admin.branch || null, note: '' };
      const old = db.prepare('SELECT * FROM riders WHERE mobile=?').get(a.mobile); let id;
      if (old) { id = old.id; db.prepare('UPDATE riders SET name=?, data=?, active=1, token=? WHERE id=?').run(a.name, JSON.stringify(Object.assign(J(old.data, {}), rd, { push: [], online: false })), tok(), id); }
      else id = db.prepare('INSERT INTO riders (name, mobile, data, active, token, created) VALUES (?,?,?,1,?,?)').run(a.name, a.mobile, JSON.stringify(rd), tok(), now()).lastInsertRowid;
      db.prepare("UPDATE rider_apps SET status='approved', rider=?, updated=? WHERE id=?").run(id, now(), a.id);
      log(req, 'orders', 'approve', 'rider-' + id, `Approved rider application of ${a.name}`); res.json({ ok: true, rider: id });
    }));
    R.post('/riders/applications/:id/reject', need('orders', 'manage'), H((req, res) => {
      const a = db.prepare('SELECT * FROM rider_apps WHERE id=?').get(+req.params.id); if (!a) throw new UserError('This application was not found.', null, 404, 'NOT_FOUND');
      if (a.status !== 'pending') throw new UserError('This application is already ' + a.status + '.', null, 400, 'DONE');
      const why = V.squash(body(req).reason).slice(0, 200); if (why.length < 3) throw new UserError('Please write the reason. The applicant will see it.', 'reason');
      /* not taken on: the licence and ID proof are deleted at once (only what is needed is kept) */
      const ad = J(a.data, {}); for (const k of ['dl', 'idproof']) { const n = ad.docs && ad.docs[k]; if (n) { try { fs.rmSync(path.join(DOCS, path.basename(n)), { force: true }); } catch (e) { } delete ad.docs[k]; } }
      db.prepare("UPDATE rider_apps SET status='rejected', reason=?, updated=?, data=? WHERE id=?").run(why, now(), JSON.stringify(ad), a.id);
      log(req, 'orders', 'edit', 'rider-app-' + a.id, `Rejected rider application of ${a.name}`); res.json({ ok: true });
    }));
    /* live map: riders and orders that are with riders or waiting for one */
    R.get('/riders/live', need('orders', 'view'), (req, res) => {
      const t0 = dayStart(), c = cfg();
      const riders = db.prepare('SELECT * FROM riders WHERE active=1').all().filter(r => !req.admin.branch || J(r.data, {}).branch === req.admin.branch).map(r => { const x = live(r, t0); return { id: x.id, name: x.name, mobile: x.mobile, vehicle: x.vehicle, online: x.online, loc: x.loc || null, open: x.open, today: x.today, cash: x.cash }; });
      const rows = db.prepare(`SELECT * FROM orders WHERE status IN ${OPEN} AND COALESCE(json_extract(data,'$.delivery'),'standard')!='pickup' AND COALESCE(json_extract(data,'$.shipBy'),'local')='local' ORDER BY created`).all()
        .filter(o => !req.admin.branch || o.branch === req.admin.branch);
      const orders = rows.map(row => { const o = orderOut(row), a = o.address || {}, of = db.prepare("SELECT o.expires, r.name FROM rider_offers o JOIN riders r ON r.id=o.rider WHERE o.oid=? AND o.status='offered'").get(row.id);
        return { id: o.id, status: o.status, name: o.name, area: areaOf(a), lat: a.lat, lng: a.lng, rider: row.rider || null, urgent: o.delivery === 'urgent', total: o.total, collect: o.payStatus === 'paid' ? 0 : o.total, offer: of ? { to: of.name, secs: Math.max(0, Math.ceil((of.expires - Date.now()) / 1000)) } : null, reached: !!row.rreach }; });
      res.json({ studio: STUDIO(), riders, orders, auto: c.auto });
    });
    R.post('/riders', need('orders', 'manage'), H((req, res) => { const x = clean(body(req)); if (req.admin.branch) x.data.branch = req.admin.branch; const r = db.prepare('INSERT INTO riders (name, mobile, data, active, token, created) VALUES (?,?,?,?,?,?)').run(x.name, x.mobile, JSON.stringify(x.data), x.active ? 1 : 0, tok(), now()); log(req, 'orders', 'add', 'rider-' + r.lastInsertRowid, `Added delivery rider ${x.name}`); res.json({ id: r.lastInsertRowid }); }));
    R.put('/riders/:id', need('orders', 'manage'), H((req, res) => { const id = +req.params.id, old = db.prepare('SELECT * FROM riders WHERE id=?').get(id); if (!old) throw new UserError('This rider was not found.', null, 404, 'NOT_FOUND'); const x = clean(body(req)); keep(old, x); if (!x.active) x.data.online = false; if (req.admin.branch) x.data.branch = req.admin.branch; db.prepare('UPDATE riders SET name=?, mobile=?, data=?, active=? WHERE id=?').run(x.name, x.mobile, JSON.stringify(x.data), x.active ? 1 : 0, id); log(req, 'orders', 'edit', 'rider-' + id, `Changed delivery rider ${x.name}${x.active ? '' : ' (switched off)'}`); res.json({ ok: true }); }));
    R.post('/riders/:id/new-link', need('orders', 'manage'), H((req, res) => { const id = +req.params.id, r = db.prepare('SELECT * FROM riders WHERE id=?').get(id); if (!r) throw new UserError('This rider was not found.', null, 404, 'NOT_FOUND'); const t = tok(); db.prepare('UPDATE riders SET token=? WHERE id=?').run(t, id); setData(db.prepare('SELECT * FROM riders WHERE id=?').get(id), d => { d.push = []; d.online = false; }); log(req, 'orders', 'edit', 'rider-' + id, 'Made a new rider link (old link stopped)'); res.json({ link: '/rider.html?k=' + t }); }));
    const own = (req, id) => { const r = db.prepare('SELECT * FROM riders WHERE id=?').get(id); if (!r) throw new UserError('This rider was not found.', null, 404, 'NOT_FOUND'); if (req.admin.branch && J(r.data, {}).branch !== req.admin.branch) throw new UserError('This rider is not in your branch.', null, 403, 'FORBIDDEN'); return r; };
    /* the rider handed over the cash collected on delivery */
    R.post('/riders/:id/cash-received', need('orders', 'manage'), H((req, res) => {
      const id = +req.params.id, r = own(req, id);
      const s = db.prepare('SELECT COUNT(*) n, COALESCE(SUM(rcash),0) s FROM orders WHERE rider=? AND rcash>0 AND rsettled IS NULL').get(id);
      if (!s.n) throw new UserError('This rider has no cash to hand over.', null, 400, 'NONE');
      db.prepare('UPDATE orders SET rsettled=? WHERE rider=? AND rcash>0 AND rsettled IS NULL').run(now(), id);
      log(req, 'orders', 'edit', 'rider-' + id, `Received ₹${s.s} cash from rider ${r.name} (${s.n} orders)`); res.json({ ok: true, amount: s.s, orders: s.n });
    }));
    /* the shop paid the rider what they earned */
    R.post('/riders/:id/paid', need('orders', 'manage'), H((req, res) => {
      const id = +req.params.id, r = own(req, id);
      const s = db.prepare("SELECT COUNT(*) n, COALESCE(SUM(rpay),0) s FROM orders WHERE rider=? AND status='delivered' AND rpay>0 AND rpaid IS NULL").get(id);
      if (!s.n) throw new UserError('Nothing to pay this rider right now.', null, 400, 'NONE');
      db.prepare("UPDATE orders SET rpaid=? WHERE rider=? AND status='delivered' AND rpay>0 AND rpaid IS NULL").run(now(), id);
      log(req, 'orders', 'edit', 'rider-' + id, `Paid rider ${r.name} ₹${s.s} for ${s.n} deliveries`); res.json({ ok: true, amount: s.s, orders: s.n });
    }));
    R.get('/riders/:id/history', need('orders', 'view'), (req, res) => {
      const id = +req.params.id; let r; try { r = own(req, id); } catch (e) { return bad(res, e.status || 404, e.message, null, e.code); }
      const L = db.prepare(`SELECT id, rpay, rkm, rcash, rupi, rpaid, rsettled, rproof, ${DONE} t, data FROM orders WHERE rider=? AND status='delivered' ORDER BY t DESC LIMIT 200`).all(id)
        .map(x => { const d = J(x.data, {}), a = d.address || {}; return { id: x.id, t: x.t, name: d.name, area: areaOf(a), earn: x.rpay || 0, km: x.rkm, cash: x.rcash || 0, upi: x.rupi || 0, paid: x.rpaid || null, settled: x.rsettled || null, proof: !!x.rproof }; });
      res.json({ rider: { id: r.id, name: r.name }, today: earnRows(id, dayStart()), week: earnRows(id, dayStart(6)), month: earnRows(id, monthStart()), rows: L });
    });
    R.get('/orders/:id/proof', need('orders', 'view'), (req, res) => {
      const o = db.prepare('SELECT rproof FROM orders WHERE id=?').get(String(req.params.id)); if (!o || !o.rproof) return bad(res, 404, 'No parcel photo for this order.', null, 'NOT_FOUND');
      const p = path.join(PROOF, path.basename(o.rproof)); if (!fs.existsSync(p)) return bad(res, 404, 'The parcel photo was deleted (photos are kept 60 days).', null, 'NOT_FOUND');
      res.set('Cache-Control', 'private, max-age=3600'); res.sendFile(p);
    });
    R.get('/orders/:id/rider', need('orders', 'view'), (req, res) => {
      const o = db.prepare('SELECT id, rider, dotp, rloc, status, rpay, rproof, rreach, rupi FROM orders WHERE id=?').get(String(req.params.id)); if (!o) return bad(res, 404, 'This order was not found.', null, 'NOT_FOUND');
      const r = o.rider ? db.prepare('SELECT id, name, mobile FROM riders WHERE id=?').get(o.rider) : null;
      const of = db.prepare("SELECT o.expires, r.name FROM rider_offers o JOIN riders r ON r.id=o.rider WHERE o.oid=? AND o.status='offered'").get(o.id);
      res.json({ rider: r, dcode: o.dotp || '', loc: J(o.rloc, null), earn: o.rpay || null, proof: !!o.rproof, reached: o.rreach || null, upi: o.rupi || 0, offer: of ? { to: of.name, secs: Math.max(0, Math.ceil((of.expires - Date.now()) / 1000)) } : null, auto: cfg().auto });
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
      assign(o, r);
      push(r, { title: 'ઓર્ડર આપ્યો / Order for you', body: `Order ${o.id} is given to you by the shop.`, tag: 'given', url: '/rider.html' });
      log(req, 'orders', 'edit', o.id, `Gave order ${o.id} to rider ${r.name}`); res.json({ ok: true, dcode: db.prepare('SELECT dotp FROM orders WHERE id=?').get(o.id).dotp });
    }));
  }
  const pendingApps = () => db.prepare("SELECT COUNT(*) n, MAX(created) t FROM rider_apps WHERE status='pending'").get();
  return { admin, forCustomer, sweep, cfg, isRider, pendingApps };
};

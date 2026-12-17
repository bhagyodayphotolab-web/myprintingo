// Online Shraddhanjali / Besnu card maker: the card is made in the browser (public/besnu.html).
// The preview carries a watermark; the clean file is let out only after the card is paid (or the admin makes it free).
// Cards are saved here with the customer's photo so the customer and the admin can open them again.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');

const DEF = { on: true, price: 49, lock: true, wm: 'MYPRINTINGO · PREVIEW', hidden: [], keepDays: 180, manual: 'Pay by UPI or at our studio and tell us your card number. We unlock it after we see the payment.' };

module.exports = function besnu(app, X) {
  const { db, store, auth, bad, body, clean, J, RZP, safeEq, DATA, cfg } = X;
  const DIR = path.join(DATA, 'besnu');
  fs.mkdirSync(DIR, { recursive: true });
  db.exec(`CREATE TABLE IF NOT EXISTS besnu_cards (id TEXT PRIMARY KEY, mobile TEXT, created INTEGER, updated INTEGER, data TEXT, tpl TEXT, name TEXT, keyv TEXT, amount INTEGER, status TEXT, photo TEXT, rzp_order TEXT, rzp_payment TEXT, paid_at INTEGER, note TEXT)`);
  db.exec('CREATE INDEX IF NOT EXISTS besnu_mobile ON besnu_cards(mobile)');
  for (const c of ['coupon TEXT', 'base INTEGER']) { try { db.exec('ALTER TABLE besnu_cards ADD COLUMN ' + c); } catch (e) { } }

  const S = () => Object.assign({}, DEF, store.getS('besnu', {}));
  const newId = () => { for (;;) { const id = 'BES-' + crypto.randomBytes(3).toString('hex').toUpperCase(); if (!db.prepare('SELECT 1 FROM besnu_cards WHERE id=?').get(id)) return id; } };
  /* the person on the card: a paid card can be corrected, but not turned into a card for someone else */
  const keyOf = d => [d.pre, d.name, d.death].map(x => String(x || '').replace(/\s+/g, ' ').trim().toLowerCase()).join('|');
  const out = (r, full) => Object.assign({ id: r.id, name: r.name, tpl: r.tpl, amount: r.amount, base: r.base == null ? r.amount : r.base, coupon: r.coupon || '', status: r.status, created: r.created, updated: r.updated, paid: r.status === 'paid' || r.status === 'free', key: r.keyv, hasPhoto: !!r.photo }, full ? { data: J(r.data, {}) } : {});
  /* the kind of picture from its first bytes: jpg, png or webp, or '' */
  const imgExt = f => { try { const b = Buffer.alloc(12), fd = fs.openSync(f, 'r'); fs.readSync(fd, b, 0, 12, 0); fs.closeSync(fd); return (b[0] === 0xff && b[1] === 0xd8) ? '.jpg' : b.toString('hex', 0, 8) === '89504e470d0a1a0a' ? '.png' : (b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') ? '.webp' : ''; } catch (e) { return ''; } };
  const up = multer({ storage: multer.diskStorage({ destination: DIR, filename: (q, f, cb) => cb(null, 'tmp-' + crypto.randomBytes(10).toString('hex')) }), limits: { fileSize: 25 * 1048576, files: 1, fields: 5, fieldSize: 64 * 1024 } }).single('photo');
  const withUpload = (req, res, next) => up(req, res, err => {
    if (!err) return next();
    bad(res, 400, err.code === 'LIMIT_FILE_SIZE' ? 'The photo is too big. Please choose a photo under 25 MB.' : 'The card could not be saved. Please try again.', 'photo', 'UPLOAD');
  });
  /* read and check what the browser sent */
  function readCard(req) {
    const raw = typeof req.body.data === 'string' ? req.body.data : JSON.stringify(body(req).data || null);
    if (!raw || raw.length > 60000) throw Object.assign(new Error('The card details could not be read. Please refresh the page and try again.'), { field: 'data' });
    const d = J(raw, null);
    if (!d || typeof d !== 'object' || !d.D || typeof d.D !== 'object') throw Object.assign(new Error('The card details could not be read. Please refresh the page and try again.'), { field: 'data' });
    const name = clean(d.D.name, 80);
    if (name.length < 2) throw Object.assign(new Error('Please type the name of the departed person.'), { field: 'name' });
    return { d, name, tpl: clean(d.tpl, 30), key: keyOf(d.D) };
  }
  function keepPhoto(req, id, old) {
    const f = req.file; if (!f) return old || '';
    const ext = imgExt(f.path);
    if (!ext) { fs.rmSync(f.path, { force: true }); throw Object.assign(new Error('Only JPG or PNG photos can be used.'), { field: 'photo' }); }
    const name = id + '-' + crypto.randomBytes(4).toString('hex') + ext;
    fs.renameSync(f.path, path.join(DIR, name));
    if (old) fs.rmSync(path.join(DIR, old), { force: true });
    return name;
  }
  const fail = (req, res, e) => { if (req.file) fs.rmSync(req.file.path, { force: true }); if (e.status) return bad(res, e.status, e.message, e.field, e.code); if (e.field || e.code) return bad(res, 400, e.message, e.field, e.code); console.error('besnu', e); bad(res, 500, 'The card could not be saved. Please try again.'); };

  /* ---------- customer ---------- */
  app.get('/api/besnu/config', (req, res) => { const s = S(); res.json({ on: s.on !== false, price: +s.price || 0, lock: s.lock !== false, wm: s.wm || DEF.wm, hidden: s.hidden || [], online: RZP().on, manual: s.manual || '', phone: (cfg('contact') || {}).phone || '' }); });
  app.get('/api/besnu/cards', auth, (req, res) => res.json({ cards: db.prepare('SELECT * FROM besnu_cards WHERE mobile=? ORDER BY updated DESC LIMIT 100').all(req.user.mobile).map(r => out(r)) }));
  const mine = (req, res) => { const r = db.prepare('SELECT * FROM besnu_cards WHERE id=? AND mobile=?').get(String(req.params.id || ''), req.user.mobile); if (!r) bad(res, 404, 'We could not find this card in your account.', null, 'NOT_FOUND'); return r; };
  app.get('/api/besnu/cards/:id', auth, (req, res) => { const r = mine(req, res); if (r) res.json({ card: out(r, true) }); });
  app.get('/api/besnu/cards/:id/photo', auth, (req, res) => { const r = mine(req, res); if (!r) return; if (!r.photo) return bad(res, 404, 'This card has no photo.', null, 'NO_PHOTO'); res.set('Cache-Control', 'private, no-store').sendFile(path.join(DIR, r.photo)); });
  /* save a new card, or changes to one of yours */
  app.post('/api/besnu/cards', auth, withUpload, (req, res) => {
    try {
      const s = S(); if (s.on === false) throw Object.assign(new Error('Online cards are switched off right now. Please call us.'), { code: 'OFF' });
      const c = readCard(req), now = Date.now(), id0 = clean(req.body.id, 12);
      const old = id0 && db.prepare('SELECT * FROM besnu_cards WHERE id=? AND mobile=?').get(id0, req.user.mobile);
      if (old && (old.status === 'paid' || old.status === 'free') && old.keyv !== c.key) {
        // a paid card is for one person; a new name starts a new card
        return saveNew();
      }
      if (old) {
        const photo = keepPhoto(req, old.id, old.photo);
        db.prepare('UPDATE besnu_cards SET data=?, tpl=?, name=?, keyv=?, photo=?, updated=? WHERE id=?').run(JSON.stringify(c.d), c.tpl, c.name, c.key, photo, now, old.id);
        return res.json({ card: out(db.prepare('SELECT * FROM besnu_cards WHERE id=?').get(old.id)) });
      }
      return saveNew();
      function saveNew() {
        const id = newId(), price = Math.max(0, Math.round(+s.price || 0)), status = (s.lock === false || !price) ? 'free' : 'unpaid';
        const photo = keepPhoto(req, id, '');
        db.prepare('INSERT INTO besnu_cards (id, mobile, created, updated, data, tpl, name, keyv, amount, status, photo) VALUES (?,?,?,?,?,?,?,?,?,?,?)').run(id, req.user.mobile, now, now, JSON.stringify(c.d), c.tpl, c.name, c.key, price, status, photo);
        res.json({ card: out(db.prepare('SELECT * FROM besnu_cards WHERE id=?').get(id)), new: true });
      }
    } catch (e) { fail(req, res, e); }
  });
  /* online payment for a card */
  app.post('/api/besnu/pay/start', auth, async (req, res) => {
    const Z = RZP(); if (!Z.on) return bad(res, 400, 'Online payment is not available right now. Please pay by UPI or at the studio and call us with your card number.', null, 'NO_PAY');
    const r = db.prepare('SELECT * FROM besnu_cards WHERE id=? AND mobile=?').get(String(body(req).id || ''), req.user.mobile);
    if (!r) return bad(res, 404, 'We could not find this card in your account.', null, 'NOT_FOUND');
    if (r.status !== 'unpaid') return bad(res, 409, 'This card is already paid. You can download it.', null, 'PAID');
    try {
      let rzp = r.rzp_order;
      if (!rzp) {
        const x = await fetch('https://api.razorpay.com/v1/orders', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Basic ' + Buffer.from(Z.key + ':' + Z.secret).toString('base64') }, body: JSON.stringify({ amount: r.amount * 100, currency: 'INR', receipt: r.id, notes: { besnu_card: r.id } }) });
        const j = await x.json(); if (!x.ok || !j.id) throw new Error((j.error && j.error.description) || 'Razorpay error');
        rzp = j.id; db.prepare('UPDATE besnu_cards SET rzp_order=? WHERE id=?').run(rzp, r.id);
      }
      res.json({ key: Z.key, rzp, amount: r.amount * 100 });
    } catch (e) { console.error('Razorpay besnu', e.message); bad(res, 502, 'The payment page could not open right now. Your card is saved. Please try again in a minute.', null, 'PAY_START'); }
  });
  const useCoupon = r => { if (r && r.coupon) { db.prepare('INSERT INTO coupon_uses (code, mobile, order_id, t) VALUES (?,?,?,?)').run(r.coupon, r.mobile, r.id, Date.now()); db.prepare('UPDATE coupons SET used=used+1 WHERE code=?').run(r.coupon); } };
  const markPaid = (id, pay) => { const ch = db.prepare("UPDATE besnu_cards SET status='paid', rzp_payment=?, paid_at=?, updated=? WHERE id=? AND status='unpaid'").run(pay || '', Date.now(), Date.now(), id); if (ch.changes) useCoupon(db.prepare('SELECT * FROM besnu_cards WHERE id=?').get(id)); };
  /* coupon codes made in the admin (Marketing → Coupons) work on cards too */
  app.post('/api/besnu/cards/:id/coupon', auth, (req, res) => {
    const r = db.prepare('SELECT * FROM besnu_cards WHERE id=? AND mobile=?').get(String(req.params.id || ''), req.user.mobile);
    if (!r) return bad(res, 404, 'We could not find this card in your account.', null, 'NOT_FOUND');
    if (r.status !== 'unpaid') return bad(res, 409, 'This card is already paid.', null, 'PAID');
    const base = r.base == null ? r.amount : r.base, code = String(body(req).code || '').trim();
    if (!code) { db.prepare('UPDATE besnu_cards SET amount=?, base=?, coupon=NULL, rzp_order=NULL WHERE id=?').run(base, base, r.id); return res.json({ card: out(db.prepare('SELECT * FROM besnu_cards WHERE id=?').get(r.id)), off: 0 }); }
    const c = store.couponFor(code, base, req.user.mobile); if (c.error) return bad(res, 400, c.error, 'coupon', 'COUPON');
    let off = c.coupon.type === 'pct' ? Math.round(base * c.coupon.value / 100) : Math.round(c.coupon.value); if (c.coupon.max) off = Math.min(off, c.coupon.max); off = Math.max(0, Math.min(off, base));
    const amount = base - off, free = amount === 0;
    db.prepare(`UPDATE besnu_cards SET amount=?, base=?, coupon=?, rzp_order=NULL${free ? ", status='free', paid_at=?, note=?" : ''} WHERE id=?`).run(...[amount, base, c.coupon.code].concat(free ? [Date.now(), 'Free with coupon ' + c.coupon.code] : [], [r.id]));
    const nr = db.prepare('SELECT * FROM besnu_cards WHERE id=?').get(r.id); if (free) useCoupon(nr);
    res.json({ card: out(nr), off });
  });
  app.post('/api/besnu/pay/verify', auth, (req, res) => {
    const b = body(req), r = db.prepare('SELECT * FROM besnu_cards WHERE id=? AND mobile=?').get(String(b.id || ''), req.user.mobile);
    if (!r) return bad(res, 404, 'We could not find this card in your account.', null, 'NOT_FOUND');
    if (r.status !== 'unpaid') return res.json({ card: out(r) });
    const msg = `We could not confirm this payment. If money was taken from your account, please call us with card number ${r.id}.`;
    if (!r.rzp_order || !b.razorpay_payment_id || !b.razorpay_signature || b.razorpay_order_id !== r.rzp_order) return bad(res, 400, msg, null, 'PAY_CHECK');
    const sig = crypto.createHmac('sha256', RZP().secret).update(r.rzp_order + '|' + b.razorpay_payment_id).digest('hex');
    if (!safeEq(sig, b.razorpay_signature || '')) return bad(res, 400, msg, null, 'PAY_CHECK');
    const pid = clean(b.razorpay_payment_id, 40);
    if (X.PAY) { X.PAY.record({ kind: 'besnu', ref: r.id, gw_order: r.rzp_order, gw_payment: pid, amount: r.amount * 100, currency: 'INR', status: 'paid', sig_ok: 1, source: 'checkout' }); X.PAY.enrich(pid, r.amount * 100); }
    markPaid(r.id, pid);
    res.json({ card: out(db.prepare('SELECT * FROM besnu_cards WHERE id=?').get(r.id)) });
  });
  /* the main Razorpay webhook passes card payments here */
  const webhookPaid = (rzpOrder, payId) => { const r = db.prepare('SELECT id FROM besnu_cards WHERE rzp_order=?').get(rzpOrder); if (r) markPaid(r.id, payId); return !!r; };

  /* photos of old cards are removed after the number of days the admin chose */
  function housekeeping() {
    const days = Math.max(7, +S().keepDays || DEF.keepDays), cut = Date.now() - days * 864e5;
    for (const r of db.prepare("SELECT id, photo FROM besnu_cards WHERE photo!='' AND updated < ?").all(cut)) { fs.rmSync(path.join(DIR, r.photo), { force: true }); db.prepare("UPDATE besnu_cards SET photo='' WHERE id=?").run(r.id); }
    for (const f of fs.readdirSync(DIR)) if (f.startsWith('tmp-') && fs.statSync(path.join(DIR, f)).mtimeMs < Date.now() - 864e5) fs.rmSync(path.join(DIR, f), { force: true });
  }
  housekeeping(); setInterval(housekeeping, 6 * 3600e3).unref();

  /* ---------- admin (called from admin.js with its helpers) ---------- */
  function admin(R, A) {
    const { need, H, log } = A;
    R.get('/besnu', need('orders', 'view'), (req, res) => {
      const q = String(req.query.q || '').trim().toLowerCase(), st = String(req.query.status || ''), w = [], a = [];
      if (q) { w.push('(lower(id) LIKE ? OR lower(name) LIKE ? OR mobile LIKE ?)'); a.push(`%${q}%`, `%${q}%`, `%${q}%`); }
      if (['unpaid', 'paid', 'free'].includes(st)) { w.push('status=?'); a.push(st); }
      const rows = db.prepare(`SELECT * FROM besnu_cards ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY updated DESC LIMIT 300`).all(...a).map(r => Object.assign(out(r), { mobile: r.mobile, paidAt: r.paid_at, payment: r.rzp_payment || '', note: r.note || '' }));
      const sum = db.prepare("SELECT COUNT(*) n, COALESCE(SUM(CASE WHEN status='paid' THEN amount END),0) amt, SUM(status='unpaid') unpaid FROM besnu_cards").get();
      res.json({ settings: S(), rows, sum });
    });
    R.put('/besnu/settings', need('settings', 'edit'), H((req, res) => {
      const b = body(req), old = S(), price = Math.round(+b.price);
      if (!(price >= 0 && price <= 100000)) return bad(res, 400, 'Please type a price from 0 to 100000.', 'price');
      const next = Object.assign({}, old, { on: b.on !== false, lock: b.lock !== false, price, wm: clean(b.wm, 60) || DEF.wm, hidden: Array.isArray(b.hidden) ? b.hidden.map(x => clean(x, 30)).filter(Boolean).slice(0, 60) : old.hidden, keepDays: Math.max(7, Math.min(3650, Math.round(+b.keepDays) || DEF.keepDays)), manual: clean(b.manual, 300) });
      store.setS('besnu', next); log(req, 'settings', 'edit', 'besnu', `Besnu cards ${next.on ? 'on' : 'off'} · ₹${next.price} · ${next.lock ? 'pay before download' : 'free download'}`); res.json({ settings: next });
    }));
    const one = (req, res) => { const r = db.prepare('SELECT * FROM besnu_cards WHERE id=?').get(String(req.params.id || '')); if (!r) bad(res, 404, 'This card was not found.', null, 'NOT_FOUND'); return r; };
    R.get('/besnu/cards/:id', need('orders', 'view'), (req, res) => { const r = one(req, res); if (r) res.json({ card: Object.assign(out(r, true), { mobile: r.mobile }) }); });
    R.get('/besnu/cards/:id/photo', need('orders', 'view'), (req, res) => { const r = one(req, res); if (!r) return; if (!r.photo) return bad(res, 404, 'This card has no photo.', null, 'NO_PHOTO'); res.set('Cache-Control', 'private, no-store'); if (req.query.dl) { res.attachment(r.id + '-original' + path.extname(r.photo)); log(req, 'orders', 'download', r.id, `Downloaded original photo of card ${r.id}`); } res.sendFile(path.join(DIR, r.photo)); });
    R.post('/besnu/cards/:id/status', need('orders', 'edit'), H((req, res) => {
      const r = one(req, res); if (!r) return; const st = String(body(req).status || '');
      if (!['paid', 'free', 'unpaid'].includes(st)) return bad(res, 400, 'Please choose paid, free or not paid.', 'status');
      db.prepare('UPDATE besnu_cards SET status=?, paid_at=?, updated=?, note=? WHERE id=?').run(st, st === 'unpaid' ? null : Date.now(), Date.now(), clean(body(req).note, 200) || r.note || '', r.id);
      log(req, 'orders', 'edit', r.id, `Besnu card ${r.id} marked ${st === 'unpaid' ? 'not paid' : st}`); res.json({ card: out(db.prepare('SELECT * FROM besnu_cards WHERE id=?').get(r.id)) });
    }));
    R.put('/besnu/cards/:id', need('orders', 'edit'), withUpload, (req, res) => {
      const r = one(req, res); if (!r) { if (req.file) fs.rmSync(req.file.path, { force: true }); return; }
      try { const c = readCard(req), photo = keepPhoto(req, r.id, r.photo); db.prepare('UPDATE besnu_cards SET data=?, tpl=?, name=?, keyv=?, photo=?, updated=? WHERE id=?').run(JSON.stringify(c.d), c.tpl, c.name, c.key, photo, Date.now(), r.id); log(req, 'orders', 'edit', r.id, `Changed besnu card ${r.id}`); res.json({ card: out(db.prepare('SELECT * FROM besnu_cards WHERE id=?').get(r.id)) }); } catch (e) { fail(req, res, e); }
    });
    R.delete('/besnu/cards/:id', need('orders', 'manage'), H((req, res) => {
      const r = one(req, res); if (!r) return; if (r.photo) fs.rmSync(path.join(DIR, r.photo), { force: true });
      db.prepare('DELETE FROM besnu_cards WHERE id=?').run(r.id); log(req, 'orders', 'delete', r.id, `Deleted besnu card ${r.id} (${r.name})`); res.json({ ok: true });
    }));
  }
  const byOrder = o => db.prepare('SELECT * FROM besnu_cards WHERE rzp_order=?').get(o);
  return { admin, webhookPaid, keyOf, byOrder };
};

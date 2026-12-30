// MYPRINTINGO server
// - customer login (mobile + password), saved delivery addresses (map pin or typed)
// - orders with photo upload (50 MB per photo), prices checked on the server from catalog.js
// - Razorpay online payment (UPI, cards, netbanking, wallets) + cash on delivery
// - order tracking: status history, delivery partner, ETA
// - photos deleted automatically 7 days after upload
// - owner panel at /admin
// Run: npm install && ADMIN_PASSWORD=... RAZORPAY_KEY_ID=... RAZORPAY_KEY_SECRET=... node server.js

/* settings.env (next to server.js): KEY=value lines, e.g. ADMIN_PASSWORD, PORT, RAZORPAY_KEY_ID. Real environment values win. */
try { for (const line of require('fs').readFileSync(require('path').join(__dirname, 'settings.env'), 'utf8').split(/\r?\n/)) { const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line); if (m && !line.trim().startsWith('#') && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2'); } } catch (e) { }
process.env.TZ = process.env.TZ || 'Asia/Kolkata'; // shop hours and delivery times are in Indian time
const express = require('express');
const multer = require('multer');
const Database = require('better-sqlite3');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const CAT = require('./public/catalog.js');

const PORT = process.env.PORT || 3000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
/* Razorpay, SMS, photo-keeping days and unpaid-order hours are set in the admin panel (Settings); these env values are only the first-run defaults */
const OTP_DEV = process.env.OTP_DEV === '1';            // testing only: print OTP in the server log instead of SMS
const CONTACT = process.env.CONTACT_EMAIL || 'hello@myprintingo.com'; // sent to OpenStreetMap with map lookups
const MAX_FILE = 50 * 1024 * 1024;      // 50 MB per photo
const MAX_FILES = 60;                   // photos per order
const ALBUM_KEEP_DAYS = 30;             // photo album orders keep their photos this long (design and approval take time)
/* folders of the MYPRINTINGO package: when they sit next to this folder they are used, so files replaced there go live */
const SIB = n => { const d = path.join(__dirname, '..', n); return fs.existsSync(d) ? d : null; };
/* a persistent disk mounted at /data (Voroa, Render, Railway style hosts): used automatically, so a new deploy
   (which replaces the app folder) never wipes orders, customers, settings or uploaded pictures */
const devOf = d => { try { return fs.statSync(d).dev; } catch (e) { return null; } };
const VOL = process.env.PERSISTENT_DIR || (devOf('/data') != null && devOf('/data') !== devOf('/') && devOf('/data') !== devOf(__dirname) ? '/data' : null);
const DATA = process.env.DATA_DIR || SIB('05-server-data') || (VOL ? path.join(VOL, 'db') : path.join(__dirname, 'data'));
const PHOTOS = process.env.PHOTOS_DIR || SIB('02-product-photos');
process.env.PRICE_DIR = process.env.PRICE_DIR || SIB('03-price-excel') || (VOL ? path.join(VOL, 'price-update') : '');
/* pictures uploaded in the admin panel (products, banners) live with the data when the package folders or a disk are used */
if (!process.env.SITE_UPLOADS && (SIB('05-server-data') || VOL)) process.env.SITE_UPLOADS = path.join(DATA, 'site-uploads');
if (process.env.SITE_UPLOADS) fs.mkdirSync(process.env.SITE_UPLOADS, { recursive: true });
const UPLOADS = path.join(DATA, 'uploads');
const TMP = path.join(DATA, 'tmp');
fs.mkdirSync(UPLOADS, { recursive: true }); fs.mkdirSync(TMP, { recursive: true });
/* is the data on its own disk? If it sits on the same disk as the app on a host that rebuilds the app on every
   deploy, everything is lost at the next deploy: say so loudly in the log and in the admin panel. */
process.env.MP_DATA_DIR = DATA;
process.env.MP_DATA_SAFE = (process.env.DATA_PERSISTENT === '1' || (devOf(DATA) != null && devOf(DATA) !== devOf(__dirname))) ? '1' : '0';
console.log(`Data folder: ${DATA}${process.env.MP_DATA_SAFE === '1' ? ' (separate disk)' : ' — WARNING: same disk as the app. On Voroa/Render-style hosts add a persistent disk mounted at /data, or orders and settings are lost on the next deploy.'}`);


// ---------- database ----------
const db = new Database(path.join(DATA, 'myprinting.db'));
db.pragma('journal_mode = WAL');
db.exec(`
CREATE TABLE IF NOT EXISTS users (mobile TEXT PRIMARY KEY, name TEXT NOT NULL, hash TEXT NOT NULL, created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, mobile TEXT NOT NULL, created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS addresses (id TEXT PRIMARY KEY, mobile TEXT NOT NULL, data TEXT NOT NULL, created INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS addresses_mobile ON addresses(mobile, created DESC);
CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY, mobile TEXT NOT NULL, created INTEGER NOT NULL, status TEXT NOT NULL,
  data TEXT NOT NULL, total INTEGER NOT NULL, files_deleted INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS orders_mobile ON orders(mobile, created DESC);
CREATE TABLE IF NOT EXISTS otps (mobile TEXT NOT NULL, purpose TEXT NOT NULL, hash TEXT NOT NULL, exp INTEGER NOT NULL, tries INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL, PRIMARY KEY (mobile, purpose));
CREATE TABLE IF NOT EXISTS otp_log (mobile TEXT NOT NULL, t INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS biz (mobile TEXT PRIMARY KEY, data TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', grp INTEGER, created INTEGER NOT NULL, updated INTEGER);
`);
// columns added in this version (safe to run on an older database)
/* franchise branches: an order goes to the branch that covers its pin code or city; no branch = head office */
db.exec('CREATE TABLE IF NOT EXISTS branches (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, data TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, created INTEGER NOT NULL)');
for (const c of ['refunds TEXT', 'notes TEXT', 'ikey TEXT', 'pay_mode TEXT', "pay_status TEXT", 'rzp_order TEXT', 'rzp_payment TEXT', "history TEXT", 'partner TEXT', 'eta INTEGER', 'branch INTEGER']) {
  try { db.exec('ALTER TABLE orders ADD COLUMN ' + c); } catch (e) { /* already there */ }
}
for (const c of ['blocked INTEGER NOT NULL DEFAULT 0', 'note TEXT', 'last_login INTEGER', 'email TEXT', 'verified INTEGER NOT NULL DEFAULT 0', 'adult INTEGER']) { try { db.exec('ALTER TABLE users ADD COLUMN ' + c); } catch (e) { } }
db.exec('CREATE TABLE IF NOT EXISTS quotes (id INTEGER PRIMARY KEY AUTOINCREMENT, created INTEGER NOT NULL, name TEXT, mobile TEXT, email TEXT, product TEXT, qty INTEGER, note TEXT, done INTEGER NOT NULL DEFAULT 0)');
try { db.exec("ALTER TABLE quotes ADD COLUMN status TEXT NOT NULL DEFAULT 'new'"); } catch (e) { }
try { db.exec('ALTER TABLE quotes ADD COLUMN admin_note TEXT'); } catch (e) { }
/* products, categories, masters, coupons, pages and settings (all editable in the admin panel) */
const store = require('./store')(db, CAT);
if (!store.getS('secret', '')) store.setS('secret', crypto.randomBytes(24).toString('hex'));
const SECRET = store.getS('secret', '');
const cfg = k => store.getS(k, {});
const RZP = () => { const p = cfg('payment'); return { key: p.rzpKey || '', secret: p.rzpSecret || '', webhook: p.rzpWebhook || '', on: p.online !== false && !!(p.rzpKey && p.rzpSecret) }; };
const SMS_KEY = () => cfg('notify').sms || '';
const KEEP_DAYS_NOW = () => Math.min(90, Math.max(1, +cfg('general').keepDays || 7));
const PENDING_NOW = () => Math.min(168, Math.max(1, +cfg('payment').pendingHours || 24));

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
/* gzip pages, scripts and data: the home page goes from about 470 KB to about 110 KB (photos are already compressed) */
app.use(require('compression')({ threshold: 1024, filter: (req, res) => !/^image\/|^video\//.test(String(res.getHeader('Content-Type') || '')) && require('compression').filter(req, res) }));
let CONFC = null; /* cached website settings, see /conf.js; any change clears it */
app.use((req, res, next) => { if (req.method !== 'GET' && req.method !== 'HEAD') res.on('finish', () => { CONFC = null; }); next(); });
/* security headers (DPDP Rule 6: reasonable security safeguards) */
app.use((req, res, next) => {
  res.set({ 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'SAMEORIGIN', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'Permissions-Policy': 'camera=(self), geolocation=(self), microphone=(), payment=(self "https://checkout.razorpay.com" "https://api.razorpay.com")' });
  if (req.secure) res.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  next();
});

// ---------- helpers ----------
const SESSION_DAYS = 60;
const newToken = () => crypto.randomBytes(32).toString('hex');
const okMobile = m => /^[6-9][0-9]{9}$/.test(m || '');
const clean = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, n || 120);
const newOrderId = () => 'MP' + Date.now().toString().slice(-6) + crypto.randomBytes(1).toString('hex').toUpperCase();
const J = (s, d) => { try { return s ? JSON.parse(s) : d; } catch (e) { return d; } };
const { V, LIM } = CAT;
/* every API error has the same shape: { error: message for the customer, field: which input is wrong, code } */
class UserError extends Error { constructor(msg, field, status, code) { super(msg); this.field = field; this.status = status || 400; this.code = code; } }
const bad = (res, status, error, field, code) => res.status(status).json(Object.assign({ error }, field ? { field } : {}, code ? { code } : {}));
const check = (msg, field) => { if (msg) throw new UserError(msg, field); };
const send = (res, e) => e instanceof UserError ? bad(res, e.status, e.message, e.field, e.code) : (console.error(e), bad(res, 500, 'Our server could not finish this. Please try again in a minute.', null, 'SERVER'));
/* simple per-IP limiter for sign up, login, OTP and quote forms. The numbers are generous on purpose: in India many phones
   share one public address (mobile networks, college or office Wi-Fi). Each mobile number has its own tighter limits. */
const hits = new Map();
const limit = (name, max, mins) => (req, res, next) => {
  const k = name + '|' + req.ip, now = Date.now(), r = (hits.get(k) || []).filter(t => now - t < mins * 60e3);
  if (r.length >= max) return bad(res, 429, `Too many tries from this device. Please wait ${mins} minutes and try again.`, null, 'RATE');
  r.push(now); hits.set(k, r);
  if (hits.size > 20000) for (const [k2, v] of hits) { if (!v.length || now - v[v.length - 1] > 3600e3) hits.delete(k2); } /* drop old entries only, never everyone's */
  next();
};
/* accounts made with a code or Google have no password: a marker that never matches, made without the slow bcrypt work
   (hashing a throw-away password for every new account held the whole site up when many people signed up at once) */
const NOPW = () => '!nopw:' + crypto.randomBytes(12).toString('hex');
const pwOk = (pw, hash) => typeof hash === 'string' && hash.startsWith('$2') && bcrypt.compareSync(String(pw || ''), hash);
const safeEq = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };

function startSession(mobile) {
  const token = newToken();
  db.prepare('INSERT INTO sessions (token, mobile, created) VALUES (?,?,?)').run(token, mobile, Date.now());
  return token;
}
function auth(req, res, next) {
  const t = (req.get('authorization') || '').replace(/^Bearer\s+/i, '');
  const s = t && db.prepare('SELECT * FROM sessions WHERE token=?').get(t);
  if (!t) return bad(res, 401, 'Please sign in to continue.', null, 'SESSION');
  if (!s || Date.now() - s.created > SESSION_DAYS * 864e5) return bad(res, 401, 'Your sign-in has expired. Please sign in again.', null, 'SESSION');
  const u = db.prepare('SELECT mobile, name, email FROM users WHERE mobile=?').get(s.mobile); if (u && !u.email) delete u.email;
  if (!u) return bad(res, 401, 'Your account was not found. Please sign in again.', null, 'SESSION');
  if (db.prepare('SELECT blocked FROM users WHERE mobile=?').get(s.mobile).blocked) { db.prepare('DELETE FROM sessions WHERE mobile=?').run(s.mobile); return bad(res, 401, `Your account is on hold. Please call us on ${cfg('contact').phone || 'our shop number'}.`, null, 'SESSION'); }
  req.user = u; req.token = t; next();
}
const tries = new Map();
const blocked = key => { const r = tries.get(key); if (r && Date.now() - r.t > 15 * 60e3) { tries.delete(key); return false; } return !!(r && r.n >= 10); };
const failed = key => { const r = tries.get(key) || { n: 0, t: Date.now() }; r.n++; tries.set(key, r); };

// address check shared by saved addresses and orders
function cleanAddress(a) {
  if (!a || typeof a !== 'object') throw new UserError('Please add a delivery address.', 'address');
  check(V.house(a.house), 'house'); check(V.area(a.area), 'area'); check(V.landmark(a.landmark), 'landmark'); check(V.pin(a.pin), 'pin'); check(V.city(a.city, String(a.pin).trim()), 'city');
  const st = String(a.state || '').trim() || CAT.stateOfPin(String(a.pin).trim()); check(V.state(st), 'state'); check(V.country(a.country), 'country');
  const sp = CAT.stateOfPin(String(a.pin).trim()); if (sp && sp !== st && (sp === 'Gujarat' || st === 'Gujarat')) throw new UserError(`Pincode ${String(a.pin).trim()} is in ${sp}. Please check the pincode or the state.`, 'state');
  check(V.name(a.rname, 'receiver name', true), 'rname'); check(V.mobile(a.rphone, 'receiver mobile number', true), 'rphone');
  const out = {
    label: ['Home', 'Shop', 'Office', 'Other'].includes(a.label) ? a.label : 'Home',
    house: V.squash(a.house), area: V.squash(a.area), landmark: V.squash(a.landmark), pin: String(a.pin).trim(), city: V.squash(a.city) || CAT.cityOf(String(a.pin).trim()), state: st, country: 'India',
    rname: V.squash(a.rname), rphone: a.rphone ? V.mobileOf(a.rphone) : '', how: a.how === 'map' ? 'map' : 'type', lat: null, lng: null
  };
  if (out.how === 'map' && a.lat != null && a.lng != null) {
    const lat = +a.lat, lng = +a.lng;
    if (!isFinite(lat) || !isFinite(lng) || !CAT.inZone(lat, lng)) throw new UserError('The map pin is outside our delivery area. Move the pin to your address, or choose “Type address”.', 'map');
    out.lat = +lat.toFixed(6); out.lng = +lng.toFixed(6);
  } else out.how = 'type';
  return out;
}

function branchFor(address, delivery) {
  if (!address || delivery === 'pickup') return null;
  const L = db.prepare('SELECT * FROM branches WHERE active=1').all().map(b => Object.assign({ id: b.id, name: b.name }, J(b.data, {})));
  const pin = String(address.pin || ''), city = String(address.city || '').trim().toLowerCase();
  return L.find(b => (b.pins || []).includes(pin)) || (city && L.find(b => String(b.city || '').trim().toLowerCase() === city)) || null;
}
const branchName = id => { if (!id) return ''; const b = db.prepare('SELECT name FROM branches WHERE id=?').get(id); return b ? b.name : ''; };
function orderOut(r) {
  const d = J(r.data, {});
  return Object.assign(d, {
    id: r.id, created: r.created, status: r.status, total: r.total, filesDeleted: !!r.files_deleted, branch: r.branch || null, branchName: branchName(r.branch),
    payMode: r.pay_mode || 'cod', payStatus: r.pay_status || 'cod', history: J(r.history, []), partner: J(r.partner, null),
    eta: r.eta || d.eta
  });
}
/* what the customer may see: never the delivery company we booked (only admin sees that) */
function custOut(r) {
  const o = orderOut(r), p = o.partner;
  if (p) { const q = { phone: p.phone || '' }; if (o.shipBy !== 'courier' && p.name) q.name = p.name; if (p.awb) q.awb = p.awb; if (p.track) q.track = p.track; o.partner = q; }
  return RID ? RID.forCustomer(r, o) : o;
}
function setStatus(id, status, extra) {
  const r = db.prepare('SELECT * FROM orders WHERE id=?').get(id); if (!r) return;
  if (r.status !== status) setImmediate(() => { try { OM.onStatus(id, status); } catch (e) { } });
  const h = J(r.history, []);
  if (!h.some(x => x.s === status) || status === 'cancelled') h.push({ s: status, t: Date.now() });
  db.prepare('UPDATE orders SET status=?, history=? WHERE id=?').run(status, JSON.stringify(h), id);
  if (extra) for (const k in extra) db.prepare(`UPDATE orders SET ${k}=? WHERE id=?`).run(extra[k], id);
}
const PAY = require('./payments')({ db, J, RZP });
const OM = require('./ordermail')({ db, J, store, CAT, orderOut }); // order emails to customers
let BES = null, RID = null, BDAY = null; // set below, once the card maker and riders are mounted
function markPaid(id, paymentId) {
  const r = db.prepare('SELECT * FROM orders WHERE id=?').get(id);
  if (!r || r.pay_status === 'paid') return;
  const d = J(r.data, {});
  db.prepare('UPDATE orders SET pay_status=?, rzp_payment=?, eta=? WHERE id=?').run('paid', paymentId || '', CAT.eta(d.items || [], Date.now(), d.delivery === 'urgent', d.shipDays), id);
  setStatus(id, 'confirmed');
}

// ---------- Razorpay webhook (needs the raw body, so it comes before express.json) ----------
app.post('/api/pay/webhook', express.raw({ type: '*/*', limit: '1mb' }), (req, res) => {
  const WH = RZP().webhook;
  if (!WH) return res.status(400).end();
  const sig = crypto.createHmac('sha256', WH).update(req.body).digest('hex');
  if (!safeEq(sig, req.get('x-razorpay-signature') || '')) return res.status(400).end();
  const evId = String(req.get('x-razorpay-event-id') || '').slice(0, 80);
  if (PAY.seen(evId)) return res.json({ ok: true, again: true });            // Razorpay sends the same event again: do nothing twice
  const ev = J(req.body.toString(), {}), P = ev.payload || {};
  const p = P.payment && P.payment.entity, rf = P.refund && P.refund.entity;
  const base = p ? { gw_payment: p.id, gw_order: p.order_id, amount: p.amount, currency: p.currency, method: p.method, status: p.status, fee: p.fee, tax: p.tax, sig_ok: 1, source: 'webhook' } : null;
  if (p && (ev.event === 'payment.captured' || ev.event === 'order.paid')) {
    const r = p.order_id && db.prepare('SELECT * FROM orders WHERE rzp_order=?').get(p.order_id);
    if (r) {
      const issue = (p.amount !== r.total * 100 || p.currency !== 'INR') ? 'mismatch' : (r.pay_status === 'paid' || r.pay_status === 'refunded') && r.rzp_payment && r.rzp_payment !== p.id ? 'duplicate' : undefined;
      PAY.record(Object.assign(base, { kind: 'order', ref: r.id, status: 'captured', issue }));
      if (!issue) markPaid(r.id, p.id);                                       // order becomes paid only when the amount is right
    } else {
      const c = BES && p.order_id ? BES.byOrder(p.order_id) : null;
      if (c) {
        const issue = (p.amount !== c.amount * 100 || p.currency !== 'INR') ? 'mismatch' : c.status === 'paid' && c.rzp_payment && c.rzp_payment !== p.id ? 'duplicate' : undefined;
        PAY.record(Object.assign(base, { kind: 'besnu', ref: c.id, status: 'captured', issue }));
        if (!issue) BES.webhookPaid(p.order_id, p.id);
      } else PAY.record(Object.assign(base, { kind: 'unknown', status: 'captured', issue: 'unmatched' }));
    }
  } else if (p && ev.event === 'payment.failed') {
    const r = p.order_id && db.prepare('SELECT id FROM orders WHERE rzp_order=?').get(p.order_id), c = !r && BES && p.order_id ? BES.byOrder(p.order_id) : null;
    PAY.record(Object.assign(base, { kind: r ? 'order' : c ? 'besnu' : 'unknown', ref: r ? r.id : c ? c.id : undefined, status: 'failed', fail_code: p.error_code, fail_desc: p.error_description }));
  } else if (p && ev.event === 'payment.authorized') {
    const r = p.order_id && db.prepare('SELECT id FROM orders WHERE rzp_order=?').get(p.order_id);
    PAY.record(Object.assign(base, { kind: r ? 'order' : undefined, ref: r ? r.id : undefined, status: 'authorized' }));
  }
  if (rf && /^refund\./.test(ev.event || '')) {                               // refund done / failed at Razorpay
    const st = ev.event === 'refund.failed' ? 'failed' : ev.event === 'refund.processed' ? 'processed' : 'pending';
    const r = db.prepare('SELECT id, refunds FROM orders WHERE rzp_payment=?').get(rf.payment_id);
    if (r) { const L = J(r.refunds, []); let ch = false; for (const x of L) if (x.ref === rf.id && x.status !== st) { x.status = st; ch = true; } if (ch) db.prepare('UPDATE orders SET refunds=? WHERE id=?').run(JSON.stringify(L), r.id); }
  }
  PAY.markEvent(evId, ev.event);
  res.json({ ok: true });
});

app.use('/api', express.json({ limit: '200kb' }));
app.use('/api', (err, req, res, next) => {
  if (err.type === 'entity.too.large') return bad(res, 413, 'This form sent too much text. Please shorten it and try again.', null, 'TOO_LARGE');
  if (err.type === 'entity.parse.failed') return bad(res, 400, 'The form could not be read. Please refresh the page and try again.', null, 'BAD_JSON');
  next(err);
});
const body = req => (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) ? req.body : {};

// ---------- account ----------
app.get('/api/ping', (req, res) => { const c = store.getConfig(); res.json({ ok: true, app: 'myprinting', pay: c.PAY.online, cod: c.PAY.cod, studio: c.PAY.studio, open: c.SITE.open, otp: OTP_ON(), otpVia: OTP_VIA(), google: (() => { const g = store.getS('login', {}); return g.google && /^[0-9]{6,20}-[a-z0-9]{10,64}\.apps\.googleusercontent\.com$/.test(g.googleId || '') ? g.googleId : ''; })() }); });
/* live settings for the website (no secrets): products, prices, delivery, contact, banners, pages */
/* the website's settings: built once and kept (with a gzipped copy) until anything is changed. Any change
   (admin save, order, stock, sign up) clears it, and it is rebuilt at least every 30 seconds (shop open/closed by the clock). */
app.get('/conf.js', (req, res) => {
  if (!CONFC || Date.now() - CONFC.t > 30e3) { const b = Buffer.from('window.MPCONF=' + JSON.stringify(store.publicConfig()).replace(/</g, '\\u003c') + ';'); CONFC = { t: Date.now(), b, gz: require('zlib').gzipSync(b), tag: 'W/"c' + require('crypto').createHash('sha1').update(b).digest('hex').slice(0, 16) + '"' }; }
  res.set({ 'Cache-Control': 'no-cache', 'ETag': CONFC.tag, 'Vary': 'Accept-Encoding' }).type('application/javascript');
  if (req.get('if-none-match') === CONFC.tag) return res.status(304).end();
  if (/\bgzip\b/.test(req.get('accept-encoding') || '')) { res.set('Content-Encoding', 'gzip'); return res.end(CONFC.gz); }
  res.end(CONFC.b);
});
app.post('/api/coupon', limit('coupon', 600, 15), (req, res) => {
  const b = body(req), t = req.get('authorization') ? (db.prepare('SELECT mobile FROM sessions WHERE token=?').get((req.get('authorization') || '').replace(/^Bearer\s+/i, '')) || {}).mobile : null;
  const sub = Number.isFinite(+b.sub) ? +b.sub : null, r = store.couponFor(b.code, sub, t);
  if (r.error) return bad(res, 400, r.error, 'coupon', 'COUPON');
  res.json({ coupon: r.coupon });
});

// ---------- OTP: login without password, and reset a forgotten password ----------
const otpHash = (m, p, c) => crypto.createHash('sha256').update(`${m}|${p}|${c}|${SECRET}`).digest('hex');
/* codes go by SMS, by WhatsApp (an approved WhatsApp template through Fast2SMS), or WhatsApp first and SMS if that fails */
const F2S = (process.env.FAST2SMS_URL || 'https://www.fast2sms.com').replace(/\/$/, '');
const OTP_VIA = () => { const n = cfg('notify'), wa = !!(n.waPhoneId && n.waTemplate); const v = n.otpVia || 'sms'; return v === 'sms' || !wa ? 'sms' : v; };
const OTP_ON = () => !!(SMS_KEY() || OTP_DEV);
async function sendSmsCode(mobile, code) {
  const r = await fetch(`${F2S}/dev/bulkV2?authorization=${encodeURIComponent(SMS_KEY())}&route=otp&variables_values=${code}&flash=0&numbers=${mobile}`, { signal: AbortSignal.timeout(15000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.return === false) throw new Error('SMS failed: ' + (j.message || r.status));
}
async function sendWaCode(mobile, code) {
  const n = cfg('notify'), vars = String(n.waVars || '{code}').split('{code}').join(code);
  const q = new URLSearchParams({ message_id: String(n.waTemplate), phone_number_id: String(n.waPhoneId), numbers: mobile, variables_values: vars });
  const r = await fetch(F2S + '/dev/whatsapp?' + q, { headers: { Authorization: SMS_KEY() }, signal: AbortSignal.timeout(15000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.return === false || j.status === false) throw new Error('WhatsApp failed: ' + (j.message || r.status));
}
/* any approved WhatsApp template (birthday wishes use this) */
async function sendWa(mobile, template, vars) {
  const n = cfg('notify'); if (!n.waPhoneId) throw new Error('Add the WhatsApp phone number ID in Settings › Notifications.');
  if (OTP_DEV && !SMS_KEY()) { console.log(`WhatsApp to ${mobile}: template ${template} · ${vars}`); return; }
  const q = new URLSearchParams({ message_id: String(template), phone_number_id: String(n.waPhoneId), numbers: mobile, variables_values: String(vars || '') });
  const r = await fetch(F2S + '/dev/whatsapp?' + q, { headers: { Authorization: SMS_KEY() }, signal: AbortSignal.timeout(15000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.return === false || j.status === false) throw new Error('WhatsApp failed: ' + (j.message || r.status));
}
async function sendSms(mobile, code) {
  const via = OTP_VIA();
  if (OTP_DEV && !SMS_KEY()) { console.log(`OTP for ${mobile}: ${code}`); return via === 'sms' ? 'sms' : 'whatsapp'; }
  if (via === 'sms') { await sendSmsCode(mobile, code); return 'sms'; }
  try { await sendWaCode(mobile, code); return 'whatsapp'; }
  catch (e) { if (via !== 'wa_sms') throw e; console.error('OTP', e.message, '- sending by SMS'); await sendSmsCode(mobile, code); return 'sms'; }
}
app.post('/api/otp/send', limit('otp', 300, 60), async (req, res) => {
  try {
    const b = body(req), mobile = V.mobileOf(b.mobile), purpose = ['reset', 'signup', 'rider', 'riderlogin'].includes(b.purpose) ? b.purpose : 'login';
    if (!OTP_ON()) throw new UserError('Sign in with a code is not available right now. Please use your password.', null, 400, 'NO_OTP');
    check(V.mobile(b.mobile), 'mobile');
    if (purpose === 'signup' && db.prepare('SELECT 1 FROM users WHERE mobile=?').get(mobile)) throw new UserError('This mobile number already has an account. Please sign in, or use “Forgot password?”.', 'mobile', 409, 'EXISTS');
    if (purpose === 'rider' && RID && RID.isRider(mobile)) throw new UserError('This number is already a MYPRINTINGO rider. Please use “I am already a rider”.', 'mobile', 409, 'EXISTS');
    if (purpose === 'riderlogin' && !(RID && RID.isRider(mobile))) throw new UserError('No working rider with this number. Please check the number, or join as a new rider.', 'mobile', 404, 'NO_RIDER');
    if (purpose === 'reset' && !db.prepare('SELECT 1 FROM users WHERE mobile=?').get(mobile)) throw new UserError('There is no account with this mobile number. Please check the number, or create a new account.', 'mobile', 404);
    const now = Date.now();
    db.prepare('DELETE FROM otp_log WHERE t < ?').run(now - 3600e3);
    const recent = db.prepare('SELECT t FROM otp_log WHERE mobile=? ORDER BY t DESC').all(mobile);
    if (recent[0] && now - recent[0].t < 45e3) throw new UserError(`Please wait ${Math.ceil((45e3 - (now - recent[0].t)) / 1000)} seconds before asking for a new code.`, null, 429, 'WAIT');
    if (recent.length >= 5) throw new UserError('You have asked for 5 codes in the last hour. Please try again after an hour, or sign in with your password.', null, 429, 'RATE');
    const code = String(crypto.randomInt(100000, 1000000));
    let via; try { via = await sendSms(mobile, code); } catch (e) { console.error('OTP', e.message); throw new UserError(OTP_VIA() === 'sms' ? 'We could not send the SMS right now. Please try again in a minute, or sign in with your password.' : 'We could not send the code on WhatsApp right now. Please try again in a minute, or sign in with your password.', null, 502, 'SMS'); }
    db.prepare('INSERT OR REPLACE INTO otps (mobile, purpose, hash, exp, tries, created) VALUES (?,?,?,?,0,?)').run(mobile, purpose, otpHash(mobile, purpose, code), now + 10 * 60e3, now);
    db.prepare('INSERT INTO otp_log (mobile, t) VALUES (?,?)').run(mobile, now);
    res.json({ ok: true, via });
  } catch (e) { send(res, e); }
});
function checkOtp(mobile, purpose, code, keep) {
  const r = db.prepare('SELECT * FROM otps WHERE mobile=? AND purpose=?').get(mobile, purpose);
  if (!r) return 'Please ask for a code first.';
  if (Date.now() > r.exp) return 'This code has expired (codes work for 10 minutes). Please tap “Send the code again”.';
  if (r.tries >= 5) return 'Too many wrong codes. Please tap “Send the code again” for a new one.';
  if (!safeEq(r.hash, otpHash(mobile, purpose, String(code || '').trim()))) { db.prepare('UPDATE otps SET tries=tries+1 WHERE mobile=? AND purpose=?').run(mobile, purpose); return `This code is not correct. Please check the message and try again (${4 - r.tries} tries left).`; }
  if (!keep) db.prepare('DELETE FROM otps WHERE mobile=? AND purpose=?').run(mobile, purpose);
  return '';
}
/* DPDP Act: accounts are for adults (18+). A child's order is placed by a parent or guardian from their own account. */
const adultOk = b => BDAY.adultFrom(b);
app.post('/api/otp/login', limit('auth', 600, 15), (req, res) => {
  try {
    const b = body(req), mobile = V.mobileOf(b.mobile);
    check(V.mobile(b.mobile), 'mobile'); check(V.otp(b.code), 'code');
    const u = db.prepare('SELECT * FROM users WHERE mobile=?').get(mobile);
    if (u && u.blocked) throw new UserError(`Your account is on hold. Please call us on ${cfg('contact').phone || 'our shop number'}.`, 'mobile', 403, 'BLOCKED');
    if (!u && !V.squash(b.name)) { const e0 = checkOtp(mobile, 'login', b.code, true); if (e0) throw new UserError(e0, 'code'); return res.json({ needName: true }); }
    let adult = null; if (!u) { check(V.name(b.name), 'name'); adult = adultOk(b); }
    const err = checkOtp(mobile, 'login', b.code); if (err) throw new UserError(err, 'code');
    if (!u) db.prepare('INSERT INTO users (mobile, name, hash, created, adult) VALUES (?,?,?,?,?)').run(mobile, V.squash(b.name), NOPW(), Date.now(), adult.at);
    if (!u) BDAY.saveSignup(mobile, adult);
    res.json({ token: startSession(mobile), user: { name: u ? u.name : V.squash(b.name), mobile } });
  } catch (e) { send(res, e); }
});
app.post('/api/otp/reset', limit('auth', 600, 15), (req, res) => {
  try {
    const b = body(req), mobile = V.mobileOf(b.mobile);
    check(V.mobile(b.mobile), 'mobile'); check(V.otp(b.code), 'code'); check(V.password(b.password, mobile), 'password');
    const u = db.prepare('SELECT * FROM users WHERE mobile=?').get(mobile);
    if (!u) throw new UserError('There is no account with this mobile number.', 'mobile', 404);
    if (u && u.blocked) throw new UserError(`Your account is on hold. Please call us on ${cfg('contact').phone || 'our shop number'}.`, 'mobile', 403, 'BLOCKED');
    const err = checkOtp(mobile, 'reset', b.code); if (err) throw new UserError(err, 'code');
    db.prepare('UPDATE users SET hash=? WHERE mobile=?').run(bcrypt.hashSync(String(b.password), 10), mobile);
    db.prepare('DELETE FROM sessions WHERE mobile=?').run(mobile); tries.delete(mobile);
    res.json({ token: startSession(mobile), user: { name: u.name, mobile } });
  } catch (e) { send(res, e); }
});

app.post('/api/signup', limit('signup', 300, 60), (req, res) => {
  try {
    const b = body(req), mobile = V.mobileOf(b.mobile);
    check(V.name(b.name), 'name'); check(V.mobile(b.mobile), 'mobile'); check(V.password(b.password, mobile), 'password');
    const email = String(b.email || '').trim().toLowerCase(); if (email) check(V.email(email), 'email');
    const adult = adultOk(b);
    if (db.prepare('SELECT 1 FROM users WHERE mobile=?').get(mobile)) throw new UserError('This mobile number already has an account. Please sign in, or use “Forgot password?”.', 'mobile', 409, 'EXISTS');
    /* like Amazon: the mobile number is checked with an SMS code (required once SMS is set up) */
    let verified = 0;
    if (SMS_KEY() || b.code != null) { check(V.otp(b.code), 'code'); const m = checkOtp(mobile, 'signup', b.code); if (m) throw new UserError(m, 'code'); verified = 1; }
    db.prepare('INSERT INTO users (mobile, name, hash, created, email, verified, adult) VALUES (?,?,?,?,?,?,?)').run(mobile, V.squash(b.name), bcrypt.hashSync(String(b.password), 10), Date.now(), email || null, verified, adult.at);
    BDAY.saveSignup(mobile, adult);
    res.json({ token: startSession(mobile), user: { name: V.squash(b.name), mobile, email } });
  } catch (e) { send(res, e); }
});
app.post('/api/login', limit('auth', 600, 15), (req, res) => {
  try {
    const b = body(req), mobile = V.mobileOf(b.mobile);
    check(V.mobile(b.mobile), 'mobile'); check(V.loginPassword(b.password), 'password');
    if (blocked(mobile)) throw new UserError('Too many wrong passwords for this number. Please wait 15 minutes, or use “Forgot password?”.', null, 429, 'RATE');
    const u = db.prepare('SELECT * FROM users WHERE mobile=?').get(mobile);
    if (!u) throw new UserError('There is no account with this mobile number. Please check it, or create an account.', 'mobile', 401, 'NO_USER');
    if (u && u.blocked) throw new UserError(`Your account is on hold. Please call us on ${cfg('contact').phone || 'our shop number'}.`, 'mobile', 403, 'BLOCKED');
    if (!pwOk(b.password, u.hash)) { failed(mobile); throw new UserError('The password is not correct. Please try again, or use “Forgot password?”.', 'password', 401, 'BAD_PASSWORD'); }
    tries.delete(mobile); db.prepare('UPDATE users SET last_login=? WHERE mobile=?').run(Date.now(), mobile);
    res.json({ token: startSession(mobile), user: { name: u.name, mobile: u.mobile } });
  } catch (e) { send(res, e); }
});
app.get('/api/me', auth, (req, res) => res.json({ user: req.user }));
/* welcome offer: only before the customer's first order (cancelled orders do not count) */
const firstOrder = mobile => !db.prepare("SELECT 1 FROM orders WHERE mobile=? AND status!='cancelled' LIMIT 1").get(mobile);
app.get('/api/welcome', auth, (req, res) => { const W = store.getConfig().WELCOME; res.json({ on: !!W.on, ok: !!W.on && firstOrder(req.user.mobile), pct: W.pct, max: W.max, min: W.min, withCoupon: W.withCoupon }); });

/* ---------- business accounts (schools, colleges, factories, companies) ---------- */
const BIZ_TYPES = ['School', 'College', 'Coaching class', 'Factory', 'Company / office', 'Hospital / clinic', 'Shop', 'Other'];
function bizOf(mobile) { const r = db.prepare('SELECT * FROM biz WHERE mobile=?').get(mobile); if (!r) return null; return Object.assign(J(r.data, {}), { mobile: r.mobile, status: r.status, grp: r.grp, created: r.created }); }
function bizRules(b) { if (!b || b.status !== 'active' || !b.grp) return null; const g = db.prepare("SELECT data, active FROM masters WHERE type='pricegroup' AND id=?").get(b.grp); if (!g || !g.active) return null; const d = J(g.data, {}); return { id: b.grp, name: d.name, pct: d.pct || {}, slabs: d.slabs || [] }; }
const bizUsed = mobile => db.prepare("SELECT COALESCE(SUM(total),0) s FROM orders WHERE mobile=? AND pay_mode='credit' AND pay_status='credit' AND status!='cancelled'").get(mobile).s;
const gstinOk = v => !v || /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(v);
app.get('/api/biz/me', auth, (req, res) => {
  const b = bizOf(req.user.mobile); if (!b) return res.json({ biz: null, types: BIZ_TYPES });
  const rules = bizRules(b), C = store.getConfig(), excl = rules ? C.P.filter(p => p.vis === 'groups' && (p.groups || []).includes(rules.id)).map(p => { const o = Object.assign({}, p); delete o.groups; delete o.left; return o; }) : [];
  res.json({ biz: { org: b.org, type: b.type, gstin: b.gstin || '', status: b.status, credit: !!(b.status === 'active' && b.credit), limit: +b.limit || 0, used: bizUsed(req.user.mobile), group: rules ? rules.name : '' }, rules: rules ? { pct: rules.pct, slabs: rules.slabs } : null, products: excl, types: BIZ_TYPES });
});
app.post('/api/biz/apply', auth, limit('biz', 10, 60), (req, res) => {
  try {
    const b = body(req), old = bizOf(req.user.mobile);
    if (old && ['active', 'blocked'].includes(old.status)) throw new UserError(old.status === 'active' ? 'Your business account is already active.' : 'Please call us about your business account.', null, 409);
    const sq = v => V.squash(v), org = sq(b.org), contact = sq(b.contact), gstin = String(b.gstin || '').trim().toUpperCase(), email = String(b.email || '').trim().toLowerCase(), need = sq(b.need), city = sq(b.city);
    if (org.length < 3 || org.length > 100 || /[<>{}]/.test(org)) throw new UserError('Please type the full name of the school, college or company.', 'bOrg');
    if (!BIZ_TYPES.includes(b.type)) throw new UserError('Please choose what kind of place it is.', 'bType');
    check(V.name(contact, 'contact person'), 'bContact');
    if (!gstinOk(gstin)) throw new UserError('The GST number does not look right. It has 15 letters and digits, like 24ABCDE1234F1Z5. Leave it empty if you do not have one.', 'bGstin');
    if (email) check(V.email(email), 'bEmail');
    if (city.length < 2 || city.length > 40) throw new UserError('Please type your city.', 'bCity');
    if (need.length > 300 || /[<>{}]/.test(need)) throw new UserError('Please keep “what you need” under 300 letters.', 'bNeed');
    const data = { org, type: b.type, contact, gstin, email, city, need, applied: Date.now() };
    db.prepare("INSERT INTO biz (mobile, data, status, grp, created, updated) VALUES (?,?, 'pending', NULL, ?, ?) ON CONFLICT(mobile) DO UPDATE SET data=excluded.data, status='pending', updated=excluded.updated").run(req.user.mobile, JSON.stringify(data), Date.now(), Date.now());
    if (global.mpNotify) global.mpNotify('biz', Object.assign({ mobile: req.user.mobile, name: req.user.name }, data));
    res.json({ ok: true, status: 'pending' });
  } catch (e) { send(res, e); }
});
/* privacy: a customer can download their data or delete their account (DPDP Act). Orders and bills stay, as the tax law asks us to keep them. */
app.get('/api/me/data', auth, (req, res) => {
  const m = req.user.mobile, u = db.prepare('SELECT * FROM users WHERE mobile=?').get(m) || {};
  const orders = db.prepare('SELECT id, created, status, total, data FROM orders WHERE mobile=? ORDER BY created DESC').all(m).map(o => { const d = J(o.data, {}); return { id: o.id, date: new Date(o.created).toISOString(), status: o.status, total: o.total, items: (d.items || []).map(i => ({ name: i.name || i.id, qty: i.qty || i.n || 1 })), deliverTo: d.addr ? [d.addr.line1, d.addr.area, d.addr.city, d.addr.pin].filter(Boolean).join(', ') : undefined }; });
  const addresses = db.prepare('SELECT data FROM addresses WHERE mobile=?').all(m).map(r => J(r.data, {}));
  const bz = db.prepare('SELECT data, status FROM biz WHERE mobile=?').get(m);
  res.json({ made: new Date().toISOString(), account: { mobile: m, name: u.name, email: u.email || undefined, googleEmail: u.google_email || undefined, created: u.created ? new Date(u.created).toISOString() : undefined, dateOfBirth: u.dob || undefined, birthdayWishes: u.bday_ok ? 'yes, agreed on ' + new Date(u.bday_ok).toISOString().slice(0, 10) : 'no' }, addresses, orders, business: bz ? Object.assign(J(bz.data, {}), { status: bz.status }) : undefined, photos: `Photos you upload are deleted automatically ${+(cfg('general').keepDays || 7)} days after the order.` });
});
app.post('/api/me/delete', auth, limit('delacc', 5, 60), (req, res) => {
  try {
    const m = req.user.mobile, b = body(req);
    if (String(b.confirm || '').trim().toUpperCase() !== 'DELETE') throw new UserError('Please type DELETE to confirm.', 'delConfirm');
    const open = db.prepare("SELECT COUNT(*) n FROM orders WHERE mobile=? AND status NOT IN ('delivered','cancelled')").get(m).n;
    if (open) throw new UserError(`You have ${open} order${open > 1 ? 's' : ''} that ${open > 1 ? 'are' : 'is'} not delivered yet. Please delete your account after ${open > 1 ? 'they are' : 'it is'} delivered or cancelled.`, null, 409, 'OPEN_ORDERS');
    if (bizUsed(m) > 0) throw new UserError('Your business account has an unpaid bill. Please pay it first, then delete your account.', null, 409, 'DUES');
    db.transaction(() => {
      for (const t of ['addresses', 'otps', 'otp_log', 'biz', 'sessions']) db.prepare(`DELETE FROM ${t} WHERE mobile=?`).run(m);
      try { db.prepare('DELETE FROM quotes WHERE mobile=?').run(m); db.prepare('DELETE FROM city_requests WHERE mobile=?').run(m); } catch (e) { }
      db.prepare('DELETE FROM users WHERE mobile=?').run(m);
    })();
    console.log('Account deleted at the customer\'s request');
    res.json({ ok: true });
  } catch (e) { send(res, e); }
});
app.post('/api/logout', auth, (req, res) => { db.prepare('DELETE FROM sessions WHERE token=?').run(req.token); res.json({ ok: true }); });

// ---------- saved addresses ----------
const addrOut = r => Object.assign(J(r.data, {}), { id: r.id });
app.get('/api/addresses', auth, (req, res) => {
  res.json({ addresses: db.prepare('SELECT * FROM addresses WHERE mobile=? ORDER BY created DESC').all(req.user.mobile).map(addrOut) });
});
app.post('/api/addresses', auth, (req, res) => {
  let a; try { a = cleanAddress(body(req)); } catch (e) { return send(res, e); }
  if (db.prepare('SELECT COUNT(*) n FROM addresses WHERE mobile=?').get(req.user.mobile).n >= 20) return bad(res, 400, 'You can save up to 20 addresses. Please delete an old one first.');
  const id = 'A' + crypto.randomBytes(6).toString('hex');
  db.prepare('INSERT INTO addresses (id, mobile, data, created) VALUES (?,?,?,?)').run(id, req.user.mobile, JSON.stringify(a), Date.now());
  res.json({ address: Object.assign(a, { id }) });
});
app.put('/api/addresses/:id', auth, (req, res) => {
  let a; try { a = cleanAddress(body(req)); } catch (e) { return send(res, e); }
  const r = db.prepare('UPDATE addresses SET data=?, created=? WHERE id=? AND mobile=?').run(JSON.stringify(a), Date.now(), req.params.id, req.user.mobile);
  if (!r.changes) return bad(res, 404, 'This address was not found. It may have been deleted on another device. Please add it again.', null, 'NOT_FOUND');
  res.json({ address: Object.assign(a, { id: req.params.id }) });
});
app.delete('/api/addresses/:id', auth, (req, res) => {
  const r = db.prepare('DELETE FROM addresses WHERE id=? AND mobile=?').run(req.params.id, req.user.mobile);
  if (!r.changes) return bad(res, 404, 'This address was already deleted.', null, 'NOT_FOUND');
  res.json({ ok: true });
});

// ---------- map lookups (OpenStreetMap Nominatim, max 1 request a second, cached) ----------
const geoCache = new Map(); let geoLast = 0;
async function nominatim(url) {
  if (geoCache.has(url)) return geoCache.get(url);
  const wait = Math.max(0, geoLast + 1100 - Date.now()); geoLast = Date.now() + wait;
  await new Promise(r => setTimeout(r, wait));
  const r = await fetch(url, { headers: { 'User-Agent': `MYPRINTINGO/1.0 (${CONTACT})`, 'Accept-Language': 'en' } });
  if (!r.ok) throw new Error('Map lookup failed');
  const j = await r.json(); if (geoCache.size > 2000) geoCache.clear(); geoCache.set(url, j); return j;
}
app.get('/api/geo/reverse', auth, async (req, res) => {
  const lat = +req.query.lat, lng = +req.query.lng;
  if (!isFinite(lat) || !isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return bad(res, 400, 'This map location is not valid. Please move the map again.', 'map');
  try {
    const j = await nominatim(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&addressdetails=1&lat=${lat.toFixed(5)}&lon=${lng.toFixed(5)}`);
    const a = j.address || {};
    res.json({ area: [a.road, a.neighbourhood || a.suburb || a.residential || a.quarter].filter(Boolean).join(', '), pin: a.postcode || '' });
  } catch (e) { bad(res, 502, 'We could not read the area name from the map. Please type it.', 'area', 'GEO'); }
});
app.get('/api/geo/search', auth, async (req, res) => {
  const q = V.squash(req.query.q);
  if (q.length < 3) return bad(res, 400, 'Type at least 3 letters to search.', 'q');
  if (q.length > LIM.search) return bad(res, 400, `Please keep the search under ${LIM.search} characters.`, 'q');
  const Z = CAT.ZONE, d = 0.12;
  try {
    const j = await nominatim(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&bounded=1&viewbox=${Z.lng - d},${Z.lat + d},${Z.lng + d},${Z.lat - d}&q=${encodeURIComponent(q)}`);
    res.json({ results: j.map(x => ({ name: x.display_name.split(',').slice(0, 3).join(','), lat: +x.lat, lng: +x.lon })) });
  } catch (e) { bad(res, 502, 'Map search is not working right now. Please move the map by hand, or type your address.', 'q', 'GEO'); }
});

// ---------- orders ----------
app.get('/api/orders', auth, (req, res) => {
  res.json({ orders: db.prepare('SELECT * FROM orders WHERE mobile=? ORDER BY created DESC LIMIT 100').all(req.user.mobile).map(custOut) });
});
app.get('/api/orders/:id', auth, (req, res) => {
  const r = db.prepare('SELECT * FROM orders WHERE id=? AND mobile=?').get(req.params.id, req.user.mobile);
  if (!r) return bad(res, 404, 'We could not find this order in your account. Please check the order number.', null, 'NOT_FOUND');
  res.json({ order: custOut(r) });
});

/* the first bytes of a file must match its type, so a renamed or broken file is caught */
const SIGS = { jpg: ['ffd8ff'], jpeg: ['ffd8ff'], png: ['89504e47'], gif: ['474946'], bmp: ['424d'], tif: ['49492a00', '4d4d002a'], tiff: ['49492a00', '4d4d002a'], pdf: ['25504446'], psd: ['38425053'] };
function looksReal(file, ext) {
  try {
    const fd = fs.openSync(file, 'r'), buf = Buffer.alloc(12); fs.readSync(fd, buf, 0, 12, 0); fs.closeSync(fd);
    const hex = buf.toString('hex');
    if (ext === 'webp') return hex.startsWith('52494646') && buf.slice(8, 12).toString() === 'WEBP';
    if (ext === 'heic' || ext === 'heif') return buf.slice(4, 8).toString() === 'ftyp';
    if (ext === 'ai') return hex.startsWith('25504446') || hex.startsWith('252150');
    if (ext === 'cdr') return hex.startsWith('52494646');
    return !SIGS[ext] || SIGS[ext].some(s => hex.startsWith(s));
  } catch (e) { return false; }
}
const upload = multer({
  storage: multer.diskStorage({ destination: TMP, filename: (req, f, cb) => cb(null, crypto.randomBytes(12).toString('hex')) }),
  limits: { fileSize: MAX_FILE, files: MAX_FILES, fields: 5, fieldSize: 300 * 1024 },
  fileFilter: (req, f, cb) => { const name = String(f.originalname || '').replace(/^\d+__/, ''); const m = V.file(name, 1, f.mimetype); m ? cb(new UserError(m, 'files')) : cb(null, true); }
});
app.post('/api/orders', auth, (req, res) => {
  upload.array('files', MAX_FILES)(req, res, err => {
    const cleanup = () => (req.files || []).forEach(f => fs.rm(f.path, { force: true }, () => {}));
    const fail = (code, msg, field, c) => { cleanup(); bad(res, code, msg, field, c); };
    if (err) {
      if (err instanceof UserError) return fail(400, err.message, err.field);
      return fail(err.code === 'LIMIT_FILE_SIZE' ? 413 : 400,
        err.code === 'LIMIT_FILE_SIZE' ? `One of the files is over ${LIM.fileMB} MB. Please remove it or send a smaller copy.`
        : err.code === 'LIMIT_FILE_COUNT' ? `You can upload up to ${MAX_FILES} files in one order. Please split your photos into two orders.`
        : err.code === 'LIMIT_FIELD_VALUE' ? 'Your order has too much text. Please shorten the notes.'
        : /aborted|ECONNRESET/i.test(err.message || '') ? 'The upload stopped before it finished. Please check your internet and try again.'
        : 'The photos could not be uploaded. Please try again.', 'files', 'UPLOAD');
    }
    try {
      const o = J(req.body.order, null);
      if (!o || typeof o !== 'object') throw new UserError('The order could not be read. Please refresh the page and try again.', null, 400, 'BAD_ORDER');
      /* same order sent twice (double tap, or a retry after the internet dropped): return the first one */
      const ikey = typeof o.key === 'string' && /^[\w-]{8,64}$/.test(o.key) ? o.key : null;
      if (ikey) { const dup = db.prepare('SELECT * FROM orders WHERE mobile=? AND ikey=?').get(req.user.mobile, ikey); if (dup) { cleanup(); return res.json({ order: custOut(dup), duplicate: true }); } }
      if (!Array.isArray(o.items) || !o.items.length) throw new UserError('Your cart is empty. Please add a product first.', 'cart', 400, 'EMPTY');
      if (o.items.length > 50) throw new UserError('Your cart has more than 50 items. Please place two smaller orders.', 'cart');
      const items = o.items.map((i, k) => {
        const p = CAT.product(i && i.id), at = `Item ${k + 1}`;
        if (!p) throw new UserError(`${at} is no longer sold. Please remove it from your cart.`, 'cart', 400, 'GONE');
        const qi = +i.qi, fi = +(i.fi || 0), n = +i.n;
        if (!Number.isInteger(qi) || qi < 0 || qi >= p.q.length) throw new UserError(`The size or pack chosen for ${p.n} is not available any more. Please choose it again.`, 'cart', 400, 'GONE');
        if (!Number.isInteger(fi) || fi < 0 || fi > (p.fin ? CAT.FIN.length - 1 : 0)) throw new UserError(`The finish chosen for ${p.n} is not available. Please choose it again.`, 'cart');
        if (!Number.isInteger(n) || n < 1 || n > 500) throw new UserError(`The quantity for ${p.n} must be between 1 and 500.`, 'cart');
        const txt = V.squash(i.txt);
        if (txt.length > LIM.itemText) throw new UserError(`The text for ${p.n} is too long. Please shorten it to under ${LIM.itemText} characters.`, 'cart');
        if (/[<>{}\u0000-\u001f]/.test(txt)) throw new UserError(`The text for ${p.n} has characters we cannot print: < > { }`, 'cart');
        let al; if (p.alb) { const a = i.al || {}; al = { s: Math.floor(+a.s), c: Math.floor(+a.c || 0), pa: Math.floor(+a.pa || 0), bx: !!a.bx, own: !!a.own }; const m = CAT.alCheck(p, al); if (m) throw new UserError(`${p.n}: ${m}`, 'cart', 400, 'ALBUM');
          const lk = V.squash(a.link || '').slice(0, 300); if (lk && !/^https:\/\/(drive|photos)\.google\.com\/[^\s<>"']+$|^https:\/\/photos\.app\.goo\.gl\/[^\s<>"']+$/.test(lk)) throw new UserError(`${p.n}: please paste a Google Drive or Google Photos link (it starts with https://drive.google.com or https://photos.google.com).`, 'cart', 400, 'ALBUM');
          if (lk) al.link = lk;
          if (!lk && !(Array.isArray(i.files) && i.files.length)) throw new UserError(`${p.n}: please add your photos, or paste a Google Drive link.`, 'cart', 400, 'ALBUM'); }
        let sz; if (p.sqft) { const z = i.sz || {}; sz = { w: Math.round(+z.w * 100) / 100, h: Math.round(+z.h * 100) / 100, ey: !!z.ey, ds: !!z.ds }; const m = CAT.sqCheck(p, sz); if (m) throw new UserError(`${p.n}: ${m}`, 'cart', 400, 'SIZE'); }
        /* a parent ordering for a child: only name, class and school, with the parent's consent (DPDP Rule 10) */
        let kid = null;
        if (i.kid && typeof i.kid === 'object' && ['pp', 'exam', 'visa'].includes(p.id)) {
          const kn = V.squash(i.kid.name).slice(0, 60), kc = V.squash(i.kid.cls).slice(0, 20), ks = V.squash(i.kid.school).slice(0, 80);
          if (kn.length < 2 || /[<>{}0-9]/.test(kn)) throw new UserError(`${at}: please type the child's name (letters only).`, 'cart');
          if (!kc || /[<>{}]/.test(kc + ks)) throw new UserError(`${at}: please type the child's class or standard.`, 'cart');
          if (i.kid.consent !== true) throw new UserError(`${at}: please tick that you are the parent or guardian and agree.`, 'cart');
          kid = { name: kn, cls: kc, school: ks, consent: Date.now() };
        }
        return Object.assign({ id: p.id, qi, fi, n, txt, files: (Array.isArray(i.files) ? i.files : []).slice(0, MAX_FILES).map(x => clean(x, 120)) }, sz ? { sz } : {}, al ? { al } : {}, kid ? { kid } : {});
      });
      const C = store.getConfig(), BZ = bizOf(req.user.mobile), BR = bizRules(BZ);
      items.forEach(i => { const p = CAT.product(i.id); if (p && p.vis === 'groups' && !(BR && (p.groups || []).includes(BR.id))) throw new UserError(`${p.n} is not available for your account.`, 'cart', 400, 'GONE'); });
      if (!C.SITE.open) throw new UserError(C.SITE.closedMsg || 'We are not taking orders right now. Please try again later.', null, 503, 'CLOSED');
      const pickup = o.delivery === 'pickup';
      if (pickup && !C.SHIP.pickup) throw new UserError('Pick up from the studio is not available right now. Please choose home delivery.', 'delivery');
      if (!pickup) cleanAddress(o.address);
      const HMs = pickup ? [] : CAT.homeMethods(o.address && o.address.pin ? String(o.address.pin).trim() : null, 0), shipId = pickup ? '' : String(o.ship || 'local');
      const SM = pickup ? null : HMs.find(m => m.id === shipId);
      if (!pickup && !SM) throw new UserError(HMs.length ? 'This delivery way is not available for your address. Please choose another one.' : 'Home delivery is not available for this address. Please choose pick up from the studio.', 'delivery');
      if (o.payMode === 'cod' && !pickup && !SM.cod) throw new UserError(`Cash on delivery is not available with ${SM.name}. Please pay online.`, 'payMode', 400, 'NO_COD');
      if (o.payMode === 'cod' && !(pickup ? C.PAY.studio : C.PAY.cod)) throw new UserError(pickup ? 'Paying at the studio is not available right now. Please pay online.' : 'Cash on delivery is not available right now. Please pay online.', 'payMode', 400, 'NO_COD');
      if (!['pickup', 'urgent', 'standard'].includes(o.delivery)) throw new UserError('Please choose home delivery or pick up from the studio.', 'delivery');
      if (!['online', 'cod', 'credit'].includes(o.payMode)) throw new UserError('Please choose how you want to pay.', 'payMode');
      const po = V.squash(o.po || ''); if (po.length > 40 || /[<>{}]/.test(po)) throw new UserError('The PO number can be up to 40 letters and digits.', 'po');
      const address = pickup ? null : cleanAddress(o.address);
      /* student offer: details, ID card and monthly limit are checked here */
      let student = null;
      if (o.student) { const S = C.STUDENT || {}, why = CAT.studentWhy(items, Date.now()); if (why) throw new UserError(why + ' Please untick “I am a student”.', 'student', 400, 'STUDENT');
        const st = o.student, sq = v => V.squash(v);
        check(V.name(sq(st.name), 'student name'), 'stName'); const sc = sq(st.school), cl = sq(st.cls), ci = sq(st.city);
        if (sc.length < 3 || sc.length > 80 || /[<>{}]/.test(sc)) throw new UserError('Please type the full name of the school or college.', 'stSchool');
        if (cl.length < 1 || cl.length > 40 || /[<>{}]/.test(cl)) throw new UserError('Please type the class or course, like 12th Science.', 'stClass');
        if (ci.length < 2 || ci.length > 40 || /[<>{}]/.test(ci)) throw new UserError('Please type the city of the school or college.', 'stCity');
        if (+S.perMonth > 0) { const since = new Date(); since.setDate(1); since.setHours(0, 0, 0, 0); const n = db.prepare("SELECT COUNT(*) n FROM orders WHERE mobile=? AND created>=? AND status!='cancelled' AND json_extract(data,'$.student') IS NOT NULL").get(req.user.mobile, since.getTime()).n;
          if (n >= +S.perMonth) throw new UserError(`You have used the student offer ${n} time${n > 1 ? 's' : ''} this month. It can be used ${S.perMonth} time${S.perMonth > 1 ? 's' : ''} a month.`, 'student', 400, 'STUDENT_LIMIT'); }
        if (o.coupon && !S.withCoupon) throw new UserError('The student offer cannot be used with a coupon. Please remove the coupon or untick “I am a student”.', 'coupon', 400, 'STUDENT');
        student = { name: sq(st.name), school: sc, cls: cl, city: ci, status: 'pending' }; }
      let welcome = false;
      if (o.welcome) { const W = C.WELCOME || {}; if (!W.on) throw new UserError('The welcome offer has ended. Please refresh the page.', 'welcome', 400, 'WELCOME'); if (!firstOrder(req.user.mobile)) throw new UserError('The welcome offer is only for your first order. Please refresh the page.', 'welcome', 400, 'WELCOME'); if (!student) welcome = true; if (o.coupon && !W.withCoupon) throw new UserError('The welcome offer cannot be used with a coupon. Please remove the coupon.', 'coupon', 400, 'WELCOME'); }
      let t; try { t = CAT.totals(items, { pickup, pin: address && address.pin, method: shipId, student: !!student, welcome, biz: BR }); } catch (e) { throw new UserError('A product in your cart is no longer available. Please refresh the page.', 'cart', 400, 'GONE'); }
      let coupon = null;
      if (o.coupon) { const cr = store.couponFor(o.coupon, t.sub, req.user.mobile); if (cr.error) throw new UserError(cr.error + ' Please remove the coupon and try again.', 'coupon', 400, 'COUPON'); coupon = cr.coupon; t = CAT.totals(items, { pickup, method: shipId, coupon, pin: address && address.pin, student: !!student, welcome, biz: BR }); }
      const so = store.stockCheck(items); if (so) throw new UserError(so, 'cart', 409, 'STOCK');
      if (!isFinite(+o.total) || Math.abs(+o.total - t.total) > 1) throw new UserError(`Prices have changed since you opened the page. The new total is ₹${t.total}. Please refresh the page and check your cart.`, 'total', 409, 'PRICE');
      if (o.payMode === 'credit') { if (!(BZ && BZ.status === 'active' && BZ.credit)) throw new UserError('“Pay later” is only for approved business accounts. Please choose another way to pay.', 'payMode', 400, 'NO_CREDIT'); const left = (+BZ.limit || 0) - bizUsed(req.user.mobile); if (+BZ.limit && t.total > left) throw new UserError(`This order is more than your “pay later” limit. You can use ₹${Math.max(0, left)} more. Please pay online or call us.`, 'payMode', 400, 'NO_CREDIT'); }
      items.forEach(i => { const p = CAT.product(i.id); i.name = p.n; i.amount = CAT.lineAmt(p, i, BR); i.opt = p.alb ? CAT.alText(p, i.qi, i.al) + (i.al.link ? ' · photos on Google Drive' : '') : p.sqft ? CAT.sqText(p, i.qi, i.sz) : p.fin ? String(p.q[i.qi][0]).replace('x', '×') + ' in · ' + CAT.FIN[i.fi] : (p.q[i.qi][2] || p.q[i.qi][0] + ' ' + p.u); });
      const payMode = o.payMode;
      if (payMode === 'online' && !RZP().on) throw new UserError('Online payment is not available right now. Please choose cash on delivery or pay at the studio.', 'payMode', 400, 'NO_PAY');
      const now = Date.now(), delivery = pickup ? 'pickup' : o.delivery;
      if (delivery === 'urgent' && shipId !== 'local') throw new UserError('Urgent delivery is only with our own delivery person. Please choose standard delivery.', 'delivery', 400, 'URGENT');
      if (delivery === 'urgent') { const why = CAT.urgentWhy(items, address, now); if (why) throw new UserError(why + ' Please choose standard delivery.', 'delivery', 400, 'URGENT'); }
      /* check every file before saving anything */
      const card = (req.files || []).find(f => /^idcard__/.test(f.originalname));
      if (student && (C.STUDENT || {}).idCard && !card) throw new UserError('Please add a photo of your student ID card.', 'stCard', 400, 'STUDENT');
      if (card) { if (!student) throw new UserError('An ID card was sent without the student offer. Please refresh the page.', 'stCard'); if (!/^image\/(jpeg|png|webp)$/.test(card.mimetype) || card.size > 10 * 1048576) throw new UserError('The ID card must be a JPG or PNG photo up to 10 MB.', 'stCard'); const ce = card.mimetype === 'image/png' ? 'png' : card.mimetype === 'image/webp' ? 'webp' : 'jpg'; if (!looksReal(card.path, ce === 'jpg' ? 'jpg' : ce)) throw new UserError('The ID card photo looks damaged. Please take it again.', 'stCard'); }
      const files = (req.files || []).filter(f => f !== card).map(f => { const m = /^(\d+)__(.*)$/.exec(f.originalname) || [null, '0', f.originalname]; return { f, item: +m[1], name: String(m[2]) }; });
      for (const x of files) {
        if (!Number.isInteger(x.item) || x.item < 0 || x.item >= items.length) throw new UserError(`“${x.name}” is not linked to any item in your cart. Please add it again.`, 'files');
        const msg = V.file(x.name, x.f.size, x.f.mimetype); if (msg) throw new UserError(msg, 'files');
        const ext = x.name.split('.').pop().toLowerCase();
        if (!looksReal(x.f.path, ext)) throw new UserError(`“${x.name}” does not look like a real ${ext.toUpperCase()} file. It may be damaged or renamed. Please choose the original photo.`, 'files', 400, 'BAD_FILE');
      }
      const id = newOrderId(), dir = path.join(UPLOADS, id);
      fs.mkdirSync(dir, { recursive: true });
      const saved = files.map((x, k) => {
        const safe = x.name.replace(/[^\w.\- ]+/g, '_').slice(0, 120) || 'photo';
        const name = `item${x.item + 1}_${k + 1}_${safe}`;
        fs.renameSync(x.f.path, path.join(dir, name));
        return { item: x.item, file: name, size: x.f.size };
      });
      if (student && card) { const cn = `student_idcard.${card.mimetype === 'image/png' ? 'png' : card.mimetype === 'image/webp' ? 'webp' : 'jpg'}`; fs.renameSync(card.path, path.join(dir, cn)); student.card = cn; }
      const email = String(o.email || '').trim().toLowerCase().slice(0, 80);
      if (email) { check(V.email(email), 'email'); db.prepare("UPDATE users SET email=? WHERE mobile=? AND (email IS NULL OR email='' OR email<>?)").run(email, req.user.mobile, email); }
      const data = { name: req.user.name, mobile: req.user.mobile, email: email || undefined, address, delivery, shipBy: shipId, shipName: SM ? SM.name : '', shipDays: SM && SM.days || 0, items, sub: t.sub, disc: t.disc, offer: t.offer, cdisc: t.cdisc, sdisc: t.sdisc || 0, wdisc: t.wdisc || 0, welcome: !!t.wdisc, student: student || undefined, biz: BZ && BZ.status === 'active' ? { org: BZ.org, gstin: BZ.gstin || '', po, group: BR ? BR.name : '' } : (po ? { po } : undefined), couponCode: coupon ? coupon.code : '', gst: t.gst, taxes: t.taxes, ship: t.ship, saved };
      const history = payMode !== 'online' ? [{ s: 'placed', t: now }, { s: 'confirmed', t: now }] : [{ s: 'placed', t: now }];
      db.prepare(`INSERT INTO orders (id, mobile, created, status, data, total, pay_mode, pay_status, history, eta, ikey) VALUES (?,?,?,?,?,?,?,?,?,?,?)`)
        .run(id, req.user.mobile, now, payMode !== 'online' ? 'confirmed' : 'pending', JSON.stringify(data), t.total, payMode, payMode === 'cod' ? 'cod' : payMode === 'credit' ? 'credit' : 'pending', JSON.stringify(history), CAT.eta(items, now, delivery === 'urgent', SM && SM.days), ikey);
      store.stockMove(items, -1);
      if (coupon) { db.prepare('INSERT INTO coupon_uses (code, mobile, order_id, t) VALUES (?,?,?,?)').run(coupon.code, req.user.mobile, id, now); db.prepare('UPDATE coupons SET used=used+1 WHERE code=?').run(coupon.code); }
      { const br = branchFor(address, delivery); if (br) db.prepare('UPDATE orders SET branch=? WHERE id=?').run(br.id, id); }
      if (global.mpNotify) global.mpNotify('order', orderOut(db.prepare('SELECT * FROM orders WHERE id=?').get(id)));
      if (payMode !== 'online') setImmediate(() => OM.send(id, 'placed'));
      res.json({ order: custOut(db.prepare('SELECT * FROM orders WHERE id=?').get(id)) });
    } catch (e) { cleanup(); send(res, e); }
  });
});

// ---------- bulk quote requests from the home page ----------
db.exec('CREATE TABLE IF NOT EXISTS quotes (id INTEGER PRIMARY KEY AUTOINCREMENT, created INTEGER NOT NULL, name TEXT, mobile TEXT, email TEXT, product TEXT, qty INTEGER, note TEXT, done INTEGER NOT NULL DEFAULT 0)');
/* "Coming soon to your city": customers outside the delivery areas leave their city, so the owner knows where to start next */
db.exec("CREATE TABLE IF NOT EXISTS city_requests (id INTEGER PRIMARY KEY AUTOINCREMENT, created INTEGER, mobile TEXT, name TEXT, city TEXT, pin TEXT, items INTEGER, total INTEGER)");
app.post('/api/soon', limit('soon', 20, 60), auth, (req, res) => {
  try {
    const b = body(req), pin = String(b.pin || '').replace(/\D/g, '').slice(0, 6), city = V.squash(b.city).slice(0, 60);
    if (!/^[1-9]\d{5}$/.test(pin)) throw new UserError('Please add your 6-digit pincode.', 'pin');
    if (db.prepare('SELECT 1 FROM city_requests WHERE mobile=? AND pin=? AND created > ?').get(req.user.mobile, pin, Date.now() - 30 * 864e5)) return res.json({ ok: true, again: true });
    db.prepare('INSERT INTO city_requests (created, mobile, name, city, pin, items, total) VALUES (?,?,?,?,?,?,?)').run(Date.now(), req.user.mobile, req.user.name || '', city, pin, Math.min(999, +b.items || 0), Math.min(1e7, Math.round(+b.total || 0)));
    res.json({ ok: true });
  } catch (e) { send(res, e); }
});
app.post('/api/quote', limit('quote', 20, 60), (req, res) => {
  try {
    const b = body(req);
    check(V.name(b.name), 'name'); check(V.mobile(b.mobile), 'mobile'); check(V.email(b.email, true), 'email');
    const p = CAT.product(b.product) || CAT.P.find(x => x.n === V.squash(b.product)); if (!p) throw new UserError('Please choose a product from the list.', 'product');
    check(V.qty(b.qty), 'qty'); check(V.text(b.note, 'details', 0, LIM.quoteNote, true), 'note');
    const mobile = V.mobileOf(b.mobile), now = Date.now();
    if (db.prepare('SELECT 1 FROM quotes WHERE mobile=? AND product=? AND created > ?').get(mobile, p.n, now - 10 * 60e3)) throw new UserError('We already have this request from you. We will call you soon.', null, 409, 'DUPLICATE');
    db.prepare('INSERT INTO quotes (created, name, mobile, email, product, qty, note) VALUES (?,?,?,?,?,?,?)').run(now, V.squash(b.name), mobile, String(b.email || '').trim(), p.n, +b.qty, V.squash(b.note));
    if (global.mpNotify) global.mpNotify('quote', { name: V.squash(b.name), mobile, product: p.n, qty: +b.qty, note: V.squash(b.note) });
    res.json({ ok: true });
  } catch (e) { send(res, e); }
});

// ---------- online payment (Razorpay) ----------
app.post('/api/pay/start', auth, async (req, res) => {
  const Z = RZP();
  if (!Z.on) return bad(res, 400, 'Online payment is not available right now. Please pay cash on delivery or at the studio.', null, 'NO_PAY');
  const r = db.prepare('SELECT * FROM orders WHERE id=? AND mobile=?').get(String(body(req).id || ''), req.user.mobile);
  if (!r) return bad(res, 404, 'We could not find this order in your account.', null, 'NOT_FOUND');
  if (r.pay_status === 'paid') return bad(res, 409, 'This order is already paid. No need to pay again.', null, 'PAID');
  if (r.status === 'cancelled') return bad(res, 400, `Order ${r.id} was cancelled because it was not paid within ${PENDING_NOW()} hours. Please place a new order.`, null, 'CANCELLED');
  if (r.status !== 'pending') return bad(res, 400, 'This order is cash on delivery, so there is nothing to pay online.', null, 'NOT_PENDING');
  try {
    let rzp = r.rzp_order;
    if (!rzp) {
      const x = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Basic ' + Buffer.from(Z.key + ':' + Z.secret).toString('base64') },
        body: JSON.stringify({ amount: r.total * 100, currency: 'INR', receipt: r.id, notes: { order_id: r.id } })
      });
      const j = await x.json(); if (!x.ok || !j.id) throw new Error((j.error && j.error.description) || 'Razorpay error');
      rzp = j.id; db.prepare('UPDATE orders SET rzp_order=? WHERE id=?').run(rzp, r.id);
    }
    res.json({ key: Z.key, rzp, amount: r.total * 100 });
  } catch (e) { console.error('Razorpay', e.message); bad(res, 502, 'The payment page could not open right now. Your order is saved. Please try “Pay now” again in a minute.', null, 'PAY_START'); }
});
app.post('/api/pay/verify', auth, (req, res) => {
  const b = body(req), r = db.prepare('SELECT * FROM orders WHERE id=? AND mobile=?').get(String(b.id || ''), req.user.mobile);
  if (!r) return bad(res, 404, 'We could not find this order in your account.', null, 'NOT_FOUND');
  if (r.pay_status === 'paid') return res.json({ order: custOut(r) });
  if (!r.rzp_order || !b.razorpay_payment_id || !b.razorpay_signature || b.razorpay_order_id !== r.rzp_order) return bad(res, 400, `We could not confirm this payment. If money was taken from your account, please call us with order number ${r.id}.`, null, 'PAY_CHECK');
  const sig = crypto.createHmac('sha256', RZP().secret).update(r.rzp_order + '|' + b.razorpay_payment_id).digest('hex');
  if (!safeEq(sig, b.razorpay_signature || '')) return bad(res, 400, `We could not confirm this payment. If money was taken from your account, please call us with order number ${r.id}.`, null, 'PAY_CHECK');
  const pid = clean(b.razorpay_payment_id, 40);
  PAY.record({ kind: 'order', ref: r.id, gw_order: r.rzp_order, gw_payment: pid, amount: r.total * 100, currency: 'INR', status: 'paid', sig_ok: 1, source: 'checkout' });
  markPaid(r.id, pid); PAY.enrich(pid, r.total * 100);
  res.json({ order: custOut(db.prepare('SELECT * FROM orders WHERE id=?').get(r.id)) });
});

/* the customer's payment failed or was closed in the Razorpay window: keep the reason for the admin */
app.post('/api/pay/failed', auth, (req, res) => {
  const b = body(req), r = db.prepare('SELECT id, total, rzp_order, pay_status FROM orders WHERE id=? AND mobile=?').get(String(b.id || ''), req.user.mobile);
  if (!r) return bad(res, 404, 'We could not find this order in your account.', null, 'NOT_FOUND');
  if (r.pay_status !== 'paid') PAY.failedAttempt({ kind: 'order', ref: r.id, gw_order: r.rzp_order, gw_payment: clean(b.payment_id, 40) || undefined, amount: r.total * 100, fail_code: clean(b.code, 60), fail_desc: clean(b.description, 200) });
  res.json({ ok: true });
});

// ---------- hourly jobs: delete 7-day-old photos, cancel unpaid orders ----------
function housekeeping() {
  const now = Date.now(), KEEP_DAYS = KEEP_DAYS_NOW(), cutoff = now - KEEP_DAYS * 864e5;
  /* photo albums need design and approval first, so their photos are kept 30 days (or longer, if the shop keeps all photos longer) */
  const albCut = now - Math.max(KEEP_DAYS, ALBUM_KEEP_DAYS) * 864e5, isAlb = id => { const r = db.prepare('SELECT data, created FROM orders WHERE id=?').get(id); return r && (J(r.data, {}).items || []).some(i => i && i.al) ? r : null; };
  const old = db.prepare('SELECT id FROM orders WHERE files_deleted=0 AND created < ?').all(cutoff).filter(r => { const a = isAlb(r.id); return !a || a.created < albCut; });
  for (const r of old) { fs.rmSync(path.join(UPLOADS, r.id), { recursive: true, force: true }); db.prepare('UPDATE orders SET files_deleted=1 WHERE id=?').run(r.id); }
  for (const d of fs.readdirSync(UPLOADS)) { const m = fs.statSync(path.join(UPLOADS, d)).mtimeMs; if (m < cutoff && (m < albCut || !isAlb(d))) fs.rmSync(path.join(UPLOADS, d), { recursive: true, force: true }); }
  for (const f of fs.readdirSync(TMP)) { const p = path.join(TMP, f); if (fs.statSync(p).mtimeMs < now - 864e5) fs.rmSync(p, { force: true }); }
  for (const r of db.prepare("SELECT id, data FROM orders WHERE status='pending' AND created < ?").all(now - PENDING_NOW() * 3600e3)) { setStatus(r.id, 'cancelled'); store.stockMove(J(r.data, {}).items || [], +1); }
  db.prepare('DELETE FROM sessions WHERE created < ?').run(now - SESSION_DAYS * 864e5);
  if (old.length) console.log(`Deleted photos of ${old.length} order(s) older than ${KEEP_DAYS} days`);
}
housekeeping();
setInterval(housekeeping, 60 * 60 * 1000);

// ---------- admin panel (/admin): separate app with its own login, roles and permissions ----------
BDAY = require('./birthday')(app, { db, store, J, UserError, sendWa, smsKey: () => SMS_KEY() || (OTP_DEV ? 'dev' : '') });
RID = require('./riders')(app, { BDAY, db, bad, body, J, setStatus, orderOut, V, CAT, store, DATA, limit, checkOtp, otpOn: OTP_ON });
const GOO = require('./google')(app, { NOPW, pwOk, BDAY, db, bad, body, store, startSession, checkOtp, otpOn: OTP_ON, limit, V, bcrypt, UserError, send, check, newToken, cfg });
const SMP = require('./samples')(app, { db, J, bad, body, V, UPLOADS, orderOut, store }); // samples to customers on WhatsApp
BES = require('./besnu')(app, { db, store, auth, bad, body, clean, J, RZP, safeEq, DATA, cfg, PAY });
require('./admin')(app, { SMP, OM, PAY, BES, RID, BDAY, db, CAT, store, V, LIM, J, bad, send, UserError, check, limit, orderOut, setStatus, markPaid, RZP, UPLOADS, KEEP_DAYS_NOW, cleanAddress, clean });

// ---------- website ----------
if (PHOTOS) app.use('/img/p', express.static(PHOTOS, { maxAge: '1h' }));
if (process.env.SITE_UPLOADS) app.use('/uploads', express.static(process.env.SITE_UPLOADS, { maxAge: '1h' }));
/* pages, scripts and styles of the website are gzipped once and kept in memory (until the file changes),
   so hundreds of visitors at once cost almost no work */
const GZC = new Map(), PUB = path.join(__dirname, 'public'), zlib = require('zlib');
app.use((req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return next();
  if (!/\bgzip\b/.test(req.get('accept-encoding') || '')) return next();
  let rel = decodeURIComponent(req.path); if (rel.endsWith('/')) rel += 'index.html'; else if (!path.extname(rel)) rel += '.html';
  if (!/\.(html|js|css|json|svg|webmanifest|txt|xml)$/.test(rel) || rel.includes('..') || rel.startsWith('/uploads/')) return next();
  const f = path.join(PUB, rel); if (!f.startsWith(PUB + path.sep)) return next();
  let st; try { st = fs.statSync(f); if (!st.isFile()) return next(); } catch (e) { return next(); }
  let c = GZC.get(f);
  if (!c || c.m !== st.mtimeMs || c.n !== st.size) { c = { m: st.mtimeMs, n: st.size, gz: zlib.gzipSync(fs.readFileSync(f), { level: 9 }), tag: 'W/"g' + st.size.toString(16) + '-' + Math.round(st.mtimeMs).toString(16) + '"' }; GZC.set(f, c); }
  res.setHeader('Vary', 'Accept-Encoding'); res.setHeader('ETag', c.tag); res.setHeader('Cache-Control', 'public, max-age=0');
  if (req.get('if-none-match') === c.tag) return res.status(304).end();
  res.type(path.extname(f)); res.setHeader('Content-Encoding', 'gzip'); res.setHeader('Content-Length', c.gz.length);
  return req.method === 'HEAD' ? res.end() : res.end(c.gz);
});
app.use(express.static(path.join(__dirname, 'public'), { extensions: ['html'] }));
require('./publicpages')(app, { store });   // /about-us, /terms, /privacy, /refund-policy, /pricing … as plain HTML
/* unknown API address, unknown page, and any unexpected crash: always a clear answer, never a stack trace */
app.use('/api', (req, res) => bad(res, 404, 'This part of the website was not found. Please refresh the page.', null, 'NOT_FOUND'));
app.use((req, res) => res.status(404).send(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Page not found · MYPRINTINGO</title><body style="font:17px system-ui;text-align:center;padding:60px 20px"><h1>Page not found</h1><p>This page does not exist. It may have been moved.</p><p><a href="/" style="color:#e6007e;font-weight:700">Go to the MYPRINTINGO home page</a></p>`));
app.use((err, req, res, next) => {
  console.error('Unexpected error on', req.method, req.originalUrl, err);
  if (res.headersSent) return;
  if (req.originalUrl.startsWith('/api')) return bad(res, 500, 'Our server could not finish this. Please try again in a minute.', null, 'SERVER');
  res.status(500).send('<!doctype html><meta charset="utf-8"><body style="font:17px system-ui;text-align:center;padding:60px 20px"><h1>Sorry, something broke on our side</h1><p>Please refresh the page in a minute. Your cart is saved on your phone.</p>');
});
process.on('unhandledRejection', e => console.error('Unhandled promise error', e));
app.listen(PORT, () => console.log(`MYPRINTINGO running on http://localhost:${PORT}`));

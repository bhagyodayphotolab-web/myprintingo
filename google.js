// "Continue with Google" for customers (Google Identity Services, ID token flow, no client secret needed).
// The browser shows Google's button and gets a signed ID token; the server checks the token's signature against
// Google's public keys, the client ID (audience), the issuer and the expiry, and that Google verified the email.
// An existing account is never joined to a Google login by email alone: the customer proves the mobile number
// (SMS code, or the account password) once, and after that Google signs them in directly.
const crypto = require('crypto');

const CERTS = process.env.GOOGLE_CERTS_URL || 'https://www.googleapis.com/oauth2/v3/certs';
const ISS = ['accounts.google.com', 'https://accounts.google.com'];
const ID_RE = /^[0-9]{6,20}-[a-z0-9]{10,64}\.apps\.googleusercontent\.com$/;

module.exports = function google(app, X) {
  const { db, bad, body, store, startSession, checkOtp, otpOn, limit, V, bcrypt, UserError, send, check, newToken, cfg } = X;
  for (const c of ['google_sub TEXT', 'google_email TEXT']) { try { db.exec('ALTER TABLE users ADD COLUMN ' + c); } catch (e) { } }
  try { db.exec('CREATE UNIQUE INDEX IF NOT EXISTS users_google ON users(google_sub) WHERE google_sub IS NOT NULL'); } catch (e) { }

  const conf = () => { const s = store.getS('login', {}); return { on: !!s.google && ID_RE.test(s.googleId || ''), id: s.googleId || '' }; };

  /* Google's public keys, kept until Google says they expire */
  let keys = null, keysUntil = 0;
  async function googleKeys(force) {
    if (!force && keys && Date.now() < keysUntil) return keys;
    const r = await fetch(CERTS, { signal: AbortSignal.timeout(8000) }); if (!r.ok) throw new Error('Google keys ' + r.status);
    const j = await r.json(), m = /max-age=(\d+)/.exec(r.headers.get('cache-control') || '');
    keys = {}; for (const k of j.keys || []) if (k.kid && k.kty === 'RSA') keys[k.kid] = crypto.createPublicKey({ key: k, format: 'jwk' });
    keysUntil = Date.now() + Math.min(24 * 3600e3, Math.max(300e3, (m ? +m[1] : 3600) * 1000)); return keys;
  }
  const b64 = s => Buffer.from(String(s).replace(/-/g, '+').replace(/_/g, '/'), 'base64');
  async function verify(tok) {
    const C = conf(); if (!C.on) throw new UserError('Sign in with Google is not switched on.', null, 400, 'GOOGLE_OFF');
    const p = String(tok || '').split('.'); if (p.length !== 3 || tok.length > 4096) throw new UserError('Google sign in did not work. Please try again.', null, 400, 'GOOGLE');
    let h, c; try { h = JSON.parse(b64(p[0])); c = JSON.parse(b64(p[1])); } catch (e) { throw new UserError('Google sign in did not work. Please try again.', null, 400, 'GOOGLE'); }
    if (h.alg !== 'RS256' || !h.kid) throw new UserError('Google sign in did not work. Please try again.', null, 400, 'GOOGLE');
    let K = await googleKeys(); if (!K[h.kid]) K = await googleKeys(true);
    const key = K[h.kid]; if (!key) throw new UserError('Google sign in did not work. Please try again.', null, 400, 'GOOGLE');
    const ok = crypto.verify('RSA-SHA256', Buffer.from(p[0] + '.' + p[1]), key, b64(p[2]));
    const now = Date.now() / 1000;
    if (!ok || !ISS.includes(c.iss) || c.aud !== C.id || !(c.exp > now - 60) || (c.iat && c.iat > now + 300) || !c.sub) throw new UserError('Google sign in did not work. Please try again.', null, 400, 'GOOGLE');
    if (c.email_verified !== true && c.email_verified !== 'true') throw new UserError('This Google account’s email is not verified. Please sign in with your mobile number.', null, 400, 'GOOGLE_EMAIL');
    return { sub: String(c.sub).slice(0, 64), email: String(c.email || '').toLowerCase().slice(0, 120), name: V.squash(c.name || c.given_name || '').slice(0, 60) };
  }
  /* a new Google customer still gives a mobile number (for delivery and SMS); the Google part waits 15 minutes */
  const pending = new Map();
  const hold = g => { const t = newToken(); pending.set(t, Object.assign({ until: Date.now() + 15 * 60e3 }, g)); if (pending.size > 2000) for (const [k, v] of pending) if (v.until < Date.now()) pending.delete(k); return t; };
  const take = t => { const g = pending.get(String(t || '')); if (!g || g.until < Date.now()) { pending.delete(String(t || '')); return null; } return g; };
  const blockedMsg = () => `Your account is on hold. Please call us on ${cfg('contact').phone || 'our shop number'}.`;
  const userOut = u => ({ name: u.name, mobile: u.mobile, email: u.email || '' });

  app.post('/api/google', limit('google', 60, 15), async (req, res) => {
    try {
      const g = await verify(body(req).credential);
      const u = db.prepare('SELECT * FROM users WHERE google_sub=?').get(g.sub);
      if (u) {
        if (u.blocked) throw new UserError(blockedMsg(), null, 403, 'BLOCKED');
        db.prepare('UPDATE users SET last_login=?, google_email=? WHERE mobile=?').run(Date.now(), g.email, u.mobile);
        return res.json({ token: startSession(u.mobile), user: userOut(u) });
      }
      res.json({ need: 'mobile', ticket: hold(g), name: g.name, email: g.email, otp: otpOn() });
    } catch (e) { if (!(e instanceof UserError)) console.error('google sign in:', e.message); send(res, e instanceof UserError ? e : new UserError('Could not reach Google. Please try again, or sign in with your mobile number.', null, 502, 'GOOGLE_NET')); }
  });
  /* finish: new account (mobile checked by SMS when SMS is on), or join an existing account (SMS code or its password) */
  app.post('/api/google/finish', limit('google', 60, 15), (req, res) => {
    try {
      const b = body(req), g = take(b.ticket); if (!g) throw new UserError('This Google sign in timed out. Please press “Continue with Google” again.', null, 400, 'GOOGLE_TIMEOUT');
      check(V.mobile(b.mobile), 'mobile'); const mobile = V.mobileOf(b.mobile);
      if (db.prepare('SELECT 1 FROM users WHERE google_sub=?').get(g.sub)) throw new UserError('This Google account is already connected. Please press “Continue with Google” again.', null, 409, 'GOOGLE_USED');
      const u = db.prepare('SELECT * FROM users WHERE mobile=?').get(mobile);
      if (u) {
        if (u.blocked) throw new UserError(blockedMsg(), 'mobile', 403, 'BLOCKED');
        if (u.google_sub) throw new UserError('This mobile number is already connected to another Google account. Please sign in with your mobile number.', 'mobile', 409, 'GOOGLE_OTHER');
        if (b.code != null && String(b.code).trim()) { check(V.otp(b.code), 'code'); const m = checkOtp(mobile, 'login', b.code); if (m) throw new UserError(m, 'code'); }
        else if (b.password != null && String(b.password)) { if (!bcrypt.compareSync(String(b.password), u.hash)) throw new UserError('The password is not correct. Please try again, or use the SMS code.', 'password', 401, 'BAD_PASSWORD'); }
        else return res.json({ need: 'prove', ticket: b.ticket, name: u.name, otp: otpOn() });
        db.prepare('UPDATE users SET google_sub=?, google_email=?, email=COALESCE(email, ?), last_login=? WHERE mobile=?').run(g.sub, g.email, g.email || null, Date.now(), mobile);
        pending.delete(String(b.ticket)); return res.json({ token: startSession(mobile), user: userOut(Object.assign({}, u, { email: u.email || g.email })), joined: true });
      }
      const name = V.squash(b.name || g.name); check(V.name(name), 'name');
      if (!(b.adult === true || b.adult === 1 || b.adult === '1' || b.adult === 'true')) throw new UserError('Please confirm that you are 18 or older. If you are under 18, please ask your parent or guardian to sign in and order for you.', 'adult');
      let verified = 0;
      if (otpOn() && (b.code == null || !String(b.code).trim())) return res.json({ need: 'code', ticket: b.ticket, otp: true });
      if (otpOn()) { check(V.otp(b.code), 'code'); const m = checkOtp(mobile, 'signup', b.code); if (m) throw new UserError(m, 'code'); verified = 1; }
      /* no password: the customer signs in with Google (or sets a password later with "Forgot password?") */
      db.prepare('INSERT INTO users (mobile, name, hash, created, email, verified, google_sub, google_email, last_login, adult) VALUES (?,?,?,?,?,?,?,?,?,?)').run(mobile, name, bcrypt.hashSync(newToken(), 10), Date.now(), g.email || null, verified, g.sub, g.email, Date.now(), Date.now());
      pending.delete(String(b.ticket)); res.json({ token: startSession(mobile), user: { name, mobile, email: g.email }, created: true });
    } catch (e) { send(res, e); }
  });
  return { conf, verify, ID_RE };
};

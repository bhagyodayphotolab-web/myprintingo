/* Birthday wishes on WhatsApp.
   - Date of birth is asked at sign up (website) and when joining as a rider; age is worked out from it.
   - Only adults who ticked "Send me birthday wishes" get a message (DPDP Act: consent for each purpose;
     children are never sent offers, Section 9(3)). Nobody under 18 has an account.
   - Every day at the chosen hour (Indian time) each such customer whose birthday is today gets an approved
     WhatsApp marketing template through Fast2SMS, with a personal one-time coupon. Riders who agreed get a
     greeting with no coupon (their own template).
   Settings: Admin › Marketing › Birthday wishes. */
module.exports = function birthday(app, X) {
  const { db, store, J, UserError, sendWa, smsKey } = X;
  const DEF = { on: false, pct: 15, days: 7, min: 0, max: 0, hour: 10, template: '', vars: '{name}|{pct}|{code}|{days}', riderTemplate: '', riderVars: '{name}', riders: true };
  const cfg = () => Object.assign({}, DEF, store.getS('birthday', {}));
  for (const c of ['dob TEXT', 'bday_ok INTEGER', 'bday_sent TEXT']) { try { db.exec('ALTER TABLE users ADD COLUMN ' + c); } catch (e) { } }
  db.exec('CREATE TABLE IF NOT EXISTS bday_log (id INTEGER PRIMARY KEY AUTOINCREMENT, t INTEGER NOT NULL, who TEXT NOT NULL, kind TEXT NOT NULL, mobile TEXT NOT NULL, name TEXT, code TEXT, ok INTEGER NOT NULL, error TEXT)');

  /* ---------- date of birth ---------- */
  const pad = n => String(n).padStart(2, '0');
  const today = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  /* returns { dob: 'YYYY-MM-DD', age } or throws a friendly error on the given field */
  function checkDob(v, field = 'dob') {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v || '').trim());
    if (!m) throw new UserError('Please choose your date of birth: day, month and year.', field);
    const y = +m[1], mo = +m[2], d = +m[3], dt = new Date(y, mo - 1, d);
    if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) throw new UserError('This date does not exist. Please check the day and month.', field);
    const now = new Date(); if (dt > now) throw new UserError('The date of birth cannot be in the future.', field);
    let age = now.getFullYear() - y; if (now.getMonth() < mo - 1 || (now.getMonth() === mo - 1 && now.getDate() < d)) age--;
    if (age > 110) throw new UserError('Please check the year of birth.', field);
    return { dob: `${y}-${pad(mo)}-${pad(d)}`, age };
  }
  /* sign up: adults only. Older apps may still send adult:true without a date. */
  function adultFrom(b, field = 'dob') {
    if (b.dob != null && String(b.dob).trim()) {
      const r = checkDob(b.dob, field);
      if (r.age < 18) throw new UserError(`You are ${r.age}. Accounts are only for people aged 18 or older. Please ask your parent or guardian to sign in with their own number and order for you.`, field, 400, 'UNDER_18');
      return { dob: r.dob, at: Date.now(), bday: b.bdayOk === true || b.bdayOk === 'true' || b.bdayOk === '1' || b.bdayOk === 'on' ? Date.now() : null };
    }
    if (b.adult === true || b.adult === 1 || b.adult === '1' || b.adult === 'true') return { dob: null, at: Date.now(), bday: null };
    throw new UserError('Please choose your date of birth. Accounts are only for people aged 18 or older.', field);
  }
  const saveSignup = (mobile, a) => { if (a && (a.dob || a.bday)) db.prepare('UPDATE users SET dob=COALESCE(?, dob), bday_ok=? WHERE mobile=?').run(a.dob, a.bday, mobile); };

  /* ---------- the customer's own birthday settings ---------- */
  const userOf = req => { const t = (req.get('authorization') || '').replace(/^Bearer\s+/i, ''); const s = t && db.prepare('SELECT mobile FROM sessions WHERE token=?').get(t); return s ? db.prepare('SELECT * FROM users WHERE mobile=?').get(s.mobile) : null; };
  app.get('/api/me/birthday', (req, res) => { const u = userOf(req); if (!u) return res.status(401).json({ error: 'Please sign in to continue.', code: 'SESSION' }); res.json({ dob: u.dob || '', on: !!u.bday_ok, shopOn: !!cfg().on }); });
  app.put('/api/me/birthday', (req, res) => {
    try {
      const u = userOf(req); if (!u) return res.status(401).json({ error: 'Please sign in to continue.', code: 'SESSION' });
      const b = req.body && typeof req.body === 'object' ? req.body : {}, on = b.on === true;
      let dob = u.dob;
      if (b.dob != null && String(b.dob).trim()) { const r = checkDob(b.dob); if (r.age < 18) throw new UserError('Accounts are only for people aged 18 or older.', 'dob', 400, 'UNDER_18'); dob = r.dob; }
      if (on && !dob) throw new UserError('Please add your date of birth first.', 'dob');
      db.prepare('UPDATE users SET dob=?, bday_ok=? WHERE mobile=?').run(dob || null, on ? (u.bday_ok || Date.now()) : null, u.mobile);
      res.json({ ok: true, dob: dob || '', on });
    } catch (e) { const s = e.status || 400; res.status(s).json({ error: e.message, field: e.field, code: e.code || 'CHECK' }); }
  });

  /* ---------- who has a birthday on a day ---------- */
  const md = d => `${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const isLeap = y => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  /* people born on 29 Feb are wished on 28 Feb in other years */
  const days = d => { const L = [md(d)]; if (md(d) === '02-28' && !isLeap(d.getFullYear())) L.push('02-29'); return L; };
  function people(d = new Date()) {
    const M = days(d), q = M.map(() => 'substr(dob,6,5)=?').join(' OR ');
    const C = db.prepare(`SELECT mobile, name, dob, bday_sent FROM users WHERE bday_ok IS NOT NULL AND dob IS NOT NULL AND blocked=0 AND (${q})`).all(...M).map(u => Object.assign(u, { who: 'customer' }));
    let R = [];
    try { R = db.prepare('SELECT id, name, mobile, data FROM riders WHERE active=1').all().map(r => { const x = J(r.data, {}); return { mobile: r.mobile, name: r.name, dob: x.dob, bday_ok: x.bdayOk, bday_sent: x.bdaySent, id: r.id, who: 'rider' }; }).filter(r => r.dob && r.bday_ok && M.includes(String(r.dob).slice(5, 10))); } catch (e) { }
    return C.concat(R);
  }
  const firstName = n => String(n || '').trim().split(/\s+/)[0].slice(0, 30) || 'friend';
  const fill = (tpl, v) => String(tpl || '').replace(/\{(\w+)\}/g, (_, k) => v[k] != null ? String(v[k]) : '');
  function newCoupon(u, c) {
    const base = 'BDAY-' + firstName(u.name).toUpperCase().replace(/[^A-Z]/g, '').slice(0, 6);
    let code; for (let i = 0; i < 20; i++) { code = (base + Math.floor(100 + Math.random() * 900)).slice(0, 20); if (!db.prepare('SELECT 1 FROM coupons WHERE code=?').get(code)) break; }
    const end = new Date(Date.now() + (Math.max(1, +c.days || 7) - 1) * 864e5);
    db.prepare('INSERT INTO coupons (code, data, active, used, created) VALUES (?,?,1,0,?)').run(code, JSON.stringify({ type: 'pct', value: +c.pct, min: +c.min || 0, max: +c.max || 0, start: today(), end: today(end), limit: 1, perUser: 1, only: u.mobile, desc: `Birthday gift for ${firstName(u.name)}: ${+c.pct}% off`, bday: true }), Date.now());
    return code;
  }
  async function wish(u, c, test) {
    const year = String(new Date().getFullYear()), rider = u.who === 'rider';
    const tpl = rider ? c.riderTemplate : c.template;
    if (!tpl) return { ok: false, error: rider ? 'No rider template ID saved.' : 'No WhatsApp template ID saved.' };
    let code = '';
    try {
      if (!rider) code = newCoupon(u, c);
      const vals = { name: firstName(u.name), pct: +c.pct, code, days: +c.days, min: +c.min || 0 };
      await sendWa(u.mobile, tpl, fill(rider ? c.riderVars : c.vars, vals));
      if (!test) { if (rider) { const r = db.prepare('SELECT data FROM riders WHERE id=?').get(u.id); const x = J(r && r.data, {}); x.bdaySent = year; db.prepare('UPDATE riders SET data=? WHERE id=?').run(JSON.stringify(x), u.id); } else db.prepare('UPDATE users SET bday_sent=? WHERE mobile=?').run(year, u.mobile); }
      db.prepare('INSERT INTO bday_log (t, who, kind, mobile, name, code, ok) VALUES (?,?,?,?,?,?,1)').run(Date.now(), u.who, test ? 'test' : 'wish', u.mobile, u.name || '', code || null);
      return { ok: true, code };
    } catch (e) {
      if (code) db.prepare('DELETE FROM coupons WHERE code=? AND used=0').run(code);
      db.prepare('INSERT INTO bday_log (t, who, kind, mobile, name, ok, error) VALUES (?,?,?,?,?,0,?)').run(Date.now(), u.who, test ? 'test' : 'wish', u.mobile, u.name || '', String(e.message || e).slice(0, 200));
      return { ok: false, error: String(e.message || e) };
    }
  }
  /* runs every few minutes; sends once per person per year, from the chosen hour */
  let busy = false;
  async function sweep(now = new Date(), force) {
    const c = cfg(); if (busy || !c.on || !smsKey()) return { sent: 0, off: true };
    if (!force && now.getHours() < (+c.hour || 0)) return { sent: 0 };
    busy = true; let sent = 0;
    try {
      const year = String(now.getFullYear());
      for (const u of people(now)) {
        if (u.bday_sent === year) continue;
        if (u.who === 'rider' && (!c.riders || !c.riderTemplate)) continue;
        /* a failed send is tried again on the next sweep, at most 3 times a day */
        const fails = db.prepare("SELECT COUNT(*) n FROM bday_log WHERE mobile=? AND ok=0 AND kind='wish' AND t>?").get(u.mobile, new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()).n;
        if (fails >= 3) continue;
        const r = await wish(u, c); if (r.ok) sent++;
      }
    } finally { busy = false; }
    return { sent };
  }
  const timer = setInterval(() => sweep().catch(e => console.error('Birthday wishes:', e.message)), 5 * 60 * 1000); if (timer.unref) timer.unref();
  setTimeout(() => sweep().catch(() => { }), 20000).unref?.();

  /* ---------- admin ---------- */
  function admin(R, A) {
    const { need, H, log } = A;
    const mask = m => String(m).slice(0, 5) + ' •••' + String(m).slice(-2);
    R.get('/birthday', need('marketing', 'view'), (req, res) => {
      const now = new Date(), c = cfg(), year = String(now.getFullYear());
      const T = people(now).map(u => ({ who: u.who, name: u.name, mobile: mask(u.mobile), sent: u.bday_sent === year }));
      const month = db.prepare("SELECT COUNT(*) n FROM users WHERE bday_ok IS NOT NULL AND substr(dob,6,2)=?").get(pad(now.getMonth() + 1)).n;
      const agreed = db.prepare('SELECT COUNT(*) n FROM users WHERE bday_ok IS NOT NULL AND dob IS NOT NULL').get().n;
      const used = db.prepare("SELECT COUNT(*) n FROM coupons WHERE json_extract(data,'$.bday')=1 AND used>0").get().n;
      const L = db.prepare('SELECT * FROM bday_log ORDER BY id DESC LIMIT 30').all().map(r => ({ t: r.t, who: r.who, kind: r.kind, name: r.name, mobile: mask(r.mobile), code: r.code, ok: !!r.ok, error: r.error }));
      res.json({ settings: c, today: T, month, agreed, used, log: L, smsKey: !!smsKey() });
    });
    R.put('/birthday', need('marketing', 'edit'), H((req, res) => {
      const b = req.body || {}, num = (v, lo, hi, f, msg) => { const n = Math.round(+v); if (!Number.isFinite(n) || n < lo || n > hi) throw new UserError(msg, f); return n; };
      const id = (v, f) => { const s = String(v || '').trim(); if (s && !/^\d{1,12}$/.test(s)) throw new UserError('Template ID is the number shown next to the approved template in Fast2SMS.', f); return s; };
      const vars = (v, f, need) => { const s = String(v || '').trim().slice(0, 120); if (need && s && !/\{name\}/.test(s)) throw new UserError('Template values must include {name}.', f); return s; };
      const o = { on: !!b.on, pct: num(b.pct, 1, 90, 'pct', 'Discount must be 1 to 90 %.'), days: num(b.days, 1, 60, 'days', 'Coupon can be valid 1 to 60 days.'), min: num(b.min || 0, 0, 100000, 'min', 'Minimum order must be ₹0 to ₹1,00,000.'), max: num(b.max || 0, 0, 100000, 'max', 'Most discount must be ₹0 to ₹1,00,000.'), hour: num(b.hour, 6, 21, 'hour', 'Send time must be between 6 am and 9 pm.'), template: id(b.template, 'template'), vars: vars(b.vars, 'vars', true) || DEF.vars, riderTemplate: id(b.riderTemplate, 'riderTemplate'), riderVars: vars(b.riderVars, 'riderVars', true) || DEF.riderVars, riders: !!b.riders };
      if (o.on && !o.template) throw new UserError('To switch birthday wishes on, add the WhatsApp template ID first.', 'template');
      store.setS('birthday', o); log(req, 'marketing', 'edit', 'birthday', `Birthday wishes ${o.on ? 'on' : 'off'}, ${o.pct}% for ${o.days} days`);
      res.json({ ok: true, settings: o });
    }));
    /* send today's wishes now, without waiting for the hour (each person still gets one wish a year) */
    R.post('/birthday/run', need('marketing', 'edit'), H(async (req, res) => {
      const c = cfg(); if (!c.on) throw new UserError('Switch birthday wishes on and save first.', null, 400, 'OFF');
      if (!smsKey()) throw new UserError('Add the Fast2SMS API key in Settings › Notifications first.', null, 400, 'NO_KEY');
      const r = await sweep(new Date(), true); log(req, 'marketing', 'edit', 'birthday', `Sent today's birthday wishes now (${r.sent})`); res.json(r);
    }));
    R.post('/birthday/test', need('marketing', 'edit'), H(async (req, res) => {
      const b = req.body || {}, m = String(b.mobile || '').replace(/\D/g, '').slice(-10);
      if (!/^[6-9]\d{9}$/.test(m)) throw new UserError('Please type a 10 digit mobile number for the test.', 'mobile');
      if (!smsKey()) throw new UserError('Add the Fast2SMS API key in Settings › Notifications first.', 'mobile');
      const c = cfg(); if (!c.template) throw new UserError('Add the WhatsApp template ID first.', 'template');
      const r = await wish({ who: 'customer', mobile: m, name: String(b.name || 'Test').slice(0, 40) }, c, true);
      if (!r.ok) throw new UserError('The test could not be sent: ' + r.error, 'mobile', 502, 'WA');
      res.json({ ok: true, code: r.code });
    }));
  }
  return { checkDob, adultFrom, saveSignup, admin, sweep, people, cfg };
};

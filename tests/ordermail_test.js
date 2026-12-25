// Customer order emails: sent once per step, right subject and content, email saved from checkout,
// no email without SMTP or when switched off, resend from admin, preview. Needs /tmp/smtpsink.py on port 2525.
const fs = require('fs'), path = require('path');
const B = 'http://localhost:3922', MAILS = '/tmp/mails', Database = require('/tmp/mpt3/node_modules/better-sqlite3');
let pass = 0, fail = 0; const bad = []; const ok = (n, c, i) => { if (c) pass++; else { fail++; bad.push(n + (i !== undefined ? ' -> ' + JSON.stringify(i).slice(0, 300) : '')); } };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const mails = () => fs.existsSync(MAILS) ? fs.readdirSync(MAILS).sort().map(f => fs.readFileSync(path.join(MAILS, f), 'utf8')) : [];
const subj = m => { const x = /^Subject: (.*)$/m.exec(m); if (!x) return ''; let s = x[1]; const q = /=\?UTF-8\?Q\?(.*?)\?=/gi; s = s.replace(q, (a, b) => decodeURIComponent(b.replace(/_/g, ' ').replace(/=([0-9A-F]{2})/gi, '%$1'))); return s; };
const to = m => (/^To: (.*)$/m.exec(m) || [])[1] || '';
function admin() { let ck = ''; const call = async (method, p, body) => { const h = { 'X-MP-Admin': '1' }; if (ck) h.Cookie = ck; if (body) h['Content-Type'] = 'application/json'; const r = await fetch(B + p, { method, headers: h, body: body ? JSON.stringify(body) : undefined }); const sc = r.headers.get('set-cookie'); if (sc) { const m = /mpa=([^;]*)/.exec(sc); if (m) ck = 'mpa=' + m[1]; } const t = await r.text(); let j; try { j = JSON.parse(t); } catch (e) { j = { _t: t }; } return { s: r.status, j, t }; }; return { call, get: p => call('GET', '/admin/api' + p), post: (p, b) => call('POST', '/admin/api' + p, b || {}) }; }
(async () => {
  const db = new Database('/tmp/mpt3/data/myprinting.db');
  const setN = o => { const r = db.prepare("SELECT value FROM settings WHERE key='notify'").get(); const v = Object.assign(JSON.parse(r.value), o); db.prepare("UPDATE settings SET value=? WHERE key='notify'").run(JSON.stringify(v)); };
  const signup = async (mob, email) => { const r = await (await fetch(B + '/api/signup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ adult: true, name: 'Mail Tester', mobile: mob, password: 'secret123', email }) })).json(); return r.token; };
  const place = async (tok, extra) => { const C = require('/tmp/mpt3/public/catalog.js'); const t0 = await (await fetch(B + '/conf.js')).text(); C.configure(JSON.parse(t0.slice(t0.indexOf('=') + 1).replace(/;\s*$/, ''))); const items = [{ id: 'mug', qi: 1, n: 1 }]; const o = Object.assign({ items, total: C.totals(items, { pickup: true }).total, payMode: 'cod', delivery: 'pickup' }, extra || {}); const fd = new FormData(); fd.append('order', JSON.stringify(o)); const r = await fetch(B + '/api/orders', { method: 'POST', headers: { authorization: 'Bearer ' + tok }, body: fd }); return { s: r.status, j: await r.json() }; };

  // no SMTP → no email, order still fine
  const t1 = await signup('9811100001', 'one@example.com');
  let r = await place(t1); ok('order works without email set up', r.s === 200, r.j); await sleep(800); ok('no email without SMTP', mails().length === 0, mails().length);
  setN({ smtpHost: '127.0.0.1', smtpPort: 2525, smtpUser: '', smtpPass: '', smtpFrom: 'orders@myprintingo.com', custMail: true });
  r = await place(t1); const id = r.j.order.id; await sleep(1500);
  let M = mails(); ok('order confirmed email sent', M.length === 1 && /confirmed/i.test(subj(M[0])) && to(M[0]).includes('one@example.com'), M.map(subj));
  ok('email has order, total, invoice link', M[0] && M[0].includes(id) && /invoice=/.test(M[0]) && /order=/.test(M[0]), '');
  const A = admin(); await A.call('POST', '/admin/api/login', { username: 'admin', password: 'Admin1234' });
  for (const s of ['printing', 'ready']) { r = await A.post(`/orders/${id}/status`, { status: s }); ok('status ' + s, r.s === 200, r.j); await sleep(900); }
  M = mails(); ok('printing + ready-for-pickup emails', M.length === 3 && /being printed/i.test(subj(M[1])) && /ready for pickup/i.test(subj(M[2])), M.map(subj));
  r = await A.post(`/orders/${id}/status`, { status: 'out' }); await sleep(900); ok('pickup: no second "ready" email', mails().length === 3, mails().map(subj));
  r = await A.post(`/orders/${id}/status`, { status: 'delivered' }); await sleep(900); M = mails(); ok('delivered email', M.length === 4 && /delivered/i.test(subj(M[3])), M.map(subj));
  r = await A.post(`/orders/${id}/status`, { status: 'delivered' }); await sleep(600); ok('same step not emailed twice', mails().length === 4, mails().length);
  // history and resend
  r = await A.get(`/orders/${id}/work`); ok('emails listed in order history', r.j.history.filter(h => /Email to customer/.test(h.summary)).length === 4, r.j.history && r.j.history.map(h => h.summary));
  r = await A.post(`/orders/${id}/email`, { kind: 'placed' }); await sleep(600); ok('admin can send again', r.s === 200 && mails().length === 5, r.j);
  r = await A.call('GET', `/admin/email-preview/${id}?kind=delivered`); ok('preview opens', r.s === 200 && r.t.includes(id) && /Delivered|Collected/.test(r.t), r.t.slice(0, 80));
  // email given at checkout is saved and used
  const t2 = await signup('9811100002', ''); r = await place(t2, { email: 'bad-mail' }); ok('bad checkout email refused', r.s === 400 && r.j.field === 'email', r.j);
  r = await place(t2, { email: 'two@example.com' }); const id2 = r.j.order.id; await sleep(1200); M = mails(); ok('checkout email used', to(M[M.length - 1]).includes('two@example.com') && M[M.length - 1].includes(id2), to(M[M.length - 1]));
  const me = await (await fetch(B + '/api/me', { headers: { authorization: 'Bearer ' + t2 } })).json(); ok('email saved to the account', me.user.email === 'two@example.com', me);
  // cancel email
  r = await A.post(`/orders/${id2}/status`, { status: 'cancelled' }); await sleep(900); M = mails(); ok('cancelled email', /cancelled/i.test(subj(M[M.length - 1])), M.map(subj).slice(-2));
  // switched off
  const n0 = mails().length; setN({ custMail: false }); const t3 = await signup('9811100003', 'three@example.com'); await place(t3); await sleep(900); ok('no email when switched off', mails().length === n0, mails().length - n0);
  r = await A.post(`/orders/${id}/email`, { kind: 'placed' }); ok('resend refused when off', r.s === 400, r.j);
  // a customer without email
  setN({ custMail: true }); const t4 = await signup('9811100004', ''); const n1 = mails().length; r = await place(t4); await sleep(900); ok('no email address → nothing sent, order fine', r.s === 200 && mails().length === n1, mails().length - n1);
  // broken SMTP does not break the order and is logged
  setN({ smtpPort: 2599 }); r = await place(t1); const id5 = r.j.order.id; ok('order works when SMTP is down', r.s === 200, r.j); await sleep(2500);
  r = await A.get(`/orders/${id5}/work`); ok('failed email noted in order history', r.j.history.some(h => /could not be sent/.test(h.summary)), r.j.history.map(h => h.summary));
  console.log(`ordermail_test: ${pass}/${pass + fail} PASS`); bad.forEach(b => console.log('  ✗ ' + b)); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('TEST CRASH', e); process.exit(1); });

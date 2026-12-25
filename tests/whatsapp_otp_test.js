// Sign-in codes on WhatsApp through Fast2SMS: admin settings, WhatsApp sending, SMS fallback, wrong codes, failures.
// Fast2SMS is faked on port 3944. Start the server WITHOUT OTP_DEV and with FAST2SMS_URL=http://127.0.0.1:3944.
// Usage: node whatsapp_otp_test.js
const http = require('http');
const B = 'http://localhost:3922';
let pass = 0, fail = 0; const bad = [];
const ok = (n, c, i) => { if (c) pass++; else { fail++; bad.push(n + (i !== undefined ? ' -> ' + JSON.stringify(i).slice(0, 300) : '')); } };
let ck = '';
const call = async (method, path, body, tok) => { const h = { 'X-MP-Admin': '1', 'Content-Type': 'application/json' }; if (ck) h.Cookie = ck; if (tok) h.Authorization = 'Bearer ' + tok;
  const r = await fetch(B + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) }); const sc = r.headers.get('set-cookie'); if (sc) { const m = /mpa=([^;]*)/.exec(sc); if (m) ck = 'mpa=' + m[1]; } const t = await r.text(); let j; try { j = JSON.parse(t); } catch (e) { j = t; } return { s: r.status, j }; };
const hits = []; let waFails = false, smsFails = false;
http.createServer((q, r) => {
  const u = new URL(q.url, 'http://x'), p = Object.fromEntries(u.searchParams); hits.push({ path: u.pathname, p, auth: q.headers.authorization || '' });
  const failNow = (u.pathname === '/dev/whatsapp' && waFails) || (u.pathname === '/dev/bulkV2' && smsFails);
  r.writeHead(failNow ? 400 : 200, { 'Content-Type': 'application/json' });
  r.end(JSON.stringify(failNow ? { return: false, message: 'Template not approved' } : { return: true, message: 'sent' }));
}).listen(3944);
const last = () => hits[hits.length - 1];
const codeOf = h => h.path === '/dev/whatsapp' ? h.p.variables_values.split('|')[0] : h.p.variables_values;
const num = () => '9' + String(Date.now() + Math.floor(Math.random() * 1e5)).slice(-9);
(async () => {
  let r = await call('GET', '/api/ping'); ok('codes off with no key', r.j.otp === false, r.j);
  await call('POST', '/admin/api/login', { username: 'admin', password: 'Admin1234' });
  r = await call('PUT', '/admin/api/settings/notify', { sms: 'KEY123', otpVia: 'whatsapp' }); ok('WhatsApp needs IDs', r.s === 400 && r.j.field === 'waPhoneId', r.j);
  r = await call('PUT', '/admin/api/settings/notify', { sms: 'KEY123', otpVia: 'whatsapp', waPhoneId: 'abc', waTemplate: '9' }); ok('phone ID checked', r.s === 400 && r.j.field === 'waPhoneId', r.j);
  r = await call('PUT', '/admin/api/settings/notify', { sms: 'KEY123', otpVia: 'whatsapp', waPhoneId: '579519398574288', waTemplate: 'x' }); ok('template ID checked', r.s === 400 && r.j.field === 'waTemplate', r.j);
  r = await call('PUT', '/admin/api/settings/notify', { sms: 'KEY123', otpVia: 'whatsapp', waPhoneId: '579519398574288', waTemplate: '9', waVars: 'hello' }); ok('values need {code}', r.s === 400 && r.j.field === 'waVars', r.j);
  r = await call('PUT', '/admin/api/settings/notify', { sms: 'KEY123', otpVia: 'whatsapp', waPhoneId: '579519398574288', waTemplate: '9', waVars: '{code}|{code}' }); ok('saved', r.s === 200, r.j);
  r = await call('GET', '/admin/api/settings'); const n = (r.j.settings || r.j).notify || {}; ok('key not shown back', n.sms !== 'KEY123', n);
  r = await call('GET', '/api/ping'); ok('website: codes on, by WhatsApp', r.j.otp === true && r.j.otpVia === 'whatsapp', r.j);

  /* WhatsApp sign in, new customer */
  const m1 = num();
  r = await call('POST', '/api/otp/send', { mobile: m1, purpose: 'login' }); ok('sent', r.s === 200 && r.j.via === 'whatsapp', r.j);
  let h = last(); ok('went to WhatsApp API', h.path === '/dev/whatsapp' && h.auth === 'KEY123' && h.p.message_id === '9' && h.p.phone_number_id === '579519398574288' && h.p.numbers === m1, h);
  const c1 = codeOf(h); ok('code in both template values', /^\d{6}$/.test(c1) && h.p.variables_values === c1 + '|' + c1, h.p);
  ok('key not in the address', !JSON.stringify(h.p).includes('KEY123'), h.p);
  r = await call('POST', '/api/otp/login', { adult: true, mobile: m1, code: '000000', name: 'Asha Patel' }); ok('wrong code refused', r.s === 400 && /message/.test(r.j.error || r.j.message || ''), r.j);
  r = await call('POST', '/api/otp/login', { adult: true, mobile: m1, code: c1, name: 'Asha Patel' }); ok('signed in with WhatsApp code', r.s === 200 && r.j.token && r.j.user.mobile === m1, r.j);
  r = await call('POST', '/api/otp/login', { mobile: m1, code: c1 }); ok('code works once', r.s === 400, r.j);
  r = await call('POST', '/api/otp/send', { mobile: m1, purpose: 'login' }); ok('45 second wait', r.s === 429, r.j);

  /* forgot password and signup also go by WhatsApp */
  r = await call('POST', '/api/otp/send', { mobile: m1, purpose: 'reset' }); ok('reset code waits too', r.s === 429, r.j);
  const m2 = num(); r = await call('POST', '/api/otp/send', { mobile: m2, purpose: 'signup' }); ok('signup code by WhatsApp', r.j.via === 'whatsapp' && last().path === '/dev/whatsapp', r.j);

  /* WhatsApp failing */
  waFails = true; const m3 = num();
  r = await call('POST', '/api/otp/send', { mobile: m3, purpose: 'login' }); ok('WhatsApp failure told plainly', r.s === 502 && /WhatsApp/.test(r.j.error || r.j.message || ''), r.j);
  r = await call('POST', '/api/otp/login', { adult: true, mobile: m3, code: '123456', name: 'X Y' }); ok('no code saved after failure', r.s === 400, r.j);

  /* WhatsApp, then SMS */
  r = await call('PUT', '/admin/api/settings/notify', { otpVia: 'wa_sms', waPhoneId: '579519398574288', waTemplate: '9', waVars: '{code}' }); ok('fallback saved, key kept', r.s === 200, r.j);
  const m4 = num(), before = hits.length;
  r = await call('POST', '/api/otp/send', { mobile: m4, purpose: 'login' }); ok('fell back to SMS', r.s === 200 && r.j.via === 'sms', r.j);
  h = last(); ok('tried WhatsApp then SMS', hits.length - before === 2 && hits[before].path === '/dev/whatsapp' && h.path === '/dev/bulkV2' && h.p.authorization === 'KEY123' && h.p.route === 'otp', hits.slice(before));
  r = await call('POST', '/api/otp/login', { adult: true, mobile: m4, code: codeOf(h), name: 'Ravi Shah' }); ok('SMS code works', r.s === 200 && r.j.token, r.j);
  waFails = false; const m5 = num();
  r = await call('POST', '/api/otp/send', { mobile: m5, purpose: 'login' }); ok('WhatsApp used when it works', r.j.via === 'whatsapp' && last().p.variables_values.length === 6, r.j);
  smsFails = true; waFails = true; const m6 = num();
  r = await call('POST', '/api/otp/send', { mobile: m6, purpose: 'login' }); ok('both failing gives an error', r.s === 502, r.j);
  smsFails = waFails = false;

  /* back to SMS */
  r = await call('PUT', '/admin/api/settings/notify', { otpVia: 'sms' }); ok('SMS saved', r.s === 200, r.j);
  r = await call('GET', '/api/ping'); ok('website: by SMS', r.j.otpVia === 'sms', r.j);
  const m7 = num(); r = await call('POST', '/api/otp/send', { mobile: m7, purpose: 'login' }); ok('SMS only', r.j.via === 'sms' && last().path === '/dev/bulkV2', r.j);

  console.log(`${pass} passed, ${fail} failed`); bad.forEach(b => console.log('FAIL', b)); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

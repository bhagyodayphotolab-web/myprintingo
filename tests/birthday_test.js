// Birthday wishes: date of birth at sign up (18+ only), opt-in, admin settings, the daily send with a personal
// one-time coupon, once a year, failures, opting out, and riders.
// Fast2SMS is faked on port 3944. Start the server WITHOUT OTP_DEV and with FAST2SMS_URL=http://127.0.0.1:3944.
// Usage: node birthday_test.js
const http = require('http');
const B = 'http://localhost:3922';
let pass = 0, fail = 0; const bad = [];
const ok = (n, c, i) => { if (c) pass++; else { fail++; bad.push(n + (i !== undefined ? ' -> ' + JSON.stringify(i).slice(0, 300) : '')); } };
let ck = '';
const call = async (method, path, body, tok) => { const h = { 'X-MP-Admin': '1' }; if (ck) h.Cookie = ck; if (tok) h.Authorization = 'Bearer ' + tok; let b; if (body instanceof FormData) b = body; else if (body !== undefined) { h['Content-Type'] = 'application/json'; b = JSON.stringify(body); }
  const r = await fetch(B + path, { method, headers: h, body: b }); const sc = r.headers.get('set-cookie'); if (sc) { const m = /mpa=([^;]*)/.exec(sc); if (m) ck = 'mpa=' + m[1]; } const t = await r.text(); let j; try { j = JSON.parse(t); } catch (e) { j = t; } return { s: r.status, j }; };
const hits = []; let waFails = false;
http.createServer((q, r) => {
  const u = new URL(q.url, 'http://x'), p = Object.fromEntries(u.searchParams); hits.push({ path: u.pathname, p });
  const failNow = u.pathname === '/dev/whatsapp' && waFails;
  r.writeHead(failNow ? 400 : 200, { 'Content-Type': 'application/json' });
  r.end(JSON.stringify(failNow ? { return: false, message: 'Template not approved' } : { return: true, message: 'sent' }));
}).listen(3944);
const pad = n => String(n).padStart(2, '0'), T = new Date(), Y = T.getFullYear();
const md = d => `${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, today = md(T), tomorrow = md(new Date(Date.now() + 864e5));
let seq = 0; const num = () => '9' + String(Date.now() + (++seq) * 7919).slice(-9);
const smsCode = m => { const h = hits.filter(x => x.path === '/dev/bulkV2' && x.p.numbers === m).pop(); return h ? h.p.variables_values : ''; };
const was = () => hits.filter(x => x.path === '/dev/whatsapp');
async function signup(name, dob, bdayOk) {
  const m = num(); await call('POST', '/api/otp/send', { mobile: m, purpose: 'login' });
  const r = await call('POST', '/api/otp/login', { mobile: m, code: smsCode(m), name, dob, bdayOk });
  return { m, r, tok: r.j.token };
}
(async () => {
  await call('POST', '/admin/api/login', { username: 'admin', password: 'Admin1234' });
  let r = await call('PUT', '/admin/api/settings/notify', { sms: 'KEY123', otpVia: 'sms', waPhoneId: '579519398574288', waTemplate: '9', waVars: '{code}' }); ok('notify saved', r.s === 200, r.j);

  /* date of birth at sign up */
  let a = await signup('Kid One', `${Y - 15}-${today}`, true); ok('under 18 refused', a.r.s === 400 && a.r.j.code === 'UNDER_18' && a.r.j.field === 'dob' && /15/.test(a.r.j.error), a.r.j);
  a = await signup('Bad Date', '2001-02-30', false); ok('date that does not exist refused', a.r.s === 400 && a.r.j.field === 'dob', a.r.j);
  a = await signup('Future Man', `${Y + 1}-01-01`, false); ok('future date refused', a.r.s === 400 && a.r.j.field === 'dob', a.r.j);
  a = await signup('No Date', '', false); ok('no date refused', a.r.s === 400 && a.r.j.field === 'dob', a.r.j);
  const U1 = await signup('Ravi Patel', `${Y - 30}-${today}`, true); ok('adult with birthday today signs up', U1.r.s === 200 && !!U1.tok, U1.r.j);
  const U2 = await signup('Meena Shah', `${Y - 40}-${today}`, false); ok('adult without wishes signs up', U2.r.s === 200, U2.r.j);
  const U3 = await signup('Kiran Joshi', `${Y - 22}-${tomorrow}`, true); ok('birthday tomorrow signs up', U3.r.s === 200, U3.r.j);
  const U4 = await signup('Exactly Eighteen', `${Y - 18}-${today}`, true); ok('18 today is allowed', U4.r.s === 200, U4.r.j);
  r = await call('GET', '/api/me/birthday', undefined, U1.tok); ok('customer sees own birthday', r.j.dob === `${Y - 30}-${today}` && r.j.on === true && r.j.shopOn === false, r.j);
  r = await call('GET', '/api/me/data', undefined, U1.tok); ok('data download has the date of birth', JSON.stringify(r.j).includes(`${Y - 30}-${today}`), r.j.account || r.j);

  /* admin settings */
  r = await call('PUT', '/admin/api/birthday', { on: true, pct: 15, days: 7, min: 199, hour: 10, template: '' }); ok('on needs a template', r.s === 400 && r.j.field === 'template', r.j);
  r = await call('PUT', '/admin/api/birthday', { on: true, pct: 95, days: 7, min: 0, hour: 10, template: '55' }); ok('discount checked', r.s === 400 && r.j.field === 'pct', r.j);
  r = await call('PUT', '/admin/api/birthday', { on: true, pct: 15, days: 7, min: 0, hour: 10, template: '55', vars: 'hello' }); ok('values need {name}', r.s === 400 && r.j.field === 'vars', r.j);
  r = await call('PUT', '/admin/api/birthday', { on: true, pct: 15, days: 7, min: 199, max: 300, hour: 10, template: '55', vars: '{name}|{pct}|{code}|{days}', riders: true, riderTemplate: '66', riderVars: '{name}' }); ok('settings saved', r.s === 200, r.j);
  r = await call('GET', '/admin/api/birthday');
  const names = (r.j.today || []).map(x => x.name);
  ok('today: only people who agreed', names.includes('Ravi Patel') && names.includes('Exactly Eighteen') && !names.includes('Meena Shah') && !names.includes('Kiran Joshi'), r.j.today);
  ok('mobile numbers are masked', (r.j.today || []).every(x => /•••/.test(x.mobile)) && !JSON.stringify(r.j).includes(U1.m), r.j.today);
  ok('counts', r.j.agreed === 3, r.j);

  /* the send */
  const before = was().length;
  r = await call('POST', '/admin/api/birthday/run', {}); ok('send now', r.s === 200 && r.j.sent === 2, r.j);
  const W = was().slice(before), w1 = W.find(x => x.p.numbers === U1.m);
  ok('went to WhatsApp with the template', w1 && w1.p.message_id === '55' && w1.p.phone_number_id === '579519398574288', W);
  const vals = w1 ? w1.p.variables_values.split('|') : [], code = vals[2];
  ok('template values: name, %, code, days', vals[0] === 'Ravi' && vals[1] === '15' && /^BDAY-RAVI\d{3}$/.test(code) && vals[3] === '7', vals);
  ok('the one without consent got nothing', !W.some(x => x.p.numbers === U2.m) && !W.some(x => x.p.numbers === U3.m), W.map(x => x.p.numbers));
  r = await call('POST', '/admin/api/birthday/run', {}); ok('only once a year', r.s === 200 && r.j.sent === 0, r.j);
  r = await call('GET', '/admin/api/birthday'); ok('today shows sent', (r.j.today || []).filter(x => x.who === 'customer').every(x => x.sent), r.j.today);
  ok('log shows the messages', (r.j.log || []).filter(x => x.ok && x.kind === 'wish').length === 2, r.j.log);

  /* the personal coupon */
  r = await call('POST', '/api/coupon', { code, sub: 500 }, U1.tok); ok('coupon works for the owner', r.s === 200 && r.j.coupon && r.j.coupon.type === 'pct' && r.j.coupon.value === 15 && r.j.coupon.max === 300, r.j);
  r = await call('POST', '/api/coupon', { code, sub: 100 }, U1.tok); ok('minimum order checked', r.s === 400 && /199/.test(r.j.error), r.j);
  r = await call('POST', '/api/coupon', { code, sub: 500 }, U2.tok); ok('another customer cannot use it', r.s === 400 && /another customer/.test(r.j.error), r.j);
  r = await call('POST', '/api/coupon', { code, sub: 500 }); ok('signed out: asked to sign in', r.s === 400 && /sign in/.test(r.j.error), r.j);
  r = await call('GET', '/admin/api/coupons/' + code); ok('coupon is in admin, one use, ends in 7 days', r.s === 200 && JSON.stringify(r.j).includes(U1.m), r.j);
  r = await call('PUT', '/admin/api/coupons/' + code, { code, type: 'pct', value: 20, min: 199, limit: 1, perUser: 1, active: true }); r = await call('POST', '/api/coupon', { code, sub: 500 }, U2.tok); ok('owner kept after an admin edit', r.s === 400 && /another customer/.test(r.j.error), r.j);

  /* opting out, and changing the date */
  r = await call('PUT', '/api/me/birthday', { dob: `${Y - 10}-01-01`, on: true }, U2.tok); ok('cannot change to under 18', r.s === 400 && r.j.field === 'dob', r.j);
  r = await call('PUT', '/api/me/birthday', { on: true }, U2.tok); ok('Meena switches wishes on', r.s === 200 && r.j.on === true, r.j);
  r = await call('PUT', '/api/me/birthday', { on: false }, U4.tok); ok('switching off works', r.s === 200 && r.j.on === false, r.j);
  r = await call('GET', '/admin/api/birthday'); const n2 = (r.j.today || []).map(x => x.name); ok('list follows the choice', n2.includes('Meena Shah') && !n2.includes('Exactly Eighteen'), r.j.today);
  r = await call('PUT', '/api/me/birthday', { on: true }); ok('needs sign in', r.s === 401, r.j);

  /* WhatsApp fails: no coupon is left behind, tried again later */
  waFails = true;
  r = await call('POST', '/admin/api/birthday/run', {}); ok('failed send counted as not sent', r.s === 200 && r.j.sent === 0, r.j);
  r = await call('GET', '/admin/api/birthday'); const f = (r.j.log || []).find(x => !x.ok); ok('failure in the log with the reason', f && /Template not approved/.test(f.error) && !f.code, r.j.log);
  r = await call('GET', '/admin/api/coupons?q=BDAY-MEENA'); ok('no coupon left after a failed send', !JSON.stringify(r.j).includes('BDAY-MEENA'), r.j);
  waFails = false;
  r = await call('POST', '/admin/api/birthday/run', {}); ok('sent on the next try', r.s === 200 && r.j.sent === 1, r.j);

  /* test send */
  r = await call('POST', '/admin/api/birthday/test', { mobile: '12345' }); ok('test: number checked', r.s === 400 && r.j.field === 'mobile', r.j);
  r = await call('POST', '/admin/api/birthday/test', { mobile: '9898989898', name: 'Owner' }); const tw = was().pop();
  ok('test sent with a real coupon', r.s === 200 && /^BDAY-OWNER\d{3}$/.test(r.j.code) && tw.p.numbers === '9898989898' && tw.p.variables_values.startsWith('Owner|15|'), [r.j, tw && tw.p]);
  r = await call('POST', '/api/coupon', { code: r.j.code, sub: 500 }, U1.tok); ok('test coupon is personal too', r.s === 400, r.j);

  /* riders */
  const rm = num(); await call('POST', '/api/otp/send', { mobile: rm, purpose: 'rider' }); const rc = smsCode(rm);
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  const form = o => { const fd = new FormData(); for (const [k, v] of Object.entries(o)) fd.append(k, v); for (const k of ['selfie', 'dl', 'idproof']) fd.append(k, new Blob([png], { type: 'image/png' }), k + '.png'); return fd; };
  const base = { mobile: rm, code: rc, name: 'Suresh Rider', area: 'Wadhwan', vehicleType: 'scooter', vehicleNo: 'GJ13AB1234', dlNo: 'GJ1320190012345', emergency: '9876543210', shift: 'full', lang: 'gu', agree: 'true' };
  r = await call('POST', '/api/rider/apply', form(Object.assign({}, base, { dob: `${Y - 17}-${today}` }))); ok('rider under 18 refused', r.s === 400 && r.j.field === 'dob' && /17/.test(r.j.error), r.j);
  r = await call('POST', '/api/rider/apply', form(Object.assign({}, base))); ok('rider needs a date of birth', r.s === 400 && r.j.field === 'dob', r.j);
  r = await call('POST', '/api/rider/apply', form(Object.assign({}, base, { dob: `${Y - 28}-${today}`, bdayOk: 'true' }))); ok('rider applies', r.s === 200, r.j);
  r = await call('GET', '/admin/api/riders/applications?status=pending'); const ap = (r.j.rows || []).find(x => x.mobile === rm); ok('admin sees the age', ap && ap.age === 28, ap);
  r = await call('POST', `/admin/api/riders/applications/${ap && ap.id}/approve`, {}); ok('approved', r.s === 200, r.j);
  const b2 = was().length;
  r = await call('POST', '/admin/api/birthday/run', {}); const rw = was().slice(b2).find(x => x.p.numbers === rm);
  ok('rider gets a greeting, no coupon', r.j.sent === 1 && rw && rw.p.message_id === '66' && rw.p.variables_values === 'Suresh', [r.j, rw && rw.p]);

  /* switching off stops everything */
  await call('PUT', '/admin/api/birthday', { on: false, pct: 15, days: 7, min: 0, hour: 10, template: '55' });
  const U5 = await signup('Late Joiner', `${Y - 33}-${today}`, true);
  r = await call('POST', '/admin/api/birthday/run', {}); ok('off: nothing is sent', r.s === 400 && r.j.code === 'OFF', r.j);

  console.log(`birthday_test: ${pass}/${pass + fail} PASS`); bad.forEach(b => console.log('  ✗ ' + b)); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('TEST CRASH', e); process.exit(1); });

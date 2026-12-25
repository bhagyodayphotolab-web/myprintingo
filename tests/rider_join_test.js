// Joining as a rider from the rider app: SMS code, photos, application, admin approve / reject, login on a new phone,
// language. The test server runs with OTP_DEV=1, so SMS codes are read from its log. Usage: node rider_join_test.js
const fs = require('fs');
const B = 'http://localhost:3922', LOG = '/tmp/mpt3/log.txt';
let pass = 0, fail = 0; const bad = [];
const ok = (n, c, i) => { if (c) pass++; else { fail++; bad.push(n + (i !== undefined ? ' -> ' + JSON.stringify(i).slice(0, 300) : '')); } };
let ck = '';
const call = async (method, path, body) => { const h = { 'X-MP-Admin': '1' }; if (ck) h.Cookie = ck; let b; if (body instanceof FormData) b = body; else if (body !== undefined) { h['Content-Type'] = 'application/json'; b = JSON.stringify(body); }
  const r = await fetch(B + path, { method, headers: h, body: b }); const sc = r.headers.get('set-cookie'); if (sc) { const m = /mpa=([^;]*)/.exec(sc); if (m) ck = 'mpa=' + m[1]; } const t = await r.text(); let j; try { j = JSON.parse(t); } catch (e) { j = t; } return { s: r.status, j }; };
const wait = ms => new Promise(r => setTimeout(r, ms));
const codeFor = async m => { for (let i = 0; i < 20; i++) { const L = fs.readFileSync(LOG, 'utf8').split('\n').filter(x => x.includes('OTP for ' + m + ':')); if (L.length) return L.pop().split(': ').pop().trim(); await wait(150); } return ''; };
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const pic = () => new Blob([png], { type: 'image/png' });
const form = (o, files) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.append(k, v); for (const k of files || []) f.append(k, pic(), k + '.png'); return f; };
(async () => {
  const m1 = '9' + String(Date.now()).slice(-9), m2 = '8' + String(Date.now() + 7).slice(-9);
  let r = await call('GET', '/api/rider/join-info'); ok('join info: sign-up open, SMS on, pay shown', r.j.signup === true && r.j.otp === true && r.j.pay.base > 0, r.j);
  r = await call('POST', '/api/otp/send', { mobile: m1, purpose: 'rider' }); ok('SMS code sent for joining', r.s === 200, r.j);
  const c1 = await codeFor(m1); ok('code in the log', /^\d{6}$/.test(c1), c1);
  const base = { adult: 'true', mobile: m1, name: 'Ramesh Kumar', area: 'Wadhwan', vehicleType: 'scooter', vehicleNo: 'gj13 ab 1234', dlNo: 'GJ13 20190012345', upi: 'ramesh@okaxis', emergency: '9876543210', shift: 'evening', lang: 'hi', agree: 'true' };
  r = await call('POST', '/api/rider/apply', form(Object.assign({}, base, { code: '000000' }), ['selfie', 'dl', 'idproof'])); ok('wrong code refused', r.s === 400 && r.j.field === 'code', r.j);
  r = await call('POST', '/api/rider/apply', form(Object.assign({}, base, { code: c1 }), ['dl', 'idproof'])); ok('selfie needed', r.s === 400 && r.j.field === 'selfie', r.j);
  r = await call('POST', '/api/rider/apply', form(Object.assign({}, base, { code: c1, vehicleNo: 'XX' }), ['selfie', 'dl', 'idproof'])); ok('vehicle number checked', r.s === 400 && r.j.field === 'vehicleNo', r.j);
  r = await call('POST', '/api/rider/apply', form(Object.assign({}, base, { code: c1, adult: 'false' }), ['selfie', 'dl', 'idproof'])); ok('riders must be 18+', r.s === 400 && r.j.field === 'adult', r.j);
  r = await call('POST', '/api/rider/apply', form(Object.assign({}, base, { code: c1, agree: 'false' }), ['selfie', 'dl', 'idproof'])); ok('rules must be accepted', r.s === 400 && r.j.field === 'agree', r.j);
  r = await call('POST', '/api/rider/apply', form(Object.assign({}, base, { code: c1 }), ['selfie', 'dl', 'idproof'])); ok('application sent', r.s === 200 && r.j.app.length >= 20, r.j); const a1 = r.j.app;
  r = await call('POST', '/api/rider/apply', form(Object.assign({}, base, { code: c1 }), ['selfie', 'dl', 'idproof'])); ok('code works only once', r.s === 400 && r.j.field === 'code', r.j);
  r = await call('GET', '/api/rider/apply/status?t=' + a1); ok('status waiting, no key yet', r.j.status === 'pending' && !r.j.key, r.j);
  r = await call('GET', '/api/rider/apply/status?t=nope'); ok('unknown application', r.s === 404);

  await call('POST', '/admin/api/login', { username: 'admin', password: 'Admin1234' });
  r = await call('GET', '/admin/api/riders/applications'); const A1 = r.j.rows.find(x => x.mobile === m1);
  ok('admin sees the application with details', A1 && A1.vehicleNo === 'GJ13AB1234' && A1.dlNo === 'GJ1320190012345' && A1.verified && A1.lang === 'hi' && A1.docs.length === 3 && r.j.pending >= 1, A1);
  if (!A1) { console.log('apply results', pass, bad); process.exit(1); }
  r = await fetch(B + `/admin/api/riders/applications/${A1.id}/doc/idproof`, { headers: { Cookie: ck } }); ok('ID photo opens for admin', r.status === 200 && /image/.test(r.headers.get('content-type')));
  r = await fetch(B + `/admin/api/riders/applications/${A1.id}/doc/idproof`); ok('ID photo needs admin sign in', r.status === 401 || r.status === 403, r.status);
  r = await call('GET', '/admin/api/notifications'); ok('bell shows new rider application', JSON.stringify(r.j).includes('rider application'), r.j);
  r = await call('POST', `/admin/api/riders/applications/${A1.id}/reject`, { reason: '' }); ok('reject needs a reason', r.s === 400 && r.j.field === 'reason', r.j);
  r = await call('POST', `/admin/api/riders/applications/${A1.id}/reject`, { reason: 'Licence photo is not clear' }); ok('rejected', r.s === 200, r.j);
  r = await call('GET', '/api/rider/apply/status?t=' + a1); ok('applicant sees the reason', r.j.status === 'rejected' && r.j.reason === 'Licence photo is not clear', r.j);

  /* apply again and get approved */
  await wait(46000); // the SMS service allows a new code after 45 seconds
  await call('POST', '/api/otp/send', { mobile: m1, purpose: 'rider' }); const c2 = await codeFor(m1);
  r = await call('POST', '/api/rider/apply', form(Object.assign({}, base, { code: c2 }), ['selfie', 'dl', 'idproof'])); const a2 = r.j.app; ok('applied again', r.s === 200, r.j);
  const A2 = (await call('GET', '/admin/api/riders/applications')).j.rows.find(x => x.mobile === m1);
  r = await call('POST', `/admin/api/riders/applications/${A2.id}/approve`); ok('approved', r.s === 200 && r.j.rider > 0, r.j);
  r = await call('POST', `/admin/api/riders/applications/${A2.id}/approve`); ok('not approved twice', r.s === 400, r.j);
  r = await call('GET', '/api/rider/apply/status?t=' + a2); ok('app gets its rider key', r.j.status === 'approved' && r.j.key && r.j.key.length >= 20, r.j); const key = r.j.key;
  r = await call('GET', '/api/rider/me?k=' + key); ok('new rider opens the app in their language', r.s === 200 && r.j.rider.name === 'Ramesh Kumar' && r.j.rider.lang === 'hi' && r.j.rider.photo === true && /Scooter/.test(r.j.rider.vehicle) && r.j.rider.upi === 'ramesh@okaxis', r.j.rider);
  r = await fetch(B + '/api/rider/photo?k=' + key); ok('rider photo shows in the app', r.status === 200);
  r = await call('POST', '/api/rider/lang', { k: key, lang: 'gu' }); r = await call('GET', '/api/rider/me?k=' + key); ok('language change saved', r.j.rider.lang === 'gu', r.j.rider);
  r = await call('GET', '/admin/api/riders'); ok('new rider in the rider list', r.j.rows.some(x => x.mobile === m1 && x.active), r.j.rows.map(x => x.mobile));
  r = await call('POST', '/api/otp/send', { mobile: m1, purpose: 'rider' }); ok('a rider cannot apply again', r.s === 409, r.j);

  /* login on a new phone */
  r = await call('POST', '/api/otp/send', { mobile: m2, purpose: 'riderlogin' }); ok('login code only for riders', r.s === 404, r.j);
  await wait(46000);
  r = await call('POST', '/api/otp/send', { mobile: m1, purpose: 'riderlogin' }); ok('login code sent', r.s === 200, r.j); const c3 = await codeFor(m1);
  r = await call('POST', '/api/rider/login', { mobile: m1, code: '111111' }); ok('wrong login code', r.s === 400 && r.j.field === 'code', r.j);
  r = await call('POST', '/api/rider/login', { mobile: m1, code: c3 }); ok('login gives the same rider key', r.s === 200 && r.j.key === key, r.j);

  /* cycle riders need no licence; sign-up can be closed */
  await call('POST', '/api/otp/send', { mobile: m2, purpose: 'rider' }); const c4 = await codeFor(m2);
  r = await call('POST', '/api/rider/apply', form({ mobile: m2, code: c4, name: 'Suresh Patel', area: 'Joravarnagar', vehicleType: 'cycle', shift: 'weekend', lang: 'gu', agree: 'on', adult: 'on' }, ['selfie', 'idproof'])); ok('cycle rider without licence', r.s === 200, r.j);
  await call('PUT', '/admin/api/riders/settings', { signup: false });
  r = await call('GET', '/api/rider/join-info'); ok('join info shows closed', r.j.signup === false);
  r = await call('POST', '/api/rider/apply', form({ mobile: '7000000001', name: 'X Y Z' }, [])); ok('closed sign-up refused', r.s === 403, r.j);
  await call('PUT', '/admin/api/riders/settings', { signup: true });
  console.log(`rider_join_test: ${pass}/${pass + fail} PASS`); bad.forEach(x => console.log('  ✗', x));
})();

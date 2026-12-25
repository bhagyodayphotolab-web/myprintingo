// Delivery app (Rapido / Blinkit style): settings, riders online, automatic offers to the nearest rider, skip → next
// rider, accept, rider pay, cash or UPI, parcel photo, customer live tracking, live map, paying riders. Usage: node delivery_app_test.js
const B = 'http://localhost:3922';
let pass = 0, fail = 0; const bad = [];
const ok = (n, c, i) => { if (c) pass++; else { fail++; bad.push(n + (i !== undefined ? ' -> ' + JSON.stringify(i).slice(0, 300) : '')); } };
let ck = '';
const call = async (method, path, body, tok) => { const h = { 'X-MP-Admin': '1' }; if (ck) h.Cookie = ck; if (tok) h.Authorization = 'Bearer ' + tok; let b; if (body instanceof FormData) b = body; else if (body !== undefined) { h['Content-Type'] = 'application/json'; b = JSON.stringify(body); }
  const r = await fetch(B + path, { method, headers: h, body: b }); const sc = r.headers.get('set-cookie'); if (sc) { const m = /mpa=([^;]*)/.exec(sc); if (m) ck = 'mpa=' + m[1]; } const t = await r.text(); let j; try { j = JSON.parse(t); } catch (e) { j = t; } return { s: r.status, j }; };
const wait = ms => new Promise(r => setTimeout(r, ms));
const C = require('/tmp/mpt3/public/catalog.js');
(async () => {
  let r = await call('POST', '/admin/api/login', { username: 'admin', password: 'Admin1234' }); ok('admin login', r.s === 200);
  r = await call('GET', '/admin/api/riders/settings'); ok('settings with defaults', r.s === 200 && r.j.settings.auto === true && r.j.settings.payBase === 25 && r.j.push === true, r.j);
  r = await call('PUT', '/admin/api/riders/settings', { acceptSecs: 5 }); ok('accept time checked', r.s === 400 && r.j.field === 'acceptSecs', r.j);
  r = await call('PUT', '/admin/api/riders/settings', { upi: 'not a upi' }); ok('UPI id checked', r.s === 400 && r.j.field === 'upi', r.j);
  r = await call('PUT', '/admin/api/riders/settings', { auto: true, offerAt: 'ready', acceptSecs: 12, payBase: 20, payFreeKm: 1, payKm: 10, payUrgent: 15, photo: 'required', upi: 'myprintingo@okaxis', cashLimit: 1000, maxOpen: 1, maxKm: 10 });
  ok('settings saved', r.s === 200 && r.j.settings.acceptSecs === 12 && r.j.settings.photo === 'required', r.j);

  /* sample orders from the seed would also be offered: cancel the ones waiting for our own delivery */
  for (const o of (await call('GET', '/admin/api/riders/live')).j.orders) if (!o.rider) await call('POST', `/admin/api/orders/${o.id}/status`, { status: 'cancelled' });
  const mk = async (name, mobile) => { const a = await call('POST', '/admin/api/riders', { name, mobile, vehicle: 'Activa' }); const L = (await call('GET', '/admin/api/riders')).j.rows; return { id: a.j.id, k: L.find(x => x.id === a.j.id).link.split('k=')[1] }; };
  const A = await mk('Near Rider', '9876500001'), Bq = await mk('Far Rider', '9876500002'), Z = await mk('Offline Rider', '9876500003');
  r = await call('POST', '/api/rider/online', { k: A.k, on: true }); ok('rider goes online', r.s === 200 && r.j.online === true, r.j);
  await call('POST', '/api/rider/online', { k: Bq.k, on: true });
  await call('POST', '/api/rider/location', { k: A.k, lat: 22.7225, lng: 71.6445 });   // at the studio
  await call('POST', '/api/rider/location', { k: Bq.k, lat: 22.75, lng: 71.66 });       // ~3.5 km away
  r = await call('POST', '/api/rider/push', { k: A.k, sub: { endpoint: 'http://bad' } }); ok('bad notification address refused', r.s === 400, r.j);
  r = await call('GET', '/api/rider/me?k=' + A.k); ok('app gets studio, UPI, photo rule and push key', r.j.app && r.j.app.upi && r.j.app.upi.id === 'myprintingo@okaxis' && r.j.app.photo === 'required' && typeof r.j.app.push === 'string' && r.j.rider.online === true, r.j.app);

  const cf = JSON.parse((await (await fetch(B + '/conf.js')).text()).replace(/^window\.MPCONF=/, '').replace(/;$/, '')); C.configure(cf);
  const mob = '9' + String(Date.now()).slice(-9), tok = (await call('POST', '/api/signup', { adult: true, name: 'Track Customer', mobile: mob, password: 'secret12' })).j.token;
  const items = [{ id: 'mug', qi: 0, n: 1 }], t = C.totals(items, { pin: '363001', method: 'local' });
  const order = async () => { const fd = new FormData(); fd.append('order', JSON.stringify({ items, total: t.total, payMode: 'cod', delivery: 'standard', address: { label: 'Home', house: '12 Shiv Park', area: 'Main Road', pin: '363001', how: 'map', lat: 22.70, lng: 71.66 }, ship: 'local' })); const x = await call('POST', '/api/orders', fd, tok); if (!x.j.order) console.log('order failed', x.s, x.j); return x.j.order && x.j.order.id; };
  const oid = await order(); ok('cash order placed', !!oid);
  await wait(5000);
  r = await call('GET', '/api/rider/me?k=' + A.k); ok('not offered before it is ready', !r.j.offer, r.j.offer);
  await call('POST', `/admin/api/orders/${oid}/status`, { status: 'printing' }); r = await call('POST', `/admin/api/orders/${oid}/status`, { status: 'ready' }); ok('order packed', r.s === 200, r.j);
  await wait(5000);
  r = await call('GET', '/api/rider/me?k=' + A.k); const of1 = r.j.offer;
  ok('nearest online rider gets the offer', of1 && of1.order === oid && of1.secs > 0 && of1.secs <= 12, r.j.offer);
  ok('offer shows pay, area and cash, not the full address', of1 && of1.earn >= 20 && of1.collect === t.total && !JSON.stringify(of1).includes('Shiv Park'), of1);
  r = await call('GET', '/api/rider/me?k=' + Bq.k); ok('other rider has no offer yet', !r.j.offer, r.j.offer);
  r = await call('GET', `/admin/api/orders/${oid}/rider`); ok('admin sees who has the offer', r.j.offer && r.j.offer.to === 'Near Rider', r.j);
  r = await call('GET', '/admin/api/riders/live'); ok('live map lists riders and the waiting order', r.j.riders.length >= 2 && r.j.orders.some(o => o.id === oid && o.offer), r.j);
  r = await call('POST', `/api/rider/offers/${of1.id}/skip`, { k: A.k }); ok('rider skips', r.s === 200, r.j);
  await wait(5000);
  r = await call('GET', '/api/rider/me?k=' + Bq.k); const of2 = r.j.offer; ok('goes to the next rider', of2 && of2.order === oid, r.j.offer);
  r = await call('POST', `/api/rider/offers/${of1.id}/accept`, { k: A.k }); ok('skipped offer cannot be accepted', r.s === 400, r.j);
  r = await call('POST', `/api/rider/offers/${of2.id}/accept`, { k: Bq.k }); ok('next rider accepts', r.s === 200 && r.j.order === oid, r.j);
  r = await call('GET', '/api/rider/me?k=' + Bq.k); const mo = r.j.orders.find(o => o.id === oid); ok('order in rider app with full address and pay', mo && mo.address.includes('Shiv Park') && mo.earn === of2.earn, r.j.orders);
  r = await call('GET', `/admin/api/orders/${oid}`); ok('order filled with rider', r.j.order.partner && r.j.order.partner.name === 'Far Rider', r.j.order.partner);
  r = await call('GET', `/api/orders/${oid}`, undefined, tok); ok('customer sees the rider name', r.j.order.rider && r.j.order.rider.name === 'Far Rider' && !r.j.order.rloc, r.j.order.rider);

  /* timeout: a second order nobody accepts goes around */
  const oid2 = await order(); await call('POST', `/admin/api/orders/${oid2}/status`, { status: 'printing' }); await call('POST', `/admin/api/orders/${oid2}/status`, { status: 'ready' });
  await wait(5000); r = await call('GET', '/api/rider/me?k=' + A.k); ok('second order offered to the free rider', r.j.offer && r.j.offer.order === oid2, r.j.offer);
  r = await call('GET', '/api/rider/me?k=' + Bq.k); ok('busy rider (max 1 order) gets no offer', !r.j.offer, r.j.offer);
  await wait(13000); r = await call('GET', '/api/rider/me?k=' + A.k); ok('offer ends after the time', !r.j.offer || r.j.offer.order !== oid2 || r.j.offer.secs > 0, r.j.offer);
  r = await call('GET', '/api/rider/me?k=' + Z.k); ok('offline rider never gets offers', !r.j.offer, r.j.offer);

  /* delivery */
  r = await call('POST', `/api/rider/orders/${oid}/picked`, { k: Bq.k }); ok('picked up', r.s === 200, r.j);
  r = await call('POST', '/api/rider/location', { k: Bq.k, lat: 22.705, lng: 71.659 });
  r = await call('POST', `/api/rider/orders/${oid}/reached`, { k: Bq.k }); ok('reached', r.s === 200, r.j);
  r = await call('GET', `/api/orders/${oid}`, undefined, tok); const co = r.j.order;
  ok('customer sees map location, minutes, arrived, code', co.rloc && co.reta >= 1 && co.rarrived === true && /^\d{4}$/.test(co.dcode), co);
  const code = co.dcode;
  let fd = new FormData(); fd.append('k', Bq.k); fd.append('otp', code); fd.append('pay', 'upi');
  r = await call('POST', `/api/rider/orders/${oid}/delivered`, fd); ok('photo required by settings', r.s === 400 && r.j.field === 'photo', r.j);
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  fd = new FormData(); fd.append('k', Bq.k); fd.append('otp', code); fd.append('pay', 'upi'); fd.append('photo', new Blob([png], { type: 'image/png' }), 'p.png');
  r = await call('POST', `/api/rider/orders/${oid}/delivered`, fd); ok('delivered with UPI and photo', r.s === 200 && r.j.earned >= 20, r.j); const earned = r.j.earned;
  r = await call('GET', `/admin/api/orders/${oid}/rider`); ok('admin: pay, UPI amount and photo', r.j.earn === earned && r.j.upi === t.total && r.j.proof === true, r.j);
  r = await fetch(B + `/admin/api/orders/${oid}/proof`, { headers: { Cookie: ck } }); ok('parcel photo opens for admin', r.status === 200 && /image/.test(r.headers.get('content-type')), r.status);
  r = await fetch(B + `/admin/api/orders/${oid}/proof`); ok('parcel photo needs admin sign in', r.status === 401 || r.status === 403, r.status);
  r = await call('GET', '/api/rider/earnings?k=' + Bq.k); ok('rider earnings today and unpaid', r.j.today.n === 1 && r.j.today.s === earned && r.j.unpaid.amount === earned && r.j.list[0].upi === t.total, r.j);
  r = await call('GET', '/api/rider/me?k=' + Bq.k); ok('UPI is not cash with the rider', r.j.cash.amount === 0 && r.j.today.earned === earned, r.j);
  r = await call('GET', '/admin/api/riders'); const RB = r.j.rows.find(x => x.id === Bq.id); ok('admin list: online, today, to pay', RB.online && RB.today === 1 && RB.unpaid === earned && RB.earnedToday === earned, RB);
  r = await call('GET', `/admin/api/riders/${Bq.id}/history`); ok('rider history', r.j.rows.length === 1 && r.j.rows[0].proof && r.j.month.s === earned, r.j);
  r = await call('POST', `/admin/api/riders/${Bq.id}/paid`); ok('rider marked paid', r.s === 200 && r.j.amount === earned, r.j);
  r = await call('POST', `/admin/api/riders/${Bq.id}/paid`); ok('not paid twice', r.s === 400, r.j);
  r = await call('GET', `/api/orders/${oid}`, undefined, tok); ok('after delivery the code and map are gone', !r.j.order.dcode && !r.j.order.rloc, r.j.order);

  /* cash limit and going offline */
  await call('PUT', '/admin/api/riders/settings', { cashLimit: 1, photo: 'optional' });
  const oid3 = await order(); await call('POST', `/admin/api/orders/${oid3}/status`, { status: 'printing' }); await call('POST', `/admin/api/orders/${oid3}/status`, { status: 'ready' });
  await wait(5000); r = await call('GET', '/admin/api/riders/live'); ok('cash limit: cash order not offered', !r.j.orders.find(o => o.id === oid3).offer, r.j.orders.find(o => o.id === oid3));
  await call('PUT', '/admin/api/riders/settings', { cashLimit: 0 });
  await call('POST', '/api/rider/online', { k: A.k, on: false }); await call('POST', '/api/rider/online', { k: Bq.k, on: false });
  await wait(5000); r = await call('GET', '/admin/api/riders/live'); ok('nobody online: order waits', r.j.orders.filter(o => [oid2, oid3].includes(o.id)).every(o => !o.offer && !o.rider), r.j.orders);
  await call('PUT', '/admin/api/riders/settings', { auto: false });
  r = await call('POST', `/admin/api/orders/${oid3}/rider`, { rider: A.id }); ok('admin can still give by hand', r.s === 200 && /^\d{4}$/.test(r.j.dcode), r.j);
  r = await call('PUT', '/admin/api/riders/settings', { auto: true, acceptSecs: 30, payBase: 25, payFreeKm: 5, payKm: 5, payUrgent: 10, photo: 'optional', upi: '', cashLimit: 3000, maxOpen: 2 }); ok('settings back', r.s === 200);
  r = await call('GET', '/rider.html'); ok('rider app page served', r.s === 200 && /Live location/.test(r.j) && /data-pick/.test(r.j));
  console.log(`delivery_app_test: ${pass}/${pass + fail} PASS`); bad.forEach(x => console.log('  ✗', x));
})();

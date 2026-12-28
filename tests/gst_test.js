// GST per product (GST 2.0 rates): rates reach the website, mixed carts are taxed line by line,
// the clothes rule (5% up to ₹2,500 a piece, 18% above), the order and bill keep each rate, and admin checks.
// Usage: ./fresh.sh && node gst_test.js
const B = 'http://localhost:3922';
let pass = 0, fail = 0; const bad = [];
const ok = (n, c, i) => { if (c) pass++; else { fail++; bad.push(n + (i !== undefined ? ' -> ' + JSON.stringify(i).slice(0, 300) : '')); } };
let ck = '';
const call = async (method, path, body, tok) => { const h = { 'X-MP-Admin': '1' }; if (ck) h.Cookie = ck; if (tok) h.Authorization = 'Bearer ' + tok; let b; if (body instanceof FormData) b = body; else if (body !== undefined) { h['Content-Type'] = 'application/json'; b = JSON.stringify(body); }
  const r = await fetch(B + path, { method, headers: h, body: b }); const sc = r.headers.get('set-cookie'); if (sc) { const m = /mpa=([^;]*)/.exec(sc); if (m) ck = 'mpa=' + m[1]; } const t = await r.text(); let j; try { j = JSON.parse(t); } catch (e) { j = t; } return { s: r.status, j }; };
const conf = async () => { const t = await (await fetch(B + '/conf.js')).text(); return JSON.parse(t.match(/MPCONF\s*=\s*(\{[\s\S]*\})\s*;?\s*$/)[1]); };
(async () => {
  global.window = {}; const CAT = require('/tmp/mpt3/public/catalog.js'); CAT.configure(await conf());
  const P = id => CAT.product(id);
  ok('photo 18%', P('pp').gst === 18); ok('ceramic mug 5%', P('mug').gst === 5); ok('wooden frame 5%', P('frame').gst === 5);
  ok('cushion 18%', P('pillow-print').gst === 18); ok('steel bottle 5%', P('bottle-smart').gst === 5); ok('calendar 18%', P('cal-wall').gst === 18);
  ok('t-shirt 5% / 18% above ₹2,500', P('ts').gst === 5 && P('ts').gstHi === 18 && P('ts').gstLim === 2500, P('ts'));
  ok('every product has a rate', CAT.P.every(p => [0, 3, 5, 18, 40].includes(p.gst)), CAT.P.filter(p => p.gst == null).map(p => p.id));
  const mix = [{ id: 'mug', qi: 0, fi: 0, n: 1 }, { id: 'pp', qi: 0, fi: 0, n: 1 }], t = CAT.totals(mix, {});
  const by = r => (t.taxes.find(x => x.rate === r) || {});
  ok('mixed cart: two rates', t.taxes.length === 2 && by(5).tax === Math.round(by(5).taxable * .05) && by(18).tax === Math.round(by(18).taxable * .18), t.taxes);
  ok('GST is the sum', t.gst === t.taxes.reduce((s, x) => s + x.tax, 0) && t.total === t.sub - t.disc - t.sdisc - t.wdisc - t.cdisc + t.gst + t.ship, t);
  ok('clothes rule', CAT.gstOf(P('ts'), 2500) === .05 && CAT.gstOf(P('ts'), 2501) === .18 && CAT.gstOf(P('mug'), 9999) === .05);
  ok('no own rate: shop rate', CAT.gstOf({}, 100) === CAT.GST);
  const inv = CAT.invoice(Object.assign({ id: 'X1', items: mix, created: Date.now(), address: { pin: '363001' } }, t));
  ok('bill: CGST and SGST for each rate', /CGST 2.5%/.test(inv) && /SGST 2.5%/.test(inv) && /CGST 9%/.test(inv) && /SGST 9%/.test(inv));
  const inv2 = CAT.invoice(Object.assign({ id: 'X2', items: mix, created: Date.now(), address: { pin: '110001', state: 'Delhi' } }, t));
  ok('bill: IGST for each rate out of Gujarat', /IGST 5%/.test(inv2) && /IGST 18%/.test(inv2) && !/CGST/.test(inv2));
  const old = CAT.invoice({ id: 'X3', items: [{ id: 'pp', qi: 0, n: 1 }], sub: 50, gst: 9, total: 59, created: Date.now(), address: { pin: '363001' } });
  ok('old orders still print', /CGST 9%/.test(old));

  /* a real order keeps the rates */
  const M = '9' + String(Date.now()).slice(-9);
  let r = await call('POST', '/api/signup', { adult: true, name: 'Gita Shah', mobile: M, password: 'secret12' }); const tok = r.j.token;
  const fd = new FormData(); fd.append('order', JSON.stringify({ items: mix, total: t.total, payMode: 'cod', delivery: 'standard', address: { label: 'Home', house: '12 Shiv Park', area: 'Wadhwan Road', pin: '363001', how: 'type' } }));
  const JPG = Buffer.concat([Buffer.from('ffd8ffe000104a464946', 'hex'), Buffer.alloc(2000, 1)]);
  fd.append('files', new Blob([JPG], { type: 'image/jpeg' }), 'a.jpg'); fd.append('files', new Blob([JPG], { type: 'image/jpeg' }), 'b.jpg');
  r = await call('POST', '/api/orders', fd, tok); ok('order placed with the right total', r.s === 200, r.j);
  const oid = r.j.order && r.j.order.id || r.j.id;
  r = await call('GET', '/api/orders', undefined, tok); const o = (r.j.orders || []).find(x => x.id === oid) || (r.j.orders || [])[0];
  ok('order saves each rate', o && Array.isArray(o.taxes) && o.taxes.length === 2 && o.gst === t.gst, o && { taxes: o.taxes, gst: o.gst });

  /* admin */
  await call('POST', '/admin/api/login', { username: 'admin', password: 'Admin1234' });
  const pr = (await call('GET', '/admin/api/products/mug')).j.product;
  const body = x => Object.assign({}, pr, { q: pr.q, about: pr.about, updated: pr.updated }, x);
  r = await call('PUT', '/admin/api/products/mug', body({ gst: 12 })); ok('old 12% slab refused', r.s === 400 && r.j.field === 'gst', r.j);
  r = await call('PUT', '/admin/api/products/mug', body({ gst: 18, gstHi: 5 })); ok('higher rate must be higher', r.s === 400 && r.j.field === 'gstHi', r.j);
  r = await call('PUT', '/admin/api/products/mug', body({ gst: 18 })); ok('admin can change the rate', r.s === 200, r.j);
  CAT.configure(await conf()); ok('website gets the new rate', CAT.product('mug').gst === 18);
  const p2 = (await call('GET', '/admin/api/products/mug')).j.product;
  r = await call('PUT', '/admin/api/products/mug', Object.assign({}, p2, { gst: '', updated: p2.updated })); ok('empty = shop rate', r.s === 200, r.j);
  CAT.configure(await conf()); ok('product without own rate uses the shop rate', CAT.product('mug').gst == null && CAT.gstOf(CAT.product('mug'), 1) === CAT.GST);
  r = await call('PUT', '/admin/api/settings/tax', { gst: 12, hsn: '4911' }); ok('shop rate: old 12% refused', r.s === 400 && r.j.field === 'gst', r.j);
  console.log(`gst_test: ${pass}/${pass + fail} PASS`); bad.forEach(b => console.log('  ✗ ' + b)); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('TEST CRASH', e); process.exit(1); });

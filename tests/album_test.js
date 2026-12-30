// Photo albums: category and products reach the website, price = size + extra sheets + cover + paper + box − ready pages,
// the server checks every choice and the Google Drive link, the order keeps the album details, and the admin can change the options.
// Usage: ./fresh.sh && node album_test.js
const B = 'http://localhost:3922';
let pass = 0, fail = 0; const bad = [];
const ok = (n, c, i) => { if (c) pass++; else { fail++; bad.push(n + (i !== undefined ? ' -> ' + JSON.stringify(i).slice(0, 300) : '')); } };
let ck = '';
const call = async (method, path, body, tok) => { const h = { 'X-MP-Admin': '1' }; if (ck) h.Cookie = ck; if (tok) h.Authorization = 'Bearer ' + tok; let b; if (body instanceof FormData) b = body; else if (body !== undefined) { h['Content-Type'] = 'application/json'; b = JSON.stringify(body); }
  const r = await fetch(B + path, { method, headers: h, body: b }); const sc = r.headers.get('set-cookie'); if (sc) { const m = /mpa=([^;]*)/.exec(sc); if (m) ck = 'mpa=' + m[1]; } const t = await r.text(); let j; try { j = JSON.parse(t); } catch (e) { j = t; } return { s: r.status, j }; };
const conf = async () => { const t = await (await fetch(B + '/conf.js')).text(); return JSON.parse(t.match(/MPCONF\s*=\s*(\{[\s\S]*\})\s*;?\s*$/)[1]); };
const JPG = Buffer.concat([Buffer.from('ffd8ffe000104a464946', 'hex'), Buffer.alloc(2000, 1)]);
(async () => {
  global.window = {}; const CAT = require('/tmp/mpt3/public/catalog.js'); const C0 = await conf(); CAT.configure(C0);
  const W = CAT.product('album-wedding');
  ok('category on the website', (C0.CATS || []).some(c => c.name === 'Photo Albums'), (C0.CATS || []).map(c => c.name));
  ok('category after Frames', C0.CATS.findIndex(c => c.name === 'Photo Albums') === C0.CATS.findIndex(c => c.name === 'Frames') + 1);
  ok('four album products', ['album-wedding', 'album-book', 'album-baby', 'album-mini'].every(id => CAT.product(id) && CAT.product(id).alb));
  ok('album options reach the website', W && W.al && W.al.min === 20 && W.al.covers.length === 3 && W.al.box === 800, W && W.al);
  ok('album GST 18% and HSN 4911', W.gst === 18 && W.hsn === '4911', [W.gst, W.hsn]);
  ok('album photos exist', (await fetch(B + '/' + W.images[0])).status === 200);
  ok('base price = size price', CAT.unit(W, 0, 0, { s: 20 }) === 4999);
  const sel = { s: 30, c: 1, pa: 2, bx: true, own: false };
  ok('price adds sheets, cover, paper, box', CAT.alPrice(W, 1, sel) === 5599 + 10 * 200 + 700 + 900 + 800, CAT.alPrice(W, 1, sel));
  ok('ready pages cost less', CAT.alPrice(W, 1, Object.assign({}, sel, { own: true })) === CAT.alPrice(W, 1, sel) - 300);
  ok('2 albums cost double', CAT.lineAmt(W, { qi: 1, n: 2, al: sel }) === 2 * CAT.alPrice(W, 1, sel));
  ok('sheet steps', CAT.alCheck(W, { s: 33 }) !== '' && CAT.alCheck(W, { s: 65 }) !== '' && CAT.alCheck(W, { s: 35 }) === '');
  ok('mini album has no box', CAT.alCheck(CAT.product('album-mini'), { s: 10, bx: true }) !== '');
  ok('text for the bill', /12×36 in · 30 sheets \(60 pages\) · Leather/.test(CAT.alText(W, 1, sel)));
  ok('business % off works on albums', CAT.lineAmt(W, { qi: 0, n: 1, al: { s: 20 } }, { pct: { 'Photo Albums': 10 } }) === Math.round(4999 * .9));

  const M = '9' + String(Date.now()).slice(-9);
  let r = await call('POST', '/api/signup', { adult: true, name: 'Priya Mehta', mobile: M, password: 'secret12' }); const tok = r.j.token;
  const addr = { label: 'Home', house: '12 Shiv Park', area: 'Wadhwan Road', pin: '363001', how: 'type' };
  const order = async (al, files, n = 1, total) => { const items = [{ id: 'album-wedding', qi: 1, n, al, txt: 'Names on cover: Ravi & Priya', files: Array.from({ length: files }, (_, i) => `p${i}.jpg`) }], t = CAT.totals(items, {}); const fd = new FormData(); fd.append('order', JSON.stringify({ items, total: total != null ? total : t.total, payMode: 'cod', delivery: 'standard', address: addr })); for (let i = 0; i < files; i++) fd.append('files', new Blob([JPG], { type: 'image/jpeg' }), `p${i}.jpg`); return call('POST', '/api/orders', fd, tok); };
  r = await order({ s: 33, c: 0, pa: 0 }, 2); ok('wrong sheets refused', r.s === 400 && /sheets/.test(r.j.error || r.j.message || ''), r.j);
  r = await order({ s: 30, c: 9, pa: 0 }, 2); ok('wrong cover refused', r.s === 400, r.j);
  r = await order({ s: 30, c: 0, pa: 0 }, 0); ok('no photos and no link refused', r.s === 400 && /Google Drive/.test(JSON.stringify(r.j)), r.j);
  r = await order({ s: 30, c: 0, pa: 0, link: 'https://evil.example.com/x' }, 0); ok('other links refused', r.s === 400, r.j);
  r = await order(sel, 2, 1, 1); ok('wrong total refused', r.s === 409, r.j);
  r = await order(Object.assign({ link: 'https://drive.google.com/drive/folders/abc123' }, sel), 0); ok('order with a Drive link', r.s === 200, r.j);
  const o1 = r.j.order || {};
  r = await order(sel, 3); ok('order with photos', r.s === 200, r.j);
  r = await call('GET', '/api/orders', undefined, tok); const o = (r.j.orders || []).find(x => x.id === o1.id) || {};
  const it = (o.items || [])[0] || {};
  ok('order keeps the album choices', it.al && it.al.s === 30 && it.al.c === 1 && it.al.bx === true && it.al.link === 'https://drive.google.com/drive/folders/abc123', it);
  ok('order line text has the details', /30 sheets/.test(it.opt || '') && /Google Drive/.test(it.opt || ''), it.opt);
  ok('amount on the order', it.amount === CAT.alPrice(W, 1, sel), it.amount);

  /* admin */
  await call('POST', '/admin/api/login', { username: 'admin', password: 'Admin1234' });
  const pr = (await call('GET', '/admin/api/products/album-book')).j.product;
  ok('admin sees album options', pr && pr.alb && pr.al && pr.al.min === 10, pr && pr.al);
  const body = x => Object.assign({}, pr, { q: pr.q, about: pr.about, updated: pr.updated }, x);
  r = await call('PUT', '/admin/api/products/album-book', body({ gst: 18 })); ok('saving other fields keeps album options', r.s === 200, r.j);
  let p2 = (await call('GET', '/admin/api/products/album-book')).j.product;
  ok('options kept', p2.al && p2.al.covers.length === 2 && p2.al.box === 400, p2.al);
  r = await call('PUT', '/admin/api/products/album-book', Object.assign({}, p2, { updated: p2.updated, albMin: 10, albMax: 50, albStep: 10, albPer: '60, 80, 100', albCovers: 'Photo hardcover\nLeather = 450\nVelvet = 600', albPapers: 'Glossy\nMatte', albBox: 0, albOwn: 100 }));
  ok('admin changes album options', r.s === 200, r.j);
  p2 = (await call('GET', '/admin/api/products/album-book')).j.product;
  ok('new options saved', p2.al.max === 50 && p2.al.covers[2][0] === 'Velvet' && p2.al.covers[2][1] === 600 && p2.al.box === 0 && p2.al.per[2] === 100, p2.al);
  r = await call('PUT', '/admin/api/products/album-book', Object.assign({}, p2, { updated: p2.updated, albPer: '60, 80' })); ok('per-sheet prices must match sizes', r.s === 400 && r.j.field === 'albPer', r.j);
  r = await call('PUT', '/admin/api/products/album-book', Object.assign({}, p2, { updated: p2.updated, albCovers: '<b>x</b>' })); ok('bad cover text refused', r.s === 400 && r.j.field === 'albCovers', r.j);
  r = await call('PUT', '/admin/api/products/album-book', Object.assign({}, p2, { updated: p2.updated, albMax: 5 })); ok('most sheets below base refused', r.s === 400, r.j);
  CAT.configure(await conf()); ok('website gets the new options', CAT.product('album-book').al.covers.length === 3);
  console.log(`album_test: ${pass}/${pass + fail} PASS`); bad.forEach(b => console.log('  ✗ ' + b)); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('TEST CRASH', e); process.exit(1); });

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
  /* design approval: PDF or pages, 2 free rounds, board stages */
  const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');
  const proof = async (oid, files) => { const fd = new FormData(); files.forEach(([b, t, n]) => fd.append('files', new Blob([b], { type: t }), n)); fd.append('note', 'Please check'); return call('POST', `/admin/api/orders/${oid}/samples`, fd); };
  let bd = (await call('GET', '/admin/api/albums')).j;
  ok('board lists album orders', bd.rows && bd.rows.length === 2 && bd.rows.every(x => x.stage === 'design'), bd);
  ok('board shows Drive link and photos', bd.rows.some(x => x.albums[0].link) && bd.rows.some(x => x.photos === 3 && x.bytes > 0), bd.rows);
  r = await proof(o1.id, [[PDF, 'application/pdf', 'design.pdf']]); ok('album design PDF uploaded', r.s === 200 && /\.pdf$/.test(r.j.files[0]), r.j);
  const tk = r.j.url.split('/s/')[1];
  let pg = await (await fetch(B + '/s/' + tk)).text();
  ok('customer page: PDF button and free changes', /Open the album design \(PDF\)/.test(pg) && /Free changes left: 2 of 2/.test(pg), pg.slice(0, 200));
  const pf = await fetch(B + '/s/' + tk + '/1'); ok('PDF opens in the browser', pf.status === 200 && /pdf/.test(pf.headers.get('content-type')) && /inline/.test(pf.headers.get('content-disposition') || ''));
  const answer = (t, decision, reply) => fetch(B + '/s/' + t, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ decision, reply: reply || '' }) }).then(x => x.text());
  pg = await answer(tk, 'changes', 'Page 8: bigger family photo'); ok('change round 1', /new sample/.test(pg));
  bd = (await call('GET', '/admin/api/albums')).j; ok('board: changes asked', bd.rows.find(x => x.id === o1.id).stage === 'changes' && bd.rows.find(x => x.id === o1.id).rounds === 1);
  const pages = Array.from({ length: 6 }, (_, i) => [JPG, 'image/jpeg', `page${i}.jpg`]);
  r = await proof(o1.id, pages); ok('6 album pages uploaded', r.s === 200 && r.j.files.length === 6, r.j);
  let tk2 = r.j.url.split('/s/')[1];
  bd = (await call('GET', '/admin/api/albums')).j; ok('board: waiting for customer', bd.rows.find(x => x.id === o1.id).stage === 'waiting');
  pg = await (await fetch(B + '/s/' + tk2)).text(); ok('1 free change left', /Free changes left: 1 of 2/.test(pg));
  await answer(tk2, 'changes', 'Page 2: name spelling Priya');
  r = await proof(o1.id, pages.slice(0, 2)); const tk3 = r.j.url.split('/s/')[1];
  pg = await (await fetch(B + '/s/' + tk3)).text(); ok('after 2 rounds: no more free changes', /free rounds of changes are used/.test(pg) && !/name="decision" value="changes"/.test(pg));
  pg = await answer(tk3, 'changes', 'one more change'); r = (await call('GET', `/admin/api/orders/${o1.id}/samples`)).j;
  ok('third change refused', r.rows[0].status === 'sent', r.rows[0]);
  pg = await answer(tk3, 'approved'); ok('customer approves', /print it now/.test(pg));
  bd = (await call('GET', '/admin/api/albums')).j; ok('board: approved, print', bd.rows.find(x => x.id === o1.id).stage === 'print');
  r = await proof(o1.id, [[Buffer.from('hello'), 'text/plain', 'x.txt']]); ok('other files refused', r.s === 400, r.j);
  /* a normal order still takes only pictures, up to 4 */
  const t2 = CAT.totals([{ id: 'mug', qi: 0, n: 1 }], {}), fd2 = new FormData(); fd2.append('order', JSON.stringify({ items: [{ id: 'mug', qi: 0, n: 1, files: ['m.jpg'] }], total: t2.total, payMode: 'cod', delivery: 'standard', address: addr })); fd2.append('files', new Blob([JPG], { type: 'image/jpeg' }), 'm.jpg');
  r = await call('POST', '/api/orders', fd2, tok); const mo = r.j.order.id;
  r = await proof(mo, [[PDF, 'application/pdf', 'a.pdf']]); ok('normal order: PDF refused', r.s === 400, r.j);
  r = await proof(mo, Array.from({ length: 5 }, (_, i) => [JPG, 'image/jpeg', `s${i}.jpg`])); ok('normal order: up to 4 pictures', r.s === 400, r.j);
  r = await proof(mo, [[JPG, 'image/jpeg', 's.jpg']]); ok('normal order sample still works', r.s === 200, r.j);
  bd = (await call('GET', '/admin/api/albums')).j; ok('normal order not on the album board', !bd.rows.some(x => x.id === mo));
  await new Promise(z => setTimeout(z, 500)); ok('temporary upload files removed', require('fs').readdirSync(require('os').tmpdir()).filter(f => /^[0-9a-f]{32}$/.test(f)).length === 0);
  /* price Excel: album extras can be changed in the "Album options" sheet */
  { const ExcelJS = require('/tmp/mpt3/node_modules/exceljs'); const xr = await fetch(B + '/admin/api/products/prices.xlsx', { headers: { 'X-MP-Admin': '1', Cookie: ck } }); const wb = new ExcelJS.Workbook(); await wb.xlsx.load(Buffer.from(await xr.arrayBuffer()));
    const aw = wb.getWorksheet('Album options'); ok('price Excel has an Album options sheet', !!aw && aw.rowCount > 20, aw && aw.rowCount);
    let cov, box, per; aw.eachRow((r, n) => { if (r.getCell(1).value === 'album-wedding' && r.getCell(3).value === 'Cover' && r.getCell(4).value === 2) cov = r; if (r.getCell(1).value === 'album-wedding' && r.getCell(3).value === 'Gift box and bag') box = r; if (r.getCell(1).value === 'album-wedding' && r.getCell(3).value === 'Extra sheet price' && r.getCell(4).value === 3) per = r; });
    ok('rows for cover, box and each size', cov && box && per && per.getCell(5).value === '12×24 in', [!!cov, !!box, per && per.getCell(5).value]);
    cov.getCell(5).value = 'Royal leather'; cov.getCell(6).value = 950; box.getCell(6).value = 999; per.getCell(6).value = 175;
    const up = async apply => { const fd = new FormData(); fd.append('file', new Blob([await wb.xlsx.writeBuffer()]), 'prices.xlsx'); return call('POST', '/admin/api/products/prices-import' + (apply ? '?apply=1' : ''), fd); };
    let x = await up(false); ok('preview lists the album changes', x.s === 200 && x.j.changes.filter(c => c.sheet === 'Album options').length === 4 && !x.j.errors.length, x.j);
    x = await up(true); ok('album changes saved from Excel', x.s === 200 && x.j.applied === 4, x.j);
    const w2 = (await call('GET', '/admin/api/products/album-wedding')).j.product.al;
    ok('new album values', w2.covers[1][0] === 'Royal leather' && w2.covers[1][1] === 950 && w2.box === 999 && w2.per[2] === 175 && w2.per[0] === 180, w2);
    box.getCell(6).value = 'abc'; x = await up(false); ok('bad album price shows a mistake', x.j.errors.some(e => e.sheet === 'Album options'), x.j); }
  CAT.configure(await conf()); ok('website gets the new options', CAT.product('album-book').al.covers.length === 3);
  console.log(`album_test: ${pass}/${pass + fail} PASS`); bad.forEach(b => console.log('  ✗ ' + b)); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('TEST CRASH', e); process.exit(1); });

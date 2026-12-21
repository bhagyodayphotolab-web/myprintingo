// Samples to the customer on WhatsApp: upload, WhatsApp link to the right number, customer page, approve / changes,
// admin bell, access rules. Usage: node samples_test.js (server from fresh.sh seed)
const B = 'http://localhost:3922', fs = require('fs');
let pass = 0, fail = 0; const bad = []; const ok = (n, c, i) => { if (c) pass++; else { fail++; bad.push(n + (i !== undefined ? ' -> ' + JSON.stringify(i).slice(0, 300) : '')); } };
function admin() { let ck = ''; const call = async (method, p, body, raw) => { const h = { 'X-MP-Admin': '1' }; if (ck) h.Cookie = ck; if (body && !raw) h['Content-Type'] = 'application/json'; const r = await fetch(B + p, { method, headers: h, body: raw ? body : body ? JSON.stringify(body) : undefined }); const sc = r.headers.get('set-cookie'); if (sc) { const m = /mpa=([^;]*)/.exec(sc); if (m) ck = 'mpa=' + m[1]; } const t = await r.text(); let j; try { j = JSON.parse(t); } catch (e) { j = { _t: t }; } return { s: r.status, j, t }; }; return { call, get: p => call('GET', '/admin/api' + p), post: (p, b) => call('POST', '/admin/api' + p, b || {}) }; }
const png = fs.readFileSync('/tmp/mpt3/public/img/brand/icon-192.png');
(async () => {
  const A = admin(); await A.call('POST', '/admin/api/login', { username: 'admin', password: 'Admin1234' });
  const o = (await A.get('/orders?status=confirmed&per=5')).j.rows[0];
  const up = async (files, note) => { const fd = new FormData(); files.forEach((b, i) => fd.append('files', new Blob([b]), 'f' + i + '.png')); if (note) fd.append('note', note); return A.call('POST', `/admin/api/orders/${o.id}/samples`, fd, true); };
  let r = await up([]); ok('no picture refused', r.s === 400 && r.j.field === 'files', r.j);
  r = await up([Buffer.from('not an image at all')]); ok('non-picture refused', r.s === 400, r.j);
  r = await up([png, png], 'Please check the name'); ok('sample uploaded', r.s === 200 && r.j.files.length === 2 && /\/s\//.test(r.j.url), r.j);
  const sm = r.j;
  ok('WhatsApp link goes to the customer number with the link', sm.wa.startsWith('https://wa.me/91' + o.mobile) && decodeURIComponent(sm.wa).includes(sm.url) && decodeURIComponent(sm.wa).includes(o.id), sm.wa);
  const tok = sm.url.split('/s/')[1];
  let p = await fetch(B + '/s/' + tok); let t = await p.text(); ok('customer page shows sample and buttons', p.status === 200 && t.includes(o.id) && t.includes('Approve') && t.includes('Ask for changes') && t.includes('Please check the name'), t.slice(0, 100));
  p = await fetch(B + '/s/' + tok + '/1'); ok('picture loads by link', p.status === 200 && (await p.arrayBuffer()).byteLength === png.length, p.status);
  p = await fetch(B + '/s/' + tok + '/9'); ok('wrong picture number 404', p.status === 404, p.status);
  p = await fetch(B + '/s/wrongtoken_wrongtoken_wrongtoken'); ok('wrong link refused', p.status === 404, p.status);
  const post = (d, reply) => fetch(B + '/s/' + tok, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ decision: d, reply: reply || '' }) }).then(async x => ({ s: x.status, t: await x.text() }));
  r = await post('changes', ''); ok('changes need text', r.t.includes('Please write what to change'), r.t.slice(-300));
  r = await post('changes', 'Make the name bigger'); ok('customer asks changes', r.t.includes('We will send you a new sample'), '');
  r = await A.get('/notifications'); ok('admin bell shows the change request', r.j.items.some(n => n.key === 'samplech'), r.j.items.map(n => n.key));
  r = await A.get(`/orders/${o.id}/samples`); ok('order page shows reply', r.j.rows[0].status === 'changes' && r.j.rows[0].reply === 'Make the name bigger' && r.j.rows[0].opened_at, r.j.rows[0]);
  r = await A.get('/notifications'); ok('seen after opening the order', !r.j.items.some(n => n.key === 'samplech'), r.j.items.map(n => n.key));
  r = await post('approved'); ok('customer approves', r.t.includes('We will print it now'), '');
  r = await A.get(`/orders/${o.id}/work`); ok('order history has customer answers', r.j.history.some(h => /APPROVED sample/.test(h.summary)) && r.j.history.some(h => /CHANGES/.test(h.summary)), r.j.history.map(h => h.summary));
  // access: support (no photos) cannot
  const roles = (await A.get('/roles')).j.rows; const cs = await A.post('/staff', { name: 'Sup Port', username: 'helpdesk', password: 'Supp2026a', role_id: roles.find(x => x.name === 'Customer Support').id }); ok('support staff added', cs.s === 200, cs.j);
  const S = admin(); await S.call('POST', '/admin/api/login', { username: 'helpdesk', password: 'Supp2026a' }); await S.post('/me/password', { current: 'Supp2026a', next: 'Supp2026ab', confirm: 'Supp2026ab' }); await S.call('POST', '/admin/api/login', { username: 'helpdesk', password: 'Supp2026ab' });
  r = await S.get(`/orders/${o.id}/samples`); ok('role without photo access blocked', r.s === 403, r.j);
  console.log(`samples_test: ${pass}/${pass + fail} PASS`); bad.forEach(b => console.log('  ✗ ' + b)); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('TEST CRASH', e); process.exit(1); });

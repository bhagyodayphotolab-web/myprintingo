// test data only (not shipped): customers and orders spread over 30 days
const C = require('./public/catalog.js'); const B = 'http://localhost:3922';
const Database = require('better-sqlite3');
const names = [['Ravi Patel','9876543210'],['Meena Shah','9898123456'],['Kiran Rathod','9712345678'],['Asha Parmar','9825011122'],['Nilesh Dave','9427012345'],['Pooja Joshi','9909123123'],['Harsh Trivedi','8401234567'],['Divya Mehta','7600123456']];
const plans = [[{id:'pp',qi:0,n:2}],[{id:'prt',qi:3,fi:1,n:1}],[{id:'mug',qi:1,n:1}],[{id:'ts',qi:1,n:1}],[{id:'frame',qi:1,n:1}],[{id:'shr',qi:1,n:1}],[{id:'visa',qi:0,n:1}],[{id:'acrylic',qi:1,n:1}],[{id:'flex',qi:2,n:1}],[{id:'pp',qi:3,n:1},{id:'prt',qi:0,fi:0,n:6}]];
const addr = { label:'Home', house:'12 Shiv Park', area:'Wadhwan Road', pin:'363001', how:'map', lat:22.7262, lng:71.6470 };
(async () => {
  { const t = await (await fetch(B + '/conf.js')).text(); C.configure(JSON.parse(t.slice(t.indexOf('=') + 1).replace(/;\s*$/, ''))); }
  const toks = [];
  for (const [n, m] of names) { const r = await (await fetch(B + '/api/signup', { method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify({ adult:true, name:n, mobile:m, password:'secret123' }) })).json(); toks.push([r.token, m]); }
  const ids = [];
  for (let k = 0; k < 34; k++) {
    const [t] = toks[k % toks.length], items = plans[k % plans.length], pickup = k % 5 === 0;
    const o = { items, total: C.totals(items, { pickup }).total, payMode: 'cod', delivery: pickup ? 'pickup' : (k % 7 === 0 && items.every(i => ['pp','shr'].includes(i.id)) ? 'urgent' : 'standard'), address: pickup ? null : addr };
    if (o.delivery === 'urgent') { const h = new Date().getHours(); if (h < 10 || h > 19) o.delivery = 'standard'; }
    const fd = new FormData(); fd.append('order', JSON.stringify(o));
    if (k % 3 === 0) fd.append('files', new Blob([Buffer.concat([Buffer.from('ffd8ffe0','hex'), Buffer.alloc(5000,1)])], { type:'image/jpeg' }), '0__photo.jpg');
    const r = await (await fetch(B + '/api/orders', { method:'POST', headers:{ authorization:'Bearer ' + t }, body: fd })).json();
    if (!r.order) { console.log('fail', r); continue; } ids.push(r.order.id);
  }
  const db = new Database('data/myprinting.db'), now = Date.now();
  const st = ['delivered','delivered','delivered','delivered','printing','ready','out','confirmed','cancelled','delivered'];
  ids.forEach((id, i) => { const days = (i * 0.9) % 29, t = now - days * 864e5 - (i % 5) * 3600e3, s = i < 4 ? 'confirmed' : st[i % st.length];
    const h = [{ s:'placed', t }, { s:'confirmed', t }]; ['printing','ready','out','delivered'].slice(0, Math.max(0, ['confirmed','printing','ready','out','delivered'].indexOf(s))).forEach((x, j) => h.push({ s:x, t: t + (j + 1) * 3600e3 })); if (s === 'cancelled') h.push({ s:'cancelled', t: t + 3600e3 });
    db.prepare('UPDATE orders SET created=?, status=?, history=? WHERE id=?').run(t, s, JSON.stringify(h), id); });
  names.forEach(([n, m], i) => db.prepare('UPDATE users SET created=? WHERE mobile=?').run(now - (i * 3.7) * 864e5, m));
  db.prepare('UPDATE products SET stock=4 WHERE id=?').run('mug'); db.prepare('UPDATE products SET stock=0 WHERE id=?').run('cap');
  await fetch(B + '/api/quote', { method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify({ name:'Shree School', mobile:'9825099887', product:'ts', qty:300, note:'School day t-shirts, sizes S to L' }) });
  console.log('orders', ids.length);
})();

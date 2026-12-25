// Plain HTML policy pages and price list (needed by Razorpay website checks). Usage: node publicpages_test.js
const B = 'http://localhost:3922'; let pass = 0, fail = 0; const bad = [];
const ok = (n, c, i) => { if (c) pass++; else { fail++; bad.push(n + (i !== undefined ? ' -> ' + String(i).slice(0, 200) : '')); } };
(async () => {
  for (const s of ['about-us', 'contact-us', 'pricing', 'terms', 'privacy', 'refund-policy', 'shipping-policy', 'grievance']) { const r = await fetch(B + '/' + s); const t = await r.text(); ok(s + ' opens', r.status === 200 && /<h1>/.test(t) && !/<h2>[^<]*\n/.test(t), r.status); }
  ok('unknown page 404', (await fetch(B + '/no-such-page')).status === 404);
  const pr = await (await fetch(B + '/pricing')).text(); ok('price list has rupee prices', (pr.match(/₹\d/g) || []).length > 50);
  let r = await fetch(B + '/admin/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-MP-Admin': '1' }, body: JSON.stringify({ username: 'admin', password: 'Admin1234' }) });
  const h = { Cookie: 'mpa=' + /mpa=([^;]*)/.exec(r.headers.get('set-cookie'))[1], 'X-MP-Admin': '1', 'Content-Type': 'application/json' };
  ok('no owner alert (owner name is filled)', !JSON.stringify(await (await fetch(B + '/admin/api/notifications', { headers: h })).json()).includes('"owner"'));
  const st = (await (await fetch(B + '/admin/api/settings', { headers: h })).json()).settings.site;
  r = await fetch(B + '/admin/api/settings/site', { method: 'PUT', headers: h, body: JSON.stringify(Object.assign({}, st, { owner: 'Test Owner', grievanceName: 'Griev Officer', grievanceEmail: 'care@myprintingo.com' })) }); ok('save owner', r.status === 200);
  for (const s of ['contact-us', 'terms', 'privacy', 'grievance']) { const t = await (await fetch(B + '/' + s)).text(); ok(s + ' has no [placeholders]', !/\[[a-zA-Z ,]+\]/.test(t), (t.match(/\[[a-zA-Z ,]+\]/g) || []).join(' ')); }
  console.log(`publicpages_test: ${pass}/${pass + fail} PASS`); bad.forEach(b => console.log('  ✗ ' + b)); process.exit(fail ? 1 : 0);
})();

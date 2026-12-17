// Price-update folder: drop prices.xlsx next to server.js, prices change on the website. Usage: node price_folder_test.js
const B = 'http://localhost:3922', fs = require('fs'), ExcelJS = require('/home/claude/myprinting-server/node_modules/exceljs');
let pass = 0, fail = 0; const bad = []; const ok = (n, c, i) => { if (c) pass++; else { fail++; bad.push(n + (i !== undefined ? ' -> ' + JSON.stringify(i).slice(0, 300) : '')); } };
const conf = async () => JSON.parse((await (await fetch(B + '/conf.js')).text()).replace(/^window\.MPCONF=/, '').replace(/;$/, ''));
const wait = async (f, ms) => { const t = Date.now(); while (Date.now() - t < ms) { if (f()) return true; await new Promise(r => setTimeout(r, 2000)); } return false; };
(async () => {
  const r = await fetch(B + '/admin/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-MP-Admin': '1' }, body: JSON.stringify({ username: 'admin', password: 'Admin1234' }) });
  const ck = 'mpa=' + /mpa=([^;]*)/.exec(r.headers.get('set-cookie'))[1];
  const x = await fetch(B + '/admin/api/products/prices.xlsx', { headers: { Cookie: ck, 'X-MP-Admin': '1' } }); const buf = Buffer.from(await x.arrayBuffer()); ok('price list downloaded', buf.slice(0, 2).toString() === 'PK');
  const wb = new ExcelJS.Workbook(); await wb.xlsx.load(buf); const ws = wb.getWorksheet('Prices'); let id, old;
  ws.eachRow((row, rn) => { if (rn === 2) { id = row.getCell(1).value; old = row.getCell(7).value; row.getCell(7).value = old + 11; } });
  const dir = '/tmp/mpt3/price-update'; fs.mkdirSync(dir, { recursive: true }); try { fs.unlinkSync(dir + '/RESULT.txt'); } catch (e) { }
  await wb.xlsx.writeFile(dir + '/prices.xlsx'); fs.utimesSync(dir + '/prices.xlsx', new Date(Date.now() - 10000), new Date(Date.now() - 10000));
  const got = await wait(() => fs.existsSync(dir + '/RESULT.txt'), 80000); ok('result written', got);
  const res = got ? fs.readFileSync(dir + '/RESULT.txt', 'utf8') : ''; ok('result says done', /DONE: 1 change/.test(res), res);
  const c = await conf(); const p = (c.P || []).find(p => p.id === id); ok('website price changed', p && p.q[0][1] === old + 11, p && p.q[0]);
  ok('file moved to done', !fs.existsSync(dir + '/prices.xlsx') && fs.readdirSync(dir + '/done').length >= 1);
  ws.getRow(2).getCell(7).value = 'abc'; await wb.xlsx.writeFile(dir + '/prices.xlsx'); fs.utimesSync(dir + '/prices.xlsx', new Date(Date.now() - 10000), new Date(Date.now() - 10000)); fs.unlinkSync(dir + '/RESULT.txt');
  const got2 = await wait(() => fs.existsSync(dir + '/RESULT.txt'), 80000); const r2 = got2 ? fs.readFileSync(dir + '/RESULT.txt', 'utf8') : ''; ok('mistake reported, nothing changed', /NOTHING WAS CHANGED/.test(r2), r2);
  const a = await (await fetch(B + '/admin/api/audit', { headers: { Cookie: ck, 'X-MP-Admin': '1' } })).json(); ok('activity log entry', JSON.stringify(a).includes('Price-update folder'), Object.keys(a));
  console.log(`price_folder_test: ${pass}/${pass + fail} PASS`); bad.forEach(b => console.log('  ✗ ' + b)); process.exit(fail ? 1 : 0);
})();

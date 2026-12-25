/* Marketing › Birthday wishes: automatic WhatsApp wish with a personal coupon, sent only to adults who agreed. */
route('/birthday', 'marketing.view', async v => {
  const d = await api('GET', '/birthday'), S = d.settings, cE = can('marketing', 'edit');
  const hours = Array.from({ length: 16 }, (_, i) => i + 6).map(h => [h, (h % 12 || 12) + (h < 12 ? ':00 am' : ':00 pm')]);
  const G = [
    ['Wishes', 'Sent by themselves every day, once a year to each person.', [
      { k: 'on', label: 'Send birthday wishes on WhatsApp by themselves', type: 'toggle', full: true, hint: 'Only to customers aged 18+ who ticked “Send me birthday wishes and offers on WhatsApp”. Customers can stop it any time in Account › Privacy and my data.' },
      { k: 'hour', label: 'Send at (Indian time)', type: 'select', opts: hours },
      { k: 'template', label: 'WhatsApp template ID (customers)', ph: '123456', maxl: 12, hint: 'A <b>Marketing</b> template approved in Fast2SMS › WhatsApp. The same phone number ID as for sign-in codes is used.' },
      { k: 'vars', label: 'Template values, in order, with |', ph: '{name}|{pct}|{code}|{days}', maxl: 120, hint: 'You can use {name} {pct} {code} {days} {min}.' }]],
    ['Birthday coupon', 'Each customer gets their own one-time code. It works only when they sign in with their own number.', [
      { k: 'pct', label: 'Discount (%)', type: 'number', min: 1, max: 90 },
      { k: 'days', label: 'Valid for (days)', type: 'number', min: 1, max: 60 },
      { k: 'min', label: 'Minimum order (₹, before GST)', type: 'number', min: 0, max: 100000, hint: '0 = any order' },
      { k: 'max', label: 'Most discount (₹)', type: 'number', min: 0, max: 100000, hint: '0 = no cap' }]],
    ['Riders', 'A greeting only, no coupon, to riders who agreed in the rider app.', [
      { k: 'riders', label: 'Also wish riders', type: 'toggle', full: true },
      { k: 'riderTemplate', label: 'WhatsApp template ID (riders)', ph: '123457', maxl: 12, hint: 'Empty = riders are not wished.' },
      { k: 'riderVars', label: 'Template values (riders)', ph: '{name}', maxl: 120 }]]];
  const ALL = G.flatMap(x => x[2]).map(f => Object.assign({}, f, { dis: !cE }));
  const when = t => new Date(t).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  v.innerHTML = frame([['Marketing'], ['Birthday wishes']], 'Birthday wishes', 'A WhatsApp wish with a gift coupon on the customer’s birthday.', cE ? '<button class="b p" id="bdSave">Save</button>' : '') + `
  <div class="card" style="margin-bottom:14px"><div class="bd" style="display:flex;gap:26px;flex-wrap:wrap">
    <span><b style="font-size:22px">${num(d.agreed)}</b> <span class="mut">customers agreed</span></span>
    <span><b style="font-size:22px">${num(d.month)}</b> <span class="mut">birthdays this month</span></span>
    <span><b style="font-size:22px">${num(d.today.length)}</b> <span class="mut">today</span></span>
    <span><b style="font-size:22px">${num(d.used)}</b> <span class="mut">birthday coupons used</span></span>
    <span>${S.on ? badge('On', 'ok') : badge('Off', 'plain')}${d.smsKey ? '' : ' ' + badge('Fast2SMS key missing', 'bad')}</span></div></div>
  <div class="alert" style="margin-bottom:14px">${ic('alert')}<span>By law (DPDP Act 2023) and WhatsApp rules, offers go only to people who said yes. Children under 18 cannot make an account, so they never get offers. Meta charges a small fee for each marketing message.</span></div>
  <form id="bdf" novalidate><div id="bderr"></div>${G.map(([t, h, F]) => `<div class="card" style="margin-bottom:14px"><div class="hd"><b>${esc(t)}</b><span class="small mut">${esc(h)}</span></div><div class="bd grid2">${F.map(f => fieldHTML(Object.assign({}, f, { dis: !cE }), S[f.k])).join('')}</div></div>`).join('')}</form>
  <div class="card" style="margin-bottom:14px"><div class="hd"><b>Today</b><span class="small mut">Who gets a wish today</span>${cE && S.on && d.today.some(p => !p.sent) ? '<button class="b s" id="bdRun" style="margin-left:auto">Send now</button>' : ''}</div><div class="bd">${d.today.length ? `<div class="tw"><table class="t"><thead><tr><th>Name</th><th>Mobile</th><th>Who</th><th>Status</th></tr></thead><tbody>${d.today.map(p => `<tr><td>${esc(p.name || '')}</td><td>${esc(p.mobile)}</td><td>${p.who === 'rider' ? 'Rider' : 'Customer'}</td><td>${p.sent ? badge('Sent', 'ok') : badge('Waiting', 'plain')}</td></tr>`).join('')}</tbody></table></div>` : '<p class="mut">No birthdays today.</p>'}</div></div>
  ${cE ? `<div class="card" style="margin-bottom:14px"><div class="hd"><b>Send a test</b><span class="small mut">Sends the wish with a real one-time coupon to this number (save first)</span></div><div class="bd grid2" id="bdt">
    ${fieldHTML({ k: 'tname', label: 'Name in the message', def: 'Ravi', maxl: 40 })}${fieldHTML({ k: 'mobile', label: 'Mobile', type: 'tel', maxl: 10, ph: '98xxxxxxxx' })}
    <div class="full"><button class="b" id="bdTest">Send test</button></div></div></div>` : ''}
  <div class="card"><div class="hd"><b>Last messages</b></div><div class="bd">${d.log.length ? `<div class="tw"><table class="t"><thead><tr><th>When</th><th>Name</th><th>Mobile</th><th>Coupon</th><th>Result</th></tr></thead><tbody>${d.log.map(l => `<tr><td class="nw">${when(l.t)}${l.kind === 'test' ? ' ' + badge('Test', 'plain') : ''}</td><td>${esc(l.name || '')}</td><td>${esc(l.mobile)}</td><td>${esc(l.code || '—')}</td><td>${l.ok ? badge('Sent', 'ok') : badge('Failed', 'bad') + `<div class="small mut">${esc(l.error || '')}</div>`}</td></tr>`).join('')}</tbody></table></div>` : '<p class="mut">No messages yet.</p>'}</div></div>`;
  if (!cE) return;
  $('#bdSave').onclick = async () => { const f = $('#bdf'); if (!checkForm(f, ALL)) return; const done = busy($('#bdSave')); try { await api('PUT', '/birthday', readForm(f, ALL)); App.dirty = false; toast('Birthday wishes saved.', 'ok'); router(); } catch (x) { showErr(f, x, $('#bderr')); } finally { done(); } };
  if ($('#bdRun')) $('#bdRun').onclick = async () => { if (!(await confirmBox('Send today\u2019s wishes now?', 'Everyone in the Today list who is still waiting gets the WhatsApp wish now, instead of at the set time.', 'Send now'))) return; const done = busy($('#bdRun')); try { const r = await api('POST', '/birthday/run', {}); toast(`${r.sent} wish${r.sent === 1 ? '' : 'es'} sent.`, 'ok'); router(); } catch (x) { toast(x.message, 'err'); } finally { done(); } };
  $('#bdTest').onclick = async () => { const box = $('#bdt'); const done = busy($('#bdTest')); try { const r = await api('POST', '/birthday/test', { name: $('#f_tname').value, mobile: $('#f_mobile').value }); toast(`Test sent. Coupon ${r.code}.`, 'ok'); router(); } catch (x) { if (x.field === 'template') x.field = null; showErr(box, x, null); } finally { done(); } };
});

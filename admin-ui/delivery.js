/* Own delivery riders in the admin panel: rider list (online, cash, earnings, links), live map,
   delivery app settings (automatic offers, rider pay, tracking, parcel photo, UPI) and each rider's deliveries. */

const dTabs = cur => `<div class="tabs" role="tablist" style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:14px">${[['#/riders', 'Riders'], ['#/riders/applications', 'Applications'], ['#/riders/map', 'Live map'], ['#/riders/settings', 'Delivery app settings']].map(([h, l]) => `<a class="b s${h === cur ? ' p' : ''}" href="${h}" ${h === cur ? 'aria-current="page"' : ''}>${l}</a>`).join('')}</div>`;
const leafletA = (() => { let P = null; return () => P || (P = new Promise((ok, no) => { const c = document.createElement('link'); c.rel = 'stylesheet'; c.href = 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css'; document.head.appendChild(c); const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js'; s.onload = () => ok(window.L); s.onerror = () => { P = null; no(new Error('The map could not load. Check the internet.')); }; document.head.appendChild(s); })); })();

/* ---------- riders list ---------- */
route('/riders', 'orders.view', async v => {
  const d = await api('GET', '/riders'), cM = can('orders', 'manage'), full = l => location.origin + l;
  const on = d.rows.filter(r => r.online).length;
  v.innerHTML = frame([['Sales'], ['Delivery riders']], 'Delivery riders', 'Your own delivery people and their phone app. ' + (d.auto ? 'Orders go by themselves to the nearest online rider (you can still give an order by hand from the order page).' : 'Automatic offers are off: give each order to a rider from the order page.'), cM ? `<button class="b p" id="rdAdd">${ic('plus')} Add rider</button>` : '') + dTabs('#/riders') + `
  <div class="card" style="margin-bottom:14px"><div class="bd" style="display:flex;gap:22px;flex-wrap:wrap"><span><b style="font-size:22px">${on}</b> <span class="mut">online now</span></span><span><b style="font-size:22px">${num(d.rows.reduce((s, r) => s + r.today, 0))}</b> <span class="mut">delivered today</span></span><span><b style="font-size:22px">₹${num(d.rows.reduce((s, r) => s + r.cash, 0))}</b> <span class="mut">cash with riders</span></span><span><b style="font-size:22px">₹${num(d.rows.reduce((s, r) => s + r.unpaid, 0))}</b> <span class="mut">to pay riders</span></span></div></div>
  <div class="card">${d.rows.length ? `<div class="tw"><table class="t"><thead><tr><th>Rider</th><th>Status</th><th class="right">Open</th><th class="right">Today</th><th class="right">Cash with rider</th><th class="right">To pay rider</th><th></th></tr></thead><tbody>${d.rows.map(r => `<tr>
   <td><b>${esc(r.name)}</b>${r.active ? '' : ' ' + badge('Off', 'plain')}<div class="small mut">${esc(r.mobile)}${r.vehicle ? ' · ' + esc(r.vehicle) : ''}</div></td>
   <td>${r.online ? badge('Online', 'ok') : badge('Offline', 'plain')}<div class="small mut">${r.loc ? `<a href="https://www.google.com/maps/search/?api=1&query=${r.loc.lat},${r.loc.lng}" target="_blank" rel="noopener">location</a> ${ago(r.loc.t)}` : 'no location yet'}${r.notify ? '' : ' · <span title="The rider has not allowed notifications on the phone">no notifications</span>'}</div></td>
   <td class="right">${num(r.open)}</td><td class="right">${num(r.today)}<div class="small mut">₹${num(r.earnedToday)}</div></td>
   <td class="right">${r.cash ? `<b>₹${num(r.cash)}</b>${cM ? `<div><button class="b s" data-rcash="${r.id}" data-amt="${r.cash}">Cash received</button></div>` : ''}` : '—'}</td>
   <td class="right">${r.unpaid ? `<b>₹${num(r.unpaid)}</b>${cM ? `<div><button class="b s" data-rpay="${r.id}" data-amt="${r.unpaid}">Mark paid</button></div>` : ''}` : '—'}</td>
   <td class="right nw"><a class="b s" href="#/riders/${r.id}">Deliveries</a> <a class="b s" href="https://wa.me/91${esc(r.mobile)}?text=${encodeURIComponent('Your MYPRINTINGO rider app: ' + full(r.link) + '\nOpen it, tap "Add to home screen", then go online.')}" target="_blank" rel="noopener">Send app link</a> <button class="b s" data-rcp="${esc(r.link)}">Copy link</button>${cM ? ` <button class="b s" data-rde="${r.id}">Edit</button> <button class="b s" data-rnl="${r.id}">New link</button>` : ''}</td></tr>`).join('')}</tbody></table></div>` : `<div class="bd"><p class="mut">No riders yet. Add a rider, then send them the app link on WhatsApp.</p></div>`}</div>
  <p class="small mut">Sample of the rider app: <a href="/rider.html?demo" target="_blank" rel="noopener">open the sample</a> (no real orders).</p>`;
  const box = r => { const F = [{ k: 'name', label: 'Rider name', req: true, maxl: 60, def: r ? r.name : '' }, { k: 'mobile', label: 'Mobile', type: 'tel', req: true, maxl: 15, def: r ? r.mobile : '' }, { k: 'vehicle', label: 'Vehicle', maxl: 40, def: r ? r.vehicle : '', ph: 'Activa GJ13 AB 1234' }, { k: 'area', label: 'Area', maxl: 80, def: r ? r.area : '' }, { k: 'note', label: 'Note', maxl: 200, def: r ? r.note : '', full: true }, { k: 'active', label: 'Rider is working', type: 'toggle', def: r ? r.active : true }];
    modal(r ? `Edit ${r.name}` : 'Add rider', `<form id="rdf" class="grid2" novalidate><div id="rderr" class="full"></div>${F.map(f => fieldHTML(f)).join('')}</form>`, '<button class="b" data-mx>Cancel</button><button class="b p" id="rdGo">Save</button>');
    $('#rdGo').onclick = async () => { const f = $('#rdf'); if (!checkForm(f, F)) return; const done = busy($('#rdGo')); try { await api(r ? 'PUT' : 'POST', r ? '/riders/' + r.id : '/riders', readForm(f, F)); closeModal(); toast(r ? 'Rider saved.' : 'Rider added. Send them the app link on WhatsApp.', 'ok'); router(); } catch (x) { done(); showErr(f, x, $('#rderr')); } }; };
  if (cM) $('#rdAdd').onclick = () => box(null);
  v.querySelectorAll('[data-rde]').forEach(x => x.onclick = () => box(d.rows.find(r => r.id === +x.dataset.rde)));
  v.querySelectorAll('[data-rcp]').forEach(x => x.onclick = async () => { try { await navigator.clipboard.writeText(full(x.dataset.rcp)); toast('Rider link copied.', 'ok'); } catch (e) { prompt('Rider link:', full(x.dataset.rcp)); } });
  v.querySelectorAll('[data-rcash]').forEach(x => x.onclick = async () => { if (!(await confirmBox('Cash received?', `Did you receive ₹${num(x.dataset.amt)} cash from this rider?`, 'Yes, received'))) return; try { const r = await api('POST', '/riders/' + x.dataset.rcash + '/cash-received'); toast(`₹${num(r.amount)} cash received (${r.orders} orders).`, 'ok'); router(); } catch (e) { } });
  v.querySelectorAll('[data-rpay]').forEach(x => x.onclick = async () => { if (!(await confirmBox('Mark as paid?', `Did you pay this rider ₹${num(x.dataset.amt)} for their deliveries?`, 'Yes, paid'))) return; try { const r = await api('POST', '/riders/' + x.dataset.rpay + '/paid'); toast(`Marked ₹${num(r.amount)} paid (${r.orders} deliveries).`, 'ok'); router(); } catch (e) { } });
  v.querySelectorAll('[data-rnl]').forEach(x => x.onclick = async () => { if (!(await confirmBox('Make a new link?', 'The old link stops working on the rider\u2019s phone. Send the new link to the rider.', 'Make new link'))) return; try { await api('POST', '/riders/' + x.dataset.rnl + '/new-link'); toast('New link made. Send it to the rider.', 'ok'); router(); } catch (e) { } });
});

/* ---------- people who applied in the rider app ---------- */
route('/riders/applications', 'orders.view', async (v, q) => {
  const st = ['pending', 'approved', 'rejected'].includes(q.status) ? q.status : 'pending', d = await api('GET', '/riders/applications?status=' + st), cM = can('orders', 'manage');
  const doc = (a, k, l) => a.docs.includes(k) ? (cM ? `<a href="/admin/api/riders/applications/${a.id}/doc/${k}" target="_blank" rel="noopener" title="${esc(l)}"><img src="/admin/api/riders/applications/${a.id}/doc/${k}" alt="${esc(l)}" style="width:96px;height:96px;object-fit:cover;border-radius:10px;border:1px solid var(--line)" loading="lazy"></a>` : `<span class="small mut">${esc(l)} added</span>`) : '';
  const LG = { gu: 'Gujarati', hi: 'Hindi', en: 'English' };
  v.innerHTML = frame([['Sales'], ['Delivery riders', '#/riders'], ['Applications']], 'Rider applications', 'People who applied in the rider app. Look at the photos, call them, then approve or reject. Approved riders can log in on their phone straight away.', '') + dTabs('#/riders/applications') + `
  <div style="display:flex;gap:6px;margin-bottom:14px">${[['pending', `Waiting (${d.pending})`], ['approved', 'Approved'], ['rejected', 'Rejected']].map(([k, l]) => `<a class="b s${k === st ? ' p' : ''}" href="#/riders/applications?status=${k}">${l}</a>`).join('')}</div>
  ${d.rows.length ? d.rows.map(a => `<div class="card" style="margin-bottom:14px"><div class="bd" style="display:grid;grid-template-columns:minmax(0,1fr) auto;gap:16px;align-items:start">
    <div><div style="display:flex;gap:14px;align-items:center">${doc(a, 'selfie', 'Photo')}<div><b style="font-size:17px">${esc(a.name)}</b><div class="small mut">${esc(a.mobile)}${a.age != null ? ' · age ' + a.age : ''} ${a.verified ? badge('Number checked by SMS', 'ok') : badge('Number not checked by SMS: call to confirm', 'warn')}</div><div class="small mut">Applied ${ago(a.created)} · speaks ${esc(LG[a.lang] || a.lang || '')}</div></div></div>
     <div class="grid2 small" style="margin-top:12px;gap:6px 18px"><div><span class="mut">Area</span><br><b>${esc(a.area || '—')}</b></div><div><span class="mut">Vehicle</span><br><b>${esc(a.vehicle)}${a.vehicleNo ? ' · ' + esc(a.vehicleNo) : ''}</b></div><div><span class="mut">Driving licence</span><br><b>${esc(a.dlNo || '—')}</b></div><div><span class="mut">Work time</span><br><b>${esc(a.shift)}</b></div><div><span class="mut">UPI for pay</span><br><b>${esc(a.upi || '—')}</b></div><div><span class="mut">Emergency contact</span><br><b>${esc(a.emergency || '—')}</b></div></div>
     <div style="display:flex;gap:10px;margin-top:12px;flex-wrap:wrap">${doc(a, 'dl', 'Driving licence')}${doc(a, 'idproof', 'ID card')}</div>
     ${a.status === 'rejected' ? `<p class="small" style="margin-top:10px"><b>Reason:</b> ${esc(a.reason)}</p>` : ''}${a.already && a.status === 'pending' ? `<p class="small" style="color:var(--bad)">A working rider already has this number.</p>` : ''}</div>
    <div style="display:flex;flex-direction:column;gap:8px;min-width:150px"><a class="b s" href="tel:${esc(a.mobile)}">Call</a><a class="b s" href="https://wa.me/91${esc(a.mobile)}" target="_blank" rel="noopener">WhatsApp</a>${a.status === 'pending' && cM ? `<button class="b p" data-apok="${a.id}">Approve</button><button class="b s" data-apno="${a.id}">Reject</button>` : ''}${a.status === 'approved' && a.rider ? `<a class="b s" href="#/riders/${a.rider}">Deliveries</a>` : ''}</div>
  </div></div>`).join('') : `<div class="card"><div class="bd"><p class="mut">${st === 'pending' ? 'No applications waiting. People apply from the rider app: send them the link ' : 'None.'}${st === 'pending' ? `<b>${esc(location.origin)}/rider.html</b>` : ''}</p></div></div>`}`;
  v.querySelectorAll('[data-apok]').forEach(x => x.onclick = async () => { if (!(await confirmBox('Approve this rider?', 'They can log in on their phone and start taking orders.', 'Approve'))) return; try { await api('POST', `/riders/applications/${x.dataset.apok}/approve`); toast('Rider approved. Their app opens by itself.', 'ok'); router(); } catch (e) { } });
  v.querySelectorAll('[data-apno]').forEach(x => x.onclick = () => { const F = [{ k: 'reason', label: 'Reason (the applicant sees this)', req: true, maxl: 200, full: true, ph: 'Licence photo is not clear. Please apply again.' }];
    modal('Reject application', `<form id="apf" novalidate><div id="aperr"></div>${F.map(f => fieldHTML(f)).join('')}</form>`, '<button class="b" data-mx>Cancel</button><button class="b p" id="apGo">Reject</button>');
    $('#apGo').onclick = async () => { const f = $('#apf'); if (!checkForm(f, F)) return; const done = busy($('#apGo')); try { await api('POST', `/riders/applications/${x.dataset.apno}/reject`, readForm(f, F)); closeModal(); toast('Application rejected.', 'ok'); router(); } catch (e) { done(); showErr(f, e, $('#aperr')); } }; });
});

/* ---------- live map ---------- */
route('/riders/map', 'orders.view', async v => {
  v.innerHTML = frame([['Sales'], ['Delivery riders', '#/riders'], ['Live map']], 'Live map', 'Riders and their orders. Updates every 15 seconds.', '') + dTabs('#/riders/map') + `
  <div style="display:grid;grid-template-columns:minmax(0,2fr) minmax(260px,1fr);gap:14px" class="lmgrid"><div class="card" style="padding:0;overflow:hidden"><div id="lmap" style="height:560px;background:#e8edf2"></div></div><div id="lside"></div></div>
  <style>@media(max-width:900px){.lmgrid{grid-template-columns:1fr!important}#lmap{height:380px!important}}.lpin{width:18px;height:18px;border-radius:50%;border:3px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.4)}.lrid{background:#fff;border:2px solid #12a150;border-radius:999px;padding:2px 8px;font:700 12px system-ui;white-space:nowrap;box-shadow:0 1px 4px rgba(0,0,0,.25)}.lrid.off{border-color:#9aa0ab;color:#5b5d68}</style>`;
  let L; try { L = await leafletA(); } catch (e) { $('#lmap').innerHTML = `<div class="empty" style="padding:30px">${esc(e.message)}</div>`; }
  let map = null, g = null, first = true; const me = location.hash;
  const draw = async () => {
    if (location.hash !== me || !v.isConnected) return false;
    const d = await api('GET', '/riders/live');
    const waiting = d.orders.filter(o => !o.rider), withR = d.orders.filter(o => o.rider), rn = id => (d.riders.find(r => r.id === id) || {}).name || 'Rider';
    $('#lside').innerHTML = `<div class="card"><div class="bd"><b>Riders</b> <span class="small mut">${d.riders.filter(r => r.online).length} online</span>${d.riders.length ? d.riders.map(r => `<div style="display:flex;justify-content:space-between;gap:8px;padding:8px 0;border-top:1px solid var(--line)"><span><b>${esc(r.name)}</b><div class="small mut">${r.online ? 'Online' : 'Offline'}${r.loc ? ' · seen ' + ago(r.loc.t) : ''}</div></span><span class="small right">${r.open} open<br>${r.today} today</span></div>`).join('') : '<p class="small mut">No riders yet.</p>'}</div></div>
     <div class="card"><div class="bd"><b>Waiting for a rider</b> ${waiting.length ? badge(String(waiting.length), 'warn') : ''}${waiting.length ? waiting.map(o => `<div style="padding:8px 0;border-top:1px solid var(--line)"><a href="#/orders/${encodeURIComponent(o.id)}"><b>${esc(o.id)}</b></a>${o.urgent ? ' ' + badge('Urgent', 'bad') : ''}<div class="small mut">${esc(o.area || '')} · ${esc(o.status)}${o.offer ? ` · offered to ${esc(o.offer.to)} (${o.offer.secs}s)` : d.auto ? ' · looking for a rider' : ''}</div></div>`).join('') : '<p class="small mut">None.</p>'}</div></div>
     <div class="card"><div class="bd"><b>With riders</b>${withR.length ? withR.map(o => `<div style="padding:8px 0;border-top:1px solid var(--line)"><a href="#/orders/${encodeURIComponent(o.id)}"><b>${esc(o.id)}</b></a> · ${esc(rn(o.rider))}<div class="small mut">${esc(o.area || '')} · ${o.status === 'out' ? (o.reached ? 'at the customer' : 'on the way') : 'to pick up'}${o.collect ? ` · cash ₹${num(o.collect)}` : ''}</div></div>`).join('') : '<p class="small mut">None.</p>'}</div></div>`;
    if (!L) return true;
    if (!map) { map = L.map('lmap'); L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map); g = L.layerGroup().addTo(map); }
    g.clearLayers(); const pts = [[d.studio.lat, d.studio.lng]];
    L.marker([d.studio.lat, d.studio.lng], { icon: L.divIcon({ className: '', html: '<div class="lpin" style="background:#121216"></div>', iconSize: [18, 18], iconAnchor: [9, 9] }) }).bindTooltip('Studio').addTo(g);
    d.orders.forEach(o => { if (o.lat == null) return; pts.push([o.lat, o.lng]); L.marker([o.lat, o.lng], { icon: L.divIcon({ className: '', html: `<div class="lpin" style="background:${o.rider ? '#e6007e' : '#f59e0b'}"></div>`, iconSize: [18, 18], iconAnchor: [9, 9] }) }).bindTooltip(`${o.id} · ${o.rider ? rn(o.rider) : 'waiting for a rider'}`).addTo(g); });
    d.riders.forEach(r => { if (!r.loc) return; pts.push([r.loc.lat, r.loc.lng]); L.marker([r.loc.lat, r.loc.lng], { icon: L.divIcon({ className: '', html: `<div class="lrid${r.online ? '' : ' off'}">${esc(r.name)}</div>`, iconSize: null, iconAnchor: [20, 12] }) }).bindTooltip(`${r.name} · ${r.online ? 'online' : 'offline'} · seen ${ago(r.loc.t)}`).addTo(g); });
    if (first) { first = false; if (pts.length > 1) map.fitBounds(pts, { padding: [40, 40], maxZoom: 15 }); else map.setView(pts[0], 14); }
    return true;
  };
  await draw();
  const t = setInterval(async () => { try { if (!(await draw())) clearInterval(t); } catch (e) { } }, 15000);
});

/* ---------- delivery app settings ---------- */
route('/riders/settings', 'orders.view', async v => {
  const d = await api('GET', '/riders/settings'), S = d.settings, cM = can('orders', 'manage');
  const G = [
    ['Orders to riders', 'How orders reach riders, like Rapido or Blinkit.', [
      { k: 'signup', label: 'People can apply to become riders in the rider app', type: 'toggle', full: true, hint: 'They choose a language, verify the mobile number, add their photo, licence, ID and vehicle. You approve them under Applications.' },
      { k: 'auto', label: 'Send orders to riders by themselves', type: 'toggle', full: true, hint: 'The nearest online rider gets the order on the phone with a ring. If they skip or the time runs out, it goes to the next rider. Off = you give each order by hand.' },
      { k: 'offerAt', label: 'Offer the order when it is', type: 'select', opts: [['ready', 'Packed and ready'], ['printing', 'Being printed'], ['confirmed', 'Confirmed']], hint: 'Riders come to the studio at this step.' },
      { k: 'urgentEarly', label: 'Urgent orders: offer as soon as confirmed', type: 'toggle', hint: 'So the rider is already near the studio when an urgent order is ready.' },
      { k: 'acceptSecs', label: 'Seconds to accept', type: 'number', min: 10, max: 120 },
      { k: 'maxKm', label: 'Only riders within (km of the studio)', type: 'number', min: 0, max: 100, hint: '0 = any distance' },
      { k: 'maxOpen', label: 'Orders a rider can carry at once', type: 'number', min: 1, max: 10 },
      { k: 'cashLimit', label: 'Most cash a rider may hold (₹)', type: 'number', min: 0, max: 100000, hint: 'No new cash orders above this until the rider hands over the cash. 0 = no limit.' }]],
    ['Rider pay', 'What a rider earns for each delivery. Shown to the rider before accepting and in Earnings.', [
      { k: 'payBase', label: 'Pay per delivery (₹)', type: 'number', min: 0, max: 5000 },
      { k: 'payFreeKm', label: 'Kilometres included', type: 'number', min: 0, max: 100 },
      { k: 'payKm', label: 'Extra per km after that (₹)', type: 'number', min: 0, max: 500 },
      { k: 'payUrgent', label: 'Extra for urgent delivery (₹)', type: 'number', min: 0, max: 5000 }]],
    ['Customer tracking', 'What the customer sees on the order page while the rider is on the way.', [
      { k: 'track', label: 'Show the rider on a live map', type: 'toggle', full: true, hint: 'With “arriving in N minutes”, like Blinkit. Location is shared only while the order is on the way.' },
      { k: 'speedKmh', label: 'Average speed for the time (km/h)', type: 'number', min: 5, max: 80 },
      { k: 'locSecs', label: 'Rider phone sends location every (seconds)', type: 'number', min: 5, max: 120 }]],
    ['At the door', 'What the rider must do to finish a delivery. The 4-digit customer code is always needed.', [
      { k: 'photo', label: 'Photo of the parcel at the door', type: 'select', opts: [['optional', 'Optional'], ['required', 'Required'], ['off', 'Off']] },
      { k: 'upi', label: 'Shop UPI id for payment at the door', ph: 'myprintingo@okaxis', maxl: 100, hint: 'The rider shows a QR code with the amount. The money goes straight to the shop. Leave empty for cash only.' },
      { k: 'upiName', label: 'Name on UPI', maxl: 40 }]],
    ['Play Store app', 'Links the rider app on Google Play to this website, so it opens full screen without a browser bar. Copy both from Play Console › Setup › App signing.', [
      { k: 'androidPkg', label: 'Package name', ph: 'com.myprintingo.rider', maxl: 100 },
      { k: 'androidSha', label: 'SHA-256 certificate fingerprint(s)', type: 'textarea', ph: 'AB:CD:12:…', maxl: 600, full: true, hint: 'One per line: the app signing key and, if you have it, the upload key. Shown at /.well-known/assetlinks.json.' }]]];
  const ALL = G.flatMap(x => x[2]).map(f => Object.assign({}, f, { dis: !cM }));
  const pay = (km, u) => Math.round(+S.payBase + Math.max(0, km - +S.payFreeKm) * +S.payKm + (u ? +S.payUrgent : 0));
  v.innerHTML = frame([['Sales'], ['Delivery riders', '#/riders'], ['Delivery app settings']], 'Delivery app settings', 'Settings for the rider app and live tracking.', cM ? '<button class="b p" id="dsSave">Save</button>' : '') + dTabs('#/riders/settings') + `
  <form id="dsf" novalidate><div id="dserr"></div>${G.map(([t, h, F]) => `<div class="card" style="margin-bottom:14px"><div class="hd"><b>${esc(t)}</b><span class="small mut">${esc(h)}</span></div><div class="bd grid2">${F.map(f => fieldHTML(Object.assign({}, f, { dis: !cM }), S[f.k])).join('')}</div></div>`).join('')}</form>
  <div class="card"><div class="bd small"><b>Example with these settings:</b> 2 km delivery ₹${pay(2)} · 5 km ₹${pay(5)} · urgent 3 km ₹${pay(3, 1)}.${d.push ? '' : ' <span class="mut">Phone notifications are not available on this server.</span>'}</div></div>`;
  if (cM) $('#dsSave').onclick = async () => { const f = $('#dsf'); if (!checkForm(f, ALL)) return; const done = busy($('#dsSave')); try { await api('PUT', '/riders/settings', readForm(f, ALL)); App.dirty = false; toast('Delivery app settings saved.', 'ok'); router(); } catch (x) { done(); showErr(f, x, $('#dserr')); } };
});

/* ---------- one rider's deliveries ---------- */
route('/riders/:id', 'orders.view', async (v, q, id) => {
  const d = await api('GET', '/riders/' + encodeURIComponent(id) + '/history'), box = (t, x) => `<div class="card"><div class="bd"><div class="small mut">${t}</div><b style="font-size:22px">₹${num(x.s)}</b><div class="small mut">${x.n} deliveries · ${Math.round(x.km || 0)} km</div></div></div>`;
  v.innerHTML = frame([['Sales'], ['Delivery riders', '#/riders'], [d.rider.name]], d.rider.name, 'Deliveries, rider pay and cash. Parcel photos are kept 60 days.', '') + `
  <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px">${box('Today', d.today)}${box('Last 7 days', d.week)}${box('This month', d.month)}</div>
  <div class="card">${d.rows.length ? `<div class="tw"><table class="t"><thead><tr><th>Order</th><th>Delivered</th><th>Area</th><th class="right">km</th><th class="right">Rider pay</th><th class="right">Collected</th><th>Photo</th></tr></thead><tbody>${d.rows.map(r => `<tr><td><a href="#/orders/${encodeURIComponent(r.id)}"><b>${esc(r.id)}</b></a><div class="small mut">${esc(r.name || '')}</div></td><td class="small">${r.t ? dd(r.t) + ' ' + new Date(r.t).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '—'}</td><td class="small">${esc(r.area || '')}</td><td class="right">${r.km != null ? r.km : '—'}</td><td class="right">₹${num(r.earn)} ${r.paid ? badge('Paid', 'ok') : badge('To pay', 'warn')}</td><td class="right small">${r.cash ? `Cash ₹${num(r.cash)} ${r.settled ? badge('Handed over', 'ok') : badge('With rider', 'warn')}` : r.upi ? `UPI ₹${num(r.upi)}` : 'Paid online'}</td><td>${r.proof ? `<a class="b s" href="/admin/api/orders/${encodeURIComponent(r.id)}/proof" target="_blank" rel="noopener">See photo</a>` : '—'}</td></tr>`).join('')}</tbody></table></div>` : '<div class="bd"><p class="mut">No deliveries yet.</p></div>'}</div>`;
});

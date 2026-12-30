/* Sales › Album orders: every photo album order on one board, from photos received to delivered.
   Open an order to upload the design (pages or one PDF) and send it on WhatsApp; the customer approves
   or asks for changes on their phone (2 free rounds), and the card moves by itself. */
route('/albums', 'orders.view', async v => {
  const d = await api('GET', '/albums'), q = new URLSearchParams((location.hash.split('?')[1] || '')), f = (q.get('q') || '').toLowerCase();
  const rows = d.rows.filter(r => !f || (r.id + ' ' + r.name + ' ' + r.mobile).toLowerCase().includes(f));
  const COLS = [['design', 'To design', 'Photos received. Make the design and send it.'], ['waiting', 'Waiting for customer', 'Design sent on WhatsApp.'], ['changes', 'Changes asked', 'Make the changes and send again.'], ['print', 'Approved: print', 'The customer said OK.'], ['done', 'Ready / delivered', 'Packed, out or delivered.']];
  const mb = b => b >= 1048576 ? (b / 1048576).toFixed(b >= 10485760 ? 0 : 1) + ' MB' : Math.round(b / 1024) + ' KB';
  const days = t => { const n = Math.floor((Date.now() - t) / 864e5); return n < 1 ? 'today' : n === 1 ? '1 day ago' : n + ' days ago'; };
  const card = r => `<a class="alc" href="#/orders/${encodeURIComponent(r.id)}">
    <span class="alt"><b>${esc(r.id)}</b><span class="mut small">${days(r.created)}</span></span>
    <b>${esc(r.name || r.mobile)}</b>
    ${r.albums.map(a => `<span class="small">${esc(a.name)}${a.n > 1 ? ' × ' + a.n : ''}<br><span class="mut">${esc(a.opt || '')}</span></span>`).join('')}
    ${r.txt ? `<span class="small">${esc(r.txt)}</span>` : ''}
    <span class="small">${r.photos ? `${num(r.photos)} photo${r.photos > 1 ? 's' : ''} · ${mb(r.bytes)}` : ''}${r.albums.some(a => a.link) ? `${r.photos ? ' · ' : ''}Google Drive link` : ''}</span>
    ${r.samples ? `<span class="small">Design sent ${num(r.samples)} time${r.samples > 1 ? 's' : ''} · changes ${r.rounds} of ${d.free} free${r.last && r.stage === 'waiting' ? (r.last.opened ? ' · seen' : ' · not opened yet') : ''}</span>` : ''}
    ${r.stage === 'changes' && r.last && r.last.reply ? `<span class="alert bad" style="margin:0;padding:6px 8px"><span class="small"><b>Customer:</b> ${esc(r.last.reply)}</span></span>` : ''}
    ${r.stage === 'done' ? badge(r.status === 'delivered' ? 'Delivered' : r.status === 'out' ? 'Out for delivery' : 'Packed', r.status === 'delivered' ? 'ok' : 'info') : r.stage === 'print' ? badge('✓ Approved', 'ok') : r.rounds >= d.free && r.stage !== 'print' ? badge('Free changes used', 'warn') : ''}
  </a>`;
  v.innerHTML = frame([['Sales'], ['Album orders']], 'Album orders', 'Photo albums from photos to delivery. Open an order to send the design on WhatsApp.', `<input class="in" id="alq" type="search" placeholder="Search order, name or mobile" value="${esc(q.get('q') || '')}" style="min-width:240px">`) + `
  <div class="card" style="margin-bottom:14px"><div class="bd" style="display:flex;gap:26px;flex-wrap:wrap;align-items:center">
    <span><b style="font-size:22px">${num(d.rows.filter(r => r.stage !== 'done').length)}</b> <span class="mut">albums in work</span></span>
    <span><b style="font-size:22px">${num(d.rows.filter(r => r.stage === 'changes' || r.stage === 'design').length)}</b> <span class="mut">need you now</span></span>
    <span><b style="font-size:22px">${mb(d.bytes)}</b> <span class="mut">album photos on the server</span></span>
    <span class="small mut">Album photos are deleted 30 days after the order. Big weddings: ask for a Google Drive link.</span></div></div>
  <div class="alb">${COLS.map(([k, t, h]) => { const L = rows.filter(r => r.stage === k); return `<section class="alcol" aria-label="${esc(t)}"><div class="alh"><b>${esc(t)}</b><span class="bdg plain">${L.length}</span></div><p class="small mut" style="margin:0 0 8px">${esc(h)}</p>${L.length ? L.map(card).join('') : '<p class="small mut">None</p>'}</section>`; }).join('')}</div>
  <style>.alb{display:grid;grid-template-columns:repeat(5,minmax(220px,1fr));gap:12px;overflow-x:auto;padding-bottom:6px}.alcol{background:var(--bg2,#eef0f5);border-radius:14px;padding:10px;min-width:220px}.alh{display:flex;justify-content:space-between;align-items:center;margin-bottom:4px}.alc{display:grid;gap:6px;background:var(--card,#fff);border:1px solid var(--line);border-radius:12px;padding:10px;margin-bottom:8px;color:inherit;text-decoration:none}.alc:hover,.alc:focus-visible{border-color:var(--acc,#E0700F);color:inherit;text-decoration:none}.alt{display:flex;justify-content:space-between;gap:6px}</style>`;
  const s = $('#alq'); let tm; if (q.get('q')) { s.focus(); s.setSelectionRange(s.value.length, s.value.length); } s.oninput = () => { clearTimeout(tm); tm = setTimeout(() => { location.hash = '#/albums' + (s.value.trim() ? '?q=' + encodeURIComponent(s.value.trim()) : ''); }, 400); };
});

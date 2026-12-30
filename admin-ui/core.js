/* MYPRINTINGO admin panel: core (data, routing, layout, shared components). Plain JavaScript, no build step. */
'use strict';
const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rs = n => n === null ? '—' : '₹' + Math.round(+n || 0).toLocaleString('en-IN');
const num = n => (+n || 0).toLocaleString('en-IN');
const dt = t => t ? new Date(t).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—';
const dd = t => t ? new Date(t).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
const ago = t => { if (!t) return '—'; const s = (Date.now() - t) / 1000; return s < 60 ? 'just now' : s < 3600 ? Math.floor(s / 60) + ' min ago' : s < 86400 ? Math.floor(s / 3600) + ' h ago' : s < 86400 * 7 ? Math.floor(s / 86400) + ' days ago' : dd(t); };

/* ---------- icons ---------- */
const P = {
 dash: 'M3 13h8V3H3zm0 8h8v-6H3zm10 0h8V11h-8zm0-18v6h8V3z', orders: 'M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4zM3 6h18M16 10a4 4 0 0 1-8 0', users: 'M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75',
 quote: 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z', box: 'M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16zM3.3 7 12 12l8.7-5M12 22V12',
 folder: 'M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z', star: 'M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z', ruler: 'M21.3 8.7 15.3 2.7a1 1 0 0 0-1.4 0L2.7 13.9a1 1 0 0 0 0 1.4l6 6a1 1 0 0 0 1.4 0L21.3 10.1a1 1 0 0 0 0-1.4zM7.5 10.5l2 2M10.5 7.5l2 2M13.5 4.5l2 2M4.5 13.5l2 2',
 sliders: 'M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6', grid: 'M3 3h7v7H3zM14 3h7v7h-7zM14 14h7v7h-7zM3 14h7v7H3z', pct: 'M19 5 5 19M6.5 9a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM17.5 20a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
 ticket: 'M3 9a3 3 0 0 0 0 6v3a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-3a3 3 0 0 0 0-6V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2zM13 5v2M13 11v2M13 17v2', image: 'M3 5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM8.5 10a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM21 15l-5-5L5 21',
 file: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M16 13H8M16 17H8M10 9H8', gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
 map: 'M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12zM12 13a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', upload: 'M12 16V4M7 9l5-5 5 5M4 20h16', download: 'M12 4v12M7 11l5 5 5-5M4 20h16', truck: 'M1 3h15v13H1zM16 8h4l3 3v5h-7zM5.5 21a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM18.5 21a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z', card: 'M1 4h22v16H1zM1 10h22', receipt: 'M4 2v20l3-2 3 2 3-2 3 2 3-2 2 2V2l-2 2-3-2-3 2-3-2-3 2-3-2zM8 8h8M8 12h8M8 16h5', bell: 'M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0',
 shield: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z', key: 'M21 2l-2 2m-7.6 7.6a5.5 5.5 0 1 1-7.8 7.8 5.5 5.5 0 0 1 7.8-7.8zm0 0L15.5 7.5m0 0 3 3L22 7l-3-3m-3.5 3.5L19 4', list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01', search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.35-4.35',
 plus: 'M12 5v14M5 12h14', edit: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z', trash: 'M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6', down: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3', eye: 'M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
 x: 'M18 6 6 18M6 6l12 12', chev: 'm6 9 6 6 6-6', out: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9', lock: 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4', refresh: 'M23 4v6h-6M1 20v-6h6M3.5 9a9 9 0 0 1 14.9-3.4L23 10M1 14l4.6 4.4A9 9 0 0 0 20.5 15', print: 'M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M6 14h12v8H6z',
 check: 'M20 6 9 17l-5-5', alert: 'M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0zM12 9v4M12 17h.01', rupee: 'M6 3h12M6 8h12M6 3c7 0 7 10 0 10l9 8', ext: 'M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14 21 3', menu: 'M3 12h18M3 6h18M3 18h18', up: 'm18 15-6-6-6 6', home: 'M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM9 22V12h6v10', store: 'M3 9l1-5h16l1 5M4 9v11h16V9M9 20v-6h6v6M3 9h18'
};
const ic = (k, cls) => `<svg viewBox="0 0 24 24" class="i ${cls || ''}" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${P[k] || P.box}"/></svg>`;

/* ---------- data ---------- */
class ApiErr extends Error { constructor(m, o) { super(m); Object.assign(this, o || {}); } }
const App = { me: null, modules: [], actions: [], help: {}, dirty: false, notes: { items: [], unread: 0 } };
async function api(method, path, body, opt) {
  opt = opt || {};
  if (navigator.onLine === false) throw new ApiErr('You are offline. Please check the internet connection.', { code: 'OFFLINE' });
  const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), opt.timeout || 30000);
  const init = { method, credentials: 'same-origin', headers: { 'X-MP-Admin': '1' }, signal: ctl.signal };
  if (body instanceof FormData) init.body = body; else if (body !== undefined) { init.headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(body); }
  let r; try { r = await fetch('/admin/api' + path, init); } catch (e) { throw new ApiErr(e.name === 'AbortError' ? 'The server is taking too long. Please try again.' : 'Could not reach the server. Please check the internet and try again.', { code: 'NET' }); } finally { clearTimeout(tm); }
  let j = null; try { j = await r.json(); } catch (e) { }
  if (!r.ok) {
    const x = new ApiErr((j && j.error) || (r.status >= 500 ? 'The server had a problem. Please try again in a minute.' : 'This could not be done. Please refresh the page.'), { status: r.status, field: j && j.field, code: j && j.code });
    if (x.code === 'SESSION' && !opt.quiet) { App.me = null; renderLogin(x.message); }
    if (x.code === 'MUST_CHANGE') { renderMustChange(); }
    throw x;
  }
  if (!j) throw new ApiErr('The server sent a reply that could not be read. Please refresh the page.');
  return j;
}
const can = (mod, act) => !!App.me && (App.me.perms['*'] || (App.me.perms[mod] || []).includes(act || 'view'));
const qs = o => { const p = new URLSearchParams(); Object.entries(o || {}).forEach(([k, v]) => { if (v !== '' && v != null && v !== false) p.set(k, v); }); const s = p.toString(); return s ? '?' + s : ''; };
const download = (path, q) => { location.href = '/admin/api' + path + qs(q); toast('Your download is starting.', 'ok'); };

/* ---------- toasts, dialogs ---------- */
function toast(msg, type, ms) {
  const el = document.createElement('div'); el.className = 'toast ' + (type || ''); el.setAttribute('role', type === 'err' ? 'alert' : 'status');
  el.innerHTML = `${ic(type === 'err' ? 'alert' : type === 'warn' ? 'alert' : 'check')}<span>${esc(msg)}</span><button aria-label="Close">×</button>`;
  el.querySelector('button').onclick = () => el.remove(); $('#toasts').appendChild(el);
  setTimeout(() => el.remove(), ms || (type === 'err' ? 8000 : 3500));
}
function modal(title, body, foot, wide) {
  const m = $('#modal'); m.innerHTML = `<div class="mbox ${wide ? 'wide' : ''}"><div class="mh"><h2 id="mTitle">${esc(title)}</h2><button class="iconb" data-mx aria-label="Close">${ic('x')}</button></div><div class="mb">${body}</div>${foot ? `<div class="mf">${foot}</div>` : ''}</div>`;
  m.hidden = false; const f = m.querySelector('input,select,textarea,button:not([data-mx])'); if (f) setTimeout(() => f.focus(), 30);
  return m.querySelector('.mbox');
}
const closeModal = () => { const m = $('#modal'); m.hidden = true; m.innerHTML = ''; };
document.addEventListener('click', e => { if (e.target.id === 'modal' || e.target.closest('[data-mx]')) closeModal(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#modal').hidden) closeModal(); });
/* confirm before critical actions; resolves true/false. opts.type: text the user must type to confirm */
function confirmBox(title, text, okLabel, danger, typeWord) {
  return new Promise(res => {
    const b = modal(title, `<p style="margin:0 0 10px">${text}</p>${typeWord ? `<div class="fld"><label for="cfw">Type <b>${esc(typeWord)}</b> to confirm</label><input class="in" id="cfw" autocomplete="off"></div>` : ''}`,
      `<button class="b" data-no>Cancel</button><button class="b ${danger ? 'dd' : 'p'}" data-yes ${typeWord ? 'disabled' : ''}>${esc(okLabel || 'Yes')}</button>`);
    const done = v => { closeModal(); res(v); };
    b.querySelector('[data-no]').onclick = () => done(false); b.querySelector('[data-yes]').onclick = () => done(true);
    if (typeWord) b.querySelector('#cfw').oninput = e => b.querySelector('[data-yes]').disabled = e.target.value.trim().toUpperCase() !== typeWord.toUpperCase();
    $('#modal').addEventListener('click', function f(e) { if (e.target.id === 'modal' || e.target.closest('[data-mx]')) { $('#modal').removeEventListener('click', f); res(false); } });
  });
}
const busy = (b, txt) => { if (!b) return () => { }; const h = b.innerHTML, d = b.disabled; b.disabled = true; b.classList.add('busy'); if (txt) b.textContent = txt; return () => { if (b.isConnected) { b.disabled = d; b.classList.remove('busy'); b.innerHTML = h; } }; };

/* ---------- forms: schema → fields; server errors land on the right field ---------- */
/* field: {k, label, type: text|number|textarea|select|toggle|color|date|email|tel|password|lines|readonly, opts:[[v,l]], req, hint, ph, min, max, step, full, max length: maxl, dis} */
function fieldHTML(f, v) {
  const id = 'f_' + f.k, val = v == null ? (f.def == null ? '' : f.def) : v, dis = f.dis ? 'disabled' : '', req = f.req ? '<span class="req" aria-hidden="true">*</span>' : '';
  let inp;
  if (f.type === 'toggle') return `<div class="fld ${f.full ? 'full' : ''}"><label class="tog"><input type="checkbox" id="${id}" data-k="${f.k}" ${val ? 'checked' : ''} ${dis}> ${esc(f.label)}</label>${f.hint ? `<span class="hint">${esc(f.hint)}</span>` : ''}<span class="fe" data-fe="${f.k}"></span></div>`;
  if (f.type === 'select') inp = `<select class="sel" id="${id}" data-k="${f.k}" ${dis}>${(f.opts || []).map(o => { const [ov, ol] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(ov)}" ${String(ov) === String(val) ? 'selected' : ''}>${esc(ol)}</option>`; }).join('')}</select>`;
  else if (f.type === 'textarea' || f.type === 'lines') inp = `<textarea class="ta" id="${id}" data-k="${f.k}" rows="${f.rows || 4}" ${f.maxl ? `maxlength="${f.maxl}"` : ''} placeholder="${esc(f.ph || '')}" ${dis}>${esc(Array.isArray(val) ? val.join('\n') : val)}</textarea>`;
  else if (f.type === 'readonly') inp = `<div class="in" style="display:flex;align-items:center;background:#f6f8fb">${esc(val)}</div>`;
  else if (f.type === 'color') inp = `<div style="display:flex;gap:8px"><input type="color" id="${id}c" value="${esc(val || '#e7e8ec')}" style="width:46px;height:38px;border:1px solid var(--line2);border-radius:9px;padding:2px" data-sync="${id}" ${dis}><input class="in" id="${id}" data-k="${f.k}" value="${esc(val)}" maxlength="7" ${dis}></div>`;
  else inp = `<input class="in" id="${id}" data-k="${f.k}" type="${f.type === 'number' ? 'number' : f.type || 'text'}" value="${esc(val)}" ${f.type === 'password' ? 'autocomplete="new-password"' : /key|token|secret|api/i.test(f.k) ? 'autocomplete="off"' : ''} ${f.min != null ? `min="${f.min}"` : ''} ${f.max != null ? `max="${f.max}"` : ''} ${f.step ? `step="${f.step}"` : ''} ${f.maxl ? `maxlength="${f.maxl}"` : ''} placeholder="${esc(f.ph || '')}" ${f.ac ? `autocomplete="${f.ac}"` : ''} ${dis}>`;
  return `<div class="fld ${f.full ? 'full' : ''}"><label for="${id}">${esc(f.label)} ${req}</label>${inp}${f.hint ? `<span class="hint">${f.hint}</span>` : ''}<span class="fe" data-fe="${f.k}" id="fe_${f.k}"></span></div>`;
}
document.addEventListener('input', e => { const s = e.target.dataset && e.target.dataset.sync; if (s) { const t = document.getElementById(s); t.value = e.target.value; t.dispatchEvent(new Event('input', { bubbles: true })); } if (e.target.dataset && e.target.dataset.k) { clearFE(e.target); if (!e.target.closest('#modal')) App.dirty = true; } });
document.addEventListener('change', e => { if (e.target.dataset && e.target.dataset.k && !e.target.closest('#modal')) App.dirty = true; });
const clearFE = el => { el.removeAttribute('aria-invalid'); const box = el.closest('.fld'), f = box && box.querySelector('.fe'); if (f) f.textContent = ''; };
function readForm(root, fields) {
  const o = {};
  fields.forEach(f => { const el = root.querySelector(`[data-k="${f.k}"]`); if (!el) return; o[f.k] = f.type === 'toggle' ? el.checked : f.type === 'lines' ? el.value.split('\n').map(x => x.trim()).filter(Boolean) : el.value; });
  return o;
}
/* quick checks in the browser (the server checks everything again) */
function checkForm(root, fields) {
  let first = null;
  fields.forEach(f => {
    const el = root.querySelector(`[data-k="${f.k}"]`); if (!el || f.type === 'toggle' || el.disabled) return; const v = String(el.value || '').trim(); let m = '';
    if (f.req && !v) m = `Please fill in ${f.label.toLowerCase()}.`;
    else if (v && f.type === 'number' && (!/^-?\d+(\.\d+)?$/.test(v) || (f.min != null && +v < f.min) || (f.max != null && +v > f.max))) m = `${f.label} must be a number${f.min != null && f.max != null ? ` from ${f.min} to ${f.max}` : ''}.`;
    else if (v && f.type === 'email' && !/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(v)) m = 'Please enter a valid email address.';
    else if (v && f.maxl && v.length > f.maxl) m = `Please keep it under ${f.maxl} characters.`;
    if (m) { setFE(root, f.k, m); first = first || el; }
  });
  if (first) first.focus();
  return !first;
}
function setFE(root, k, msg) { const el = root.querySelector(`[data-k="${k}"]`), fe = root.querySelector(`[data-fe="${k}"]`); if (el) el.setAttribute('aria-invalid', 'true'); if (fe) fe.textContent = msg; return !!fe; }
/* shows a server error on its field, or as a message box at the top of the form */
function showErr(root, x, box) {
  if (x && x.field && root && setFE(root, x.field, x.message)) { const el = root.querySelector(`[data-k="${x.field}"]`) || root.querySelector(`[data-fe="${x.field}"]`); if (el && el.focus) el.focus(); if (box) box.innerHTML = ''; return; }
  if (box) box.innerHTML = `<div class="alert bad" role="alert">${ic('alert')}<span>${esc(x.message)}</span></div>`; else toast(x.message, 'err');
}

/* ---------- tables with filters, sorting, paging, ticks and bulk actions ---------- */
const badge = (t, k) => `<span class="bdg ${k || ''}">${esc(t)}</span>`;
const STATUS = { pending: ['Waiting for payment', 'warn'], confirmed: ['Confirmed', 'info'], printing: ['Printing', 'pri'], ready: ['Packed', 'pri'], out: ['Out for delivery', 'pri'], delivered: ['Delivered', 'ok'], cancelled: ['Cancelled', 'bad'] };
const stBadge = s => badge((STATUS[s] || [s])[0], (STATUS[s] || [])[1]);
const payBadge = o => o.payMode === 'credit' ? (o.payStatus === 'paid' ? badge('Pay later · paid', 'ok') : badge('Pay later · due', 'warn')) : o.payMode === 'online' ? (o.payStatus === 'paid' ? badge('Paid online', 'ok') : o.payStatus === 'refunded' ? badge('Refunded', 'bad') : badge('Unpaid', 'warn')) : badge(o.delivery === 'pickup' ? 'Pay at studio' : 'Cash on delivery', 'plain');
const delBadge = (d, o) => d === 'urgent' ? `<span class="bdg urg">Urgent</span>` : d === 'pickup' ? badge('Pickup', 'plain') : badge(o && o.shipBy && o.shipBy !== 'local' && o.shipName ? o.shipName : 'Standard', 'plain');
const emptyBox = (title, text, act) => `<div class="empty">${ic('box')}<b>${esc(title)}</b><span>${text || ''}</span>${act || ''}</div>`;
const skel = n => `<div style="padding:16px;display:grid;gap:12px">${Array.from({ length: n || 6 }, () => '<div class="skel"></div>').join('')}</div>`;
function pagerHTML(d) {
  const pages = Math.max(1, Math.ceil(d.total / d.per)), p = d.page, from = d.total ? (p - 1) * d.per + 1 : 0, to = Math.min(d.total, p * d.per);
  return `<div class="pager"><span>Showing ${num(from)}–${num(to)} of ${num(d.total)}</span><span class="pg">
   <label class="small">Rows <select class="sel" data-per style="width:auto;height:30px">${[10, 20, 50, 100].map(n => `<option ${n === d.per ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
   <button class="b s" data-page="${p - 1}" ${p <= 1 ? 'disabled' : ''} aria-label="Previous page">‹</button><span>Page ${p} of ${pages}</span><button class="b s" data-page="${p + 1}" ${p >= pages ? 'disabled' : ''} aria-label="Next page">›</button></span></div>`;
}
/* list page helper: cols [{k,label,sort,render,cls}], q = current query; onQuery(newQ) */
function tableHTML(cols, rows, o) {
  o = o || {}; const q = o.q || {}, sel = o.sel;
  if (!rows.length) return o.empty || emptyBox('Nothing here yet', 'Try another filter.');
  const sortBtn = c => c.sort ? `<button data-sort="${c.sort}">${esc(c.label)} ${q.sort === c.sort ? (q.dir === 'asc' ? '↑' : '↓') : ''}</button>` : esc(c.label);
  return `<div class="tw"><table class="t"><thead><tr>${sel ? `<th class="w1"><input type="checkbox" class="chk" data-all aria-label="Tick all"></th>` : ''}${cols.map(c => `<th class="${c.cls || ''}">${sortBtn(c)}</th>`).join('')}</tr></thead><tbody>
  ${rows.map(r => `<tr ${sel && sel.has(String(r[o.key])) ? 'class="selr"' : ''}>${sel ? `<td><input type="checkbox" class="chk" data-tick="${esc(r[o.key])}" ${sel.has(String(r[o.key])) ? 'checked' : ''} aria-label="Tick"></td>` : ''}${cols.map(c => `<td class="${c.cls || ''}">${c.render ? c.render(r) : esc(r[c.k])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
/* wires sort, paging, ticks; returns nothing; state lives in the URL query */
function wireList(root, st, reload) {
  root.onclick = e => {
    const s = e.target.closest('[data-sort]'); if (s) { const k = s.dataset.sort; setQ({ sort: k, dir: st.q.sort === k && st.q.dir !== 'asc' ? 'asc' : 'desc', page: 1 }); return; }
    const pg = e.target.closest('[data-page]'); if (pg && !pg.disabled) { setQ({ page: pg.dataset.page }); return; }
    const all = e.target.closest('[data-all]'); if (all) { $$('[data-tick]', root).forEach(c => { c.checked = all.checked; all.checked ? st.sel.add(c.dataset.tick) : st.sel.delete(c.dataset.tick); c.closest('tr').classList.toggle('selr', all.checked); }); st.onSel && st.onSel(); return; }
    const t = e.target.closest('[data-tick]'); if (t) { t.checked ? st.sel.add(t.dataset.tick) : st.sel.delete(t.dataset.tick); t.closest('tr').classList.toggle('selr', t.checked); st.onSel && st.onSel(); }
  };
  root.onchange = e => { if (e.target.matches('[data-per]')) setQ({ per: e.target.value, page: 1 }); };
}
/* filter bar: [{k, type:'search'|'select'|'date', label, opts}] updates the URL so links can open a filtered list */
function filterHTML(defs, q) {
  return `<form class="filters" data-filters onsubmit="return false">${defs.map(f => f.type === 'search' ? `<input class="in grow" type="search" data-f="${f.k}" value="${esc(q[f.k] || '')}" placeholder="${esc(f.label)}" aria-label="${esc(f.label)}" maxlength="80">`
    : f.type === 'date' ? `<label class="small mut">${esc(f.label)} <input class="in" type="date" data-f="${f.k}" value="${esc(q[f.k] || '')}"></label>`
    : `<select class="sel" data-f="${f.k}" aria-label="${esc(f.label)}"><option value="">${esc(f.label)}</option>${f.opts.map(([v, l]) => `<option value="${esc(v)}" ${String(q[f.k] || '') === String(v) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`).join('')}
    ${defs.some(f => q[f.k]) ? `<button class="b s g" data-clear type="button">${ic('x')} Clear filters</button>` : ''}</form>`;
}
function wireFilters(root, defs) {
  const f = $('[data-filters]', root); if (!f) return; let t = 0;
  f.addEventListener('input', e => { if (e.target.type === 'search') { clearTimeout(t); t = setTimeout(() => setQ({ [e.target.dataset.f]: e.target.value.trim(), page: 1 }), 400); } });
  f.addEventListener('change', e => { if (e.target.dataset.f && e.target.type !== 'search') setQ({ [e.target.dataset.f]: e.target.value, page: 1 }); });
  f.addEventListener('click', e => { if (e.target.closest('[data-clear]')) { const o = {}; defs.forEach(d => o[d.k] = ''); o.page = 1; setQ(o); } });
}

/* ---------- charts (plain SVG, every bar and slice is a link) ---------- */
let tipEl = null;
document.addEventListener('mouseover', e => { const t = e.target.closest('[data-tip]'); if (!t) { if (tipEl) tipEl.hidden = true; return; } if (!tipEl) { tipEl = document.createElement('div'); tipEl.className = 'tip'; document.body.appendChild(tipEl); } tipEl.textContent = t.dataset.tip; tipEl.hidden = false; });
document.addEventListener('mousemove', e => { if (tipEl && !tipEl.hidden) { tipEl.style.left = Math.min(innerWidth - tipEl.offsetWidth - 8, e.clientX + 12) + 'px'; tipEl.style.top = (e.clientY - 34) + 'px'; } });
function lineChart(series, opt) {
  const W = 720, H = 240, L = 50, Rp = 12, T = 14, Bt = 30, w = W - L - Rp, h = H - T - Bt, n = series.length;
  if (!n) return emptyBox('No data yet', 'Orders will show here.');
  const mx = Math.max(1, ...series.map(s => s.rev)), nice = Math.pow(10, Math.floor(Math.log10(mx))), top = Math.ceil(mx / nice) * nice, x = i => L + (n === 1 ? w / 2 : i * w / (n - 1)), y = v => T + h - v / top * h;
  const pts = series.map((s, i) => [x(i), y(s.rev)]), step = Math.max(1, Math.ceil(n / 8)), bw = Math.max(3, Math.min(18, w / n * .55)), om = Math.max(1, ...series.map(s => s.orders));
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Revenue chart"><defs><linearGradient id="gRev" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#F28C28" stop-opacity=".28"/><stop offset="1" stop-color="#F28C28" stop-opacity="0"/></linearGradient></defs>
  <g class="grid">${[0, .25, .5, .75, 1].map(f => `<line x1="${L}" x2="${W - Rp}" y1="${T + h * f}" y2="${T + h * f}"/><text x="${L - 8}" y="${T + h * f + 4}" text-anchor="end">${rs(top * (1 - f)).replace('₹', '₹')}</text>`).join('')}</g>
  ${series.map((s, i) => `<a href="${opt.link(s)}"><rect class="bar" x="${x(i) - bw / 2}" y="${T + h - s.orders / om * h * .45}" width="${bw}" height="${s.orders / om * h * .45}" rx="2" opacity=".55" data-tip="${esc(opt.label(s.k))}: ${s.orders} order${s.orders === 1 ? '' : 's'}"/></a>`).join('')}
  <path class="area" d="M${pts[0][0]},${T + h} ${pts.map(p => `L${p[0]},${p[1]}`).join(' ')} L${pts[n - 1][0]},${T + h}Z"/><path class="ln" d="M${pts.map(p => p.join(',')).join(' L')}"/>
  ${pts.map((p, i) => `<a href="${opt.link(series[i])}"><circle class="pt" cx="${p[0]}" cy="${p[1]}" r="3.5" data-tip="${esc(opt.label(series[i].k))}: ${rs(series[i].rev)} · ${series[i].orders} orders"/></a>`).join('')}
  ${series.map((s, i) => i % step === 0 || i === n - 1 ? `<text x="${x(i)}" y="${H - 8}" text-anchor="middle">${esc(opt.label(s.k))}</text>` : '').join('')}</svg>`;
}
function donut(parts) {
  const tot = parts.reduce((s, p) => s + p.v, 0); if (!tot) return emptyBox('No orders in this period', '');
  let a = -Math.PI / 2; const R = 70, r = 44, c = 80;
  const arcs = parts.filter(p => p.v).map(p => { const f = p.v / tot, a2 = a + f * Math.PI * 2, big = f > .5 ? 1 : 0, P1 = [c + R * Math.cos(a), c + R * Math.sin(a)], P2 = [c + R * Math.cos(a2), c + R * Math.sin(a2)], p3 = [c + r * Math.cos(a2), c + r * Math.sin(a2)], p4 = [c + r * Math.cos(a), c + r * Math.sin(a)];
    const d = f >= .999 ? `M${c - R},${c}a${R},${R} 0 1,0 ${R * 2},0a${R},${R} 0 1,0 -${R * 2},0M${c - r},${c}a${r},${r} 0 1,1 ${r * 2},0a${r},${r} 0 1,1 -${r * 2},0` : `M${P1}A${R},${R} 0 ${big} 1 ${P2}L${p3}A${r},${r} 0 ${big} 0 ${p4}Z`; a = a2;
    return `<a href="${p.link}"><path d="${d}" fill="${p.c}" fill-rule="evenodd" data-tip="${esc(p.l)}: ${p.v} (${Math.round(f * 100)}%)"/></a>`; }).join('');
  return `<div class="donut"><svg viewBox="0 0 160 160" width="160" height="160" role="img" aria-label="Orders by status">${arcs}<text x="80" y="76" text-anchor="middle" style="font:700 22px var(--f);fill:var(--ink)">${num(tot)}</text><text x="80" y="96" text-anchor="middle" style="font:12px var(--f);fill:var(--mut)">orders</text></svg>
  <div class="legend" style="display:grid;gap:6px">${parts.map(p => `<a href="${p.link}"><i style="background:${p.c}"></i>${esc(p.l)} <b style="margin-left:auto">${p.v}</b></a>`).join('')}</div></div>`;
}
const hbars = items => { const mx = Math.max(1, ...items.map(i => i.v)); return items.length ? `<div class="hbars">${items.map(i => `<a class="hbar" href="${i.link}"><span class="t"><span>${esc(i.l)}</span><b>${esc(i.vt || i.v)}</b></span><span class="tr"><i style="width:${Math.max(3, i.v / mx * 100)}%"></i></span>${i.sub ? `<span class="small mut">${esc(i.sub)}</span>` : ''}</a>`).join('')}</div>` : emptyBox('No sales in this period', ''); };

/* ---------- router and layout ---------- */
const ROUTES = [];
const route = (pattern, perm, fn) => ROUTES.push({ re: new RegExp('^' + pattern.replace(/:\w+/g, '([^/]+)') + '$'), perm, fn });
const curQ = () => Object.fromEntries(new URLSearchParams((location.hash.split('?')[1]) || ''));
const curPath = () => (location.hash.replace(/^#/, '').split('?')[0]) || '/';
function setQ(o) { const q = Object.assign(curQ(), o); Object.keys(q).forEach(k => { if (q[k] === '' || q[k] == null) delete q[k]; }); if (q.page == 1) delete q.page; location.hash = curPath() + qs(q); }
const go = h => { location.hash = h; };
const NAV = [
  ['', [['#/', 'Dashboard', 'dash', 'dashboard']]],
  ['Sales', [['#/orders', 'Orders', 'orders', 'orders'], ['#/albums', 'Album orders', 'image', 'orders'], ['#/customers', 'Customers', 'users', 'customers'], ['#/business', 'Business accounts', 'store', 'customers'], ['#/price-groups', 'Business prices', 'pct', 'customers'], ['#/quotes', 'Bulk quotes', 'quote', 'quotes'], ['#/city-requests', 'City requests', 'map', 'quotes'], ['#/riders', 'Delivery riders', 'truck', 'orders'], ['#/payments', 'Payments', 'card', 'finance', 'main']]],
  ['Catalog', [['#/products', 'Products', 'box', 'products'], ['#/categories', 'Categories', 'folder', 'catalog'], ['#/brands', 'Brands', 'star', 'catalog'], ['#/units', 'Units', 'ruler', 'catalog'], ['#/attributes', 'Attributes', 'sliders', 'catalog'], ['#/print-sizes', 'Print sizes & prices', 'grid', 'catalog'], ['#/frame-themes', 'Frame themes', 'image', 'catalog']]],
  ['Marketing', [['#/offers', 'Offers', 'pct', 'marketing'], ['#/coupons', 'Coupons', 'ticket', 'marketing'], ['#/student-offer', 'Student offer', 'users', 'marketing'], ['#/welcome-offer', 'Welcome offer (first order)', 'star', 'marketing'], ['#/birthday', 'Birthday wishes', 'star', 'marketing'], ['#/home-page', 'Home page & banners', 'image', 'marketing'], ['#/marketing-studio', 'Posts & videos', 'image', 'marketing'], ['#/besnu', 'Besnu cards (online)', 'image', 'orders']]],
  ['Content', [['#/pages', 'Pages', 'file', 'pages']]],
  ['Settings', [['#/settings/site', 'Website & brand', 'store', 'settings'], ['#/settings/shipping', 'Shipping & delivery', 'truck', 'settings'], ['#/settings/methods', 'Delivery ways', 'truck', 'settings'], ['#/delivery-areas', 'Delivery areas', 'map', 'settings'], ['#/branches', 'Branches (franchise)', 'store', 'branches'], ['#/settings/payment', 'Payment methods', 'card', 'settings'], ['#/settings/tax', 'Tax & invoice', 'receipt', 'settings'], ['#/settings/notify', 'Notifications', 'bell', 'settings'], ['#/settings/general', 'General', 'gear', 'settings']]],
  ['Administration', [['#/users', 'Admin users', 'shield', 'users'], ['#/roles', 'Roles & permissions', 'key', 'roles'], ['#/audit', 'Activity log', 'list', 'audit']]]
];
const shut = JSON.parse(localStorage.getItem('mpa_nav') || '{}');
function shell() {
  const u = App.me, ini = u.name.split(/\s+/).map(x => x[0]).join('').slice(0, 2).toUpperCase();
  $('#app').innerHTML = `<div class="shell" id="shell"><aside class="side" aria-label="Admin menu"><div class="brand"><img class="lg" src="/img/brand/icon-192.png" alt=""><span>MYPRINTINGO<small>Admin panel</small></span></div>
  <nav>${NAV.map(([g, items]) => { const L = items.filter(i => can(...String(i[3]).split('.')) && !(i[4] === 'main' && App.me.branch)); return L.length ? `<div class="navg ${shut[g] ? 'shut' : ''}">${g ? `<button data-ng="${esc(g)}" aria-expanded="${!shut[g]}">${esc(g)} ${ic('chev')}</button>` : ''}<div class="navl">${L.map(i => `<a href="${i[0]}" data-nav="${i[0]}">${ic(i[2])}<span>${esc(i[1])}</span>${i[0] === '#/orders' ? '<span class="cnt" id="navOrders" hidden></span>' : ''}</a>`).join('')}</div></div>` : ''; }).join('')}</nav>
  <div class="sidefoot"><a href="/" target="_blank" rel="noopener">${'Open the customer website'} ↗</a><br>Signed in as ${esc(u.role)}</div></aside>
  <div class="main"><header class="top"><button class="iconb burger" id="burger" aria-label="Open menu">${ic('menu')}</button>
   <div class="gs" role="search"><span>${ic('search')}</span><input id="gsq" type="search" placeholder="Search orders, customers, products, coupons…" aria-label="Search the admin panel" autocomplete="off" maxlength="80"><div class="gsr" id="gsr" hidden></div></div>
   <div class="tright"><a class="iconb" href="/" target="_blank" rel="noopener" title="Open website" aria-label="Open the customer website">${ic('ext')}</a>
    <div class="umenu"><button class="iconb" id="bell" aria-label="Notifications" aria-haspopup="true">${ic('bell')}<span class="dot" id="bellN" hidden></span></button><div class="drop npanel" id="npanel" hidden></div></div>
    <div class="umenu"><button class="ubtn" id="ubtn" aria-haspopup="true"><span class="av">${esc(ini)}</span><span class="nm"><b>${esc(u.name)}</b><small>${esc(u.role)}</small></span></button>
     <div class="drop" id="udrop" hidden><div style="padding:8px 10px"><b>${esc(u.name)}</b><div class="small mut">${esc(u.username)} · ${esc(u.role)}</div></div><hr><a href="#/profile">${ic('lock')} Change my password</a><a href="#/notifications">${ic('bell')} Notifications</a><hr><button id="logout">${ic('out')} Sign out</button></div></div></div></header>
   <main class="content" id="view" tabindex="-1"></main></div></div>`;
  $('#burger').onclick = () => $('#shell').classList.toggle('open');
  $('#shell').addEventListener('click', e => { if (e.target.id === 'shell' && $('#shell').classList.contains('open')) $('#shell').classList.remove('open'); const ng = e.target.closest('[data-ng]'); if (ng) { const g = ng.dataset.ng, box = ng.parentElement; box.classList.toggle('shut'); shut[g] = box.classList.contains('shut'); ng.setAttribute('aria-expanded', !shut[g]); localStorage.setItem('mpa_nav', JSON.stringify(shut)); } if (e.target.closest('.navl a')) $('#shell').classList.remove('open'); });
  $('#ubtn').onclick = e => { e.stopPropagation(); $('#udrop').hidden = !$('#udrop').hidden; $('#npanel').hidden = true; };
  $('#bell').onclick = e => { e.stopPropagation(); const p = $('#npanel'); p.hidden = !p.hidden; $('#udrop').hidden = true; if (!p.hidden) drawNotes(true); };
  document.addEventListener('click', e => { if (!e.target.closest('.umenu')) { const a = $('#udrop'), b = $('#npanel'); if (a) a.hidden = true; if (b) b.hidden = true; } if (!e.target.closest('.gs')) { const r = $('#gsr'); if (r) r.hidden = true; } });
  $('#logout').onclick = async () => { if (App.dirty && !(await confirmBox('Leave without saving?', 'You have changes that are not saved.', 'Sign out', true))) return; try { await api('POST', '/logout'); } catch (e) { } App.me = null; renderLogin('You are signed out.'); };
  /* global search */
  let gt = 0, gi = -1;
  $('#gsq').addEventListener('input', e => { clearTimeout(gt); const q = e.target.value.trim(), box = $('#gsr'); if (q.length < 2) { box.hidden = true; return; } gt = setTimeout(async () => { try { const r = await api('GET', '/search' + qs({ q })); gi = -1; box.innerHTML = r.groups.length ? r.groups.map(g => `<h4>${esc(g.module)}</h4>${g.items.map(i => `<a href="${esc(i.link)}">${esc(i.title)}<small>${esc(i.sub)}</small></a>`).join('')}`).join('') : `<div class="empty" style="padding:20px">${ic('search')}<b>No results for “${esc(q)}”</b><span>Try an order number, mobile number or product name.</span></div>`; box.hidden = false; } catch (x) { box.innerHTML = `<div class="alert bad">${esc(x.message)}</div>`; box.hidden = false; } }, 300); });
  $('#gsq').addEventListener('keydown', e => { const L = $$('#gsr a'); if (!L.length) return; if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); gi = (gi + (e.key === 'ArrowDown' ? 1 : -1) + L.length) % L.length; L.forEach((a, i) => a.classList.toggle('on', i === gi)); } if (e.key === 'Enter' && gi >= 0) { L[gi].click(); $('#gsr').hidden = true; } });
  $('#gsr').addEventListener('click', e => { if (e.target.closest('a')) { $('#gsr').hidden = true; $('#gsq').value = ''; } });
}
async function drawNotes(open) {
  if (!can('dashboard')) return;
  try { App.notes = await api('GET', '/notifications', undefined, { quiet: true }); } catch (e) { return; }
  const n = App.notes, b = $('#bellN'); if (b) { b.hidden = !n.unread; b.textContent = n.unread > 9 ? '9+' : n.unread; }
  const p = $('#npanel'); if (p && (open || !p.hidden)) p.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;padding:6px 10px"><b>Notifications</b><a href="#/notifications" class="small">See all</a></div><hr>${n.items.length ? n.items.slice(0, 6).map(x => `<a class="ni" href="${esc(x.link)}">${x.level === 'high' ? badge('Important', 'bad') : x.level === 'warn' ? badge('Check', 'warn') : badge('New', 'info')}<div style="font-weight:600;margin-top:4px">${esc(x.title)}</div><div class="small mut">${esc(x.text)}</div></a>`).join('') : '<div class="empty" style="padding:20px"><b>All clear</b><span>Nothing needs your attention.</span></div>'}`;
  if (open && n.unread) api('POST', '/notifications/seen').then(() => { const b2 = $('#bellN'); if (b2 && !n.items.some(i => i.level === 'high')) b2.hidden = true; }).catch(() => { });
  const urgent = n.items.find(i => i.key === 'new'), no = $('#navOrders'); if (no) { const m = /^(\d+)/.exec(urgent ? urgent.title : ''); no.hidden = !m; if (m) no.textContent = m[1]; }
}
/* page frame: breadcrumbs + title + actions */
const frame = (crumbs, title, sub, acts) => `<nav class="crumbs" aria-label="Breadcrumb"><a href="#/">Dashboard</a>${crumbs.map(([l, h]) => h ? `<span><a href="${h}">${esc(l)}</a></span>` : `<span>${esc(l)}</span>`).join('')}</nav>
 <div class="ph"><div><h1>${esc(title)}</h1>${sub ? `<p>${sub}</p>` : ''}</div><div class="acts">${acts || ''}</div></div>`;
const noAccess = () => `<div class="card"><div class="empty">${ic('lock')}<b>You do not have access to this page</b><span>Your role (${esc(App.me.role)}) cannot open it. Please ask the owner if you need it.</span><a class="b" href="#/">Go to dashboard</a></div></div>`;
let lastHash = location.hash;
async function router() {
  if (!App.me) return;
  if (App.dirty && location.hash !== lastHash) { const h = location.hash; const ok = await confirmBox('Leave without saving?', 'You have changes on this page that are not saved yet.', 'Leave the page', true); if (!ok) { history.replaceState(null, '', lastHash); return; } App.dirty = false; if (location.hash !== h) location.hash = h; }
  lastHash = location.hash; App.dirty = false;
  const p = curPath(), v = $('#view'); if (!v) return;
  $$('.navl a').forEach(a => { const h = a.dataset.nav.slice(1); a.classList.toggle('on', h === '/' ? p === '/' : p === h || p.startsWith(h + '/')); });
  const r = ROUTES.find(x => x.re.test(p));
  if (!r) { v.innerHTML = frame([['Not found']], 'Page not found', '', '') + `<div class="card">${emptyBox('This page does not exist', 'The link may be old.', '<a class="b" href="#/">Go to dashboard</a>')}</div>`; return; }
  if (r.perm && !can(...r.perm.split('.'))) { v.innerHTML = noAccess(); return; }
  const args = p.match(r.re).slice(1).map(decodeURIComponent);
  v.innerHTML = skel(8); window.scrollTo(0, 0);
  try { await r.fn(v, curQ(), ...args); } catch (x) { if (x.code === 'SESSION' || x.code === 'MUST_CHANGE') return; v.innerHTML = `<div class="card"><div class="empty">${ic('alert')}<b>This page could not load</b><span>${esc(x.message)}</span><button class="b" onclick="router()">${ic('refresh')} Try again</button></div></div>`; }
  v.focus({ preventScroll: true });
}
window.addEventListener('hashchange', router);
window.addEventListener('beforeunload', e => { if (App.dirty) { e.preventDefault(); e.returnValue = ''; } });
window.addEventListener('offline', () => toast('You are offline. Changes cannot be saved until the internet is back.', 'warn'));
window.addEventListener('online', () => toast('You are back online.', 'ok'));
window.addEventListener('unhandledrejection', e => { const r = e.reason; e.preventDefault(); if (r instanceof ApiErr) { if (r.code !== 'SESSION' && r.code !== 'MUST_CHANGE') toast(r.message, 'err'); return; } console.error(r); toast('Something on this page stopped working. Please refresh the page.', 'err'); });
window.addEventListener('error', e => { if (!e.message || /^Script error|ResizeObserver/.test(e.message)) return; console.error(e.error || e.message); toast('Something on this page stopped working. Please refresh the page.', 'err'); });

/* ---------- login and forced password change ---------- */
function renderLogin(msg) {
  closeModal(); App.dirty = false;
  $('#app').innerHTML = `<div class="login"><div class="lside"><div class="brand" style="padding:0"><img class="lg" src="/img/brand/icon-192.png" alt=""><span>MYPRINTINGO<small>Admin panel</small></span></div>
  <div><h2>Run the whole shop from one place.</h2><ul><li>Orders, payments, refunds and delivery</li><li>Products, prices, stock and offers</li><li>Customers, pages, settings and staff access</li></ul></div><p class="small">This page is only for MYPRINTINGO staff. Every change is recorded in the activity log.</p></div>
  <div class="lform"><form id="lf" novalidate><div><h1>Sign in</h1><p class="mut" style="margin:4px 0 0">Use your admin username, not your customer mobile number.</p></div>
   ${msg ? `<div class="alert info">${esc(msg)}</div>` : ''}<div id="lerr"></div>
   ${fieldHTML({ k: 'username', label: 'Username', req: true, ac: 'username', maxl: 30 })}${fieldHTML({ k: 'password', label: 'Password', type: 'password', req: true, ac: 'current-password', maxl: 64 })}
   <button class="b p" style="height:42px" id="lgo">Sign in</button><p class="small mut" style="margin:0">Forgot the password? Ask a Super Admin to reset it in Admin users.</p></form></div></div>`;
  const f = $('#lf'), F = [{ k: 'username', label: 'Username', req: true }, { k: 'password', label: 'Password', req: true }];
  setTimeout(() => $('[data-k="username"]', f).focus(), 30);
  f.onsubmit = async e => { e.preventDefault(); $('#lerr').innerHTML = ''; if (!checkForm(f, F)) return; const done = busy($('#lgo'), 'Signing in…');
    try { const r = await api('POST', '/login', readForm(f, F), { quiet: true }); App.me = r.me; await boot(); } catch (x) { done(); showErr(f, x, $('#lerr')); } };
}
function renderMustChange() {
  closeModal();
  $('#app').innerHTML = `<div class="login"><div class="lside"><div class="brand" style="padding:0"><img class="lg" src="/img/brand/icon-192.png" alt=""><span>MYPRINTINGO<small>Admin panel</small></span></div><div><h2>Set your own password</h2><p>This account still has a temporary password. Choose a new one that only you know.</p></div><p></p></div>
  <div class="lform"><form id="pf" novalidate><h1>Choose a new password</h1><div id="perr"></div>${pwFields()}<button class="b p" style="height:42px" id="pgo">Save and continue</button><button class="b g" type="button" id="pout">Sign out</button></form></div></div>`;
  const f = $('#pf');
  f.onsubmit = async e => { e.preventDefault(); if (!checkForm(f, PWF)) return; const done = busy($('#pgo'), 'Saving…'); try { const r = await api('POST', '/me/password', readForm(f, PWF)); App.me = r.me; toast('Password changed.', 'ok'); await boot(); } catch (x) { done(); showErr(f, x, $('#perr')); } };
  $('#pout').onclick = async () => { try { await api('POST', '/logout'); } catch (e) { } renderLogin('You are signed out.'); };
}
const PWF = [{ k: 'current', label: 'Current password', type: 'password', req: true, ac: 'current-password' }, { k: 'next', label: 'New password', type: 'password', req: true, ac: 'new-password', hint: 'At least 8 characters with letters and numbers.' }, { k: 'confirm', label: 'New password again', type: 'password', req: true, ac: 'new-password' }];
const pwFields = () => PWF.map(f => fieldHTML(f)).join('');

let noteT = 0;
async function boot() {
  try { const r = await api('GET', '/me', undefined, { quiet: true }); App.me = r.me; App.modules = r.modules; App.actions = r.actions; App.help = r.help; }
  catch (x) { if (x.code === 'MUST_CHANGE') return renderMustChange(); return renderLogin(x.code === 'SESSION' ? '' : x.message); }
  if (App.me.mustChange) return renderMustChange();
  shell(); lastHash = location.hash; await router(); drawNotes(); clearInterval(noteT); noteT = setInterval(drawNotes, 60000);
}

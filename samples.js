// Samples (design proofs) to the customer on WhatsApp: the shop uploads the sample picture on the order page,
// then one tap opens WhatsApp to the customer's number with a private link. The link shows the picture(s) with
// "Approve" and "Ask for changes"; the answer comes back to the order page and the admin bell.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

module.exports = function samples(app, X) {
  const { db, J, bad, body, V, UPLOADS, orderOut, store } = X;
  db.exec('CREATE TABLE IF NOT EXISTS samples (id INTEGER PRIMARY KEY AUTOINCREMENT, order_id TEXT NOT NULL, token TEXT NOT NULL UNIQUE, files TEXT NOT NULL, note TEXT, status TEXT NOT NULL DEFAULT \'sent\', reply TEXT, created INTEGER NOT NULL, by TEXT, decided_at INTEGER, opened_at INTEGER, seen INTEGER NOT NULL DEFAULT 0)');
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const byTok = t => { t = String(t || ''); return /^[\w-]{24,64}$/.test(t) ? db.prepare('SELECT * FROM samples WHERE token=?').get(t) : null; };
  const site = req => 'https://' + (String(req.get('host') || '').replace(/[^\w.:-]/g, '') || 'www.myprintingo.com');
  const audit = (entity, summary) => db.prepare('INSERT INTO audit (t, user_name, module, action, entity, summary, ip) VALUES (?,?,?,?,?,?,?)').run(Date.now(), 'Customer', 'orders', 'sample', entity, summary, 'customer');
  /* photo albums: the design can be many page pictures or one PDF, and 2 rounds of changes are free */
  const FREE_ROUNDS = 2;
  const isAlb = o => (o.items || []).some(i => i && i.al);
  const roundsUsed = id => db.prepare("SELECT COUNT(*) n FROM samples WHERE order_id=? AND status='changes'").get(id).n;
  const waText = (o, url, note) => `Hello ${o.name || ''}, this is MYPRINTINGO. Here is the sample for your order ${o.id}.${note ? ' ' + note : ''}\n\nPlease open the link, check it and tap Approve or Ask for changes:\n${url}`;
  const waLink = (mobile, text) => `https://wa.me/91${String(mobile || '').replace(/\D/g, '').slice(-10)}?text=${encodeURIComponent(text)}`;

  /* ---------- the customer's page ---------- */
  const page = (s, o, msg) => {
    const files = J(s.files, []), C = store.getS('contact', {}), done = s.status !== 'sent', open = !['delivered', 'cancelled'].includes(o.status), alb = isAlb(o), used = alb ? roundsUsed(o.id) : 0, left = Math.max(0, FREE_ROUNDS - used), noMore = alb && left === 0 && s.status !== 'changes';
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Sample for order ${esc(o.id)} · MYPRINTINGO</title>
<meta property="og:title" content="Sample for your order ${esc(o.id)}"><meta property="og:description" content="Please check and approve your sample."><meta property="og:image" content="/s/${esc(s.token)}/1">
<style>body{margin:0;background:#f3f4f7;font:16px/1.45 system-ui,Arial,sans-serif;color:#111}.w{max-width:640px;margin:0 auto;padding:14px}.hd{background:#111114;padding:14px 18px;border-radius:14px 14px 0 0}.hd img{height:30px;display:block}.c{background:#fff;border-radius:0 0 14px 14px;padding:18px;border:1px solid #e5e7eb}h1{font-size:21px;margin:0 0 4px}.m{color:#555;font-size:14px}.pic{margin:14px 0;border:1px solid #eee;border-radius:12px;overflow:hidden;background:#fafafa}.pic img{width:100%;display:block}.b{display:block;width:100%;box-sizing:border-box;border:0;border-radius:12px;padding:15px;font:700 17px system-ui,Arial;cursor:pointer;margin-top:10px}.ok{background:#16a34a;color:#fff}.ch{background:#fff;color:#111;border:2px solid #111}textarea{width:100%;box-sizing:border-box;border:1.5px solid #ccc;border-radius:10px;padding:10px;font:inherit;min-height:90px;margin-top:10px}.st{padding:12px;border-radius:10px;font-weight:700;margin:12px 0}.g{background:#dcfce7;color:#14532d}.y{background:#fef3c7;color:#713f12}.note{background:#f8f9fb;border-radius:10px;padding:10px;font-size:14px}.f{font-size:12px;color:#777;margin-top:16px}</style></head>
<body><div class="w"><div class="hd"><img src="/img/brand/logo-h-dark.png" alt="MYPRINTINGO"></div><div class="c">
<h1>Your sample is ready</h1><div class="m">Order <b>${esc(o.id)}</b> · ${esc(o.name || '')}</div>
${s.note ? `<p class="note">${esc(s.note)}</p>` : ''}
${alb ? `<div class="m" style="margin-top:6px">Photo album design · ${files.length} file${files.length > 1 ? 's' : ''} · tap a page to see it bigger</div>` : ''}${files.map((f, i) => /\.pdf$/i.test(f) ? `<div class="pic"><a class="b" style="background:#13294B;color:#fff" href="/s/${esc(s.token)}/${i + 1}" target="_blank" rel="noopener">📖 Open the album design (PDF)</a></div>` : `<div class="pic"><a href="/s/${esc(s.token)}/${i + 1}" target="_blank"><img src="/s/${esc(s.token)}/${i + 1}" alt="${alb ? 'Album page' : 'Sample'} ${i + 1}" loading="lazy"></a></div>`).join('')}
${msg ? `<div class="st g">${esc(msg)}</div>` : ''}
${done ? `<div class="st ${s.status === 'approved' ? 'g' : 'y'}">${s.status === 'approved' ? '✓ You approved this sample. We will print it now.' : '✎ You asked for changes. We will send a new sample.'}${s.reply ? `<div style="font-weight:400;margin-top:6px">“${esc(s.reply)}”</div>` : ''}</div>` : ''}
${open ? `<form method="post" action="/s/${esc(s.token)}"><button class="b ok" name="decision" value="approved">✓ Approve, print it</button>
${noMore ? `<p class="note">Your ${FREE_ROUNDS} free rounds of changes are used. For more changes, please WhatsApp us on ${esc(C.phone || '')} (more changes may cost extra).</p>` : `${alb ? `<p class="m" style="text-align:center">${s.status === 'changes' ? `Free changes left: ${left} of ${FREE_ROUNDS}` : `Free changes left: ${left} of ${FREE_ROUNDS} · write the page number and what to change`}</p>` : ''}<details ${s.status === 'changes' ? 'open' : ''}><summary class="b ch" style="list-style:none;text-align:center">✎ Ask for changes</summary><textarea name="reply" maxlength="500" placeholder="${alb ? 'e.g. Page 8: use the photo with mummy in the middle' : 'Write what to change, e.g. make the name bigger'}">${s.status === 'changes' ? esc(s.reply || '') : ''}</textarea><button class="b ch" name="decision" value="changes">Send changes</button></details>`}</form>` : '<p class="m">This order is finished.</p>'}
<p class="f">Questions? Call or WhatsApp ${esc(C.phone || '')}. This page is only for you; please do not share the link.</p></div></div></body></html>`;
  };
  const getAll = (req, res) => { const s = byTok(req.params.token); if (!s) { res.status(404).type('html').send('<!doctype html><meta name="viewport" content="width=device-width"><p style="font:18px system-ui;padding:30px">This sample link is not valid. Please ask MYPRINTINGO for a new link.</p>'); return null; } const r = db.prepare('SELECT * FROM orders WHERE id=?').get(s.order_id); if (!r) { res.status(404).send('Order not found'); return null; } return { s, o: orderOut(r) }; };
  app.get('/s/:token', (req, res) => { const x = getAll(req, res); if (!x) return; if (!x.s.opened_at) db.prepare('UPDATE samples SET opened_at=? WHERE id=?').run(Date.now(), x.s.id); res.set('Cache-Control', 'no-store').type('html').send(page(x.s, x.o)); });
  app.get('/s/:token/:n', (req, res) => { const s = byTok(req.params.token), n = parseInt(req.params.n, 10); if (!s) return res.status(404).end(); const f = J(s.files, [])[n - 1]; if (!f) return res.status(404).end(); const p = path.join(UPLOADS, path.basename(s.order_id), path.basename(f)); if (!fs.existsSync(p)) return res.status(404).end(); res.set('Cache-Control', 'private, max-age=3600'); if (/\.pdf$/i.test(f)) res.set('Content-Disposition', 'inline; filename="album-design.pdf"'); res.sendFile(p); });
  app.post('/s/:token', require('express').urlencoded({ extended: false, limit: '20kb' }), (req, res) => {
    const x = getAll(req, res); if (!x) return; const { s, o } = x;
    if (['delivered', 'cancelled'].includes(o.status)) return res.type('html').send(page(s, o));
    const d = req.body && req.body.decision === 'approved' ? 'approved' : req.body && req.body.decision === 'changes' ? 'changes' : null;
    const reply = V.squash(req.body && req.body.reply).slice(0, 500);
    if (!d) return res.type('html').send(page(s, o));
    if (d === 'changes' && isAlb(o) && s.status !== 'changes' && roundsUsed(o.id) >= FREE_ROUNDS) return res.type('html').send(page(s, o));
    if (d === 'changes' && reply.length < 3) return res.type('html').send(page(s, o, '').replace('<form', '<div class="st y">Please write what to change.</div><form'));
    db.prepare('UPDATE samples SET status=?, reply=?, decided_at=?, seen=0 WHERE id=?').run(d, d === 'changes' ? reply : '', Date.now(), s.id);
    audit(o.id, d === 'approved' ? `Customer APPROVED sample #${s.id}` : `Customer asked for CHANGES on sample #${s.id}: ${reply}`);
    res.type('html').send(page(byTok(s.token), o, d === 'approved' ? 'Thank you! We will print it now.' : 'Thank you! We will send you a new sample.'));
  });

  /* ---------- admin ---------- */
  function admin(R, A) {
    const { need, H, log, UserError, multer } = A;
    const up = multer({ dest: require('os').tmpdir(), limits: { fileSize: 40 * 1048576, files: 40 } }); /* to disk, not memory: an album design can be 40 pages */
    const out = (s, req) => { const url = site(req) + '/s/' + s.token, o = orderOut(db.prepare('SELECT * FROM orders WHERE id=?').get(s.order_id)); return Object.assign({}, s, { files: J(s.files, []), url, wa: waLink(o.mobile, waText(o, url, s.note)), text: waText(o, url, s.note) }); };
    R.get('/orders/:id/samples', need('orders', 'view'), need('photos', 'view'), (req, res) => {
      const L = db.prepare('SELECT * FROM samples WHERE order_id=? ORDER BY id DESC').all(String(req.params.id)); db.prepare('UPDATE samples SET seen=1 WHERE order_id=?').run(String(req.params.id));
      res.json({ rows: L.map(s => out(s, req)) });
    });
    R.post('/orders/:id/samples', need('orders', 'edit'), need('photos', 'view'), (req, res) => up.array('files', 40)(req, res, err => H((req, res) => {
      const tmp = req.files || [], rmTmp = () => tmp.forEach(f => fs.rm(f.path, { force: true }, () => {}));
      try {
      if (err) throw new UserError(err.code === 'LIMIT_FILE_SIZE' ? 'Each file can be up to 40 MB.' : err.code === 'LIMIT_FILE_COUNT' ? 'Up to 40 files at a time.' : 'The pictures could not be uploaded.', 'files', 400);
      const r = db.prepare('SELECT * FROM orders WHERE id=?').get(String(req.params.id)); if (!r) throw new UserError('This order was not found.', null, 404, 'NOT_FOUND');
      if (['cancelled'].includes(r.status)) throw new UserError('This order is cancelled.', 'files');
      const F = req.files || []; if (!F.length) throw new UserError('Please choose the sample picture.', 'files');
      const note = V.squash((req.body || {}).note).slice(0, 300), dir = path.join(UPLOADS, r.id); fs.mkdirSync(dir, { recursive: true });
      const alb = isAlb(orderOut(r));
      if (!alb && F.length > 4) throw new UserError('Up to 4 pictures at a time.', 'files');
      const head = f => { const b = Buffer.alloc(12), fd = fs.openSync(f.path, 'r'); try { fs.readSync(fd, b, 0, 12, 0); } finally { fs.closeSync(fd); } return b; };
      const kinds = F.map(f => { const b = head(f), ext = b[0] === 0xff && b[1] === 0xd8 ? 'jpg' : b[0] === 0x89 && b[1] === 0x50 ? 'png' : b.slice(8, 12).toString() === 'WEBP' ? 'webp' : alb && b.slice(0, 5).toString() === '%PDF-' ? 'pdf' : '';
        if (!ext) throw new UserError(alb ? `“${f.originalname}” is not a JPG, PNG, WEBP picture or a PDF.` : `“${f.originalname}” is not a JPG, PNG or WEBP picture.`, 'files');
        if (ext !== 'pdf' && f.size > 15 * 1048576) throw new UserError(`“${f.originalname}” is over 15 MB. Please save the picture smaller.`, 'files'); return ext; });
      if (F.reduce((t, f) => t + f.size, 0) > 300 * 1048576) throw new UserError('All files together can be up to 300 MB. Please send a smaller PDF or fewer pages.', 'files');
      const stamp = Date.now().toString(36), names = F.map((f, i) => { const n = `sample_${stamp}_${String(i + 1).padStart(2, '0')}.${kinds[i]}`; fs.copyFileSync(f.path, path.join(dir, n)); return n; });
      const token = crypto.randomBytes(24).toString('base64url');
      const x = db.prepare('INSERT INTO samples (order_id, token, files, note, status, created, by, seen) VALUES (?,?,?,?,?,?,?,1)').run(r.id, token, JSON.stringify(names), note, 'sent', Date.now(), req.admin.name);
      log(req, 'orders', 'sample', r.id, `Sample #${x.lastInsertRowid} made (${names.length} file${names.length > 1 ? 's' : ''}) to send on WhatsApp`);
      res.json(out(db.prepare('SELECT * FROM samples WHERE id=?').get(x.lastInsertRowid), req));
      } finally { rmTmp(); }
    })(req, res)));
    /* Sales › Album orders: every photo album order on one board, by stage */
    R.get('/albums', need('orders', 'view'), H((req, res) => {
      const since = Date.now() - 180 * 864e5, du = d => { let t = 0; try { for (const f of fs.readdirSync(d)) { const st = fs.statSync(path.join(d, f)); if (st.isFile()) t += st.size; } } catch (e) { } return t; };
      const rows = db.prepare("SELECT * FROM orders WHERE created > ? AND status <> 'cancelled' ORDER BY created DESC LIMIT 2000").all(since).map(orderOut).filter(isAlb).map(o => {
        const L = db.prepare('SELECT id, status, created, decided_at, opened_at, reply FROM samples WHERE order_id=? ORDER BY id DESC').all(o.id), last = L[0];
        const stage = ['ready', 'out', 'delivered'].includes(o.status) ? 'done' : last && last.status === 'approved' ? 'print' : last && last.status === 'changes' ? 'changes' : last ? 'waiting' : 'design';
        const A = (o.items || []).filter(i => i && i.al);
        return { id: o.id, name: o.name || '', mobile: o.mobile, created: o.created, status: o.status, stage, albums: A.map(i => ({ name: i.name, opt: i.opt, n: i.n, link: i.al.link || '' })), txt: A.map(i => i.txt).filter(Boolean).join(' · '),
          photos: A.reduce((t, i) => t + (i.files || []).length, 0), rounds: L.filter(x => x.status === 'changes').length, samples: L.length, last: last ? { status: last.status, at: last.decided_at || last.created, opened: !!last.opened_at, reply: last.reply || '' } : null,
          bytes: du(path.join(UPLOADS, path.basename(o.id))) };
      });
      res.json({ rows, free: FREE_ROUNDS, bytes: rows.reduce((t, r) => t + r.bytes, 0) });
    }));
    R.post('/samples/:id/sent', need('orders', 'edit'), H((req, res) => { const s = db.prepare('SELECT * FROM samples WHERE id=?').get(+req.params.id); if (!s) throw new UserError('Not found', null, 404); log(req, 'orders', 'sample', s.order_id, `Sample #${s.id} sent to the customer on WhatsApp`); res.json({ ok: true }); }));
  }
  /* for the admin bell */
  const pending = () => db.prepare("SELECT order_id, status FROM samples WHERE seen=0 AND status IN ('approved','changes') ORDER BY decided_at DESC").all();
  return { admin, pending };
};

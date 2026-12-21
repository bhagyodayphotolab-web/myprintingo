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
  const waText = (o, url, note) => `Hello ${o.name || ''}, this is MYPRINTINGO. Here is the sample for your order ${o.id}.${note ? ' ' + note : ''}\n\nPlease open the link, check it and tap Approve or Ask for changes:\n${url}`;
  const waLink = (mobile, text) => `https://wa.me/91${String(mobile || '').replace(/\D/g, '').slice(-10)}?text=${encodeURIComponent(text)}`;

  /* ---------- the customer's page ---------- */
  const page = (s, o, msg) => {
    const files = J(s.files, []), C = store.getS('contact', {}), done = s.status !== 'sent', open = !['delivered', 'cancelled'].includes(o.status);
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Sample for order ${esc(o.id)} · MYPRINTINGO</title>
<meta property="og:title" content="Sample for your order ${esc(o.id)}"><meta property="og:description" content="Please check and approve your sample."><meta property="og:image" content="/s/${esc(s.token)}/1">
<style>body{margin:0;background:#f3f4f7;font:16px/1.45 system-ui,Arial,sans-serif;color:#111}.w{max-width:640px;margin:0 auto;padding:14px}.hd{background:#111114;padding:14px 18px;border-radius:14px 14px 0 0}.hd img{height:30px;display:block}.c{background:#fff;border-radius:0 0 14px 14px;padding:18px;border:1px solid #e5e7eb}h1{font-size:21px;margin:0 0 4px}.m{color:#555;font-size:14px}.pic{margin:14px 0;border:1px solid #eee;border-radius:12px;overflow:hidden;background:#fafafa}.pic img{width:100%;display:block}.b{display:block;width:100%;box-sizing:border-box;border:0;border-radius:12px;padding:15px;font:700 17px system-ui,Arial;cursor:pointer;margin-top:10px}.ok{background:#16a34a;color:#fff}.ch{background:#fff;color:#111;border:2px solid #111}textarea{width:100%;box-sizing:border-box;border:1.5px solid #ccc;border-radius:10px;padding:10px;font:inherit;min-height:90px;margin-top:10px}.st{padding:12px;border-radius:10px;font-weight:700;margin:12px 0}.g{background:#dcfce7;color:#14532d}.y{background:#fef3c7;color:#713f12}.note{background:#f8f9fb;border-radius:10px;padding:10px;font-size:14px}.f{font-size:12px;color:#777;margin-top:16px}</style></head>
<body><div class="w"><div class="hd"><img src="/img/brand/logo-h-dark.png" alt="MYPRINTINGO"></div><div class="c">
<h1>Your sample is ready</h1><div class="m">Order <b>${esc(o.id)}</b> · ${esc(o.name || '')}</div>
${s.note ? `<p class="note">${esc(s.note)}</p>` : ''}
${files.map((f, i) => `<div class="pic"><a href="/s/${esc(s.token)}/${i + 1}" target="_blank"><img src="/s/${esc(s.token)}/${i + 1}" alt="Sample ${i + 1}" loading="lazy"></a></div>`).join('')}
${msg ? `<div class="st g">${esc(msg)}</div>` : ''}
${done ? `<div class="st ${s.status === 'approved' ? 'g' : 'y'}">${s.status === 'approved' ? '✓ You approved this sample. We will print it now.' : '✎ You asked for changes. We will send a new sample.'}${s.reply ? `<div style="font-weight:400;margin-top:6px">“${esc(s.reply)}”</div>` : ''}</div>` : ''}
${open ? `<form method="post" action="/s/${esc(s.token)}"><button class="b ok" name="decision" value="approved">✓ Approve, print it</button>
<details ${s.status === 'changes' ? 'open' : ''}><summary class="b ch" style="list-style:none;text-align:center">✎ Ask for changes</summary><textarea name="reply" maxlength="500" placeholder="Write what to change, e.g. make the name bigger">${s.status === 'changes' ? esc(s.reply || '') : ''}</textarea><button class="b ch" name="decision" value="changes">Send changes</button></details></form>` : '<p class="m">This order is finished.</p>'}
<p class="f">Questions? Call or WhatsApp ${esc(C.phone || '')}. This page is only for you; please do not share the link.</p></div></div></body></html>`;
  };
  const getAll = (req, res) => { const s = byTok(req.params.token); if (!s) { res.status(404).type('html').send('<!doctype html><meta name="viewport" content="width=device-width"><p style="font:18px system-ui;padding:30px">This sample link is not valid. Please ask MYPRINTINGO for a new link.</p>'); return null; } const r = db.prepare('SELECT * FROM orders WHERE id=?').get(s.order_id); if (!r) { res.status(404).send('Order not found'); return null; } return { s, o: orderOut(r) }; };
  app.get('/s/:token', (req, res) => { const x = getAll(req, res); if (!x) return; if (!x.s.opened_at) db.prepare('UPDATE samples SET opened_at=? WHERE id=?').run(Date.now(), x.s.id); res.set('Cache-Control', 'no-store').type('html').send(page(x.s, x.o)); });
  app.get('/s/:token/:n', (req, res) => { const s = byTok(req.params.token), n = parseInt(req.params.n, 10); if (!s) return res.status(404).end(); const f = J(s.files, [])[n - 1]; if (!f) return res.status(404).end(); const p = path.join(UPLOADS, path.basename(s.order_id), path.basename(f)); if (!fs.existsSync(p)) return res.status(404).end(); res.set('Cache-Control', 'private, max-age=3600'); res.sendFile(p); });
  app.post('/s/:token', require('express').urlencoded({ extended: false, limit: '20kb' }), (req, res) => {
    const x = getAll(req, res); if (!x) return; const { s, o } = x;
    if (['delivered', 'cancelled'].includes(o.status)) return res.type('html').send(page(s, o));
    const d = req.body && req.body.decision === 'approved' ? 'approved' : req.body && req.body.decision === 'changes' ? 'changes' : null;
    const reply = V.squash(req.body && req.body.reply).slice(0, 500);
    if (!d) return res.type('html').send(page(s, o));
    if (d === 'changes' && reply.length < 3) return res.type('html').send(page(s, o, '').replace('<form', '<div class="st y">Please write what to change.</div><form'));
    db.prepare('UPDATE samples SET status=?, reply=?, decided_at=?, seen=0 WHERE id=?').run(d, d === 'changes' ? reply : '', Date.now(), s.id);
    audit(o.id, d === 'approved' ? `Customer APPROVED sample #${s.id}` : `Customer asked for CHANGES on sample #${s.id}: ${reply}`);
    res.type('html').send(page(byTok(s.token), o, d === 'approved' ? 'Thank you! We will print it now.' : 'Thank you! We will send you a new sample.'));
  });

  /* ---------- admin ---------- */
  function admin(R, A) {
    const { need, H, log, UserError, multer } = A;
    const up = multer({ storage: multer.memoryStorage(), limits: { fileSize: 15 * 1048576, files: 4 } });
    const out = (s, req) => { const url = site(req) + '/s/' + s.token, o = orderOut(db.prepare('SELECT * FROM orders WHERE id=?').get(s.order_id)); return Object.assign({}, s, { files: J(s.files, []), url, wa: waLink(o.mobile, waText(o, url, s.note)), text: waText(o, url, s.note) }); };
    R.get('/orders/:id/samples', need('orders', 'view'), need('photos', 'view'), (req, res) => {
      const L = db.prepare('SELECT * FROM samples WHERE order_id=? ORDER BY id DESC').all(String(req.params.id)); db.prepare('UPDATE samples SET seen=1 WHERE order_id=?').run(String(req.params.id));
      res.json({ rows: L.map(s => out(s, req)) });
    });
    R.post('/orders/:id/samples', need('orders', 'edit'), need('photos', 'view'), (req, res) => up.array('files', 4)(req, res, err => H((req, res) => {
      if (err) throw new UserError(err.code === 'LIMIT_FILE_SIZE' ? 'Each picture can be up to 15 MB.' : err.code === 'LIMIT_FILE_COUNT' ? 'Up to 4 pictures at a time.' : 'The pictures could not be uploaded.', 'files', 400);
      const r = db.prepare('SELECT * FROM orders WHERE id=?').get(String(req.params.id)); if (!r) throw new UserError('This order was not found.', null, 404, 'NOT_FOUND');
      if (['cancelled'].includes(r.status)) throw new UserError('This order is cancelled.', 'files');
      const F = req.files || []; if (!F.length) throw new UserError('Please choose the sample picture.', 'files');
      const note = V.squash((req.body || {}).note).slice(0, 300), dir = path.join(UPLOADS, r.id); fs.mkdirSync(dir, { recursive: true });
      const stamp = Date.now().toString(36), names = F.map((f, i) => { const b = f.buffer, ext = b[0] === 0xff && b[1] === 0xd8 ? 'jpg' : b[0] === 0x89 && b[1] === 0x50 ? 'png' : b.slice(8, 12).toString() === 'WEBP' ? 'webp' : ''; if (!ext) throw new UserError(`“${f.originalname}” is not a JPG, PNG or WEBP picture.`, 'files'); const n = `sample_${stamp}_${i + 1}.${ext}`; fs.writeFileSync(path.join(dir, n), b); return n; });
      const token = crypto.randomBytes(24).toString('base64url');
      const x = db.prepare('INSERT INTO samples (order_id, token, files, note, status, created, by, seen) VALUES (?,?,?,?,?,?,?,1)').run(r.id, token, JSON.stringify(names), note, 'sent', Date.now(), req.admin.name);
      log(req, 'orders', 'sample', r.id, `Sample #${x.lastInsertRowid} made (${names.length} picture${names.length > 1 ? 's' : ''}) to send on WhatsApp`);
      res.json(out(db.prepare('SELECT * FROM samples WHERE id=?').get(x.lastInsertRowid), req));
    })(req, res)));
    R.post('/samples/:id/sent', need('orders', 'edit'), H((req, res) => { const s = db.prepare('SELECT * FROM samples WHERE id=?').get(+req.params.id); if (!s) throw new UserError('Not found', null, 404); log(req, 'orders', 'sample', s.order_id, `Sample #${s.id} sent to the customer on WhatsApp`); res.json({ ok: true }); }));
  }
  /* for the admin bell */
  const pending = () => db.prepare("SELECT order_id, status FROM samples WHERE seen=0 AND status IN ('approved','changes') ORDER BY decided_at DESC").all();
  return { admin, pending };
};

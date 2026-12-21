// Payment records (ledger) for every Razorpay payment: website orders and Besnu cards.
// Keeps payment id, order id, amount, method, status, fee, GST, failure reason and any problem
// (amount mismatch, second payment for a paid order, payment with no order). Webhook events are
// remembered so the same event is never processed twice. The admin Payments page reads from here.
module.exports = function payments(X) {
  const { db, J, RZP } = X;
  db.exec(`CREATE TABLE IF NOT EXISTS payments (
    id INTEGER PRIMARY KEY AUTOINCREMENT, gateway TEXT NOT NULL DEFAULT 'razorpay', kind TEXT, ref TEXT, gw_order TEXT, gw_payment TEXT UNIQUE,
    amount INTEGER, currency TEXT, method TEXT, status TEXT, sig_ok INTEGER DEFAULT 0, fee INTEGER, tax INTEGER, fail_code TEXT, fail_desc TEXT,
    issue TEXT, reviewed INTEGER, review_note TEXT, refunded INTEGER DEFAULT 0, source TEXT, created INTEGER, updated INTEGER, paid_at INTEGER);
  CREATE INDEX IF NOT EXISTS payments_ref ON payments(ref);
  CREATE INDEX IF NOT EXISTS payments_created ON payments(created);
  CREATE TABLE IF NOT EXISTS pay_events (event_id TEXT PRIMARY KEY, event TEXT, received INTEGER);`);
  const now = () => Date.now();
  const auth = () => { const Z = RZP(); return 'Basic ' + Buffer.from(Z.key + ':' + Z.secret).toString('base64'); };

  /* add or update one payment; fields left out keep their old value */
  function record(p) {
    const t = now(), ex = p.gw_payment ? db.prepare('SELECT * FROM payments WHERE gw_payment=?').get(p.gw_payment) : null;
    const v = Object.assign({}, ex || {}, Object.fromEntries(Object.entries(p).filter(([, x]) => x !== undefined && x !== null && x !== '')));
    if (ex && ex.issue && !p.issue) v.issue = ex.issue;            // a problem once found stays until reviewed
    if (ex && ex.sig_ok) v.sig_ok = 1;
    if (ex && ex.status === 'captured' && p.status === 'failed') v.status = 'captured';
    if (!ex && /^(captured|paid)$/.test(v.status || '')) v.paid_at = t;
    if (ex && !ex.paid_at && /^(captured|paid)$/.test(v.status || '')) v.paid_at = t;
    const cols = ['gateway', 'kind', 'ref', 'gw_order', 'gw_payment', 'amount', 'currency', 'method', 'status', 'sig_ok', 'fee', 'tax', 'fail_code', 'fail_desc', 'issue', 'refunded', 'source', 'paid_at'];
    if (ex) db.prepare(`UPDATE payments SET ${cols.map(c => c + '=?').join(', ')}, updated=? WHERE id=?`).run(...cols.map(c => v[c] == null ? null : v[c]), t, ex.id);
    else db.prepare(`INSERT INTO payments (${cols.join(', ')}, created, updated) VALUES (${cols.map(() => '?').join(', ')}, ?, ?)`).run(...cols.map(c => v[c] == null ? (c === 'gateway' ? 'razorpay' : null) : v[c]), t, t);
    return db.prepare('SELECT * FROM payments WHERE gw_payment=?').get(v.gw_payment);
  }
  /* failed attempt reported by the customer's browser (Razorpay may not give a payment id) */
  function failedAttempt(p) {
    if (p.gw_payment) return record(Object.assign({ status: 'failed', source: 'checkout' }, p));
    const t = now(); db.prepare("INSERT INTO payments (gateway, kind, ref, gw_order, amount, currency, status, fail_code, fail_desc, source, created, updated) VALUES ('razorpay',?,?,?,?,'INR','failed',?,?,'checkout',?,?)").run(p.kind, p.ref, p.gw_order || null, p.amount || null, p.fail_code || null, p.fail_desc || null, t, t);
  }
  const seen = id => !!(id && db.prepare('SELECT 1 FROM pay_events WHERE event_id=?').get(id));
  const markEvent = (id, ev) => { db.prepare('INSERT OR IGNORE INTO pay_events (event_id, event, received) VALUES (?,?,?)').run(id || ('noid-' + now() + Math.random()), ev || '', now()); };
  const lastEvent = () => (db.prepare('SELECT MAX(received) t FROM pay_events').get() || {}).t || 0;

  /* after a verified payment, ask Razorpay for method, fee and GST, and check the amount */
  async function enrich(paymentId, expectPaise) {
    const Z = RZP(); if (!Z.on || !paymentId) return;
    try {
      const x = await fetch('https://api.razorpay.com/v1/payments/' + encodeURIComponent(paymentId), { headers: { Authorization: auth() } });
      if (!x.ok) return; const p = await x.json();
      record({ gw_payment: p.id, gw_order: p.order_id, amount: p.amount, currency: p.currency, method: p.method, status: p.status, fee: p.fee, tax: p.tax, issue: expectPaise && (p.amount !== expectPaise || p.currency !== 'INR') ? 'mismatch' : undefined });
    } catch (e) { }
  }

  /* ---------- admin ---------- */
  function admin(R, A) {
    const { need, H, log, UserError, getOrder } = A;
    const ownerOnly = (req) => { if (req.admin.branch) throw new UserError('Payments are only for the main office.', null, 403, 'FORBIDDEN'); };
    const out = r => ({ id: r.id, kind: r.kind, ref: r.ref, gwOrder: r.gw_order, gwPayment: r.gw_payment, amount: r.amount == null ? null : r.amount / 100, currency: r.currency || 'INR', method: r.method || '', status: r.status || '', verified: !!r.sig_ok, fee: r.fee == null ? null : r.fee / 100, tax: r.tax == null ? null : r.tax / 100, failCode: r.fail_code || '', failDesc: r.fail_desc || '', issue: r.issue || '', reviewed: r.reviewed || 0, reviewNote: r.review_note || '', refunded: (r.refunded || 0) / 100, created: r.created, paidAt: r.paid_at || 0 });
    const range = q => { const d = new Date(); d.setHours(0, 0, 0, 0); const from = q.from ? new Date(q.from + 'T00:00:00').getTime() : d.getTime() - 29 * 864e5, to = q.to ? new Date(q.to + 'T23:59:59').getTime() : Date.now(); return [isNaN(from) ? 0 : from, isNaN(to) ? Date.now() : to]; };
    const ok = "status IN ('captured','paid','refunded')";

    R.get('/payments/summary', need('finance', 'view'), H((req, res) => {
      ownerOnly(req);
      const d = new Date(); d.setHours(0, 0, 0, 0); const today = d.getTime(); d.setDate(1); const month = d.getTime();
      const sum = from => db.prepare(`SELECT COUNT(*) n, COALESCE(SUM(amount),0) amt, COALESCE(SUM(fee),0) fee, COALESCE(SUM(tax),0) tax, COALESCE(SUM(refunded),0) ref FROM payments WHERE ${ok} AND COALESCE(paid_at, created)>=?`).get(from);
      const T = sum(today), M = sum(month), cnt = s => db.prepare('SELECT COUNT(*) n FROM payments WHERE status=? AND created>=?').get(s, month).n;
      const pend = db.prepare("SELECT COUNT(*) n, COALESCE(SUM(total),0) s FROM orders WHERE status='pending' AND pay_mode='online'").get();
      const issues = db.prepare("SELECT COUNT(*) n FROM payments WHERE issue IS NOT NULL AND issue!='' AND (reviewed IS NULL OR reviewed=0)").get().n;
      const Z = RZP(), key = Z.key || '';
      const ordRef = from => { let n = 0; for (const o of db.prepare("SELECT refunds FROM orders WHERE refunds IS NOT NULL AND refunds!='[]'").all()) for (const r of J(o.refunds, [])) if (r.t >= from && r.method === 'razorpay' && r.status !== 'failed') n += (r.amount || 0) * 100; return n; };
      T.ref += ordRef(today); M.ref += ordRef(month);
      const net = x => (x.amt - x.fee - x.ref) / 100;
      res.json({
        today: { count: T.n, amount: T.amt / 100, fee: T.fee / 100, gst: T.tax / 100, refunds: T.ref / 100, net: net(T) },
        month: { count: M.n, amount: M.amt / 100, fee: M.fee / 100, gst: M.tax / 100, refunds: M.ref / 100, net: net(M), failed: cnt('failed') },
        pending: { orders: pend.n, amount: pend.s }, issues,
        gateway: { name: 'Razorpay', on: Z.on, mode: /^rzp_live_/.test(key) ? 'live' : /^rzp_test_/.test(key) ? 'test' : (key ? 'unknown' : 'none'), key: key ? key.slice(0, 9) + '••••' + key.slice(-4) : '', secret: !!Z.secret, webhook: !!Z.webhook, lastWebhook: lastEvent() }
      });
    }));

    R.get('/payments', need('finance', 'view'), H((req, res) => {
      ownerOnly(req); const q = req.query, w = [], a = [], [from, to] = range(q);
      w.push('created BETWEEN ? AND ?'); a.push(from, to);
      if (q.status === 'ok') w.push(ok); else if (q.status === 'failed') w.push("status='failed'"); else if (q.status === 'issues') w.push("issue IS NOT NULL AND issue!=''"); else if (q.status === 'refunded') w.push('refunded>0');
      if (q.q) { w.push('(ref LIKE ? OR gw_payment LIKE ? OR gw_order LIKE ?)'); const s = '%' + String(q.q).trim().slice(0, 40) + '%'; a.push(s, s, s); }
      const rows = db.prepare(`SELECT * FROM payments WHERE ${w.join(' AND ')} ORDER BY created DESC LIMIT 500`).all(...a).map(out);
      if (q.csv) {
        const esc = v => { const s = String(v == null ? '' : v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
        res.setHeader('Content-Type', 'text/csv; charset=utf-8'); res.setHeader('Content-Disposition', 'attachment; filename="payments.csv"');
        return res.send('﻿' + [['Date', 'For', 'Order / card', 'Payment ID', 'Gateway order', 'Amount', 'Method', 'Status', 'Fee', 'GST on fee', 'Refunded', 'Problem', 'Failure reason']].concat(rows.map(r => [new Date(r.created).toISOString(), r.kind, r.ref, r.gwPayment, r.gwOrder, r.amount, r.method, r.status, r.fee, r.tax, r.refunded, r.issue, r.failDesc])).map(r => r.map(esc).join(',')).join('\n'));
      }
      res.json({ rows });
    }));

    /* refunds of all orders, newest first */
    R.get('/payments/refunds', need('finance', 'view'), H((req, res) => {
      ownerOnly(req); const L = [];
      for (const o of db.prepare("SELECT id, json_extract(data,'$.name') AS name, refunds FROM orders WHERE refunds IS NOT NULL AND refunds!='[]' ORDER BY created DESC LIMIT 1000").all())
        for (const r of J(o.refunds, [])) L.push({ order: o.id, name: o.name, t: r.t, amount: r.amount, reason: r.reason, method: r.method, ref: r.ref || '', status: r.status || (r.method === 'razorpay' ? 'processed' : 'done'), by: r.by || '' });
      for (const p of db.prepare("SELECT * FROM payments WHERE refunded>0 AND kind='extra'").all()) L.push({ order: p.ref || '', name: '', t: p.updated, amount: p.refunded / 100, reason: 'Extra payment returned', method: 'razorpay', ref: p.gw_payment, status: 'processed', by: '' });
      res.json({ rows: L.sort((a, b) => b.t - a.t) });
    }));

    /* mark a problem as checked */
    R.post('/payments/:id/review', need('orders', 'manage'), need('finance', 'view'), H((req, res) => {
      ownerOnly(req); const r = db.prepare('SELECT * FROM payments WHERE id=?').get(+req.params.id); if (!r) throw new UserError('This payment was not found.', null, 404, 'NOT_FOUND');
      const note = String((req.body || {}).note || '').trim().slice(0, 200);
      db.prepare('UPDATE payments SET reviewed=?, review_note=? WHERE id=?').run(Date.now(), note, r.id);
      log(req, 'orders', 'edit', r.ref || r.gw_payment, `Checked payment problem (${r.issue}) ${r.gw_payment}${note ? ': ' + note : ''}`); res.json({ ok: true });
    }));

    /* give back a whole extra payment (paid twice, wrong amount, no order) */
    R.post('/payments/:id/refund', need('orders', 'manage'), need('finance', 'view'), H(async (req, res) => {
      ownerOnly(req); const r = db.prepare('SELECT * FROM payments WHERE id=?').get(+req.params.id); if (!r) throw new UserError('This payment was not found.', null, 404, 'NOT_FOUND');
      if (!r.issue) throw new UserError('Refund normal order payments from the order page.', null, 400, 'USE_ORDER');
      if (!/^(captured|paid)$/.test(r.status || '') || r.refunded) throw new UserError('This payment cannot be refunded (not captured, or already refunded).', null, 400, 'STATE');
      const reason = String((req.body || {}).reason || '').trim().slice(0, 200); if (reason.length < 3) throw new UserError('Please write a reason.', 'reason');
      const Z = RZP(); if (!Z.on) throw new UserError('Razorpay keys are not set.', null, 400, 'NO_KEYS');
      const x = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(r.gw_payment)}/refund`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: auth() }, body: JSON.stringify({ amount: r.amount, notes: { reason, ref: r.ref || '' } }) }).catch(() => null);
      const j = x ? await x.json().catch(() => ({})) : {};
      if (!x || !x.ok || !j.id) throw new UserError(`Razorpay did not accept the refund: ${(j.error && j.error.description) || 'could not reach Razorpay'}. Nothing was refunded.`, null, 502, 'RZP');
      db.prepare("UPDATE payments SET refunded=?, status='refunded', kind=CASE WHEN kind='order' THEN 'extra' ELSE kind END, reviewed=?, review_note=? WHERE id=?").run(r.amount, Date.now(), 'Refunded: ' + reason, r.id);
      log(req, 'orders', 'refund', r.ref || r.gw_payment, `Refunded extra payment ${r.gw_payment} ₹${r.amount / 100}: ${reason}`); res.json({ ok: true, refund: j.id });
    }));

    /* compare one day with Razorpay: payments and settlements to the bank */
    R.get('/payments/reconcile', need('finance', 'view'), H(async (req, res) => {
      ownerOnly(req); const Z = RZP(); if (!Z.on) throw new UserError('Add your Razorpay keys first (Settings › Payment methods).', null, 400, 'NO_KEYS');
      const day = /^\d{4}-\d{2}-\d{2}$/.test(req.query.date || '') ? req.query.date : new Date(Date.now() - 864e5).toISOString().slice(0, 10);
      const from = Math.floor(new Date(day + 'T00:00:00+05:30').getTime() / 1000), to = from + 86399;
      const get = async path => { const x = await fetch('https://api.razorpay.com/v1/' + path, { headers: { Authorization: auth() } }).catch(() => null); if (!x || !x.ok) throw new UserError('Could not read from Razorpay. Check the keys and the internet.', null, 502, 'RZP'); return x.json(); };
      let theirs = [];
      for (let skip = 0; skip < 1000; skip += 100) { const j = await get(`payments?from=${from}&to=${to}&count=100&skip=${skip}`); theirs = theirs.concat(j.items || []); if ((j.items || []).length < 100) break; }
      const sets = (await get(`settlements?from=${from}&to=${to + 2 * 86400}&count=100`)).items || [];
      const ours = db.prepare('SELECT * FROM payments WHERE created BETWEEN ? AND ?').all(from * 1000 - 3600e3, to * 1000 + 3600e3), byId = new Map(ours.map(p => [p.gw_payment, p]));
      const rows = [];
      for (const p of theirs) {
        if (p.status !== 'captured' && p.status !== 'refunded') continue;
        const m = byId.get(p.id);
        if (!m) { const o = p.order_id && db.prepare('SELECT id FROM orders WHERE rzp_order=?').get(p.order_id); rows.push({ type: 'missing', payment: p.id, amount: p.amount / 100, order: o ? o.id : '', text: o ? 'Paid at Razorpay but not recorded here. Check the order is marked paid.' : 'Paid at Razorpay but no order found here.' }); }
        else {
          if (m.amount !== p.amount) rows.push({ type: 'mismatch', payment: p.id, amount: p.amount / 100, order: m.ref || '', text: `Amount here ₹${(m.amount || 0) / 100}, at Razorpay ₹${p.amount / 100}.` });
          record({ gw_payment: p.id, fee: p.fee, tax: p.tax, method: p.method, status: p.status });
        }
      }
      const ids = new Set(theirs.map(p => p.id));
      for (const m of ours) if (/^(captured|paid)$/.test(m.status || '') && m.gw_payment && !ids.has(m.gw_payment) && m.created >= from * 1000 && m.created <= to * 1000) rows.push({ type: 'notthere', payment: m.gw_payment, amount: (m.amount || 0) / 100, order: m.ref || '', text: 'Recorded here as paid but not found at Razorpay for this day.' });
      const ordersPaid = new Map(); for (const p of theirs) if (p.status === 'captured' && p.order_id) { ordersPaid.set(p.order_id, (ordersPaid.get(p.order_id) || 0) + 1); }
      for (const [oid, n] of ordersPaid) if (n > 1) rows.push({ type: 'duplicate', payment: oid, amount: null, order: (db.prepare('SELECT id FROM orders WHERE rzp_order=?').get(oid) || {}).id || '', text: `${n} successful payments for one order. Refund the extra one.` });
      const cap = theirs.filter(p => p.status === 'captured' || p.status === 'refunded');
      res.json({
        date: day, razorpay: { count: cap.length, amount: cap.reduce((s, p) => s + p.amount, 0) / 100, fee: cap.reduce((s, p) => s + (p.fee || 0), 0) / 100, gst: cap.reduce((s, p) => s + (p.tax || 0), 0) / 100, failed: theirs.filter(p => p.status === 'failed').length },
        ours: { count: ours.filter(m => /^(captured|paid)$/.test(m.status || '')).length },
        problems: rows,
        settlements: sets.map(s => ({ id: s.id, amount: s.amount / 100, fees: (s.fees || 0) / 100, tax: (s.tax || 0) / 100, status: s.status, utr: s.utr || '', created: s.created_at * 1000 }))
      });
    }));
  }

  return { record, failedAttempt, enrich, seen, markEvent, lastEvent, admin };
};

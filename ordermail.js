// Order emails to customers (Amazon style): order placed, being printed, packed / ready for pickup,
// shipped / out for delivery (with tracking), delivered, cancelled and refund. Each email is sent once
// per order and step, uses the shop's SMTP (Admin › Settings › Notifications) and is noted in the order history.
module.exports = function orderMail({ db, J, store, CAT, orderOut }) {
  db.exec("CREATE TABLE IF NOT EXISTS mail_log (id INTEGER PRIMARY KEY AUTOINCREMENT, order_id TEXT NOT NULL, kind TEXT NOT NULL, t INTEGER NOT NULL, to_addr TEXT, ok INTEGER NOT NULL DEFAULT 0, error TEXT, UNIQUE(order_id, kind))");
  let tr = null, trKey = '';
  const S = k => store.getS(k, {});
  const transport = () => {
    const n = S('notify'); if (!n.smtpHost) return null;
    const k = [n.smtpHost, n.smtpPort, n.smtpUser, n.smtpPass].join('|');
    if (!tr || trKey !== k) { tr = require('nodemailer').createTransport({ host: n.smtpHost, port: +n.smtpPort || 587, secure: +n.smtpPort === 465, auth: n.smtpUser ? { user: n.smtpUser, pass: n.smtpPass } : undefined, connectionTimeout: 10000, greetingTimeout: 10000 }); trKey = k; }
    return tr;
  };
  const on = () => { const n = S('notify'); return n.custMail !== false && !!n.smtpHost; };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const rs = n => '₹' + Math.round(+n || 0).toLocaleString('en-IN');
  const when = t => t ? new Date(t).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '';
  const site = () => { const w = String(S('site').web || CAT.BRAND.web || 'www.myprintingo.com').replace(/^https?:\/\//, '').replace(/\/+$/, ''); return 'https://' + w; };
  const emailOf = (o) => { if (o.email) return o.email; const u = db.prepare('SELECT email FROM users WHERE mobile=?').get(o.mobile); return u && u.email ? u.email : ''; };

  /* what each email says */
  const COPY = {
    placed: o => ({ subj: `Your MYPRINTINGO order ${o.id} is confirmed`, head: 'Thank you for your order!', line: o.payMode === 'online' ? `We have received your payment of ${rs(o.total)}. We will start working on your order now.` : `Your order is confirmed. ${o.delivery === 'pickup' ? 'Pay at the studio when you collect it.' : 'Pay ' + rs(o.total) + ' in cash or UPI when it reaches you.'}` }),
    printing: o => ({ subj: `Order ${o.id} is being printed`, head: 'Your order is being printed', line: 'Our team has started printing your order. We will tell you when it is ready.' }),
    ready: o => ({ subj: o.delivery === 'pickup' ? `Order ${o.id} is ready for pickup` : `Order ${o.id} is packed`, head: o.delivery === 'pickup' ? 'Ready for pickup' : 'Your order is packed', line: o.delivery === 'pickup' ? 'Your order is ready. Please collect it from our studio.' : 'Your order is printed, checked and packed. It goes out for delivery soon.' }),
    out: o => { const P = o.partner || {}, cour = o.shipBy === 'courier'; return { subj: o.delivery === 'pickup' ? `Order ${o.id} is ready for pickup` : cour ? `Order ${o.id} has been shipped` : `Order ${o.id} is out for delivery`, head: o.delivery === 'pickup' ? 'Ready for pickup' : cour ? 'Shipped' : 'Out for delivery', line: o.delivery === 'pickup' ? 'Your order is ready. Please collect it from our studio.' : cour ? `Your order is on its way by courier${P.awb ? `. Tracking number: ${P.awb}` : ''}.` : `Your order is on its way${P.name ? ` with ${P.name}${P.phone ? ' (' + P.phone + ')' : ''}` : ''}.` }; },
    delivered: o => ({ subj: `Order ${o.id} delivered`, head: o.delivery === 'pickup' ? 'Collected. Thank you!' : 'Delivered. Thank you!', line: 'We hope you love your prints. Reply to this email if anything is not right.' }),
    cancelled: o => ({ subj: `Order ${o.id} has been cancelled`, head: 'Your order is cancelled', line: o.payMode === 'online' && o.payStatus === 'paid' ? 'Your money will be refunded to the same payment method. We will email you when the refund is sent.' : o.payMode === 'online' && o.payStatus === 'pending' ? 'The payment for this order was not completed, so it was cancelled. Nothing was charged.' : 'If you did not ask for this, please contact us.' }),
    refund: (o, x) => ({ subj: `Refund of ${rs(x.amount)} for order ${o.id}`, head: `Refund of ${rs(x.amount)} sent`, line: x.method === 'razorpay' ? 'The money is sent back to the same card, UPI or bank account you paid with. It usually shows in 5 to 7 working days.' : `We have refunded the money${x.ref ? ' (reference ' + x.ref + ')' : ''}.` })
  };

  function html(o, c, kind) {
    const B = S('site'), C = S('contact'), url = site(), steps = [['placed', 'Ordered'], ['printing', 'Printing'], ['ready', o.delivery === 'pickup' ? 'Ready' : 'Packed'], ['out', o.delivery === 'pickup' ? 'Ready' : o.shipBy === 'courier' ? 'Shipped' : 'On the way'], ['delivered', o.delivery === 'pickup' ? 'Collected' : 'Delivered']].filter((s, i, a) => !(o.delivery === 'pickup' && s[0] === 'out'));
    const order = ['placed', 'printing', 'ready', 'out', 'delivered'], at = kind === 'refund' || kind === 'cancelled' ? -1 : order.indexOf(kind);
    const P = o.partner || {}, a = o.address || {};
    const row = (l, v, b) => `<tr><td style="padding:3px 0;color:#555">${l}</td><td style="padding:3px 0;text-align:right;${b ? 'font-weight:700;font-size:16px' : ''}">${v}</td></tr>`;
    return `<!doctype html><html><body style="margin:0;background:#f3f4f7;font-family:Arial,Helvetica,sans-serif;color:#111">
<div style="max-width:620px;margin:0 auto;padding:16px">
<div style="background:#fff;border-radius:12px;overflow:hidden;border:1px solid #e5e7eb">
 <div style="background:#111114;padding:16px 22px"><img src="${url}/img/brand/logo-h-dark.png" alt="MYPRINTINGO" height="34" style="height:34px;display:block"></div>
 <div style="padding:22px">
  <h1 style="margin:0 0 6px;font-size:22px">${esc(c.head)}</h1>
  <p style="margin:0 0 4px;color:#333;font-size:15px">Hello ${esc(o.name || '')},</p><p style="margin:0 0 14px;color:#333;font-size:15px">${esc(c.line)}</p>
  ${at >= 0 ? `<table role="presentation" width="100%" style="border-collapse:collapse;margin:8px 0 16px"><tr>${steps.map((s) => { const done = order.indexOf(s[0]) <= at; return `<td style="text-align:center;font-size:12px;color:${done ? '#111' : '#9ca3af'}"><div style="width:22px;height:22px;line-height:22px;border-radius:50%;margin:0 auto 4px;background:${done ? '#e6007e' : '#e5e7eb'};color:#fff;font-weight:700">${done ? '✓' : ''}</div>${esc(s[1])}</td>`; }).join('')}</tr></table>` : ''}
  <table role="presentation" width="100%" style="border-collapse:collapse;font-size:14px;margin-bottom:12px"><tr><td style="color:#555">Order number</td><td style="text-align:right;font-weight:700">${esc(o.id)}</td></tr><tr><td style="color:#555">Order date</td><td style="text-align:right">${esc(when(o.created))}</td></tr>${o.eta && ['placed', 'printing', 'ready'].includes(kind) ? `<tr><td style="color:#555">${o.delivery === 'pickup' ? 'Ready by' : 'Expected by'}</td><td style="text-align:right;font-weight:700;color:#0a7d33">${esc(when(o.eta))}</td></tr>` : ''}${P.awb ? `<tr><td style="color:#555">Tracking number</td><td style="text-align:right">${esc(P.awb)}</td></tr>` : ''}</table>
  <table role="presentation" width="100%" style="border-collapse:collapse;font-size:14px;border-top:1px solid #eee">${(o.items || []).map(i => `<tr><td style="padding:8px 0;border-bottom:1px solid #f1f1f1"><b>${esc(i.name || i.id)}</b><br><span style="color:#666;font-size:12px">${esc(i.opt || '')} · Qty ${i.n || 1}</span></td><td style="padding:8px 0;border-bottom:1px solid #f1f1f1;text-align:right;white-space:nowrap">${rs(i.amount)}</td></tr>`).join('')}</table>
  <table role="presentation" width="100%" style="border-collapse:collapse;font-size:14px;margin:8px 0 14px">${row('Subtotal', rs(o.sub))}${o.disc ? row('Offer', '−' + rs(o.disc)) : ''}${o.cdisc ? row('Coupon', '−' + rs(o.cdisc)) : ''}${o.sdisc ? row('Student discount', '−' + rs(o.sdisc)) : ''}${o.wdisc ? row('Welcome discount', '−' + rs(o.wdisc)) : ''}${row('GST', rs(o.gst))}${row(o.delivery === 'pickup' ? 'Pickup' : 'Delivery', o.ship ? rs(o.ship) : 'Free')}${row('Total', rs(o.total), true)}${row('Payment', o.payMode === 'online' ? (o.payStatus === 'refunded' ? 'Refunded' : 'Paid online') : o.payMode === 'credit' ? 'Monthly bill' : o.delivery === 'pickup' ? 'Pay at studio' : 'Cash on delivery')}</table>
  <div style="background:#f8f9fb;border-radius:8px;padding:12px;font-size:13px;color:#333;margin-bottom:16px"><b>${o.delivery === 'pickup' ? 'Pickup from' : 'Delivery to'}</b><br>${o.delivery === 'pickup' ? esc(C.address || '') : esc([a.name || o.name, a.house, a.area, a.landmark, a.city, a.pin].filter(Boolean).join(', '))}</div>
  <div style="text-align:center;margin:18px 0 6px">${P.track ? `<a href="${esc(P.track)}" style="display:inline-block;background:#e6007e;color:#fff;text-decoration:none;font-weight:700;padding:12px 20px;border-radius:8px;margin:4px">Track the parcel</a>` : ''}<a href="${url}/?order=${encodeURIComponent(o.id)}" style="display:inline-block;background:#111114;color:#fff;text-decoration:none;font-weight:700;padding:12px 20px;border-radius:8px;margin:4px">View or track order</a><a href="${url}/?invoice=${encodeURIComponent(o.id)}" style="display:inline-block;background:#fff;color:#111;border:1.5px solid #111;text-decoration:none;font-weight:700;padding:11px 18px;border-radius:8px;margin:4px">Download invoice</a></div>
 </div>
 <div style="background:#fafafa;border-top:1px solid #eee;padding:14px 22px;font-size:12px;color:#666;line-height:1.5">Need help? Call or WhatsApp ${esc(C.phone || '')}${C.email ? ' · ' + esc(C.email) : ''}<br>${esc(B.by || 'A Brand operated by ADRITI ENTERPRISE')}${B.gstin ? ' · GSTIN ' + esc(B.gstin) : ''}<br>${esc(C.address || '')}<br>You get this email because you placed an order on ${esc(url.replace('https://', ''))}.</div>
</div></div></body></html>`;
  }
  const text = (o, c) => `${c.head}\n\nHello ${o.name || ''},\n${c.line}\n\nOrder ${o.id} · Total ${rs(o.total)}\n${(o.items || []).map(i => `- ${i.name || i.id} (${i.opt || ''}) x${i.n || 1}: ${rs(i.amount)}`).join('\n')}\n\nView or track: ${site()}/?order=${encodeURIComponent(o.id)}\nInvoice: ${site()}/?invoice=${encodeURIComponent(o.id)}\n\nMYPRINTINGO · ${S('contact').phone || ''}`;

  /* send once per order and step; never throws (an email problem must not break the order) */
  async function send(id, kind, extra) {
    try {
      if (!COPY[kind] || !on()) return false;
      const r = db.prepare('SELECT * FROM orders WHERE id=?').get(id); if (!r) return false;
      const o = orderOut(r), to = emailOf(o); if (!to) return false;
      const key = kind === 'refund' ? `refund:${(extra && extra.n) || J(r.refunds, []).length}` : o.delivery === 'pickup' && (kind === 'ready' || kind === 'out') ? 'pickup' : kind;
      if (db.prepare('INSERT OR IGNORE INTO mail_log (order_id, kind, t, to_addr) VALUES (?,?,?,?)').run(id, key, Date.now(), to).changes === 0) return false;
      const c = COPY[kind](o, extra || {}), n = S('notify'), t = transport();
      try {
        await t.sendMail({ from: `"MYPRINTINGO" <${n.smtpFrom || n.smtpUser}>`, replyTo: S('contact').email || undefined, to, subject: c.subj, text: text(o, c), html: html(o, c, kind) });
        db.prepare('UPDATE mail_log SET ok=1 WHERE order_id=? AND kind=?').run(id, key);
        db.prepare('INSERT INTO audit (t, user_name, module, action, entity, summary, ip) VALUES (?,?,?,?,?,?,?)').run(Date.now(), 'Email', 'orders', 'email', id, `Email to customer: “${c.subj}” (${to})`, 'server');
        return true;
      } catch (e) {
        db.prepare('UPDATE mail_log SET error=? WHERE order_id=? AND kind=?').run(String(e.message).slice(0, 200), id, key);
        db.prepare('INSERT INTO audit (t, user_name, module, action, entity, summary, ip) VALUES (?,?,?,?,?,?,?)').run(Date.now(), 'Email', 'orders', 'email-failed', id, `Customer email could not be sent (${String(e.message).slice(0, 120)})`, 'server');
        console.error('Order email failed:', id, kind, e.message); return false;
      }
    } catch (e) { console.error('Order email:', e.message); return false; }
  }
  /* a status change → the right email */
  const onStatus = (id, status) => { const k = status === 'confirmed' ? 'placed' : status; if (['placed', 'printing', 'ready', 'out', 'delivered', 'cancelled'].includes(k)) setImmediate(() => send(id, k)); };
  return { send, onStatus, html, COPY, preview: (id, kind) => { const r = db.prepare('SELECT * FROM orders WHERE id=?').get(id); if (!r) return null; const o = orderOut(r); return html(o, COPY[kind || 'placed'](o, { amount: o.total, method: 'razorpay' }), kind || 'placed'); } };
};

// Plain HTML pages at real addresses (/about-us, /contact-us, /terms, /privacy, /refund-policy,
// /shipping-policy, /pricing, ...). They work without JavaScript, so payment gateways (Razorpay website
// checks), search engines and customers can open each page directly. Text comes from Admin › Content › Pages.
module.exports = function publicPages(app, { store }) {
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const rs = n => '₹' + Number(n).toLocaleString('en-IN');
  const ORDER = ['about-us', 'contact-us', 'pricing', 'terms', 'privacy', 'refund-policy', 'shipping-policy', 'grievance', 'copyright', 'disclaimer'];
  const conf = () => store.publicConfig();

  function shell(c, title, desc, inner, path) {
    const B = c.BRAND, pages = (c.CONTENT.pages || []).filter(p => p.footer);
    const links = [['pricing', 'Price list']].concat(pages.map(p => [p.slug, p.title])).sort((a, b) => (ORDER.indexOf(a[0]) + 99) % 99 - (ORDER.indexOf(b[0]) + 99) % 99);
    const site = 'https://' + String(B.web || 'www.myprintingo.com').replace(/^https?:\/\//, '').replace(/\/$/, '');
    return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} | ${esc(B.name)}</title><meta name="description" content="${esc(desc)}"><link rel="icon" type="image/png" href="/img/brand/icon-32.png"><link rel="apple-touch-icon" href="/img/brand/icon-180.png"><link rel="canonical" href="${esc(site + path)}">
<style>
:root{--navy:#13294B;--org:#F28C28;--line:#e2e6ee;--mut:#5f6878}
*{box-sizing:border-box}body{margin:0;font:16px/1.65 system-ui,-apple-system,'Segoe UI',Roboto,Arial,sans-serif;color:#1d2330;background:#f6f7fb}
header{background:var(--navy);color:#fff}header .in,main,footer .in{max-width:900px;margin:0 auto;padding:0 18px}
header .in{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:60px}
.logo{color:#fff;text-decoration:none;font-weight:900;font-size:22px;letter-spacing:.3px}.logo span{color:var(--org)}
header a.shop{color:#fff;border:1px solid rgba(255,255,255,.5);border-radius:999px;padding:7px 14px;text-decoration:none;font-weight:600;font-size:14px}
main{background:#fff;border:1px solid var(--line);border-radius:14px;margin:22px auto;padding:22px 26px}
h1{color:var(--navy);font-size:28px;line-height:1.2;margin:4px 0 14px}h2{color:var(--navy);font-size:19px;margin:24px 0 6px}h3{font-size:16px;margin:18px 0 4px}
p{margin:0 0 12px}.mut{color:var(--mut);font-size:14px}
table{width:100%;border-collapse:collapse;margin:6px 0 16px;font-size:15px}th,td{text-align:left;padding:7px 8px;border-bottom:1px solid var(--line);vertical-align:top}th{background:#f3f5f9}td.r,th.r{text-align:right;white-space:nowrap}
.card{border:1px solid var(--line);border-radius:12px;padding:14px 16px;margin:10px 0}
footer{color:var(--mut);font-size:14px;padding:6px 0 30px}footer nav{display:flex;flex-wrap:wrap;gap:6px 14px;margin:6px 0 10px}footer a{color:var(--navy)}
</style></head><body>
<header><div class="in"><a class="logo" href="/"><img src="/img/brand/logo-h-dark.png" alt="${esc(B.name)}" style="height:36px;width:auto;display:block"></a><a class="shop" href="/">Shop now</a></div></header>
<main>${inner}</main>
<footer><div class="in"><nav>${links.map(([s, t]) => `<a href="/${s}">${esc(t)}</a>`).join('')}</nav>
<div>${esc(B.name)} · ${esc(B.by || '')}${B.gstin ? ' · GSTIN ' + esc(B.gstin) : ''}</div>
<div>${esc(B.address || '')} · <a href="tel:${esc(String(B.phone || '').replace(/\s/g, ''))}">${esc(B.phone || '')}</a> · <a href="mailto:${esc(B.email || '')}">${esc(B.email || '')}</a></div></div></footer>
</body></html>`;
  }
  /* page text: blank line = new paragraph, "## " = heading (same rules as the website) */
  const body = t => String(t || '').split(/\n\s*\n|\n(?=## )/).map(x => x.trim()).filter(Boolean).map(x => { if (!/^## /.test(x)) return `<p>${esc(x).replace(/\n/g, '<br>')}</p>`; const [h, ...r] = x.split('\n'); return `<h2>${esc(h.slice(3))}</h2>` + (r.join('\n').trim() ? `<p>${esc(r.join('\n').trim()).replace(/\n/g, '<br>')}</p>` : ''); }).join('');

  function pricing(c) {
    const cats = (c.CATS || []).map(k => k.name), P = c.P || [], unitOf = p => ({ photos: 'photos', pcs: 'pcs', print: '' })[p.u] ?? (p.u || 'pcs');
    const by = {}; for (const p of P) (by[p.cat] = by[p.cat] || []).push(p);
    const order = cats.concat(Object.keys(by).filter(k => !cats.includes(k)));
    const rows = p => p.q.map(q => {
      const label = p.fin ? String(q[0]).replace('x', ' × ') + ' inch' : (q[2] ? q[2] : `${q[0]} ${unitOf(p)}`.trim());
      return `<tr><td>${esc(label)}</td><td class="r">${rs(q[1])}</td></tr>`;
    }).join('');
    const S = c.SHIP || {}, D = c.DELIVERY || {};
    const inner = `<h1>Price list</h1>
<p>All prices are in Indian Rupees (₹, INR) for the product as described. <b>GST at ${Math.round((c.GST || 0) * 100)}%</b> is added at checkout and shown on your bill before you pay. Offers and coupons, if any, are applied at checkout.</p>
${order.filter(k => by[k]).map(k => `<h2>${esc(k)}</h2>${by[k].map(p => `<div class="card"><h3>${esc(p.n)}</h3>${p.blurb || p.d ? `<p class="mut">${esc(p.blurb || p.d)}</p>` : ''}<table><thead><tr><th>${p.fin ? 'Size (only print)' : 'Option'}</th><th class="r">Price</th></tr></thead><tbody>${rows(p)}</tbody></table>${p.fin ? '<p class="mut">With glass frame or lamination costs more; the price is shown on the product page.</p>' : ''}</div>`).join('')}`).join('')}
<h2>Delivery charges</h2>
<table><tbody>
${S.home ? `<tr><td>${esc(S.localName || 'Home delivery')} (${esc((c.ZONE && c.ZONE.name) || 'local area')})</td><td class="r">${typeof D === 'number' ? (D ? rs(D) : 'Free') : 'shown at checkout'}</td></tr>` : ''}
${S.pickup ? `<tr><td>${esc(S.pickupName || 'Pick up from studio')}</td><td class="r">Free</td></tr>` : ''}
${S.porter && S.porter.on ? `<tr><td>${esc(S.porter.name)}</td><td class="r">${rs(S.porter.fee)}</td></tr>` : ''}
${S.courier && S.courier.on ? `<tr><td>${esc(S.courier.name)} – Gujarat</td><td class="r">${rs(S.courier.feeGuj)}</td></tr><tr><td>${esc(S.courier.name)} – rest of India</td><td class="r">${rs(S.courier.feeOther)}${S.courier.free ? ` <span class="mut">(free above ${rs(S.courier.free)})</span>` : ''}</td></tr>` : ''}
</tbody></table>
<p class="mut">Prices can change; the price shown when you place your order is the price you pay. See our <a href="/refund-policy">refund policy</a> and <a href="/shipping-policy">delivery policy</a>.</p>`;
    return shell(c, 'Price list', `${c.BRAND.name} prices for photo printing, frames, mugs, gifts and more.`, inner, '/pricing');
  }

  /* search engines: robots.txt and a sitemap of the public pages (admin, rider and account pages stay out) */
  const site = req => 'https://' + (String(req.get('host') || '').replace(/[^\w.:-]/g, '') || 'www.myprintingo.com');
  app.get('/robots.txt', (req, res) => res.type('text/plain').set('Cache-Control', 'public, max-age=3600').send(`User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\nDisallow: /rider\nDisallow: /uploads/\n\nSitemap: ${site(req)}/sitemap.xml\n`));
  app.get('/sitemap.xml', (req, res) => {
    const c = conf(), b = site(req), day = new Date().toISOString().slice(0, 10);
    const urls = ['/', '/pricing', '/besnu.html', ...(c.CONTENT.pages || []).map(p => '/' + p.slug)];
    res.type('application/xml').set('Cache-Control', 'public, max-age=3600').send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u => `  <url><loc>${b}${u}</loc><lastmod>${day}</lastmod></url>`).join('\n')}\n</urlset>\n`);
  });
  app.get('/pricing', (req, res) => res.set('Cache-Control', 'no-cache').type('html').send(pricing(conf())));
  app.get('/:slug', (req, res, next) => {
    const c = conf(), p = (c.CONTENT.pages || []).find(x => x.slug === req.params.slug);
    if (!p) return next();
    res.set('Cache-Control', 'no-cache').type('html').send(shell(c, p.title, `${p.title} – ${c.BRAND.name}`, `<h1>${esc(p.title)}</h1>${body(p.body)}`, '/' + p.slug));
  });
};

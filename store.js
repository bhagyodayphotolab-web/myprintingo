// Store data managed from the admin panel: products, categories, masters, coupons, pages and settings.
// On first run everything is filled from the current website data, so nothing changes until the owner edits it.
// getConfig() builds what the website needs; it is applied to catalog.js on the server and sent to the browser as /conf.js.
/* usual HSN headings for each product (filled only where empty; the owner's CA should confirm them) */
const HSN_DEF = {'album-wedding': '4911', 'album-book': '4911', 'album-baby': '4911', 'album-mini': '4911', 'pp': '4911', 'exam': '4911', 'visa': '4911', 'shr': '4911', 'prt': '4911', 'flex': '4911', 'standee': '7616', 'ts': '6109', 'tee-couple': '6109', 'tee-polo': '6105', 'cap': '6505', 'mug': '6912', 'mug-colour': '6912', 'mug-black': '6912', 'mug-silver': '6912', 'mug-golden': '6912', 'mug-magic': '6912', 'mug-heart': '6912', 'mug-couple': '6912', 'mug-tea': '6912', 'mug-plastic': '3924', 'mug-wood': '4419', 'bottle-sipper': '3924', 'bottle-sport': '7615', 'bottle-smart': '7323', 'pillow-rose-heart': '9404', 'pillow-rose-sq': '9404', 'pillow-fur-heart': '9404', 'pillow-fur-sq': '9404', 'pillow-print': '9404', 'magic-pillow': '9404', 'pillow-big': '9404', 'bedsheet': '6302', 'curtain': '6303', 'frame': '4414', 'cframe': '4414', 'acrylic': '3926', 'tile-print': '6907', 'glass-print': '7013', 'ac-year': '3926', 'ac-family': '3926', 'ac-couple': '3926', 'ac-heart': '3926', 'ac-wedding': '3926', 'ac-sibling': '3926', 'ac-cutout': '3926', 'ac-baby': '3926', 'ac-heartphoto': '3926', 'ac-record': '3926', 'ac-stand': '3926', 'wood-log': '4420', 'wood-carving': '4420', 'clock-glass': '9105', 'clock-multi': '9105', 'clock-family': '9105', 'cal-wall': '4910', 'cal-desk': '4910', 'cal-wood': '4910', 'compass': '9017', 'lunchbox': '3924', 'pad': '3926', 'piggy-bank': '3926', 'keychain-poly': '3926', 'keychain-wood': '4420', 'keychain-engrave': '4420', 'mobile-cover': '3926', 'wallet': '4202', 'mousepad': '4016', 'pendrive': '8523', 'choco-wrap': '1806', 'badge': '8310', 'idcard': '3926', 'pen-engrave': '9608', 'nameplate': '3926', 'canopy': '6306', 'bag': '4202'};
/* GST rates after 22 Sep 2025 (GST 2.0, Notification 9/2025-CT(Rate)), checked online on 28 Dec 2026; the CA should confirm.
   Products not listed: 18%. Clothes and made-up textiles: 5% up to ₹2,500 a piece, 18% above. */
const GST5 = ['mug', 'mug-colour', 'mug-black', 'mug-silver', 'mug-golden', 'mug-magic', 'mug-heart', 'mug-couple', 'mug-tea', 'mug-wood', 'bottle-sport', 'bottle-smart', 'frame', 'cframe', 'wood-log', 'wood-carving', 'keychain-wood', 'keychain-engrave', 'compass', 'choco-wrap'], GSTTEX = ['ts', 'tee-couple', 'tee-polo', 'cap', 'bedsheet', 'curtain', 'canopy'];
const crypto = require('crypto');

const ABOUT = {
  pp: ['Correct size with a clean background for passport, PAN, Aadhaar, forms and admissions', 'Stamp size sets for school and college forms', 'Send a clear front-facing photo; we crop and adjust it'],
  visa: ['Visa sizes as per embassy rules: US, UK, Canada, Schengen and more', 'Write the country in the note so we print the right size'],
  shr: ['Send any photo, even an old one, from your phone or on WhatsApp', 'Name, dates and a line in Gujarati or any language, printed with the photo', 'Urgent delivery in about 30 minutes within 3 km of our studio, in shop hours'],
  acrylic: ['Photo printed behind clear, glossy acrylic for deep, rich colours', 'Comes with steel studs for the wall', 'Wipe clean with a soft dry cloth'],
  cframe: ['Choose baby birth details, birthday, anniversary, heart photo collage or photo collage', 'Type your own details and see the preview change as you type', 'Add your photo, and we print and frame it for you'],
  frame: ['A4 photo print in a black wooden frame', 'Stands on a table or hangs on the wall', 'Make a wall set by ordering 2 or 5 frames'],
  prt: ['Every size from 4×6 to 30×40 inches', 'Only print, with glass frame, or with lamination', 'We warn you if a photo may print blurry at the size you choose']
};
const IMAGES = { frame: ['img/frame-desk.jpg', 'img/frame-wall.jpg', 'img/frame-set.jpg'], acrylic: ['img/acrylic.jpg'] };
const FEATURED = { pp: ['Passport photos', 'Passport and stamp size sets, ready for forms and admissions.'], prt: ['Photo prints', 'Any size from 4×6 to 30×40, framed or laminated.'], mug: ['Photo mug', 'Your photo wrapped around an 11 oz ceramic mug.'], ts: ['T-shirt', 'Cotton round neck tee with your photo or logo.'] };
const CATEGORY_DEF = [
  ['Passport & Photos', 'Passport, visa and exam photos, and photo prints in every size.', '#00a3e0', 'big1'],
  ['Shraddhanjali', 'Memorial photos with name and dates, printed and framed. Same day near our studio.', '#8a6d3b', 'k3'],
  ['Mugs & Bottles', 'Photo mugs, magic mugs, heart handle mugs and bottles.', '#0ea5e9', 'k2'],
  ['Pillows & Bedsheets', 'Fur pillows, magic pillows, bedsheets and curtains.', '#e11d74', 'k3'],
  ['Frames', 'Photo frames, acrylic glass, tiles and customised frames.', '#c08b5c', 'k2'],
  ['Photo Albums', 'Wedding albums, photobooks, baby and mini albums, designed by our team.', '#b45309', 'k3'],
  ['Acrylic & Wooden Gifts', 'Acrylic photo frames, cut-outs and wooden engraving.', '#6d5dfc', 'k2'],
  ['Clocks & Calendars', 'Photo wall clocks and calendars.', '#16a34a', 'k3'],
  ['Apparel', 'T-shirts, couple tees, collar tees and caps.', '#e6007e', 'k2'],
  ['Kids & School', 'Lunch boxes, compass boxes, writing pads and piggy banks.', '#2563eb', 'k3'],
  ['Gifts', 'Keychains, mobile covers, wallets, bags and more.', '#f59e0b', 'k3'],
  ['Office & Corporate', 'Name badges, ID cards, pens and name plates.', '#475569', 'k4'],
  ['Signage', 'Flex banners, standees and canopies.', '#111114', 'k4']
];
const ORIG_IDS = ['pp', 'visa', 'shr', 'prt', 'ts', 'cap', 'mug', 'frame', 'acrylic', 'cframe', 'flex', 'standee', 'bag'];
const UNITS = ['photos', 'print', 'pcs', 'mugs', 'frames', 'banners', 'bags', 'sets', 'packs'];
const STOCKED = { mug: [120, 20], ts: [80, 15], cap: [60, 10], bag: [70, 10], frame: [40, 8], acrylic: [25, 5] };
const ABOUT_US = 'MYPRINTINGO is an online printing brand operated by ADRITI ENTERPRISE from our studio in Brahmanand Chamber, M.P. Shah Arts & Science College Road, Surendranagar, Gujarat.\n\nWe print passport and stamp photos, photo prints from 4×6 to 30×40, glass frames and lamination, Shraddhanjali photos and Besnu cards, photo albums, photo mugs, custom t-shirts, gifts and flex banners.\n\nOrder from your phone: upload your photo, pay by UPI or cash, and track your order. In Surendranagar we deliver for ₹20 (free above ₹399), and passport and Shraddhanjali photos can reach you in about 30 minutes near our studio. Everywhere else in India we send by courier. You can also pick up from our studio, Monday to Saturday, 9:30 am to 8 pm.';
const CONTENT_DEF = {
  topbar: '',
  hero: { pill: '', title: 'Your photos, printed and at your door today.', lead: 'Passport photos, prints up to 30×40, mugs, t-shirts and banners. Upload from your phone, pay by UPI or cash, and track your order live.' },
  marquee: ['Passport and stamp photos', 'Urgent passport in about 30 min', 'Urgent shraddhanjali photo', 'Photo prints 4×6 to 30×40', 'Glass frames and lamination', 'Photo mugs', 'Custom t-shirts and caps', 'Tote bags', 'Flex banners and standees', '₹20 delivery in Surendranagar'],
  slides: [{ src: 'img/slide-frame-set.jpg', t: 'A set of frames for your home', l: '#product-frame' }, { src: 'img/slide-acrylic.jpg', t: 'Acrylic glass frame', l: '#product-acrylic' }, { src: 'img/slide-frame-wall.jpg', t: 'Photo frames on your wall', l: '#product-frame' }, { src: 'img/slide-frame-desk.jpg', t: 'Table photo frame', l: '#product-frame' }]
};
const PAGES_OLD = [
  ['about-us', 'About us', ABOUT_US],
  ['terms', 'Terms and conditions', 'Please write your terms of service here before going live. Payment gateways such as Razorpay ask for this page.'],
  ['privacy', 'Privacy policy', 'We use your photos only to print your order. Photos are deleted automatically 7 days after upload (for photo album orders, 30 days, because the album design and your approval take longer). We never share or sell your data.\n\nPlease review this policy with your advisor before going live.'],
  ['refund-policy', 'Refund and cancellation policy', 'Please write your refund and cancellation rules here before going live. Payment gateways such as Razorpay ask for this page.'],
  ['shipping-policy', 'Delivery policy', 'We deliver only inside Surendranagar for a flat ₹20. You can also pick up your order free from our studio.']
];
const LEGAL = require('./legal');
const PAGES_DEF = PAGES_OLD.filter(p => !LEGAL.PAGES.some(l => l[0] === p[0])).concat(LEGAL.PAGES);

module.exports = function makeStore(db, CAT) {
  db.exec(`
  CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS products (id TEXT PRIMARY KEY, data TEXT NOT NULL, sort INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1, deleted INTEGER NOT NULL DEFAULT 0, stock INTEGER, updated INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS categories (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, parent_id INTEGER, data TEXT NOT NULL DEFAULT '{}', sort INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1);
  CREATE TABLE IF NOT EXISTS masters (id INTEGER PRIMARY KEY AUTOINCREMENT, type TEXT NOT NULL, data TEXT NOT NULL, sort INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1);
  CREATE INDEX IF NOT EXISTS masters_type ON masters(type, sort);
  CREATE TABLE IF NOT EXISTS coupons (code TEXT PRIMARY KEY, data TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, used INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS coupon_uses (code TEXT NOT NULL, mobile TEXT NOT NULL, order_id TEXT NOT NULL, t INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS pages (slug TEXT PRIMARY KEY, data TEXT NOT NULL, published INTEGER NOT NULL DEFAULT 1, updated INTEGER NOT NULL);
  `);
  const J = (s, d) => { try { return s ? JSON.parse(s) : d; } catch (e) { return d; } };
  const getS = (k, d) => { const r = db.prepare('SELECT value FROM settings WHERE key=?').get(k); return r ? J(r.value, d) : d; };
  const setS = (k, v) => db.prepare('INSERT INTO settings (key, value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(k, JSON.stringify(v));

  /* ---------- first run: copy today's website data into the database ---------- */
  function seed() {
    const now = Date.now();
    if (!db.prepare('SELECT COUNT(*) n FROM categories').get().n) {
      CATEGORY_DEF.forEach(([name, blurb, color, size], i) => db.prepare('INSERT INTO categories (name, parent_id, data, sort, active) VALUES (?,?,?,?,1)').run(name, null, JSON.stringify({ blurb, color, size }), i));
    }
    if (!db.prepare('SELECT COUNT(*) n FROM products').get().n) {
      CAT.P.forEach((p, i) => {
        const d = Object.assign({}, p, { about: ABOUT[p.id] || p.about || [], images: IMAGES[p.id] || p.images || [], urgent: CAT.URGENT.ids.includes(p.id), fast: ['pp', 'shr', 'visa', 'exam'].includes(p.id) });
        if (FEATURED[p.id]) { d.featured = true; d.qsLabel = FEATURED[p.id][0]; d.blurb = FEATURED[p.id][1]; }
        d.popular = ['pp', 'prt', 'mug', 'frame'].includes(p.id);
        if (STOCKED[p.id]) { d.track = true; d.low = STOCKED[p.id][1]; }
        d.hsn = p.id === 'ts' || p.id === 'cap' ? '6109' : p.id === 'mug' ? '6912' : p.id === 'bag' ? '4202' : ORIG_IDS.includes(p.id) ? '4911' : '';
        delete d.id;
        db.prepare('INSERT INTO products (id, data, sort, active, deleted, stock, updated) VALUES (?,?,?,1,0,?,?)').run(p.id, JSON.stringify(d), i, STOCKED[p.id] ? STOCKED[p.id][0] : null, now);
      });
    }
    if (!db.prepare("SELECT COUNT(*) n FROM masters").get().n) {
      const add = (type, data, i) => db.prepare('INSERT INTO masters (type, data, sort, active) VALUES (?,?,?,1)').run(type, JSON.stringify(data), i);
      UNITS.forEach((u, i) => add('unit', { name: u }, i));
      add('brand', { name: 'MYPRINTINGO', note: 'Our own printed products' }, 0);
      add('attribute', { name: 'Finish', values: CAT.FIN, system: 'finish' }, 0);
      add('attribute', { name: 'T-shirt size', values: ['S', 'M', 'L', 'XL', 'XXL'] }, 1);
      add('attribute', { name: 'Paper', values: ['Glossy', 'Matte'] }, 2);
      Object.keys(CAT.PR).forEach((k, i) => add('printsize', { size: k, print: CAT.PR[k][0], glass: CAT.PR[k][1], lam: CAT.PR[k][2] }, i));
      CAT.OFFERS.forEach((o, i) => add('offer', { min: o.min, off: o.off }, i));
      CONTENT_DEF.marquee.forEach((t, i) => add('marquee', { text: t }, i));
      CONTENT_DEF.slides.forEach((s, i) => add('slide', s, i));
    }
    /* catalogue upgrade (once): new categories, then products that this database has never had. Products an admin deleted are not brought back. */
    if (!db.prepare("SELECT 1 FROM settings WHERE key='seed_catalogue2'").get()) {
      const have = new Set(db.prepare('SELECT name FROM categories WHERE parent_id IS NULL').all().map(r => r.name)); let sort = db.prepare('SELECT COALESCE(MAX(sort),0) m FROM categories').get().m;
      CATEGORY_DEF.forEach(([name, blurb, color, size]) => { if (!have.has(name)) db.prepare('INSERT INTO categories (name, parent_id, data, sort, active) VALUES (?,?,?,?,1)').run(name, null, JSON.stringify({ blurb, color, size }), ++sort); });
      const known = new Set(db.prepare('SELECT id FROM products').all().map(r => r.id)); let ps = db.prepare('SELECT COALESCE(MAX(sort),0) m FROM products').get().m; const now2 = Date.now();
      CAT.P.forEach(p => { if (known.has(p.id)) return; const d = Object.assign({}, p, { about: p.about || [], images: p.images || [], hsn: '' }); delete d.id; db.prepare('INSERT INTO products (id, data, sort, active, deleted, stock, updated) VALUES (?,?,?,1,0,NULL,?)').run(p.id, JSON.stringify(d), ++ps, now2); });
      const mug = db.prepare("SELECT data FROM products WHERE id='mug'").get(); if (mug) { const d = J(mug.data, {}); if (d.cat === 'Gifts' && have.has('Gifts')) { d.cat = 'Mugs & Bottles'; db.prepare("UPDATE products SET data=? WHERE id='mug'").run(JSON.stringify(d)); } }
      const units = new Set(db.prepare("SELECT data FROM masters WHERE type='unit'").all().map(r => J(r.data, {}).name)); UNITS.forEach((u, i) => { if (!units.has(u)) db.prepare('INSERT INTO masters (type, data, sort, active) VALUES (?,?,?,1)').run('unit', JSON.stringify({ name: u }), 100 + i); });
      db.prepare("INSERT INTO settings (key, value) VALUES ('seed_catalogue2', '1')").run();
    }
    /* catalogue upgrade 4 (once): NEET / JEE exam photos, placed right after passport photos */
    if (!db.prepare("SELECT 1 FROM settings WHERE key='seed_exam1'").get()) {
      const p = CAT.P.find(x => x.id === 'exam'), have = db.prepare("SELECT 1 FROM products WHERE id='exam'").get(), cat = db.prepare('SELECT 1 FROM categories WHERE name=? AND parent_id IS NULL').get(p && p.cat);
      if (p && !have && cat) { const pp = db.prepare("SELECT sort FROM products WHERE id='pp'").get(), at = pp ? pp.sort + 1 : db.prepare('SELECT COALESCE(MAX(sort),0)+1 m FROM products').get().m;
        db.prepare('UPDATE products SET sort=sort+1 WHERE sort>=?').run(at); const d = Object.assign({}, p, { images: [], hsn: '4911', urgent: true, fast: true }); delete d.id;
        db.prepare('INSERT INTO products (id, data, sort, active, deleted, stock, updated) VALUES (?,?,?,1,0,NULL,?)').run('exam', JSON.stringify(d), at, Date.now()); }
      db.prepare("INSERT INTO settings (key, value) VALUES ('seed_exam1', '1')").run();
    }
    /* catalogue upgrade 6 (once): the printed tote bag is no longer sold (kept in old orders, can be restored from Products → deleted) */
    /* customer policy pages from the shop's legal draft: added, or replacing only text nobody has edited */
    /* brand renamed to MYPRINTINGO (myprintingo.com): old default text in settings, pages and masters is updated once */
    if (!db.prepare("SELECT 1 FROM settings WHERE key='seed_brand_o'").get()) {
      const fix = t => String(t).replace(/MYPRINTING\.IN/g, 'MYPRINTINGO').replace(/www\.myprinting\.in/g, 'www.myprintingo.com').replace(/myprinting\.in/g, 'myprintingo.com').replace(/MYPRINTING(?!O)/g, 'MYPRINTINGO');
      for (const r of db.prepare("SELECT key, value FROM settings WHERE key IN ('site','contact','invoice','social','general')").all()) { const v = fix(r.value); if (v !== r.value) db.prepare('UPDATE settings SET value=? WHERE key=?').run(v, r.key); }
      for (const r of db.prepare('SELECT slug, data FROM pages').all()) { const v = fix(r.data); if (v !== r.data) db.prepare('UPDATE pages SET data=? WHERE slug=?').run(v, r.slug); }
      for (const r of db.prepare("SELECT id, data FROM masters WHERE type='brand'").all()) { const v = fix(r.data); if (v !== r.data) db.prepare('UPDATE masters SET data=? WHERE id=?').run(v, r.id); }
      db.prepare("INSERT INTO settings (key, value) VALUES ('seed_brand_o', '1')").run();
    }
    if (!db.prepare("SELECT 1 FROM settings WHERE key='seed_contact1'").get()) {
      const c = LEGAL.PAGES.find(p => p[0] === 'contact-us');
      if (!db.prepare("SELECT 1 FROM pages WHERE slug='contact-us'").get()) db.prepare('INSERT INTO pages (slug, data, published, updated) VALUES (?,?,1,?)').run(c[0], JSON.stringify({ title: c[1], body: c[2], footer: true }), Date.now());
      db.prepare("INSERT INTO settings (key, value) VALUES ('seed_contact1', '1')").run();
    }
    if (!db.prepare("SELECT 1 FROM settings WHERE key='seed_legal1'").get()) {
      const old = Object.fromEntries(PAGES_OLD.map(p => [p[0], p[2]]));
      for (const [slug, title, body] of LEGAL.PAGES) {
        const r = db.prepare('SELECT * FROM pages WHERE slug=?').get(slug);
        if (!r) db.prepare('INSERT INTO pages (slug, data, published, updated) VALUES (?,?,1,?)').run(slug, JSON.stringify({ title, body, footer: true }), Date.now());
        else { const d = JSON.parse(r.data || '{}'); if (!d.body || d.body === old[slug]) db.prepare('UPDATE pages SET data=?, updated=? WHERE slug=?').run(JSON.stringify(Object.assign(d, { title, body })), Date.now(), slug); }
      }
      db.prepare("INSERT INTO settings (key, value) VALUES ('seed_legal1', '1')").run();
    }
    if (!db.prepare("SELECT 1 FROM settings WHERE key='seed_nobag'").get()) {
      db.prepare("UPDATE products SET deleted=1, active=0, updated=? WHERE id='bag'").run(Date.now());
      db.prepare("INSERT INTO settings (key, value) VALUES ('seed_nobag', '1')").run();
    }
    /* catalogue upgrade 5 (once): flex banner priced by the square foot, with its photos, if the admin has not changed its old prices */
    if (!db.prepare("SELECT 1 FROM settings WHERE key='seed_flexsq'").get()) {
      const r = db.prepare("SELECT data FROM products WHERE id='flex'").get(), p = CAT.P.find(x => x.id === 'flex');
      if (r && p) { const d = J(r.data, {}); if (!d.sqft && JSON.stringify(d.q) === '[[1,349],[2,649],[5,1499],[10,2799]]') { d.q = p.q; d.sqft = true; d.sq = p.sq; d.d = p.d; if (!(d.images || []).length) d.images = p.images; db.prepare('UPDATE products SET data=? WHERE id=?').run(JSON.stringify(d), 'flex'); } }
      db.prepare("INSERT INTO settings (key, value) VALUES ('seed_flexsq', '1')").run();
    }
    /* catalogue upgrade 3 (once): new products, and the extra design options on two products if the admin has not changed their prices */
    if (!db.prepare("SELECT 1 FROM settings WHERE key='seed_catalogue3'").get()) {
      const known = new Set(db.prepare('SELECT id FROM products').all().map(r => r.id)), cats = new Set(db.prepare('SELECT name FROM categories WHERE parent_id IS NULL').all().map(r => r.name)); let ps = db.prepare('SELECT COALESCE(MAX(sort),0) m FROM products').get().m;
      ['magic-pillow', 'curtain', 'piggy-bank'].forEach(id => { const p = CAT.P.find(x => x.id === id); if (!p || known.has(id) || !cats.has(p.cat)) return; const d = Object.assign({}, p, { about: [], images: p.images || [], hsn: '' }); delete d.id; db.prepare('INSERT INTO products (id, data, sort, active, deleted, stock, updated) VALUES (?,?,?,1,0,NULL,?)').run(id, JSON.stringify(d), ++ps, Date.now()); });
      const OLD = { 'pillow-print': '[[1,299,"Love print"],[1,299,"Red hearts"],[1,299,"Black stripes"],[1,299,"Smiley"]]', 'choco-wrap': '[[10,299],[25,649]]' };
      Object.keys(OLD).forEach(id => { const r = db.prepare('SELECT data FROM products WHERE id=?').get(id), p = CAT.P.find(x => x.id === id); if (!r || !p) return; const d = J(r.data, {}); if (JSON.stringify(d.q) !== OLD[id]) return; d.q = p.q; if (id === 'choco-wrap') d.d = p.d; db.prepare('UPDATE products SET data=? WHERE id=?').run(JSON.stringify(d), id); });
      db.prepare("INSERT INTO settings (key, value) VALUES ('seed_catalogue3', '1')").run();
    }
    /* photo albums (once): the new category and its four products, unless an admin already made them */
    if (!db.prepare("SELECT 1 FROM settings WHERE key='seed_albums'").get()) {
      const have = new Set(db.prepare('SELECT name FROM categories WHERE parent_id IS NULL').all().map(r => r.name)), fr = db.prepare("SELECT sort FROM categories WHERE name='Frames' AND parent_id IS NULL").get();
      if (!have.has('Photo Albums')) { const c = CATEGORY_DEF.find(x => x[0] === 'Photo Albums'), at = fr ? fr.sort + 1 : db.prepare('SELECT COALESCE(MAX(sort),0) m FROM categories').get().m + 1; if (fr) db.prepare('UPDATE categories SET sort=sort+1 WHERE sort>=? AND parent_id IS NULL').run(at); db.prepare('INSERT INTO categories (name, parent_id, data, sort, active) VALUES (?,?,?,?,1)').run(c[0], null, JSON.stringify({ blurb: c[1], color: c[2], size: c[3] }), at); }
      const known = new Set(db.prepare('SELECT id FROM products').all().map(r => r.id)); let ps = db.prepare('SELECT COALESCE(MAX(sort),0) m FROM products').get().m;
      CAT.P.filter(p => p.alb && !known.has(p.id)).forEach(p => { const d = Object.assign({}, p, { about: p.about || [], images: p.images || [], hsn: HSN_DEF[p.id] || '4911', gst: 18 }); delete d.id; db.prepare('INSERT INTO products (id, data, sort, active, deleted, stock, updated) VALUES (?,?,?,1,0,NULL,?)').run(p.id, JSON.stringify(d), ++ps, Date.now()); });
      const pr = db.prepare("SELECT data FROM pages WHERE slug='privacy'").get(); if (pr) { const d = J(pr.data, {}); if (typeof d.body === 'string' && d.body.includes('Photos are deleted automatically 7 days after upload.')) { d.body = d.body.replace('Photos are deleted automatically 7 days after upload.', 'Photos are deleted automatically 7 days after upload (for photo album orders, 30 days, because the album design and your approval take longer).'); db.prepare("UPDATE pages SET data=? WHERE slug='privacy'").run(JSON.stringify(d)); } }
      db.prepare("INSERT INTO settings (key, value) VALUES ('seed_albums', '1')").run();
    }
    /* delivery areas (once): start with the city from the old delivery settings */
    if (!db.prepare("SELECT 1 FROM settings WHERE key='seed_areas'").get()) {
      if (!db.prepare("SELECT COUNT(*) n FROM masters WHERE type='area'").get().n) { const sh = getS('shipping', {}); db.prepare('INSERT INTO masters (type, data, sort, active) VALUES (?,?,?,1)').run('area', JSON.stringify({ name: sh.zoneName || CAT.ZONE.name, pins: [String(sh.pin || CAT.ZONE.pin)], fee: null, urgent: true, lat: sh.zoneLat != null ? +sh.zoneLat : CAT.ZONE.lat, lng: sh.zoneLng != null ? +sh.zoneLng : CAT.ZONE.lng, km: sh.zoneKm != null ? +sh.zoneKm : CAT.ZONE.km }), 0); }
      db.prepare("INSERT INTO settings (key, value) VALUES ('seed_areas', '1')").run();
    }
    /* catalogue photos (once): products that still have no photo get the catalogue photos; photos an admin added are kept */
    if (!db.prepare("SELECT 1 FROM settings WHERE key='seed_photos1'").get()) {
      db.prepare('SELECT id, data FROM products').all().forEach(r => { const p = CAT.P.find(x => x.id === r.id); if (!p || !p.images) return; const d = J(r.data, {}); let ch = false;
        if (!Array.isArray(d.images) || !d.images.length) { d.images = p.images; ch = true; }
        if (p.oimg && !d.oimg && JSON.stringify(d.images) === JSON.stringify(p.images)) { d.oimg = p.oimg; ch = true; }
        if (ch) db.prepare('UPDATE products SET data=? WHERE id=?').run(JSON.stringify(d), r.id); });
      db.prepare("INSERT INTO settings (key, value) VALUES ('seed_photos1', '1')").run();
    }
    /* frame themes: added once, also on databases made before this feature; after that the admin owns the list */
    if (!db.prepare("SELECT 1 FROM settings WHERE key='seed_frames'").get()) {
      const have = db.prepare("SELECT COUNT(*) n FROM masters WHERE type='frametheme'").get().n;
      if (!have) CAT.FRAMES.forEach((f, i) => db.prepare('INSERT INTO masters (type, data, sort, active) VALUES (?,?,?,1)').run('frametheme', JSON.stringify({ name: f.name, src: f.src, x: f.win[0], y: f.win[1], w: f.win[2], h: f.win[3], ids: f.ids }), i));
      db.prepare("INSERT INTO settings (key, value) VALUES ('seed_frames', '1')").run();
    }
    /* the starter frames are also offered on the Shraddhanjali photo (once; the admin can untick it later) */
    if (!db.prepare("SELECT 1 FROM settings WHERE key='seed_frames_shr'").get()) {
      const want = CAT.FRAMES.filter(f => f.ids.includes('shr')).map(f => f.src);
      db.prepare("SELECT id, data FROM masters WHERE type='frametheme'").all().forEach(r => { const d = J(r.data, {}); if (want.includes(d.src) && Array.isArray(d.ids) && !d.ids.includes('shr')) { d.ids.push('shr'); db.prepare('UPDATE masters SET data=? WHERE id=?').run(JSON.stringify(d), r.id); } });
      db.prepare("INSERT INTO settings (key, value) VALUES ('seed_frames_shr', '1')").run();
    }
    /* every default page that is missing (About us was skipped on new installs because the policy pages were added first) */
    if (!db.prepare("SELECT 1 FROM settings WHERE key='seed_pages2'").get()) {
      for (const [slug, title, body] of PAGES_DEF) if (!db.prepare('SELECT 1 FROM pages WHERE slug=?').get(slug)) db.prepare('INSERT INTO pages (slug, data, published, updated) VALUES (?,?,1,?)').run(slug, JSON.stringify({ title, body, footer: true }), Date.now());
      db.prepare("INSERT INTO settings (key, value) VALUES ('seed_pages2', '1')").run();
    }
    if (!db.prepare('SELECT COUNT(*) n FROM pages').get().n) PAGES_DEF.forEach(([slug, title, body]) => db.prepare('INSERT INTO pages (slug, data, published, updated) VALUES (?,?,1,?)').run(slug, JSON.stringify({ title, body, footer: true }), now));
    const SP = CAT.SHIP.porter, SC = CAT.SHIP.courier;
    const SD = CAT.STUDENT;
    const defaults = {
      welcome: { on: false, pct: 5, max: 100, min: 0, withCoupon: false, label: '' },
      student: { on: false, pct: SD.pct, max: SD.max, min: SD.min, ids: SD.ids, cats: [], from: '', to: '', idCard: true, withCoupon: false, withOffer: true, perMonth: SD.perMonth, label: '' },
      methods: { localName: CAT.SHIP.localName, localNote: '', free: 0, pickupName: CAT.SHIP.pickupName, porterOn: SP.on, porterName: SP.name, porterFee: SP.fee, porterFree: SP.free, porterCod: SP.cod, porterNote: SP.note,
        courierOn: SC.on, courierName: SC.name, cover: SC.cover, feeGuj: SC.feeGuj, feeOther: SC.feeOther, courierFree: SC.free, dGuj: SC.dGuj, dOther: SC.dOther, courierCod: SC.cod, courierNote: SC.note, track: SC.track,
        porterCos: ['Porter', 'Rapido', 'Uber Connect'], courierCos: ['DTDC = https://www.dtdc.in/trace.asp', 'Delhivery = https://www.delhivery.com/track/package/{no}', 'India Post = https://www.indiapost.gov.in', 'Blue Dart = https://www.bluedart.com', 'Shree Maruti Courier', 'ST Courier'] },
      site: { name: CAT.BRAND.name, tagline: CAT.BRAND.tag, by: CAT.BRAND.by, legal: CAT.BRAND.legal, gstin: CAT.BRAND.gstin, web: CAT.BRAND.web, logo: '' },
      contact: { phone: CAT.SITE.phone, whatsapp: CAT.SITE.whatsapp, email: CAT.SITE.email, address: CAT.STUDIO.address + ', Gujarat', hoursText: CAT.SITE.hoursText },
      social: { google: '', facebook: '', instagram: '', youtube: '', x: '', linkedin: '' },
      shipping: { home: true, fee: CAT.DELIVERY, pickup: true, urgent: true, urgentKm: CAT.URGENT.km, urgentMins: CAT.URGENT.mins, zoneName: CAT.ZONE.name, zoneLat: CAT.ZONE.lat, zoneLng: CAT.ZONE.lng, zoneKm: CAT.ZONE.km, pin: CAT.ZONE.pin, studioLat: CAT.STUDIO.lat, studioLng: CAT.STUDIO.lng, studioAddress: CAT.STUDIO.address, open: CAT.HOURS.open, close: CAT.HOURS.close, areas: CAT.SITE.areas },
      payment: { online: true, cod: true, studio: true, rzpKey: process.env.RAZORPAY_KEY_ID || '', rzpSecret: process.env.RAZORPAY_KEY_SECRET || '', rzpWebhook: process.env.RAZORPAY_WEBHOOK_SECRET || '', pendingHours: 24 },
      tax: { gst: CAT.GST * 100, hsn: '4911', inclusive: false },
      invoice: { title: '', footer: 'Thank you for ordering from us.', signatory: 'Authorised signatory', thermal: '80', customerBill: 'thermal' },
      notify: { email: '', onOrder: true, onQuote: true, smtpHost: '', smtpPort: 587, smtpUser: '', smtpPass: '', smtpFrom: '', sms: process.env.FAST2SMS_KEY || '', custMail: true },
      general: { open: true, closedMsg: 'We are closed right now. You can still browse; orders open again soon.', keepDays: 7, topbar: '', heroPill: '', heroTitle: CONTENT_DEF.hero.title, heroLead: CONTENT_DEF.hero.lead }
    };
    for (const k in defaults) { const cur = getS(k, null); setS(k, Object.assign({}, defaults[k], cur || {})); }
    /* one time: the shop's own details (sent by the owner on 21 Dec 2026) replace the sample values */
    if (!getS('seed_details1', null)) {
      const up = (k, v) => setS(k, Object.assign({}, getS(k, {}), v));
      const ADDR = "Shop No. 14 & 15, Ground Floor, Brahmanand Chamber Vibhag 2, below Sanjivani Hospital, M.P. Shah Arts & Science College Road, Surendranagar 363002";
      up('site', { owner: 'Devaiya Mahadevbhai B', legal: 'ADRITI ENTERPRISE', by: 'A brand operated by ADRITI ENTERPRISE', gstin: '24AXNPD5485C2ZI', grievanceName: 'Mohit Patel', grievanceEmail: 'myprintingo229@gmail.com' });
      up('contact', { phone: '+91 96874 24555', whatsapp: '919687424555', email: 'myprintingo229@gmail.com', address: ADDR + ', Gujarat', hoursText: 'Mon to Sat, 9:30 am to 8 pm · Sunday closed' });
      up('social', { instagram: 'https://www.instagram.com/my_printingo/', facebook: 'https://www.facebook.com/profile.php?id=61597904576931' });
      up('shipping', { fee: 20, pickup: true, urgent: true, urgentKm: 3, urgentMins: 30, studioAddress: ADDR, open: 9.5, close: 20 });
      const m = getS('methods', {});
      up('methods', { free: 399, courierOn: true, feeGuj: 79, feeOther: 199, courierFree: 999, dGuj: 5, dOther: 8, courierCos: ['Anjali Courier'].concat((m.courierCos || []).filter(x => !/^anjali/i.test(x))) });
      up('invoice', { signatory: 'Adriti Enterprise', footer: 'Thank you for ordering from us.', customerBill: 'thermal' });
      up('payment', { cod: true, studio: true });
      up('welcome', { on: true, pct: 5, max: 299 });
      up('student', { on: true, pct: 10 });
      /* delivery area: Surendranagar 363001 and 363002, ₹20 */
      const ar = db.prepare("SELECT id, data FROM masters WHERE type='area' ORDER BY sort, id").get();
      if (ar) { const d = J(ar.data, {}); db.prepare('UPDATE masters SET data=?, active=1 WHERE id=?').run(JSON.stringify(Object.assign(d, { name: 'Surendranagar', pins: ['363001', '363002'], fee: 20, urgent: true })), ar.id); }
      /* automatic offers: 10% above ₹1,499, 15% above ₹1,999, 20% above ₹2,999 */
      db.prepare("DELETE FROM masters WHERE type='offer'").run();
      [[1499, 10], [1999, 15], [2999, 20]].forEach(([min, pct], i) => db.prepare('INSERT INTO masters (type, data, sort, active) VALUES (?,?,?,1)').run('offer', JSON.stringify({ min, off: 0, pct, max: 0 }), i));
      /* 30-minute delivery: passport and Shraddhanjali photos only */
      for (const r of db.prepare("SELECT id, data FROM products WHERE id IN ('pp','shr','exam','visa')").all()) { const d = J(r.data, {}); d.urgent = r.id === 'pp' || r.id === 'shr'; db.prepare('UPDATE products SET data=? WHERE id=?').run(JSON.stringify(d), r.id); }
      /* coupon FPRINTGO10: 10% off (no end date yet) */
      if (!db.prepare("SELECT 1 FROM coupons WHERE code='FPRINTGO10'").get()) db.prepare('INSERT INTO coupons (code, data, active, used, created) VALUES (?,?,1,0,?)').run('FPRINTGO10', JSON.stringify({ desc: '10% off', type: 'pct', value: 10, max: 0, min: 0, start: '', end: '', limit: 0, perUser: 1 }), Date.now());
      /* contact page: real hours */
      const cp = db.prepare("SELECT data FROM pages WHERE slug='contact-us'").get();
      if (cp) { const d = J(cp.data, {}); if (/Monday to Saturday, 10 am to 8 pm\./.test(d.body || '')) { d.body = d.body.replace('Monday to Saturday, 10 am to 8 pm.', 'Monday to Saturday, 9:30 am to 8 pm.'); db.prepare("UPDATE pages SET data=? WHERE slug='contact-us'").run(JSON.stringify(d)); } }
      setS('seed_details1', 1);
    }
    /* one time (25 Dec 2026): the home slideshow uses wide 3:2 pictures, so nothing is cut and they stay sharp */
    if (!getS('seed_slides_wide', null)) {
      const NEW = { 'img/frame-set.jpg': 'img/slide-frame-set.jpg', 'img/acrylic.jpg': 'img/slide-acrylic.jpg', 'img/frame-wall.jpg': 'img/slide-frame-wall.jpg', 'img/frame-desk.jpg': 'img/slide-frame-desk.jpg' };
      for (const r of db.prepare("SELECT id, data FROM masters WHERE type='slide'").all()) { const d = J(r.data, {}); if (NEW[d.src]) { d.src = NEW[d.src]; db.prepare('UPDATE masters SET data=? WHERE id=?').run(JSON.stringify(d), r.id); } }
      setS('seed_slides_wide', 1);
    }
    /* one time (28 Dec 2026): the shop address exactly as on the GST certificate (REG-06), wherever the old text is still used */
    if (!getS('seed_gst_addr', null)) {
      const NEWA = 'Shop No. 14 & 15, Ground Floor, Brahmanand Chamber Vibhag 2, below Sanjivani Hospital, M.P. Shah Arts & Science College Road, Surendranagar 363002';
      const OLD = /Brahmand Chambers?,?\s*(below Sanjivani Hospital,\s*)?opp\.?\s*M\.?P\.? Shah Arts (&|and)? ?Science College,\s*Main Road,\s*Surendranagar,?\s*363001/gi;
      const fixs = t => typeof t === 'string' ? t.replace(OLD, NEWA) : t;
      const ct = getS('contact', null); if (ct && OLD.test(ct.address || '')) { OLD.lastIndex = 0; setS('contact', Object.assign({}, ct, { address: fixs(ct.address) })); } OLD.lastIndex = 0;
      const sh = getS('shipping', null); if (sh && OLD.test(sh.studioAddress || '')) { OLD.lastIndex = 0; setS('shipping', Object.assign({}, sh, { studioAddress: fixs(sh.studioAddress) })); } OLD.lastIndex = 0;
      for (const r of db.prepare('SELECT slug, data FROM pages').all()) { const v = r.data.replace(OLD, NEWA.replace(/&/g, '\\u0026')); if (v !== r.data) db.prepare('UPDATE pages SET data=? WHERE slug=?').run(v, r.slug); }
      setS('seed_gst_addr', 1);
    }
    /* one time (28 Dec 2026): a GST rate for every product, from the GST 2.0 rate schedule (only where none is set) */
    if (!getS('seed_gst_rates', null)) {
      for (const r of db.prepare('SELECT id, data FROM products').all()) { const d = J(r.data, {}); if (d.gst != null && d.gst !== '') continue;
        if (GSTTEX.includes(r.id)) Object.assign(d, { gst: 5, gstHi: 18, gstLim: 2500 }); else d.gst = GST5.includes(r.id) ? 5 : 18;
        db.prepare('UPDATE products SET data=? WHERE id=?').run(JSON.stringify(d), r.id); }
      setS('seed_gst_rates', 1);
    }
    /* one time: two HSN codes corrected after checking online (only if they still hold the earlier default) */
    if (!getS('seed_hsn_fix1', null)) {
      for (const [id, was, now] of [['standee', '4911', '7616'], ['glass-print', '7020', '7013']]) { const r = db.prepare('SELECT data FROM products WHERE id=?').get(id); if (!r) continue; const d = J(r.data, {}); if (d.hsn === was) { d.hsn = now; db.prepare('UPDATE products SET data=? WHERE id=?').run(JSON.stringify(d), id); } }
      setS('seed_hsn_fix1', 1);
    }
    /* one time (28 Dec 2026): HSN codes for products that have none, and shop hours that match the website text */
    if (!getS('seed_hsn_hours', null)) {
      for (const r of db.prepare('SELECT id, data FROM products').all()) { const d = J(r.data, {}); if (!d.hsn && HSN_DEF[r.id]) { d.hsn = HSN_DEF[r.id]; db.prepare('UPDATE products SET data=? WHERE id=?').run(JSON.stringify(d), r.id); } }
      const sh = getS('shipping', null); if (sh && +sh.open === 10 && +sh.close === 19) setS('shipping', Object.assign({}, sh, { open: 9.5, close: 20 }));
      setS('seed_hsn_hours', 1);
    }
    /* one time: the rest, chosen for the owner on 21 Dec 2026 (he asked us to decide) */
    if (!getS('seed_details2', null)) {
      const up = (k, v) => setS(k, Object.assign({}, getS(k, {}), v));
      up('shipping', { studioLat: 22.72228, studioLng: 71.64414 });
      up('site', { tagline: 'Your memories, printed with care.' });
      const g = getS('general', {});
      if (!g.heroTitle || g.heroTitle === CONTENT_DEF.hero.title) up('general', { heroPill: 'Surendranagar studio · Mon to Sat, 9:30 am to 8 pm', heroTitle: 'Your photos, printed fast and delivered.', heroLead: 'Passport photos, prints up to 30×40, frames, mugs, t-shirts and banners. Upload from your phone and pay by UPI or cash. ₹20 delivery in Surendranagar, courier all over India.' });
      if (!db.prepare("SELECT data FROM masters WHERE type='marquee'").all().some(m => /courier/i.test(J(m.data, {}).text || ''))) db.prepare('INSERT INTO masters (type, data, sort, active) VALUES (?,?,?,1)').run('marquee', JSON.stringify({ text: 'Courier all over India' }), 99);
      const st = getS('student', {}); up('student', { max: 200, ids: [], cats: [], on: st.on !== false });
      const cp = db.prepare("SELECT data FROM coupons WHERE code='FPRINTGO10'").get();
      if (cp) { const d = J(cp.data, {}); if (!d.end && !d.max && !d.min) db.prepare("UPDATE coupons SET data=? WHERE code='FPRINTGO10'").run(JSON.stringify(Object.assign(d, { desc: '10% off, up to ₹200', min: 299, max: 200, end: '2027-03-31', perUser: 1 }))); }
      const ab = db.prepare("SELECT data FROM pages WHERE slug='about-us'").get();
      if (ab) { const d = J(ab.data, {}); if (/deliver them across Surendranagar\.$/.test((d.body || '').trim())) { d.body = ABOUT_US; db.prepare("UPDATE pages SET data=? WHERE slug='about-us'").run(JSON.stringify(d)); } }
      setS('seed_details2', 1);
    }
    /* Shraddhanjali gets its own category (once), right after Passport & Photos; its staff rule follows it */
    if (!getS('seed_shr_cat', null)) {
      const pc = db.prepare("SELECT id, sort, data FROM categories WHERE name='Passport & Photos' AND parent_id IS NULL").get();
      if (!db.prepare("SELECT 1 FROM categories WHERE name='Shraddhanjali' AND parent_id IS NULL").get()) {
        const at = pc ? pc.sort + 1 : 0; db.prepare('UPDATE categories SET sort=sort+1 WHERE sort>=? AND parent_id IS NULL').run(at);
        db.prepare('INSERT INTO categories (name, parent_id, data, sort, active) VALUES (?,?,?,?,1)').run('Shraddhanjali', null, JSON.stringify({ blurb: 'Memorial photos with name and dates, printed and framed. Same day near our studio.', color: '#8a6d3b', size: 'k3' }), at); }
      if (pc) { const d = J(pc.data, {}); if (d.blurb === 'Passport, visa, Shraddhanjali and photo prints in every size.') { d.blurb = 'Passport, visa and exam photos, and photo prints in every size.'; db.prepare('UPDATE categories SET data=? WHERE id=?').run(JSON.stringify(d), pc.id); } }
      const r = db.prepare("SELECT data FROM products WHERE id='shr'").get(); if (r) { const d = J(r.data, {}); if (d.cat === 'Passport & Photos') { d.cat = 'Shraddhanjali'; d.sub = ''; db.prepare("UPDATE products SET data=?, updated=? WHERE id='shr'").run(JSON.stringify(d), Date.now()); } }
      try { for (const x of db.prepare("SELECT dept, user_id, active FROM assign_rules WHERE cat='Passport & Photos'").all()) if (!db.prepare("SELECT 1 FROM assign_rules WHERE cat='Shraddhanjali'").get()) db.prepare('INSERT INTO assign_rules (cat, dept, user_id, active, created) VALUES (?,?,?,?,?)').run('Shraddhanjali', x.dept, x.user_id, x.active, Date.now()); } catch (e) { }
      setS('seed_shr_cat', 1);
    }
    /* wording fixes (once): small letters where grammar needs them, one spelling (customised), the studio address in About us,
       and the two pillow designs renamed after the cartoon pictures were replaced. Only text that still matches the old words changes. */
    if (!getS('seed_text_fix1', null)) {
      const site = getS('site', {}); if (site.by === 'A Brand operated by ADRITI ENTERPRISE') setS('site', Object.assign({}, site, { by: 'A brand operated by ADRITI ENTERPRISE' }));
      for (const c of db.prepare('SELECT id, data FROM categories').all()) { const d = J(c.data, {}); if (typeof d.blurb === 'string' && d.blurb.includes('customized frames')) { d.blurb = d.blurb.replace('customized frames', 'customised frames'); db.prepare('UPDATE categories SET data=? WHERE id=?').run(JSON.stringify(d), c.id); } }
      const PR = [['6 x 3 ft with aluminium stand and carry bag.', '6×3 ft with an aluminium stand and carry bag.'], ['Credit card shaped pen drive', 'Credit card size pen drive'], ['laser engraved', 'laser-engraved']];
      for (const r of db.prepare('SELECT id, data FROM products').all()) { const d = J(r.data, {}), before = JSON.stringify(d);
        if (d.n === 'Customized frame') d.n = 'Customised frame';
        if (typeof d.d === 'string') PR.forEach(([a, b]) => { d.d = d.d.split(a).join(b); });
        if (r.id === 'pillow-print' && Array.isArray(d.q)) d.q.forEach(q => { if (q[2] === 'Mickey Mouse') q[2] = 'Navy dots'; if (q[2] === 'Minions') q[2] = 'Yellow balloons'; });
        if (JSON.stringify(d) !== before) db.prepare('UPDATE products SET data=? WHERE id=?').run(JSON.stringify(d), r.id); }
      const PG = [['from our studio on Main Road, opposite M.P. Shah Arts & Science College, Surendranagar, Gujarat.', 'from our studio in Brahmanand Chamber, M.P. Shah Arts & Science College Road, Surendranagar, Gujarat.'], ['Shraddhanjali photos and Besnu cards, photo mugs, custom t-shirts, tote bags and flex banners.', 'Shraddhanjali photos and Besnu cards, photo albums, photo mugs, custom t-shirts, gifts and flex banners.'], ['You sign up with your mobile number (and a one-time code where we ask for it). Keep your password and codes private;', 'You sign in with Google or with a one-time code sent to your mobile number. Keep your codes private;'], ['UPI, cards, netbanking through', 'UPI, cards, net banking through']];
      for (const r of db.prepare('SELECT slug, data FROM pages').all()) { const d = J(r.data, {}); if (typeof d.body !== 'string') continue; let b = d.body; PG.forEach(([a, x]) => { b = b.split(a).join(x); }); if (b !== d.body) { d.body = b; db.prepare('UPDATE pages SET data=? WHERE slug=?').run(JSON.stringify(d), r.slug); } }
      setS('seed_text_fix1', 1);
    }
    /* student offer switched off once (the owner asked to remove it from the website). It can be switched on again in Marketing › Student offer. */
    if (!getS('seed_student_off', null)) { const st = getS('student', null); if (st) setS('student', Object.assign({}, st, { on: false })); setS('seed_student_off', 1); }
    /* one time: delivery company names are for admin only; give the public ways neutral names */
    if (!getS('seed_methods2', null)) { const m = getS('methods', {}); if (/porter|rapido/i.test(m.porterName || '')) m.porterName = 'Same-day express'; if (/porter|rapido/i.test(m.porterNote || '')) m.porterNote = 'Same day by a bike rider, booked after your order is printed.'; if (/dtdc|delhivery|india post|blue ?dart/i.test(m.courierNote || '')) m.courierNote = 'Packed safely and sent with a trusted courier. Tracking number on your order page.'; setS('methods', m); setS('seed_methods2', 1); }
    /* one time: replace the old sample phone number with the shop's help number */
    if (!getS('seed_phone1', null)) { const c = getS('contact', {}); if (!c.phone || /98250\s?00000/.test(c.phone)) setS('contact', Object.assign({}, c, { phone: '+91 96874 24555', whatsapp: '919687424555' })); setS('seed_phone1', 1); }
  }

  /* ---------- live config for the website and for price checks ---------- */
  let cache = null;
  const masters = (type, all) => db.prepare(`SELECT * FROM masters WHERE type=? ${all ? '' : 'AND active=1'} ORDER BY sort, id`).all(type).map(r => Object.assign(J(r.data, {}), { id: r.id, sort: r.sort, active: !!r.active }));
  function productOut(r) {
    const d = J(r.data, {});
    return Object.assign(d, { id: r.id, sort: r.sort, active: !!r.active, deleted: !!r.deleted, stock: r.stock, updated: r.updated });
  }
  function getConfig() {
    if (cache) return cache;
    const S = k => getS(k, {});
    const site = S('site'), contact = S('contact'), ship = S('shipping'), pay = S('payment'), tax = S('tax'), gen = S('general'), inv = S('invoice'), social = S('social');
    const cats = db.prepare('SELECT * FROM categories WHERE active=1 ORDER BY sort, id').all();
    const top = cats.filter(c => !c.parent_id);
    const PR = {}; masters('printsize').forEach(m => { PR[m.size] = [+m.print, +m.glass, +m.lam]; });
    const fin = masters('attribute', true).find(a => a.system === 'finish');
    const P = db.prepare('SELECT * FROM products WHERE active=1 AND deleted=0 ORDER BY sort, id').all().map(productOut)
      .filter(p => top.some(c => c.name === p.cat))
      .map(p => {
        const o = { id: p.id, n: p.n, cat: p.cat, sub: p.sub || '', d: p.d, ic: p.ic || 'photo', bg: p.bg || '#e7e8ec', u: p.u || 'pcs', tag: p.tag || '', about: p.about || [], images: p.images || [], oimg: Array.isArray(p.oimg) && Array.isArray(p.images) ? p.oimg.map(x => Number.isInteger(x) && x >= 0 && x < p.images.length ? x : null) : undefined, brand: p.brand || '', featured: !!p.featured, popular: !!p.popular, qsLabel: p.qsLabel || '', blurb: p.blurb || '', fast: !!p.fast, urgent: !!p.urgent, hsn: p.hsn || '', gst: p.gst != null && p.gst !== '' ? +p.gst : undefined, gstHi: p.gstHi != null && p.gstHi !== '' ? +p.gstHi : undefined, gstLim: p.gstHi != null && p.gstHi !== '' ? (+p.gstLim || 2500) : undefined, days: p.days > 1 ? p.days : 1 };
        if (p.sqft) { o.sqft = true; o.sq = Object.assign({}, CAT.sqOf({ sq: p.sq })); }
        if (p.alb) { o.alb = true; o.al = CAT.alOf({ al: p.al }); }
        if (p.vis === 'groups') { o.vis = 'groups'; o.groups = p.groups || []; }
        if (p.fin) { o.fin = true; o.q = Object.keys(PR).map(s => [s, PR[s][0]]); } else o.q = p.q;
        if (p.track) { o.oos = !(p.stock > 0); o.left = p.stock; }
        return o;
      }).filter(p => p.q && p.q.length);
    /* [placeholders] in the policy pages are filled from Settings › Website & brand, so the owner fills them once */
    const addr = String(contact.address || '').trim(), owner = String(site.owner || '').trim(), gName = String(site.grievanceName || owner).trim(), gMail = String(site.grievanceEmail || contact.email || '').trim();
    const FILL = [[/\[complete business address\], Surendranagar, Gujarat, India( – \[PIN code\])?/g, addr], [/\[complete business address\]/g, addr], [/ – \[PIN code\]/g, ''], [/\[official email\]/g, contact.email || ''], [/\[email\]/g, gMail],
      [/\[(full legal name|proprietor name)\]/g, owner], [/Grievance Officer: \[name\]/g, gName && 'Grievance Officer: ' + gName], [/Name: \[full name\]/g, gName && 'Name: ' + gName], [/Privacy contact: \[name\]/g, gName && 'Privacy contact: ' + gName], [/\[full name\]|\[name\]/g, gName],
      [/ ?GSTIN: \[GSTIN, if registered\]\./g, site.gstin ? ' GSTIN: ' + site.gstin + '.' : '', true]];
    const fill = t => FILL.reduce((x, [re, v, always]) => v || always ? x.replace(re, v) : x, String(t || ''));
    const pages = db.prepare('SELECT * FROM pages WHERE published=1 ORDER BY slug').all().map(r => { const d = J(r.data, {}); return { slug: r.slug, title: d.title, body: fill(d.body), footer: d.footer !== false }; });
    const hours = { open: +ship.open, close: +ship.close };
    cache = {
      PR, FIN: fin && fin.values && fin.values.length === 3 ? fin.values : CAT.FIN, P,
      DELIVERY: +ship.fee, GST: (+tax.gst) / 100, OFFERS: masters('offer').map(o => ({ min: +o.min, off: +o.off || 0, pct: +o.pct || 0, max: +o.max || 0 })),
      AREAS: masters('area', true).map(a => ({ name: a.name, pins: a.pins || [], on: !!a.active, fee: a.fee == null || a.fee === '' ? null : +a.fee, urgent: a.urgent !== false, lat: a.lat == null || a.lat === '' ? null : +a.lat, lng: a.lng == null || a.lng === '' ? null : +a.lng, km: a.km == null || a.km === '' ? null : +a.km })),
      ZONE: { name: ship.zoneName, lat: +ship.zoneLat, lng: +ship.zoneLng, km: +ship.zoneKm, pin: String(ship.pin || '') },
      HOURS: hours, STUDIO: { lat: +ship.studioLat, lng: +ship.studioLng, address: ship.studioAddress },
      URGENT: { km: +ship.urgentKm, mins: +ship.urgentMins, ids: P.filter(p => p.urgent).map(p => p.id) },
      BRAND: { name: site.name, tag: site.tagline, by: site.by, legal: site.legal, gstin: site.gstin, address: contact.address, phone: contact.phone, email: contact.email, web: site.web, logo: site.logo, title: inv.title, footer: inv.footer, signatory: inv.signatory },
      WELCOME: (() => { const v = getS('welcome', {}); return { on: !!v.on, pct: Math.max(0, Math.min(90, +v.pct || 0)), max: +v.max || 0, min: +v.min || 0, withCoupon: !!v.withCoupon, label: String(v.label || '') }; })(),
      STUDENT: (() => { const v = getS('student', {}); return { on: !!v.on, pct: +v.pct || 0, max: +v.max || 0, min: +v.min || 0, ids: v.ids || [], cats: v.cats || [], from: v.from || '', to: v.to || '', idCard: v.idCard !== false, withCoupon: !!v.withCoupon, withOffer: v.withOffer !== false, perMonth: +v.perMonth || 0, label: v.label || `Students get ${+v.pct || 0}% off` }; })(),
      BILL: (() => { const v = getS('invoice', {}); return { show: ['thermal', 'a4', 'both'].includes(v.customerBill) ? v.customerBill : 'thermal', roll: v.thermal === '58' ? '58' : '80' }; })(),
      LEGAL: { legal: site.legal || '', owner, gstin: site.gstin || '', address: addr, email: contact.email || '', phone: contact.phone || '', web: site.web || '', grievance: { name: gName, email: gMail, phone: String(site.grievancePhone || contact.phone || '') } },
      SITE: { name: site.name, logo: site.logo, theme: site.theme === 'green' ? 'green' : 'navy', phone: contact.phone, whatsapp: String(contact.whatsapp || '').replace(/\D/g, ''), email: contact.email, address: contact.address, hoursText: contact.hoursText, areas: (ship.footAreas && ship.footAreas.length) ? ship.footAreas : masters('area').map(a => a.name), areaTitle: ship.areaTitle || '', social, open: gen.open !== false, closedMsg: gen.closedMsg || '', keepDays: +gen.keepDays || 7 },
      SHIP: (() => { const m = getS('methods', {}); return { home: ship.home !== false, pickup: ship.pickup !== false, urgent: ship.urgent !== false, free: +m.free || 0, localName: m.localName, localNote: m.localNote || '', pickupName: m.pickupName,
        porter: { on: !!m.porterOn, name: m.porterName, fee: +m.porterFee || 0, free: +m.porterFree || 0, cod: !!m.porterCod, note: m.porterNote || '' },
        soonMsg: m.soonMsg || '', courier: { on: !!m.courierOn, name: m.courierName, cover: m.cover === 'gujarat' ? 'gujarat' : 'india', feeGuj: +m.feeGuj || 0, feeOther: +m.feeOther || 0, free: +m.courierFree || 0, dGuj: +m.dGuj || 4, dOther: +m.dOther || 7, cod: !!m.courierCod, note: m.courierNote || '', track: m.track || '' } }; })(),
      PAY: { online: pay.online !== false && !!(pay.rzpKey && pay.rzpSecret), cod: pay.cod !== false, studio: pay.studio !== false },
      FRAMES: masters('frametheme').map(f => ({ id: 'ft' + f.id, name: f.name, src: f.src, win: [+f.x, +f.y, +f.w, +f.h], ids: (f.ids || []).filter(id => P.some(p => p.id === id)) })).filter(f => f.ids.length),
      CATS: top.map(c => { const d = J(c.data, {}); return { name: c.name, blurb: d.blurb || '', color: d.color || '#111114', size: d.size || 'k4', subs: cats.filter(x => x.parent_id === c.id).map(x => x.name) }; }),
      CONTENT: { topbar: gen.topbar || '', hero: { pill: gen.heroPill || '', title: gen.heroTitle || '', lead: gen.heroLead || '' }, marquee: masters('marquee').map(m => m.text), slides: masters('slide').map(s => ({ src: s.src, t: s.t, l: s.l })), pages: pages.map(p => ({ slug: p.slug, title: p.title, body: p.body, footer: p.footer })) }
    };
    return cache;
  }
  function apply() { cache = null; CAT.configure(getConfig()); }
  /* the website sees only what customers may see: no keys, no stock numbers */
  function publicConfig() {
    const c = getConfig();
    /* products only for business price groups are not public */
    return Object.assign({}, c, { P: c.P.filter(p => p.vis !== 'groups').map(p => { const o = Object.assign({}, p); delete o.left; return o; }) });
  }

  /* ---------- coupons ---------- */
  function couponFor(code, sub, mobile, now) {
    code = String(code || '').trim().toUpperCase();
    if (!/^[A-Z0-9_-]{3,20}$/.test(code)) return { error: 'Please type a correct coupon code (letters and numbers only).' };
    const r = db.prepare('SELECT * FROM coupons WHERE code=?').get(code);
    if (!r || !r.active) return { error: `“${code}” is not a valid coupon code. Please check the spelling.` };
    const d = J(r.data, {}); now = now || Date.now();
    if (d.start && now < new Date(d.start + 'T00:00:00').getTime()) return { error: `Coupon ${code} starts on ${d.start}.` };
    if (d.end && now > new Date(d.end + 'T23:59:59').getTime()) return { error: `Coupon ${code} has expired.` };
    if (d.limit && r.used >= d.limit) return { error: `Coupon ${code} has been fully used.` };
    /* a personal coupon (birthday gift) works only for that customer's account */
    if (d.only) { if (!mobile) return { error: `Coupon ${code} is a personal gift. Please sign in with the mobile number it was sent to.` }; if (String(mobile) !== String(d.only)) return { error: `Coupon ${code} is a personal gift for another customer.` }; }
    if (mobile && d.perUser) { const n = db.prepare('SELECT COUNT(*) n FROM coupon_uses WHERE code=? AND mobile=?').get(code, mobile).n; if (n >= d.perUser) return { error: `You have already used coupon ${code}.` }; }
    if (sub != null && sub < (d.min || 0)) return { error: `Coupon ${code} works on orders of ₹${d.min} or more (before GST). Add ₹${d.min - sub} more.` };
    return { coupon: { code, type: d.type === 'pct' ? 'pct' : 'flat', value: +d.value, max: +d.max || 0, min: +d.min || 0, desc: d.desc || '' } };
  }

  /* ---------- stock ---------- */
  function stockCheck(items) {
    const need = {};
    items.forEach(i => { need[i.id] = (need[i.id] || 0) + i.n; });
    for (const id in need) {
      const r = db.prepare('SELECT data, stock FROM products WHERE id=?').get(id); if (!r) continue; const d = J(r.data, {});
      if (d.track && (r.stock || 0) < need[id]) return r.stock > 0 ? `Only ${r.stock} ${d.n} left in stock. Please lower the quantity.` : `${d.n} is out of stock right now. Please remove it from your cart.`;
    }
    return '';
  }
  function stockMove(items, sign) {
    let changed = false;
    items.forEach(i => { const r = db.prepare('SELECT data FROM products WHERE id=?').get(i.id); if (r && J(r.data, {}).track) { db.prepare('UPDATE products SET stock=MAX(0, COALESCE(stock,0) + ?) WHERE id=?').run(sign * i.n, i.id); changed = true; } });
    if (changed) apply();
  }

  seed(); apply();
  return { J, getS, setS, seed, apply, getConfig, publicConfig, masters, productOut, couponFor, stockCheck, stockMove, newId: () => crypto.randomBytes(6).toString('hex') };
};

/* NEET / JEE / CUET exam photos: one photo becomes passport photos (35×45 mm) and postcard photos (4×6 inch),
   each with the candidate's name and the photo date printed at the bottom, on a white strip.
   Used by the website (live preview) and the admin panel (300 DPI print files). */
(function () {
  const MM = 300 / 25.4; /* pixels per mm at 300 DPI */
  const EXAMS = ['NEET (UG)', 'JEE Main', 'CUET (UG)', 'Other NTA exam'];
  /* which pack: 0 = passport only, 1 = postcard only, 2 = both */
  const PACKS = [{ pp: 8, pc: 0 }, { pp: 0, pc: 2 }, { pp: 8, pc: 2 }];
  const pad2 = n => String(n).padStart(2, '0');
  const fmtDate = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || '')); return m ? `${m[3]}.${m[2]}.${m[1]}` : ''; };
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; };
  /* the details travel inside the cart line text, so bills and the admin see them too */
  const toText = o => [`Exam: ${o.exam}`, `Name on photo: ${o.name}`, `Photo date: ${fmtDate(o.date)}`].join(' · ');
  const parse = txt => { const s = String(txt || ''), g = re => { const m = re.exec(s); return m ? m[1].trim() : ''; };
    const d = g(/Photo date:\s*(\d{2}\.\d{2}\.\d{4})/); return { exam: g(/Exam:\s*([^·]+)/), name: g(/Name on photo:\s*([^·]+)/), date: d ? d.split('.').reverse().join('-') : '', dateText: d }; };
  const checkName = v => { v = String(v || '').replace(/\s+/g, ' ').trim(); if (!v) return 'Please type the name to print on the photo.'; if (v.length < 2) return 'The name looks too short.'; if (v.length > 40) return 'Please keep the name under 40 letters.'; if (!/^[\p{L}\p{M} .'-]+$/u.test(v)) return 'Use letters only in the name (no numbers or symbols).'; return ''; };
  const checkDate = v => { if (!/^\d{4}-\d{2}-\d{2}$/.test(String(v || ''))) return 'Please choose the date the photo was taken.'; const d = new Date(v + 'T12:00:00'), now = new Date(); if (isNaN(d)) return 'Please choose a real date.'; if (d.getTime() > now.getTime() + 864e5) return 'The photo date cannot be in the future.'; if (now - d > 400 * 864e5) return 'This photo is more than a year old. Exams ask for a recent photo. Please take a new one.'; return ''; };

  /* draw one photo with the name/date strip into box (x, y, w, h) */
  function tile(g, img, x, y, w, h, o) {
    o = o || {}; const strip = Math.round(h * (o.strip || .18)), ph = h - strip, z = o.zoom || 1, oy = o.y || 0, ox = o.x || 0;
    g.save(); g.fillStyle = '#fff'; g.fillRect(x, y, w, h); g.beginPath(); g.rect(x, y, w, ph); g.clip();
    if (img) { const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height, s = Math.max(w / iw, ph / ih) * z, dw = iw * s, dh = ih * s;
      /* keep the top of the head: when the photo is taller than the box, cut mostly from the bottom (shoulders), not from the hair */
      const fy = o.fy == null ? .1 : o.fy; g.drawImage(img, x + (w - dw) / 2 + ox * w, y + (ph - dh) * (dh > ph ? fy : .5) + oy * ph, dw, dh); }
    else { g.fillStyle = '#eef1f5'; g.fillRect(x, y, w, ph); g.fillStyle = '#c6ccd6'; g.beginPath(); g.arc(x + w / 2, y + ph * .42, w * .2, 0, 7); g.fill(); g.beginPath(); g.ellipse(x + w / 2, y + ph * 1.02, w * .4, ph * .36, 0, 0, 7); g.fill(); }
    g.restore();
    g.fillStyle = '#000'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const name = String(o.name || 'YOUR NAME').toUpperCase(), date = o.dateText || fmtDate(o.date) || 'DD.MM.YYYY';
    let fs = strip * .36; g.font = `700 ${fs}px Arial, sans-serif`; while (fs > 4 && g.measureText(name).width > w * .92) { fs -= .5; g.font = `700 ${fs}px Arial, sans-serif`; }
    g.fillText(name, x + w / 2, y + ph + strip * .33);
    g.font = `500 ${strip * .3}px Arial, sans-serif`; g.fillText(date, x + w / 2, y + ph + strip * .73);
    if (o.cut) { g.strokeStyle = '#bbb'; g.lineWidth = Math.max(1, w / 400); g.strokeRect(x, y, w, h); }
  }
  /* passport sheet: 4×6 inch landscape with 8 photos of 35×45 mm */
  function passportSheet(img, o, scale) {
    const k = scale || MM, W = Math.round(152.4 * k), H = Math.round(101.6 * k), c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); const w = 35 * k, h = 45 * k, gx = (W - 4 * w) / 5, gy = (H - 2 * h) / 3, n = (o && o.count) || 8;
    for (let i = 0; i < n; i++) tile(g, img, gx + (i % 4) * (w + gx), gy + Math.floor(i / 4) * (h + gy), w, h, Object.assign({ cut: true }, o));
    return c;
  }
  /* postcard: 4×6 inch portrait, the whole card is the photo with the strip at the bottom */
  function postcard(img, o, scale) {
    const k = scale || MM, W = Math.round(101.6 * k), H = Math.round(152.4 * k), c = document.createElement('canvas'); c.width = W; c.height = H;
    tile(c.getContext('2d'), img, 0, 0, W, H, Object.assign({ strip: .13 }, o)); return c;
  }
  /* quick checks on the uploaded photo: size, shape, white background (looks at the edges) */
  function checkPhoto(img) {
    const out = [], iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
    if (iw > ih * 1.05) out.push('Your photo is wide (landscape). Please use a standing (portrait) photo of the face and shoulders.');
    if (Math.min(iw, ih) < 600) out.push('Your photo is small, so the postcard print may look blurry. Please use a clearer photo.');
    try { const c = document.createElement('canvas'), s = 60; c.width = s; c.height = s; const g = c.getContext('2d'); g.drawImage(img, 0, 0, s, s); const d = g.getImageData(0, 0, s, s).data; let n = 0, bad = 0;
      for (let yy = 0; yy < s; yy++) for (let xx = 0; xx < s; xx++) { if (yy > s * .55 || (xx > 6 && xx < s - 7 && yy > 4)) continue; const i = (yy * s + xx) * 4, r = d[i], gg = d[i + 1], b = d[i + 2], mx = Math.max(r, gg, b), mn = Math.min(r, gg, b); n++; if (mn < 185 || mx - mn > 40) bad++; }
      if (n && bad / n > .35) out.push('The background does not look plain white. NTA asks for a white background, so please take the photo in front of a white wall.'); } catch (e) { }
    return out;
  }
  window.MPEXAM = { EXAMS, PACKS, MM, fmtDate, today, toText, parse, checkName, checkDate, tile, passportSheet, postcard, checkPhoto };
})();

/* Passport / visa photo camera for the website.
   1. Opens the phone camera with a face guide (oval for the head, eye line, shoulders) and live tips (light, distance).
   2. After the picture: brightness and contrast are adjusted automatically (light only: no beauty filter, no face change),
      and the background is replaced with plain white (or another colour) by an on-phone portrait cut-out (MODNet).
      Only background pixels change; the person's pixels are kept.
      The customer can compare with the original, fine-tune, move and zoom.
   3. Shows the print sheet with the number of copies of the chosen pack, then hands back two files:
      the adjusted photo for printing and the untouched original picture.
   If the camera cannot be opened, it falls back to the phone's own camera / gallery picker with the same steps 2–3. */
(function () {
  const OUT_W = 827; /* output width in px (35 mm at 600 DPI); height follows the aspect */
  let S = null; /* current session */

  const css = `
.pcm{position:fixed;inset:0;z-index:9999;background:#05070d;color:#fff;font:15px/1.4 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;display:flex;flex-direction:column;touch-action:none}
.pcm *{box-sizing:border-box}.pcm button{font:inherit;cursor:pointer}
.pcm-top{display:flex;justify-content:space-between;align-items:center;padding:10px 12px;gap:8px;position:relative;z-index:3}
.pcm-top b{font-size:16px}.pcm-x{background:rgba(255,255,255,.14);border:0;color:#fff;width:40px;height:40px;border-radius:50%;font-size:22px;line-height:1}
.pcm-stage{position:relative;flex:1;overflow:hidden}
.pcm-stage video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.pcm-stage video.mir{transform:scaleX(-1)}
.pcm-ov{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.pcm-tip{position:absolute;left:50%;transform:translateX(-50%);top:10px;background:rgba(0,0,0,.6);padding:7px 14px;border-radius:999px;font-weight:700;font-size:14px;white-space:nowrap;max-width:94%;overflow:hidden;text-overflow:ellipsis}
.pcm-tip.ok{background:#15803d}.pcm-tip.warn{background:#b45309}
.pcm-bar{display:flex;align-items:center;justify-content:space-around;padding:14px 10px calc(14px + env(safe-area-inset-bottom));gap:10px;background:#05070d;position:relative;z-index:3}
.pcm-shot{width:74px;height:74px;border-radius:50%;border:5px solid #fff;background:#F28C28;box-shadow:0 0 0 3px rgba(242,140,40,.4)}
.pcm-shot:disabled{opacity:.5}
.pcm-sm{background:rgba(255,255,255,.14);border:0;color:#fff;border-radius:12px;padding:10px 12px;min-width:82px;font-weight:600;font-size:13px}
.pcm-sm[aria-pressed=true]{background:#F28C28}
.pcm-cd{position:absolute;inset:0;display:grid;place-items:center;font-size:96px;font-weight:900;text-shadow:0 4px 20px rgba(0,0,0,.6);pointer-events:none}
.pcm-rv{flex:1;overflow:auto;padding:6px 14px 14px;display:flex;flex-direction:column;align-items:center;gap:10px}
.pcm-pic{position:relative;touch-action:none;border-radius:6px;overflow:hidden;box-shadow:0 8px 30px rgba(0,0,0,.5);background:#fff;max-width:min(78vw,330px)}
.pcm-pic canvas{display:block;width:100%;height:auto}
.pcm-pic svg{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;opacity:.85}
.pcm-seg{display:flex;background:rgba(255,255,255,.12);border-radius:999px;padding:3px}
.pcm-seg button{border:0;background:none;color:#fff;padding:7px 16px;border-radius:999px;font-weight:700;font-size:14px}
.pcm-seg button[aria-pressed=true]{background:#fff;color:#13294B}
.pcm-rows{width:100%;max-width:420px;display:grid;gap:8px}
.pcm-rows label{display:grid;grid-template-columns:96px 1fr 38px;align-items:center;gap:8px;font-size:14px}
.pcm-rows input[type=range]{width:100%;accent-color:#F28C28}
.pcm-note{font-size:13px;color:#c7cfdc;text-align:center;max-width:420px;margin:0}
.pcm-acts{display:flex;gap:10px;width:100%;max-width:420px}
.pcm-acts button{flex:1;border:0;border-radius:12px;padding:14px;font-weight:800;font-size:15px}
.pcm-go{background:#F28C28;color:#fff}.pcm-bk{background:rgba(255,255,255,.14);color:#fff}
.pcm-sheet{width:100%;max-width:520px;background:#fff;border-radius:6px;box-shadow:0 8px 30px rgba(0,0,0,.5)}
.pcm-sheet canvas{display:block;width:100%;height:auto;border-radius:6px}
.pcm-h{font-size:18px;font-weight:800;margin:4px 0 0;text-align:center}
@media(min-width:900px){.pcm-pic{max-width:300px}}
.pcm-busy{position:absolute;inset:0;display:grid;place-items:center;background:rgba(5,7,13,.55);color:#fff;font-weight:700;font-size:14px;text-align:center;padding:16px}
.pcm-busy i{display:block;width:34px;height:34px;margin:0 auto 10px;border:4px solid rgba(255,255,255,.3);border-top-color:#F28C28;border-radius:50%;animation:pcmspin .8s linear infinite}
@keyframes pcmspin{to{transform:rotate(360deg)}}
.pcm-bgs{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;max-width:420px}
.pcm-bgs button,.pcm-bgs label{display:flex;align-items:center;gap:6px;border:2px solid transparent;background:rgba(255,255,255,.12);color:#fff;border-radius:999px;padding:6px 11px 6px 6px;font-size:13px;font-weight:700;cursor:pointer}
.pcm-bgs [aria-pressed=true]{border-color:#F28C28;background:rgba(242,140,40,.18)}
.pcm-bgs i{width:22px;height:22px;border-radius:50%;border:1px solid rgba(255,255,255,.6);display:inline-block}
.pcm-bgs input[type=color]{width:26px;height:22px;border:0;padding:0;background:none}
.pcm-lab{font-size:13px;font-weight:700;color:#c7cfdc;margin:2px 0 -4px}`;

  /* ---------- background cut-out (MODNet portrait matting, runs on the phone with onnxruntime-web) ---------- */
  const BGS = [['white', 'White', '#ffffff'], ['offwhite', 'Off-white', '#f4f3ef'], ['blue', 'Light blue', '#d9e8f6'], ['grey', 'Light grey', '#e4e6ea'], ['orig', 'Keep original', '']];
  const BASE = (document.currentScript && document.currentScript.src || location.href).replace(/[^/]*$/, '');
  let ortP = null, sessP = null;
  const loadOrt = () => ortP || (ortP = new Promise((res, rej) => {
    if (window.ort) return res(window.ort);
    const sc = document.createElement('script'); sc.src = BASE + 'vendor/ort/ort.wasm.min.js'; sc.async = true;
    sc.onload = () => { try { ort.env.wasm.wasmPaths = BASE + 'vendor/ort/'; ort.env.wasm.numThreads = 1; res(ort); } catch (e) { rej(e); } };
    sc.onerror = () => { ortP = null; rej(new Error('runtime')); }; document.head.appendChild(sc);
  }));
  const session = () => sessP || (sessP = loadOrt().then(o => o.InferenceSession.create(BASE + 'models/modnet.onnx', { executionProviders: ['wasm'], graphOptimizationLevel: 'all' })).catch(e => { sessP = null; throw e; }));
  /* matte of region r of src (portrait area); returns a canvas as big as src, white = person */
  async function cutOut(src, r) {
    const sess = await session();
    const h = 512, w = Math.max(64, Math.round(512 * r.w / r.h / 32) * 32), c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#808080'; g.fillRect(0, 0, w, h); g.drawImage(src, r.x, r.y, r.w, r.h, 0, 0, w, h);
    const px = g.getImageData(0, 0, w, h).data, N = w * h, t = new Float32Array(3 * N);
    for (let i = 0; i < N; i++) { t[i] = px[i * 4] / 127.5 - 1; t[N + i] = px[i * 4 + 1] / 127.5 - 1; t[2 * N + i] = px[i * 4 + 2] / 127.5 - 1; }
    const out = await sess.run({ input: new ort.Tensor('float32', t, [1, 3, h, w]) }), m = out[Object.keys(out)[0]].data;
    const mi = g.createImageData(w, h); for (let i = 0; i < N; i++) { const v = Math.max(0, Math.min(255, Math.round(m[i] * 255))); mi.data[i * 4] = mi.data[i * 4 + 1] = mi.data[i * 4 + 2] = v; mi.data[i * 4 + 3] = 255; }
    g.putImageData(mi, 0, 0);
    const full = document.createElement('canvas'); full.width = src.width; full.height = src.height; const fg = full.getContext('2d');
    fg.fillStyle = '#000'; fg.fillRect(0, 0, full.width, full.height); fg.imageSmoothingQuality = 'high'; fg.drawImage(c, r.x, r.y, r.w, r.h);
    return full;
  }
  /* for a photo from the gallery: frame head and shoulders like a passport photo, from the cut-out.
     Head top = first row with the person; neck = narrowest row below the head before the shoulders widen. */
  function autoFrame(matte, aspect, sq) {
    const W = 240, k = W / matte.width, H = Math.round(matte.height * k), c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(matte, 0, 0, W, H); const d = g.getImageData(0, 0, W, H).data;
    const row = y => { let l = -1, r = -1; for (let x = 0; x < W; x++) if (d[(y * W + x) * 4] > 128) { if (l < 0) l = x; r = x; } return l < 0 ? null : [l, r]; };
    let top = -1; for (let y = 0; y < H; y++) { const q = row(y); if (q && q[1] - q[0] > W * .03) { top = y; break; } } if (top < 0) return null;
    let headW = 0, neck = -1, minW = 1e9, cx = W / 2;
    for (let y = top; y < H; y++) { const q = row(y); if (!q) continue; const w = q[1] - q[0];
      if (y - top < H * .02) continue;
      if (w > headW && neck < 0 && (headW === 0 || w < headW * 1.25)) { headW = w; cx = (q[0] + q[1]) / 2; }
      if (headW && w < minW && y - top > headW * .8) { minW = w; neck = y; }
      if (headW && y - top > headW * .9 && w > headW * 1.7) break; }
    if (neck < 0 || !headW) return null;
    const headH = (neck - top) * .95, fh = headH / (sq ? .58 : .64), fw = fh * aspect;
    return { x: (cx - fw / 2) / k, y: (top - fh * (sq ? .14 : .1)) / k, w: fw / k, h: fh / k };
  }

  const el = (h) => { const d = document.createElement('div'); d.innerHTML = h.trim(); return d.firstChild; };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  /* face guide in a frame of width w, height h (aspect 35:45 or 1:1) */
  function guideSVG(w, h, sq) {
    const cx = w / 2, cy = h * (sq ? .43 : .45), ry = h * (sq ? .30 : .33), rx = ry * .74, eye = cy - ry * .12, sh = h * (sq ? .80 : .86);
    return `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="none" stroke="#fff" stroke-width="2.5" stroke-dasharray="7 6"/>
<line x1="${cx - rx * .95}" y1="${eye}" x2="${cx + rx * .95}" y2="${eye}" stroke="#F28C28" stroke-width="2" stroke-dasharray="5 5"/>
<text x="${cx + rx + 6}" y="${eye + 4}" fill="#F28C28" font-size="${Math.max(10, w * .035)}" font-weight="700" font-family="system-ui,sans-serif">eyes</text>
<path d="M ${w * .04} ${h} C ${w * .06} ${sh} , ${cx - rx * 1.05} ${cy + ry * 1.05} , ${cx - rx * .55} ${cy + ry * .98} M ${w * .96} ${h} C ${w * .94} ${sh} , ${cx + rx * 1.05} ${cy + ry * 1.05} , ${cx + rx * .55} ${cy + ry * .98}" fill="none" stroke="#fff" stroke-width="2.5" stroke-dasharray="7 6"/>`;
  }

  function open(opts) {
    close();
    if (!document.getElementById('pcm-css')) { const st = document.createElement('style'); st.id = 'pcm-css'; st.textContent = css; document.head.appendChild(st); }
    const aspect = opts.aspect || 35 / 45, sq = Math.abs(aspect - 1) < .01;
    S = { opts, aspect, sq, facing: 'user', stream: null, timer: false, tick: null, root: el(`<div class="pcm" role="dialog" aria-modal="true" aria-label="Take your ${sq ? 'visa' : 'passport'} photo"></div>`) };
    document.body.appendChild(S.root); document.documentElement.style.overflow = 'hidden';
    S.onKey = e => { if (e.key === 'Escape') close(); }; document.addEventListener('keydown', S.onKey);
    if (!opts.upload && navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.isSecureContext !== false) cameraView(); else pickFallback();
  }

  function close() {
    if (!S) return; stopCam(); clearInterval(S.tick); document.removeEventListener('keydown', S.onKey);
    S.root.remove(); document.documentElement.style.overflow = ''; S = null;
  }
  function stopCam() { if (S && S.stream) { S.stream.getTracks().forEach(t => t.stop()); S.stream = null; } }

  /* ---------- 1. camera with face guide ---------- */
  async function cameraView() {
    const R = S.root;
    R.innerHTML = `<div class="pcm-top"><b>${S.sq ? 'Visa' : 'Passport'} photo</b><button class="pcm-x" data-x aria-label="Close">×</button></div>
<div class="pcm-stage"><video playsinline muted autoplay></video><svg class="pcm-ov" aria-hidden="true"></svg><div class="pcm-tip" role="status">Starting camera…</div><div class="pcm-cd" hidden></div></div>
<div class="pcm-bar"><button class="pcm-sm" data-flip>⟲ Switch camera</button><button class="pcm-shot" data-shot aria-label="Take photo" disabled></button><button class="pcm-sm" data-timer aria-pressed="false">⏱ 3 sec timer</button></div>`;
    R.querySelector('[data-x]').onclick = close;
    R.querySelector('[data-flip]').onclick = () => { S.facing = S.facing === 'user' ? 'environment' : 'user'; startCam(); };
    R.querySelector('[data-timer]').onclick = e => { S.timer = !S.timer; e.currentTarget.setAttribute('aria-pressed', S.timer); };
    R.querySelector('[data-shot]').onclick = shoot;
    S.ro = new ResizeObserver(drawOverlay); S.ro.observe(R.querySelector('.pcm-stage'));
    await startCam();
  }
  async function startCam() {
    stopCam(); const v = S.root.querySelector('video'), tip = S.root.querySelector('.pcm-tip');
    try {
      S.stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: S.facing, width: { ideal: 1920 }, height: { ideal: 1440 } } });
      v.srcObject = S.stream; v.classList.toggle('mir', S.facing === 'user'); await v.play().catch(() => { });
      await new Promise(r => v.videoWidth ? r() : v.addEventListener('loadedmetadata', r, { once: true }));
      S.root.querySelector('[data-shot]').disabled = false; drawOverlay(); liveTips();
    } catch (e) {
      tip.className = 'pcm-tip warn'; tip.textContent = 'Camera not allowed. Opening your phone camera instead…';
      setTimeout(() => { if (S) { stopCam(); pickFallback(); } }, 1200);
    }
  }
  /* the guide frame: centred, as large as fits, in CSS pixels of the stage */
  function frameRect() {
    const st = S.root.querySelector('.pcm-stage'), W = st.clientWidth, H = st.clientHeight;
    let fh = H * .78, fw = fh * S.aspect; if (fw > W * .86) { fw = W * .86; fh = fw / S.aspect; }
    return { W, H, x: (W - fw) / 2, y: (H - fh) / 2 + 10, w: fw, h: fh };
  }
  function drawOverlay() {
    if (!S || !S.root.querySelector('.pcm-ov')) return; const f = frameRect(), ov = S.root.querySelector('.pcm-ov');
    ov.setAttribute('viewBox', `0 0 ${f.W} ${f.H}`);
    ov.innerHTML = `<defs><mask id="pcmM"><rect width="${f.W}" height="${f.H}" fill="#fff"/><rect x="${f.x}" y="${f.y}" width="${f.w}" height="${f.h}" rx="6" fill="#000"/></mask></defs>
<rect width="${f.W}" height="${f.H}" fill="rgba(0,0,0,.55)" mask="url(#pcmM)"/><rect x="${f.x}" y="${f.y}" width="${f.w}" height="${f.h}" rx="6" fill="none" stroke="rgba(255,255,255,.9)" stroke-width="2"/>
<g transform="translate(${f.x} ${f.y})">${guideSVG(f.w, f.h, S.sq)}</g>
<text x="${f.W / 2}" y="${Math.min(f.H - 12, f.y + f.h + 26)}" text-anchor="middle" fill="#fff" font-size="13" font-family="system-ui,sans-serif">Head inside the oval · eyes on the line · look straight</text>`;
  }
  /* video pixels that sit under a stage rect (object-fit: cover; the mirror does not move a centred frame) */
  function videoRect(v, f) {
    const vw = v.videoWidth, vh = v.videoHeight, s = Math.max(f.W / vw, f.H / vh), ox = (f.W - vw * s) / 2, oy = (f.H - vh * s) / 2;
    let x = (f.x - ox) / s; const y = (f.y - oy) / s, w = f.w / s, h = f.h / s;
    if (S.facing === 'user') x = vw - x - w;
    return { x, y, w, h };
  }
  /* live light and distance tips, a few times a second */
  function liveTips() {
    clearInterval(S.tick); const v = S.root.querySelector('video'), tip = S.root.querySelector('.pcm-tip'), c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true });
    const fd = 'FaceDetector' in window ? (() => { try { return new window.FaceDetector({ fastMode: true, maxDetectedFaces: 1 }); } catch (e) { return null; } })() : null;
    let busy = false;
    S.tick = setInterval(async () => {
      if (!S || !v.videoWidth || busy) return; busy = true;
      try {
        const f = frameRect(), r = videoRect(v, f); c.width = 90; c.height = Math.round(90 / S.aspect);
        g.drawImage(v, r.x, r.y, r.w, r.h, 0, 0, c.width, c.height);
        const d = g.getImageData(c.width * .3, c.height * .25, c.width * .4, c.height * .4).data; let sum = 0;
        for (let i = 0; i < d.length; i += 4) sum += .299 * d[i] + .587 * d[i + 1] + .114 * d[i + 2];
        const lum = sum / (d.length / 4);
        let msg = 'Good. Keep still and take the photo', cls = 'ok';
        if (lum < 70) { msg = 'Too dark: face a window or a light'; cls = 'warn'; } else if (lum > 225) { msg = 'Too bright: move away from direct light'; cls = 'warn'; }
        if (fd && cls === 'ok') {
          const faces = await fd.detect(c).catch(() => null);
          if (faces && !faces.length) { msg = 'Bring your face inside the oval'; cls = 'warn'; }
          else if (faces && faces[0]) { const b = faces[0].boundingBox, fw = b.width / c.width, mx = (b.x + b.width / 2) / c.width;
            if (fw < .38) { msg = 'Come a little closer'; cls = 'warn'; } else if (fw > .72) { msg = 'Move a little back'; cls = 'warn'; } else if (Math.abs(mx - .5) > .1) { msg = 'Move your face to the centre'; cls = 'warn'; } }
        }
        tip.className = 'pcm-tip ' + cls; tip.textContent = msg;
      } catch (e) { } busy = false;
    }, 400);
  }
  async function shoot() {
    const v = S.root.querySelector('video'), btn = S.root.querySelector('[data-shot]'); btn.disabled = true;
    if (S.timer) { const cd = S.root.querySelector('.pcm-cd'); cd.hidden = false; for (let n = 3; n > 0; n--) { cd.textContent = n; await new Promise(r => setTimeout(r, 1000)); if (!S) return; } cd.hidden = true; }
    const full = document.createElement('canvas'); full.width = v.videoWidth; full.height = v.videoHeight;
    full.getContext('2d').drawImage(v, 0, 0);
    const r = videoRect(v, frameRect());
    clearInterval(S.tick); if (S.ro) S.ro.disconnect(); stopCam();
    review(full, r, 'camera');
  }

  /* ---------- fallback: phone camera app / gallery ---------- */
  function pickFallback() {
    const R = S.root;
    R.innerHTML = `<div class="pcm-top"><b>${S.sq ? 'Visa' : 'Passport'} photo</b><button class="pcm-x" data-x aria-label="Close">×</button></div>
<div class="pcm-rv" style="justify-content:center"><p class="pcm-h">Take or choose a photo</p><p class="pcm-note">Stand in front of a plain light wall, face the camera, keep your shoulders in the photo. You can move and zoom it in the next step.</p>
<div class="pcm-acts"><label class="pcm-go" style="text-align:center;border-radius:12px;padding:14px;font-weight:800">📷 Open camera<input type="file" accept="image/*" capture="user" hidden data-f></label></div>
<div class="pcm-acts"><label class="pcm-bk" style="text-align:center;border-radius:12px;padding:14px;font-weight:700">🖼 Choose from gallery<input type="file" accept="image/*" hidden data-f></label></div></div>`;
    R.querySelector('[data-x]').onclick = close;
    R.querySelectorAll('[data-f]').forEach(inp => inp.onchange = async () => {
      const f = inp.files && inp.files[0]; if (!f) return;
      const img = await loadImg(f).catch(() => null); if (!img) { alert('This photo could not be opened. Please try a JPG or PNG photo.'); return; }
      const c = document.createElement('canvas'), k = Math.min(1, 2400 / Math.max(img.width, img.height)); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      /* first guess: the largest 35:45 area, a little above the middle (faces are usually in the upper half) */
      let h = c.height, w = h * S.aspect; if (w > c.width) { w = c.width; h = w / S.aspect; }
      review(c, { x: (c.width - w) / 2, y: Math.max(0, (c.height - h) * .3), w, h }, 'file', f);
    });
  }
  const loadImg = f => new Promise((res, rej) => { const u = URL.createObjectURL(f), i = new Image(); i.onload = () => { res(i); }; i.onerror = rej; i.src = u; });

  /* ---------- 2. review: automatic light, compare, fine-tune, move and zoom ---------- */
  function review(src, rect0, from, origFile) {
    const H_OUT = Math.round(OUT_W / S.aspect), R = S.root;
    const st = { src, r: Object.assign({}, rect0), b: 0, c: 0, show: 'auto', from, origFile, bg: (S.rv && S.rv.src === src) ? S.rv.bg : 'white', framed: !!(S.rv && S.rv.src === src && S.rv.framed), col: (S.rv && S.rv.src === src) ? S.rv.col : '#ffffff', matte: (S.rv && S.rv.src === src) ? S.rv.matte : null };
    S.rv = st;
    R.innerHTML = `<div class="pcm-top"><b>Check your photo</b><button class="pcm-x" data-x aria-label="Close">×</button></div>
<div class="pcm-rv"><div class="pcm-pic" data-pic><div class="pcm-busy" data-busy hidden><div><i></i><span>Making a clean background…<br><small>The first time takes a little longer</small></span></div></div><canvas width="${OUT_W}" height="${H_OUT}" aria-label="Your photo"></canvas><svg viewBox="0 0 ${OUT_W} ${H_OUT}" aria-hidden="true" data-g hidden>${guideSVG(OUT_W, H_OUT, S.sq)}</svg></div>
<p class="pcm-lab">Background</p><div class="pcm-bgs" role="group" aria-label="Background">${BGS.map(([k, n, c]) => `<button type="button" data-bg="${k}" aria-pressed="${st.bg === k}"><i style="background:${c || 'linear-gradient(135deg,#7c8798,#c9b28f)'}"></i>${n}</button>`).join('')}<label aria-pressed="${st.bg === 'custom'}" data-bgl><input type="color" value="${st.col}" data-bgc aria-label="Choose a colour">Colour</label></div>
<div class="pcm-seg" role="group" aria-label="Compare"><button data-show="auto" aria-pressed="true">Light adjusted</button><button data-show="orig" aria-pressed="false">Original</button></div>
<div class="pcm-rows"><label>Brightness<input type="range" min="-40" max="40" value="0" data-b><span data-bv>0</span></label><label>Contrast<input type="range" min="-30" max="30" value="0" data-c><span data-cv>0</span></label>
<label>Zoom<input type="range" min="60" max="250" value="100" data-z><span data-zv>100%</span></label></div>
<p class="pcm-note">Only the background, light and contrast change. Your face is not changed: no beauty filter, no smoothing, no AI redrawing. Drag the photo to move it. <button type="button" data-gt style="background:none;border:0;color:#F28C28;text-decoration:underline;padding:0">Show face guide</button></p>
<div class="pcm-acts"><button class="pcm-bk" data-re>${from === 'camera' ? '↺ Retake' : '↺ Choose again'}</button><button class="pcm-go" data-ok>Looks good ›</button></div></div>`;
    const cv = R.querySelector('canvas'), g = cv.getContext('2d', { willReadFrequently: true });
    const work = document.createElement('canvas'); work.width = OUT_W; work.height = H_OUT; const wg = work.getContext('2d', { willReadFrequently: true });
    const acv = document.createElement('canvas'); acv.width = OUT_W; acv.height = H_OUT; const ag = acv.getContext('2d', { willReadFrequently: true });
    const bgRGB = () => { const hex = st.bg === 'custom' ? st.col : (BGS.find(b => b[0] === st.bg) || BGS[0])[2]; const n = parseInt(hex.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
    let lut = null;
    const crop = () => { wg.fillStyle = '#fff'; wg.fillRect(0, 0, OUT_W, H_OUT); wg.imageSmoothingQuality = 'high'; wg.drawImage(st.src, st.r.x, st.r.y, st.r.w, st.r.h, 0, 0, OUT_W, H_OUT); };
    /* automatic levels from the face area: stretch 1%–99% and lift the face to a natural brightness (same curve for R, G, B, so skin colour stays) */
    const autoLut = () => {
      const d = wg.getImageData(OUT_W * .25, H_OUT * .15, OUT_W * .5, H_OUT * .6).data, hist = new Uint32Array(256); let n = 0;
      for (let i = 0; i < d.length; i += 16) { hist[Math.round(.299 * d[i] + .587 * d[i + 1] + .114 * d[i + 2])]++; n++; }
      const pct = p => { let a = 0; for (let v = 0; v < 256; v++) { a += hist[v]; if (a >= n * p) return v; } return 255; };
      const lo = Math.min(pct(.01), 40), hi = Math.max(pct(.99), 200), med = (pct(.5) - lo) / Math.max(1, hi - lo);
      const gam = Math.max(.6, Math.min(1.35, Math.log(.56) / Math.log(Math.min(.95, Math.max(.05, med)))));
      const L = new Float32Array(256); for (let v = 0; v < 256; v++) { const x = Math.max(0, Math.min(1, (v - lo) / Math.max(1, hi - lo))); L[v] = 255 * Math.pow(x, gam) * .8 + v * .2; }
      return L;
    };
    const draw = () => {
      crop(); if (!lut) lut = autoLut();
      const im = wg.getImageData(0, 0, OUT_W, H_OUT), d = im.data, b = st.b * 1.6, k = 1 + st.c / 100, useA = st.show === 'auto';
      const F = new Uint8ClampedArray(256); for (let v = 0; v < 256; v++) { let x = useA ? lut[v] : v; if (useA || st.b || st.c) x = (x - 128) * (useA ? k : 1) + 128 + (useA ? b : 0); F[v] = x; }
      if (useA) for (let i = 0; i < d.length; i += 4) { d[i] = F[d[i]]; d[i + 1] = F[d[i + 1]]; d[i + 2] = F[d[i + 2]]; }
      if (useA && st.bg !== 'orig' && st.matte) {   /* person pixels stay; only the background is replaced */
        ag.fillStyle = '#000'; ag.fillRect(0, 0, OUT_W, H_OUT); ag.drawImage(st.matte, st.r.x, st.r.y, st.r.w, st.r.h, 0, 0, OUT_W, H_OUT);
        const A = ag.getImageData(0, 0, OUT_W, H_OUT).data, [br, bgg, bb] = bgRGB();
        for (let i = 0; i < d.length; i += 4) { let a = (A[i] / 255 - .08) / .84; a = a < 0 ? 0 : a > 1 ? 1 : a; if (a < 1) { const q = 1 - a; d[i] = d[i] * a + br * q; d[i + 1] = d[i + 1] * a + bgg * q; d[i + 2] = d[i + 2] * a + bb * q; } }
      }
      g.putImageData(im, 0, 0);
    };
    const rel = () => { lut = null; draw(); };
    draw();
    const busy = R.querySelector('[data-busy]');
    const needMatte = () => { if (st.matte || st.bg === 'orig' || st.mBusy) return; st.mBusy = true; busy.hidden = false;
      /* cut out a generous area around the person, so moving or zooming later still has a clean edge */
      const ex = { x: Math.max(0, st.r.x - st.r.w * .35), y: Math.max(0, st.r.y - st.r.h * .25) }; ex.w = Math.min(st.src.width, st.r.x + st.r.w * 1.35) - ex.x; ex.h = Math.min(st.src.height, st.r.y + st.r.h * 1.25) - ex.y;
      setTimeout(() => cutOut(st.src, ex).then(m => { st.matte = m;
        if (st.from === 'file' && !st.framed) { st.framed = true; const f = autoFrame(m, S.aspect, S.sq); if (f && f.w > 40) { st.r = f; st.z0 = Object.assign({}, f); lut = null; } } }).catch(() => { st.bg = 'orig'; R.querySelectorAll('[data-bg]').forEach(x => x.setAttribute('aria-pressed', x.dataset.bg === 'orig')); const n = R.querySelector('.pcm-note'); if (n) n.insertAdjacentHTML('afterbegin', '<b style="color:#fbbf24">The background could not be changed on this phone. You can still use the photo; we will clean it at the studio.</b><br>'); })
        .finally(() => { st.mBusy = false; if (S && S.rv === st) { busy.hidden = true; draw(); } }), 60); };
    needMatte();
    R.querySelectorAll('[data-bg]').forEach(bt => bt.onclick = () => { st.bg = bt.dataset.bg; R.querySelectorAll('[data-bg],[data-bgl]').forEach(x => x.setAttribute('aria-pressed', x === bt)); if (st.show !== 'auto') R.querySelector('[data-show=auto]').click(); needMatte(); draw(); });
    R.querySelector('[data-bgc]').oninput = e => { st.col = e.target.value; st.bg = 'custom'; R.querySelectorAll('[data-bg]').forEach(x => x.setAttribute('aria-pressed', false)); R.querySelector('[data-bgl]').setAttribute('aria-pressed', true); needMatte(); draw(); };
    R.querySelector('[data-x]').onclick = close;
    R.querySelectorAll('[data-show]').forEach(bt => bt.onclick = () => { st.show = bt.dataset.show; R.querySelectorAll('[data-show]').forEach(x => x.setAttribute('aria-pressed', x === bt)); draw(); });
    R.querySelector('[data-b]').oninput = e => { st.b = +e.target.value; R.querySelector('[data-bv]').textContent = st.b; if (st.show !== 'auto') R.querySelector('[data-show=auto]').click(); else draw(); };
    R.querySelector('[data-c]').oninput = e => { st.c = +e.target.value; R.querySelector('[data-cv]').textContent = st.c; if (st.show !== 'auto') R.querySelector('[data-show=auto]').click(); else draw(); };
    st.z0 = Object.assign({}, rect0);
    R.querySelector('[data-z]').oninput = e => { const z = +e.target.value / 100, cx = st.r.x + st.r.w / 2, cy = st.r.y + st.r.h / 2; st.r.w = st.z0.w / z; st.r.h = st.z0.h / z; st.r.x = cx - st.r.w / 2; st.r.y = cy - st.r.h / 2; R.querySelector('[data-zv]').textContent = e.target.value + '%'; rel(); };
    R.querySelector('[data-gt]').onclick = e => { const sv = R.querySelector('[data-g]'); sv.hidden = !sv.hidden; e.target.textContent = sv.hidden ? 'Show face guide' : 'Hide face guide'; };
    /* drag to move */
    const pic = R.querySelector('[data-pic]'); let drag = null;
    pic.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, r: Object.assign({}, st.r) }; pic.setPointerCapture(e.pointerId); });
    pic.addEventListener('pointermove', e => { if (!drag) return; const s = st.r.w / pic.clientWidth; st.r.x = drag.r.x - (e.clientX - drag.x) * s; st.r.y = drag.r.y - (e.clientY - drag.y) * s; draw(); });
    const up = () => { if (drag) { drag = null; rel(); } }; pic.addEventListener('pointerup', up); pic.addEventListener('pointercancel', up);
    R.querySelector('[data-re]').onclick = () => { if (from === 'camera') cameraView(); else pickFallback(); };
    R.querySelector('[data-ok]').onclick = () => { if (st.mBusy) return; if (st.show !== 'auto') { st.show = 'auto'; } draw(); sheetView(cv); };
  }

  /* ---------- 3. the print sheet with the chosen number of copies ---------- */
  function sheetView(photoCanvas) {
    const R = S.root, o = S.opts, sheets = o.sheets || [], [W, H] = o.sheetMM || [152.4, 101.6], total = o.total || 0;
    const px = 6, cw = Math.round(W * px), ch = Math.round(H * px);
    R.innerHTML = `<div class="pcm-top"><b>Your print sheet</b><button class="pcm-x" data-x aria-label="Close">×</button></div>
<div class="pcm-rv"><p class="pcm-h">${esc(o.label || (total + ' photos'))}</p><p class="pcm-note">${sheets.length} sheet${sheets.length > 1 ? 's' : ''} of 4×6 inch photo paper${sheets.length > 1 ? ' (first sheet shown)' : ''}. To change the number of copies, choose another pack on the product page.</p>
<div class="pcm-sheet"><canvas width="${cw}" height="${ch}"></canvas></div>
<div class="pcm-acts"><button class="pcm-bk" data-bk>‹ Back</button><button class="pcm-go" data-use>Use this photo</button></div></div>`;
    const g = R.querySelector('.pcm-sheet canvas').getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cw, ch);
    for (const s of (sheets[0] || [])) {
      const x = s.x * px, y = s.y * px, w = s.w * px, h = s.h * px, iw = photoCanvas.width, ih = photoCanvas.height, k = Math.max(w / iw, h / ih), dw = iw * k, dh = ih * k;
      g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.drawImage(photoCanvas, x + (w - dw) / 2, y + (h - dh) * .3, dw, dh); g.restore();
      g.strokeStyle = 'rgba(0,0,0,.18)'; g.lineWidth = 1; g.strokeRect(x + .5, y + .5, w - 1, h - 1);
    }
    R.querySelector('[data-x]').onclick = close;
    R.querySelector('[data-bk]').onclick = () => { const st = S.rv; review(st.src, st.r, st.from, st.origFile); };
    R.querySelector('[data-use]').onclick = async () => {
      const btn = R.querySelector('[data-use]'); btn.disabled = true; btn.textContent = 'Saving…';
      const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');
      const blob = await new Promise(r => photoCanvas.toBlob(r, 'image/jpeg', .95));
      const print = new File([blob], `${S.sq ? 'visa' : 'passport'}-photo-${stamp}.jpg`, { type: 'image/jpeg' });
      let orig = S.rv.origFile;
      if (!orig) { const ob = await new Promise(r => S.rv.src.toBlob(r, 'image/jpeg', .95)); orig = new File([ob], `${S.sq ? 'visa' : 'passport'}-photo-${stamp}-original.jpg`, { type: 'image/jpeg' }); }
      else orig = new File([orig], `${S.sq ? 'visa' : 'passport'}-photo-${stamp}-original.${(orig.name.split('.').pop() || 'jpg').toLowerCase()}`, { type: orig.type });
      const bgName = S.rv.bg === 'custom' ? 'colour ' + S.rv.col : ((BGS.find(b => b[0] === S.rv.bg) || [0, 'White'])[1]); const meta = { background: S.rv.bg === 'orig' || !S.rv.matte ? 'original' : bgName }, cb = o.onDone; close(); cb && cb(print, orig, meta);
    };
  }

  window.MPCAM = { open, close, preload: () => session().catch(() => { }), supported: () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia) };
})();

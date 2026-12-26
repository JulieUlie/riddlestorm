/* Riddlestorm: the weather itself. Clouds, lightning, rain and sparks, drawn on the canvas app.js gives it.
   Everything here is decoration: no riddle, word or number depends on it. */
window.RS_SKY = (() => {
  'use strict';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  /* ---- clouds: three round sheets of vapour, painted once ---- */
  const lattice = new Float32Array(65536);
  let s = 20261226;
  for (let i = 0; i < 65536; i++) { s = (s * 16807) % 2147483647; lattice[i] = s / 2147483647; }
  function noise(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    const at = (a, b) => lattice[((b & 255) << 8) | (a & 255)];
    const p = at(xi, yi) * (1 - u) + at(xi + 1, yi) * u, q = at(xi, yi + 1) * (1 - u) + at(xi + 1, yi + 1) * u;
    return p * (1 - v) + q * v;
  }
  function billow(x, y, octaves) { // rounded heads with thin seams between them, like cumulus
    let sum = 0, amp = 0.5, norm = 0;
    for (let i = 0; i < octaves; i++) { sum += amp * (i ? Math.abs(noise(x, y) * 2 - 1) : noise(x, y)); norm += amp; amp *= 0.52; const t = x * 1.62 - y * 1.18 + 17.3; y = x * 1.18 + y * 1.62 + 9.1; x = t; }
    return sum / norm;
  }
  const N = 540;
  /** One disc: arms wind into the eye, light falls outward from the eye so every head has a bright and a dark side. */
  function disc(seed, wind, scale, cover, eye) {
    const c = document.createElement('canvas'); c.width = c.height = N;
    const g = c.getContext('2d'), img = g.createImageData(N, N), px = img.data, dens = new Float32Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = (i + 0.5) / N * 2 - 1, y = (j + 0.5) / N * 2 - 1, r = Math.hypot(x, y);
      if (r >= 1) continue;
      const w = wind * Math.log(r + 0.09), cs = Math.cos(w), sn = Math.sin(w);
      const u = (x * cs - y * sn) * scale + seed, v = (x * sn + y * cs) * scale + seed * 1.7;
      const arm = 0.5 + 0.5 * Math.cos(2 * (Math.atan2(y, x) + w) + seed);
      dens[j * N + i] = (billow(u, v, 3) * 0.62 + billow(x * scale * 1.5 + seed, y * scale * 1.5, 5) * 0.42 + arm * 0.2 - cover) * smooth(eye * 0.5, eye * 1.7, r) * (1 - smooth(0.66, 0.99, r));
    }
    const D = (i, j) => dens[clamp(j, 0, N - 1) * N + clamp(i, 0, N - 1)];
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const d = dens[j * N + i]; if (d <= 0) continue;
      const x = (i + 0.5) / N * 2 - 1, y = (j + 0.5) / N * 2 - 1, r = Math.hypot(x, y) || 1;
      const near = D(Math.round(i - x / r * 3), Math.round(j - y / r * 3)), far = D(Math.round(i - x / r * 9), Math.round(j - y / r * 9));
      const light = clamp(0.36 + (d - near) * 5 + (d - far) * 2.2, 0, 1), o = (j * N + i) * 4;
      px[o] = 22 + 104 * light; px[o + 1] = 32 + 122 * light; px[o + 2] = 62 + 146 * light; px[o + 3] = 255 * smooth(0, 0.3, d);
    }
    g.putImageData(img, 0, 0);
    return c;
  }
  // height: how far a sheet hangs above (-) or below the plane of the words; speed: sheets near the eye turn faster
  const PLAN = [
    { seed: 3.1, wind: 1.25, scale: 3.1, cover: 0.47, eye: 0.16, size: 1.34, height: -0.1, speed: 0.012, alpha: 0.24 },
    { seed: 11.7, wind: 1.5, scale: 4.0, cover: 0.49, eye: 0.13, size: 1.06, height: 0.0, speed: 0.022, alpha: 0.2 },
    { seed: 23.9, wind: 1.8, scale: 5.0, cover: 0.5, eye: 0.1, size: 0.74, height: 0.09, speed: 0.04, alpha: 0.18 }
  ];
  const sheets = [];
  const paint = i => { if (i < PLAN.length) { const p = PLAN[i]; sheets[i] = disc(p.seed, p.wind, p.scale, p.cover, p.eye); setTimeout(paint, 60, i + 1); } };
  paint(0);

  function layDiscs(ctx, o, gain) {
    PLAN.forEach((p, i) => {
      if (!sheets[i]) return;
      ctx.save();
      ctx.translate(o.cx, o.cy + p.height * o.ry);
      ctx.scale(o.rx * p.size, o.ry * p.size);
      ctx.rotate(o.spin + o.T * p.speed);
      ctx.globalAlpha = Math.min(1, p.alpha * gain);
      ctx.drawImage(sheets[i], -1, -1, 2, 2);
      ctx.restore();
    });
  }
  const clouds = (ctx, o) => layDiscs(ctx, o, o.gain || 1);

  /* lightning shows the inside of the clouds: the same sheets, only where the light reaches */
  const small = document.createElement('canvas'), sm = small.getContext('2d'), Q = 0.25;
  function lightUp(ctx, o) {
    const power = flicker(o.le);
    if (power < 0.02) return;
    const w = Math.ceil(o.W * Q), h = Math.ceil(o.H * Q);
    if (small.width !== w || small.height !== h) { small.width = w; small.height = h; }
    sm.setTransform(1, 0, 0, 1, 0, 0); sm.globalCompositeOperation = 'source-over'; sm.clearRect(0, 0, w, h);
    sm.setTransform(Q, 0, 0, Q, 0, 0); layDiscs(sm, o, 3);
    sm.globalCompositeOperation = 'source-in';
    const R = Math.max(o.W, o.H) * 0.42, g = sm.createRadialGradient(o.from[0], o.from[1], 0, o.from[0], o.from[1], R);
    g.addColorStop(0, 'rgba(226,236,255,1)'); g.addColorStop(0.3, 'rgba(150,184,255,.62)'); g.addColorStop(1, 'rgba(90,120,220,0)');
    sm.fillStyle = g; sm.fillRect(0, 0, o.W, o.H);
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.5 * power; ctx.drawImage(small, 0, 0, o.W, o.H); ctx.restore();
  }

  /* ---- lightning ---- */
  /** Brightness of a strike over time: one stroke, a short dark gap, a second stroke that fades. No fast strobing. */
  function flicker(t) { return t < 0.1 ? 1 : t < 0.16 ? 0.35 : t < 0.9 ? Math.pow(1 - (t - 0.16) / 0.74, 2) * 0.9 : 0; }
  /** The channel and the side branches it throws off, each thinner than its parent. */
  function branches(main, path) {
    const out = [{ pts: main, w: 2.6, from: 0 }], len = Math.hypot(main[0][0] - main[main.length - 1][0], main[0][1] - main[main.length - 1][1]);
    const grow = (parent, n, depth) => {
      for (let i = 0; i < n; i++) {
        const at = 0.14 + Math.random() * 0.68, p = parent.pts[Math.floor(parent.pts.length * at)], side = i % 2 ? 1 : -1;
        const reach = len * (0.13 + Math.random() * 0.2) / depth, lean = side * (0.35 + Math.random() * 0.75);
        const b = { pts: path(p[0], p[1], p[0] + Math.sin(lean) * reach, p[1] + Math.cos(lean) * reach, 0.5), w: parent.w * 0.42, from: parent.from + at * (1 - parent.from) * 0.8 };
        out.push(b);
        if (depth < 2) grow(b, 2, depth + 1);
      }
    };
    grow(out[0], 6, 1);
    return out;
  }
  function trace(ctx, pts, upto) {
    const n = Math.max(2, Math.ceil(pts.length * upto));
    ctx.beginPath();
    for (let i = 0; i < n && i < pts.length; i++) i ? ctx.lineTo(pts[i][0], pts[i][1]) : ctx.moveTo(pts[i][0], pts[i][1]);
  }
  /** Strokes the current path as light: wide and faint outside, white hot in the middle. */
  function glowStroke(ctx, w, a) {
    if (a <= 0) return;
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineJoin = ctx.lineCap = 'round';
    for (const [k, c, o] of [[13, '70,110,235', 0.07], [6.5, '100,148,255', 0.14], [2.8, '150,190,255', 0.36], [1, '248,250,255', 1]]) {
      ctx.strokeStyle = `rgba(${c},${o * a})`; ctx.lineWidth = w * k; ctx.stroke();
    }
    ctx.restore();
  }
  const sparks = n => Array.from({ length: n }, () => { const a = -Math.PI * Math.random(), v = 60 + Math.random() * 210; return { x: Math.cos(a) * v, y: Math.sin(a) * v * 0.8, life: 0.3 + Math.random() * 0.55, w: 0.6 + Math.random() * 1.1 }; });
  function bolt(ctx, b, t, k = 1) {
    const power = flicker(t);
    if (power > 0.02) {
      const lead = clamp(t / 0.055, 0, 1); // the leader feels its way down first
      for (const br of b.tree) { const up = clamp((lead - br.from) / (1 - br.from + 1e-4), 0, 1); if (up > 0) { trace(ctx, br.pts, up); glowStroke(ctx, br.w * k * (0.55 + 0.45 * power), power * (br === b.tree[0] ? 1 : 0.75)); } }
    }
    if (t < 0.055 || t > 1.1) return;
    const [x, y] = b.at, u = t - 0.055;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    // where it lands: a hot spot and a flat ring running outward
    const R = 90 * k, g = ctx.createRadialGradient(x, y, 0, x, y, R);
    g.addColorStop(0, `rgba(235,242,255,${0.8 * power})`); g.addColorStop(0.18, `rgba(150,188,255,${0.4 * power})`); g.addColorStop(1, 'rgba(90,130,255,0)');
    ctx.fillStyle = g; ctx.fillRect(x - R, y - R, R * 2, R * 2);
    const ring = 1 - u / 0.7;
    if (ring > 0) { ctx.strokeStyle = `rgba(160,196,255,${0.4 * ring * ring})`; ctx.lineWidth = 0.5 + 2.5 * ring; ctx.beginPath(); ctx.ellipse(x, y + 8, 16 + 190 * u * k, (16 + 190 * u * k) * 0.3, 0, 0, 7); ctx.stroke(); }
    ctx.lineCap = 'round';
    for (const p of b.sparks) {
      const left = 1 - u / p.life; if (left <= 0) continue;
      const at = q => [x + p.x * k * q * (1 - q * 0.35), y + (p.y * q + 260 * q * q) * k], a = at(u), z = at(Math.max(0, u - 0.035));
      ctx.strokeStyle = left > 0.6 ? `rgba(240,246,255,${left})` : `rgba(240,205,150,${left * 1.3})`; ctx.lineWidth = p.w * k;
      ctx.beginPath(); ctx.moveTo(z[0], z[1]); ctx.lineTo(a[0], a[1]); ctx.stroke();
    }
    ctx.restore();
  }

  /* ---- rain: three curtains, the nearest one longest and fastest ---- */
  const drops = Array.from({ length: 96 }, (_, i) => ({ x: Math.random(), y: Math.random(), z: i % 3 }));
  function rain(ctx, o) {
    ctx.save(); ctx.lineCap = 'butt';
    for (let z = 0; z < 3; z++) {
      const len = 9 + z * 11, fall = 300 + z * 230, lean = 0.16;
      ctx.beginPath();
      for (const d of drops) {
        if (d.z !== z) continue;
        d.y += fall * o.dt / o.H; if (d.y > 1.05) { d.y = -0.05; d.x = Math.random(); }
        const x = (d.x * 1.2 - d.y * lean * 0.5) * o.W, y = d.y * o.H;
        ctx.moveTo(x, y); ctx.lineTo(x + len * lean, y - len);
      }
      ctx.strokeStyle = `rgba(170,198,245,${0.05 + z * 0.03 + o.flash * 0.25})`; ctx.lineWidth = 0.6 + z * 0.3; ctx.stroke();
    }
    ctx.restore();
  }
  return { clouds, lightUp, branches, bolt, sparks, glowStroke, rain };
})();

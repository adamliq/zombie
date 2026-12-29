'use strict';
// ── painted terrain and buildings ─────────────────────────────
// Same inked, two-tone style as the unit miniatures. Terrain is baked once per map;
// buildings are drawn each frame so they can glow, smoke and fly their banners.
(function () {
  const INK = 'rgba(22,12,18,0.85)';
  const sh = (hex, f) => rgbToHex(shade(hex, f));
  const poly = (c, pts, fill, ink = INK, lw = 1) => {
    c.beginPath(); c.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
    c.closePath();
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (ink) { c.strokeStyle = ink; c.lineWidth = lw; c.lineJoin = 'round'; c.stroke(); }
  };
  const ell = (c, x, y, rx, ry, fill, ink = INK, lw = 1, rot = 0) => {
    c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, 7);
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (ink) { c.strokeStyle = ink; c.lineWidth = lw; c.stroke(); }
  };
  const line = (c, pts, col, lw) => {
    c.beginPath(); c.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
    c.strokeStyle = col; c.lineWidth = lw; c.lineCap = 'round'; c.lineJoin = 'round'; c.stroke();
  };
  const glow = (c, x, y, r, col, a) => {
    c.save(); c.globalCompositeOperation = 'lighter';
    const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, hexA(col, a)); g.addColorStop(1, hexA(col, 0));
    c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.restore();
  };
  // an iso box standing on a tile-space footprint centred at (x,y): half-width hw, half-depth hd (screen px), height h
  const box = (c, x, y, hw, hd, h, colL, colR, colT, ink = INK) => {
    poly(c, [x - hw, y, x, y + hd, x, y + hd - h, x - hw, y - h], colL, ink);
    poly(c, [x, y + hd, x + hw, y, x + hw, y - h, x, y + hd - h], colR, ink);
    if (colT) poly(c, [x - hw, y - h, x, y - hd - h, x + hw, y - h, x, y + hd - h], colT, ink);
  };
  // brick / ashlar courses on the two visible faces of such a box
  const courses = (c, x, y, hw, hd, h, gap, col) => {
    c.strokeStyle = col; c.lineWidth = 0.8; c.beginPath();
    for (let k = gap; k < h; k += gap) { c.moveTo(x - hw, y - k); c.lineTo(x, y + hd - k); c.lineTo(x + hw, y - k); }
    let row = 0;
    for (let k = 0; k < h; k += gap, row++) for (let q = (row % 2 ? 0.25 : 0.5); q < 1; q += 0.5) {
      c.moveTo(x - hw * q, y + hd * (1 - q) - k); c.lineTo(x - hw * q, y + hd * (1 - q) - Math.min(h, k + gap));
      c.moveTo(x + hw * q, y + hd * (1 - q) - k); c.lineTo(x + hw * q, y + hd * (1 - q) - Math.min(h, k + gap));
    }
    c.stroke();
  };
  const banner = (c, x, y, h, col, t, dir = 1, w = 15) => {
    line(c, [x, y, x, y - h], INK, 3); line(c, [x, y, x, y - h], '#6a4a2c', 1.6);
    ell(c, x, y - h - 1.5, 2, 2, '#e0b04c', INK, 0.7);
    const wv = Math.sin(t * 3 + x * 0.1) * 2.5;
    poly(c, [x, y - h + 1, x + dir * w + wv, y - h + 4, x + dir * (w - 2) + wv, y - h + 22, x + dir * w * 0.5 + wv * 0.5, y - h + 17, x, y - h + 24], col.main, INK, 0.9);
    poly(c, [x + dir * 3, y - h + 7, x + dir * 9 + wv * 0.6, y - h + 8, x + dir * 6 + wv * 0.5, y - h + 14], col.light, null);
  };

  // ════════════════════════ terrain ════════════════════════
  Renderer.prototype.bake = function () {
    const g = this.g, N = this.N, B = BIOMES[g.biome], rng = mulberry32(g.cfg.seed * 3 + 1);
    const nz = makeNoise(mulberry32(g.cfg.seed * 5 + 7));
    const cv = document.createElement('canvas');
    cv.width = N * TW; cv.height = N * TH + PAD + 20;
    const c = cv.getContext('2d');
    if (!c) throw new Error(`no drawing surface for a ${cv.width}x${cv.height} map (canvas memory is full)`);
    this.terrainCv = cv;
    const col = t => B.col[t], lava = false;
    const tAt = (i, j) => (i < 0 || j < 0 || i >= N || j >= N) ? -1 : g.terr[j * N + i];
    const isWater = t => t === T.WATER || t === T.BRIDGE;
    const ground = t => t === T.BRIDGE ? T.WATER : t === T.CRAG ? T.HILL : t;
    const corners = (i, j) => [this.w2b(i, j), this.w2b(i + 1, j), this.w2b(i + 1, j + 1), this.w2b(i, j + 1)];
    const dia = (i, j, s = 1) => {
      const p = this.w2b(i + 0.5, j + 0.5), hw = TW / 2 * s, hh = TH / 2 * s;
      c.beginPath(); c.moveTo(p.x, p.y - hh); c.lineTo(p.x + hw, p.y); c.lineTo(p.x, p.y + hh); c.lineTo(p.x - hw, p.y); c.closePath();
      return p;
    };
    // broad light-and-shade so the land rolls instead of looking tiled
    const lightAt = (i, j) => (nz(i * 0.13, j * 0.13, 3) - 0.5) * 0.34 + (nz(i * 0.6 + 50, j * 0.6 + 50, 1) - 0.5) * 0.08;

    // pass 1: base colour
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const t = ground(tAt(i, j));
      dia(i, j, 1.05); c.fillStyle = shade(col(t), isWater(t) ? 0 : lightAt(i, j)); c.fill();
    }
    // pass 2: each tile bleeds soft blobs of its own colour over its neighbours' edges
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const t = ground(tAt(i, j)); if (isWater(t)) continue;
      const p = this.w2b(i + 0.5, j + 0.5), L = lightAt(i, j);
      for (let k = 0; k < 5; k++) {
        const x = p.x + (rng() - 0.5) * TW * 1.15, y = p.y + (rng() - 0.5) * TH * 1.15, r = 9 + rng() * 15;
        const q = this.b2w(x, y), tt = tAt(Math.floor(q.x), Math.floor(q.y));
        if (tt < 0 || isWater(tt)) continue;
        c.fillStyle = hexA(sh(col(t), L + (rng() - 0.5) * 0.16), 0.5);
        c.beginPath(); c.ellipse(x, y, r, r * 0.5, 0, 0, 7); c.fill();
      }
    }
    // pass 3: water — deep channel, pale shallows, a sandy bank and a foam line
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      if (!isWater(tAt(i, j))) continue;
      const p = dia(i, j, 1.03), wc = col(T.WATER);
      c.fillStyle = wc; c.fill();
      let shore = 0; for (const [dx, dy] of DIRS8) { const nt = tAt(i + dx, j + dy); if (nt >= 0 && !isWater(nt)) shore++; }
      if (!shore) { c.fillStyle = hexA(sh(wc, lava ? 0.25 : -0.28), 0.55); c.beginPath(); c.ellipse(p.x, p.y, TW * 0.52, TH * 0.52, 0, 0, 7); c.fill(); }
      if (lava) {
        for (let k = 0; k < 3; k++) { const x = p.x + (rng() - 0.5) * 40, y = p.y + (rng() - 0.5) * 14; poly(c, [x, y, x + 5 + rng() * 9, y - 2 - rng() * 3, x + 12 + rng() * 8, y + 1, x + 6, y + 3 + rng() * 2], 'rgba(46,16,10,0.75)', 'rgba(20,6,4,0.7)', 0.7); }
      } else if (rng() < 0.3) {
        line(c, [p.x - 9, p.y + (rng() - 0.5) * 8, p.x - 2, p.y - 2 + (rng() - 0.5) * 6, p.x + 7, p.y + (rng() - 0.5) * 6], 'rgba(235,245,255,0.16)', 1.1);
      }
    }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      if (!isWater(tAt(i, j))) continue;
      const [a, b, cc, d] = corners(i, j);
      for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
        const nt = tAt(i + dx, j + dy); if (nt < 0 || isWater(nt)) continue;
        const s = dy === -1 ? [a, b] : dx === 1 ? [b, cc] : dy === 1 ? [cc, d] : [d, a];
        const mx = (s[0].x + s[1].x) / 2, my = (s[0].y + s[1].y) / 2, cen = this.w2b(i + 0.5, j + 0.5);
        const ix = (cen.x - mx) * 0.3, iy = (cen.y - my) * 0.3;                     // toward the water
        const w1 = (rng() - 0.5) * 5, w2 = (rng() - 0.5) * 5;
        const curve = (off) => { c.beginPath(); c.moveTo(s[0].x + ix * off, s[0].y + iy * off); c.quadraticCurveTo(mx + ix * off + w1, my + iy * off + w2, s[1].x + ix * off, s[1].y + iy * off); };
        // shallows
        curve(1.5); c.strokeStyle = hexA(sh(col(T.WATER), lava ? 0.4 : 0.3), 0.6); c.lineWidth = 9; c.lineCap = 'round'; c.stroke();
        // bank drawn on the land side
        curve(-0.35); c.strokeStyle = lava ? 'rgba(30,14,10,0.85)' : hexA(sh(col(T.ROAD), -0.12), 0.9); c.lineWidth = 7; c.stroke();
        curve(0.25); c.strokeStyle = 'rgba(0,0,0,0.22)'; c.lineWidth = 3; c.stroke();
        curve(0.7); c.strokeStyle = lava ? 'rgba(255,214,110,0.9)' : 'rgba(240,248,246,0.75)'; c.lineWidth = 1.6; c.setLineDash([7 + rng() * 6, 3 + rng() * 4]); c.stroke(); c.setLineDash([]);
        if (!lava && rng() < 0.35) { const k = rng(); ell(c, lerp(s[0].x, s[1].x, k) - ix * 0.3, lerp(s[0].y, s[1].y, k) - iy * 0.3, 3 + rng() * 2, 2 + rng(), sh(col(T.CRAG), 0.15), INK, 0.7); }
      }
    }
    // pass 4: ground detail and decorations in depth order
    for (let s = 0; s < 2 * N - 1; s++) for (let i = 0; i < N; i++) {
      const j = s - i; if (j < 0 || j >= N) continue;
      const t = tAt(i, j), p = this.w2b(i + 0.5, j + 0.5), L = lightAt(i, j);
      const jx = (m = 34) => p.x + (rng() - 0.5) * m, jy = (m = 14) => p.y + (rng() - 0.5) * m;
      if (t === T.FOREST) {
        this.groundTufts(c, p, col(T.FOREST), rng, 3);
        const n = 2 + (rng() < 0.55 ? 1 : 0), pts = [];
        for (let k = 0; k < n; k++) pts.push({ x: jx(38), y: jy(16) });
        pts.sort((a, b) => a.y - b.y);
        for (const q of pts) this.tree(c, q.x, q.y, B.tree, rng, col(T.FOREST));
      } else if (t === T.HILL) this.hill(c, p.x, p.y, col(T.HILL), rng, g.biome);
      else if (t === T.CRAG) this.crag(c, i, j, col(T.CRAG), rng, g.biome);
      else if (t === T.SWAMP) this.swamp(c, p.x, p.y, col(T.SWAMP), rng, B);
      else if (t === T.ORE) {
        // rust-streaked boulders with seams of dull iron
        this.groundTufts(c, p, col(T.GRASS), rng, 1);
        const rocks = []; for (let k = 0; k < 3; k++) rocks.push({ x: jx(34), y: jy(12), r: 6 + rng() * 6 });
        rocks.sort((a2, b2) => a2.y - b2.y);
        for (const r of rocks) {
          const rc = sh(col(T.ORE), (rng() - 0.5) * 0.2);
          poly(c, [r.x - r.r, r.y + 2, r.x - r.r * 0.7, r.y - r.r * 0.7, r.x + r.r * 0.1, r.y - r.r, r.x + r.r * 0.9, r.y - r.r * 0.4, r.x + r.r, r.y + 2], rc, INK, 0.9);
          poly(c, [r.x + r.r * 0.1, r.y - r.r, r.x + r.r * 0.9, r.y - r.r * 0.4, r.x + r.r, r.y + 2, r.x + r.r * 0.2, r.y + 2], sh(rc, 0.18), null);
          for (let q = 0; q < 3; q++) { const sx = r.x + (rng() - 0.6) * r.r, sy = r.y - rng() * r.r * 0.6; line(c, [sx, sy, sx + 3, sy + 1.2], '#b0582a', 1.6); line(c, [sx + 0.5, sy - 0.6, sx + 2.4, sy], '#d8a070', 0.7); }
        }
      } else if (t === T.ROAD) {
        // worn flagstones laid along the iso axes
        const rc = col(T.ROAD);
        for (let u = 0; u < 3; u++) for (let v = 0; v < 3; v++) {
          if (rng() < 0.14) continue;
          const fu = (u + 0.5 + (rng() - 0.5) * 0.25) / 3, fv = (v + 0.5 + (rng() - 0.5) * 0.25) / 3;
          const q = this.w2b(i + fu, j + fv), w = 8.5 + rng() * 2.5, h = w * 0.5, f = (rng() - 0.5) * 0.22;
          poly(c, [q.x, q.y - h, q.x + w, q.y, q.x, q.y + h, q.x - w, q.y], sh(rc, f + L * 0.6), 'rgba(40,26,16,0.5)', 0.8);
          line(c, [q.x - w * 0.6, q.y - h * 0.3, q.x, q.y - h * 0.8], 'rgba(255,255,255,0.22)', 0.8);
          if (rng() < 0.18) line(c, [q.x - 3, q.y - 1, q.x + 1, q.y + 1, q.x + 4, q.y], 'rgba(40,26,16,0.5)', 0.6);
        }
        if (rng() < 0.25) this.groundTufts(c, p, col(T.GRASS), rng, 1);
      } else if (t === T.BRIDGE) this.bridge(c, i, j, B);
      else if (t === T.GRASS) {
        this.groundTufts(c, p, col(T.GRASS), rng, 4);
        const r = rng();
        if (g.biome === 'vale' || g.biome === 'fen') {
          if (r < 0.14) { const fc = ['#f6e58a', '#f0a0c8', '#ffffff', '#b8a0f0'][(rng() * 4) | 0]; for (let k = 0; k < 4; k++) { const x = jx(30), y = jy(12); line(c, [x, y, x, y - 3], sh(col(T.GRASS), -0.25), 0.8); ell(c, x, y - 3.6, 1.5, 1.5, fc, 'rgba(40,26,16,0.5)', 0.5); } }
          else if (r < 0.18) { const x = jx(20), y = jy(8); poly(c, [x - 1, y, x + 1, y, x + 1, y - 3, x - 1, y - 3], '#f0e6d2', INK, 0.6); c.beginPath(); c.ellipse(x, y - 3, 3.6, 2.4, 0, Math.PI, 0); c.closePath(); c.fillStyle = '#c84a3a'; c.fill(); c.strokeStyle = INK; c.lineWidth = 0.6; c.stroke(); c.fillStyle = '#fff'; c.fillRect(x - 1.6, y - 4.4, 1, 1); c.fillRect(x + 0.8, y - 4, 1, 1); }
          else if (r < 0.21) { const x = jx(20), y = jy(8); ell(c, x, y - 3, 6, 4.4, sh(col(T.FOREST), 0.05), INK, 0.8); c.fillStyle = sh(col(T.FOREST), 0.28); c.beginPath(); c.ellipse(x - 1.6, y - 4.4, 3, 2, 0, 0, 7); c.fill(); }
        } else if (g.biome === 'none') {
          if (r < 0.16) { const x = jx(24), y = jy(10); line(c, [x - 7, y - 1, x - 2, y + 1, x + 2, y - 1.6, x + 8, y + 1], 'rgba(20,8,6,0.75)', 1.6); c.save(); c.globalCompositeOperation = 'lighter'; line(c, [x - 7, y - 1, x - 2, y + 1, x + 2, y - 1.6, x + 8, y + 1], 'rgba(255,110,40,0.6)', 0.7); c.restore(); }
          else if (r < 0.2) { const x = jx(20), y = jy(8); line(c, [x - 3, y, x + 4, y - 1], '#e8e0cc', 1.4); ell(c, x - 3.6, y, 1.4, 1.4, '#e8e0cc', null); ell(c, x + 4.6, y - 1, 1.4, 1.4, '#e8e0cc', null); }
        } else if (g.biome === 'waste') {
          if (r < 0.16) { const x = jx(24), y = jy(10); line(c, [x - 8, y, x - 3, y - 1.6, x, y + 1, x + 4, y - 1, x + 9, y + 0.6], 'rgba(70,40,20,0.55)', 0.9); line(c, [x, y + 1, x - 1, y + 4], 'rgba(70,40,20,0.55)', 0.9); }
          else if (r < 0.22) { const x = jx(20), y = jy(8), h = 9 + rng() * 6; line(c, [x, y, x, y - h], INK, 5); line(c, [x - 4.5, y - h * 0.45, x - 4.5, y - h * 0.75], INK, 3.6); line(c, [x - 4.5, y - h * 0.45, x, y - h * 0.4], INK, 3.6); line(c, [x, y, x, y - h], '#5e8a4a', 3.4); line(c, [x - 4.5, y - h * 0.45, x - 4.5, y - h * 0.75], '#5e8a4a', 2.2); line(c, [x - 4.5, y - h * 0.45, x, y - h * 0.4], '#5e8a4a', 2.2); line(c, [x + 0.6, y - 1, x + 0.6, y - h + 1], '#86b068', 0.8); }
        } else if (g.biome === 'frost' && r < 0.12) { const x = jx(), y = jy(12); c.fillStyle = 'rgba(255,255,255,0.5)'; c.beginPath(); c.ellipse(x, y, 8, 3, 0, 0, 7); c.fill(); }
        if (rng() < 0.06) { const x = jx(22), y = jy(8), rc = sh(col(T.CRAG), 0.1); poly(c, [x - 5, y + 1.6, x - 3.6, y - 2.6, x + 0.6, y - 4, x + 4.6, y - 1.6, x + 5, y + 1.6], rc, INK, 0.8); poly(c, [x - 3.6, y - 2.6, x + 0.6, y - 4, x + 1, y - 1, x - 2.6, y], sh(rc, 0.25), null); }
      }
    }
    // map rim
    c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = 3;
    const a = this.w2b(0, 0), b = this.w2b(N, 0), cc = this.w2b(N, N), d = this.w2b(0, N);
    c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.lineTo(cc.x, cc.y); c.lineTo(d.x, d.y); c.closePath(); c.stroke();
    // minimap base
    const mm = document.createElement('canvas'); mm.width = 220; mm.height = 112;
    const mc = mm.getContext('2d'), ms = mm.width / (N * TW);
    mc.drawImage(cv, 0, 0, cv.width, cv.height, 0, -PAD * ms, mm.width, cv.height * ms);
    this.miniBase = mm; this.miniScale = ms;
    this.waterTiles = [];
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) if (tAt(i, j) === T.WATER) this.waterTiles.push(j * N + i);
  };

  Renderer.prototype.groundTufts = function (c, p, base, rng, n) {
    for (let k = 0; k < n; k++) {
      const x = p.x + (rng() - 0.5) * 44, y = p.y + (rng() - 0.5) * 18, d = rng() < 0.5;
      c.strokeStyle = shade(base, d ? 0.24 : -0.26); c.lineWidth = 1.1; c.lineCap = 'round';
      c.beginPath(); c.moveTo(x, y); c.lineTo(x - 2.4, y - 4.4); c.moveTo(x, y); c.lineTo(x + 0.2, y - 5.6); c.moveTo(x, y); c.lineTo(x + 2.6, y - 4); c.stroke();
    }
  };

  Renderer.prototype.tree = function (c, x, y, kind, rng, base) {
    const h = 0.85 + rng() * 0.5, dark = sh(base, -0.3), mid = sh(base, -0.04), lite = sh(base, 0.24);
    c.fillStyle = 'rgba(0,0,0,0.24)'; c.beginPath(); c.ellipse(x + 4, y + 1.5, 11 * h, 4.4 * h, 0, 0, 7); c.fill();
    const trunk = (th, w, tc = '#5e4028') => { poly(c, [x - w, y, x + w, y, x + w * 0.7, y - th, x - w * 0.7, y - th], tc, INK, 0.9); c.fillStyle = 'rgba(0,0,0,0.25)'; c.fillRect(x - w * 0.8, y - th, w * 0.7, th); line(c, [x - w, y, x - w - 2.4, y + 1.4], INK, 1.2); line(c, [x + w, y, x + w + 2.4, y + 1.2], INK, 1.2); };
    if (kind === 'pine') {
      trunk(7 * h, 1.8);
      for (let k = 0; k < 3; k++) {
        const yy = y - 5 * h - k * 7.4 * h, w = (12.4 - k * 3.2) * h, top = yy - 13 * h;
        poly(c, [x - w, yy, x - w * 0.45, yy - 1.6, x, yy + 1.6, x + w * 0.5, yy - 1.4, x + w, yy, x, top], sh(base, -0.12 + k * 0.07), INK, 0.9);
        poly(c, [x - w, yy, x - w * 0.45, yy - 1.6, x - 0.6, yy + 1, x - 1, top + 2], sh(base, -0.32 + k * 0.05), null);
        poly(c, [x + w * 0.1, top + 0.6, x + w * 0.62, yy - 3.4, x + w * 0.18, yy - 5.4, x - w * 0.24, yy - 4], 'rgba(244,250,255,0.9)', null);
      }
    } else if (kind === 'dead') {
      const br = (pts, lw) => { line(c, pts, INK, lw + 1.6); line(c, pts, '#3a2a22', lw); };
      br([x, y, x - 1, y - 12 * h, x + 1, y - 24 * h], 3.2);
      br([x - 0.6, y - 11 * h, x - 8 * h, y - 19 * h, x - 9 * h, y - 25 * h], 1.8); br([x - 6 * h, y - 16.6 * h, x - 12 * h, y - 16 * h], 1.3);
      br([x + 0.4, y - 16 * h, x + 7 * h, y - 23 * h, x + 6 * h, y - 29 * h], 1.8); br([x + 5 * h, y - 20.6 * h, x + 11 * h, y - 21 * h], 1.3);
      line(c, [x + 0.8, y - 2, x + 0.6, y - 20 * h], 'rgba(255,255,255,0.14)', 0.8);
      glow(c, x, y - 1, 9, '#ff7a30', 0.35);
    } else if (kind === 'scrub') {
      line(c, [x, y, x - 3, y - 7 * h], '#4a3424', 1.4); line(c, [x, y, x + 3.4, y - 6 * h], '#4a3424', 1.4);
      for (const [dx, dy, r] of [[-5, -6, 6], [5, -5.4, 6.4], [0, -10, 6.6]]) ell(c, x + dx * h, y + dy * h, r * h, r * 0.74 * h, sh(base, (rng() - 0.5) * 0.2), INK, 0.9);
      for (const [dx, dy] of [[-6, -8], [3, -8], [-1, -12.4]]) { c.fillStyle = lite; c.beginPath(); c.ellipse(x + dx * h, y + dy * h, 2.8 * h, 1.7 * h, -0.3, 0, 7); c.fill(); }
    } else {
      const wil = kind === 'willow';
      trunk((wil ? 13 : 11) * h, 2.3);
      if (!wil) line(c, [x, y - 8 * h, x + 5 * h, y - 13 * h], '#5e4028', 1.4);
      const blobs = wil ? [[-8, -17, 8], [8, -16.6, 8], [0, -22, 10.6]] : [[-8, -16, 8.4], [8.4, -16.6, 8.4], [0, -14, 8], [-3.6, -24, 8.4], [4.6, -23, 8.6]];
      // one inked silhouette, then shade and highlights inside it
      c.beginPath(); for (const [dx, dy, r] of blobs) { c.moveTo(x + dx * h + r * h, y + dy * h); c.arc(x + dx * h, y + dy * h, r * h, 0, 7); }
      c.strokeStyle = INK; c.lineWidth = 2; c.stroke(); c.fillStyle = mid; c.fill();
      c.save(); c.clip();
      c.fillStyle = dark; c.beginPath(); c.ellipse(x - 5 * h, y - 12 * h, 14 * h, 7.4 * h, 0.2, 0, 7); c.fill();
      c.restore();
      for (const [dx, dy, r] of blobs) { c.fillStyle = lite; c.beginPath(); c.ellipse(x + dx * h + r * h * 0.22, y + dy * h - r * h * 0.34, r * h * 0.5, r * h * 0.34, -0.4, 0, 7); c.fill(); }
      c.fillStyle = hexA(sh(base, 0.45), 0.8); for (let k = 0; k < 5; k++) c.fillRect(x + (rng() - 0.5) * 20 * h, y - (14 + rng() * 14) * h, 1.3, 1.3);
      if (wil) { for (let k = -3; k <= 3; k++) { const sx = x + k * 3.6 * h; c.beginPath(); c.moveTo(sx, y - 15 * h); c.quadraticCurveTo(sx + k * 0.9, y - 9 * h, sx + k * 0.6 * h, y - (2.4 + rng() * 3) * h); c.strokeStyle = k % 2 ? dark : mid; c.lineWidth = 1.2; c.stroke(); } }
      else if (rng() < 0.12) { c.fillStyle = '#e8503a'; for (let k = 0; k < 3; k++) { c.beginPath(); c.arc(x + (rng() - 0.5) * 16 * h, y - (15 + rng() * 9) * h, 1.3, 0, 7); c.fill(); } }
    }
  };

  Renderer.prototype.hill = function (c, x, y, base, rng, biome) {
    const mounds = [];
    for (let k = 0; k < 2; k++) mounds.push({ x: x + (rng() - 0.5) * 22, y: y + (rng() - 0.5) * 8, r: 13 + rng() * 8 });
    mounds.sort((a, b) => a.y - b.y);
    for (const m of mounds) {
      const { r } = m, xx = m.x, yy = m.y, top = yy - 3 - r * 0.62;
      c.fillStyle = 'rgba(0,0,0,0.18)'; c.beginPath(); c.ellipse(xx + 3, yy + 1, r * 1.02, r * 0.3, 0, 0, 7); c.fill();
      const gr = c.createLinearGradient(xx - r, top, xx + r, yy);
      gr.addColorStop(0, shade(base, -0.18)); gr.addColorStop(0.5, shade(base, 0.08)); gr.addColorStop(1, shade(base, 0.26));
      c.beginPath(); c.moveTo(xx - r, yy - 1); c.bezierCurveTo(xx - r * 0.8, top - 1, xx + r * 0.7, top - 2, xx + r, yy - 1); c.quadraticCurveTo(xx, yy + r * 0.3, xx - r, yy - 1); c.closePath();
      c.fillStyle = gr; c.fill(); c.strokeStyle = 'rgba(22,12,18,0.55)'; c.lineWidth = 0.9; c.stroke();
      for (let k = 0; k < 4; k++) { const u = (rng() - 0.5) * 1.3, v = rng() * 0.6; const sx = xx + u * r * 0.7, sy = yy - 3 - v * r * 0.5; line(c, [sx, sy, sx - 1.4, sy - 3.4], shade(base, 0.34), 1); line(c, [sx + 2, sy, sx + 2.6, sy - 3], shade(base, -0.22), 1); }
      if (rng() < 0.4) { const rx = xx + (rng() - 0.5) * r, ry = yy - 4 - rng() * 4, rc = biome === 'frost' ? '#dfe6ec' : '#8a857c'; poly(c, [rx - 4, ry + 2, rx - 2.6, ry - 2.4, rx + 1.4, ry - 3.4, x > 0 ? rx + 4.4 : rx + 4, ry + 2], rc, INK, 0.8); line(c, [rx - 2, ry - 1.4, rx + 1, ry - 2.4], 'rgba(255,255,255,0.4)', 0.8); }
    }
  };

  Renderer.prototype.crag = function (c, i, j, base, rng, biome) {
    const p = this.w2b(i + 0.5, j + 0.5), bx = sh(base, 0);
    // rubble apron so neighbouring crags knit into one ridge
    c.fillStyle = 'rgba(0,0,0,0.25)'; c.beginPath(); c.ellipse(p.x + 3, p.y + 3, TW * 0.52, TH * 0.5, 0, 0, 7); c.fill();
    const ap = []; for (let k = 0; k < 9; k++) { const a = k / 9 * 6.283, r = 0.46 + rng() * 0.12; ap.push(p.x + Math.cos(a) * TW * r, p.y + Math.sin(a) * TH * r); }
    poly(c, ap, sh(bx, -0.22), INK, 0.9);
    // peaks: each a dark left face and a lit right face meeting on a ridge line
    const sp = [];
    for (let k = 0; k < 4; k++) sp.push({ x: p.x + (rng() - 0.5) * 38, y: p.y + (rng() - 0.5) * 15 + 3, w: 9 + rng() * 7, hh: 14 + rng() * 20 });
    sp.sort((a, q) => a.y - q.y);
    for (const s of sp) {
      const px = s.x + (rng() - 0.5) * 5, py = s.y - s.hh, rx = s.x + (rng() - 0.3) * 4, ry = s.y + 4;
      const kx = s.x - s.w * 0.55, ky = s.y - s.hh * 0.45;                         // a shoulder on the dark side
      poly(c, [s.x - s.w, s.y + 1, kx, ky, px, py, rx, ry], sh(bx, -0.36), INK, 1);
      poly(c, [rx, ry, px, py, s.x + s.w * 0.6, s.y - s.hh * 0.35, s.x + s.w, s.y + 1], sh(bx, 0.1), INK, 1);
      poly(c, [px, py, s.x + s.w * 0.6, s.y - s.hh * 0.35, lerp(px, rx, 0.45), lerp(py, ry, 0.45)], sh(bx, 0.3), null);
      line(c, [kx + 1, ky + 3, s.x - s.w * 0.5, s.y - 2], 'rgba(0,0,0,0.3)', 0.8);
      line(c, [s.x + s.w * 0.45, s.y - s.hh * 0.2, s.x + s.w * 0.7, s.y - 1], 'rgba(0,0,0,0.22)', 0.8);
      if (biome === 'frost') poly(c, [px, py, lerp(px, kx, 0.6), lerp(py, ky, 0.6), px - 1, py + s.hh * 0.3, px + s.w * 0.2, py + s.hh * 0.22, lerp(px, s.x + s.w * 0.6, 0.7), lerp(py, s.y - s.hh * 0.35, 0.7)], '#f4f8fb', 'rgba(22,12,18,0.5)', 0.6);
      if (biome === 'waste' && rng() < 0.5) { c.save(); c.globalCompositeOperation = 'lighter'; line(c, [px, py + 5, lerp(px, rx, 0.5) + 2, lerp(py, ry, 0.5), rx, ry - 1], 'rgba(255,110,40,0.75)', 1.1); c.restore(); }
    }
    if (biome === 'vale' || biome === 'fen') { c.fillStyle = 'rgba(86,128,58,0.8)'; for (let k = 0; k < 2; k++) { c.beginPath(); c.ellipse(p.x + (rng() - 0.5) * 34, p.y + 6 + rng() * 5, 6, 2.2, 0, 0, 7); c.fill(); } }
  };

  Renderer.prototype.swamp = function (c, x, y, base, rng, B) {
    const wc = sh(B.col[T.WATER], -0.22);
    for (let k = 0; k < 2; k++) {
      const px = x + (rng() - 0.5) * 26, py = y + (rng() - 0.5) * 10, rx = 8 + rng() * 6, ry = 3.4 + rng() * 2;
      ell(c, px, py, rx + 1.4, ry + 1, sh(base, -0.3), null); ell(c, px, py, rx, ry, wc, null);
      line(c, [px - rx * 0.5, py - ry * 0.3, px + rx * 0.2, py - ry * 0.5], 'rgba(230,245,235,0.3)', 0.9);
      if (rng() < 0.6) { const lx = px + (rng() - 0.5) * rx, ly = py + (rng() - 0.5) * ry * 0.6; c.beginPath(); c.ellipse(lx, ly, 3, 1.5, 0, 0.5, 6); c.lineTo(lx, ly); c.closePath(); c.fillStyle = '#6ea04a'; c.fill(); c.strokeStyle = 'rgba(22,12,18,0.6)'; c.lineWidth = 0.6; c.stroke(); if (rng() < 0.4) ell(c, lx + 0.6, ly - 0.8, 1.1, 1.1, '#f4c8dc', null); }
    }
    for (let k = 0; k < 5; k++) {
      const xx = x + (rng() - 0.5) * 38, yy = y + (rng() - 0.5) * 14, hh = 8 + rng() * 5, lean = (rng() - 0.5) * 4;
      c.beginPath(); c.moveTo(xx, yy); c.quadraticCurveTo(xx + lean * 0.4, yy - hh * 0.6, xx + lean, yy - hh); c.strokeStyle = shade(base, rng() < 0.5 ? 0.3 : 0.05); c.lineWidth = 1.2; c.stroke();
      if (rng() < 0.45) { line(c, [xx + lean, yy - hh, xx + lean * 1.15, yy - hh - 3.4], '#5a3a22', 2.4); }
    }
  };

  Renderer.prototype.bridge = function (c, i, j, B) {
    const wood = sh(B.col[T.BRIDGE], 0), tAt = (a, b) => (a < 0 || b < 0 || a >= this.N || b >= this.N) ? -1 : this.g.terr[b * this.N + a];
    const a = this.w2b(i, j), b = this.w2b(i + 1, j), cc = this.w2b(i + 1, j + 1), d = this.w2b(i, j + 1), L = 4;
    // deck with a visible thickness on the two near edges
    poly(c, [d.x, d.y - L, cc.x, cc.y - L, cc.x, cc.y + 3, d.x, d.y + 3], sh(wood, -0.45), INK, 0.9);
    poly(c, [cc.x, cc.y - L, b.x, b.y - L, b.x, b.y + 3, cc.x, cc.y + 3], sh(wood, -0.3), INK, 0.9);
    poly(c, [a.x, a.y - L, b.x, b.y - L, cc.x, cc.y - L, d.x, d.y - L], wood, INK, 0.9);
    // planks run across the direction of travel (x - y is constant along the bridge)
    for (let k = 1; k < 5; k++) { const f = k / 5; line(c, [lerp(a.x, d.x, f), lerp(a.y, d.y, f) - L, lerp(b.x, cc.x, f), lerp(b.y, cc.y, f) - L], 'rgba(30,16,8,0.55)', 0.9); }
    for (let k = 0; k < 5; k++) { const f = (k + 0.5) / 5, u = 0.25 + ((k * 37) % 5) / 10; const px = lerp(lerp(a.x, d.x, f), lerp(b.x, cc.x, f), u), py = lerp(lerp(a.y, d.y, f), lerp(b.y, cc.y, f), u) - L; c.fillStyle = 'rgba(255,255,255,0.14)'; c.fillRect(px - 4, py - 0.6, 8, 1.2); }
    // rails where the bridge edge meets open water
    const rail = (p, q) => { for (const f of [0.1, 0.9]) { const px = lerp(p.x, q.x, f), py = lerp(p.y, q.y, f) - L; line(c, [px, py, px, py - 9], INK, 3.4); line(c, [px, py, px, py - 9], sh(wood, -0.15), 2); } line(c, [lerp(p.x, q.x, 0.1), lerp(p.y, q.y, 0.1) - L - 8, lerp(p.x, q.x, 0.9), lerp(p.y, q.y, 0.9) - L - 8], INK, 2.6); line(c, [lerp(p.x, q.x, 0.1), lerp(p.y, q.y, 0.1) - L - 8, lerp(p.x, q.x, 0.9), lerp(p.y, q.y, 0.9) - L - 8], sh(wood, 0.12), 1.3); };
    if (tAt(i, j - 1) === T.WATER) rail(a, b);
    if (tAt(i - 1, j) === T.WATER) rail(a, d);
    if (tAt(i + 1, j) === T.WATER) rail(b, cc);
    if (tAt(i, j + 1) === T.WATER) rail(d, cc);
  };

  // ════════════════════════ buildings ════════════════════════
  const dais = (R, ctx, x, y, w, stone, lift = 5) => {
    R.diamond(ctx, x, y, w, w); const p0 = R.w2b(x, y + w), p1 = R.w2b(x + w, y + w), p2 = R.w2b(x + w, y);
    poly(ctx, [p0.x, p0.y - lift, p1.x, p1.y - lift, p1.x, p1.y, p0.x, p0.y], sh(stone, -0.42), INK, 0.9);
    poly(ctx, [p1.x, p1.y - lift, p2.x, p2.y - lift, p2.x, p2.y, p1.x, p1.y], sh(stone, -0.26), INK, 0.9);
    const t = R.w2b(x, y);
    poly(ctx, [t.x, t.y - lift, p2.x, p2.y - lift, p1.x, p1.y - lift, p0.x, p0.y - lift], stone, INK, 0.9);
    // paving joints
    ctx.strokeStyle = 'rgba(0,0,0,0.2)'; ctx.lineWidth = 0.8; ctx.beginPath();
    for (let k = 1; k < w * 2; k++) { const f = k / (w * 2); ctx.moveTo(lerp(t.x, p0.x, f), lerp(t.y, p0.y, f) - lift); ctx.lineTo(lerp(p2.x, p1.x, f), lerp(p2.y, p1.y, f) - lift); ctx.moveTo(lerp(t.x, p2.x, f), lerp(t.y, p2.y, f) - lift); ctx.lineTo(lerp(p0.x, p1.x, f), lerp(p0.y, p1.y, f) - lift); }
    ctx.stroke();
  };

  const WOOD = '#7a5a3a', WOODD = '#4e3824', WOODL = '#a07a52', THATCH = '#9a8250', SHINGLE = '#5c4a3e', STONE = '#8e8a80', STONED = '#5e5a54', PLASTER = '#cdbfa2';
  // a house: walls on a footprint centred at (x,y), with a gable roof whose ridge runs along the tile x-axis
  const gable = (c, x, y, hw, hd, h, rh, wall, roof, o = 1.12) => {
    box(c, x, y, hw, hd, h, sh(wall, -0.3), sh(wall, 0.02), null);
    const R1 = [x - hw / 2 * o, y - hd / 2 * o - h - rh], R2 = [x + hw / 2 * o, y + hd / 2 * o - h - rh];
    const top = [x, y - hd * o - h + 2], right = [x + hw * o, y - h + 2], bottom = [x, y + hd * o - h + 2], left = [x - hw * o, y - h + 2];
    poly(c, [...top, ...right, ...R2, ...R1], sh(roof, -0.25));
    poly(c, [x + hw, y - h, x, y + hd - h, x + hw / 2, y + hd / 2 - h - rh + 2], sh(wall, 0.12));
    poly(c, [...left, ...bottom, ...R2, ...R1], roof);
    // roof texture: courses parallel to the ridge
    c.strokeStyle = 'rgba(0,0,0,0.22)'; c.lineWidth = 0.8; c.beginPath();
    for (let k = 1; k < 4; k++) { const f = k / 4; c.moveTo(lerp(left[0], R1[0], f), lerp(left[1], R1[1], f)); c.lineTo(lerp(bottom[0], R2[0], f), lerp(bottom[1], R2[1], f)); }
    c.stroke();
    line(c, [...R1, ...R2], sh(roof, 0.3), 1.4);
    return { R1, R2 };
  };
  // a window or door on the left (south-west facing) wall at fraction f along it, height h0..h1 above ground
  const leftFace = (x, y, hw, hd, f, z) => [x - hw + hw * f, y + hd * f - z];
  const rightFace = (x, y, hw, hd, f, z) => [x + hw * f, y + hd - hd * f - z];
  const opening = (c, face, x, y, hw, hd, f0, f1, z0, z1, fill) => {
    const a = face(x, y, hw, hd, f0, z0), b = face(x, y, hw, hd, f1, z0), cc = face(x, y, hw, hd, f1, z1), d = face(x, y, hw, hd, f0, z1);
    poly(c, [...a, ...b, ...cc, ...d], fill, INK, 0.8);
  };
  const smoke = (R, x, y, rate = 0.12) => { if (Math.random() < rate) R.parts.push({ x: x + (Math.random() - 0.5) * 4, y, vx: 4 + Math.random() * 6, vy: -16, life: 2.2, max: 2.2, c: 'rgba(90,90,96,0.45)', r: 4, smoke: true }); };
  const lamp = (R, c, x, y, s = 1) => {
    const n = R.g.dark;
    poly(c, [x - 3 * s, y, x + 3 * s, y, x + 3.5 * s, y - 7 * s, x - 3.5 * s, y - 7 * s], n > 0.2 ? '#ffd27a' : '#e8d8a8', INK, 0.8);
    poly(c, [x - 4.5 * s, y - 7 * s, x + 4.5 * s, y - 7 * s, x, y - 11 * s], '#3a3230', INK, 0.8);
    glow(c, x, y - 3.5 * s, 10 * s + n * 20 * s, '#ffc060', 0.25 + n * 0.5);
  };
  const flag = (c, x, y, h, t, col = COLORS.me) => banner(c, x, y, h, col, t, 1, 13);


  // ── what upgrades look like ──
  const brazier = (R, c, x, y, t, s = 1) => {
    poly(c, [x - 6 * s, y - 6 * s, x + 6 * s, y - 6 * s, x + 3.5 * s, y, x - 3.5 * s, y], '#3a3434', INK, 0.8);
    line(c, [x - 2 * s, y, x - 3 * s, y + 6 * s], '#3a3434', 1.4); line(c, [x + 2 * s, y, x + 3 * s, y + 6 * s], '#3a3434', 1.4);
    const f = Math.sin(t * 9 + x) * 1.5;
    poly(c, [x - 5 * s, y - 6 * s, x - 2 * s + f * 0.4, y - 13 * s, x + f, y - 17 * s - f, x + 2.5 * s, y - 12 * s, x + 5 * s, y - 6 * s], '#ff9a3a', null);
    poly(c, [x - 2.5 * s, y - 6 * s, x + f * 0.3, y - 12 * s, x + 2.5 * s, y - 6 * s], '#ffe08a', null);
    glow(c, x, y - 9 * s, 22 * s + R.g.dark * 26 * s, '#ff9a40', 0.3 + R.g.dark * 0.4);
    if (Math.random() < 0.08) R.parts.push({ x: x + (Math.random() - 0.5) * 6, y: y - 14 * s, vx: (Math.random() - 0.5) * 8, vy: -24, life: 0.8, max: 0.8, c: '#ffb050', r: 1.2 });
  };
  const turret = (c, x, y, h) => {
    box(c, x, y, 10, 5, h, sh(STONE, -0.35), STONE, sh(STONE, 0.2)); courses(c, x, y, 10, 5, h, 7, 'rgba(0,0,0,0.26)');
    for (const [dx, dy] of [[-7, 0], [0, 3.5], [7, 0], [0, -3.5]]) box(c, x + dx, y - h + dy, 2.6, 1.3, 4, sh(STONE, -0.35), STONE, sh(STONE, 0.25));
  };
  const crateStack = (c, x, y) => {
    box(c, x, y, 5, 2.5, 5, WOODD, WOOD, WOODL); box(c, x + 9, y + 2, 5, 2.5, 5, WOODD, WOOD, WOODL); box(c, x + 4, y - 4, 5, 2.5, 5, WOODD, WOOD, WOODL);
    line(c, [x - 5, y - 2.5, x, y], 'rgba(0,0,0,0.3)', 0.6);
  };
  const stack = (R, c, x, y, h) => { box(c, x, y, 3.5, 1.8, h, '#4a4444', '#6a6262', '#3a3434'); if (Math.random() < 0.1) R.parts.push({ x: x + (Math.random() - 0.5) * 3, y: y - h - 2, vx: 6 + Math.random() * 4, vy: -18, life: 2, max: 2, c: 'rgba(200,200,205,0.4)', r: 3.5, smoke: true }); };
  const tierDeco = (R, ctx, b, x, y, t, dark) => {
    const lv = b.lv || 0, win = dark ? '#ffcf6a' : '#3a3036';
    switch (b.kind) {
      case 'hall': {
        turret(ctx, x - 82, y + 6, 40); turret(ctx, x + 82, y + 4, 40);
        if (lv >= 2) { brazier(R, ctx, x - 82, y - 38, t, 1.1); brazier(R, ctx, x + 82, y - 40, t + 1, 1.1); ell(ctx, x + 4, y - 132, 3, 3, '#f0c050', INK, 0.8); flag(ctx, x - 2, y - 92, 30, t + 2); }
        break;
      }
      case 'shack': {
        const yy = y - 2, H = 20;
        // shutters by the windows
        for (const [face, f0, f1] of [[leftFace, 0.18, 0.34], [rightFace, 0.35, 0.55]]) {
          opening(ctx, face, x, yy, 42, 21, f0 - 0.07, f0 - 0.01, 8, 15, COLORS.me.dark);
          opening(ctx, face, x, yy, 42, 21, f1 + 0.01, f1 + 0.07, 8, 15, COLORS.me.dark);
        }
        if (lv >= 2) {
          for (const face of [leftFace, rightFace]) { const a = face(x, yy, 42, 21, 0, 0), b2 = face(x, yy, 42, 21, 1, 0), c2 = face(x, yy, 42, 21, 1, 6), d = face(x, yy, 42, 21, 0, 6); poly(ctx, [...a, ...b2, ...c2, ...d], face === leftFace ? sh(STONE, -0.3) : STONE, INK, 0.8); }
          for (const [face, f0, f1] of [[leftFace, 0.18, 0.34], [rightFace, 0.35, 0.55]]) for (let q = 1; q < 3; q++) { const a = face(x, yy, 42, 21, lerp(f0, f1, q / 3), 8), b2 = face(x, yy, 42, 21, lerp(f0, f1, q / 3), 15); line(ctx, [...a, ...b2], '#3a3434', 1.1); }
        }
        if (lv >= 3) {
          stack(R, ctx, x - 14, y - 34, 16);
          const lx = x - 22, ly = y + 2; line(ctx, [lx, ly, lx, ly - 18], INK, 2.4); line(ctx, [lx, ly, lx, ly - 18], '#4a4444', 1.4); lamp(R, ctx, lx + 4, ly - 12, 0.7);
        }
        // rain barrel
        box(ctx, x + 30, y + 4, 4, 2, 7, '#5a4030', '#7a5a3e', '#3a5a6a');
        break;
      }
      case 'farm': {
        const a = R.w2b(b.x + 0.05, b.y + 2.95), b2 = R.w2b(b.x + 2.95, b.y + 2.95);
        line(ctx, [a.x, a.y, b2.x, b2.y], '#2a3a44', 3.2); line(ctx, [a.x, a.y - 0.6, b2.x, b2.y - 0.6], '#4a8aa6', 1.8);
        const w = R.w2b(b.x + 0.4, b.y + 2.6); ell(ctx, w.x, w.y, 5, 2.6, STONE); ell(ctx, w.x, w.y - 0.5, 3, 1.4, '#2a4a5a', null); line(ctx, [w.x - 4, w.y, w.x - 4, w.y - 10, w.x + 4, w.y - 10, w.x + 4, w.y], WOODD, 1.4);
        if (lv >= 2) {
          const sp = R.w2b(b.x + 2.6, b.y + 0.3);
          poly(ctx, [sp.x - 7, sp.y, sp.x - 7, sp.y - 26, sp.x + 7, sp.y - 26, sp.x + 7, sp.y], '#9a9a90', INK, 0.9);
          ell(ctx, sp.x, sp.y, 7, 3, '#9a9a90'); poly(ctx, [sp.x - 8, sp.y - 26, sp.x, sp.y - 36, sp.x + 8, sp.y - 26], '#6a5a4a', INK, 0.9);
          for (let k = 1; k < 4; k++) line(ctx, [sp.x - 7, sp.y - k * 6.5, sp.x + 7, sp.y - k * 6.5], 'rgba(0,0,0,0.25)', 0.8);
        }
        if (lv >= 3) {
          const m = R.w2b(b.x + 0.35, b.y + 0.4), hub = { x: m.x, y: m.y - 40 };
          poly(ctx, [m.x - 8, m.y, m.x - 5, m.y - 38, m.x + 5, m.y - 38, m.x + 8, m.y], '#c8b898', INK, 0.9);
          line(ctx, [m.x - 6.5, m.y - 12, m.x + 6.5, m.y - 12], 'rgba(0,0,0,0.2)', 0.8);
          poly(ctx, [m.x - 2.5, m.y, m.x - 2.5, m.y - 8, m.x + 2.5, m.y - 8, m.x + 2.5, m.y], '#5a4030', null);
          poly(ctx, [m.x - 7, m.y - 38, m.x, m.y - 46, m.x + 7, m.y - 38], '#7a4a34', INK, 0.9);
          const a0 = t * 0.9;
          for (let k = 0; k < 4; k++) {
            const a = a0 + k * Math.PI / 2, ex = hub.x + Math.cos(a) * 20, ey = hub.y + Math.sin(a) * 20, nx = -Math.sin(a) * 3.5, ny = Math.cos(a) * 3.5;
            line(ctx, [hub.x, hub.y, ex, ey], INK, 2.4); line(ctx, [hub.x, hub.y, ex, ey], WOODD, 1.2);
            poly(ctx, [hub.x + Math.cos(a) * 6, hub.y + Math.sin(a) * 6, ex, ey, ex + nx, ey + ny, hub.x + Math.cos(a) * 6 + nx, hub.y + Math.sin(a) * 6 + ny], '#e8e0cc', INK, 0.6);
          }
          ell(ctx, hub.x, hub.y, 2, 2, '#3a3030');
        }
        break;
      }
      case 'hunter': {
        crateStack(ctx, x - 34, y + 10); for (let k = 0; k < 2; k++) poly(ctx, [x + 4 + k * 6, y - 16, x + 9 + k * 6, y - 16, x + 8 + k * 6, y - 6, x + 5 + k * 6, y - 6], '#8a6a48', INK, 0.6);
        if (lv >= 2) { box(ctx, x + 28, y + 6, 8, 4, 14, sh(STONE, -0.3), STONE, '#5a4a40'); stack(R, ctx, x + 28, y - 8, 8); for (let k = 0; k < 3; k++) poly(ctx, [x + 22 + k * 4, y - 2, x + 24.5 + k * 4, y - 2, x + 24 + k * 4, y + 4, x + 22.5 + k * 4, y + 4], '#8a3a2a', INK, 0.5); }
        break;
      }
      case 'sawmill': case 'quarry': case 'mine': {
        crateStack(ctx, x + 18, y + 12);
        if (lv >= 2) {
          if (b.kind === 'quarry') for (let k = 0; k < 3; k++) { const kx = x - 30 + k * 6, ky = y - 2 + (k % 2) * 3; box(ctx, kx, ky, 3, 1.5, 6, '#7a2a22', '#a03a2e', '#5a2a22'); }
          else stack(R, ctx, b.kind === 'mine' ? x + 20 : x - 24, b.kind === 'mine' ? y - 18 : y - 22, 26);
        }
        break;
      }
      case 'lamp': {
        if (lv >= 2) { line(ctx, [x, y - 34, x, y - 50], INK, 3.4); line(ctx, [x, y - 34, x, y - 50], '#5a5e66', 2); ell(ctx, x, y - 54, 6, 6, '#c8ccd4', INK, 0.9); ell(ctx, x, y - 54, 3.6, 3.6, dark ? '#ffe9a0' : '#f0d070', null); if (dark) { ctx.fillStyle = 'rgba(255,220,140,0.18)'; ctx.beginPath(); ctx.arc(x, y - 54, 14, 0, 7); ctx.fill(); } }
        brazier(R, ctx, x, y - 38, t, 0.8); break;
      }
      case 'tower': {
        const hh = 46, ax = x - 10, ay = y - hh - 6;
        ell(ctx, ax, ay - 12, 3.4, 3.6, '#c8946a'); poly(ctx, [ax - 4, ay - 9, ax + 4, ay - 9, ax + 3.5, ay, ax - 3.5, ay], COLORS.me.dark);
        line(ctx, [ax - (b.face || 1) * 6, ay - 16, ax - (b.face || 1) * 6, ay - 2], '#6a4a2a', 1.4);
        if (lv >= 2) brazier(R, ctx, x + 16, y - hh - 2, t, 0.7);
        if (lv >= 3) {
          box(ctx, x, y + 3, 24, 12, 12, sh(STONE, -0.35), STONE, sh(STONE, 0.15)); courses(ctx, x, y + 3, 24, 12, 12, 6, 'rgba(0,0,0,0.25)');
          const sx = x + 2, sy = y - hh - 20;
          box(ctx, sx, sy + 6, 4, 2, 6, '#3a3e46', '#5a5e66', '#6a6e76');
          ell(ctx, sx, sy - 2, 5, 4, '#2a2e36', INK, 0.9); ell(ctx, sx + 2, sy - 2, 3, 3, dark ? '#fff4c0' : '#d8d0a0', null);
          if (dark) {
            const a = t * 0.6, L = 150, w = 0.16;
            const g2 = ctx.createRadialGradient(sx, sy, 2, sx, sy, L); g2.addColorStop(0, 'rgba(255,240,180,0.32)'); g2.addColorStop(1, 'rgba(255,240,180,0)');
            ctx.fillStyle = g2; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + Math.cos(a - w) * L, sy + Math.sin(a - w) * L * 0.5 + 40); ctx.lineTo(sx + Math.cos(a + w) * L, sy + Math.sin(a + w) * L * 0.5 + 40); ctx.closePath(); ctx.fill();
          }
        }
        break;
      }
      case 'ballista': {
        if (lv >= 2) {
          box(ctx, x - 30, y + 4, 9, 4.5, 7, WOODD, WOOD, WOODL);
          for (let k = 0; k < 3; k++) { const by = y - 4 - k * 2.4; line(ctx, [x - 40, by + 3, x - 20, by - 3], INK, 2.6); line(ctx, [x - 40, by + 3, x - 20, by - 3], WOODL, 1.4); poly(ctx, [x - 20, by - 4.6, x - 15, by - 4.6, x - 20, by - 1.4], '#9aa0a8', INK, 0.6); }
        }
        if (lv >= 3) {
          poly(ctx, [x + 8, y + 16, x + 34, y + 3, x + 34, y - 16, x + 8, y - 3], '#5a5e66', INK, 1.1);
          poly(ctx, [x + 8, y - 3, x + 34, y - 16, x + 30, y - 19, x + 4, y - 6], '#7a7e86', INK, 0.9);
          for (const [u, v] of [[0.15, 0.2], [0.85, 0.2], [0.15, 0.8], [0.85, 0.8], [0.5, 0.5]]) ell(ctx, x + 8 + u * 26, y + 16 - u * 13 - v * 19, 1.1, 1.1, '#a8acb4', null);
        }
        break;
      }
      case 'barracks': {
        for (let k = 0; k < 5; k++) { const p = R.w2b(b.x + 0.15 + k * 0.6, b.y + 2.95); line(ctx, [p.x, p.y, p.x, p.y - 10], WOODD, 2); if (k) { const q = R.w2b(b.x + 0.15 + (k - 1) * 0.6, b.y + 2.95); line(ctx, [q.x, q.y - 7, p.x, p.y - 7], WOOD, 1.4); } }
        if (lv >= 2) { turret(ctx, x - 62, y - 6, 48); flag(ctx, x - 62, y - 56, 26, t + 1); }
        break;
      }
    }
  };

  Renderer.prototype.drawBld = function (ctx, b, c, t) {
    const R = this, x = c.x, y = c.y, n = this.g.dark, me = COLORS.me;
    const dark = n > 0.25;
    const win = dark ? '#ffcf6a' : '#3a3036';
    switch (b.kind) {
      case 'hall': {
        dais(this, ctx, b.x + 0.06, b.y + 0.06, 2.88, '#77736a', 6);
        const yy = y - 6;
        flag(ctx, x - 70, yy + 2, 58, t); flag(ctx, x + 66, yy - 2, 58, t + 1);
        gable(ctx, x, yy, 66, 33, 34, 26, PLASTER, SHINGLE);
        // timber framing
        ctx.strokeStyle = 'rgba(60,40,24,0.9)'; ctx.lineWidth = 2;
        for (const f of [0, 0.33, 0.66, 1]) { const a = leftFace(x, yy, 66, 33, f, 0), b2 = leftFace(x, yy, 66, 33, f, 34); line(ctx, [...a, ...b2], '#5a3c24', 2.4); const a2 = rightFace(x, yy, 66, 33, f, 0), b3 = rightFace(x, yy, 66, 33, f, 34); line(ctx, [...a2, ...b3], '#5a3c24', 2.4); }
        for (const z of [16, 33]) { line(ctx, [...leftFace(x, yy, 66, 33, 0, z), ...leftFace(x, yy, 66, 33, 1, z)], '#5a3c24', 2); line(ctx, [...rightFace(x, yy, 66, 33, 0, z), ...rightFace(x, yy, 66, 33, 1, z)], '#5a3c24', 2); }
        opening(ctx, leftFace, x, yy, 66, 33, 0.42, 0.58, 0, 22, '#2a1c14');
        for (const f of [0.12, 0.76]) opening(ctx, leftFace, x, yy, 66, 33, f, f + 0.1, 20, 30, win);
        for (const f of [0.2, 0.6]) opening(ctx, rightFace, x, yy, 66, 33, f, f + 0.12, 20, 30, win);
        // lantern tower rising from the ridge
        const tx = x + 4, ty = yy - 40;
        box(ctx, tx, ty, 14, 7, 44, sh(STONE, -0.3), STONE, null);
        courses(ctx, tx, ty, 14, 7, 44, 7, 'rgba(0,0,0,0.25)');
        box(ctx, tx, ty - 44, 17, 8.5, 4, sh(WOODD, -0.1), WOOD, WOODL);
        // the great lamp
        const pulse = 0.85 + 0.15 * Math.sin(t * 3);
        poly(ctx, [tx - 11, ty - 48, tx + 11, ty - 48, tx + 11, ty - 66, tx - 11, ty - 66], n > 0.15 ? '#ffd88a' : '#f0e0b0', INK, 1);
        for (const f of [-5, 0, 5]) line(ctx, [tx + f, ty - 48, tx + f, ty - 66], '#3a3230', 1.2);
        poly(ctx, [tx - 15, ty - 66, tx + 15, ty - 66, tx, ty - 82], '#3e3430', INK, 1);
        line(ctx, [tx, ty - 82, tx, ty - 90], INK, 2);
        glow(ctx, tx, ty - 57, 30 + n * 60, '#ffc45a', (0.35 + n * 0.55) * pulse);
        smoke(this, x - 36, yy - 60, 0.05);
        break;
      }
      case 'shack': {
        const cott = this.g.has('cottages');
        gable(ctx, x, y - 2, 42, 21, cott ? 24 : 20, 18, cott ? '#a8a090' : WOODL, cott ? SHINGLE : THATCH);
        if (!cott) { ctx.strokeStyle = 'rgba(40,24,14,0.4)'; ctx.lineWidth = 0.8; ctx.beginPath(); for (let f = 0.1; f < 1; f += 0.15) { const a = leftFace(x, y - 2, 42, 21, f, 0), b2 = leftFace(x, y - 2, 42, 21, f, 20); ctx.moveTo(...a); ctx.lineTo(...b2); } ctx.stroke(); }
        opening(ctx, leftFace, x, y - 2, 42, 21, 0.55, 0.72, 0, 14, '#3a2416');
        opening(ctx, leftFace, x, y - 2, 42, 21, 0.18, 0.34, 8, 15, win);
        opening(ctx, rightFace, x, y - 2, 42, 21, 0.35, 0.55, 8, 15, win);
        box(ctx, x - 14, y - 36, 4, 2, 12, '#5a504a', '#7a706a', '#4a4040');
        smoke(this, x - 14, y - 50, 0.08);
        if (b.infect > 0) glow(ctx, x, y - 20, 40, '#9adc4a', b.infect * 0.5);
        break;
      }
      case 'farm': {
        // ploughed field with crop rows
        const ph = (this.g.time * 0.01 + b.id * 0.3) % 1;
        const crop = ph < 0.3 ? '#7a9a3a' : ph < 0.75 ? '#a6b046' : '#d0b050';
        this.diamond(ctx, b.x + 0.1, b.y + 0.1, 2.8, 2.8); ctx.fillStyle = '#5e442a'; ctx.fill(); ctx.strokeStyle = 'rgba(30,18,10,0.6)'; ctx.lineWidth = 1; ctx.stroke();
        for (let k = 0; k < 9; k++) {
          const f = (k + 0.5) / 9, a = this.w2b(b.x + 0.2, b.y + 0.15 + f * 2.7), b2 = this.w2b(b.x + 2.0, b.y + 0.15 + f * 2.7);
          line(ctx, [a.x, a.y, b2.x, b2.y], '#3e2c1a', 3.2);
          line(ctx, [a.x, a.y - 2, b2.x, b2.y - 2], crop, 2.4);
          for (let q = 0; q < 5; q++) { const px = lerp(a.x, b2.x, (q + 0.5) / 5), py = lerp(a.y, b2.y, (q + 0.5) / 5); line(ctx, [px, py - 1, px + 1, py - 5], sh(crop, 0.25), 1); }
        }
        // barn in the far corner
        const bc = this.w2b(b.x + 2.45, b.y + 1.0);
        gable(ctx, bc.x, bc.y, 18, 9, 16, 12, '#8a3a2a', SHINGLE);
        opening(ctx, leftFace, bc.x, bc.y, 18, 9, 0.3, 0.7, 0, 11, '#3a1a12');
        // scarecrow
        const sc = this.w2b(b.x + 1.2, b.y + 1.6);
        line(ctx, [sc.x, sc.y, sc.x, sc.y - 22], WOODD, 2); line(ctx, [sc.x - 8, sc.y - 16, sc.x + 8, sc.y - 16], WOODD, 2);
        ell(ctx, sc.x, sc.y - 22, 3.4, 3.4, '#d8c088'); poly(ctx, [sc.x - 5, sc.y - 24, sc.x + 5, sc.y - 24, sc.x, sc.y - 30], '#6a5a3a');
        poly(ctx, [sc.x - 4, sc.y - 17, sc.x + 4, sc.y - 17, sc.x + 3, sc.y - 8, sc.x - 3, sc.y - 8], me.main);
        break;
      }
      case 'hunter': {
        // lean-to with a drying rack
        box(ctx, x - 4, y - 2, 30, 15, 16, sh(WOOD, -0.3), WOOD, null);
        poly(ctx, [x - 4 - 34, y - 2 - 14, x - 4, y - 2 + 17 - 14, x - 4 + 34, y - 2 - 14 - 6, x - 4, y - 2 - 17 - 26], '#6a7a3a');
        line(ctx, [x - 38, y - 16, x - 4, y + 1], INK, 1);
        opening(ctx, leftFace, x - 4, y - 2, 30, 15, 0.4, 0.62, 0, 12, '#2a1a10');
        const rx = x + 22, ry = y + 6;
        line(ctx, [rx - 10, ry, rx - 10, ry - 18], WOODD, 2); line(ctx, [rx + 10, ry - 4, rx + 10, ry - 22], WOODD, 2); line(ctx, [rx - 11, ry - 17, rx + 11, ry - 21], WOODD, 2);
        poly(ctx, [rx - 7, ry - 17, rx + 1, ry - 18.5, rx + 2, ry - 6, rx - 6, ry - 5], '#b08a5a');
        // antlers over the door
        const ax = x - 14, ay = y - 18;
        line(ctx, [ax, ay, ax - 6, ay - 7, ax - 9, ay - 6], '#e8dcc0', 1.3); line(ctx, [ax, ay, ax + 6, ay - 7, ax + 9, ay - 6], '#e8dcc0', 1.3); line(ctx, [ax - 4, ay - 4, ax - 4, ay - 9], '#e8dcc0', 1.1); line(ctx, [ax + 4, ay - 4, ax + 4, ay - 9], '#e8dcc0', 1.1);
        break;
      }
      case 'sawmill': {
        // log pile in front
        for (let k = 0; k < 3; k++) for (let q = 0; q < 3 - k; q++) { const lx = x - 26 + q * 9 + k * 4.5, ly = y + 10 - k * 7; ell(ctx, lx, ly, 4.4, 4.4, '#8a6440'); ell(ctx, lx, ly, 2.4, 2.4, '#c8a070', null); }
        // open shed on posts
        for (const [dx, dy] of [[-28, -6], [28, -6], [0, 8], [0, -20]]) line(ctx, [x + dx, y + dy, x + dx, y + dy - 24], WOODD, 3);
        const blade = t * (this.g.econ.eff > 0 ? 8 : 0);
        ctx.save(); ctx.translate(x + 8, y - 8); ctx.scale(1, 0.6); ctx.rotate(blade);
        ell(ctx, 0, 0, 9, 9, '#c0c6cc'); for (let k = 0; k < 10; k++) { const a = k / 10 * 6.283; line(ctx, [Math.cos(a) * 9, Math.sin(a) * 9, Math.cos(a + 0.2) * 11, Math.sin(a + 0.2) * 11], '#8a9098', 1.2); }
        ctx.restore();
        gable(ctx, x, y - 26, 34, 17, 0, 14, WOODL, SHINGLE, 1.15);
        if (this.g.econ.eff > 0 && Math.random() < 0.15) this.parts.push({ x: x + 8 + (Math.random() - 0.5) * 10, y: y - 10, vx: (Math.random() - 0.5) * 30, vy: -20, life: 0.6, max: 0.6, c: '#e8c890', r: 1.4, grav: 60 });
        break;
      }
      case 'quarry': {
        this.diamond(ctx, b.x + 0.1, b.y + 0.1, 1.8, 1.8); ctx.fillStyle = 'rgba(120,110,100,0.6)'; ctx.fill();
        const blk = (bx, by, s) => box(ctx, bx, by, 8 * s, 4 * s, 7 * s, sh(STONE, -0.35), STONE, sh(STONE, 0.25));
        blk(x - 18, y + 6, 1); blk(x - 6, y + 12, 1); blk(x - 12, y + 3, 0.9); blk(x - 12, y - 4, 0.9);
        // derrick
        line(ctx, [x + 10, y + 6, x + 18, y - 40], WOODD, 3); line(ctx, [x + 26, y + 2, x + 18, y - 40], WOODD, 3);
        line(ctx, [x + 18, y - 40, x - 8, y - 30], WOOD, 2.4);
        line(ctx, [x - 8, y - 30, x - 8, y - 14 + Math.sin(t) * 3], '#3a3230', 1);
        box(ctx, x - 8, y - 10 + Math.sin(t) * 3, 5, 2.5, 5, sh(STONE, -0.3), STONE, sh(STONE, 0.2));
        ell(ctx, x + 20, y - 4, 6, 6, null, WOODD, 2);
        break;
      }
      case 'mine': {
        // a rock mound with a timbered adit
        ctx.beginPath(); ctx.moveTo(x - 34, y + 4); ctx.quadraticCurveTo(x - 30, y - 34, x, y - 36); ctx.quadraticCurveTo(x + 30, y - 34, x + 34, y + 2); ctx.quadraticCurveTo(x, y + 18, x - 34, y + 4); ctx.closePath();
        const gr = ctx.createLinearGradient(x - 34, 0, x + 34, 0); gr.addColorStop(0, '#4e4842'); gr.addColorStop(1, '#8a8076'); ctx.fillStyle = gr; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 1.2; ctx.stroke();
        for (let k = 0; k < 4; k++) line(ctx, [x - 20 + k * 12, y - 20 + (k % 2) * 6, x - 16 + k * 12, y - 18 + (k % 2) * 6], '#b0582a', 1.6);
        poly(ctx, [x - 16, y + 6, x - 16, y - 16, x - 4, y - 22, x - 4, y], '#1a1412', INK, 1);
        line(ctx, [x - 18, y + 7, x - 18, y - 17], WOODL, 3); line(ctx, [x - 2, y + 1, x - 2, y - 23], WOODL, 3); line(ctx, [x - 20, y - 16, x, y - 24], WOOD, 3.4);
        // rails and a cart
        line(ctx, [x - 14, y + 6, x + 6, y + 18], '#5a5a5a', 1.2); line(ctx, [x - 6, y + 2, x + 14, y + 14], '#5a5a5a', 1.2);
        box(ctx, x + 8, y + 10, 8, 4, 7, '#4a3a2a', '#6a5038', null); for (let k = 0; k < 3; k++) ell(ctx, x + 5 + k * 3, y + 2 - k % 2, 2.4, 1.8, '#9a5a32');
        if (dark) glow(ctx, x - 10, y - 8, 16, '#ffa040', 0.4);
        break;
      }
      case 'lamp': {
        line(ctx, [x, y, x, y - 34], INK, 4); line(ctx, [x, y, x, y - 34], '#4a4444', 2.4);
        line(ctx, [x, y - 32, x + 7, y - 32], '#4a4444', 2);
        lamp(this, ctx, x + 7, y - 22, 1);
        ell(ctx, x, y + 1, 5, 2.5, '#5a5450');
        break;
      }
      case 'palisade': case 'stonewall': this.drawWall(ctx, b, x, y); break;
      case 'gate': {
        const N = this.N, g = this.g, horiz = !!(g.bAt(b.x - 1, b.y) && BUILDINGS[g.bAt(b.x - 1, b.y).kind]?.wall) || !!(g.bAt(b.x + 1, b.y) && BUILDINGS[g.bAt(b.x + 1, b.y).kind]?.wall);
        const open = g.units.some(u => !u.z && Math.abs(u.x - b.x - 0.5) < 1.3 && Math.abs(u.y - b.y - 0.5) < 1.3);
        // posts at the two ends of the opening
        const pa = horiz ? this.w2b(b.x + 0.5, b.y + 0.1) : this.w2b(b.x + 0.1, b.y + 0.5), pb = horiz ? this.w2b(b.x + 0.5, b.y + 0.9) : this.w2b(b.x + 0.9, b.y + 0.5);
        const post = p => { box(ctx, p.x, p.y, 6, 3, 30, sh(STONE, -0.35), STONE, sh(STONE, 0.2)); };
        post(pa);
        if (!open) {
          poly(ctx, [pa.x, pa.y - 2, pb.x, pb.y - 2, pb.x, pb.y - 24, pa.x, pa.y - 24], WOOD, INK, 1);
          for (let k = 1; k < 5; k++) { const f = k / 5; line(ctx, [lerp(pa.x, pb.x, f), lerp(pa.y, pb.y, f) - 2, lerp(pa.x, pb.x, f), lerp(pa.y, pb.y, f) - 24], WOODD, 0.8); }
          line(ctx, [pa.x, pa.y - 8, pb.x, pb.y - 18], '#3a2a1a', 2.2);
          if (b.lv) for (const z of [6, 19]) line(ctx, [pa.x, pa.y - z, pb.x, pb.y - z], '#5a5e66', 2.4);
        } else {
          poly(ctx, [pa.x, pa.y - 2, pa.x - 6, pa.y + 4, pa.x - 6, pa.y - 18, pa.x, pa.y - 24], WOOD, INK, 1);
        }
        if ((b.lv || 0) >= 2) { // the iron grate: down when shut, drawn up under the lintel when open
          const bot = open ? 22 : 2;
          for (let k = 1; k < 6; k++) { const f = k / 6; line(ctx, [lerp(pa.x, pb.x, f), lerp(pa.y, pb.y, f) - bot, lerp(pa.x, pb.x, f), lerp(pa.y, pb.y, f) - 29], '#3a3e46', 1.8); }
          for (const z of open ? [26] : [10, 20]) line(ctx, [pa.x, pa.y - z, pb.x, pb.y - z], '#3a3e46', 1.8);
        }
        post(pb);
        line(ctx, [pa.x, pa.y - 30, pb.x, pb.y - 30], WOODD, 3);
        break;
      }
      case 'spikes': {
        this.diamond(ctx, b.x + 0.12, b.y + 0.12, 0.76, 0.76); ctx.fillStyle = '#2a1e16'; ctx.fill();
        if ((b.lv || 0) >= 2) for (let k = 0; k < 4; k++) { const p = this.w2b(b.x + 0.37 + (k % 2) * 0.25, b.y + 0.37 + (k >> 1) * 0.25); line(ctx, [p.x - 3, p.y - 1.5, p.x + 3, p.y + 1.5], '#3a3e46', 1.6); line(ctx, [p.x - 3, p.y + 1.5, p.x + 3, p.y - 1.5], '#3a3e46', 1.6); line(ctx, [p.x, p.y, p.x, p.y - 4], '#8a8e94', 1.2); }
        for (let k = 0; k < 9; k++) { const u = 0.25 + (k % 3) * 0.25, v = 0.25 + Math.floor(k / 3) * 0.25, p = this.w2b(b.x + u, b.y + v); poly(ctx, [p.x - 2, p.y, p.x + 2, p.y, p.x + 0.5, p.y - (b.lv ? 11 : 9)], b.lv ? (k % 2 ? '#6a6e74' : '#8a8e94') : k % 2 ? '#a08a70' : '#c8b090', INK, 0.6); if (b.lv) line(ctx, [p.x - 1.6, p.y - 5, p.x + 1.8, p.y - 6], '#5a2a22', 0.9); }
        break;
      }
      case 'tower': {
        const hh = 46;
        for (const [dx, dy] of [[-22, 0], [22, 0], [0, 11], [0, -11]]) { line(ctx, [x + dx * 1.1, y + dy * 1.1, x + dx * 0.8, y + dy * 0.8 - hh], INK, 5); line(ctx, [x + dx * 1.1, y + dy * 1.1, x + dx * 0.8, y + dy * 0.8 - hh], WOOD, 3.4); }
        line(ctx, [x - 24, y, x, y - hh + 8], WOODD, 1.8); line(ctx, [x + 24, y, x, y - hh + 8], WOODD, 1.8);
        box(ctx, x, y - hh, 24, 12, 4, WOODD, WOOD, WOODL);
        box(ctx, x, y - hh - 4, 24, 12, 10, sh(WOOD, -0.2), WOODL, null);
        // archer
        const ax = x + 2, ay = y - hh - 8;
        ell(ctx, ax, ay - 12, 3.4, 3.6, '#d8b088'); poly(ctx, [ax - 4, ay - 9, ax + 4, ay - 9, ax + 3.5, ay, ax - 3.5, ay], COLORS.me.main);
        line(ctx, [ax + (b.face || 1) * 6, ay - 16, ax + (b.face || 1) * 6, ay - 2], '#6a4a2a', 1.4);
        // roof
        for (const [dx, dy] of [[-20, 0], [20, 0]]) line(ctx, [x + dx, y - hh - 14 + dy, x + dx, y - hh - 30 + dy], WOODD, 2);
        poly(ctx, [x - 30, y - hh - 30, x, y - hh - 46 + 1, x + 30, y - hh - 30, x, y - hh - 15], SHINGLE);
        poly(ctx, [x - 30, y - hh - 30, x, y - hh - 15, x, y - hh - 64, ], sh(SHINGLE, -0.2));
        poly(ctx, [x, y - hh - 15, x + 30, y - hh - 30, x, y - hh - 64], sh(SHINGLE, 0.15));
        if (dark) lamp(this, ctx, x - 18, y - hh - 14, 0.8);
        break;
      }
      case 'ballista': {
        dais(this, ctx, b.x + 0.1, b.y + 0.1, 1.8, STONE, 12);
        const yy = y - 12, f = b.face || 1;
        box(ctx, x, yy, 8, 4, 8, WOODD, WOOD, WOODL);
        ctx.save(); ctx.translate(x, yy - 12); ctx.scale(f, 1);
        line(ctx, [-16, 4, 18, -6], INK, 5); line(ctx, [-16, 4, 18, -6], WOODL, 3);
        ctx.beginPath(); ctx.moveTo(10, -18); ctx.quadraticCurveTo(22, -6, 10, 8); ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.stroke(); ctx.strokeStyle = b.lv ? '#8a9098' : '#5a4030'; ctx.lineWidth = 2.4; ctx.stroke();
        const pull = clamp(b.cd / 2.4, 0, 1) * 6;
        line(ctx, [10, -18, 2 - pull, -3, 10, 8], '#e8e0d0', 0.8);
        if (b.cd < 1.6) line(ctx, [2 - pull, -3, 22, -8], '#a0a0a8', 2);
        ctx.restore();
        break;
      }
      case 'barracks': {
        dais(this, ctx, b.x + 0.1, b.y + 0.1, 2.8, '#6e6a60', 4);
        flag(ctx, x + 58, y - 4, 60, t);
        gable(ctx, x - 6, y - 4, 54, 27, 28, 22, '#8a7a62', '#4e4440');
        opening(ctx, leftFace, x - 6, y - 4, 54, 27, 0.42, 0.62, 0, 20, '#2a1c14');
        for (const fr of [0.1, 0.24, 0.76]) opening(ctx, leftFace, x - 6, y - 4, 54, 27, fr, fr + 0.08, 14, 22, win);
        // weapon rack and a training dummy
        const wr = this.w2b(b.x + 2.7, b.y + 2.2);
        line(ctx, [wr.x - 8, wr.y, wr.x + 8, wr.y - 4], WOODD, 2);
        for (let k = 0; k < 4; k++) line(ctx, [wr.x - 6 + k * 4, wr.y - k, wr.x - 6 + k * 4, wr.y - 22 - k], '#9aa0a8', 1.4);
        const dm = this.w2b(b.x + 0.4, b.y + 2.8);
        line(ctx, [dm.x, dm.y, dm.x, dm.y - 20], WOODD, 2); ell(ctx, dm.x, dm.y - 14, 5, 7, '#c8a870'); ell(ctx, dm.x, dm.y - 24, 3.5, 3.5, '#c8a870');
        if (b.queue.length) smoke(this, x - 20, y - 70, 0.06);
        break;
      }
      case 'nest': {
        const pulse = 0.5 + 0.5 * Math.sin(t * 2 + b.id);
        ctx.beginPath(); ctx.ellipse(x, y, 48, 22, 0, 0, 7); ctx.fillStyle = '#3a2e22'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 1.2; ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x - 44, y + 2); ctx.quadraticCurveTo(x - 30, y - 26, x, y - 28); ctx.quadraticCurveTo(x + 32, y - 26, x + 44, y); ctx.quadraticCurveTo(x, y + 20, x - 44, y + 2); ctx.closePath();
        ctx.fillStyle = '#4e3e2c'; ctx.fill(); ctx.stroke();
        ell(ctx, x - 2, y - 10, 18, 9, '#0c0806');
        glow(ctx, x - 2, y - 12, 30, '#8adc3a', 0.25 + 0.25 * pulse);
        // bones and tatters
        for (let k = 0; k < 7; k++) { const a = k * 0.9 + b.id, bx2 = x + Math.cos(a) * 34, by2 = y + Math.sin(a) * 12 - 6; line(ctx, [bx2 - 4, by2, bx2 + 4, by2 - 1], '#e0d6bc', 2); ell(ctx, bx2 - 4.5, by2, 1.6, 1.6, '#e0d6bc', null); ell(ctx, bx2 + 4.5, by2 - 1, 1.6, 1.6, '#e0d6bc', null); }
        ell(ctx, x + 22, y - 14, 4.6, 4, '#e0d6bc'); ctx.fillStyle = '#1a1010'; ctx.fillRect(x + 20, y - 15, 1.6, 1.6); ctx.fillRect(x + 23, y - 15, 1.6, 1.6);
        if (Math.random() < 0.12) this.parts.push({ x: x + (Math.random() - 0.5) * 20, y: y - 14, vx: (Math.random() - 0.5) * 10, vy: -12, life: 1.6, max: 1.6, c: 'rgba(140,200,80,0.4)', r: 3, smoke: true });
        break;
      }
    }
    if (b.lv && b.side === 0) tierDeco(this, ctx, b, x, y, t, dark);
  };

  // walls knit to their neighbours: each tile draws a post, plus half-runs toward each walled neighbour
  Renderer.prototype.drawWall = function (ctx, b, x, y) {
    const g = this.g, stone = b.kind === 'stonewall', lv = b.lv || 0;
    const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => { const o = g.bAt(b.x + dx, b.y + dy); return o && o.side === 0 && BUILDINGS[o.kind].wall; });
    // draw far runs first so near ones overlap
    const runs = nb.map(([dx, dy]) => ({ dx, dy, d: dx + dy })).sort((a, c) => a.d - c.d);
    const run = (dx, dy) => {
      const e = this.w2b(b.x + 0.5 + dx * 0.5, b.y + 0.5 + dy * 0.5);
      if (stone) {
        const hw = 9, h = 26;
        // a slab between centre and edge: two faces
        const pts = (o) => [x + o[0], y + o[1], e.x + o[0], e.y + o[1]];
        const side = dx !== 0 ? [-hw * 0.5, hw * 0.25] : [hw * 0.5, hw * 0.25];
        const [a1, b1, a2, b2] = pts(side), [c1, d1, c2, d2] = pts([-side[0], -side[1]]);
        poly(ctx, [a1, b1, a2, b2, a2, b2 - h, a1, b1 - h], sh(STONE, -0.32));
        poly(ctx, [c1, d1 - h, c2, d2 - h, a2, b2 - h, a1, b1 - h], sh(STONE, 0.18));
        line(ctx, [a1, b1 - h * 0.5, a2, b2 - h * 0.5], 'rgba(0,0,0,0.25)', 0.8);
        if (lv >= 2) line(ctx, [c1, d1 - h, c2, d2 - h], '#6a6e76', 2.2);
        if (lv >= 3) { line(ctx, [a1, b1 - h * 0.78, a2, b2 - h * 0.78], '#3a3e46', 2); for (let k = 1; k <= 2; k++) { const f = k / 3, px = lerp(c1, c2, f), py = lerp(d1, d2, f) - h; poly(ctx, [px - 1.6, py, px + 1.6, py, px, py - 6], '#8a8e94', INK, 0.6); } }
      } else {
        for (let k = 1; k <= 3; k++) {
          const f = k / 3 * 0.95, px = lerp(x, e.x, f), py = lerp(y, e.y, f), hh = 22 + ((b.x * 7 + b.y * 3 + k) % 3) * 2;
          poly(ctx, [px - 2.6, py, px + 2.6, py, px + 2.6, py - hh, px, py - hh - 5, px - 2.6, py - hh], k % 2 ? WOODL : WOOD, INK, 0.8);
        }
        line(ctx, [x, y - 12, e.x, e.y - 12], WOODD, 1.6);
        if (lv >= 1) line(ctx, [x, y - 4, e.x, e.y - 19], WOODD, 1.8);
        if (lv >= 2) line(ctx, [x, y - 19, e.x, e.y - 19], '#6a6e76', 1.8);
      }
    };
    for (const r of runs) if (r.d < 0) run(r.dx, r.dy);
    if (stone) {
      if (lv >= 1) box(ctx, x, y + 2, 13, 6.5, 12, sh(STONE, -0.45), sh(STONE, -0.1), sh(STONE, 0.1));
      box(ctx, x, y, 10, 5, 30, sh(STONE, -0.35), STONE, sh(STONE, 0.22)); courses(ctx, x, y, 10, 5, 30, 7.5, 'rgba(0,0,0,0.28)');
      if (lv >= 2) for (const [dx, dy] of [[-6, 0], [6, 0], [0, 3]]) box(ctx, x + dx, y - 30 + dy, 2.6, 1.3, 5, sh(STONE, -0.35), STONE, '#7a7e86');
      if (lv >= 3) { line(ctx, [x - 10, y - 21, x, y - 16, x + 10, y - 21], '#3a3e46', 2.2); for (const [dx, dy] of [[-6, 0], [6, 0], [0, 3]]) poly(ctx, [x + dx - 1.4, y - 35 + dy, x + dx + 1.4, y - 35 + dy, x + dx, y - 42 + dy], '#8a8e94', INK, 0.6); }
    }
    else { box(ctx, x, y, 4, 2, 26, WOODD, WOOD, null); poly(ctx, [x - 4, y - 26, x, y - 34, x + 4, y - 26, x, y - 24], lv >= 2 ? '#9aa0a8' : WOODL); if (lv >= 2) line(ctx, [x - 4, y - 19, x + 4, y - 19], '#6a6e76', 2); }
    for (const r of runs) if (r.d > 0) run(r.dx, r.dy);
    if (!runs.length && !stone) for (const [dx, dy] of [[-6, 2], [6, 2], [0, 5]]) poly(ctx, [x + dx - 2.4, y + dy, x + dx + 2.4, y + dy, x + dx + 2.4, y + dy - 20, x + dx, y + dy - 25, x + dx - 2.4, y + dy - 20], WOODL, INK, 0.8);
  };
})();

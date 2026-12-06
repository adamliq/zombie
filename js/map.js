'use strict';
// ── procedural frontier: the colony in the middle, the dead all around ──
// Edges, as they appear on screen in the isometric view.
const EDGES = [
  { key: 'ne', name: 'north-east', at: (N, t) => ({ x: t, y: 0 }) },
  { key: 'se', name: 'south-east', at: (N, t) => ({ x: N - 1, y: t }) },
  { key: 'sw', name: 'south-west', at: (N, t) => ({ x: t, y: N - 1 }) },
  { key: 'nw', name: 'north-west', at: (N, t) => ({ x: 0, y: t }) },
];

function generateMap({ size = 60, seed = 1, biome = 'vale' }) {
  const N = size, rng = mulberry32(seed * 7919 + 13), noise = makeNoise(rng);
  const B = BIOMES[biome] || BIOMES.vale, w = B.w;
  const terr = new Uint8Array(N * N);
  const idx = (x, y) => y * N + x;
  const inb = (x, y) => x >= 0 && y >= 0 && x < N && y < N;
  const C = { x: Math.floor(N / 2) - 1, y: Math.floor(N / 2) - 1 }; // hall origin (3×3)
  const cx = C.x + 1.5, cy = C.y + 1.5;

  const L = { f: [], s: [], h: [], c: [] };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    L.f.push(noise(x * 0.11, y * 0.11, 3));
    L.s.push(noise(x * 0.08 + 40, y * 0.08 + 40, 3));
    L.h.push(noise(x * 0.09 + 90, y * 0.09 + 90, 3));
    L.c.push(noise(x * 0.17 + 140, y * 0.17 + 140, 2));
  }
  const q = (arr, frac) => { if (frac <= 0) return Infinity; const s = arr.slice().sort((a, b) => b - a); return s[Math.min(s.length - 1, Math.floor(s.length * frac))]; };
  const th = { f: q(L.f, w.forest), s: q(L.s, w.swamp), h: q(L.h, w.hill), c: q(L.c, w.crag) };
  for (let i = 0; i < N * N; i++) {
    let t = T.GRASS;
    if (L.c[i] > th.c) t = T.CRAG;
    else if (L.h[i] > th.h) t = T.HILL;
    else if (L.f[i] > th.f) t = T.FOREST;
    else if (L.s[i] > th.s) t = T.SWAMP;
    terr[i] = t;
  }

  // a river bending across one side of the map, with fords bridged
  if (B.river) {
    const side = rng() < 0.5 ? 1 : -1, off = N * (0.3 + rng() * 0.06) * side, ph = rng() * 6.28, swap = rng() < 0.5;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const u = swap ? x : y, v = swap ? y : x;
      const line = N / 2 + off + Math.sin(u * 0.12 + ph) * 3;
      if (Math.abs(v - line) < 1.3) terr[idx(x, y)] = T.WATER;
    }
    for (const f of [0.2, 0.5, 0.8]) {
      const u0 = Math.round(N * f);
      for (let du = 0; du < 2; du++) for (let v = 0; v < N; v++) {
        const x = swap ? u0 + du : v, y = swap ? v : u0 + du;
        if (inb(x, y) && terr[idx(x, y)] === T.WATER) terr[idx(x, y)] = T.BRIDGE;
      }
    }
  }

  const setT = (x, y, t) => { if (inb(x, y)) terr[idx(x, y)] = t; };
  const clearDisc = (x0, y0, r, to = T.GRASS) => {
    for (let y = Math.floor(y0 - r); y <= y0 + r; y++) for (let x = Math.floor(x0 - r); x <= x0 + r; x++) {
      if (!inb(x, y) || dist(x + 0.5, y + 0.5, x0, y0) > r) continue;
      const t = terr[idx(x, y)];
      if (t === T.BRIDGE) continue;
      setT(x, y, to);
    }
  };
  const blob = (x0, y0, n, t) => { // grow a small patch of terrain t
    let x = x0, y = y0;
    for (let k = 0; k < n; k++) {
      if (inb(x, y) && terr[idx(x, y)] !== T.WATER && terr[idx(x, y)] !== T.BRIDGE) setT(x, y, t);
      const d = DIRS8[(rng() * 4) | 0]; x += d[0]; y += d[1];
      if (dist(x, y, x0, y0) > 2.6) { x = x0; y = y0; }
    }
  };
  // the clearing the colony stands in
  clearDisc(cx, cy, 7.5);
  // guaranteed resources near home: woods on one side, stone on another, an ore seam a little further out
  const ang0 = rng() * 6.28;
  const around = (a, r) => ({ x: Math.round(cx + Math.cos(a) * r), y: Math.round(cy + Math.sin(a) * r) });
  { const p = around(ang0, 9); blob(p.x, p.y, 24, T.FOREST); const p2 = around(ang0 + 0.55, 10); blob(p2.x, p2.y, 16, T.FOREST); }
  { const p = around(ang0 + 2.2, 10); blob(p.x, p.y, 8, T.CRAG); blob(p.x + 1, p.y + 1, 10, T.HILL); }
  { const p = around(ang0 + 4.0, 12); blob(p.x, p.y, 7, T.ORE); }
  // more ore seams across the wilds
  for (let k = 0; k < 5; k++) {
    const a = rng() * 6.28, r = N * (0.22 + rng() * 0.22), p = around(a, r);
    if (inb(p.x, p.y)) blob(p.x, p.y, 5 + ((rng() * 4) | 0), T.ORE);
  }
  clearDisc(cx, cy, 4.5);

  // old roads from the hall to each edge (cosmetic, and quicker going)
  const roadCost = (x, y) => {
    const t = terr[idx(x, y)];
    if (t === T.WATER || t === T.CRAG) return Infinity;
    return t === T.ROAD || t === T.BRIDGE ? 0.5 : t === T.GRASS ? 1 : 2.4;
  };
  const start = { x: C.x + 1, y: C.y + 3 };
  const edgeMid = EDGES.map(E => E.at(N, Math.floor(N / 2) + Math.round((rng() - 0.5) * N * 0.3)));
  for (const e of edgeMid) {
    const path = aStar(N, start.x, start.y, e.x, e.y, roadCost, 40000);
    for (const [x, y] of path) { const t = terr[idx(x, y)]; if (t !== T.BRIDGE && t !== T.WATER && t !== T.ORE) setT(x, y, T.ROAD); }
  }

  // connectivity: every edge reaches the hall on foot
  const pass = (x, y) => { const t = terr[idx(x, y)]; return t !== T.WATER && t !== T.CRAG; };
  const flood = () => {
    const seen = new Uint8Array(N * N), st = [idx(start.x, start.y)]; seen[st[0]] = 1;
    while (st.length) {
      const i = st.pop(), x = i % N, y = (i / N) | 0;
      for (let d = 0; d < 4; d++) {
        const nx = x + DIRS8[d][0], ny = y + DIRS8[d][1];
        if (!inb(nx, ny)) continue; const ni = idx(nx, ny);
        if (!seen[ni] && pass(nx, ny)) { seen[ni] = 1; st.push(ni); }
      }
    }
    return seen;
  };
  const carve = (ax, ay, bx, by) => {
    const n = Math.max(Math.abs(bx - ax), Math.abs(by - ay)) * 2 + 1;
    for (let s = 0; s <= n; s++) {
      const x = Math.round(lerp(ax, bx, s / n)), y = Math.round(lerp(ay, by, s / n));
      const t = terr[idx(x, y)];
      if (t === T.WATER) setT(x, y, T.BRIDGE); else if (t === T.CRAG) setT(x, y, T.HILL);
    }
  };
  // seal off pockets nobody can reach, so nothing is stranded in them
  const seen0 = flood();
  for (let i = 0; i < N * N; i++) if (!seen0[i] && pass(i % N, (i / N) | 0)) {
    const x = i % N, y = (i / N) | 0;
    if (dist(x, y, cx, cy) < N * 0.3) carve(start.x, start.y, x, y);
  }
  const seen = flood();

  // supply caches in the wilds
  const crates = [];
  let guard = 0;
  while (crates.length < Math.round(N * N / 260) && guard++ < 5000) {
    const x = 1 + Math.floor(rng() * (N - 2)), y = 1 + Math.floor(rng() * (N - 2));
    if (!seen[idx(x, y)] || dist(x, y, cx, cy) < 11) continue;
    const t = terr[idx(x, y)]; if (t === T.WATER || t === T.CRAG || t === T.BRIDGE) continue;
    if (crates.some(c => dist(c.x, c.y, x, y) < 6)) continue;
    const r = rng();
    crates.push({ x, y, kind: r < 0.35 ? 'wood' : r < 0.6 ? 'stone' : r < 0.8 ? 'iron' : 'coin' });
  }

  // nests: burrows that breed wandering dead until burned out
  const nests = [];
  guard = 0;
  while (nests.length < 4 && guard++ < 4000) {
    const a = rng() * 6.28, r = N * (0.3 + rng() * 0.15);
    const x = Math.round(cx + Math.cos(a) * r), y = Math.round(cy + Math.sin(a) * r);
    if (x < 2 || y < 2 || x > N - 4 || y > N - 4) continue;
    if (nests.some(n => dist(n.x, n.y, x, y) < N * 0.3)) continue;
    let ok = true;
    for (let yy = y; yy < y + 2; yy++) for (let xx = x; xx < x + 2; xx++) if (!seen[idx(xx, yy)]) ok = false;
    if (!ok) continue;
    clearDisc(x + 1, y + 1, 2.2, T.SWAMP);
    for (let yy = y; yy < y + 2; yy++) for (let xx = x; xx < x + 2; xx++) setT(xx, yy, T.GRASS);
    nests.push({ x, y });
  }

  // dormant packs scattered through the fog, thicker further out
  const packs = [];
  guard = 0;
  while (packs.length < Math.round(N * N / 170) && guard++ < 6000) {
    const x = 1 + Math.floor(rng() * (N - 2)), y = 1 + Math.floor(rng() * (N - 2));
    const d = dist(x, y, cx, cy);
    if (!seen[idx(x, y)] || d < 14) continue;
    if (packs.some(p => dist(p.x, p.y, x, y) < 5)) continue;
    packs.push({ x: x + 0.5, y: y + 0.5, n: 2 + Math.floor(rng() * 3 + (d / N) * 6) });
  }

  return { N, terr, hall: C, crates, nests, packs, biome, seed, reach: seen };
}

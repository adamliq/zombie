'use strict';
// ── isometric renderer: baked terrain, painted buildings and miniatures, fog, night ──
// The view is the one from Kilnblood: a 2:1 isometric projection with a baked terrain canvas,
// a free camera (pan, zoom, minimap), depth-sorted entities and a fog texture drawn through
// the same projection.
const PAD = 90; // headroom above the map for tall decorations

class Renderer {
  constructor(canvas, game) {
    this.cv = canvas; this.ctx = canvas.getContext('2d');
    this.g = game; this.N = game.N;
    this.OX = this.N * TW / 2;
    this.parts = []; this.texts = []; this.rings = []; this.flashes = [];
    this.cam = { x: 0, y: 0, z: 1 };
    this.shake = 0; this.t = 0; this.selected = new Set();
    this.settings = { shake: true, bars: 'damaged' };
    this.nightCv = document.createElement('canvas');
    this.bake();
  }
  setGame(game) { this.g = game; } // after a retry: same map, fresh state
  dispose() {
    for (const k of ['terrainCv', 'nightCv', 'fogTex', 'litTex']) { const c = this[k]; if (c) { c.width = 0; c.height = 0; this[k] = null; } }
    this.fogImg = null; this.litImg = null; this.disposed = true;
  }
  w2b(x, y) { return { x: (x - y) * TW / 2 + this.OX, y: (x + y) * TH / 2 + PAD }; }
  b2w(bx, by) { const u = (bx - this.OX) / (TW / 2), v = (by - PAD) / (TH / 2); return { x: (u + v) / 2, y: (v - u) / 2 }; }
  s2b(sx, sy) { const c = this.cam; return { x: (sx - this.cv.clientWidth / 2) / c.z + c.x, y: (sy - this.cv.clientHeight / 2) / c.z + c.y }; }
  s2w(sx, sy) { const b = this.s2b(sx, sy); return this.b2w(b.x, b.y); }
  w2s(x, y) { const b = this.w2b(x, y), c = this.cam; return { x: (b.x - c.x) * c.z + this.cv.clientWidth / 2, y: (b.y - c.y) * c.z + this.cv.clientHeight / 2 }; }
  centerOn(x, y) { const b = this.w2b(x, y); this.cam.x = b.x; this.cam.y = b.y; this.clampCam(); }
  clampCam() {
    const W = this.N * TW, H = this.N * TH + PAD;
    this.cam.x = clamp(this.cam.x, 0, W); this.cam.y = clamp(this.cam.y, PAD * 0.5, H);
    this.cam.z = clamp(this.cam.z, 0.4, 2.2);
  }
  diamond(ctx, x, y, w = 1, h = 1) {
    const a = this.w2b(x, y), b = this.w2b(x + w, y), c = this.w2b(x + w, y + h), d = this.w2b(x, y + h);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y); ctx.closePath();
  }
  inView(x, y, m = 3) { const v = this.vb; return x >= v.x0 - m && x <= v.x1 + m && y >= v.y0 - m && y <= v.y1 + m; }

  // ── frame ──────────────────────────────────────────────────
  frame(dt, ui) {
    if (this.disposed) return;
    const g = this.g, ctx = this.ctx, cv = this.cv, dpr = Math.min(document.body.classList.contains('touch') ? 1.5 : 2, window.devicePixelRatio || 1);
    this.t += dt;
    const W = cv.clientWidth, H = cv.clientHeight;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    this.ingest();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const sky = BIOMES[g.biome].sky, gr = ctx.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, sky[0]); gr.addColorStop(1, sky[1]);
    ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H);
    let sx = 0, sy = 0;
    if (this.shake > 0) { this.shake = Math.max(0, this.shake - dt * 2); sx = (Math.random() - 0.5) * this.shake * 10; sy = (Math.random() - 0.5) * this.shake * 10; }
    const z = this.cam.z;
    ctx.setTransform(z * dpr, 0, 0, z * dpr, (W / 2 - this.cam.x * z + sx) * dpr, (H / 2 - this.cam.y * z + sy) * dpr);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.terrainCv, 0, 0);
    const c0 = this.s2w(0, 0), c1 = this.s2w(W, 0), c2 = this.s2w(0, H), c3 = this.s2w(W, H);
    this.vb = { x0: Math.floor(Math.min(c0.x, c1.x, c2.x, c3.x)) - 2, x1: Math.ceil(Math.max(c0.x, c1.x, c2.x, c3.x)) + 2, y0: Math.floor(Math.min(c0.y, c1.y, c2.y, c3.y)) - 2, y1: Math.ceil(Math.max(c0.y, c1.y, c2.y, c3.y)) + 4 };
    this.drawWater(ctx);
    if (ui && (ui.placing && BUILDINGS[ui.placing])) this.drawLitZone(ctx);
    this.drawGroundMarks(ctx, ui);
    this.drawEntities(ctx, ui);
    this.drawProjectiles(ctx);
    this.drawParticles(ctx, dt);
    this.drawFog(ctx);
    this.drawOverlays(ctx, ui);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.drawNight(ctx, W, H, dpr);
    this.drawTexts(ctx, dt);
    this.drawEdgeWarnings(ctx, W, H);
    if (ui && ui.box) {
      const b = ui.box; ctx.strokeStyle = '#bff0f4'; ctx.lineWidth = 1; ctx.fillStyle = 'rgba(140,220,230,0.08)';
      ctx.fillRect(Math.min(b.x0, b.x1), Math.min(b.y0, b.y1), Math.abs(b.x1 - b.x0), Math.abs(b.y1 - b.y0));
      ctx.strokeRect(Math.min(b.x0, b.x1) + 0.5, Math.min(b.y0, b.y1) + 0.5, Math.abs(b.x1 - b.x0), Math.abs(b.y1 - b.y0));
    }
    if (ui && ui.steer && ui.selUnits.length) { // a fighter group being dragged toward a spot
      const us = ui.selUnits; let cx = 0, cy = 0; for (const u of us) { cx += u.x; cy += u.y; }
      const a0 = this.w2s(cx / us.length, cy / us.length), b = ui.steer, col = b.mode === 'amove' ? '#ff8a6a' : '#8ff0ff';
      const ang = Math.atan2(b.y - a0.y, b.x - a0.x);
      ctx.save(); ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 3; ctx.setLineDash([9, 7]); ctx.lineDashOffset = -this.t * 40;
      ctx.beginPath(); ctx.moveTo(a0.x, a0.y); ctx.lineTo(b.x - Math.cos(ang) * 14, b.y - Math.sin(ang) * 14); ctx.stroke(); ctx.setLineDash([]);
      ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x - Math.cos(ang - 0.45) * 18, b.y - Math.sin(ang - 0.45) * 18); ctx.lineTo(b.x - Math.cos(ang + 0.45) * 18, b.y - Math.sin(ang + 0.45) * 18); ctx.closePath(); ctx.fill();
      ctx.globalAlpha = 0.5; ctx.beginPath(); ctx.ellipse(b.x, b.y, 26, 13, 0, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    }
  }
  drawWater(ctx) {
    const N = this.N, vb = this.vb, t = this.t;
    ctx.lineWidth = 1.2;
    for (const i of this.waterTiles) {
      const x = i % N, y = (i / N) | 0;
      if (x < vb.x0 || x > vb.x1 || y < vb.y0 || y > vb.y1) continue;
      const p = this.w2b(x + 0.5, y + 0.5), ph = Math.sin(t * 1.3 + x * 0.7 + y * 0.4);
      ctx.strokeStyle = `rgba(220,240,255,${0.08 + 0.08 * ph})`;
      ctx.beginPath(); ctx.moveTo(p.x - 10 + ph * 4, p.y - 2); ctx.quadraticCurveTo(p.x + ph * 4, p.y - 5, p.x + 10 + ph * 4, p.y - 2); ctx.stroke();
    }
  }
  // build zone while placing: a texture of lit tiles drawn through the projection
  drawLitZone(ctx) {
    const g = this.g, N = this.N;
    if (!this.litTex) { this.litTex = document.createElement('canvas'); this.litTex.width = N; this.litTex.height = N; this.litImg = this.litTex.getContext('2d').createImageData(N, N); }
    const d = this.litImg.data;
    for (let i = 0; i < N * N; i++) { const o = i * 4, ok = g.lit[i] && TERRAIN[g.terr[i]].build && !g.bgrid[i]; d[o] = 120; d[o + 1] = 230; d[o + 2] = 240; d[o + 3] = g.lit[i] ? (ok ? 60 : 22) : 0; }
    this.litTex.getContext('2d').putImageData(this.litImg, 0, 0);
    ctx.save(); ctx.transform(TW / 2, TH / 2, -TW / 2, TH / 2, this.OX, PAD); ctx.imageSmoothingEnabled = false; ctx.drawImage(this.litTex, 0, 0); ctx.restore();
  }
  drawGroundMarks(ctx, ui) {
    const g = this.g, t = this.t;
    for (const c of g.crates) {
      if (c.taken || !g.explored[g.idx(c.x, c.y)] || !this.inView(c.x, c.y)) continue;
      const p = this.w2b(c.x + 0.5, c.y + 0.5), col = { wood: '#c89050', stone: '#b8b4a8', iron: '#9aa0b0', coin: '#ffd060' }[c.kind];
      ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(p.x, p.y + 2, 11, 5, 0, 0, 7); ctx.fill();
      const bx = (x, y, s) => {
        const hw = 8 * s, hd = 4 * s, h = 9 * s;
        ctx.strokeStyle = 'rgba(16,12,14,0.9)'; ctx.lineWidth = 0.9;
        ctx.fillStyle = '#5a3e26'; ctx.beginPath(); ctx.moveTo(x - hw, y); ctx.lineTo(x, y + hd); ctx.lineTo(x, y + hd - h); ctx.lineTo(x - hw, y - h); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#7a5634'; ctx.beginPath(); ctx.moveTo(x, y + hd); ctx.lineTo(x + hw, y); ctx.lineTo(x + hw, y - h); ctx.lineTo(x, y + hd - h); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#9a7048'; ctx.beginPath(); ctx.moveTo(x - hw, y - h); ctx.lineTo(x, y - hd - h); ctx.lineTo(x + hw, y - h); ctx.lineTo(x, y + hd - h); ctx.closePath(); ctx.fill(); ctx.stroke();
      };
      bx(p.x - 4, p.y, 1); bx(p.x + 6, p.y + 4, 0.8);
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(p.x - 4, p.y - 13 + Math.sin(t * 3 + c.x) * 1.5, 3, 0, 7); ctx.fill();
      const gl = ctx.createRadialGradient(p.x, p.y - 10, 1, p.x, p.y - 10, 22); gl.addColorStop(0, hexA('#ffe0a0', 0.25 + 0.1 * Math.sin(t * 3))); gl.addColorStop(1, hexA('#ffe0a0', 0));
      ctx.fillStyle = gl; ctx.fillRect(p.x - 22, p.y - 32, 44, 44);
    }
    // selection rings
    for (const id of this.selected) {
      const e = g.ents.get(id); if (!e) continue;
      ctx.strokeStyle = e.side === 0 ? '#8ff0ff' : '#ff8a6a'; ctx.lineWidth = 1.6;
      if (e.cls === 'unit') { const p = this.w2b(e.x, e.y), r = 12 * (defOf(e).big || 1); ctx.beginPath(); ctx.ellipse(p.x, p.y, r, r * 0.5, 0, 0, 7); ctx.stroke(); }
      else { this.diamond(ctx, e.x - 0.05, e.y - 0.05, e.w + 0.1, e.h + 0.1); ctx.stroke(); }
      // producers show their working radius
      if (e.cls === 'bld' && e.side === 0) { const d = BUILDINGS[e.kind]; const r = d.radius || (d.atk && g.bRange(e)); if (r) this.radiusRing(ctx, e.x + e.w / 2, e.y + e.h / 2, r + (d.radius ? e.w / 2 : 0), d.atk ? '#ff9a7a' : '#9ae6ef'); }
    }
    for (let k = this.rings.length - 1; k >= 0; k--) {
      const r = this.rings[k]; r.t += 1 / 60; if (r.t > 0.7) { this.rings.splice(k, 1); continue; }
      const p = this.w2b(r.x, r.y), s = 1 - r.t / 0.7;
      ctx.strokeStyle = hexA(r.c, s); ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(p.x, p.y, 16 * (1.4 - s * 0.6), 8 * (1.4 - s * 0.6), 0, 0, 7); ctx.stroke();
    }
    // barracks rally flag
    if (ui && ui.selBld && ui.selBld.rally) {
      const b = ui.selBld, p = this.w2b(b.rally.x, b.rally.y), o = this.w2b(b.x + b.w / 2, b.y + b.h);
      ctx.setLineDash([4, 4]); ctx.strokeStyle = 'rgba(160,240,250,0.6)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(o.x, o.y); ctx.lineTo(p.x, p.y); ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle = '#e0d0b0'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x, p.y - 24); ctx.stroke();
      ctx.fillStyle = COLORS.me.main; ctx.beginPath(); ctx.moveTo(p.x, p.y - 24); ctx.lineTo(p.x + 13, p.y - 20); ctx.lineTo(p.x, p.y - 15); ctx.fill();
    }
    // flares burning on the ground
    for (const f of g.flares) {
      const p = this.w2b(f.x, f.y), fl = 0.7 + 0.3 * Math.random();
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const gl = ctx.createRadialGradient(p.x, p.y - 4, 0, p.x, p.y - 4, 50); gl.addColorStop(0, `rgba(255,90,60,${0.7 * fl})`); gl.addColorStop(1, 'rgba(255,60,40,0)');
      ctx.fillStyle = gl; ctx.beginPath(); ctx.ellipse(p.x, p.y, 60, 30, 0, 0, 7); ctx.fill(); ctx.restore();
      ctx.fillStyle = '#fff0e0'; ctx.fillRect(p.x - 1.5, p.y - 6, 3, 6);
      if (Math.random() < 0.5) this.parts.push({ x: p.x, y: p.y - 6, vx: (Math.random() - 0.5) * 20, vy: -30 - Math.random() * 20, life: 0.6, max: 0.6, c: '#ff8a5a', r: 1.6, glow: true });
    }
  }
  radiusRing(ctx, x, y, r, c) {
    const p = this.w2b(x, y);
    ctx.save(); ctx.strokeStyle = hexA(c, 0.55); ctx.lineWidth = 1.4; ctx.setLineDash([6, 5]); ctx.lineDashOffset = -this.t * 8;
    ctx.beginPath(); ctx.ellipse(p.x, p.y, r * TW / 2 * 1.414, r * TH / 2 * 1.414, 0, 0, 7); ctx.stroke(); ctx.restore();
  }
  drawEntities(ctx, ui) {
    const g = this.g, list = [];
    for (const b of g.blds) if (this.inView(b.x, b.y, 4) && g.visible(b)) list.push({ d: b.x + b.y + b.w + b.h - (b.w === 1 ? 1 : 1.5), e: b });
    for (const u of g.units) if (this.inView(u.x, u.y) && g.visible(u)) list.push({ d: u.x + u.y + (u.flier ? 1.5 : 0), e: u });
    list.sort((a, b) => a.d - b.d);
    for (const { e } of list) e.cls === 'unit' ? this.drawUnit(ctx, e) : this.drawBuilding(ctx, e);
    for (const { e } of list) this.drawBars(ctx, e, ui);
  }
  drawBuilding(ctx, b) {
    const c = this.w2b(b.x + b.w / 2, b.y + b.h / 2);
    ctx.save();
    if (b.kind !== 'spikes') { this.diamond(ctx, b.x - 0.02, b.y - 0.02, b.w + 0.04, b.h + 0.04); ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.fill(); }
    if (b.built < 1) {
      // rising out of a staked-out plot, behind scaffolding
      this.diamond(ctx, b.x + 0.05, b.y + 0.05, b.w - 0.1, b.h - 0.1); ctx.fillStyle = 'rgba(110,80,50,0.5)'; ctx.fill();
      ctx.strokeStyle = 'rgba(230,210,170,0.7)'; ctx.setLineDash([4, 3]); ctx.lineWidth = 1; ctx.stroke(); ctx.setLineDash([]);
      const top = c.y + 20 - (b.w * 34 + 30) * b.built;
      ctx.save(); ctx.beginPath(); ctx.rect(c.x - 200, top, 400, 400); ctx.clip();
      ctx.globalAlpha = 0.85; this.drawBld(ctx, b, c, this.t); ctx.restore();
      ctx.strokeStyle = '#8a6a44'; ctx.lineWidth = 1.6;
      if (b.w > 1) for (const [dx, dy] of [[0, 0], [b.w, 0], [b.w, b.h], [0, b.h]]) { const p = this.w2b(b.x + dx, b.y + dy); ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x, p.y - 12 - (b.w * 34) * b.built); ctx.stroke(); }
    } else {
      this.drawBld(ctx, b, c, this.t);
      if (b.up && b.w > 1) { ctx.strokeStyle = '#8a6a44'; ctx.lineWidth = 1.6; for (const [dx, dy] of [[0, b.h], [b.w, b.h], [b.w, 0]]) { const p = this.w2b(b.x + dx, b.y + dy); ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x, p.y - 16 - b.w * 22); ctx.stroke(); } const l = this.w2b(b.x, b.y + b.h), r = this.w2b(b.x + b.w, b.y + b.h), q = this.w2b(b.x + b.w, b.y); for (const z of [10, 10 + b.w * 11]) { ctx.beginPath(); ctx.moveTo(l.x, l.y - z); ctx.lineTo(r.x, r.y - z); ctx.lineTo(q.x, q.y - z); ctx.stroke(); } }
    }
    if (b.hitFlash > 0) { ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `rgba(255,200,180,${b.hitFlash * 2.5})`; ctx.beginPath(); ctx.ellipse(c.x, c.y - 16, 16 * b.w, 12 * b.w, 0, 0, 7); ctx.fill(); }
    ctx.restore();
  }
  drawUnit(ctx, u) {
    const p = this.w2b(u.x, u.y), big = defOf(u).big || 1;
    const bob = u.moving ? Math.abs(Math.sin(u.anim * 2)) * 1.5 : 0;
    const fly = u.flier ? 26 + Math.sin(this.t * 3 + u.id) * 3 : 0;
    ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.beginPath(); ctx.ellipse(p.x, p.y + 1, 9 * big * (u.flier ? 0.8 : 1), 4 * big, 0, 0, 7); ctx.fill();
    ctx.save();
    ctx.translate(p.x + (u.lunge > 0 ? (u.face || 1) * 2.5 : 0), p.y - bob - fly);
    ctx.scale(1.18 * big, 1.18 * big);
    this.sprite(ctx, u);
    if (u.hitFlash > 0) { ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `rgba(255,180,160,${u.hitFlash * 3})`; ctx.beginPath(); ctx.ellipse(0, -14, 9, 14, 0, 0, 7); ctx.fill(); }
    ctx.restore();
  }
  drawBars(ctx, e, ui) {
    const sel = this.selected.has(e.id), hov = ui && ui.hoverId === e.id;
    if (e.cls === 'unit') {
      const p = this.w2b(e.x, e.y), big = defOf(e).big || 1, lift = e.flier ? 28 : 0, h = 32 * big;
      const show = sel || hov || (e.hp < e.maxhp && this.settings.bars !== 'selected' && (!e.z || defOf(e).boss || e.hp < e.maxhp * 0.98));
      if (show && (!e.z || e.hp < e.maxhp || sel || hov)) this.bar(ctx, p.x, p.y - lift - h - 8, 24 * Math.min(2, big), e.hp / e.maxhp, e.side);
      if (!e.z && e.rank) { // rank chevrons over the head
        const cx = p.x, cy = p.y - lift - h - (show ? 14 : 8);
        for (let k = 0; k < e.rank; k++) { const yy = cy - k * 4; ctx.beginPath(); ctx.moveTo(cx - 5, yy); ctx.lineTo(cx, yy - 3.5); ctx.lineTo(cx + 5, yy); ctx.strokeStyle = 'rgba(20,14,10,0.9)'; ctx.lineWidth = 3.4; ctx.stroke(); ctx.strokeStyle = '#f0c050'; ctx.lineWidth = 1.8; ctx.stroke(); }
      }
      if (e.z && e.state === 'idle' && hov) { ctx.fillStyle = '#c8dca0'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('z', p.x + 8, p.y - h - 6 + Math.sin(this.t * 2) * 2); ctx.textAlign = 'start'; }
    } else {
      const c = this.w2b(e.x + e.w / 2, e.y + e.h / 2), top = c.y - (e.kind === 'hall' ? 150 : e.w === 1 ? 44 : e.w * 34 + 10);
      if (e.hp < e.maxhp || sel || hov) this.bar(ctx, c.x, top, e.w === 1 ? 22 : 18 + e.w * 14, e.hp / e.maxhp, e.side);
      if (e.built < 1) { ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(c.x - 20, top + 6, 40, 4); ctx.fillStyle = '#e8d8a8'; ctx.fillRect(c.x - 20, top + 6, 40 * e.built, 4); }
      if (e.infect > 0.02) {
        const w = 44; ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillRect(c.x - w / 2 - 1, top - 9, w + 2, 6);
        ctx.fillStyle = e.infect > 0.6 && Math.sin(this.t * 12) > 0 ? '#e0ff7a' : '#9adc4a'; ctx.fillRect(c.x - w / 2, top - 8, w * e.infect, 4);
        ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#d8ff9a'; ctx.fillText('infection', c.x, top - 12); ctx.textAlign = 'start';
      }
      if (e.up) { ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(c.x - 20, top + 6, 40, 4); ctx.fillStyle = '#f0c050'; ctx.fillRect(c.x - 20, top + 6, 40 * e.up.t / e.up.total, 4); }
      if (e.lv && e.side === 0 && e.w > 1) for (let k = 0; k < e.lv; k++) { const px = c.x - (e.lv - 1) * 4 + k * 8, py = top - 6; ctx.fillStyle = '#f0c050'; ctx.strokeStyle = 'rgba(20,14,10,0.9)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(px, py - 3.5); ctx.lineTo(px + 3, py); ctx.lineTo(px, py + 3.5); ctx.lineTo(px - 3, py); ctx.closePath(); ctx.fill(); ctx.stroke(); }
      if (e.queue && e.queue.length) { const q = e.queue[0]; ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(c.x - 20, top + 6, 40, 4); ctx.fillStyle = '#8ff0ff'; ctx.fillRect(c.x - 20, top + 6, 40 * q.t / q.total, 4); }
      if (e.side === 0 && BUILDINGS[e.kind].workers && this.g.econ.eff < 0.999 && e.built >= 1) {
        ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#ffb07a'; ctx.fillText('⚠', c.x + 24, top + 2); ctx.textAlign = 'start';
      }
    }
  }
  bar(ctx, x, y, w, f, side) {
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(x - w / 2 - 1, y - 1, w + 2, 5);
    ctx.fillStyle = f > 0.6 ? '#6fdc5a' : f > 0.3 ? '#f2c84a' : '#ee4a3a'; ctx.fillRect(x - w / 2, y, w * clamp(f, 0, 1), 3);
    ctx.fillStyle = side === 0 ? COLORS.me.main : COLORS.dead.main; ctx.fillRect(x - w / 2 - 1, y - 1, 2, 5);
  }

  // ── projectiles & effects ──────────────────────────────────
  drawProjectiles(ctx) {
    const g = this.g;
    for (const p of g.projs) {
      if (!g.vis[g.idx(clamp(p.x | 0, 0, this.N - 1), clamp(p.y | 0, 0, this.N - 1))]) continue;
      const a = this.w2b(p.x, p.y);
      const total = Math.max(0.01, dist(p.sx, p.sy, p.tx, p.ty)), prog = clamp(1 - dist(p.x, p.y, p.tx, p.ty) / total, 0, 1);
      const h0 = p.high ? 40 : 16, h = lerp(h0, 12, prog) + (p.kind === 'bile' || p.kind === 'arrow' ? Math.sin(prog * Math.PI) * total * 4 : 0);
      const y = a.y - h, b = this.w2b(p.tx, p.ty), ang = Math.atan2(b.y - 12 - y, b.x - a.x);
      if (p.kind === 'arrow' || p.kind === 'bolt') {
        const L = p.kind === 'bolt' ? 12 : 7;
        ctx.strokeStyle = p.kind === 'bolt' ? '#3a3a3a' : p.fire ? '#ffb050' : '#e8dcc0'; ctx.lineWidth = p.kind === 'bolt' ? 2.4 : 1.4;
        if (p.fire) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,150,60,0.55)'; ctx.beginPath(); ctx.arc(a.x, y, 4.5, 0, 7); ctx.fill(); ctx.restore(); if (Math.random() < 0.4) this.parts.push({ x: a.x, y, vx: 0, vy: -8, life: 0.35, max: 0.35, c: '#ffa040', r: 1.4 }); }
        ctx.beginPath(); ctx.moveTo(a.x - Math.cos(ang) * L, y - Math.sin(ang) * L); ctx.lineTo(a.x + Math.cos(ang) * 3, y + Math.sin(ang) * 3); ctx.stroke();
      } else if (p.kind === 'shot') {
        ctx.strokeStyle = 'rgba(255,230,160,0.9)'; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(a.x - Math.cos(ang) * 14, y - Math.sin(ang) * 14); ctx.lineTo(a.x, y); ctx.stroke();
      } else {
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        const gl = ctx.createRadialGradient(a.x, y, 0, a.x, y, 8); gl.addColorStop(0, 'rgba(190,240,90,1)'); gl.addColorStop(1, 'rgba(150,220,60,0)');
        ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(a.x, y, 8, 0, 7); ctx.fill(); ctx.restore();
        if (Math.random() < 0.5) this.parts.push({ x: a.x, y, vx: 0, vy: 10, life: 0.4, max: 0.4, c: '#a6d04a', r: 1.6 });
      }
    }
  }
  ingest() {
    const g = this.g;
    if (g.fx.length > 400) g.fx.splice(0, g.fx.length - 400);
    for (const f of g.fx) {
      const vis = g.vis[g.idx(clamp(f.x | 0, 0, this.N - 1), clamp(f.y | 0, 0, this.N - 1))];
      if (!vis && f.t !== 'text') continue;
      const p = this.w2b(f.x, f.y);
      switch (f.t) {
        case 'text': this.texts.push({ wx: f.x, wy: f.y, s: f.s, c: f.c, t: 0 }); break;
        case 'hit': for (let n = 0; n < (f.wood ? 4 : 5); n++) this.parts.push({ x: p.x + (Math.random() - 0.5) * 6, y: p.y - 14, vx: (Math.random() - 0.5) * 70, vy: -Math.random() * 60, life: 0.35, max: 0.35, c: f.wood ? '#a07a50' : f.z ? '#c83030' : '#5a6a3a', r: 1.6, grav: 200 }); break;
        case 'muzzle': this.flashes.push({ x: f.x, y: f.y, t: 0.08 }); break;
        case 'splash': for (let n = 0; n < 8; n++) this.parts.push({ x: p.x, y: p.y - 12, vx: (Math.random() - 0.5) * 60, vy: -Math.random() * 40, life: 0.5, max: 0.5, c: '#b0e050', r: 1.8, grav: 160, glow: true }); break;
        case 'death': {
          const c = f.z ? (f.kind === 'bloater' ? '#a6c04a' : '#5a6a3a') : '#a02020';
          for (let n = 0; n < 12; n++) this.parts.push({ x: p.x + (Math.random() - 0.5) * 10, y: p.y - 10, vx: (Math.random() - 0.5) * 60, vy: -Math.random() * 60, life: 0.7, max: 0.7, c, r: 2.2, grav: 180 });
          this.parts.push({ x: p.x, y: p.y + 1, vx: 0, vy: 0, life: 6, max: 6, c: f.z ? 'rgba(50,60,30,0.5)' : 'rgba(110,20,20,0.5)', r: 7, stain: true });
          break;
        }
        case 'rise': for (let n = 0; n < 14; n++) this.parts.push({ x: p.x + (Math.random() - 0.5) * 14, y: p.y, vx: 0, vy: -30 - Math.random() * 20, life: 0.9, max: 0.9, c: '#9adc4a', r: 1.8, glow: true }); break;
        case 'dust': case 'done': for (let n = 0; n < (f.small ? 8 : 22); n++) { const a = Math.random() * 6.28, r = Math.random() * (f.small ? 14 : 40); this.parts.push({ x: p.x + Math.cos(a) * r, y: p.y + Math.sin(a) * r * 0.5, vx: Math.cos(a) * 10, vy: -12, life: 1, max: 1, c: f.t === 'done' ? 'rgba(230,220,190,0.5)' : 'rgba(150,120,90,0.5)', r: f.small ? 4 : 7, smoke: true }); } break;
        case 'collapse': {
          const n = f.small ? 14 : 44;
          for (let k = 0; k < n; k++) this.parts.push({ x: p.x + (Math.random() - 0.5) * (f.small ? 20 : 60), y: p.y - Math.random() * 30, vx: (Math.random() - 0.5) * 110, vy: -Math.random() * 110, life: 1.2, max: 1.2, c: k % 3 ? '#6a5a4a' : '#a07a50', r: 2.6, grav: 200 });
          for (let k = 0; k < (f.small ? 3 : 10); k++) this.parts.push({ x: p.x + (Math.random() - 0.5) * 50, y: p.y - 10, vx: (Math.random() - 0.5) * 20, vy: -15, life: 2.6, max: 2.6, c: 'rgba(80,74,70,0.5)', r: 12, smoke: true });
          if (this.settings.shake && !f.small) this.shake = f.kind === 'hall' ? 2 : 0.8;
          break;
        }
        case 'blast': for (let k = 0; k < (f.small ? 10 : 36); k++) { const a = Math.random() * 6.28, s = Math.random() * (f.small ? 50 : 120); this.parts.push({ x: p.x, y: p.y - 6, vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.5 - 30, life: 0.6, max: 0.6, c: f.c || '#ffb24a', r: f.small ? 2 : 3.4, glow: true }); } if (!f.small && this.settings.shake) this.shake = Math.max(this.shake, 0.5); break;
        case 'flare': this.parts.push({ ring: true, x: p.x, y: p.y, life: 1.2, max: 1.2, c: '#ff6a4a', r: 120 }); break;
      }
    }
    g.fx.length = 0;
  }
  drawParticles(ctx, dt) {
    const ps = this.parts;
    for (let k = ps.length - 1; k >= 0; k--) {
      const p = ps[k];
      p.life -= dt; if (p.life <= 0) { ps.splice(k, 1); continue; }
      const f = p.life / p.max;
      if (p.ring) { ctx.strokeStyle = hexA(p.c, f); ctx.lineWidth = 2.5; const s = 1.2 - f; ctx.beginPath(); ctx.ellipse(p.x, p.y, p.r * s, p.r * s * 0.5, 0, 0, 7); ctx.stroke(); continue; }
      if (p.stain) { ctx.globalAlpha = Math.min(1, f * 3); ctx.fillStyle = p.c; ctx.beginPath(); ctx.ellipse(p.x, p.y, p.r, p.r * 0.45, 0, 0, 7); ctx.fill(); ctx.globalAlpha = 1; continue; }
      p.vy += (p.grav || 0) * dt; p.x += (p.vx || 0) * dt; p.y += (p.vy || 0) * dt;
      if (p.glow) ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = p.smoke ? f * 0.8 : Math.min(1, f * 1.5);
      ctx.fillStyle = p.c;
      const r = p.smoke ? p.r * (2 - f) : p.r;
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 7); ctx.fill();
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }
    if (ps.length > 1600) ps.splice(0, ps.length - 1600);
  }
  drawTexts(ctx, dt) {
    ctx.font = '700 13px "Barlow Condensed", sans-serif'; ctx.textAlign = 'center';
    for (let k = this.texts.length - 1; k >= 0; k--) {
      const t = this.texts[k]; t.t += dt; if (t.t > 1.6) { this.texts.splice(k, 1); continue; }
      const s = this.w2s(t.wx, t.wy);
      ctx.globalAlpha = 1 - t.t / 1.6; ctx.fillStyle = '#000'; ctx.fillText(t.s, s.x + 1, s.y - 40 - t.t * 22 + 1);
      ctx.fillStyle = t.c; ctx.fillText(t.s, s.x, s.y - 40 - t.t * 22);
    }
    ctx.globalAlpha = 1; ctx.textAlign = 'start';
  }
  fogTexture() {
    const g = this.g, N = this.N;
    if (!this.fogTex) { this.fogTex = document.createElement('canvas'); this.fogTex.width = N; this.fogTex.height = N; this.fogImg = this.fogTex.getContext('2d').createImageData(N, N); }
    const d = this.fogImg.data;
    for (let i = 0; i < N * N; i++) { const o = i * 4; d[o] = 6; d[o + 1] = 10; d[o + 2] = 12; d[o + 3] = g.vis[i] ? 0 : g.explored[i] ? 130 : 250; }
    this.fogTex.getContext('2d').putImageData(this.fogImg, 0, 0);
    return this.fogTex;
  }
  drawFog(ctx) {
    const tex = this.fogTexture();
    ctx.save(); ctx.transform(TW / 2, TH / 2, -TW / 2, TH / 2, this.OX, PAD); ctx.imageSmoothingEnabled = true; ctx.drawImage(tex, 0, 0); ctx.restore();
  }
  // night: a dark wash with soft holes cut by every lamp, window, torch and muzzle flash
  drawNight(ctx, W, H, dpr) {
    const g = this.g, n = g.dark; if (n < 0.02) return;
    const S = 0.5, cv = this.nightCv, w = Math.ceil(W * S), h = Math.ceil(H * S);
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    const c = cv.getContext('2d'), z = this.cam.z * S;
    c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, w, h);
    c.fillStyle = `rgba(6,10,28,${0.6 * n})`; c.fillRect(0, 0, w, h);
    c.globalCompositeOperation = 'destination-out';
    const hole = (x, y, r, a = 1) => {
      const s = this.w2s(x, y), px = s.x * S, py = s.y * S, R = r * TW / 2 * 1.414 * z;
      if (px < -R || py < -R || px > w + R || py > h + R) return;
      c.save(); c.translate(px, py); c.scale(1, 0.55);
      const gr = c.createRadialGradient(0, 0, 0, 0, 0, R); gr.addColorStop(0, `rgba(0,0,0,${a})`); gr.addColorStop(0.55, `rgba(0,0,0,${a * 0.7})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = gr; c.beginPath(); c.arc(0, 0, R, 0, 7); c.fill(); c.restore();
    };
    for (const b of g.blds) {
      if (b.side !== 0) continue;
      const r = g.lightRadius(b);
      if (r) hole(b.x + b.w / 2, b.y + b.h / 2, b.kind === 'hall' ? r * 0.75 : r * 0.7, 0.95);
      else if (b.kind === 'shack' || b.kind === 'barracks' || b.kind === 'mine') hole(b.x + b.w / 2, b.y + b.h / 2, 1.8, 0.6);
    }
    for (const u of g.units) if (!u.z) hole(u.x, u.y, 2.6, 0.6);
    for (const f of g.flares) hole(f.x, f.y, FLARE.light, 1);
    for (let k = this.flashes.length - 1; k >= 0; k--) { const f = this.flashes[k]; f.t -= 1 / 60; if (f.t <= 0) { this.flashes.splice(k, 1); continue; } hole(f.x, f.y, 1.6, 0.8); }
    ctx.drawImage(cv, 0, 0, W, H);
    // a cold vignette
    const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, `rgba(0,4,16,${0.45 * n})`);
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  }
  // red glow on the screen edge facing where the horde comes from
  drawEdgeWarnings(ctx, W, H) {
    const g = this.g, h = g.phase === 'night' ? g.horde : g.nextHorde;
    if (!h || (g.phase === 'night' && !(h.queue && h.queue.length))) return;
    const a = 0.25 + 0.2 * Math.sin(this.t * 4);
    for (const e of h.edges) {
      const mid = EDGES[e].at(this.N, this.N / 2), s = this.w2s(mid.x, mid.y), cx = W / 2, cy = H / 2;
      const ang = Math.atan2(s.y - cy, s.x - cx);
      const ex = cx + Math.cos(ang) * W * 0.46, ey = cy + Math.sin(ang) * H * 0.4;
      const gr = ctx.createRadialGradient(ex, ey, 0, ex, ey, 160); gr.addColorStop(0, `rgba(220,40,30,${a})`); gr.addColorStop(1, 'rgba(220,40,30,0)');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(ex, ey, 160, 0, 7); ctx.fill();
      ctx.save(); ctx.translate(ex, ey); ctx.rotate(ang);
      ctx.fillStyle = `rgba(255,120,100,${0.6 + a})`; ctx.beginPath(); ctx.moveTo(18, 0); ctx.lineTo(-6, -12); ctx.lineTo(-2, 0); ctx.lineTo(-6, 12); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }
  drawOverlays(ctx, ui) {
    if (!ui) return;
    const w = ui.mouseW; if (!w) return;
    if (ui.placing === 'flare') {
      const p = this.w2b(w.x, w.y);
      ctx.fillStyle = 'rgba(255,90,60,0.08)'; ctx.strokeStyle = 'rgba(255,120,90,0.8)'; ctx.lineWidth = 2; ctx.setLineDash([8, 6]);
      ctx.beginPath(); ctx.ellipse(p.x, p.y, this.g.flareStat('radius') * TW / 2 * 1.414, this.g.flareStat('radius') * TH / 2 * 1.414, 0, 0, 7); ctx.fill(); ctx.stroke(); ctx.setLineDash([]);
      return;
    }
    if (ui.placing === 'amove' || ui.placing === 'rally') {
      const p = this.w2b(w.x, w.y);
      ctx.strokeStyle = ui.placing === 'amove' ? '#ff8a6a' : '#8ff0ff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(p.x, p.y, 14, 7, 0, 0, 7); ctx.stroke();
      return;
    }
    const kind = ui.placing; if (!BUILDINGS[kind]) return;
    const d = BUILDINGS[kind], tiles = ui.ghostTiles || [];
    ctx.save();
    for (const tl of tiles) {
      const err = this.g.placeError(kind, tl.x, tl.y);
      this.diamond(ctx, tl.x, tl.y, d.w, d.h);
      ctx.fillStyle = err ? 'rgba(255,70,60,0.35)' : 'rgba(120,240,200,0.3)'; ctx.fill();
      ctx.strokeStyle = err ? '#ff6a5a' : '#9affd8'; ctx.lineWidth = 1.5; ctx.stroke();
      const fake = { kind, x: tl.x, y: tl.y, w: d.w, h: d.h, built: 1, side: 0, id: 0, queue: [], infect: 0, face: 1, cd: 0 };
      ctx.globalAlpha = err ? 0.35 : 0.6; this.drawBld(ctx, fake, this.w2b(tl.x + d.w / 2, tl.y + d.h / 2), this.t); ctx.globalAlpha = 1;
    }
    if (tiles.length === 1) {
      const tl = tiles[0], r = d.radius || (d.atk && d.atk.range) || d.light;
      if (r) this.radiusRing(ctx, tl.x + d.w / 2, tl.y + d.h / 2, r + (d.radius ? d.w / 2 : 0), d.atk ? '#ff9a7a' : d.light ? '#ffd88a' : '#9ae6ef');
    }
    ctx.restore();
  }
  ping(x, y, c = '#8ff0ff') { this.rings.push({ x, y, c, t: 0 }); }

  // ── minimap ─────────────────────────────────────────────────
  drawMinimap(mc, w, h) {
    if (this.disposed) return;
    const g = this.g, s = this.miniScale * (w / this.miniBase.width);
    mc.setTransform(1, 0, 0, 1, 0, 0);
    mc.clearRect(0, 0, w, h);
    mc.drawImage(this.miniBase, 0, 0, w, h);
    const tb = (x, y) => { const b = this.w2b(x, y); return { x: b.x * s, y: (b.y - PAD) * s }; };
    if (this.fogTex) { mc.save(); mc.transform(TW / 2 * s, TH / 2 * s, -TW / 2 * s, TH / 2 * s, this.OX * s, 0); mc.imageSmoothingEnabled = true; mc.drawImage(this.fogTex, 0, 0); mc.restore(); }
    if (g.dark > 0.05) { mc.fillStyle = `rgba(6,10,28,${0.35 * g.dark})`; mc.fillRect(0, 0, w, h); }
    for (const c of g.crates) if (!c.taken && g.explored[g.idx(c.x, c.y)]) { const p = tb(c.x + 0.5, c.y + 0.5); mc.fillStyle = '#ffd060'; mc.fillRect(p.x - 1.5, p.y - 1.5, 3, 3); }
    for (const b of g.blds) {
      if (!g.visible(b)) continue;
      const p = tb(b.x + b.w / 2, b.y + b.h / 2), sz = b.w === 1 ? 1.6 : b.w + 1;
      mc.fillStyle = b.side === 0 ? (BUILDINGS[b.kind].wall ? '#b8c0c0' : COLORS.me.main) : '#7aa040';
      mc.fillRect(p.x - sz, p.y - sz * 0.6, sz * 2, sz * 1.2);
    }
    for (const u of g.units) {
      if (!g.visible(u)) continue;
      const p = tb(u.x, u.y);
      mc.fillStyle = u.z ? (defOf(u).boss ? '#ff4030' : '#c8e060') : this.selected.has(u.id) ? '#ffffff' : COLORS.me.light;
      const r = u.z && defOf(u).boss ? 3 : 1.1; mc.fillRect(p.x - r, p.y - r, r * 2 + 0.2, r * 2 + 0.2);
    }
    // where the next horde comes from
    const hd = g.phase === 'night' ? g.horde : g.nextHorde;
    if (hd) for (const e of hd.edges) {
      const N = this.N, a = EDGES[e].at(N, 0), b = EDGES[e].at(N, N - 1), pa = tb(a.x + 0.5, a.y + 0.5), pb = tb(b.x + 0.5, b.y + 0.5);
      mc.strokeStyle = `rgba(255,60,40,${0.6 + 0.4 * Math.sin(this.t * 5)})`; mc.lineWidth = 3; mc.beginPath(); mc.moveTo(pa.x, pa.y); mc.lineTo(pb.x, pb.y); mc.stroke();
    }
    const W = this.cv.clientWidth, H = this.cv.clientHeight;
    const corners = [[0, 0], [W, 0], [W, H], [0, H]].map(([x, y]) => { const b = this.s2b(x, y); return { x: b.x * s, y: (b.y - PAD) * s }; });
    mc.strokeStyle = 'rgba(230,250,255,0.9)'; mc.lineWidth = 1;
    mc.beginPath(); corners.forEach((c, k) => k ? mc.lineTo(c.x, c.y) : mc.moveTo(c.x, c.y)); mc.closePath(); mc.stroke();
    if (this.miniPings) for (let k = this.miniPings.length - 1; k >= 0; k--) {
      const pg = this.miniPings[k]; pg.t += 1 / 60; if (pg.t > 2) { this.miniPings.splice(k, 1); continue; }
      const p = tb(pg.x, pg.y); mc.strokeStyle = `rgba(255,80,80,${1 - pg.t / 2})`; mc.lineWidth = 1.5; mc.beginPath(); mc.arc(p.x, p.y, 3 + (pg.t % 0.7) * 14, 0, 7); mc.stroke();
    }
  }
  miniToWorld(mx, my, w) { const s = this.miniScale * (w / this.miniBase.width); return this.b2w(mx / s, my / s + PAD); }
}
function rgbToHex(c) {
  if (c[0] === '#') return c;
  const m = c.match(/\d+(\.\d+)?/g); if (!m) return '#ffffff';
  return '#' + m.slice(0, 3).map(v => Math.round(+v).toString(16).padStart(2, '0')).join('');
}

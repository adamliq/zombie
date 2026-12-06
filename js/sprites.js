'use strict';
// ── miniatures: survivors and the dead, inked and two-tone like the terrain ──
// Feet at (0,0), facing +x, up is negative y. Drawn in code; animated by walk phase and strike lunge.
Renderer.prototype.sprite = function (ctx, u) {
  const t = this.t || 0, a = u.anim || 0;
  const step = u.moving ? Math.sin(a * 2) : 0;
  const sw = clamp((u.lunge || 0) / 0.18, 0, 1);
  const br = u.moving ? 0 : Math.sin(t * 2.2 + (u.id || 0)) * 0.45;
  const INK = 'rgba(16,12,14,0.9)';
  const me = COLORS.me;
  ctx.save(); ctx.scale(u.face || 1, 1);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const poly = (pts, fill, ink = INK, lw = 0.9) => {
    ctx.beginPath(); ctx.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (ink) { ctx.strokeStyle = ink; ctx.lineWidth = lw; ctx.stroke(); }
  };
  const ell = (x, y, rx, ry, fill, ink = INK, rot = 0, lw = 0.9) => {
    ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot, 0, 7);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (ink) { ctx.strokeStyle = ink; ctx.lineWidth = lw; ctx.stroke(); }
  };
  const line = (pts, c, lw) => { ctx.beginPath(); ctx.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]); ctx.strokeStyle = c; ctx.lineWidth = lw; ctx.stroke(); };
  const inked = (pts, c, lw) => { line(pts, INK, lw + 1.4); line(pts, c, lw); };
  const glow = (x, y, r, c0) => { ctx.save(); ctx.globalCompositeOperation = 'lighter'; const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, c0); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.restore(); };
  const legs = (c, boot, h = 9, w = 3.4, gap = 0.6, drag = 0) => {
    for (const s of [-1, 1]) {
      const ph = step * s, fx = s * (w / 2 + gap) - w / 2 + ph * 2.2 - (s > 0 ? drag : 0), lift = Math.max(0, -ph) * 1.6;
      poly([s * (w / 2 + gap) - w / 2, -h, s * (w / 2 + gap) + w / 2, -h, fx + w, -lift - 2.2, fx, -lift - 2.2], c);
      poly([fx - 0.4, -lift - 2.6, fx + w + 1.4, -lift - 2.6, fx + w + 2, -lift, fx - 0.4, -lift], boot);
    }
  };
  const at = (x, y, ang, fn) => { ctx.save(); ctx.translate(x, y); ctx.rotate(ang); fn(); ctx.restore(); };
  const head = (y, r, c, cd) => { ell(0, y, r, r * 1.05, c); ctx.fillStyle = cd; ctx.beginPath(); ctx.ellipse(-r * 0.35, y + r * 0.2, r * 0.55, r * 0.75, 0, 0, 7); ctx.fill(); };
  const coat = (y0, y1, w0, w1, c) => {
    poly([-w0, y0, w0, y0, w1, y1, -w1, y1], c);
    ctx.fillStyle = shade(c, -0.3); ctx.beginPath(); ctx.moveTo(-w0, y0); ctx.lineTo(-w0 * 0.15, y0); ctx.lineTo(-w1 * 0.3, y1); ctx.lineTo(-w1, y1); ctx.closePath(); ctx.fill();
  };

  if (!u.z) {
    const skin = '#dcb08a', skinD = '#b08462';
    if (u.kind === 'warden') {
      legs('#4a4a52', '#2a2220', 9);
      // back arm holding the shield strap
      coat(-21, -8, 5, 6.2, '#8a8e96');
      poly([-4.6, -20, 4.6, -20, 5.4, -9, -5.4, -9], me.main); poly([-1.2, -20, 1.2, -20, 1.4, -9, -1.4, -9], me.light, null);
      line([-5.4, -10, 5.4, -10], '#4a3420', 1.6);
      head(-25, 4, skin, skinD); ctx.fillStyle = '#20141a'; ctx.fillRect(1.6, -26, 1.1, 1.3);
      // kettle helm
      poly([-6.4, -26.4, 6.4, -26.4, 5, -27.8, 3.4, -31, -3.4, -31, -5, -27.8], '#9aa0a8'); line([-6.4, -26.4, 6.4, -26.4], '#c8ccd2', 0.9);
      // spear: thrusts forward on a strike
      const th = sw * 6;
      inked([-8 + th, -14, 16 + th, -19], '#7a5230', 1.6);
      poly([16 + th, -21.4, 22 + th, -19.6, 16 + th, -17.2], '#d8dce2');
      ell(5 + th * 0.4, -15, 1.8, 1.8, skin);
      // round shield on the near side
      ell(3, -15, 6.2, 7.4, me.dark); ell(3, -15, 4.4, 5.4, me.main, null); ell(3, -15, 1.6, 1.8, '#c8b070');
    } else {
      const mk = u.kind === 'marksman';
      const coatC = mk ? '#3e4a36' : '#6a4e34';
      legs(mk ? '#3a3a30' : '#4a3e34', '#241a14', 9);
      coat(-21, -5, 4.6, mk ? 6 : 7, coatC);
      line([-4.6, -14, 4.6, -14], '#2a1c10', 1.4);
      poly([-4.6, -21, 4.6, -21, 3, -18, -3, -18], me.main); // scarf
      head(-25, 3.9, skin, skinD); ctx.fillStyle = '#20141a'; ctx.fillRect(1.6, -26, 1.1, 1.3);
      if (mk) { poly([-4.6, -27, 4.6, -27, 4, -30.5, -3.6, -30.5], '#2e3a2a'); poly([2, -27, 7.4, -26.6, 4, -28], '#2e3a2a'); }
      else { ell(0, -27.6, 8, 2.2, '#4a3424'); poly([-4, -27.6, 4, -27.6, 3.4, -32, -3.4, -32], '#5a4030'); line([-3.8, -29.2, 3.8, -29.2], me.main, 1.2); }
      // rifle: recoils on a shot
      const rc = -sw * 2.4, len = mk ? 22 : 17;
      at(rc, -16, -0.08 - sw * 0.12, () => {
        inked([-6, 1, len, -1], '#5a3c22', 2.2);
        line([2, -0.4, len + 1, -1.6], '#5a5e66', 1.4);
        if (mk) { poly([4, -3.4, 10, -3.6, 10, -1.8, 4, -1.6], '#2a2a2e'); }
        if (sw > 0.7) { glow(len + 3, -1.6, 7, 'rgba(255,220,140,0.95)'); }
      });
      ell(3 + rc, -15.4, 1.8, 1.8, skin);
    }
    ctx.restore();
    return;
  }

  // ── the dead ──
  const id = u.id || 0;
  const skin = ['#8fa27a', '#9aa486', '#86987a', '#a0a88a'][id % 4], skinD = shade(skin, -0.32);
  const rag = ['#5a4a6a', '#6a3a32', '#3e5268', '#6a6040', '#4a4a4a', '#7a5a3a'][(id * 7) % 6];
  const sway = Math.sin(t * 1.6 + id) * 1.2 + br;
  const claw = sw * 5;
  const arms = (y, len, lw = 2.2, spread = 1.6) => {
    for (const s of [0, 1]) {
      const dy = s ? spread : 0, l = len + claw - s * 1.5 + Math.sin(t * 3 + id + s) * 0.8;
      inked([1, y + dy, 1 + l, y + dy - 1 + Math.sin(a + s) * 1.4], s ? skinD : skin, lw);
      ell(1 + l + 0.6, y + dy - 1, 1.5, 1.3, s ? skinD : skin, INK, 0, 0.7);
    }
  };
  const zhead = (x, y, r = 3.8) => {
    ell(x, y, r, r * 1.05, skin);
    ctx.fillStyle = skinD; ctx.beginPath(); ctx.ellipse(x - r * 0.35, y + r * 0.2, r * 0.55, r * 0.75, 0, 0, 7); ctx.fill();
    ctx.fillStyle = this.g.dark > 0.3 ? '#e8ff9a' : '#2a1a14'; ctx.fillRect(x + r * 0.35, y - r * 0.25, 1.3, 1.1);
    line([x + r * 0.2, y + r * 0.5, x + r * 0.85, y + r * 0.45], '#3a1414', 0.9);
  };
  switch (u.kind) {
    case 'shambler': case 'runner': {
      const run = u.kind === 'runner', lean = run ? 0.35 : 0.12 + Math.sin(t + id) * 0.04;
      legs(shade(rag, -0.2), '#2a2420', 9, 3.2, 0.6, run ? 0 : 1.2);
      ctx.save(); ctx.translate(0, -9); ctx.rotate(lean); ctx.translate(0, 9);
      coat(-20, -8, run ? 4 : 4.8, run ? 4.6 : 5.6, rag);
      // tears in the cloth
      line([-2, -12, 0, -10, -1, -8], shade(rag, -0.45), 0.9); line([2, -17, 3.4, -15], skinD, 1.2);
      arms(-17, run ? 8 : 9);
      zhead(1 + sway * 0.4, -24, 3.8);
      ctx.restore();
      break;
    }
    case 'brute': {
      legs('#3a3430', '#1e1a18', 10, 4.6, 0.8);
      poly([-8, -27, 8, -27, 9.4, -10, -9.4, -10], skin); ctx.fillStyle = skinD; ctx.beginPath(); ctx.moveTo(-8, -27); ctx.lineTo(-1, -27); ctx.lineTo(-3, -10); ctx.lineTo(-9.4, -10); ctx.fill();
      poly([-9.4, -14, 9.4, -14, 9.6, -9, -9.6, -9], '#4a3a2e');
      line([-4, -22, 2, -19, -1, -16], '#6a2a22', 1.4); line([3, -25, 6, -21], '#6a2a22', 1.2);
      const raise = sw * -7;
      poly([2, -26, 7, -25, 13, -14 + raise, 9, -12 + raise], skin); ell(12, -12 + raise, 3.4, 3, skin);
      poly([-3, -24, 1, -23, 7, -12 + raise * 0.5, 4, -10 + raise * 0.5], skinD); ell(6.5, -10 + raise * 0.5, 2.8, 2.6, skinD);
      zhead(3 + sway * 0.3, -29, 3.4);
      break;
    }
    case 'spitter': {
      legs(shade(rag, -0.2), '#2a2420', 9, 3, 0.6, 1);
      ctx.save(); ctx.translate(0, -9); ctx.rotate(0.2); ctx.translate(0, 9);
      coat(-19, -8, 4.4, 5.2, rag);
      arms(-15, 6, 1.8);
      // swollen throat sac
      const pulse = 1 + Math.sin(t * 4 + id) * 0.08 + sw * 0.3;
      ell(3, -20, 4.4 * pulse, 3.6 * pulse, '#a6c84a');
      glow(3, -20, 8, 'rgba(170,230,70,0.5)');
      zhead(2 + sway * 0.4, -25, 3.6);
      if (sw > 0.5) { ell(7, -24, 2, 1.4, '#c8f060', null); }
      ctx.restore();
      break;
    }
    case 'bloater': {
      legs('#3a3430', '#1e1a18', 6, 3.4, 1.2);
      const pulse = 1 + Math.sin(t * 2.4 + id) * 0.05;
      ell(0, -15, 10 * pulse, 10 * pulse, '#a0a874');
      ctx.fillStyle = '#7a8456'; ctx.beginPath(); ctx.ellipse(-3.5, -13, 6, 8, 0, 0, 7); ctx.fill();
      for (const [bx, by, r] of [[4, -19, 2.2], [-5, -9, 1.8], [6, -10, 1.6], [-1, -22, 1.4]]) { ell(bx, by, r, r, '#c8d07a', INK, 0, 0.6); }
      glow(0, -15, 14, 'rgba(170,210,70,0.25)');
      arms(-14, 5, 1.8, 3);
      zhead(3, -26, 3.2);
      break;
    }
    case 'gaunt': {
      const flap = Math.sin(t * 12 + id) * 0.9;
      // wings
      for (const s of [-1, 1]) {
        ctx.save(); ctx.translate(-1, -18); ctx.scale(1, s > 0 ? 1 : 0.8); ctx.rotate(s * 0.2 - flap * 0.6 * s);
        poly([0, 0, -16, -10 - flap * 4, -20, -2, -14, 2, -9, 0, -6, 4], s > 0 ? '#4a3e44' : '#2e262a');
        ctx.restore();
      }
      poly([-3, -21, 3, -21, 2, -10, -2, -10], skin);
      line([-1, -10, -3, -3], skinD, 1.6); line([1, -10, 2, -3], skinD, 1.6);
      arms(-18, 6, 1.4);
      zhead(1, -25, 3.2);
      break;
    }
    case 'abomination': {
      legs('#4a3a30', '#1e1a18', 9, 4.6, 1.2, 1.2);
      // a hunched mound of stitched bodies
      ctx.beginPath(); ctx.moveTo(-11, -8); ctx.quadraticCurveTo(-15, -26, -4, -34); ctx.quadraticCurveTo(8, -38, 12, -26); ctx.quadraticCurveTo(14, -14, 9, -8); ctx.closePath();
      ctx.fillStyle = '#8a9474'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 0.9; ctx.stroke();
      ctx.fillStyle = '#626e52'; ctx.beginPath(); ctx.moveTo(-11, -8); ctx.quadraticCurveTo(-15, -26, -4, -34); ctx.quadraticCurveTo(-4, -20, -2, -8); ctx.closePath(); ctx.fill();
      for (const [x0, y0, x1, y1] of [[-6, -30, 2, -12], [6, -31, 9, -16]]) { line([x0, y0, x1, y1], '#3a1a14', 1); for (let k = 0; k <= 4; k++) { const px = lerp(x0, x1, k / 4), py = lerp(y0, y1, k / 4); line([px - 1.4, py + 0.8, px + 1.4, py - 0.8], '#d8c8a8', 0.6); } }
      ell(3, -22, 2.4, 2.4, '#a06a5a'); ell(-6, -18, 1.6, 1.6, '#a06a5a');
      poly([-10, -12, 9, -12, 10, -7, -10, -7], '#4a3a2e');
      // a club of an arm, raised to strike
      const raise = sw * -6;
      poly([6, -28, 11, -27, 17, -15 + raise, 13, -12 + raise], '#7e8a66'); ell(16, -12 + raise, 3.6, 3.2, '#7e8a66');
      poly([2, -24, 6, -23, 10, -11 + raise * 0.5, 6, -10 + raise * 0.5], '#5e6a4e'); ell(9, -9 + raise * 0.5, 2.8, 2.6, '#5e6a4e');
      zhead(5, -36, 3.8); zhead(-6, -33, 2.6);
      break;
    }
  }
  ctx.restore();
};

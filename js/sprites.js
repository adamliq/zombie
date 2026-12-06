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
  const skin = ['#9aa486', '#a29c8a', '#8e9a84', '#a6a892', '#94a08a'][id % 5], skinD = shade(skin, -0.34);
  const rag = ['#5a4a6a', '#6a3a32', '#3e5268', '#6a6040', '#4a4a4a', '#7a5a3a', '#7a7468'][(id * 7) % 7];
  const hair = ['#2a2420', '#4a3a2a', '#6a6a62', '#3a2a24'][(id * 3) % 4];
  const BLOOD = '#6e1612', GORE = '#8e231c', BONE = '#e2d8ba', MAW = '#24090b', BRUISE = '#6e5e72';
  const night = this.g && this.g.dark > 0.3;
  const sway = Math.sin(t * 1.6 + id) * 1.2 + br;
  const claw = sw * 5;
  // a slack, sunken head: dead eye, open jaw with teeth, lank hair, maybe a wound
  const zhead = (x, y, r = 3.8, o = {}) => {
    ctx.save(); ctx.translate(x, y); ctx.rotate((o.tilt == null ? 0.38 : o.tilt) + Math.sin(t * 1.3 + id) * 0.06);
    ell(0, 0, r * 1.02, r * 1.1, skin);
    ctx.fillStyle = skinD; ctx.beginPath(); ctx.ellipse(-r * 0.42, r * 0.15, r * 0.55, r * 0.82, 0, 0, 7); ctx.fill();
    if (o.hair !== false) for (let k = 0; k < 3; k++) line([-r * 0.1 - k * r * 0.32, -r * 1.0 + k * r * 0.12, -r * 0.65 - k * r * 0.32, r * (0.05 + k * 0.3) + Math.sin(t * 2 + id + k) * 0.3], hair, 0.9);
    if (id % 3 === 0 && !o.clean) { ell(r * 0.05, -r * 0.62, r * 0.38, r * 0.26, GORE, null); ell(r * 0.08, -r * 0.66, r * 0.16, r * 0.11, BONE, null); }
    // sunken socket and a milky eye that burns in the dark
    ell(r * 0.48, -r * 0.18, r * 0.36, r * 0.3, MAW, null);
    if (night) { ctx.fillStyle = 'rgba(210,255,110,0.35)'; ctx.beginPath(); ctx.arc(r * 0.52, -r * 0.18, r * 0.55, 0, 7); ctx.fill(); }
    ctx.fillStyle = night ? '#eeff9e' : '#e6e2cc'; ctx.beginPath(); ctx.arc(r * 0.55, -r * 0.18, r * 0.15, 0, 7); ctx.fill();
    ctx.fillStyle = MAW; ctx.fillRect(r * 0.88, r * 0.1, r * 0.16, r * 0.2);
    // the jaw hangs open, wider when it bites
    const g2 = (o.gape == null ? 0.45 : o.gape) + sw * 0.6;
    poly([r * 0.2, r * 0.42, r * 1.02, r * 0.38, r * 0.98, r * (0.55 + g2 * 0.55), r * 0.3, r * (0.62 + g2 * 0.4)], MAW, INK, 0.5);
    ctx.fillStyle = BONE; for (const tx of [0.42, 0.62, 0.82]) ctx.fillRect(r * tx, r * 0.4, r * 0.12, r * 0.17);
    poly([r * 0.05, r * 0.5, r * 0.3, r * (0.62 + g2 * 0.4), r * 0.98, r * (0.55 + g2 * 0.55), r * 0.92, r * (0.78 + g2 * 0.55), r * 0.15, r * (0.95 + g2 * 0.4)], skinD, INK, 0.6);
    if (o.drool) { line([r * 0.7, r * (0.8 + g2 * 0.5), r * 0.72, r * (1.5 + g2 * 0.5) + Math.sin(t * 3 + id) * 0.4], o.drool, 0.8); }
    ctx.restore();
  };
  // a bony arm, bent at the elbow, ending in hooked fingers
  const zarm = (sx, sy, ang, len, c, lw = 2, droop = 0.2, sleeve = null) => {
    const reach = len + claw, wob = Math.sin(t * 3 + id + sx * 3) * 0.07;
    const ex = sx + Math.cos(ang + wob) * reach * 0.5, ey = sy + Math.sin(ang + wob) * reach * 0.5;
    const fa = ang + droop + wob * 1.5 - sw * 0.25;
    const hx = ex + Math.cos(fa) * reach * 0.52, hy = ey + Math.sin(fa) * reach * 0.52;
    inked([sx, sy, ex, ey, hx, hy], c, lw);
    if (sleeve) inked([sx, sy, lerp(sx, ex, 0.7), lerp(sy, ey, 0.7)], sleeve, lw + 1.2);
    for (let f = -1; f <= 1; f++) { const fa2 = fa + 0.75 + f * 0.38 - sw * 0.4; inked([hx, hy, hx + Math.cos(fa2) * 2.4, hy + Math.sin(fa2) * 2.4], c, 0.7); }
    return { x: hx, y: hy };
  };
  // torn clothes: shoulders down to a ragged hem, a hole showing ribs, blood down the front
  const rags = (y0, y1, w0, w1, c, ribs = true) => {
    ctx.beginPath(); ctx.moveTo(-w0, y0); ctx.lineTo(w0, y0); ctx.lineTo(w1, y1 - 0.5);
    const n = 6; for (let k = 1; k < n; k++) ctx.lineTo(lerp(w1, -w1, k / n), y1 + ((k + id) % 2 ? 1.8 : -0.8));
    ctx.lineTo(-w1, y1); ctx.closePath();
    ctx.fillStyle = c; ctx.fill();
    ctx.save(); ctx.clip(); ctx.fillStyle = shade(c, -0.32); ctx.fillRect(-w1 - 2, y0 - 1, w1 * 0.95, y1 - y0 + 4);
    if (ribs) {
      const ry = lerp(y0, y1, 0.42), rx = w0 * 0.35;
      ell(rx, ry, w0 * 0.42, (y1 - y0) * 0.2, skinD, null);
      for (let k = -1; k <= 1; k++) line([rx - w0 * 0.3, ry + k * 1.3, rx + w0 * 0.3, ry + k * 1.3 - 0.4], BONE, 0.6);
    }
    ell(-w0 * 0.1, y0 + 2.2, 1.8, 1.3, BLOOD, null); line([-w0 * 0.1, y0 + 2.5, -w0 * 0.15, y0 + 6.5], BLOOD, 1);
    ctx.restore();
    ctx.strokeStyle = INK; ctx.lineWidth = 0.9; ctx.stroke();
  };
  // trousers torn at the shin, one boot gone; the dead drag a leg
  const zlegs = (c, h = 9, w = 3.2, gap = 0.6, drag = 0, stride = 2.2) => {
    for (const s of [-1, 1]) {
      const lame = s > 0 && drag > 0, ph = step * s * (lame ? 0.5 : 1);
      const fx = s * (w / 2 + gap) - w / 2 + ph * stride - (lame ? drag : 0), lift = lame ? 0 : Math.max(0, -ph) * 1.6;
      const top0 = s * (w / 2 + gap) - w / 2;
      poly([top0, -h, top0 + w, -h, fx + w + 0.2, -lift - 4.4, fx + w * 0.55, -lift - 3.4, fx - 0.2, -lift - 4.8], c);
      poly([fx + 0.5, -lift - 4.2, fx + w - 0.5, -lift - 4.2, fx + w - 0.3, -lift - 2.2, fx + 0.5, -lift - 2.2], s > 0 ? skinD : skin, INK, 0.7);
      if (s < 0) poly([fx - 0.4, -lift - 2.6, fx + w + 1.4, -lift - 2.6, fx + w + 2, -lift, fx - 0.4, -lift], '#2a2420');
      else poly([fx, -lift - 2.4, fx + w + 0.8, -lift - 1.6, fx + w + 1.6, -lift, fx, -lift], skinD, INK, 0.7);
    }
  };
  const lean = (ang, fn) => { ctx.save(); ctx.translate(0, -9); ctx.rotate(ang); ctx.translate(0, 9); fn(); ctx.restore(); };
  switch (u.kind) {
    case 'shambler': {
      const limp = id % 2 === 0;
      zlegs(shade(rag, -0.25), 9, 3.2, 0.6, 1.4);
      lean(0.26 + Math.sin(t + id) * 0.05, () => {
        zarm(-1, -18, limp ? 1.35 : 0.08, limp ? 8 : 10, skinD, 1.9, limp ? 0.1 : 0.3, shade(rag, -0.3));
        rags(-20, -8, 4.6, 5.4, rag);
        zarm(1.5, -17.5, -0.05 + Math.sin(t * 1.5 + id) * 0.08, 10.5, skin, 2.1, 0.3, rag);
        zhead(2.2 + sway * 0.4, -23.5, 3.9, { tilt: 0.45, drool: id % 4 === 1 ? BLOOD : null });
      });
      break;
    }
    case 'runner': {
      zlegs(shade(rag, -0.25), 9, 3, 0.6, 0, 3.4);
      lean(0.5, () => {
        zarm(-1, -18, -0.2 - step * 0.25, 9, skinD, 1.7, 0.35, shade(rag, -0.3));
        rags(-20, -8.5, 4, 4.5, rag);
        zarm(1.5, -17.5, -0.3 + step * 0.25, 10, skin, 1.8, 0.35);
        zhead(2 + sway * 0.3, -24, 3.6, { tilt: 0.2, gape: 0.95 });
      });
      break;
    }
    case 'brute': {
      zlegs('#3a3430', 10, 4.6, 0.8, 0.6);
      const raise = sw * -7;
      lean(0.12, () => {
        // back fist
        const bh = zarm(-3, -24, 0.75 - sw * 0.4, 12, skinD, 3.4, 0.3);
        ell(bh.x, bh.y, 2.8, 2.6, skinD);
        // a bloated, bare torso
        ctx.beginPath(); ctx.moveTo(-8, -27); ctx.quadraticCurveTo(-11, -19, -9.4, -10); ctx.lineTo(9.4, -10); ctx.quadraticCurveTo(12, -20, 8, -27); ctx.closePath();
        ctx.fillStyle = skin; ctx.fill(); ctx.save(); ctx.clip();
        ctx.fillStyle = skinD; ctx.fillRect(-12, -28, 9, 20);
        ell(4, -20, 3, 2.2, BRUISE, null); ell(-5, -15, 2.2, 1.6, BRUISE, null);
        ell(5, -14, 2.6, 2, GORE, null); for (let k = 0; k < 3; k++) line([3, -15 + k * 1.1, 7, -15.5 + k * 1.1], BONE, 0.6);
        ctx.restore(); ctx.strokeStyle = INK; ctx.lineWidth = 0.9; ctx.stroke();
        // stitches across the chest, a bone through the shoulder
        line([-4, -24, 2, -19], '#3a1a14', 0.9); for (let k = 0; k <= 3; k++) { const px = lerp(-4, 2, k / 3), py = lerp(-24, -19, k / 3); line([px - 1, py + 1, px + 1, py - 1], BONE, 0.6); }
        poly([-6, -27, -4.5, -27.5, -7.5, -31, -8.5, -30.5], BONE, INK, 0.7);
        // torn trousers
        ctx.beginPath(); ctx.moveTo(-9.6, -14); ctx.lineTo(9.6, -14); ctx.lineTo(9.8, -9);
        for (let k = 1; k < 6; k++) ctx.lineTo(lerp(9.8, -9.8, k / 6), -9 + (k % 2 ? 1.8 : -0.4));
        ctx.lineTo(-9.8, -9); ctx.closePath(); ctx.fillStyle = '#4a3a2e'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 0.9; ctx.stroke();
        zhead(4 + sway * 0.3, -28, 3.3, { tilt: 0.15, gape: 0.7, hair: false });
        // front fist
        const fh = zarm(4, -24, 0.55 - sw * 0.9, 14, skin, 3.8, 0.25);
        ell(fh.x, fh.y, 3.4, 3, skin); line([fh.x - 1, fh.y - 1.6, fh.x + 1.8, fh.y - 0.6], skinD, 0.7);
      });
      break;
    }
    case 'spitter': {
      zlegs(shade(rag, -0.25), 9, 3, 0.6, 1);
      lean(0.18, () => {
        zarm(-1, -17, 1.3, 8, skinD, 1.6, 0.1);
        rags(-19, -8, 4.4, 5.2, rag);
        zarm(1.5, -16.5, 1.15, 8, skin, 1.7, 0.15, rag);
        // swollen, veined throat sac under a jaw that hangs right open
        const pulse = 1 + Math.sin(t * 4 + id) * 0.08 + sw * 0.3;
        ell(3.4, -20.5, 4.6 * pulse, 3.8 * pulse, '#a6c84a');
        line([1, -22, 3, -20, 2.5, -18], '#5e7a22', 0.6); line([5, -23, 5.5, -20.5, 7, -19.5], '#5e7a22', 0.6);
        glow(3.4, -20.5, 8, 'rgba(170,230,70,0.45)');
        zhead(2.5 + sway * 0.4, -25.5, 3.6, { tilt: 0.1, gape: 1.1, drool: '#b8e050' });
        if (sw > 0.5) ell(8, -24, 2, 1.4, '#c8f060', null);
      });
      break;
    }
    case 'bloater': {
      zlegs('#4a4038', 6, 3.4, 1.2, 0.8);
      const pulse = 1 + Math.sin(t * 2.4 + id) * 0.05;
      zarm(-3, -20, 1.2, 6, skinD, 1.8, 0.2);
      ell(0, -15, 10 * pulse, 10 * pulse, '#a0a874');
      ctx.save(); ctx.beginPath(); ctx.ellipse(0, -15, 10 * pulse, 10 * pulse, 0, 0, 7); ctx.clip();
      ctx.fillStyle = '#7a8456'; ctx.beginPath(); ctx.ellipse(-4.5, -13, 7, 9, 0, 0, 7); ctx.fill();
      // veins over the stretched skin, a split leaking
      line([-6, -20, -3, -16, -4, -11, -1, -8], BRUISE, 0.8); line([3, -24, 2, -19, 5, -15], BRUISE, 0.8); line([8, -13, 5, -10, 6, -7], BRUISE, 0.7);
      poly([3, -13, 7, -11.5, 3.5, -10, 5.5, -12], GORE, INK, 0.5);
      ctx.restore();
      for (const [bx, by, r] of [[4, -19, 2.2], [-5, -9, 1.8], [6, -8, 1.5], [-1, -22, 1.4], [-7, -17, 1.2]]) { ell(bx, by, r, r, '#c8d07a', INK, 0, 0.6); ell(bx + r * 0.3, by - r * 0.3, r * 0.3, r * 0.3, '#eef0b0', null); }
      glow(0, -15, 14, 'rgba(170,210,70,0.25)');
      zarm(5, -19, 0.9, 6, skin, 1.9, 0.2);
      zhead(3.5, -25.5, 3.1, { tilt: 0.25, gape: 0.8, drool: '#b8c860' });
      break;
    }
    case 'gaunt': {
      const flap = Math.sin(t * 12 + id) * 0.9;
      // tattered membrane wings on finger-bones
      for (const s of [-1, 1]) {
        ctx.save(); ctx.translate(-1, -18); ctx.scale(1, s > 0 ? 1 : 0.8); ctx.rotate(s * 0.2 - flap * 0.6 * s);
        const tipY = -11 - flap * 4;
        poly([0, 0, -17, tipY, -14, -4, -20, -1, -13, 1, -15, 4.5, -8, 2, -6, 5], s > 0 ? '#5a4a4c' : '#3a2e30');
        line([0, 0, -17, tipY], BONE, 0.8); line([0, 0, -20, -1], BONE, 0.6); line([0, 0, -15, 4.5], BONE, 0.6);
        ctx.restore();
      }
      // a stripped, starved body: ribs, spine, stick legs
      poly([-2.6, -21.5, 3.2, -21.5, 1.8, -11, -1.8, -11], skin);
      for (let k = 0; k < 4; k++) line([-1.6, -19.5 + k * 1.8, 2.2, -19.8 + k * 1.8], skinD, 0.7);
      ell(0, -11.5, 2.4, 1.2, BLOOD, null);
      line([-1, -11, -3, -6, -2.4, -3], skinD, 1.4); line([1, -11, 2.4, -6, 3.4, -3.4], skinD, 1.4);
      zarm(1.5, -19.5, 0.2, 8, skin, 1.3, 0.5);
      zhead(1.6, -25, 3.2, { tilt: 0.3, gape: 1, hair: false, clean: true });
      break;
    }
    case 'abomination': {
      zlegs('#4a3a30', 9, 4.6, 1.2, 1.2);
      // a hand reaching out of the back of the mound
      zarm(-10, -20, -2.75 + Math.sin(t * 2 + id) * 0.15, 7, '#6e7a5a', 1.6, -0.5);
      // a hunched mound of stitched bodies
      ctx.beginPath(); ctx.moveTo(-11, -8); ctx.quadraticCurveTo(-15, -26, -4, -34); ctx.quadraticCurveTo(8, -38, 12, -26); ctx.quadraticCurveTo(14, -14, 9, -8); ctx.closePath();
      ctx.fillStyle = '#8a9474'; ctx.fill(); ctx.save(); ctx.clip();
      ctx.fillStyle = '#626e52'; ctx.beginPath(); ctx.moveTo(-11, -8); ctx.quadraticCurveTo(-15, -26, -4, -34); ctx.quadraticCurveTo(-4, -20, -2, -8); ctx.closePath(); ctx.fill();
      ell(-7, -24, 2.6, 2, BRUISE, null); ell(8, -30, 2.2, 1.6, BRUISE, null);
      // a mouth in the belly
      const bite = 1 + sw * 1.2 + Math.sin(t * 2 + id) * 0.3;
      ell(2, -15, 4.2, 1.6 * bite, MAW, INK, 0, 0.7);
      ctx.fillStyle = BONE; for (let k = -3; k <= 3; k++) { ctx.beginPath(); ctx.moveTo(2 + k * 1.1 - 0.5, -15 - 1.4 * bite); ctx.lineTo(2 + k * 1.1 + 0.5, -15 - 1.4 * bite); ctx.lineTo(2 + k * 1.1, -15 - 0.2); ctx.fill(); }
      ctx.restore(); ctx.strokeStyle = INK; ctx.lineWidth = 0.9; ctx.beginPath(); ctx.moveTo(-11, -8); ctx.quadraticCurveTo(-15, -26, -4, -34); ctx.quadraticCurveTo(8, -38, 12, -26); ctx.quadraticCurveTo(14, -14, 9, -8); ctx.closePath(); ctx.stroke();
      for (const [x0, y0, x1, y1] of [[-6, -30, 0, -19], [6, -31, 9, -18]]) { line([x0, y0, x1, y1], '#3a1a14', 1); for (let k = 0; k <= 4; k++) { const px = lerp(x0, x1, k / 4), py = lerp(y0, y1, k / 4); line([px - 1.4, py + 0.8, px + 1.4, py - 0.8], '#d8c8a8', 0.6); } }
      // bone spurs along the back
      for (const [bx, by, ang] of [[-9, -27, -2.4], [-6, -32, -2.0], [-1, -35, -1.7]]) poly([bx - 1, by, bx + 1, by, bx + Math.cos(ang) * 4.5, by + Math.sin(ang) * 4.5], BONE, INK, 0.6);
      ell(-6, -18, 1.6, 1.6, GORE, null); line([-6, -17, -6.4, -12], BLOOD, 0.9);
      poly([-10, -12, 9, -12, 10, -7, -10, -7], '#4a3a2e');
      // a club of an arm, raised to strike
      const raise = sw * -6;
      zarm(2, -24, 1.2, 12, '#5e6a4e', 3, 0.1);
      poly([6, -28, 11, -27, 17, -15 + raise, 13, -12 + raise], '#7e8a66'); ell(16, -12 + raise, 3.6, 3.2, '#7e8a66');
      for (let f = -1; f <= 1; f++) inked([16 + f * 1.4, -9.5 + raise, 16.6 + f * 1.8, -7 + raise], '#7e8a66', 0.9);
      zhead(-6, -33, 2.6, { tilt: 0.6, gape: 0.3 }); zhead(5, -36, 3.8, { tilt: 0.3, gape: 0.8, drool: BLOOD });
      break;
    }
  }
  ctx.restore();
};

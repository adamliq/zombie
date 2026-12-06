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
    const id = u.id || 0;
    const skin = ['#e0b48e', '#c8946a', '#a8724e', '#eac4a0', '#8a5a3c'][id % 5], skinD = shade(skin, -0.25);
    const hairC = ['#2a1e16', '#5a3a22', '#8a6a3a', '#3a3230', '#a8a098'][(id * 3) % 5];
    const night = this.g && this.g.dark > 0.3;
    const LEATHER = '#5a3c24', STRAP = '#3a2616', STEEL = '#a4aab2', STEELD = '#6a7078';
    // a face in profile: hair at the back, an ear, a brow over a bright eye, nose and jaw; some wear a beard
    const face = (y, r, o = {}) => {
      ell(0, y, r, r * 1.06, skin);
      ctx.fillStyle = skinD; ctx.beginPath(); ctx.ellipse(-r * 0.5, y + r * 0.2, r * 0.45, r * 0.72, 0, 0, 7); ctx.fill();
      if (!o.hood) { ctx.fillStyle = hairC; ctx.beginPath(); ctx.ellipse(-r * 0.5, y - r * 0.42, r * 0.62, r * 0.6, -0.5, 0, 7); ctx.fill(); }
      ell(-r * 0.22, y + r * 0.08, r * 0.22, r * 0.3, skinD, INK, 0, 0.5);
      poly([r * 0.92, y - r * 0.12, r * 1.28, y + r * 0.28, r * 0.9, y + r * 0.36], skin, INK, 0.5);
      ctx.fillStyle = '#f4f0e8'; ctx.fillRect(r * 0.4, y - r * 0.25, r * 0.38, r * 0.28);
      ctx.fillStyle = '#1e1416'; ctx.fillRect(r * 0.58, y - r * 0.25, r * 0.2, r * 0.28);
      line([r * 0.3, y - r * 0.46, r * 0.86, y - r * 0.4], shade(hairC, -0.2), 0.8);
      if (id % 3 === 1) { ctx.fillStyle = hairC; ctx.beginPath(); ctx.moveTo(-r * 0.15, y + r * 0.2); ctx.quadraticCurveTo(r * 0.3, y + r * 1.35, r * 1.0, y + r * 0.62); ctx.lineTo(r * 0.95, y + r * 0.45); ctx.lineTo(r * 0.2, y + r * 0.5); ctx.closePath(); ctx.fill(); }
      else line([r * 0.55, y + r * 0.62, r * 0.85, y + r * 0.6], '#6a3a30', 0.6);
    };
    // a sleeved arm from the shoulder to a hand
    const arm = (sx, sy, hx, hy, sleeve, bend = 2, elbow = null) => {
      const mx = elbow ? elbow[0] : (sx + hx) / 2, my = elbow ? elbow[1] : (sy + hy) / 2 + bend;
      inked([sx, sy, mx, my, hx, hy], sleeve, 2.6);
      ell(hx, hy, 1.6, 1.5, skin, INK, 0, 0.7);
    };
    const boots = (trou, boot, h = 9) => legs(trou, boot, h, 3.4, 0.6);
    const lantern = (x, y) => {
      line([x, y - 2.6, x, y - 1.6], STRAP, 0.6);
      poly([x - 1.3, y - 1.6, x + 1.3, y - 1.6, x + 1.6, y + 1.8, x - 1.6, y + 1.8], night ? '#ffd27a' : '#e8c070', INK, 0.6);
      line([x - 1.6, y + 1.8, x + 1.6, y + 1.8], '#3a3030', 0.9);
      if (night) glow(x, y, 9, 'rgba(255,200,110,0.55)');
    };
    if (u.kind === 'warden') {
      // militia in a padded coat and teal tabard: spear, round shield, helm and a lantern at the hip
      const th = sw * 6;
      boots('#4a4a52', '#2a2220', 9);
      inked([-2, -19, 2, -15, 6 + th * 0.6, -16], shade('#7a6a58', -0.25), 2.6);
      coat(-21, -8, 5, 6.2, '#7a6a58');
      for (let k = 0; k < 3; k++) line([-4.8 + k * 0.2, -17.5 + k * 3, 5.2 - k * 0.1, -17.8 + k * 3], shade('#7a6a58', -0.35), 0.6);
      poly([-3.8, -20.5, 3.8, -20.5, 4.4, -9, 0, -7.6, -4.4, -9], me.main);
      ctx.fillStyle = me.dark; ctx.beginPath(); ctx.moveTo(-3.8, -20.5); ctx.lineTo(-1.4, -20.5); ctx.lineTo(-1.8, -8.4); ctx.lineTo(-4.4, -9); ctx.closePath(); ctx.fill();
      line([-1.2, -16, 1.2, -16], me.light, 1); line([0, -17.4, 0, -14.4], me.light, 1);
      line([-5.4, -10.5, 5.6, -10.5], STRAP, 1.8); ctx.fillStyle = '#c8a860'; ctx.fillRect(0.4, -11.3, 1.4, 1.6);
      lantern(-4.6, -7.5);
      // pauldron
      poly([-5.6, -21.4, 0.6, -21.8, 1.6, -18.6, -5.8, -17.6], STEEL); line([-5.4, -20, 0.8, -20.4], '#d4d8dc', 0.6);
      face(-25.5, 4.1);
      // nasal helm with a teal band
      ctx.beginPath(); ctx.moveTo(-4.6, -26.4); ctx.quadraticCurveTo(-4.4, -31.8, 0, -32); ctx.quadraticCurveTo(4.6, -31.8, 4.8, -26.6); ctx.closePath();
      ctx.fillStyle = STEEL; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 0.9; ctx.stroke();
      ctx.fillStyle = STEELD; ctx.beginPath(); ctx.moveTo(-4.6, -26.4); ctx.quadraticCurveTo(-4.4, -31.8, 0, -32); ctx.quadraticCurveTo(-2, -30, -1.6, -26.6); ctx.closePath(); ctx.fill();
      line([-4.8, -27, 4.9, -27.2], me.main, 1.3);
      poly([3.4, -27.4, 4.6, -27.4, 4.4, -23.8, 3.8, -23.8], STEEL, INK, 0.5);
      // spear with a pennant, thrust forward on a strike
      inked([-9 + th, -13, 20 + th, -20.2], '#7a5230', 1.5);
      poly([20 + th, -22.3, 26.5 + th, -20.7, 20 + th, -18.3], '#dce0e6'); line([20.6 + th, -20.3, 25 + th, -20.6], '#9aa0a8', 0.5);
      const wv = Math.sin(t * 5 + id) * 0.8;
      poly([14.2 + th, -19, 15.6 + th, -19.4, 13 + th, -15.6 + wv, 10.8 + th, -17 + wv * 0.5], me.main, INK, 0.6);
      // round shield on the near side: rim, studs, a lantern emblem
      ell(3, -15, 6.2, 7.4, '#6a4a2c'); ell(3, -15, 5, 6.1, me.dark, null);
      ell(3, -15, 5, 6.1, null, '#c8a860', 0, 0.8);
      for (let k = 0; k < 6; k++) { const a2 = k * 1.047 + 0.5; ctx.fillStyle = '#e0d0a0'; ctx.fillRect(3 + Math.cos(a2) * 5.6 - 0.4, -15 + Math.sin(a2) * 6.7 - 0.4, 0.9, 0.9); }
      poly([1.8, -17.2, 4.2, -17.2, 4.6, -12.8, 1.4, -12.8], '#f0c860', INK, 0.5); line([3, -18.6, 3, -17.2], '#f0c860', 0.8);
      // the spear hand shows past the shield rim
      ell(10.6 + th, -17.8, 1.7, 1.6, skin, INK, 0, 0.7);
    } else {
      const mk = u.kind === 'marksman';
      const coatC = mk ? '#4a5636' : '#7a5636', coatD = shade(coatC, -0.32);
      const rc = -sw * 2.4, len = mk ? 23 : 17, aim = -0.08 - sw * 0.12;
      const grip = (dx) => ({ x: rc + Math.cos(aim) * dx, y: -16 + Math.sin(aim) * dx });
      const g1 = grip(-1), g2 = grip(mk ? 9 : 7.5);
      // backpack and bedroll behind
      poly([-7.8, -20.5, -3.6, -21, -3.4, -12, -7.6, -12.4], mk ? '#3a4430' : '#5a4630');
      ell(-5.6, -21.6, 2.6, 1.5, mk ? '#6a6a4a' : '#8a7a5a', INK, 0, 0.7);
      boots(mk ? '#3a3a30' : '#4a4438', '#241a14', 9);
      // far arm reaches the fore-grip
      arm(-1.5, -19.2, g2.x, g2.y, coatD, 0, [2.6 + rc, -14]);
      // a long coat whose tails swing with the stride
      const flap = step * 1.2;
      poly([-4.6, -21, 4.6, -21, 6.2 + flap, -4.6, 2, -5.8, -1.6, -4.8, -6.8 - flap * 0.6, -4.2], coatC);
      ctx.fillStyle = coatD; ctx.beginPath(); ctx.moveTo(-4.6, -21); ctx.lineTo(-0.8, -21); ctx.lineTo(-1.6, -4.8); ctx.lineTo(-6.8 - flap * 0.6, -4.2); ctx.closePath(); ctx.fill();
      line([1.2, -20, 1.8, -6], shade(coatC, -0.45), 0.6);
      // bandolier with shells, belt
      line([-4, -20.5, 4.4, -12.4], STRAP, 1.6);
      for (let k = 1; k <= 4; k++) { const px = lerp(-4, 4.4, k / 5), py = lerp(-20.5, -12.4, k / 5); ctx.fillStyle = '#c8a050'; ctx.fillRect(px - 0.5, py - 1.2, 1, 1.4); }
      line([-5.2, -12.2, 5.4, -12.2], STRAP, 1.5);
      if (mk) {
        // hooded cloak in rags, teal armband
        poly([-5.6, -22, 5, -22, 4.2, -17, -6.4, -16], '#3e4a30');
        for (let k = 0; k < 5; k++) line([-5.8 + k * 2.2, -16.4, -6 + k * 2.2 + Math.sin(t * 2 + k) * 0.3, -14.2], '#3e4a30', 0.9);
      } else {
        poly([-4.8, -21.5, 4.8, -21.5, 3.4, -18.6, -1, -18, -3.4, -18.6], me.main); // scarf
        poly([-3.4, -19, -1, -18.2, -3.6 - Math.sin(t * 4 + id), -14.6, -5.4, -15.2], me.main, INK, 0.6);
      }
      face(-25.5, 4.1, { hood: mk });
      if (mk) {
        // deep hood over the head, shade across the face
        ctx.beginPath(); ctx.moveTo(-5, -21.4); ctx.quadraticCurveTo(-6.6, -31, 0.4, -31.2); ctx.quadraticCurveTo(5.4, -31, 5, -26.4); ctx.lineTo(3, -27.2); ctx.quadraticCurveTo(1.2, -25, -1.4, -21.6); ctx.closePath();
        ctx.fillStyle = '#3e4a30'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 0.9; ctx.stroke();
        ctx.fillStyle = 'rgba(20,24,16,0.35)'; ctx.fillRect(1.4, -27.2, 3.6, 1.6);
        line([-3.4, -16.6, -0.6, -17], me.main, 1.6);
      } else {
        // wide-brimmed hat with a teal band, tilted a little
        at(0, -28.9, -0.06, () => {
          ell(0.4, 0, 8.2, 2.1, '#4a3424');
          poly([-3.8, 0, 4, 0, 3.4, -4.4, 0.4, -3.6, -3.2, -4.4], '#5a4030');
          line([-3.7, -1.1, 3.9, -1.1], me.main, 1.2);
        });
      }
      // rifle: wooden stock, steel barrel, recoils on a shot
      at(rc, -16, aim, () => {
        poly([-7, 0.4, -1, -0.6, 2, 0.4, 2, 1.6, -6.4, 3], '#6a4426');
        inked([1, 0.2, len - 3, -0.6], '#6a4426', 2);
        line([1, -0.8, len + 1, -1.6], STEELD, 1.5); line([1, -1.2, len + 1, -1.9], '#c0c6ce', 0.5);
        poly([2.4, -0.8, 4.4, -0.8, 4.4, 1, 2.4, 1], STEELD, INK, 0.5);
        if (mk) { poly([3.4, -3.8, 11, -4, 11, -2, 3.4, -1.8], '#2a2a2e'); ell(11, -3, 0.8, 1.1, '#8ad0e0', INK, 0, 0.5); line([3, -1.6, 2.6, 2.4], STRAP, 0.6); }
        if (sw > 0.7) { glow(len + 3, -1.6, 7, 'rgba(255,220,140,0.95)'); poly([len + 1, -1.6, len + 5, -3.4, len + 4, -1.4, len + 6, -0.2, len + 1, -1], '#fff2b0', null); }
      });
      // near arm at the trigger
      arm(0.8, -19, g1.x + 1, g1.y + 0.8, coatC, 0, [-2.8 + rc * 0.5, -14.4]);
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

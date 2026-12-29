'use strict';
// ── in-game interface: input, selection, build tablet, panels ──
const ICONS = {
  walk: '<path d="M4 11h11.2l-4.6-4.6L12 5l7 7-7 7-1.4-1.4 4.6-4.6H4z"/>',
  amove: '<path d="M3 21l7-7-1.5-1.5L10 11l1.5 1.5L18 6V3h3v3l-6.5 6.5L16 14l-1.5 1.5L13 14l-7 7z"/>',
  stop: '<rect x="5" y="5" width="14" height="14" rx="2"/>',
  hold: '<path d="M12 2l8 3v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5z"/>',
  build: '<path d="M14 3l7 7-3 3-2-2-8 8H5v-3l8-8-2-2z"/>',
  back: '<path d="M10 5L3 12l7 7v-4h11V9H10z"/>',
  demolish: '<path d="M6 4l6 6 6-6 2 2-6 6 6 6-2 2-6-6-6 6-2-2 6-6-6-6z"/>',
  rally: '<path d="M5 2h2v20H5zM8 3h11l-3 4 3 4H8z"/>',
  flare: '<path d="M12 2c1.5 3 4 5 4 9a4 4 0 0 1-8 0c0-2 1-3 1-5 1 1 1.5 2 1.5 3C11 7 11 4.5 12 2zM10 17h4v5h-4z"/>',
  research: '<path d="M4 4h7a3 3 0 0 1 1 .2V20a3 3 0 0 0-1-.2H4zM20 4h-7v16h7z"/>',
  select: '<path d="M7 2v12l3-3 2.5 6 2-1-2.5-6H16z"/>',
  deselect: '<path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 3a7 7 0 0 1 5.6 11.2L7.8 6.4A7 7 0 0 1 12 5zm-5.6 2.8l9.8 9.8A7 7 0 0 1 6.4 7.8z"/>',
  group: '<path d="M8 4a3 3 0 1 1 0 6 3 3 0 0 1 0-6zm8 0a3 3 0 1 1 0 6 3 3 0 0 1 0-6zM2 19c0-3.3 2.7-6 6-6s6 2.7 6 6zm12.5 0a7.4 7.4 0 0 0-2-4.9A6 6 0 0 1 22 19z"/>',
  upgrade: '<path d="M12 2l8 8h-5v4H9v-4H4zM9 16h6v2H9zM9 20h6v2H9z"/>',
  arms: '<path d="M14.5 2L22 9.5l-2 2-1.6-1.6-7.9 7.9 1.5 1.5-1.4 1.4-1.5-1.5L5 22l-3-3 3.8-4.1-1.5-1.5 1.4-1.4 1.5 1.5 7.9-7.9L13.5 4z"/>',
  armour: '<path d="M12 2l8 3v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5zm0 3.2L7 7v4c0 3.4 2.2 6.4 5 7.8z"/>',
};
const svg = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[k]}</svg>`;
const RES_ICON = { wood: '🪵', stone: '🪨', iron: '⛓', coin: '🪙' };
const costHtml = (cost, g) => Object.keys(cost).map(k => `<span class="cost ${g && g.res[k] < cost[k] ? 'short' : ''}">${cost[k]} ${k}</span>`).join(' ');
const costShort = (c, n = 1) => Object.keys(c).map(k => `${c[k] * n}${k[0]}`).join(' ');
const pips = (lv, n) => `<span class="pips">${Array.from({ length: n }, (_, i) => `<i class="${i < lv ? 'on' : ''}"></i>`).join('')}</span>`;
const costTimes = (c, n) => { const o = {}; for (const k in c) o[k] = c[k] * n; return o; };

class UI {
  constructor(app) {
    this.app = app;
    this.cv = document.getElementById('view');
    this.mini = document.getElementById('minimap');
    this.mctx = this.mini.getContext('2d');
    this.el = id => document.getElementById(id);
    this.portraits = new Map();
    this.keys = new Set();
    this.bind();
    if (window.matchMedia && matchMedia('(pointer: coarse)').matches) this.setTouch(true);
  }
  attach(game, renderer) {
    this.g = game; this.r = renderer;
    this.sel = []; this.groups = this.groups && game === this.g ? this.groups : {}; this.placing = null; this.box = null; this.hoverId = null; this.mode = 'ctx';
    this.cmdSig = ''; this.selSig = ''; this.hudT = 0; this.hintIdx = 0; this.hintsOn = !!game.cfg.tutorial;
    this.el('alerts').innerHTML = '';
    this.renderHint();
  }
  get playing() { return this.app.state === 'play' && this.g; }
  get selBld() { if (this.sel.length !== 1) return null; const e = this.g.ents.get(this.sel[0]); return e && e.cls === 'bld' ? e : null; }
  get selUnits() { return this.sel.map(id => this.g.ents.get(id)).filter(e => e && e.cls === 'unit' && !e.z); }

  // ── input ───────────────────────────────────────────────
  bind() {
    const cv = this.cv;
    cv.addEventListener('contextmenu', e => e.preventDefault());
    cv.addEventListener('pointerdown', e => this.onDown(e));
    cv.addEventListener('pointercancel', e => { if (e.pointerType !== 'touch') return; this.touches.delete(e.pointerId); clearTimeout(this.lpT); this.tdown = null; this.box = null; this.steer = null; this.pinch = null; this.pinch0 = null; });
    window.addEventListener('pointermove', e => this.onMove(e));
    window.addEventListener('pointerup', e => this.onUp(e));
    cv.addEventListener('wheel', e => { if (!this.playing) return; e.preventDefault(); this.zoomAt(e.clientX, e.clientY, e.deltaY < 0 ? 1.12 : 1 / 1.12); }, { passive: false });
    cv.addEventListener('dblclick', e => this.onDbl(e));
    window.addEventListener('keydown', e => this.onKey(e));
    window.addEventListener('keyup', e => this.keys.delete(e.key));
    window.addEventListener('blur', () => this.keys.clear());
    document.addEventListener('mouseleave', () => { if (!this.touchMode) this.mouseS = null; });
    const mm = this.mini; let mdrag = false;
    const mmGo = e => { const r = mm.getBoundingClientRect(); return this.r.miniToWorld((e.clientX - r.left) * (mm.width / r.width), (e.clientY - r.top) * (mm.height / r.height), mm.width); };
    mm.addEventListener('contextmenu', e => e.preventDefault());
    mm.addEventListener('pointerdown', e => {
      if (!this.playing) return;
      const w = mmGo(e);
      if (e.button === 2) { this.commandAt(w.x, w.y, null); return; }
      mdrag = true; this.r.centerOn(w.x, w.y);
    });
    mm.addEventListener('pointermove', e => { if (mdrag && this.playing) { const w = mmGo(e); this.r.centerOn(w.x, w.y); } });
    window.addEventListener('pointerup', () => { mdrag = false; });
    this.el('b-menu').onclick = () => this.app.openPause();
    this.el('b-pause').onclick = () => this.app.togglePause();
    this.el('b-speed').onclick = () => this.app.cycleSpeed();
    this.el('b-help').onclick = () => this.app.openHelp();
    this.el('hint-hide').onclick = () => { this.hintsOn = false; this.renderHint(); };
    this.el('hint-next').onclick = () => { this.hintIdx = (this.hintIdx + 1) % HINTS.length; this.renderHint(); };
    document.addEventListener('pointerover', e => {
      const b = e.target.closest && e.target.closest('[data-tip]');
      if (!b) { this.el('tip').hidden = true; return; }
      this.showTip(b, e.pointerType === 'touch');
    });
    // on a touchscreen, spending and demolishing take a second tap: the first shows what it costs
    const CONFIRM = new Set(['research', 'upgrade', 'unitup', 'demolish']);
    this.el('cmds').addEventListener('click', e => {
      const b = e.target.closest('button[data-act]'); if (!b) return;
      Sound.init();
      const act = b.dataset.act, arg = b.dataset.arg || '', now = performance.now();
      if (this.touchMode && CONFIRM.has(act) && !b.classList.contains('known')) {
        const a = this.armedBtn;
        if (!a || a.act !== act || a.arg !== arg || now - a.t > 4000) {
          this.armedBtn = { act, arg, t: now };
          for (const o of this.el('cmds').querySelectorAll('.armed')) o.classList.remove('armed');
          b.classList.add('armed'); this.showTip(b, true, 4000); Sound.play('click'); return;
        }
      }
      this.armedBtn = null; this.el('tip').hidden = true;
      this.act(act, b.dataset.arg);
    });
    const sq = this.el('squads');
    sq.addEventListener('pointerdown', e => {
      const b = e.target.closest('button[data-sq]'); if (!b) return;
      e.preventDefault(); Sound.init();
      const k = b.dataset.sq; clearTimeout(this.sqT); this.sqHeld = false;
      if (k !== 'all') this.sqT = setTimeout(() => { // hold to save the selection as this squad
        this.sqHeld = true; const ids = this.selUnits.map(u => u.id);
        if (ids.length) { this.groups[k] = ids; this.toast(`Squad ${k}: ${ids.length} fighter${ids.length > 1 ? 's' : ''}`, ''); }
        else { delete this.groups[k]; this.toast(`Squad ${k} cleared`, ''); }
        if (navigator.vibrate) navigator.vibrate(20); this.sqSig = '';
      }, 500);
    });
    sq.addEventListener('pointerup', e => {
      const b = e.target.closest('button[data-sq]'); clearTimeout(this.sqT); if (!b || this.sqHeld) return;
      const k = b.dataset.sq, now = performance.now();
      const ids = k === 'all' ? this.g.units.filter(u => !u.z).map(u => u.id) : (this.groups[k] || []).filter(id => this.g.ents.has(id));
      if (!ids.length) { this.toast(k === 'all' ? 'No fighters' : `Select fighters, then hold ${k} to make a squad`, ''); return; }
      if (this.lastGroup === k && now - this.lastGroupT < 400) { // second tap: look at them
        let x = 0, y = 0; for (const id of ids) { const u = this.g.ents.get(id); x += u.x; y += u.y; } this.r.centerOn(x / ids.length, y / ids.length);
      }
      this.lastGroup = k; this.lastGroupT = now; this.cancelTarget(); this.select(ids);
    });
    sq.addEventListener('pointercancel', () => clearTimeout(this.sqT));
    // touch: walls and traps go in two steps; move one piece to the start and fix it, then drag out the line
    this.el('pb-start').onclick = () => {
      if (!this.placing || !BUILDINGS[this.placing] || !this.mouseW) return;
      const a = this.ghostAnchor(this.mouseW); this.wallStart = a; this.drag = { x0: a.x, y0: a.y, line: true };
      this.updateGhost(); this.pbSig = ''; Sound.play('click');
    };
    this.el('pb-back').onclick = () => { this.wallStart = null; this.drag = null; this.updateGhost(); this.pbSig = ''; };
    this.el('pb-go').onclick = () => {
      if (!this.placing || !BUILDINGS[this.placing]) return;
      this.targetUp(); this.wallStart = null; this.drag = null; this.updateGhost(); this.pbSig = '';
    };
    this.el('pb-x').onclick = () => { this.cancelTarget(); this.pbSig = ''; };
    const full = this.el('b-full');
    if (document.fullscreenEnabled) full.classList.add('can');
    full.onclick = () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {}); };
    this.el('sel').addEventListener('click', e => {
      const b = e.target.closest('button[data-id]'); if (b) { this.select([+b.dataset.id]); return; }
      const q = e.target.closest('button[data-q]'); if (q && this.selBld) { this.g.cancelTrain(this.selBld, +q.dataset.q); this.selSig = ''; }
    });
    this.touches = new Map();
  }
  showTip(b, touch, ms = 2600) {
    const tip = this.el('tip'); clearTimeout(this.tipT);
    tip.innerHTML = b.dataset.tip; tip.hidden = false;
    const r = b.getBoundingClientRect(), tr = tip.getBoundingClientRect();
    if (r.top - tr.height - 10 < 8 && r.left - tr.width - 10 > 8) { // no room above: beside it
      tip.style.left = (r.left - tr.width - 10) + 'px'; tip.style.top = clamp(r.top + r.height / 2 - tr.height / 2, 8, innerHeight - tr.height - 8) + 'px';
    } else {
      tip.style.left = clamp(r.left + r.width / 2 - tr.width / 2, 8, innerWidth - tr.width - 8) + 'px';
      tip.style.top = Math.max(8, r.top - tr.height - 10) + 'px';
    }
    if (touch) this.tipT = setTimeout(() => { tip.hidden = true; }, ms);
  }
  zoomAt(sx, sy, f) {
    const r = this.r, before = r.s2b(sx, sy);
    r.cam.z = clamp(r.cam.z * f, 0.4, 2.2);
    const after = r.s2b(sx, sy);
    r.cam.x += before.x - after.x; r.cam.y += before.y - after.y; r.clampCam();
  }
  onDown(e) {
    if (!this.playing) return;
    Sound.init(); this.el('tip').hidden = true;
    if (e.pointerType === 'touch') {
      this.setTouch(true);
      this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.touches.size >= 2) { this.box = null; this.steer = null; clearTimeout(this.lpT); this.tdown = null; this.pinch = this.pinchState(); this.pinch0 = this.touches.size === 2 ? { ...this.pinch, t: performance.now(), z: this.r.cam.z } : null; return; }
      this.tdown = { x: e.clientX, y: e.clientY, t: performance.now(), moved: false };
      // placing a building: the finger drags the ghost (or the wall line); nothing is built until Place is tapped
      if (this.placing && BUILDINGS[this.placing]) {
        this.tdown.place = true; this.mouseS = { x: e.clientX, y: e.clientY }; this.mouseW = this.r.s2w(e.clientX, e.clientY);
        const d = BUILDINGS[this.placing];
        this.drag = (d.wall || d.trap) && this.wallStart ? { x0: this.wallStart.x, y0: this.wallStart.y, line: true } : null;
        this.updateGhost();
        return;
      }
      // a finger that lands on a selected fighter steers the group: drag out to where they should go
      const hit = this.pick(e.clientX, e.clientY);
      if (hit && hit.cls === 'unit' && !hit.z && this.r.selected.has(hit.id) && this.selUnits.length) { this.tdown.steer = true; return; }
      // hold still to start a selection box
      this.lpT = setTimeout(() => {
        const td = this.tdown; if (!td || td.moved || this.placing) return;
        td.long = true; this.box = { x0: td.x, y0: td.y, x1: td.x, y1: td.y, shift: false };
        if (navigator.vibrate) navigator.vibrate(12);
      }, 380);
      return;
    }
    if (e.pointerType === 'mouse') this.setTouch(false);
    this.mouseS = { x: e.clientX, y: e.clientY };
    if (e.button === 1) { this.pan = { x: e.clientX, y: e.clientY }; e.preventDefault(); return; }
    if (e.button === 2) {
      if (this.placing) { this.cancelTarget(); return; }
      const w = this.r.s2w(e.clientX, e.clientY);
      this.commandAt(w.x, w.y, this.pick(e.clientX, e.clientY), e.shiftKey);
      return;
    }
    if (e.button === 0) {
      if (this.placing) { this.targetDown(e); return; }
      this.box = { x0: e.clientX, y0: e.clientY, x1: e.clientX, y1: e.clientY, shift: e.shiftKey };
    }
  }
  pinchState() { const [a, b] = [...this.touches.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 }; }
  onMove(e) {
    if (!this.playing) return;
    if (e.pointerType === 'touch') {
      if (!this.touches.has(e.pointerId)) return;
      const prev = this.touches.get(e.pointerId);
      this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.touches.size === 2 && this.pinch) {
        const s = this.pinchState(); this.zoomAt(s.cx, s.cy, s.d / this.pinch.d);
        this.r.cam.x -= (s.cx - this.pinch.cx) / this.r.cam.z; this.r.cam.y -= (s.cy - this.pinch.cy) / this.r.cam.z; this.r.clampCam(); this.pinch = s; return;
      }
      const td = this.tdown;
      if (td) {
        if (Math.hypot(e.clientX - td.x, e.clientY - td.y) > 10) td.moved = true;
        if (td.place) { this.mouseS = { x: e.clientX, y: e.clientY }; this.mouseW = this.r.s2w(e.clientX, e.clientY); this.updateGhost(); }
        else if (td.steer) { this.steer = td.moved ? { x: e.clientX, y: e.clientY, mode: this.tapOrder() } : null; }
        else if (td.long && this.box) { this.box.x1 = e.clientX; this.box.y1 = e.clientY; }
        else if (td.moved) { this.r.cam.x -= (e.clientX - prev.x) / this.r.cam.z; this.r.cam.y -= (e.clientY - prev.y) / this.r.cam.z; this.r.clampCam(); }
      }
      return;
    }
    this.mouseS = { x: e.clientX, y: e.clientY };
    if (this.pan) { this.r.cam.x -= (e.clientX - this.pan.x) / this.r.cam.z; this.r.cam.y -= (e.clientY - this.pan.y) / this.r.cam.z; this.pan = { x: e.clientX, y: e.clientY }; this.r.clampCam(); return; }
    if (this.box) { this.box.x1 = e.clientX; this.box.y1 = e.clientY; }
  }
  onUp(e) {
    if (!this.playing) return;
    if (e.pointerType === 'touch') {
      this.touches.delete(e.pointerId); clearTimeout(this.lpT);
      if (this.touches.size < 2) {
        const p0 = this.pinch0, p1 = this.pinch; this.pinch = null; this.pinch0 = null;
        // two fingers tapped together and lifted: deselect
        if (p0 && p1 && performance.now() - p0.t < 300 && Math.abs(this.r.cam.z - p0.z) < 0.03 && Math.hypot(p1.cx - p0.cx, p1.cy - p0.cy) < 14) { this.cancelTarget(); this.select([]); }
      }
      const td = this.tdown; this.tdown = null;
      if (!td) return;
      if (td.steer) {
        const st = this.steer; this.steer = null;
        if (st && td.moved) { const w = this.r.s2w(e.clientX, e.clientY), t = this.pick(e.clientX, e.clientY); this.armed = st.mode === 'amove' ? 'amove' : null; this.commandAt(w.x, w.y, t && t.side === 1 ? t : null); }
        else if (!td.moved && performance.now() - td.t < 700) this.tapAt(e.clientX, e.clientY);
        return;
      }
      if (td.place) return; // the ghost stays where the finger left it, waiting for Place
      if (td.long) {
        const b = this.box; this.box = null;
        if (b && (Math.abs(b.x1 - b.x0) > 12 || Math.abs(b.y1 - b.y0) > 12)) this.boxSelect(b);
        else { const t = this.pick(td.x, td.y); if (t && t.cls === 'unit' && !t.z) this.selectKindOnScreen(t); }
        return;
      }
      if (!td.moved && performance.now() - td.t < 700) this.tapAt(e.clientX, e.clientY);
      return;
    }
    if (e.button === 1) { this.pan = null; return; }
    if (e.button !== 0) return;
    if (this.drag) { this.targetUp(e); return; }
    if (!this.box) return;
    const b = this.box; this.box = null;
    if (Math.abs(b.x1 - b.x0) < 6 && Math.abs(b.y1 - b.y0) < 6) this.clickSelect(b.x0, b.y0, b.shift);
    else this.boxSelect(b);
  }
  onDbl(e) {
    if (!this.playing || this.placing) return;
    const t = this.pick(e.clientX, e.clientY);
    if (!t || t.side !== 0) return;
    const W = this.cv.clientWidth, H = this.cv.clientHeight, onScreen = (x, y) => { const s = this.r.w2s(x, y); return s.x >= 0 && s.y >= 0 && s.x <= W && s.y <= H; };
    if (t.cls === 'unit') this.select(this.g.units.filter(u => !u.z && u.kind === t.kind && onScreen(u.x, u.y)).map(u => u.id), e.shiftKey);
  }
  selectKindOnScreen(t, add) {
    const W = this.cv.clientWidth, H = this.cv.clientHeight, onScreen = (x, y) => { const s = this.r.w2s(x, y); return s.x >= 0 && s.y >= 0 && s.x <= W && s.y <= H; };
    this.select(this.g.units.filter(u => !u.z && u.kind === t.kind && onScreen(u.x, u.y)).map(u => u.id), add);
  }
  // one finger, one tap: aim a targeted command; order selected fighters; or select
  tapAt(sx, sy) {
    const w = this.r.s2w(sx, sy), t = this.pick(sx, sy), now = performance.now();
    if (this.placing) { this.targetDown({ clientX: sx, clientY: sy }); this.cmdSig = ''; return; }
    const last = this.lastTap; this.lastTap = { t: now, id: t && t.id, x: sx, y: sy };
    if (t && t.cls === 'unit' && !t.z && last && last.id === t.id && now - last.t < 380) { this.selectKindOnScreen(t); return; }
    if (this.selUnits.length && (!t || t.side === 1)) { this.armed = this.tapOrder() === 'amove' ? 'amove' : null; this.commandAt(w.x, w.y, t); return; }
    this.clickSelect(sx, sy, false);
  }
  tapOrder() { return this.app.settings.tapOrder || 'amove'; }
  setTouch(on) {
    if (this.touchMode === on) return;
    this.touchMode = on; document.body.classList.toggle('touch', on);
    this.cmdSig = ''; this.sqSig = '';
    if (on) this.mouseS = null;
  }
  pick(sx, sy) {
    const g = this.g, r = this.r, z = r.cam.z;
    let best = null, bd = -1e9;
    for (const u of g.units) {
      if (!g.visible(u)) continue;
      const s = r.w2s(u.x, u.y), big = defOf(u).big || 1, lift = u.flier ? 28 * z : 0;
      const dx = sx - s.x, dy = sy - (s.y - lift);
      if (this.touchMode) {
        // fingers are blunt: a wider target, and the sprite nearest the fingertip wins
        const hw = Math.max(20, 14 * big * z), top = Math.max(46, 42 * big * z);
        if (Math.abs(dx) < hw && dy < Math.max(16, 10 * z) && dy > -top) { const d = -Math.hypot(dx, dy + 16 * big * z) + (u.z ? 0 : 6); if (d > bd) { bd = d; best = u; } }
      } else if (Math.abs(dx) < 12 * big * z && dy < 8 * z && dy > -38 * big * z) { const d = u.x + u.y + (u.z ? 0 : 0.01); if (d > bd) { bd = d; best = u; } }
    }
    if (best) return best;
    const w = r.s2w(sx, sy), tx = Math.floor(w.x), ty = Math.floor(w.y);
    for (const b of g.blds) {
      if (!g.visible(b)) continue;
      if (tx >= b.x && tx < b.x + b.w && ty >= b.y && ty < b.y + b.h) return b;
    }
    for (const b of g.blds) {
      if (!g.visible(b) || b.w === 1) continue;
      const c = r.w2s(b.x + b.w / 2, b.y + b.h / 2);
      if (Math.abs(sx - c.x) < 26 * z * b.w / 2 && sy < c.y && sy > c.y - (b.kind === 'hall' ? 140 : b.w * 30) * z) return b;
    }
    return null;
  }
  clickSelect(sx, sy, add) {
    const t = this.pick(sx, sy);
    if (!t) { if (!add) this.select([]); return; }
    if (add && t.cls === 'unit' && !t.z) {
      const i = this.sel.indexOf(t.id);
      this.select(i >= 0 ? this.sel.filter(x => x !== t.id) : [...this.selUnits.map(u => u.id), t.id]);
      return;
    }
    this.select([t.id]);
  }
  boxSelect(b) {
    const x0 = Math.min(b.x0, b.x1), x1 = Math.max(b.x0, b.x1), y0 = Math.min(b.y0, b.y1), y1 = Math.max(b.y0, b.y1);
    const ids = this.g.units.filter(u => !u.z && (() => { const s = this.r.w2s(u.x, u.y); return s.x >= x0 && s.x <= x1 && s.y - 14 >= y0 - 14 && s.y - 14 <= y1; })()).map(u => u.id);
    if (!ids.length && !b.shift) { this.select([]); return; }
    this.select(b.shift ? [...new Set([...this.selUnits.map(u => u.id), ...ids])] : ids);
  }
  select(ids) {
    this.sel = ids.filter(id => this.g.ents.has(id));
    this.r.selected = new Set(this.sel);
    if (this.sel.length) Sound.play('select');
    this.mode = 'ctx'; this.selSig = ''; this.cmdSig = '';
  }
  // right-click
  commandAt(x, y, target, queue) {
    const g = this.g;
    const bl = this.selBld;
    if (bl && bl.kind === 'barracks') { bl.rally = { x, y }; this.r.ping(x, y); Sound.play('order'); return; }
    const us = this.selUnits; if (!us.length) return;
    if (target && target.side === 1) { g.order(us.map(u => u.id), 'attack', x, y, target.id); this.r.ping(target.cls === 'bld' ? target.x + 1 : target.x, target.cls === 'bld' ? target.y + 1 : target.y, '#ff8a6a'); }
    else { g.orderGroup(us.map(u => u.id), this.armed === 'amove' ? 'amove' : 'move', x, y); this.r.ping(x, y, this.armed === 'amove' ? '#ff8a6a' : '#8ff0ff'); }
    this.armed = null;
    Sound.play('order');
    if (this.touchMode && navigator.vibrate) navigator.vibrate(8);
  }
  // placing a building / aiming the flare / attack-move target
  targetDown(e) {
    const w = this.r.s2w(e.clientX, e.clientY);
    if (this.placing === 'flare') { const err = this.g.flare(w.x, w.y); if (err) this.err(err); else this.placing = null; this.cmdSig = ''; return; }
    if (this.placing === 'amove') { this.armed = 'amove'; this.commandAt(w.x, w.y, this.pick(e.clientX, e.clientY)); this.placing = null; return; }
    if (this.placing === 'rally') { const b = this.selBld; if (b) b.rally = { x: w.x, y: w.y }; this.r.ping(w.x, w.y); this.placing = null; return; }
    const d = BUILDINGS[this.placing]; if (!d) return;
    this.drag = { x0: this.ghostAnchor(w).x, y0: this.ghostAnchor(w).y, line: !!(d.wall || d.trap) };
    this.updateGhost();
  }
  targetUp() {
    const tiles = this.ghostTiles || [], kind = this.placing; this.drag = null;
    if (!kind || !BUILDINGS[kind]) return;
    let placed = 0, err = '';
    for (const t of tiles) { const e2 = this.g.place(kind, t.x, t.y); if (e2) err = err || e2; else placed++; }
    if (!placed && err) this.err(err);
    if (placed && !this.keys.has('Shift') && !BUILDINGS[kind].wall && !BUILDINGS[kind].trap && kind !== 'lamp') { /* keep placing: right-click or Esc to stop */ }
    this.cmdSig = '';
    this.updateGhost();
  }
  ghostAnchor(w) { const d = BUILDINGS[this.placing]; return { x: Math.floor(w.x - d.w / 2 + 0.5), y: Math.floor(w.y - d.h / 2 + 0.5) }; }
  updateGhost() {
    if (!this.placing || !BUILDINGS[this.placing] || !this.mouseW) { this.ghostTiles = null; return; }
    const a = this.ghostAnchor(this.mouseW);
    if (this.drag && this.drag.line) {
      // a 4-connected run of tiles, so walls knit together
      const out = [], x0 = this.drag.x0, y0 = this.drag.y0, x1 = a.x, y1 = a.y;
      let x = x0, y = y0; out.push({ x, y });
      const dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0), sx = Math.sign(x1 - x0), sy = Math.sign(y1 - y0);
      let err = dx - dy, guard = 0;
      while ((x !== x1 || y !== y1) && guard++ < 200) {
        const e2 = 2 * err;
        if (e2 > -dy && (e2 < dx ? Math.abs(e2 + dy) <= Math.abs(e2 - dx) : true)) { err -= dy; x += sx; }
        else { err += dx; y += sy; }
        out.push({ x, y });
      }
      this.ghostTiles = out;
    } else this.ghostTiles = [a];
  }
  cancelTarget() { this.placing = null; this.drag = null; this.wallStart = null; this.ghostTiles = null; this.armed = null; this.cmdSig = ''; this.cv.classList.remove('target'); }
  startPlacing(kind) {
    const d = BUILDINGS[kind];
    if (d && d.needs && !this.g.has(d.needs)) { this.err(`Needs ${RESEARCH[d.needs].name}. Research it at the Lantern Hall.`); return; }
    this.placing = kind; this.drag = null; this.wallStart = null; this.cv.classList.add('target'); this.cmdSig = '';
    if (this.touchMode) { this.mouseS = { x: this.cv.clientWidth * (innerWidth > innerHeight ? 0.42 : 0.5), y: this.cv.clientHeight * 0.48 }; this.mouseW = this.r.s2w(this.mouseS.x, this.mouseS.y); this.updateGhost(); }
    Sound.play('click');
  }
  err(msg) { this.toast(msg, 'bad'); Sound.play('error'); }

  // ── actions from buttons and keys ──────────────────────
  act(a, arg) {
    const g = this.g;
    switch (a) {
      case 'build': this.startPlacing(arg); break;
      case 'palette': this.mode = this.mode === 'build' ? 'ctx' : 'build'; this.cmdSig = ''; break;
      case 'rsmenu': this.mode = 'research'; this.cmdSig = ''; break;
      case 'back': this.mode = 'ctx'; this.cancelTarget(); this.cmdSig = ''; break;
      case 'amove': this.placing = 'amove'; this.cv.classList.add('target'); break;
      case 'stop': g.order(this.sel, 'stop'); Sound.play('order'); break;
      case 'hold': g.order(this.sel, 'hold'); Sound.play('order'); break;
      case 'train': { const e = g.train(this.selBld, arg); if (e) this.err(e); this.selSig = ''; break; }
      case 'rally': this.placing = 'rally'; this.cv.classList.add('target'); break;
      case 'research': { const err = g.researchErr(arg); if (err || !g.doResearch(arg)) this.err(err || 'Can’t learn that now'); this.cmdSig = ''; break; }
      case 'flare': if (g.flareCd > 0) this.err('The flare gun is reloading'); else if (!g.canAfford(FLARE.cost)) this.err('Not enough coin'); else { this.placing = 'flare'; this.cv.classList.add('target'); } break;
      case 'demolish': { const b = this.selBld; if (b) { g.demolish(b); this.select([]); } break; }
      case 'idle': this.nextIdle(); break;
      case 'tapmode': this.app.settings.tapOrder = this.tapOrder() === 'amove' ? 'move' : 'amove'; this.app.applySettings(); this.toast(this.tapOrder() === 'amove' ? 'Taps now attack-move' : 'Taps now just move', ''); break;
      case 'deselect': this.cancelTarget(); this.select([]); this.mode = 'ctx'; break;
      case 'allf': this.select(g.units.filter(u => !u.z).map(u => u.id)); break;
      case 'upgrade': { const b = this.selBld; if (b) { const e = g.upgrade(b); if (e) this.err(e); this.cmdSig = ''; this.selSig = ''; } break; }
      case 'unitup': { const [kind, track] = arg.split(':'); const e = g.buyUnitUp(kind, track); if (e) this.err(e); this.cmdSig = ''; this.selSig = ''; break; }
    }
    this.cmdSig = '';
  }
  onKey(e) {
    if (e.key === 'F1') { e.preventDefault(); if (this.playing) this.app.openHelp(); return; }
    if (!this.playing) { if (e.key === 'Escape' && this.app.state === 'paused') this.app.closePause(); return; }
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
    this.keys.add(e.key);
    const k = e.key.length === 1 ? e.key.toUpperCase() : e.key;
    if (k === 'Escape') { if (this.placing) this.cancelTarget(); else if ((this.mode === 'build' || this.mode === 'research') && this.sel.length) { this.mode = 'ctx'; this.cmdSig = ''; } else if (this.sel.length) this.select([]); else this.app.openPause(); return; }
    if (k === ' ' || k === 'P') { e.preventDefault(); this.app.togglePause(); return; }
    if (/^[0-9]$/.test(k)) {
      if (e.ctrlKey || e.metaKey) { e.preventDefault(); this.groups[k] = this.selUnits.map(u => u.id); this.toast(`Group ${k} set`, ''); return; }
      const ids = (this.groups[k] || []).filter(id => this.g.ents.has(id)); if (!ids.length) return;
      const now = performance.now();
      if (this.lastGroup === k && now - this.lastGroupT < 350) { const u = this.g.ents.get(ids[0]); this.r.centerOn(u.x, u.y); }
      this.lastGroup = k; this.lastGroupT = now; this.select(ids); return;
    }
    if (k === 'Tab') { e.preventDefault(); this.select(this.g.units.filter(u => !u.z).map(u => u.id)); return; }
    if (k === 'Home' || k === 'H' && !this.selUnits.length) { const h = this.g.hall; if (h) this.r.centerOn(h.x + 1.5, h.y + 1.5); return; }
    if (k === '.') { this.nextIdle(); return; }
    if (k === 'Delete' || k === 'Backspace') { if (this.selBld) this.act('demolish'); return; }
    if (k === '+' || k === '=') { this.app.cycleSpeed(1); return; }
    if (k === '-') { this.app.cycleSpeed(-1); return; }
    // the command tablet: whatever is showing answers to its letters
    this.renderCmds();
    const btn = [...this.el('cmds').querySelectorAll('button[data-key]')].find(b => b.dataset.key === k);
    if (btn && !btn.disabled) { e.preventDefault(); this.act(btn.dataset.act, btn.dataset.arg); }
  }
  nextIdle() {
    const idle = this.g.units.filter(u => !u.z && u.order.type === 'idle' && !u.tid);
    if (!idle.length) { this.toast('No idle fighters', ''); return; }
    this.idleK = ((this.idleK || 0) + 1) % idle.length;
    const u = idle[this.idleK]; this.select([u.id]); this.r.centerOn(u.x, u.y);
  }

  // on a touchscreen: what is being placed or aimed, with Place and Cancel
  updatePlacebar() {
    const pb = this.el('placebar'), g = this.g, kind = this.placing;
    if (!this.touchMode || !kind) { if (!pb.hidden) pb.hidden = true; this.pbSig = ''; return; }
    const d = BUILDINGS[kind]; let text, ok = false, line = false, step2 = false;
    if (d) {
      const tiles = this.ghostTiles || [];
      const good = tiles.filter(t => !g.placeError(kind, t.x, t.y)).length;
      const err = tiles.length && !good ? g.placeError(kind, tiles[0].x, tiles[0].y) : '';
      ok = good > 0;
      line = !!(d.wall || d.trap); step2 = line && !!this.wallStart;
      const what = `${d.name}${tiles.length > 1 ? ` ×${good}` : ''}`;
      text = err ? `<b class="bad">${err}</b>` : !line ? `${what}: drag to move it` : step2 ? `${what}: drag to where it ends` : `${d.name}: drag to where it starts`;
    } else text = kind === 'amove' ? 'Tap where to attack-move' : kind === 'rally' ? 'Tap to set the rally point' : 'Tap where the flare should land';
    const sig = kind + text + ok + step2;
    if (sig === this.pbSig) return; this.pbSig = sig;
    this.el('pb-text').innerHTML = text;
    const go = this.el('pb-go'), st = this.el('pb-start');
    st.hidden = !line || step2; st.disabled = false; // a line may start on an existing piece, to carry a wall on from its end
    go.hidden = !d || (line && !step2); go.disabled = !ok;
    this.el('pb-back').hidden = !step2;
    pb.hidden = false;
  }
  updateSquads() {
    const el = this.el('squads');
    if (!this.touchMode) { if (!el.hidden) el.hidden = true; return; }
    const g = this.g, sel = this.r.selected;
    const all = g.units.filter(u => !u.z);
    const parts = [['all', 'All', all.length, all.length && all.every(u => sel.has(u.id))]];
    let spare = false; // squads in use, then one empty slot to save into
    for (const k of ['1', '2', '3', '4']) {
      const ids = (this.groups[k] || []).filter(id => g.ents.has(id));
      if (!ids.length) { if (spare) continue; spare = true; }
      parts.push([k, k, ids.length, ids.length > 0 && ids.length === sel.size && ids.every(id => sel.has(id))]);
    }
    const sig = JSON.stringify(parts);
    if (sig === this.sqSig) return; this.sqSig = sig;
    el.innerHTML = parts.map(([k, l, n, on]) => `<button data-sq="${k}" class="${on ? 'on' : ''}${n ? '' : ' empty'}" aria-label="${k === 'all' ? 'All fighters' : 'Squad ' + k}">${l}${n ? `<i>${n}</i>` : ''}</button>`).join('');
    el.hidden = false;
  }
  // ── per-frame update ──────────────────────────────────
  update(dt) {
    const g = this.g; if (!g) return;
    this.mouseW = this.mouseS ? this.r.s2w(this.mouseS.x, this.mouseS.y) : null;
    if (this.placing && BUILDINGS[this.placing]) this.updateGhost();
    this.updatePlacebar();
    this.updateSquads();
    if (this.mouseS && !this.box) { const p = this.pick(this.mouseS.x, this.mouseS.y); this.hoverId = p ? p.id : null; }
    // camera: keys and screen edges
    const sp = 900 * dt / this.r.cam.z;
    let dx = 0, dy = 0;
    if (this.keys.has('ArrowLeft')) dx -= sp; if (this.keys.has('ArrowRight')) dx += sp;
    if (this.keys.has('ArrowUp')) dy -= sp; if (this.keys.has('ArrowDown')) dy += sp;
    if (this.app.settings.edgePan && this.mouseS && !this.pan && !this.touchMode && document.hasFocus()) {
      const m = 8, W = innerWidth, H = innerHeight, s = this.mouseS;
      if (s.x <= m) dx -= sp; if (s.x >= W - m) dx += sp; if (s.y <= m) dy -= sp; if (s.y >= H - m) dy += sp;
    }
    if (dx || dy) { this.r.cam.x += dx; this.r.cam.y += dy; this.r.clampCam(); }
    // alerts from the simulation
    for (const a of g.alerts) {
      this.toast(a.msg, a.kind, a.x != null ? { x: a.x, y: a.y } : null);
      if (a.ping && a.x != null) { (this.r.miniPings = this.r.miniPings || []).push({ x: a.x, y: a.y, t: 0 }); this.lastAlert = { x: a.x, y: a.y }; }
    }
    g.alerts.length = 0;
    this.sel = this.sel.filter(id => g.ents.has(id)); this.r.selected = new Set(this.sel);
    this.hudT -= dt;
    if (this.hudT <= 0) { this.hudT = 0.2; this.renderTop(); this.renderSel(); this.renderCmds(); }
    this.r.drawMinimap(this.mctx, this.mini.width, this.mini.height);
  }
  toast(msg, kind, at) {
    const box = this.el('alerts');
    const d = document.createElement('div'); d.className = 'alert ' + (kind || ''); d.textContent = msg;
    if (at) d.onclick = () => this.r.centerOn(at.x, at.y);
    box.prepend(d);
    while (box.children.length > 4) box.lastChild.remove();
    setTimeout(() => { d.classList.add('out'); setTimeout(() => d.remove(), 700); }, 4200);
  }
  renderHint() {
    const h = this.el('hint');
    h.hidden = !this.hintsOn;
    if (this.hintsOn) this.el('hint-text').innerHTML = HINTS[this.hintIdx];
  }
  renderTop() {
    const g = this.g, E = g.econ;
    for (const k of RES) {
      this.el('r-' + k).textContent = Math.floor(g.res[k]);
      const r = E.rate[k]; this.el('rr-' + k).textContent = r > 0.005 ? `+${(r * 60).toFixed(0)}/m` : '';
    }
    const pe = this.el('r-pop'); pe.textContent = `${E.pop}`; this.el('r-need').textContent = `/${E.need} needed`;
    pe.parentElement.classList.toggle('warn', E.need > E.pop);
    const free = E.food - E.foodUse;
    this.el('r-food').textContent = `${free >= 0 ? '+' : ''}${free}`; this.el('r-food2').textContent = `${E.foodUse}/${E.food}`;
    this.el('r-food').parentElement.classList.toggle('warn', free < 0);
    const clock = this.el('clock');
    const total = g.nights;
    if (g.phase === 'night') { clock.innerHTML = g.horde && g.horde.final && g.phaseT <= 0 ? `<b>Last night</b> · ${g.units.filter(u => u.z && u.horde).length} of the horde left · dawn in ${fmtTime(60 + g.phaseT)}` : `<b>Night ${g.day}</b>/${total} · dawn in ${fmtTime(g.phaseT)}`; clock.className = 'night'; }
    else if (g.day > total) { clock.innerHTML = '<b>Dawn</b>'; clock.className = ''; }
    else { clock.innerHTML = `Day ${g.day} · <b>night ${g.day}/${total}</b> in ${fmtTime(g.phaseT)}`; clock.className = g.phaseT < g.warnAt() ? 'dusk' : ''; }
    const pz = this.el('pausedTag'); pz.hidden = !this.app.paused;
  }
  // ── portraits (drawn once per kind) ───────────────────
  portrait(kind, z) {
    const key = (z ? 'z:' : 'u:') + kind;
    if (this.portraits.has(key)) return this.portraits.get(key);
    const c = document.createElement('canvas'); c.width = 84; c.height = 110;
    const x = c.getContext('2d'), big = z ? (ZOMBIES[kind].big || 1) : 1;
    x.translate(42, 96); const s = 2.6 / Math.max(1, big * 0.8); x.scale(s, s);
    const fake = { kind, z, id: 3, face: 1, anim: 0, moving: false, lunge: 0, flier: z && ZOMBIES[kind].flier };
    if (fake.flier) x.translate(0, -6);
    this.r.sprite(x, fake);
    const url = c.toDataURL(); this.portraits.set(key, url); return url;
  }
  bldPortrait(kind) {
    const key = 'b:' + kind;
    if (this.portraits.has(key)) return this.portraits.get(key);
    const d = kind === 'nest' ? NEST : BUILDINGS[kind];
    const c = document.createElement('canvas'); c.width = 120; c.height = 120;
    const x = c.getContext('2d'), s = d.w === 1 ? 1.5 : d.w === 2 ? 0.95 : 0.62;
    x.translate(60, kind === 'hall' ? 108 : 92); x.scale(s, s);
    const fake = { kind, x: 0, y: 0, w: d.w, h: d.h, built: 1, side: 0, id: 1, queue: [], infect: 0, face: 1, cd: 0 };
    const R = this.r, saved = { w2b: R.w2b, g: R.g, parts: R.parts };
    // draw around the origin with a stub world
    R.w2b = (wx, wy) => ({ x: (wx - wy - (d.w - d.h) / 2) * TW / 2, y: (wx + wy - (d.w + d.h) / 2) * TH / 2 });
    R.g = Object.assign(Object.create(Object.getPrototypeOf(saved.g)), saved.g, { dark: 0, bAt: () => null, units: [] });
    R.parts = [];
    try { R.drawBld(x, fake, { x: 0, y: 0 }, 0); } catch (err) { /* ignore */ }
    R.w2b = saved.w2b; R.g = saved.g; R.parts = saved.parts;
    const url = c.toDataURL(); this.portraits.set(key, url); return url;
  }
  renderSel() {
    const g = this.g, box = this.el('sel');
    const es = this.sel.map(id => g.ents.get(id)).filter(Boolean);
    const sig = es.map(e => `${e.id}:${Math.round(e.hp)}:${e.built}:${e.lv || 0}:${e.up ? (e.up.t / e.up.total).toFixed(2) : ''}:${e.rank || 0}:${e.kills || 0}:${e.queue ? e.queue.map(q => q.kind + (q.t / q.total).toFixed(1)).join() : ''}:${e.infect ? e.infect.toFixed(2) : ''}:${e.tid}`).join('|') + Math.floor(g.time / 2) + g.econ.eff;
    if (sig === this.selSig) return; this.selSig = sig;
    if (!es.length) {
      const E = g.econ;
      box.innerHTML = `<div class="col1"><h3>${BIOMES[g.biome].name}</h3>
        <p class="sub">${g.phase === 'night' ? 'Night. Hold the walls.' : g.nextHorde ? 'Dusk is coming. Get ready.' : 'Day. Build, scout, salvage.'}</p>
        <div class="stats"><span>Colonists <b>${E.pop}</b></span><span>Work needs <b>${E.need}</b></span><span>Efficiency <b class="${E.eff < 1 ? 'bad' : ''}">${Math.round(E.eff * 100)}%</b></span><span>Fighters <b>${g.units.filter(u => !u.z).length}</b></span><span>Dead slain <b>${g.stats.kills}</b></span></div>
        <p class="desc">${E.eff < 1 ? 'Not enough colonists to staff every building: build Shacks (and Farms to feed them).' : 'Left-drag to select fighters. Right-click to move or attack. Pick a building on the tablet to place it.'}</p></div>`;
      return;
    }
    if (es.length === 1) {
      const e = es[0], d = defOf(e);
      const img = e.cls === 'bld' ? this.bldPortrait(e.kind) : this.portrait(e.kind, e.z);
      let stats = '', extra = '';
      if (e.cls === 'unit') {
        if (e.z) stats = `<span>Health <b>${Math.ceil(e.hp)}/${Math.ceil(e.maxhp)}</b></span><span>Damage <b>${d.dmg}</b></span><span>Range <b>${d.range}</b></span>${d.armor ? `<span>Armour <b>${d.armor}</b></span>` : ''}<span>Speed <b>${d.speed}</b></span>`;
        else {
          const nz = g.uNoise(e), arm = g.uArmor(e), r1 = n => Math.round(n * 10) / 10;
          stats = `<span>Health <b>${Math.ceil(e.hp)}/${Math.ceil(e.maxhp)}</b></span><span>Damage <b>${r1(g.uDmg(e))}</b></span><span>Range <b>${r1(g.uRange(e))}</b></span>${arm ? `<span>Armour <b>${arm}</b></span>` : ''}<span>Speed <b>${d.speed}</b></span><span>Noise <b>${nz ? r1(nz) + ' tiles' : 'silent'}</b></span><span>Kills <b>${e.kills || 0}</b></span>`;
        }
        if (e.z) extra = `<p class="sub">${e.state === 'idle' ? 'Dormant. Noise will wake it.' : e.state === 'lure' ? 'Drawn by noise.' : 'Hunting.'}</p>`;
        else {
          const rk = e.rank || 0, nx = RANKS[rk + 1];
          extra = `<p class="sub"><span class="rank">${'▲'.repeat(rk) || '·'} ${RANKS[rk].name}</span>${nx ? ` · ${Math.max(0, nx.kills - (e.kills || 0))} more kills to ${nx.name}` : ''} · ${e.order.type === 'hold' ? 'Holding position' : e.tid ? 'Fighting' : e.order.type === 'idle' ? 'Standing guard' : 'Moving'}</p>`;
        }
      } else {
        const barm = (d.armor || 0) + (e.side === 0 ? g.bmod(e, 'armor') : 0);
        stats = `<span>Health <b>${Math.ceil(e.hp)}/${Math.ceil(e.maxhp)}</b></span>${barm ? `<span>Armour <b>${barm}</b></span>` : ''}`;
        if (e.side === 0) {
          if (e.built < 1) extra += `<p class="sub">Building… ${Math.round(e.built * 100)}%</p>`;
          if (BUP[e.kind]) extra += `<p class="sub"><span class="rank">Tier ${(e.lv || 0) + 1}/${BUP[e.kind].length + 1}${e.lv ? ': ' + BUP[e.kind][e.lv - 1].name : ''}</span>${e.up ? ` · upgrading to ${BUP[e.kind][e.lv || 0].name}… ${Math.round(e.up.t / e.up.total * 100)}%` : ''}</p>`;
          if (d.workers) stats += `<span>Workers <b>${d.workers}</b></span>`;
          if (d.per) for (const k in d.per) stats += `<span>Output <b>+${(d.per[k] * e.nearCount * g.econ.eff * g.bmod(e, 'prod') * 60).toFixed(0)} ${k}/min</b> from ${e.nearCount} tiles</span>`;
          if (d.food > 0) { const f = (d.foodPer ? Math.min(d.foodMax + g.bmod(e, 'foodMax'), d.food + d.foodPer * e.nearCount) : d.food) * g.bmod(e, 'food'); stats += `<span>Food <b>+${Math.floor(f * (d.workers ? g.econ.eff : 1))}</b></span>`; }
          if (d.pop) stats += `<span>Houses <b>${(e.kind === 'shack' && g.has('cottages') ? 6 : d.pop) + g.bmod(e, 'pop')}</b></span>`;
          if (d.food < 0) stats += `<span>Eats <b>${-d.food}</b></span>`;
          if (d.atk) { const dm = d.atk.dmg * (e.kind === 'tower' && g.has('fletching') ? 1.4 : 1) * g.bmod(e, 'dmg'), rate = 60 / (d.atk.cd * g.bmod(e, 'cd')); stats += `<span>Damage <b>${Math.round(dm)}</b></span><span>Range <b>${Math.round(g.bRange(e) * 10) / 10}</b></span><span>Shots <b>${Math.round(rate)}/min</b></span>`; }
          if (d.noise) stats += `<span>Noise <b>${Math.round(d.noise * g.bmod(e, 'noise') * 10) / 10} tiles</b></span>`;
          if (e.infect > 0.01) extra += `<p class="sub bad">Infection ${Math.round(e.infect * 100)}%: clear the dead off it!</p>`;
          if (d.workers && g.econ.eff < 1) extra += `<p class="sub bad">Short of workers: running at ${Math.round(g.econ.eff * 100)}%.</p>`;
          if (e.queue && e.queue.length) extra += `<div class="queue">${e.queue.map((q, i) => `<button class="chip" data-q="${i}" data-tip="Cancel (refund)"><img src="${this.portrait(q.kind)}" alt=""><i style="width:${i ? 0 : Math.round(q.t / q.total * 100)}%"></i></button>`).join('')}</div>`;
        }
      }
      const hp = e.hp / e.maxhp;
      box.innerHTML = `<div class="portrait"><img src="${img}" alt=""></div><div class="col1"><h3>${d.name}</h3>${extra}<div class="hpbar"><i style="width:${hp * 100}%;${e.z ? 'background:#9ab860' : ''}"></i></div><div class="stats">${stats}</div><p class="desc">${d.desc || ''}</p></div>`;
      return;
    }
    const counts = {};
    for (const e of es) if (e.cls === 'unit') (counts[e.kind] = counts[e.kind] || []).push(e);
    box.innerHTML = `<div class="col1"><h3>${es.length} fighters</h3><div class="group">${es.slice(0, 24).map(e => `<button class="chip" data-id="${e.id}" data-tip="${defOf(e).name}"><img src="${this.portrait(e.kind, e.z)}" alt=""><i class="hp" style="width:${Math.round(e.hp / e.maxhp * 100)}%"></i></button>`).join('')}</div></div>`;
  }
  btn(o) {
    const off = o.off ? ' off' : '', lock = o.lock ? ' lock' : '', on = o.on ? ' on' : '';
    const inner = o.img ? `<img src="${o.img}" alt="">` : svg(o.icon);
    return `<button class="cb${off}${lock}${on}" data-act="${o.act}" ${o.arg ? `data-arg="${o.arg}"` : ''} ${o.key ? `data-key="${o.key}"` : ''} data-tip="${esc(o.tip)}" aria-label="${esc(o.label || '')}">${inner}${o.key ? `<span class="k">${o.key}</span>` : ''}${o.c ? `<span class="c">${o.c}</span>` : ''}${o.cd ? `<span class="cd" style="height:${o.cd}%"></span>` : ''}</button>`;
  }
  // the Upgrade button for a selected building: next tier, its cost (per segment for a wall line), what it does
  upBtn(b) {
    const g = this.g, I = g.upgradeInfo(b), d = BUILDINGS[b.kind];
    if (!I) return '';
    const tiers = BUP[b.kind];
    if (I.max) return `<button class="cb rs up known" data-act="upgrade" data-key="U" data-tip="${esc(`<h4>${tiers[tiers.length - 1].name}</h4><p class="good">Fully upgraded</p>`)}">${svg('upgrade')}<span class="k">U</span><span class="lbl">Max tier</span>${pips(I.lv, tiers.length)}</button>`;
    const line = I.n > 1 ? `<p class="dim">Upgrades all ${I.n} connected segments of this line: ${costShort(I.tier.cost, 1)} each.</p>` : '';
    const tip = `<h4>${I.tier.name} <kbd>U</kbd></h4><div>${costHtml(costTimes(I.tier.cost, I.n), g)} · ${I.tier.time}s</div><p>${I.tier.desc}</p>${line}<p class="dim">Tier ${I.lv + 2} of ${tiers.length + 1}. ${d.name} keeps working while it upgrades.</p>${I.err && !I.err.startsWith('Not enough') ? `<p class="bad">${I.err}.</p>` : ''}`;
    const cls = I.err ? (I.err.startsWith('Not enough') ? ' off' : ' lock') : '';
    return `<button class="cb rs up${cls}" data-act="upgrade" data-key="U" data-tip="${esc(tip)}">${svg('upgrade')}<span class="k">U</span><span class="lbl">${b.up ? 'Upgrading…' : I.tier.name}</span>${pips(I.lv, tiers.length)}</button>`;
  }
  renderCmds() {
    const g = this.g, box = this.el('cmds');
    const b = this.selBld, us = this.selUnits;
    const palette = this.mode === 'build' || (!us.length && !b);
    const sig = [palette, this.mode, this.placing, b ? b.id + ':' + b.built : '', this.sel.join(','), Math.floor(g.flareCd), RES.map(k => Math.floor(g.res[k] / 5)).join(), Object.keys(g.research).join(), g.econ.food - g.econ.foodUse, b ? (b.lv || 0) + (b.up ? 'u' : '') : '', g.hallLv(), g.barracksLv(), Object.values(g.uup).map(o => o.arms + '' + o.armour).join()].join('|');
    if (sig === this.cmdSig) return; this.cmdSig = sig;
    box.classList.remove('many');
    const h = [];
    if (palette) {
      for (const kind of BUILD_ORDER) {
        const d = BUILDINGS[kind], lock = d.needs && !g.has(d.needs), short = !g.canAfford(d.cost);
        const tip = `<h4>${d.name} <kbd>${d.key}</kbd></h4><div>${costHtml(d.cost, g)}</div><p>${d.desc}</p>${d.workers ? `<p class="dim">Needs ${d.workers} worker${d.workers > 1 ? 's' : ''}.</p>` : ''}${lock ? `<p class="bad">Research ${RESEARCH[d.needs].name} first.</p>` : ''}`;
        h.push(this.btn({ act: 'build', arg: kind, key: d.key, img: this.bldPortrait(kind), tip, lock, off: short && !lock, on: this.placing === kind, c: costShort(d.cost), label: d.name }));
      }
      h.push(this.btn({ act: 'flare', key: 'V', icon: 'flare', tip: `<h4>Flare <kbd>V</kbd></h4><div>${costHtml(FLARE.cost, g)}</div><p>Fire a burning flare anywhere. Its light and noise pull every dead thing within ${g.flareStat('radius')} tiles toward it for ${Math.round(g.flareStat('dur'))} seconds. Use it to lead a horde into a kill zone, or away from a weak wall.</p>`, off: g.flareCd > 0 || !g.canAfford(FLARE.cost), cd: g.flareCd > 0 ? g.flareCd / g.flareStat('cd') * 100 : 0, c: '25c' }));
      if (us.length || b) h.push(this.btn({ act: 'back', key: 'B', icon: 'back', tip: '<h4>Back <kbd>B</kbd></h4>' }));
      else h.push(this.btn({ act: 'allf', icon: 'group', tip: '<h4>All fighters <kbd>Tab</kbd></h4><p>Select every fighter you have.</p>' }));
    } else if (us.length) {
      if (this.touchMode) {
        const am = this.tapOrder() === 'amove';
        h.push(this.btn({ act: 'tapmode', icon: am ? 'amove' : 'walk', label: am ? 'Fight on' : 'Just go', on: am,
          tip: `<h4>${am ? 'Taps attack-move' : 'Taps just move'}</h4><p>${am ? 'Fighters you send fight anything they meet on the way.' : 'Fighters you send ignore the dead until they arrive. Use it to pull back.'} Tap to switch.</p>` }));
      } else h.push(this.btn({ act: 'amove', key: 'A', icon: 'amove', tip: '<h4>Attack-move <kbd>A</kbd></h4><p>Walk there, fighting anything met on the way.</p>' }));
      h.push(this.btn({ act: 'stop', key: 'S', icon: 'stop', tip: '<h4>Stop <kbd>S</kbd></h4><p>Stand guard here.</p>' }));
      h.push(this.btn({ act: 'hold', key: 'H', icon: 'hold', tip: '<h4>Hold position <kbd>H</kbd></h4><p>Never move; only fight what comes in range. Good on a wall line.</p>' }));
      h.push(this.btn({ act: 'idle', key: '.', icon: 'select', tip: '<h4>Next idle fighter <kbd>.</kbd></h4>' }));
      h.push(this.btn({ act: 'palette', key: 'B', icon: 'build', tip: '<h4>Build <kbd>B</kbd></h4><p>Open the building tablet.</p>' }));
      h.push(this.btn({ act: 'deselect', icon: 'deselect', tip: '<h4>Deselect <kbd>Esc</kbd></h4>' }));
    } else if (b && b.side === 0) {
      if (b.kind === 'hall') {
        if (this.mode === 'research') {
          // what is left to learn: what can be learned now first, then what later Hall tiers open
          const left = RESEARCH_ORDER.filter(k => !g.research[k]);
          const open = left.filter(k => (RESEARCH[k].hall || 0) <= g.hallLv()), later = left.filter(k => (RESEARCH[k].hall || 0) > g.hallLv()).sort((a, z) => RESEARCH[a].hall - RESEARCH[z].hall);
          [...open, ...later].forEach((key, i) => {
            const R = RESEARCH[key], err = g.researchErr(key), hk = 'QWERTYUIOPASDFGHJKL'[i] || '';
            const lock = err && !err.startsWith('Not enough');
            const tip = `<h4>${R.name} <kbd>${hk}</kbd></h4><div>${costHtml(R.cost, g)}</div><p>${R.desc}</p>${lock ? `<p class="bad">${err}.</p>` : ''}`;
            h.push(`<button class="cb rs${lock ? ' lock' : err ? ' off' : ''}" data-act="research" data-arg="${key}" data-key="${hk}" data-tip="${esc(tip)}">${svg('research')}<span class="k">${hk}</span><span class="lbl">${R.name}</span></button>`);
          });
          if (!left.length) h.push(`<button class="cb rs known" data-tip="${esc('<h4>Everything is known</h4>')}">${svg('research')}<span class="lbl">All learned</span></button>`);
          h.push(this.btn({ act: 'back', key: 'B', icon: 'back', tip: '<h4>Back <kbd>B</kbd></h4>' }));
          box.classList.add('many'); box.innerHTML = h.join(''); return;
        }
        const left = RESEARCH_ORDER.filter(k => !g.research[k]), ready = left.filter(k => !g.researchErr(k)).length;
        const known = RESEARCH_ORDER.filter(k => g.research[k]).map(k => RESEARCH[k].name);
        h.push(`<button class="cb rs${left.length ? '' : ' known'}" data-act="rsmenu" data-key="R" data-tip="${esc(`<h4>Research <kbd>R</kbd></h4><p>${left.length ? `${left.length} left to learn, ${ready} you can afford now.` : 'Everything is known.'}</p>${known.length ? `<p class="dim">Known: ${known.join(', ')}.</p>` : ''}`)}">${svg('research')}<span class="k">R</span><span class="lbl">Research</span>${ready ? `<span class="q">${ready}</span>` : ''}</button>`);
        h.push(this.upBtn(b));
        h.push(this.btn({ act: 'flare', key: 'V', icon: 'flare', tip: `<h4>Flare <kbd>V</kbd></h4><div>${costHtml(FLARE.cost, g)}</div><p>Pulls the dead within ${g.flareStat('radius')} tiles toward where it lands.</p>`, off: g.flareCd > 0 || !g.canAfford(FLARE.cost), cd: g.flareCd > 0 ? g.flareCd / g.flareStat('cd') * 100 : 0 }));
        h.push(this.btn({ act: 'palette', key: 'B', icon: 'build', tip: '<h4>Build <kbd>B</kbd></h4>' }));
        h.push(this.btn({ act: 'deselect', icon: 'deselect', tip: '<h4>Deselect <kbd>Esc</kbd></h4>' }));
      } else {
        if (b.kind === 'barracks') {
          for (const kind of ['warden', 'ranger', 'marksman']) {
            const d = UNITS[kind], lock = d.needs && !g.has(d.needs);
            h.push(this.btn({ act: 'train', arg: kind, key: d.key, img: this.portrait(kind), tip: `<h4>${d.name} <kbd>${d.key}</kbd></h4><div>${costHtml(d.cost, g)} · 1 food</div><p>${d.desc}</p>${lock ? `<p class="bad">Research ${RESEARCH[d.needs].name} first.</p>` : ''}`, lock, off: !g.canAfford(d.cost) || b.built < 1, c: costShort(d.cost) }));
          }
          h.push(this.btn({ act: 'rally', key: 'R', icon: 'rally', tip: '<h4>Rally point <kbd>R</kbd></h4><p>New fighters attack-move here. (Right-click also sets it.)</p>' }));
          // arms and armour for each kind of fighter
          for (const [track, keys] of [['arms', 'ASD'], ['armour', 'ZCV']]) ['warden', 'ranger', 'marksman'].forEach((kind, i) => {
            const I = g.unitUpInfo(kind, track), hk = keys[i], tiers = UUP[kind][track], name = UNITS[kind].name;
            const label = name;
            const tip = I.max ? `<h4>${UUP_TRACK[track]}: ${name}s</h4><p class="good">Fully upgraded</p>${tiers.map(t => `<p class="dim">${t.name}: ${t.desc}</p>`).join('')}`
              : `<h4>${I.tier.name} <kbd>${hk}</kbd></h4><div>${costHtml(I.tier.cost, g)}</div><p>${I.tier.desc}</p><p class="dim">${UUP_TRACK[track]} ${I.lv + 1} of ${tiers.length}. Applies to every ${name}, now and later.</p>${I.err && !I.err.startsWith('Not enough') ? `<p class="bad">${I.err}.</p>` : ''}`;
            h.push(`<button class="cb rs up${I.max ? ' known' : I.err ? (I.err.startsWith('Not enough') ? ' off' : ' lock') : ''}" data-act="unitup" data-arg="${kind}:${track}" data-key="${hk}" data-tip="${esc(tip)}">${svg(track)}<span class="k">${hk}</span><span class="lbl">${label}</span>${pips(I.lv, tiers.length)}</button>`);
          });
        }
        h.push(this.upBtn(b));
        h.push(this.btn({ act: 'demolish', key: 'X', icon: 'demolish', tip: `<h4>Demolish <kbd>X</kbd></h4><p>Tear it down for ${b.built < 1 ? '90%' : 'some'} of its cost back.</p>` }));
        h.push(this.btn({ act: 'palette', key: 'B', icon: 'build', tip: '<h4>Build <kbd>B</kbd></h4>' }));
        h.push(this.btn({ act: 'deselect', icon: 'deselect', tip: '<h4>Deselect <kbd>Esc</kbd></h4>' }));
      }
    } else h.push(this.btn({ act: 'palette', key: 'B', icon: 'build', tip: '<h4>Build <kbd>B</kbd></h4>' }));
    box.innerHTML = h.join('');
    const a = this.armedBtn;
    if (a && performance.now() - a.t < 4000) for (const o of box.querySelectorAll('button[data-act]')) if (o.dataset.act === a.act && (o.dataset.arg || '') === a.arg) o.classList.add('armed');
  }
}

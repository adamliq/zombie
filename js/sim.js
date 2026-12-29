'use strict';
// ── simulation: colony economy, fighters, the dead, day and night ──
// All state on a Game is plain data, so a whole game can be copied with structuredClone
// (that is how "retry from dawn" works). No functions or DOM objects are stored on it.

const defOf = e => e.cls === 'bld' ? (e.kind === 'nest' ? NEST : BUILDINGS[e.kind]) : e.z ? ZOMBIES[e.kind] : UNITS[e.kind];
const NEST = { name: 'Nest', w: 2, h: 2, hp: 900, armor: 2, sight: 0, desc: 'A burrow of the dead that keeps breeding stragglers. Burn it out for salvage.' };
const RES = ['wood', 'stone', 'iron', 'coin'];
const RES_NAME = { wood: 'Wood', stone: 'Stone', iron: 'Iron', coin: 'Coin' };

class Game {
  constructor(cfg) {
    this.cfg = Object.assign({ size: 60, seed: 1, biome: 'vale', length: 'standard', diff: 'grim' }, cfg);
    this.map = generateMap(this.cfg);
    this.N = this.map.N; this.biome = this.map.biome; this.terr = this.map.terr;
    const N = this.N;
    this.nights = LENGTHS[this.cfg.length].nights;
    this.D = DIFFICULTY[this.cfg.diff];
    this.ents = new Map(); this.units = []; this.blds = []; this.projs = []; this.fx = []; this.alerts = []; this.snd = [];
    this.risers = []; this.noises = []; this.flares = [];
    this.nextId = 1; this.time = 0; this.tick = 0;
    this.res = { wood: START.wood, stone: START.stone, iron: START.iron, coin: START.coin };
    this.research = {}; this.flareCd = 0;
    this.uup = {}; for (const k in UNITS) this.uup[k] = { arms: 0, armour: 0 };
    this.bgrid = new Int32Array(N * N);
    this.flowDist = new Float32Array(N * N); this.flowNext = new Int32Array(N * N).fill(-1); this.flowDirty = true; this.flowT = 0;
    this.lit = new Uint8Array(N * N); this.lightDirty = true;
    this.vis = new Uint8Array(N * N); this.explored = new Uint8Array(N * N);
    this.crates = this.map.crates.map(c => Object.assign({ taken: false }, c));
    this.stats = { kills: 0, lost: 0, built: 0, fighters: 0, peakPop: 0, turned: 0, nests: 0 };
    this.econ = { pop: 0, need: 0, eff: 1, food: 0, foodUse: 0, rate: { wood: 0, stone: 0, iron: 0, coin: 0 } };
    this.day = 1; this.phase = 'day'; this.phaseT = FIRST_DAY; this.dark = 0; this.horde = null; this.nextHorde = null;
    this.over = null; this.lastAttackAlert = -99;
    this.pathBudget = 0;
    // the colony
    const H = this.map.hall;
    this.hall = this.addBld('hall', H.x, H.y, 0, true);
    let k = 0;
    for (const kind of START.units) { const a = k++ * 2.1; this.addUnit(kind, H.x + 1.5 + Math.cos(a) * 2.6, H.y + 4.4 + Math.sin(a) * 0.6, 0); }
    for (const n of this.map.nests) { const b = this.addBld('nest', n.x, n.y, 1, true); b.spawnT = 20 + Math.random() * 20; }
    for (const p of this.map.packs) {
      const n = Math.max(1, Math.round(p.n * this.D.wander));
      for (let i = 0; i < n; i++) {
        const d = Math.hypot(p.x - this.N / 2, p.y - this.N / 2) / this.N;
        const kind = Math.random() < 0.15 + d * 0.3 ? 'runner' : d > 0.35 && Math.random() < 0.08 ? 'brute' : 'shambler';
        this.spawnZ(kind, p.x + (Math.random() - 0.5) * 1.6, p.y + (Math.random() - 0.5) * 1.6, 'idle');
      }
    }
    this.updateLight(); this.updateEcon(); this.updateVis(true);
  }
  idx(x, y) { return y * this.N + x; }
  inb(x, y) { return x >= 0 && y >= 0 && x < this.N && y < this.N; }
  tAt(x, y) { return this.terr[y * this.N + x]; }
  bAt(x, y) { if (!this.inb(x, y)) return null; const id = this.bgrid[y * this.N + x]; return id ? this.ents.get(id) : null; }
  has(r) { return !!this.research[r]; }
  warnAt() { return WARN_AT + (this.has('bells') ? 30 : 0); }
  // flare numbers, after Phosphor Flares
  flareStat(k) { const p = this.has('phosphor'); return k === 'cd' ? FLARE.cd * (p ? 0.5 : 1) : k === 'dur' ? FLARE.dur * (p ? 1.5 : 1) : k === 'radius' ? FLARE.radius + (p ? 4 : 0) : FLARE[k]; }

  // ── entities ──────────────────────────────────────────
  addBld(kind, x, y, side, done = false) {
    const d = kind === 'nest' ? NEST : BUILDINGS[kind];
    let hp = d.hp;
    if (kind === 'palisade' && this.has('stakes')) hp *= 1.5;
    if (kind === 'shack' && this.has('cottages')) hp *= 1.6;
    const b = { id: this.nextId++, cls: 'bld', kind, side, x, y, w: d.w, h: d.h, maxhp: hp, hp: done ? hp : hp * 0.1, built: done ? 1 : 0, cd: 0, infect: 0, lastHit: -99, hitFlash: 0, queue: [], rate: null, born: this.time };
    if (d.near != null) b.nearCount = this.countNear(x, y, d.w, d.h, d.radius, d.near);
    this.ents.set(b.id, b); this.blds.push(b);
    for (let yy = y; yy < y + d.h; yy++) for (let xx = x; xx < x + d.w; xx++) this.bgrid[this.idx(xx, yy)] = b.id;
    this.flowDirty = true; this.lightDirty = true;
    if (side === 0) {
      // nudge anyone standing where it goes
      for (const u of this.units) if (u.x > x - 0.2 && u.x < x + d.w + 0.2 && u.y > y - 0.2 && u.y < y + d.h + 0.2 && !d.trap && !d.gate) this.pushOut(u, b);
    }
    return b;
  }
  countNear(x, y, w, h, r, kinds) {
    const ks = Array.isArray(kinds) ? kinds : [kinds], cx = x + w / 2, cy = y + h / 2;
    let n = 0;
    for (let yy = Math.floor(cy - r - 1); yy <= cy + r + 1; yy++) for (let xx = Math.floor(cx - r - 1); xx <= cx + r + 1; xx++) {
      if (!this.inb(xx, yy)) continue;
      if (dist(xx + 0.5, yy + 0.5, cx, cy) > r + w / 2) continue;
      if (ks.includes(this.tAt(xx, yy))) n++;
    }
    return n;
  }
  pushOut(u, b) {
    const cands = [];
    for (let yy = b.y - 1; yy <= b.y + b.h; yy++) for (let xx = b.x - 1; xx <= b.x + b.w; xx++) {
      if (!this.inb(xx, yy) || this.blockedFor(u, xx, yy)) continue;
      cands.push({ x: xx + 0.5, y: yy + 0.5, d: dist(xx + 0.5, yy + 0.5, u.x, u.y) });
    }
    cands.sort((a, c) => a.d - c.d);
    if (cands[0]) { u.x = cands[0].x; u.y = cands[0].y; u.path = null; }
  }
  addUnit(kind, x, y, side) {
    const d = UNITS[kind];
    const u = { id: this.nextId++, cls: 'unit', z: false, kind, side, x, y, hp: 1, maxhp: 1, rank: 0, kills: 0, face: 1, anim: Math.random() * 6, moving: false, lunge: 0, hitFlash: 0, cd: 0, tid: 0, order: { type: 'idle' }, path: null, anchor: { x, y }, scanT: Math.random() * 0.3 };
    u.hp = u.maxhp = this.uMaxHp(u);
    this.ents.set(u.id, u); this.units.push(u);
    return u;
  }
  spawnZ(kind, x, y, state, extra) {
    const d = ZOMBIES[kind];
    const hp = d.hp * this.D.hp * (1 + Math.max(0, this.day - 3) * 0.04);
    const u = { id: this.nextId++, cls: 'unit', z: true, kind, side: 1, x, y, hp, maxhp: hp, face: Math.random() < 0.5 ? 1 : -1, anim: Math.random() * 6, moving: false, lunge: 0, hitFlash: 0, cd: Math.random(), tid: 0, state, home: { x, y }, goal: null, path: null, scanT: Math.random() * 0.5, wanderT: Math.random() * 6, flier: !!d.flier, horde: false, nest: 0, slow: 0 };
    if (extra) Object.assign(u, extra);
    this.ents.set(u.id, u); this.units.push(u);
    return u;
  }
  remove(e) {
    this.ents.delete(e.id);
    if (e.cls === 'unit') { const i = this.units.indexOf(e); if (i >= 0) this.units.splice(i, 1); }
    else {
      const i = this.blds.indexOf(e); if (i >= 0) this.blds.splice(i, 1);
      for (let yy = e.y; yy < e.y + e.h; yy++) for (let xx = e.x; xx < e.x + e.w; xx++) if (this.bgrid[this.idx(xx, yy)] === e.id) this.bgrid[this.idx(xx, yy)] = 0;
      this.flowDirty = true; this.lightDirty = true;
    }
  }

  // ── placement ─────────────────────────────────────────
  canAfford(cost, mult = 1) { for (const k in cost) if ((this.res[k] || 0) < cost[k] * mult) return false; return true; }
  pay(cost, mult = 1) { for (const k in cost) this.res[k] -= cost[k] * mult; }
  refund(cost, f) { for (const k in cost) this.res[k] += Math.floor(cost[k] * f); }
  // why a building can't go here, or '' if it can
  placeError(kind, x, y) {
    const d = BUILDINGS[kind];
    if (d.needs && !this.has(d.needs)) return `Needs ${RESEARCH[d.needs].name}`;
    for (let yy = y; yy < y + d.h; yy++) for (let xx = x; xx < x + d.w; xx++) {
      if (!this.inb(xx, yy)) return 'Off the map';
      if (this.bgrid[this.idx(xx, yy)]) return 'Something is already there';
      if (!this.groundOk(d, this.tAt(xx, yy))) return d.small ? 'Can’t build on water or crags' : 'Needs open, level ground';
      if (!this.lit[this.idx(xx, yy)]) return 'Outside the lamplight';
    }
    for (const u of this.units) if (u.z && u.x > x - 0.3 && u.x < x + d.w + 0.3 && u.y > y - 0.3 && u.y < y + d.h + 0.3) return 'The dead are in the way';
    if (d.near != null && !this.countNear(x, y, d.w, d.h, d.radius, d.near)) return d.near === T.ORE ? 'No ore seam within reach' : d.near === T.FOREST ? 'No woods within reach' : 'No crags or rises within reach';
    if (d.pop && this.econ.food - this.econ.foodUse < -d.food) return 'Not enough food: build a Farm first';
    if (!this.canAfford(d.cost)) return 'Not enough ' + RES.filter(k => (d.cost[k] || 0) > this.res[k]).map(k => RES_NAME[k].toLowerCase()).join(' and ');
    return '';
  }
  groundOk(d, t) { return TERRAIN[t].build || (d.small && (t === T.FOREST || t === T.HILL || t === T.SWAMP || t === T.ORE)); }
  place(kind, x, y) {
    const err = this.placeError(kind, x, y);
    if (err) return err;
    this.pay(BUILDINGS[kind].cost);
    const b = this.addBld(kind, x, y, 0);
    this.fx.push({ t: 'dust', x: x + b.w / 2, y: y + b.h / 2, small: b.w === 1 });
    this.snd.push('place');
    return '';
  }
  demolish(b) {
    if (b.kind === 'hall' || b.side !== 0) return;
    const d = BUILDINGS[b.kind];
    this.refund(d.cost, b.built >= 1 ? 0.4 * b.hp / b.maxhp : 0.9);
    if (b.spent) this.refund(b.spent, 0.3);
    this.fx.push({ t: 'collapse', x: b.x + b.w / 2, y: b.y + b.h / 2, small: b.w === 1 });
    this.snd.push('crumble');
    this.remove(b);
    this.updateEcon();
  }
  researchErr(key) {
    const R = RESEARCH[key];
    if (this.research[key]) return 'Already known';
    if (R.hall && this.hallLv() < R.hall) return `Needs a ${BUP.hall[R.hall - 1].name}`;
    if (!this.canAfford(R.cost)) return 'Not enough ' + RES.filter(k => (R.cost[k] || 0) > this.res[k]).map(k => RES_NAME[k].toLowerCase()).join(' and ');
    return '';
  }
  doResearch(key) {
    const R = RESEARCH[key];
    if (this.researchErr(key)) return false;
    this.pay(R.cost); this.research[key] = true;
    if (key === 'stakes') for (const b of this.blds) if (b.kind === 'palisade') { b.maxhp *= 1.5; b.hp *= 1.5; }
    if (key === 'cottages') for (const b of this.blds) if (b.kind === 'shack') { b.maxhp *= 1.6; b.hp *= 1.6; }
    if (key === 'drill') for (const u of this.units) if (!u.z) this.refreshUnit(u);
    if (key === 'oil' || key === 'lenses') this.lightDirty = true;
    this.snd.push('research');
    this.alerts.push({ msg: `${R.name} learned.`, kind: 'good' });
    this.updateEcon();
    return true;
  }
  train(b, kind) {
    const d = UNITS[kind];
    if (b.kind !== 'barracks' || b.built < 1) return 'The barracks is not finished';
    if (d.needs && !this.has(d.needs)) return `Needs ${RESEARCH[d.needs].name}`;
    if (b.queue.length >= 5) return 'The queue is full';
    if (this.econ.food - this.econ.foodUse - this.queuedFood() < d.food) return 'Not enough food: build a Farm';
    if (!this.canAfford(d.cost)) return 'Not enough ' + RES.filter(k => (d.cost[k] || 0) > this.res[k]).map(k => RES_NAME[k].toLowerCase()).join(' and ');
    this.pay(d.cost);
    b.queue.push({ kind, t: 0, total: d.train });
    this.snd.push('click');
    return '';
  }
  queuedFood() { let n = 0; for (const b of this.blds) if (b.queue) n += b.queue.length; return n; }
  cancelTrain(b, i) {
    const q = b.queue[i]; if (!q) return;
    this.refund(UNITS[q.kind].cost, 1); b.queue.splice(i, 1);
  }
  // ── upgrades ──────────────────────────────────────────
  // combined effect of a building's bought tiers on one stat
  bmod(b, key) {
    const add = BUP_ADD.includes(key); let v = add ? 0 : 1;
    const tiers = BUP[b.kind]; if (!tiers || !b.lv) return v;
    for (let i = 0; i < b.lv; i++) { const t = tiers[i][key]; if (t != null) v = add ? v + t : v * t; }
    return v;
  }
  bMaxHp(b) {
    let hp = BUILDINGS[b.kind].hp;
    if (b.kind === 'palisade' && this.has('stakes')) hp *= 1.5;
    if (b.kind === 'shack' && this.has('cottages')) hp *= 1.6;
    return hp * this.bmod(b, 'hp');
  }
  hallLv() { return this.hall ? this.hall.lv || 0 : 0; }
  // the connected run of finished wall of the same kind and tier
  wallLine(b) {
    const out = [], seen = new Set([b.id]), st = [b];
    while (st.length && out.length < 80) {
      const c = st.pop(); out.push(c);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const n = this.bAt(c.x + dx, c.y + dy);
        if (n && !seen.has(n.id) && n.kind === b.kind && (n.lv || 0) === (b.lv || 0) && n.built >= 1 && !n.up) { seen.add(n.id); st.push(n); }
      }
    }
    return out;
  }
  upgradeInfo(b) {
    const tiers = BUP[b.kind]; if (!tiers || b.side !== 0) return null;
    const lv = b.lv || 0; if (lv >= tiers.length) return { max: true, lv };
    const tier = tiers[lv], d = BUILDINGS[b.kind];
    const segs = d.wall && !d.gate && b.built >= 1 && !b.up ? this.wallLine(b) : [b], n = segs.length;
    let err = '';
    if (b.built < 1) err = 'Still being built';
    else if (b.up) err = 'Already upgrading';
    else if (lv >= 1 && b.kind !== 'hall' && this.hallLv() < lv) err = `Needs a ${BUP.hall[Math.min(lv, BUP.hall.length) - 1].name}`;
    else if (!this.canAfford(tier.cost, n)) err = 'Not enough ' + RES.filter(k => (tier.cost[k] || 0) * n > this.res[k]).map(k => RES_NAME[k].toLowerCase()).join(' and ');
    return { tier, lv, segs, n, err };
  }
  upgrade(b) {
    const I = this.upgradeInfo(b);
    if (!I) return 'This can’t be upgraded';
    if (I.max) return 'Fully upgraded';
    if (I.err) return I.err;
    this.pay(I.tier.cost, I.n);
    for (const s of I.segs) {
      s.up = { t: 0, total: I.tier.time };
      s.spent = s.spent || {};
      for (const k in I.tier.cost) s.spent[k] = (s.spent[k] || 0) + I.tier.cost[k];
    }
    this.snd.push('place');
    return '';
  }
  finishUpgrade(b) {
    const tier = BUP[b.kind][b.lv || 0], old = b.maxhp;
    b.lv = (b.lv || 0) + 1; b.up = null;
    const m = this.bMaxHp(b); b.maxhp = m; b.hp = Math.min(m, b.hp + (m - old));
    this.lightDirty = true; this.flowDirty = true; this.updateEcon();
    this.fx.push({ t: 'done', x: b.x + b.w / 2, y: b.y + b.h / 2, small: b.w === 1 });
    const d = BUILDINGS[b.kind];
    if (!d.wall || d.gate) { this.snd.push('research'); this.alerts.push({ msg: `${d.name} upgraded: ${tier.name}.`, kind: 'good', x: b.x + b.w / 2, y: b.y + b.h / 2 }); }
    else if (this.tick !== this.wallUpTick) { this.wallUpTick = this.tick; this.snd.push('built'); }
  }
  // fighters: bought upgrades by kind, and the ranks each one earns
  umod(kind, key) {
    const add = UUP_ADD.includes(key); let v = add ? 0 : 1;
    const U = UUP[kind], have = this.uup[kind]; if (!U) return v;
    for (const tr in U) for (let i = 0; i < (have[tr] || 0); i++) { const t = U[tr][i][key]; if (t != null) v = add ? v + t : v * t; }
    return v;
  }
  rankMul(u) { return RANKS[u.rank || 0].mul; }
  uMaxHp(u) { return UNITS[u.kind].hp * (this.has('drill') ? 1.25 : 1) * this.umod(u.kind, 'hp') * this.rankMul(u); }
  uDmg(u) { return UNITS[u.kind].dmg * (this.has('drill') ? 1.15 : 1) * this.umod(u.kind, 'dmg') * this.rankMul(u); }
  uRange(u) { return UNITS[u.kind].range + this.umod(u.kind, 'range'); }
  uCd(u) { return UNITS[u.kind].cd * this.umod(u.kind, 'cd'); }
  uArmor(u) { return (UNITS[u.kind].armor || 0) + this.umod(u.kind, 'armor'); }
  uNoise(u) { return UNITS[u.kind].noise * this.umod(u.kind, 'noise') * (this.has('muffle') ? 0.5 : 1); }
  refreshUnit(u) { const m = this.uMaxHp(u); u.hp = Math.min(m, u.hp * m / u.maxhp); u.maxhp = m; }
  credit(u) {
    u.kills = (u.kills || 0) + (this.has('mess') ? 2 : 1);
    let r = u.rank || 0;
    while (r + 1 < RANKS.length && u.kills >= RANKS[r + 1].kills) r++;
    if (r > (u.rank || 0)) {
      u.rank = r; this.refreshUnit(u); u.hp = Math.min(u.maxhp, u.hp + u.maxhp * 0.3);
      this.fx.push({ t: 'text', x: u.x, y: u.y, s: RANKS[r].name + '!', c: '#ffd88a' });
      this.alerts.push({ msg: `A ${UNITS[u.kind].name} is now ${RANKS[r].name === 'Elite' ? 'an' : 'a'} ${RANKS[r].name}.`, kind: 'good', x: u.x, y: u.y });
      this.snd.push('ready');
    }
  }
  barracksLv() { let m = -1; for (const b of this.blds) if (b.kind === 'barracks' && b.side === 0 && b.built >= 1) m = Math.max(m, b.lv || 0); return m; }
  unitUpInfo(kind, track) {
    const tiers = UUP[kind] && UUP[kind][track]; if (!tiers) return null;
    const lv = this.uup[kind][track] || 0; if (lv >= tiers.length) return { max: true, lv };
    const tier = tiers[lv], bl = this.barracksLv(), d = UNITS[kind];
    let err = '';
    if (bl < 0) err = 'Needs a finished Barracks';
    else if (d.needs && !this.has(d.needs)) err = `Needs ${RESEARCH[d.needs].name}`;
    else if (lv >= 1 && bl < lv) err = `Needs a ${BUP.barracks[Math.min(lv, BUP.barracks.length) - 1].name}`;
    else if (!this.canAfford(tier.cost)) err = 'Not enough ' + RES.filter(k => (tier.cost[k] || 0) > this.res[k]).map(k => RES_NAME[k].toLowerCase()).join(' and ');
    return { tier, lv, err };
  }
  buyUnitUp(kind, track) {
    const I = this.unitUpInfo(kind, track);
    if (!I) return 'No such upgrade';
    if (I.max) return 'Fully upgraded';
    if (I.err) return I.err;
    this.pay(I.tier.cost); this.uup[kind][track]++;
    for (const u of this.units) if (!u.z && u.kind === kind) this.refreshUnit(u);
    this.snd.push('research');
    this.alerts.push({ msg: `${I.tier.name}: ${I.tier.desc}`, kind: 'good' });
    return '';
  }
  flare(x, y) {
    if (this.flareCd > 0) return 'The flare gun is reloading';
    if (!this.canAfford(FLARE.cost)) return 'Not enough coin';
    this.pay(FLARE.cost); this.flareCd = this.flareStat('cd');
    this.flares.push({ x, y, t: this.flareStat('dur') });
    this.noise(x, y, this.flareStat('radius'), true);
    this.fx.push({ t: 'flare', x, y });
    this.snd.push('flare');
    return '';
  }

  // ── orders ────────────────────────────────────────────
  order(ids, type, x, y, tid, queue) {
    for (const id of ids) {
      const u = this.ents.get(id); if (!u || u.cls !== 'unit' || u.z) continue;
      u.order = { type, x, y, tid: tid || 0 };
      u.tid = type === 'attack' ? tid : 0;
      u.path = null; u.anchor = { x, y };
      if (type === 'stop' || type === 'hold') { u.anchor = { x: u.x, y: u.y }; u.order = { type: type === 'stop' ? 'idle' : 'hold' }; }
    }
  }
  // formation offsets so a group doesn't pile on one tile
  orderGroup(ids, type, x, y, tid) {
    const us = ids.map(id => this.ents.get(id)).filter(u => u && u.cls === 'unit' && !u.z);
    if (type === 'attack' || us.length <= 1) { this.order(us.map(u => u.id), type, x, y, tid); return; }
    const n = us.length, cols = Math.ceil(Math.sqrt(n));
    let k = 0;
    for (const u of us) {
      const r = Math.floor(k / cols), c = k % cols; k++;
      let tx = x + (c - (cols - 1) / 2) * 0.8, ty = y + (r - (Math.ceil(n / cols) - 1) / 2) * 0.8;
      tx = clamp(tx, 0.3, this.N - 0.3); ty = clamp(ty, 0.3, this.N - 0.3);
      if (this.blockedFor(u, Math.floor(tx), Math.floor(ty))) { tx = x; ty = y; }
      this.order([u.id], type, tx, ty, 0);
    }
  }

  // ── terrain / passability ─────────────────────────────
  blockedFor(u, x, y) {
    if (!this.inb(x, y)) return true;
    const t = this.terr[y * this.N + x];
    if (u.flier) return false;
    if (t === T.WATER || t === T.CRAG) return true;
    const id = this.bgrid[y * this.N + x];
    if (!id) return false;
    const b = this.ents.get(id); if (!b) return false;
    if (b.kind === 'spikes') return false;
    if (b.kind === 'gate' && !u.z) return false;
    return true;
  }
  moveCost(u, x, y) {
    const t = this.terr[y * this.N + x];
    if (u.z) return t === T.SWAMP ? 1 : t === T.FOREST ? 0.8 : t === T.ROAD ? 1.1 : TERRAIN[t].move || 1;
    return TERRAIN[t].move || 1;
  }
  findPath(u, gx, gy) {
    const N = this.N, g = this;
    gx = clamp(Math.floor(gx), 0, N - 1); gy = clamp(Math.floor(gy), 0, N - 1);
    const sx = clamp(Math.floor(u.x), 0, N - 1), sy = clamp(Math.floor(u.y), 0, N - 1);
    const cost = (x, y) => g.blockedFor(u, x, y) ? Infinity : 1 / g.moveCost(u, x, y);
    return aStar(N, sx, sy, gx, gy, cost, 5000);
  }

  // ── flow field: every walking dead heads for the nearest building ──
  buildFlow() {
    const N = this.N, D = this.flowDist, nx = this.flowNext;
    D.fill(Infinity); nx.fill(-1);
    const heap = new Heap();
    const enter = new Float32Array(N * N);
    for (let i = 0; i < N * N; i++) {
      const t = this.terr[i];
      if (t === T.WATER || t === T.CRAG) { enter[i] = Infinity; continue; }
      enter[i] = t === T.FOREST ? 1.25 : t === T.ROAD ? 0.9 : 1;
      const id = this.bgrid[i];
      if (id) {
        const b = this.ents.get(id);
        if (!b || b.side !== 0) { enter[i] = Infinity; continue; }
        const d = BUILDINGS[b.kind];
        if (d.trap) enter[i] = 1.6;
        else if (d.wall) enter[i] = 2 + b.hp / 28;
        else { D[i] = 0; heap.push(i, 0); enter[i] = 0; }
      }
    }
    while (heap.size) {
      const i = heap.pop(), x = i % N, y = (i / N) | 0, di = D[i];
      for (let k = 0; k < 8; k++) {
        const ax = x + DIRS8[k][0], ay = y + DIRS8[k][1];
        if (ax < 0 || ay < 0 || ax >= N || ay >= N) continue;
        const j = ay * N + ax;
        if (enter[j] === Infinity) continue;
        if (k >= 4 && (this.terrBlock(x + DIRS8[k][0], y) || this.terrBlock(x, y + DIRS8[k][1]) || this.bgrid[y * N + ax] || this.bgrid[ay * N + x])) continue;
        // a zombie at j steps into i
        const nd = di + (enter[i] || 1) * (k >= 4 ? 1.414 : 1);
        if (nd < D[j]) { D[j] = nd; nx[j] = i; heap.push(j, nd); }
      }
    }
    this.flowDirty = false;
  }
  terrBlock(x, y) { if (!this.inb(x, y)) return true; const t = this.terr[y * this.N + x]; return t === T.WATER || t === T.CRAG; }

  // ── light, economy, sight ─────────────────────────────
  bRange(b) { const d = BUILDINGS[b.kind]; return d.atk ? d.atk.range + this.bmod(b, 'range') + (b.kind === 'tower' && this.has('fletching') ? 1 : 0) + (this.has('lenses') ? 1 : 0) : 0; }
  lightRadius(b) {
    const d = BUILDINGS[b.kind]; if (!d || !d.light) return 0;
    if (b.kind !== 'hall' && b.built < 1) return 0;
    return d.light + this.bmod(b, 'light') + (this.has('oil') && (b.kind === 'lamp' || b.kind === 'hall') ? 2 : 0) + (this.has('lenses') ? 1 : 0);
  }
  updateLight() {
    const N = this.N; this.lit.fill(0);
    for (const b of this.blds) {
      if (b.side !== 0) continue;
      const r = this.lightRadius(b); if (!r) continue;
      const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
      for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) {
        if (x < 0 || y < 0 || x >= N || y >= N) continue;
        if (dist(x + 0.5, y + 0.5, cx, cy) <= r) this.lit[y * N + x] = 1;
      }
    }
    this.lightDirty = false;
  }
  updateEcon() {
    const E = this.econ;
    let pop = 0, need = 0, food = 0, foodUse = 0;
    const cott = this.has('cottages');
    for (const b of this.blds) {
      if (b.side !== 0 || b.built < 1) continue;
      const d = BUILDINGS[b.kind];
      if (d.pop) pop += (b.kind === 'shack' && cott ? 6 : d.pop) + this.bmod(b, 'pop');
      if (d.workers) need += d.workers;
    }
    const eff = need ? Math.min(1, pop / need) : 1;
    const rate = { wood: 0, stone: 0, iron: 0, coin: 0 };
    for (const b of this.blds) {
      if (b.side !== 0 || b.built < 1) continue;
      const d = BUILDINGS[b.kind];
      if (d.food > 0) {
        let f = d.food; if (d.foodPer) f = Math.min(d.foodMax + this.bmod(b, 'foodMax'), f + d.foodPer * b.nearCount);
        f *= this.bmod(b, 'food');
        food += d.workers ? f * eff : f;
      } else if (d.food < 0) foodUse -= d.food;
      const pm = this.bmod(b, 'prod');
      if (d.prod) for (const k in d.prod) rate[k] += d.prod[k] * pm;
      if (d.per) for (const k in d.per) rate[k] += d.per[k] * b.nearCount * eff * pm;
    }
    const ration = this.has('rations') ? 0.5 : 1;
    for (const u of this.units) if (!u.z) foodUse += UNITS[u.kind].food * ration;
    Object.assign(E, { pop, need, eff, food: Math.floor(food), foodUse, rate });
    this.stats.peakPop = Math.max(this.stats.peakPop, pop);
  }
  sightOf(e) {
    const d = defOf(e);
    if (e.cls === 'bld') return d.sight || 2;
    let s = d.sight;
    if (this.dark > 0.5) s *= this.has('oil') ? 0.85 : 0.65;
    return s;
  }
  updateVis(force) {
    const N = this.N, V = this.vis; V.fill(0);
    const stamp = (cx, cy, r) => {
      const r2 = r * r;
      for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(N - 1, cy + r); y++) for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(N - 1, cx + r); x++) {
        const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
        if (dx * dx + dy * dy <= r2) V[y * N + x] = 1;
      }
    };
    for (const u of this.units) if (!u.z) stamp(u.x, u.y, this.sightOf(u));
    for (const b of this.blds) if (b.side === 0) stamp(b.x + b.w / 2, b.y + b.h / 2, Math.max(this.sightOf(b), this.lightRadius(b) * 0.8));
    for (const f of this.flares) stamp(f.x, f.y, FLARE.light + 1);
    for (let i = 0; i < N * N; i++) if (V[i]) this.explored[i] = 1;
  }
  visible(e) {
    if (e.side === 0) return true;
    if (e.cls === 'bld') { for (let y = e.y; y < e.y + e.h; y++) for (let x = e.x; x < e.x + e.w; x++) if (this.explored[this.idx(x, y)]) return true; return false; }
    const x = e.x | 0, y = e.y | 0; return this.inb(x, y) && this.vis[this.idx(x, y)] === 1;
  }

  // ── noise: wakes the dormant dead ──────────────────────
  noise(x, y, r, loud) { if (r > 0) this.noises.push({ x, y, r, loud: !!loud }); }

  // ── spatial hash (rebuilt each tick) ──────────────────
  buildHash() {
    const S = 2, M = Math.ceil(this.N / S);
    if (!this.hHead || this.hHead.length !== M * M) { this.hHead = new Int32Array(M * M); this.hM = M; }
    this.hHead.fill(-1);
    if (!this.hNext || this.hNext.length < this.units.length) this.hNext = new Int32Array(this.units.length * 2 + 64);
    for (let i = 0; i < this.units.length; i++) {
      const u = this.units[i], c = clamp((u.y / S) | 0, 0, M - 1) * M + clamp((u.x / S) | 0, 0, M - 1);
      this.hNext[i] = this.hHead[c]; this.hHead[c] = i;
    }
  }
  near(x, y, r, fn) { // fn(unit) for units roughly within r
    const S = 2, M = this.hM;
    const x0 = clamp(((x - r) / S) | 0, 0, M - 1), x1 = clamp(((x + r) / S) | 0, 0, M - 1), y0 = clamp(((y - r) / S) | 0, 0, M - 1), y1 = clamp(((y + r) / S) | 0, 0, M - 1);
    for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) for (let i = this.hHead[cy * M + cx]; i !== -1; i = this.hNext[i]) {
      const u = this.units[i]; if (u && fn(u) === true) return;
    }
  }
  nearestEnemy(u, r, filter) {
    let best = null, bd = r * r;
    this.near(u.x, u.y, r, o => {
      if (o.z === u.z || o.hp <= 0) return;
      if (filter && !filter(o)) return;
      const d = (o.x - u.x) ** 2 + (o.y - u.y) ** 2;
      if (d < bd) { bd = d; best = o; }
    });
    return best;
  }
  radius(e) { return e.cls === 'bld' ? 0 : 0.3 * ((defOf(e).big) || 1); }
  // distance from a unit to an entity's edge
  gap(u, e) {
    if (e.cls === 'bld') {
      const dx = Math.max(e.x - u.x, 0, u.x - (e.x + e.w)), dy = Math.max(e.y - u.y, 0, u.y - (e.y + e.h));
      return Math.hypot(dx, dy) - this.radius(u);
    }
    return dist(u.x, u.y, e.x, e.y) - this.radius(u) - this.radius(e);
  }
  // does a wall stand between two points? (the dead can't claw through one)
  walled(ax, ay, bx, by) {
    for (const f of [0.25, 0.5, 0.75]) {
      const x = Math.floor(lerp(ax, bx, f)), y = Math.floor(lerp(ay, by, f));
      const b = this.bAt(x, y);
      if (b && b.side === 0 && b.kind !== 'spikes') return true;
    }
    return false;
  }

  // ── damage ────────────────────────────────────────────
  damage(e, amt, src) {
    if (!e || e.hp <= 0) return;
    const d = defOf(e);
    let a = amt;
    if (e.cls === 'bld' && src && src.z) a *= (ZOMBIES[src.kind].bld || 1);
    const arm = e.cls === 'bld' ? (d.armor || 0) + (e.side === 0 ? this.bmod(e, 'armor') : 0) : e.z ? (d.armor || 0) : this.uArmor(e);
    a = Math.max(1, a - arm);
    e.hp -= a; e.hitFlash = 0.12; if (e.cls === 'unit') e.lastHit = this.time;
    if (e.cls === 'bld') {
      e.lastHit = this.time;
      if (e.side === 0 && d.wall && src && src.z && src.hp > 0 && this.has('tar')) { this.damage(src, 8, null); if (this.tick % 4 === 0) this.fx.push({ t: 'hit', x: src.x, y: src.y, z: true }); }
      if (e.side === 0 && this.time - this.lastAttackAlert > 12 && !d.wall) { this.lastAttackAlert = this.time; this.alerts.push({ msg: `${d.name} under attack!`, kind: 'bad', x: e.x + e.w / 2, y: e.y + e.h / 2, ping: true }); this.snd.push('alarm'); }
    } else if (e.side === 0 && this.time - this.lastAttackAlert > 20) { this.lastAttackAlert = this.time; this.alerts.push({ msg: 'Your fighters are under attack.', kind: 'bad', x: e.x, y: e.y, ping: true }); }
    if (e.hp <= 0) this.kill(e, src);
  }
  kill(e, src) {
    e.hp = 0;
    const d = defOf(e);
    if (e.cls === 'unit') {
      this.fx.push({ t: 'death', x: e.x, y: e.y, kind: e.kind, z: e.z });
      if (e.z) {
        this.stats.kills++;
        if (this.has('bounty')) this.res.coin += ZOMBIES[e.kind].big ? 10 : 1;
        if (src && src.cls === 'unit' && !src.z && src.hp > 0) this.credit(src);
        if (e.kind === 'bloater') this.burst(e);
        if (e.kind === 'abomination') { this.alerts.push({ msg: 'The Abomination is down!', kind: 'good' }); this.snd.push('boom'); }
        this.snd.push('splat');
      } else {
        this.snd.push('death');
        // the fallen rise
        if (src && src.z) { this.risers.push({ x: e.x, y: e.y, t: 3 }); this.stats.turned++; }
        this.alerts.push({ msg: `A ${d.name} has fallen.`, kind: 'bad', x: e.x, y: e.y });
      }
      this.remove(e);
      if (!e.z) this.updateEcon();
    } else {
      this.fx.push({ t: 'collapse', x: e.x + e.w / 2, y: e.y + e.h / 2, kind: e.kind, small: e.w === 1 });
      this.snd.push(e.w === 1 ? 'crumble' : 'collapse');
      this.remove(e);
      if (e.side === 0) {
        this.stats.lost++;
        if (e.kind === 'hall') { this.over = { win: false, why: 'The Lantern Hall has fallen.' }; return; }
        if (BUILDINGS[e.kind].house && src && src.z) this.rise(e, 2);
        this.updateEcon();
      } else if (e.kind === 'nest') {
        this.stats.nests++;
        this.res.coin += 40; this.res.iron += 20;
        this.fx.push({ t: 'text', x: e.x + 1, y: e.y + 1, s: '+40 coin  +20 iron', c: '#ffd88a' });
        this.alerts.push({ msg: 'Nest burned out. Salvage recovered.', kind: 'good', x: e.x + 1, y: e.y + 1 });
      }
    }
  }
  rise(b, n) {
    for (let k = 0; k < n; k++) this.spawnZ('shambler', b.x + b.w / 2 + (Math.random() - 0.5), b.y + b.h / 2 + (Math.random() - 0.5), 'hunt');
    this.stats.turned += n;
    this.alerts.push({ msg: 'The residents have turned!', kind: 'bad', x: b.x + b.w / 2, y: b.y + b.h / 2, ping: true });
  }
  burst(z) {
    const r = ZOMBIES.bloater.burst, dmg = ZOMBIES.bloater.dmg;
    this.fx.push({ t: 'blast', x: z.x, y: z.y, c: '#a6d04a', big: true }); this.snd.push('burst');
    this.near(z.x, z.y, r + 1, o => { if (!o.z && dist(o.x, o.y, z.x, z.y) < r) this.damage(o, dmg * 0.5, null); });
    const seen = new Set();
    for (let y = Math.floor(z.y - r); y <= z.y + r; y++) for (let x = Math.floor(z.x - r); x <= z.x + r; x++) {
      const b = this.bAt(x, y); if (!b || b.side !== 0 || seen.has(b.id)) continue;
      if (dist(x + 0.5, y + 0.5, z.x, z.y) > r + 0.5) continue;
      seen.add(b.id); this.damage(b, dmg * 1.6, null);
    }
  }
  shoot(src, tgt, dmg, kind, extra) {
    const h = src.cls === 'bld' ? { x: src.x + src.w / 2, y: src.y + src.h / 2 } : { x: src.x, y: src.y };
    const to = tgt.cls === 'bld' ? { x: tgt.x + tgt.w / 2, y: tgt.y + tgt.h / 2 } : { x: tgt.x, y: tgt.y };
    const spd = kind === 'shot' ? 30 : kind === 'bile' ? 7 : kind === 'bolt' ? 16 : 13;
    this.projs.push(Object.assign({ x: h.x, y: h.y, sx: h.x, sy: h.y, tx: to.x, ty: to.y, tid: tgt.id, spd, dmg, kind, src: src.id, srcZ: !!src.z, high: src.cls === 'bld' }, extra || {}));
    this.snd.push(kind === 'shot' ? (src.kind === 'marksman' ? 'rifle' : 'shot') : kind);
    if (kind === 'shot') this.fx.push({ t: 'muzzle', x: h.x, y: h.y, tx: to.x, ty: to.y });
  }

  // ── night and the hordes ──────────────────────────────
  planHorde(n) {
    const L = this.nights, final = n >= L, mid = n === Math.ceil(L / 2);
    const nEdges = final ? 4 : n >= 6 ? 2 : n >= 3 && Math.random() < 0.5 ? 2 : 1;
    const order = [0, 1, 2, 3].sort(() => Math.random() - 0.5);
    const edges = order.slice(0, nEdges);
    let count = Math.round((6 + 5 * n + 0.8 * n * n) * this.D.horde * (final ? 1.7 : 1));
    const mix = [['shambler', 1]];
    if (n >= 2) mix.push(['runner', 0.22]);
    if (n >= 3) mix.push(['spitter', 0.1]);
    if (n >= 4) mix.push(['brute', 0.06], ['gaunt', 0.08]);
    if (n >= 5) mix.push(['bloater', 0.06]);
    const kinds = {};
    const tot = mix.reduce((s, m) => s + m[1], 0);
    for (const [k, w] of mix) kinds[k] = Math.round(count * w / tot);
    if (mid || final) kinds.abomination = final && L >= 9 ? 2 : 1;
    return { n, edges, kinds, final, boss: !!kinds.abomination, spawned: false, queue: null };
  }
  edgePoint(e) {
    const N = this.N, E = EDGES[e];
    for (let tries = 0; tries < 60; tries++) {
      const t = Math.floor(N * (0.15 + Math.random() * 0.7)), p = E.at(N, t);
      // step inward until on reachable ground
      for (let s = 0; s < 6; s++) {
        const x = clamp(p.x + (e === 3 ? s : e === 1 ? -s : 0), 0, N - 1), y = clamp(p.y + (e === 0 ? s : e === 2 ? -s : 0), 0, N - 1);
        if (this.map.reach[this.idx(x, y)] && !this.bgrid[this.idx(x, y)]) return { x: x + 0.5, y: y + 0.5 };
      }
    }
    return { x: N / 2, y: 1.5 };
  }
  startNight() {
    this.phase = 'night'; this.phaseT = NIGHT_LEN;
    const h = this.nextHorde || this.planHorde(this.day);
    this.horde = h; this.nextHorde = null;
    const q = [];
    for (const k in h.kinds) for (let i = 0; i < h.kinds[k]; i++) q.push(k);
    q.sort(() => Math.random() - 0.5);
    // bosses walk in the middle of the column
    h.queue = q; h.spawnT = 0; h.per = 14 / Math.max(1, q.length);
    this.alerts.push({ msg: h.final ? 'The last night. They come from every side.' : `Night ${this.day}. The horde is coming from the ${h.edges.map(e => EDGES[e].name).join(' and ')}.`, kind: 'bad' });
    this.snd.push('horn');
    // nest-bred stragglers wake too
    for (const u of this.units) if (u.z && u.nest && u.state === 'idle') u.state = 'hunt';
  }
  startDay() {
    this.day++;
    this.phase = 'day'; this.phaseT = DAY_LEN;
    this.alerts.push({ msg: `Dawn. Day ${this.day}.`, kind: 'good' });
    this.snd.push('dawn');
    this.dawnFlag = true; // the app takes a snapshot here
  }
  stepClock(dt) {
    this.phaseT -= dt;
    if (this.phase === 'day') {
      if (!this.nextHorde && this.phaseT <= this.warnAt() && this.day <= this.nights) {
        this.nextHorde = this.planHorde(this.day);
        const h = this.nextHorde;
        const many = this.has('bells') ? ` About ${Object.values(h.kinds).reduce((a, n) => a + n, 0)} of them.` : '';
        this.alerts.push({ msg: (h.final ? 'Dusk is near. The last horde is gathering on every side.' : `Dusk is near. The dead gather to the ${h.edges.map(e => EDGES[e].name).join(' and ')}.${h.boss ? ' Something huge walks with them.' : ''}`) + many, kind: 'bad' });
        this.snd.push('warn');
      }
      if (this.phaseT <= 0) {
        if (this.day <= this.nights) this.startNight(); else this.phaseT = 0;
      }
    } else if (this.phaseT <= 0) {
      if (this.horde && this.horde.final) {
        // hold until the last horde is gone
        if (!this.units.some(u => u.z && u.horde) || this.phaseT < -60) this.over = { win: true, why: `The colony saw ${this.nights} nights through.` };
      } else this.startDay();
    }
    // darkness: dusk over the last 14s of day, dawn over the first 8s
    let target = 0;
    if (this.phase === 'night') target = 1;
    else if (this.phaseT < 14 && this.day <= this.nights) target = 1 - this.phaseT / 14;
    this.dark += (target - this.dark) * Math.min(1, dt * 1.5);
    // spawn the horde in a column over ~20 seconds
    const h = this.horde;
    if (h && h.queue && h.queue.length) {
      h.spawnT -= dt;
      while (h.spawnT <= 0 && h.queue.length) {
        h.spawnT += h.per;
        const k = h.queue.pop(), e = h.edges[(Math.random() * h.edges.length) | 0], p = this.edgePoint(e);
        this.spawnZ(k, p.x + (Math.random() - 0.5), p.y + (Math.random() - 0.5), 'hunt', { horde: true });
      }
    }
  }
  // time until the next night (for the HUD)
  untilNight() { return this.phase === 'day' ? this.phaseT : 0; }

  // ── main step ─────────────────────────────────────────
  step(dt) {
    if (this.over) return;
    this.time += dt; this.tick++;
    this.stepClock(dt);
    if (this.flowDirty && this.time - this.flowT > 0.4) { this.buildFlow(); this.flowT = this.time; }
    if (this.lightDirty) this.updateLight();
    this.buildHash();
    this.pathBudget = 14;
    this.flareCd = Math.max(0, this.flareCd - dt);
    for (let k = this.flares.length - 1; k >= 0; k--) { const f = this.flares[k]; f.t -= dt; if (f.t <= 0) this.flares.splice(k, 1); else if (this.tick % 30 === 0) this.noise(f.x, f.y, this.flareStat('radius') * 0.7, true); }
    // noise wakes the dead
    for (const n of this.noises) {
      this.near(n.x, n.y, n.r, z => {
        if (!z.z || z.boss) return;
        if (z.state === 'idle' || (n.loud && z.state !== 'chase')) {
          if (dist(z.x, z.y, n.x, n.y) > n.r) return;
          z.state = 'lure'; z.goal = { x: n.x + (Math.random() - 0.5) * 2, y: n.y + (Math.random() - 0.5) * 2 }; z.path = null; z.lureT = 25;
        }
      });
    }
    this.noises.length = 0;
    // economy, once a second
    if (this.tick % 30 === 0) this.stepEcon(1);
    // buildings
    for (let i = this.blds.length - 1; i >= 0; i--) { const b = this.blds[i]; if (b) this.stepBld(b, dt); }
    // units
    for (let i = this.units.length - 1; i >= 0; i--) { const u = this.units[i]; if (!u || u.hp <= 0) continue; u.z ? this.stepZ(u, dt) : this.stepU(u, dt); }
    this.separate(dt);
    this.stepProjs(dt);
    // the fallen rise again
    for (let k = this.risers.length - 1; k >= 0; k--) {
      const r = this.risers[k]; r.t -= dt;
      if (r.t <= 0) { this.risers.splice(k, 1); this.spawnZ('shambler', r.x, r.y, 'hunt'); this.fx.push({ t: 'rise', x: r.x, y: r.y }); this.snd.push('groan'); }
    }
    // crates
    for (const c of this.crates) {
      if (c.taken) continue;
      for (const u of this.units) if (!u.z && Math.abs(u.x - c.x - 0.5) < 0.8 && Math.abs(u.y - c.y - 0.5) < 0.8) {
        c.taken = true;
        const amt = { wood: 40, stone: 30, iron: 18, coin: 35 }[c.kind];
        this.res[c.kind] += amt;
        this.fx.push({ t: 'text', x: c.x + 0.5, y: c.y + 0.5, s: `+${amt} ${c.kind}`, c: '#ffd88a' });
        this.snd.push('pickup');
        break;
      }
    }
    if (this.tick % 8 === 0) this.updateVis();
  }
  stepEcon(dt) {
    this.updateEcon();
    const E = this.econ;
    for (const k of RES) this.res[k] += E.rate[k] * dt;
  }
  stepBld(b, dt) {
    b.hitFlash = Math.max(0, b.hitFlash - dt);
    if (b.side === 1) { // nest
      b.spawnT -= dt;
      if (b.spawnT <= 0) {
        b.spawnT = 32 + Math.random() * 10;
        const live = this.units.filter(u => u.nest === b.id).length;
        if (live < 7) {
          const z = this.spawnZ(Math.random() < 0.25 ? 'runner' : 'shambler', b.x + 1 + (Math.random() - 0.5) * 2.5, b.y + 2.4, this.phase === 'night' ? 'hunt' : 'idle', { nest: b.id });
          z.home = { x: b.x + 1 + (Math.random() - 0.5) * 4, y: b.y + 1 + (Math.random() - 0.5) * 4 };
        }
      }
      return;
    }
    const d = BUILDINGS[b.kind];
    if (b.built < 1) {
      const add = dt / d.build;
      b.built = Math.min(1, b.built + add);
      b.hp = Math.min(b.maxhp, b.hp + b.maxhp * add * 0.9);
      if (b.built >= 1) { this.stats.built++; this.lightDirty = true; this.updateEcon(); this.fx.push({ t: 'done', x: b.x + b.w / 2, y: b.y + b.h / 2, small: b.w === 1 }); if (!d.wall && !d.trap) this.snd.push('built'); }
      return;
    }
    // dawn mends what the night broke
    if (b.hp < b.maxhp) {
      const mortar = this.has('mortar');
      if (this.phase === 'day' ? this.time - b.lastHit > 6 : mortar && this.time - b.lastHit > 15) b.hp = Math.min(b.maxhp, b.hp + b.maxhp * (mortar ? 0.04 : 0.02) * dt);
    }
    if (b.up) { b.up.t += dt; if (b.up.t >= b.up.total) this.finishUpgrade(b); }
    if (b.infect > 0) b.infect = Math.max(0, b.infect - dt * 0.04);
    if (d.noise && this.tick % 60 === b.id % 60) this.noise(b.x + 1, b.y + 1, d.noise * this.bmod(b, 'noise'), false);
    if (d.trap) {
      const pulse = this.tick % 15 === 0, dmg = (this.has('stakes') ? 26 : 13) * 0.5 * this.bmod(b, 'dmg');
      this.near(b.x + 0.5, b.y + 0.5, 1.2, z => {
        if (!z.z || z.flier || (z.x | 0) !== b.x || (z.y | 0) !== b.y) return;
        z.slow = 0.3;
        if (pulse) { this.damage(z, dmg, null); b.hp -= 2.5; this.fx.push({ t: 'hit', x: z.x, y: z.y, z: false }); }
      });
      if (b.hp <= 0) this.kill(b, null);
      return;
    }
    if (d.atk) {
      b.cd -= dt * this.econ.eff;
      if (b.cd <= 0) {
        const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
        let range = this.bRange(b);
        let best = null, bd = range * range;
        this.near(cx, cy, range, z => {
          if (!z.z || z.hp <= 0) return;
          const dd = (z.x - cx) ** 2 + (z.y - cy) ** 2;
          if (dd < bd) { bd = dd; best = z; }
        });
        if (best) {
          const dmg = d.atk.dmg * (b.kind === 'tower' && this.has('fletching') ? 1.4 : 1) * this.bmod(b, 'dmg');
          const splash = (d.atk.splash || 0) * this.bmod(b, 'splash') + this.bmod(b, 'splashR');
          const ex = splash ? { splash } : {}; if (b.kind === 'tower' && b.lv >= 2) ex.fire = true;
          this.shoot(b, best, dmg, d.atk.proj, ex);
          this.noise(cx, cy, d.atk.noise, false);
          b.cd = d.atk.cd * this.bmod(b, 'cd'); b.face = best.x - best.y > cx - cy ? 1 : -1;
        } else b.cd = 0.2;
      }
    }
    if (b.kind === 'barracks' && b.queue.length) {
      const q = b.queue[0]; q.t += dt * this.bmod(b, 'train');
      if (q.t >= q.total) {
        b.queue.shift();
        const p = this.freeNear(b.x + 1, b.y + b.h + 0.5);
        const u = this.addUnit(q.kind, p.x, p.y, 0);
        const vet = this.bmod(b, 'vet'); if (vet) { u.rank = Math.min(RANKS.length - 1, vet); this.refreshUnit(u); u.hp = u.maxhp; }
        this.stats.fighters++;
        if (b.rally) this.order([u.id], 'amove', b.rally.x, b.rally.y);
        this.snd.push('ready'); this.updateEcon();
        this.alerts.push({ msg: `${UNITS[q.kind].name} ready.`, kind: 'good', x: p.x, y: p.y });
      }
    }
    // a house with the dead at the door slowly turns
    if (d.house && b.infect >= 1) {
      b.infect = 0;
      this.fx.push({ t: 'collapse', x: b.x + b.w / 2, y: b.y + b.h / 2 });
      this.remove(b); this.stats.lost++;
      this.rise(b, this.has('cottages') ? 5 : 4);
      this.updateEcon();
    }
  }
  freeNear(x, y) {
    for (let r = 0; r < 5; r++) for (let k = 0; k < 12; k++) {
      const a = k / 12 * 6.283, px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
      const tx = Math.floor(px), ty = Math.floor(py);
      if (this.inb(tx, ty) && !this.terrBlock(tx, ty) && !this.bgrid[this.idx(tx, ty)]) return { x: px, y: py };
    }
    return { x, y };
  }

  // move toward (tx,ty), sliding along blocked tiles. Returns the building bumped into, if any.
  moveToward(u, tx, ty, dt, speedMul = 1) {
    const dx = tx - u.x, dy = ty - u.y, d = Math.hypot(dx, dy);
    if (d < 0.02) { u.moving = false; return null; }
    const cx = clamp(u.x | 0, 0, this.N - 1), cy = clamp(u.y | 0, 0, this.N - 1);
    let sp = defOf(u).speed * this.moveCost(u, cx, cy) * speedMul;
    if (u.slow > 0) sp *= 0.5;
    const s = Math.min(d, sp * dt);
    const nx = u.x + dx / d * s, ny = u.y + dy / d * s;
    let bump = null;
    const blockAt = (x, y) => {
      const ix = Math.floor(x), iy = Math.floor(y);
      if (!this.blockedFor(u, ix, iy)) return false;
      if (u.z && !bump) { const b = this.bAt(ix, iy); if (b && b.side === 0) bump = b; }
      return true;
    };
    const r = 0.18;
    const ox = u.x, oy = u.y;
    if (!blockAt(nx + Math.sign(dx) * r, u.y)) u.x = nx;
    if (!blockAt(u.x, ny + Math.sign(dy) * r)) u.y = ny;
    u.x = clamp(u.x, 0.05, this.N - 0.05); u.y = clamp(u.y, 0.05, this.N - 0.05);
    const moved = Math.hypot(u.x - ox, u.y - oy);
    u.moving = moved > 0.001;
    if (Math.abs(dx - dy) > 0.01) u.face = (dx - dy) > 0 ? 1 : -1;
    u.anim += moved * 4.5;
    u.stuck = moved < s * 0.25 ? (u.stuck || 0) + dt : 0;
    return bump;
  }
  followPath(u, dt) {
    if (!u.path || !u.path.length) return true;
    const [px, py] = u.path[0];
    const last = u.path.length === 1, gx = last && u.order.x != null ? u.order.x : px + 0.5, gy = last && u.order.y != null ? u.order.y : py + 0.5;
    this.moveToward(u, gx, gy, dt);
    if (dist(u.x, u.y, gx, gy) < (last ? 0.08 : 0.35)) u.path.shift();
    if (u.stuck > 0.8) { u.path = null; u.stuck = 0; return true; }
    return !u.path || !u.path.length;
  }
  attackTick(u, tgt, dt) { // returns true while engaged
    const d = defOf(u);
    const range = u.z ? d.range : this.uRange(u);
    const g = this.gap(u, tgt);
    if (g > range) return false;
    u.moving = false;
    const tx = tgt.cls === 'bld' ? tgt.x + tgt.w / 2 : tgt.x, ty = tgt.cls === 'bld' ? tgt.y + tgt.h / 2 : tgt.y;
    if (Math.abs((tx - u.x) - (ty - u.y)) > 0.05) u.face = (tx - u.x) - (ty - u.y) > 0 ? 1 : -1;
    if (u.cd <= 0) {
      const dmg = u.z ? d.dmg : this.uDmg(u);
      u.cd = (u.z ? d.cd : this.uCd(u)) * (0.9 + Math.random() * 0.2);
      u.lunge = 0.18;
      if (d.proj) this.shoot(u, tgt, dmg, d.proj);
      else if (u.kind === 'bloater') { this.kill(u, null); return true; }
      else { this.damage(tgt, dmg, u); this.fx.push({ t: 'hit', x: tx, y: ty, z: u.z }); this.snd.push(u.z ? 'claw' : 'stab'); }
      if (!u.z && d.noise) this.noise(u.x, u.y, this.uNoise(u), false);
    }
    return true;
  }
  // ── fighters ──────────────────────────────────────────
  stepU(u, dt) {
    const d = UNITS[u.kind];
    u.cd -= dt; u.lunge = Math.max(0, u.lunge - dt); u.hitFlash = Math.max(0, u.hitFlash - dt);
    const surg = this.has('surgeons');
    if ((this.phase === 'day' || surg) && u.hp < u.maxhp && this.time - (u.lastHit || -99) > 5 && this.lit[this.idx(u.x | 0, u.y | 0)]) u.hp = Math.min(u.maxhp, u.hp + (surg ? 6 : 2) * dt);
    const o = u.order;
    let tgt = u.tid ? this.ents.get(u.tid) : null;
    if (tgt && (tgt.hp <= 0 || !this.visible(tgt))) { tgt = null; u.tid = 0; if (o.type === 'attack') { u.order = { type: 'idle' }; u.anchor = { x: u.x, y: u.y }; } }
    // look for trouble
    u.scanT -= dt;
    if (u.scanT <= 0 && o.type !== 'move') {
      u.scanT = 0.25;
      if (!tgt || (o.type !== 'attack' && this.gap(u, tgt) > this.uRange(u))) {
        const r = o.type === 'hold' ? this.uRange(u) + 0.6 : this.sightOf(u);
        const e = this.nearestEnemy(u, r, z => this.vis[this.idx(z.x | 0, z.y | 0)]);
        if (e) { tgt = e; u.tid = e.id; }
        else if (o.type !== 'attack') { tgt = null; u.tid = 0; }
      }
    }
    if (tgt) {
      if (this.attackTick(u, tgt, dt)) return;
      if (o.type === 'hold') { u.moving = false; return; }
      // leash idle fighters to where they were told to stand
      if (o.type === 'idle' && dist(u.x, u.y, u.anchor.x, u.anchor.y) > 7) { u.tid = 0; tgt = null; u.order = { type: 'move', x: u.anchor.x, y: u.anchor.y }; u.path = null; }
      else {
        const tx = tgt.cls === 'bld' ? tgt.x + tgt.w / 2 : tgt.x, ty = tgt.cls === 'bld' ? tgt.y + tgt.h / 2 : tgt.y;
        if (!u.chasePath || u.chaseT <= 0 || u.chaseFor !== tgt.id) { u.chasePath = this.findPath(u, tx, ty); u.chaseT = 0.8; u.chaseFor = tgt.id; }
        u.chaseT -= dt;
        if (u.chasePath.length > 1) {
          const [px, py] = u.chasePath[0];
          this.moveToward(u, px + 0.5, py + 0.5, dt);
          if (dist(u.x, u.y, px + 0.5, py + 0.5) < 0.4) u.chasePath.shift();
        } else this.moveToward(u, tx, ty, dt);
        return;
      }
    }
    if (o.type === 'move' || o.type === 'amove') {
      if (!u.path) { u.path = this.findPath(u, o.x, o.y); if (!u.path.length) u.path.push([Math.floor(o.x), Math.floor(o.y)]); }
      if (this.followPath(u, dt)) { u.order = { type: 'idle' }; u.anchor = { x: u.x, y: u.y }; u.moving = false; }
      return;
    }
    u.moving = false;
  }
  // ── the dead ──────────────────────────────────────────
  stepZ(u, dt) {
    const d = ZOMBIES[u.kind];
    u.cd -= dt; u.lunge = Math.max(0, u.lunge - dt); u.hitFlash = Math.max(0, u.hitFlash - dt); u.slow = Math.max(0, (u.slow || 0) - dt);
    let tgt = u.tid ? this.ents.get(u.tid) : null;
    if (tgt && tgt.hp <= 0) { tgt = null; u.tid = 0; }
    u.scanT -= dt;
    if (u.scanT <= 0) {
      u.scanT = 0.4 + Math.random() * 0.2;
      const sight = d.sight + (this.dark > 0.5 ? 1 : 0);
      if (u.state === 'idle' && !tgt) {
        // the dormant only notice what comes close
        const e = this.nearestEnemy(u, sight * 0.7);
        if (e) { tgt = e; u.tid = e.id; u.state = 'chase'; }
      } else if (u.state !== 'idle') {
        const e = this.nearestEnemy(u, d.proj ? Math.max(sight, d.range) : sight);
        if (e) { if (!tgt || tgt.cls === 'bld' || this.gap(u, e) < this.gap(u, tgt) - 0.5) { tgt = e; u.tid = e.id; } if (u.state !== 'chase') { u.prev = u.state; u.state = 'chase'; } }
        else if (d.proj || d.flier) {
          // spitters and gaunts pick a building to work on
          const b = this.nearestBld(u, d.flier ? 40 : d.range + 0.5, d.flier);
          if (b) { tgt = b; u.tid = b.id; }
        }
        if (tgt && tgt.cls === 'unit' && this.gap(u, tgt) > sight + 3) { tgt = null; u.tid = 0; u.state = u.prev || 'hunt'; }
      }
    }
    if (tgt) {
      const blocked = !d.proj && !u.flier && tgt.cls === 'unit' && this.walled(u.x, u.y, tgt.x, tgt.y);
      if (!blocked && this.attackTick(u, tgt, dt)) return;
      if (d.proj && this.gap(u, tgt) <= d.range) return;
      const tx = tgt.cls === 'bld' ? tgt.x + tgt.w / 2 : tgt.x, ty = tgt.cls === 'bld' ? tgt.y + tgt.h / 2 : tgt.y;
      const bump = this.moveToward(u, tx, ty, dt);
      if (bump) { this.claw(u, bump, dt); return; }
      if (u.stuck > 0.6) { u.tid = 0; u.state = 'hunt'; u.stuck = 0; }
      return;
    }
    if (u.state === 'chase') u.state = u.prev || 'hunt';
    if (u.state === 'idle') {
      u.wanderT -= dt;
      if (u.wanderT <= 0) { u.wanderT = 4 + Math.random() * 8; u.goal = { x: u.home.x + (Math.random() - 0.5) * 3, y: u.home.y + (Math.random() - 0.5) * 3 }; }
      if (u.goal && dist(u.x, u.y, u.goal.x, u.goal.y) > 0.1) this.moveToward(u, u.goal.x, u.goal.y, dt, 0.35); else u.moving = false;
      return;
    }
    if (u.state === 'lure') {
      u.lureT -= dt;
      if (!u.path && this.pathBudget > 0) { this.pathBudget--; u.path = this.findPath(u, u.goal.x, u.goal.y); }
      let arrived = false;
      if (u.path && u.path.length) {
        const [px, py] = u.path[0];
        const bump = this.moveToward(u, px + 0.5, py + 0.5, dt);
        if (bump) { this.claw(u, bump, dt); return; }
        if (dist(u.x, u.y, px + 0.5, py + 0.5) < 0.4) u.path.shift();
      } else if (u.path) arrived = true;
      if (arrived || u.lureT <= 0 || dist(u.x, u.y, u.goal.x, u.goal.y) < 1) {
        u.path = null;
        // near the colony, or after dark, they keep coming
        if (this.dark > 0.5 || this.flowDist[this.idx(u.x | 0, u.y | 0)] < 12) u.state = 'hunt';
        else { u.state = 'idle'; u.home = { x: u.x, y: u.y }; }
      }
      return;
    }
    // hunt
    if (u.flier) {
      const b = this.nearestBld(u, 60, true);
      if (b) { u.tid = b.id; } else u.moving = false;
      return;
    }
    const i = this.idx(clamp(u.x | 0, 0, this.N - 1), clamp(u.y | 0, 0, this.N - 1));
    const nxt = this.flowNext[i];
    if (nxt < 0) { u.moving = false; return; }
    const b = this.bgrid[nxt] ? this.ents.get(this.bgrid[nxt]) : null;
    if (b && b.side === 0 && b.kind !== 'spikes') {
      if (this.gap(u, b) <= d.range + 0.15) { this.claw(u, b, dt); return; }
    }
    const nx = nxt % this.N + 0.5, ny = ((nxt / this.N) | 0) + 0.5;
    // jitter so a column doesn't walk in single file
    const jx = ((u.id * 7919) % 100) / 100 - 0.5, jy = ((u.id * 104729) % 100) / 100 - 0.5;
    const bump = this.moveToward(u, nx + jx * 0.5, ny + jy * 0.5, dt);
    if (bump) this.claw(u, bump, dt);
  }
  claw(u, b, dt) {
    if (b.hp <= 0) return;
    u.moving = false;
    if (BUILDINGS[b.kind] && BUILDINGS[b.kind].house) this.infect(b, dt * 0.05);
    if (u.kind === 'bloater') { this.kill(u, null); return; }
    const d = ZOMBIES[u.kind];
    if (d.proj) { this.attackTick(u, b, dt); return; }
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    if (Math.abs((cx - u.x) - (cy - u.y)) > 0.05) u.face = (cx - u.x) - (cy - u.y) > 0 ? 1 : -1;
    if (u.cd <= 0) {
      u.cd = d.cd * (0.9 + Math.random() * 0.2); u.lunge = 0.18;
      this.damage(b, d.dmg, u);
      this.fx.push({ t: 'hit', x: lerp(u.x, cx, 0.5), y: lerp(u.y, cy, 0.5), z: true, wood: true });
      this.snd.push('thud');
    }
  }
  // infection builds with every claw at the door, but never faster than ~8 seconds to turn
  infect(b, amt) {
    if (b.infTick !== this.tick) { b.infTick = this.tick; b.infAdd = 0; }
    const room = SIM_DT * 0.125 * this.bmod(b, 'infect') - b.infAdd; if (room <= 0) return;
    const a = Math.min(room, amt); b.infAdd += a; b.infect = Math.min(1, b.infect + a);
    if (b.infect > 0.5 && !b.infWarned) { b.infWarned = true; this.alerts.push({ msg: 'A Shack is being overrun. Clear the dead off it!', kind: 'bad', x: b.x + 1, y: b.y + 1, ping: true }); this.snd.push('alarm'); }
    if (b.infect < 0.2) b.infWarned = false;
  }
  nearestBld(u, r, soft) {
    let best = null, bd = r * r;
    for (const b of this.blds) {
      if (b.side !== 0) continue;
      const d = BUILDINGS[b.kind];
      if (soft && (d.wall || d.trap)) continue;
      const dd = (b.x + b.w / 2 - u.x) ** 2 + (b.y + b.h / 2 - u.y) ** 2;
      if (dd < bd) { bd = dd; best = b; }
    }
    return best;
  }
  separate(dt) {
    const us = this.units;
    for (let i = 0; i < us.length; i++) {
      const a = us[i];
      const ra = this.radius(a);
      this.near(a.x, a.y, 1.6, b => {
        if (b === a || b.id < a.id) return;
        if (a.flier !== b.flier) return;
        const rb = this.radius(b), dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy, m = (ra + rb) * 0.85;
        if (d2 >= m * m || d2 < 1e-6) return;
        const d = Math.sqrt(d2), push = (m - d) * 0.5;
        const wa = a.z === b.z ? 0.5 : a.z ? 0.7 : 0.3, wb = 1 - wa;
        const ux = dx / d, uy = dy / d;
        this.nudge(a, -ux * push * wa * 2, -uy * push * wa * 2);
        this.nudge(b, ux * push * wb * 2, uy * push * wb * 2);
      });
    }
  }
  nudge(u, dx, dy) {
    const nx = u.x + dx, ny = u.y + dy;
    if (!this.blockedFor(u, Math.floor(nx), Math.floor(u.y))) u.x = clamp(nx, 0.05, this.N - 0.05);
    if (!this.blockedFor(u, Math.floor(u.x), Math.floor(ny))) u.y = clamp(ny, 0.05, this.N - 0.05);
  }
  stepProjs(dt) {
    for (let k = this.projs.length - 1; k >= 0; k--) {
      const p = this.projs[k];
      const t = this.ents.get(p.tid);
      if (t && t.hp > 0) { p.tx = t.cls === 'bld' ? t.x + t.w / 2 : t.x; p.ty = t.cls === 'bld' ? t.y + t.h / 2 : t.y; }
      const d = dist(p.x, p.y, p.tx, p.ty), s = p.spd * dt;
      if (d <= s) {
        this.projs.splice(k, 1);
        const src = this.ents.get(p.src) || { z: p.srcZ, kind: p.srcZ ? 'spitter' : 'ranger' };
        if (p.splash) {
          this.fx.push({ t: 'blast', x: p.tx, y: p.ty, small: true, c: '#e8d8b0' });
          this.near(p.tx, p.ty, p.splash + 0.5, z => { if (z.z && dist(z.x, z.y, p.tx, p.ty) < p.splash) this.damage(z, z.id === p.tid ? p.dmg : p.dmg * 0.6, null); });
        } else if (t && t.hp > 0) {
          this.damage(t, p.dmg, src.z || src.cls === 'unit' ? src : null);
          if (p.kind === 'bile') { this.fx.push({ t: 'splash', x: p.tx, y: p.ty }); if (t.cls === 'bld' && BUILDINGS[t.kind] && BUILDINGS[t.kind].house) this.infect(t, 0.03); }
          else this.fx.push({ t: 'hit', x: p.tx, y: p.ty, z: false });
        }
        continue;
      }
      p.x += (p.tx - p.x) / d * s; p.y += (p.ty - p.y) / d * s;
    }
  }
}

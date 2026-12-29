'use strict';
// ── app shell: screens, loop, dawn snapshots ──────────────────
const App = {
  state: 'menu', game: null, renderer: null, speed: 1, paused: false, acc: 0,
  settings: Object.assign({ music: 0.4, sfx: 0.7, edgePan: true, shake: true, ui: 1, tapOrder: 'amove' }, store.get('settings', {})),
  best: store.get('best', {}),
  lastCfg: null, snap: null,

  boot() {
    this.ui = new UI(this);
    this.screen = document.getElementById('screen');
    this.modal = document.getElementById('modal'); this.modalBody = document.getElementById('modal-body');
    this.applySettings();
    this.showMenu();
    let last = performance.now();
    const loop = now => {
      const dt = Math.min(0.1, (now - last) / 1000); last = now;
      try { this.frame(dt); } catch (err) { Diag.report(err, 'frame'); }
      if (now - (this.beatT || 0) > 3000) { this.beatT = now; try { Diag.beat(this.summary()); } catch (_) {} }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
    document.addEventListener('pointerdown', () => Sound.init(), { capture: true });
    window.__lastlantern = this;
  },
  applySettings() {
    const s = this.settings;
    document.documentElement.style.setProperty('--ui', s.ui);
    Sound.setVol('music', s.music); Sound.setVol('sfx', s.sfx);
    if (this.renderer) this.renderer.settings.shake = s.shake;
    store.set('settings', s);
  },

  // what the game is doing, for the crash reporter
  summary() {
    const g = this.game, c = Sound.ctx, m = performance.memory;
    return {
      state: this.state, paused: this.paused, speed: this.speed, size: g && g.N, day: g && g.day, phase: g && g.phase, t: g && Math.round(g.time),
      units: g && g.units.length, dead: g && g.units.filter(u => u.z).length, blds: g && g.blds.length,
      audio: c ? c.state : Sound.off ? 'off (faults)' : 'none', voices: Sound.voices, music: Sound.musVoices, faults: Sound.fails,
      maps: this.mapsMade || 0, touch: !!(this.ui && this.ui.touchMode), heapMB: m ? Math.round(m.usedJSHeapSize / 1e6) : undefined,
      at: new Date().toISOString(),
    };
  },
  // ── games ───────────────────────────────────────────────
  newGame(cfg) {
    // free the old map's canvases now: WebKit holds canvas memory until a garbage collection and
    // counts it against a per-page cap, so a few new maps in a row could exhaust it on iPhone
    if (this.renderer) this.renderer.dispose();
    this.mapsMade = (this.mapsMade || 0) + 1;
    this.game = new Game(cfg);
    this.renderer = new Renderer(document.getElementById('view'), this.game);
    this.renderer.settings.shake = this.settings.shake;
    const h = this.game.hall; this.renderer.centerOn(h.x + 1.5, h.y + 3);
  },
  startPlay(cfg) {
    this.lastCfg = cfg;
    this.newGame(cfg);
    this.renderer.cam.z = 1.05;
    this.ui.attach(this.game, this.renderer);
    this.state = 'play'; this.paused = false; this.speed = 1; this.acc = 0; this.endT = 0;
    this.takeSnap();
    this.screen.innerHTML = ''; this.closeModal();
    document.getElementById('hud').hidden = false;
    this.updateSpeedBtn();
    Sound.init(); Sound.startMusic();
  },
  takeSnap() {
    const g = this.game; g.dawnFlag = false;
    g.fx.length = 0; g.snd.length = 0; g.alerts.length = 0;
    try { this.snap = { day: g.day, data: structuredClone(g) }; } catch (e) { console.warn('snapshot failed', e); this.snap = null; }
  },
  retryDawn() {
    if (!this.snap) return;
    const g = Object.assign(Object.create(Game.prototype), structuredClone(this.snap.data));
    this.game = g; this.renderer.setGame(g); this.renderer.parts.length = 0; this.renderer.texts.length = 0;
    this.ui.attach(g, this.renderer);
    const h = g.hall; if (h) this.renderer.centerOn(h.x + 1.5, h.y + 3);
    this.state = 'play'; this.paused = false; this.acc = 0; this.endT = 0;
    this.screen.innerHTML = ''; this.closeModal();
    document.getElementById('hud').hidden = false;
    this.ui.toast(`Back to the dawn of day ${g.day}.`, 'good');
    Sound.startMusic();
  },
  // a quiet background scene for the menus: a little colony at night with the dead coming
  startAttract() {
    const biomes = Object.keys(BIOMES), seed = 1 + Math.floor(Math.random() * 9999);
    this.newGame({ size: 44, seed, biome: biomes[seed % biomes.length], length: 'short', diff: 'calm' });
    const g = this.game, H = g.hall;
    g.res = { wood: 9999, stone: 9999, iron: 9999, coin: 9999 };
    g.research.masonry = true;
    const tryPlace = (kind, x, y) => { if (!g.placeError(kind, x, y)) { const b = g.addBld(kind, x, y, 0, true); return b; } };
    for (const [dx, dy] of [[-4, -1], [5, 0], [0, -4], [1, 5], [-4, 3], [4, -4]]) tryPlace(dx % 2 ? 'tower' : 'shack', H.x + dx, H.y + dy);
    for (let k = 0; k < 40; k++) { const a = k / 40 * 6.283, x = Math.round(H.x + 1 + Math.cos(a) * 7.5), y = Math.round(H.y + 1 + Math.sin(a) * 7.5); tryPlace(k % 10 ? 'stonewall' : 'gate', x, y); }
    g.updateLight(); g.updateEcon();
    g.day = 4; g.nextHorde = g.planHorde(4); g.startNight(); g.alerts.length = 0;
    g.phaseT = 9999; g.dark = 0.9;
    g.explored.fill(1);
    this.renderer.cam.z = 0.85; this.attractT = 0;
    this.ui.g = g; this.ui.r = this.renderer;
  },
  frame(dt) {
    const g = this.game;
    if (this.state === 'play' && g) {
      if (!this.paused) {
        this.acc += dt * this.speed;
        let n = 0;
        while (this.acc >= SIM_DT && n++ < 10) { g.step(SIM_DT); this.acc -= SIM_DT; }
        if (n >= 10) this.acc = 0;
      }
      if (g.dawnFlag) this.takeSnap();
      try { this.playSounds(g); Sound.night = g.dark; Sound.tick(); } catch (e) { g.snd.length = 0; Sound.fail(e); }
      this.ui.update(dt);
      this.renderer.frame(dt, this.ui);
      if (g.over) {
        this.endT += dt;
        if (this.endT > 2.2 && this.state === 'play') this.showEnd();
      }
    } else if (g && this.renderer && (this.state === 'menu' || this.state === 'end' || this.state === 'paused')) {
      if (this.state === 'menu') {
        for (let k = 0; k < 2; k++) g.step(dt / 2); g.snd.length = 0; g.alerts.length = 0; g.dark = 0.85; g.updateVis();
        g.vis.fill(1);
        this.attractT += dt;
        const H = g.hall; this.renderer.centerOn(H.x + 1.5 + Math.sin(this.attractT * 0.05) * 7, H.y + 1.5 + Math.cos(this.attractT * 0.04) * 5);
        if (g.over || this.attractT > 150) this.startAttract();
      }
      this.renderer.frame(dt, null);
      try { Sound.tick(); } catch (e) { Sound.fail(e); }
    }
  },
  playSounds(g) {
    const seen = new Set();
    for (const s of g.snd) { if (seen.size > 5) break; if (!seen.has(s)) { seen.add(s); Sound.play(s); } }
    g.snd.length = 0;
  },
  togglePause() {
    if (this.state !== 'play') return;
    this.paused = !this.paused;
    document.getElementById('b-pause').textContent = this.paused ? '▶' : '❚❚';
    document.getElementById('pausedTag').hidden = !this.paused;
  },
  cycleSpeed(dir = 1) {
    const s = [0.5, 1, 1.5, 2, 3];
    let i = s.indexOf(this.speed); i = clamp(i + dir, 0, s.length - 1);
    if (dir > 0 && this.speed === s[s.length - 1]) i = 0;
    this.speed = s[i]; this.updateSpeedBtn();
  },
  updateSpeedBtn() { document.getElementById('b-speed').textContent = this.speed + '×'; },

  // ── screens ─────────────────────────────────────────────
  showMenu() {
    this.state = 'menu';
    document.getElementById('hud').hidden = true; this.closeModal();
    this.startAttract();
    const b = this.best;
    this.screen.innerHTML = `<div class="menu">
      <h1 class="logo">Last Lantern</h1>
      <p class="tag">Hold the light until the last night ends</p>
      <p class="blurb">Raise a frontier colony around its lantern, feed and house your people, wall them in, and hold against the hordes that come at every nightfall.</p>
      <button class="mbtn primary" id="m-new">New colony<small>Choose the land, the length and how grim it gets</small></button>
      <button class="mbtn" id="m-tut">First colony<small>Short, calm, with tips on screen</small></button>
      <button class="mbtn" id="m-help">How to play<small>Controls, the colony and the dead</small></button>
      <button class="mbtn" id="m-set">Settings</button>
      ${Object.keys(b).length ? `<p class="foot">Best: ${Object.entries(b).map(([k, v]) => `${LENGTHS[k.split(':')[0]]?.name || k} / ${DIFFICULTY[k.split(':')[1]]?.name || ''}: ${v}`).join(' · ')}</p>` : ''}
      <p class="foot">An original zombie colony-defense game. Uses the isometric RTS view from Kilnblood.</p>
    </div>`;
    document.getElementById('m-new').onclick = () => this.showSetup();
    document.getElementById('m-tut').onclick = () => this.startPlay({ size: 52, seed: 1 + Math.floor(Math.random() * 9999), biome: 'vale', length: 'short', diff: 'calm', tutorial: true });
    document.getElementById('m-help').onclick = () => this.openHelp();
    document.getElementById('m-set').onclick = () => this.openSettings();
  },
  showSetup() {
    const c = Object.assign({ size: 60, biome: 'vale', length: 'standard', diff: 'grim', seed: 1 + Math.floor(Math.random() * 9999), tutorial: false }, this.lastCfg || {});
    c.seed = 1 + Math.floor(Math.random() * 9999);
    const seg = (key, opts) => `<div class="seg" data-key="${key}">${opts.map(([v, l, t]) => `<button data-v="${v}" class="${String(c[key]) === String(v) ? 'on' : ''}" ${t ? `title="${esc(t)}"` : ''}>${l}</button>`).join('')}</div>`;
    this.screen.innerHTML = `<div class="panel setup">
      <h2>New colony</h2><p class="lede">Every map is new: a clearing in the middle, the dead all around.</p>
      <div class="field"><span>Land</span>${seg('biome', Object.entries(BIOMES).map(([k, B]) => [k, B.name]))}</div>
      <div class="field"><span>Map size</span>${seg('size', [[48, 'Small'], [60, 'Medium'], [72, 'Large']])}</div>
      <div class="field"><span>Length</span>${seg('length', Object.entries(LENGTHS).map(([k, L]) => [k, L.name, L.desc]))}</div>
      <div class="field"><span>Difficulty</span>${seg('diff', Object.entries(DIFFICULTY).map(([k, D]) => [k, D.name, D.desc]))}</div>
      <div class="field"><span>Tips on screen</span>${seg('tutorial', [[true, 'On'], [false, 'Off']])}</div>
      <div class="field"><span>Seed</span><input type="number" id="s-seed" value="${c.seed}" min="1" max="99999"></div>
      <p class="lede" id="s-desc"></p>
      <div class="row2"><button class="mbtn" id="s-back">Back</button><button class="mbtn primary" id="s-go">Found the colony</button></div>
    </div>`;
    const desc = () => { document.getElementById('s-desc').textContent = `${LENGTHS[c.length].desc}. ${DIFFICULTY[c.diff].desc}`; };
    desc();
    this.screen.querySelectorAll('.seg').forEach(s => s.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      const k = s.dataset.key, v = b.dataset.v;
      c[k] = k === 'size' ? +v : k === 'tutorial' ? v === 'true' : v;
      s.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); desc();
    }));
    document.getElementById('s-back').onclick = () => this.showMenu();
    document.getElementById('s-go').onclick = () => { c.seed = +document.getElementById('s-seed').value || 1; this.startPlay(c); };
  },
  openModal(html) { this.modalBody.innerHTML = html; this.modal.hidden = false; },
  closeModal() { this.modal.hidden = true; this.modalBody.innerHTML = ''; },
  openPause() {
    if (this.state !== 'play') return;
    this.state = 'paused';
    const g = this.game;
    this.openModal(`<h2>Paused</h2><p class="lede">${BIOMES[g.biome].name} · ${LENGTHS[g.cfg.length].name} · ${DIFFICULTY[g.cfg.diff].name} · seed ${g.cfg.seed}</p>
      <button class="mbtn primary" id="p-res">Resume</button>
      ${this.snap ? `<button class="mbtn" id="p-dawn">Back to the dawn of day ${this.snap.day}<small>Undo everything since the last sunrise</small></button>` : ''}
      <button class="mbtn" id="p-help">How to play</button>
      <button class="mbtn" id="p-set">Settings</button>
      <button class="mbtn" id="p-restart">Start this map over</button>
      <button class="mbtn" id="p-quit">Quit to menu</button>`);
    document.getElementById('p-res').onclick = () => this.closePause();
    if (this.snap) document.getElementById('p-dawn').onclick = () => this.retryDawn();
    document.getElementById('p-help').onclick = () => this.openHelp(true);
    document.getElementById('p-set').onclick = () => this.openSettings(true);
    document.getElementById('p-restart').onclick = () => this.startPlay(this.lastCfg);
    document.getElementById('p-quit').onclick = () => { Sound.stopMusic(); this.showMenu(); };
  },
  closePause() { this.closeModal(); if (this.state === 'paused') this.state = 'play'; },
  openHelp(fromPause) {
    const wasPlay = this.state === 'play';
    if (wasPlay) this.state = 'paused';
    const zs = Object.keys(ZOMBIES).map(k => { const d = ZOMBIES[k]; return `<div class="bcard"><img src="${this.ui.r ? this.ui.portrait(k, true) : ''}" alt=""><div><h4>${d.name}</h4><div class="bstats"><span>Health <b>${d.hp}</b></span><span>Damage <b>${d.dmg}</b></span><span>Speed <b>${d.speed}</b></span>${d.bld > 1 ? `<span>vs walls <b>×${d.bld}</b></span>` : ''}</div><p>${d.desc}</p></div></div>`; }).join('');
    this.openModal(`<button class="close" id="h-x">Close</button><h2>How to play</h2>
      <div class="help">
      <p class="lede">You have a Lantern Hall, a few fighters and some timber. Every night a horde comes from the edge of the map, from a side you are warned about at dusk. Survive the last night to win. If the Hall falls, the colony is lost, but you can go back to the dawn of the day and try again.</p>
      <h3>The colony</h3>
      <ul><li><b>Lamplight</b> marks where you can build. Lamp Posts push it outward.</li>
      <li><b>Shacks</b> house colonists, who staff Farms, mills, mines and towers. If there are too few colonists, every work building slows down.</li>
      <li><b>Food</b> is a supply: Farms and hunters make it, Shacks and fighters use it. You can't build a Shack or train a fighter without spare food.</li>
      <li><b>Sawmills, Quarries and Mines</b> produce from the woods, crags and ore seams around them. Their ring shows the reach while you place them.</li>
      <li>Buildings mend themselves during the day. Fighters heal inside the lamplight.</li>
      <li><b>Upgrades.</b> Select any building and press <kbd>U</kbd> to raise it a tier. It keeps working while it upgrades. Upgrading a wall does the whole connected line. A second upgrade needs a Fortified Hall; a third needs a Lantern Keep.</li>
      <li><b>Research.</b> Select the Hall and press <kbd>R</kbd>. Later research needs a Fortified Hall or a Lantern Keep. A Barracks sells three levels of arms and armour for each fighter; the third needs a War College.</li>
      <li><b>Arms and armour</b> for each kind of fighter are bought at a Barracks. The second level needs a Drill Yard (an upgraded Barracks).</li>
      <li>Fighters earn <b>ranks</b> from kills: Veteran at 5, Elite at 15, each stronger and tougher. A War College trains recruits as Veterans.</li></ul>
      <h3>The dead</h3>
      <ul><li>Dormant packs stand in the fog. <b>Noise</b> wakes them: gunfire most of all, and mills and mines a little. Wardens, towers and spike pits are quiet.</li>
      <li>Hordes head for the nearest building. They go round walls if there is a way, and break through if there isn't.</li>
      <li>If the dead reach a Shack, its <b>infection</b> meter fills. If it fills completely, the residents turn. Fighters killed by the dead rise again.</li>
      <li>Burn out <b>nests</b> for salvage, and pick up supply caches in the wilds.</li></ul>
      <div class="bestiary">${zs}</div>
      <h3>On a touchscreen</h3>
      <ul><li><b>Tap</b> a fighter or building to select it. With fighters selected, tap the ground to send them there, or tap the dead to attack.</li>
      <li><b>Drag</b> one finger to look around; <b>pinch</b> to zoom. Tap the minimap to jump.</li>
      <li>Touch a <b>selected fighter and drag</b> to where the group should go; let go on a zombie to attack it. Taps and drags <b>attack-move</b>, so fighters stop to fight on the way. <b>Fight on / Just go</b> on the fighters' card switches that; use Just go to pull back.</li>
      <li>The <b>All</b> and <b>squad</b> buttons on the map's edge select squads: <b>hold</b> one to save the fighters you have selected, tap it to select them, tap twice to look at them. <b>Tap with two fingers</b> to deselect.</li>
      <li><b>Hold, then drag</b> to box-select fighters. <b>Double-tap</b> (or hold) a fighter to select all of that kind on screen.</li>
      <li>To build, pick a building, <b>drag</b> its ghost into place, then tap <b>✓ Place</b>. For a wall or a row of spike pits, drag one piece to where it starts and tap <b>Start here</b>, then drag to where it ends and tap <b>✓ Place</b>.</li>
      <li>Research, upgrades and demolishing take a <b>second tap</b> to confirm; the first shows the cost.</li></ul>
      <h3>Controls</h3>
      <div class="keys">
        <div><span>Select / box-select</span><span>Left click / drag</span></div>
        <div><span>Move · attack</span><span>Right click</span></div>
        <div><span>Attack-move · Stop · Hold</span><span><kbd>A</kbd> <kbd>S</kbd> <kbd>H</kbd></span></div>
        <div><span>Build tablet</span><span><kbd>B</kbd>, then the letter</span></div>
        <div><span>Lay a wall line</span><span>Drag with a wall chosen</span></div>
        <div><span>Stop placing</span><span>Right click / <kbd>Esc</kbd></span></div>
        <div><span>Demolish</span><span><kbd>X</kbd> / <kbd>Del</kbd></span></div>
        <div><span>Upgrade the selected building</span><span><kbd>U</kbd></span></div>
        <div><span>Flare</span><span><kbd>V</kbd></span></div>
        <div><span>Pause (orders still work)</span><span><kbd>Space</kbd></span></div>
        <div><span>Game speed</span><span><kbd>+</kbd> <kbd>-</kbd></span></div>
        <div><span>All fighters · Next idle</span><span><kbd>Tab</kbd> · <kbd>.</kbd></span></div>
        <div><span>Control groups</span><span><kbd>Ctrl</kbd>+<kbd>1…9</kbd>, <kbd>1…9</kbd></span></div>
        <div><span>Camera</span><span>Arrows, edges, middle-drag, wheel</span></div>
        <div><span>Jump to the Hall</span><span><kbd>Home</kbd></span></div>
      </div></div>`);
    document.getElementById('h-x').onclick = () => { if (fromPause) { this.state = 'play'; this.openPause(); } else { this.closeModal(); if (wasPlay) this.state = 'play'; } };
  },
  openSettings(fromPause) {
    const s = this.settings;
    const wasPlay = this.state === 'play'; if (wasPlay) this.state = 'paused';
    const seg = (key, opts, cur) => `<div class="seg" data-key="${key}">${opts.map(([v, l]) => `<button data-v="${v}" class="${String(cur) === String(v) ? 'on' : ''}">${l}</button>`).join('')}</div>`;
    this.openModal(`<button class="close" id="st-x">Close</button><h2>Settings</h2>
      <div class="field"><span>Music</span><input type="range" min="0" max="1" step="0.05" value="${s.music}" id="st-mus"></div>
      <div class="field"><span>Effects</span><input type="range" min="0" max="1" step="0.05" value="${s.sfx}" id="st-sfx"></div>
      <div class="field"><span>Edge panning</span>${seg('edgePan', [[true, 'On'], [false, 'Off']], s.edgePan)}</div>
      <div class="field"><span>Screen shake</span>${seg('shake', [[true, 'On'], [false, 'Off']], s.shake)}</div>
      <div class="field"><span>Interface size</span>${seg('ui', [[0.85, 'Small'], [1, 'Normal'], [1.15, 'Large']], s.ui)}</div>`);
    document.getElementById('st-mus').oninput = e => { s.music = +e.target.value; this.applySettings(); };
    document.getElementById('st-sfx').oninput = e => { s.sfx = +e.target.value; this.applySettings(); Sound.play('click'); };
    this.modalBody.querySelectorAll('.seg').forEach(sg => sg.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      const k = sg.dataset.key; s[k] = k === 'ui' ? +b.dataset.v : b.dataset.v === 'true';
      sg.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); this.applySettings();
    }));
    document.getElementById('st-x').onclick = () => { if (fromPause) { this.state = 'play'; this.openPause(); } else { this.closeModal(); if (wasPlay) this.state = 'play'; } };
  },
  showEnd() {
    const g = this.game, win = g.over.win;
    this.state = 'end'; Sound.stopMusic(); Sound.play(win ? 'victory' : 'defeat');
    document.getElementById('hud').hidden = true;
    const key = `${g.cfg.length}:${g.cfg.diff}`, score = win ? `won in ${fmtTime(g.time)}` : `held ${g.day - 1} night${g.day === 2 ? '' : 's'}`;
    if (win && (!this.best[key] || !this.best[key].startsWith('won') || this.best[key] > score)) { this.best[key] = score; store.set('best', this.best); }
    const S = g.stats;
    this.screen.innerHTML = `<div class="panel end ${win ? 'win' : 'lose'}">
      <h2>${win ? 'The lantern still burns' : 'The lantern goes out'}</h2>
      <p class="lede">${g.over.why}</p>
      <table class="st"><tr><th></th><th></th></tr>
        <tr><td>Nights held</td><td>${win ? g.nights : g.day - 1} of ${g.nights}</td></tr>
        <tr><td>Time</td><td>${fmtTime(g.time)}</td></tr>
        <tr><td>Dead put down</td><td>${S.kills}</td></tr>
        <tr><td>Most colonists</td><td>${S.peakPop}</td></tr>
        <tr><td>Buildings raised · lost</td><td>${S.built} · ${S.lost}</td></tr>
        <tr><td>Fighters trained</td><td>${S.fighters}</td></tr>
        <tr><td>Nests burned</td><td>${S.nests}</td></tr>
        <tr><td>Colonists and fighters turned</td><td>${S.turned}</td></tr>
      </table>
      <div class="row2">
        ${!win && this.snap ? `<button class="mbtn primary" id="e-dawn">Back to the dawn of day ${this.snap.day}</button>` : ''}
        <button class="mbtn ${win ? 'primary' : ''}" id="e-new">New colony</button>
        <button class="mbtn" id="e-menu">Menu</button>
      </div></div>`;
    if (!win && this.snap) document.getElementById('e-dawn').onclick = () => this.retryDawn();
    document.getElementById('e-new').onclick = () => this.showSetup();
    document.getElementById('e-menu').onclick = () => this.showMenu();
  },
};
window.addEventListener('load', () => App.boot());

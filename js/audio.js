'use strict';
// ── synthesized sound and a slow, generative score ───────────────
const Sound = {
  ctx: null, master: null, sfxG: null, musG: null, last: {}, vol: { sfx: 0.7, music: 0.45 }, musicOn: false, night: 0, nextBar: 0, bar: 0,
  // Voices are counted and capped, and every node is disconnected when its sound ends: WebKit keeps
  // connected nodes alive, so without this a long night fills memory until iOS kills the page.
  voices: 0, musVoices: 0, maxVoices: 32, maxMusVoices: 48, fails: 0, off: false,
  init() {
    if (this.off) return;
    if (this.ctx) { this.wake(); return; }
    try {
      const coarse = window.matchMedia && matchMedia('(pointer: coarse)').matches;
      if (coarse) { this.maxVoices = 18; this.maxMusVoices = 32; }
      const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
      this.ctx = new C();
      this.master = this.ctx.createGain(); this.master.gain.value = 0.8; this.master.connect(this.ctx.destination);
      this.sfxG = this.ctx.createGain(); this.sfxG.gain.value = this.vol.sfx; this.sfxG.connect(this.master);
      this.musG = this.ctx.createGain(); this.musG.gain.value = this.vol.music * 0.5; this.musG.connect(this.master);
      // shared reverb-ish delay for the score
      this.dly = this.ctx.createDelay(1.0); this.dly.delayTime.value = 0.42;
      const fb = this.ctx.createGain(); fb.gain.value = 0.38; const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1800;
      this.dly.connect(lp); lp.connect(fb); fb.connect(this.dly); lp.connect(this.musG);
      const nb = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate), d = nb.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.noiseBuf = nb;
      // one shared filter for the music's pad, rather than one per note
      this.padF = this.ctx.createBiquadFilter(); this.padF.type = 'lowpass'; this.padF.frequency.value = 700; this.padF.Q.value = 0.5; this.padF.connect(this.musG);
      this.ctx.onstatechange = () => { if (this.ctx.state !== 'running') this.nextBar = 0; };
      document.addEventListener('visibilitychange', () => {
        if (!this.ctx) return;
        if (document.hidden) this.ctx.suspend().catch(() => {}); else this.wake();
      });
    } catch (e) { this.fail(e); }
  },
  // resume after the browser suspended or interrupted audio (iOS: a call, the lock screen, another app)
  wake() {
    const c = this.ctx; if (!c || document.hidden) return;
    if (c.state === 'suspended' || c.state === 'interrupted') c.resume().catch(() => {});
  },
  // an audio fault must never stop the game: a few are tolerated, then sound turns itself off
  fail(e) {
    if (++this.fails <= 3) { console.warn('audio:', e && e.message || e); if (window.Diag) Diag.report(e, 'audio'); }
    if (this.fails >= 8 && !this.off) {
      this.off = true; console.warn('audio: too many faults, sound is now off');
      try { if (this.ctx) this.ctx.close(); } catch (_) {}
      this.ctx = null;
    }
  },
  setVol(kind, v) {
    v = Number.isFinite(+v) ? Math.max(0, Math.min(1, +v)) : 0;
    this.vol[kind] = v; if (!this.ctx) return;
    try { (kind === 'sfx' ? this.sfxG : this.musG).gain.value = kind === 'sfx' ? v : v * 0.5; } catch (e) { this.fail(e); }
  },
  // wire src → … → dest, count it, and tear the chain down when it has played
  voice(src, nodes, music) {
    if (music) this.musVoices++; else this.voices++;
    src.onended = () => {
      if (music) this.musVoices--; else this.voices--;
      src.onended = null;
      for (const n of nodes) { try { n.disconnect(); } catch (_) {} }
    };
  },
  tone(f, dur, { type = 'sine', vol = 0.2, slide = 0, attack = 0.005, at = 0, dest } = {}) {
    const c = this.ctx; if (!c) return;
    const music = dest === this.musG;
    if (music ? this.musVoices >= this.maxMusVoices : this.voices >= this.maxVoices) return;
    vol = Math.max(0.0002, vol);
    const t = c.currentTime + Math.max(0, at), o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, f * slide), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest || this.sfxG); this.voice(o, [o, g], music); o.start(t); o.stop(t + dur + 0.05);
  },
  noise(dur, { vol = 0.2, freq = 1200, q = 1, type = 'bandpass', at = 0, slide = 0 } = {}) {
    const c = this.ctx; if (!c || this.voices >= this.maxVoices) return;
    vol = Math.max(0.0002, vol);
    const t = c.currentTime + Math.max(0, at), s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noiseBuf; f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (slide) f.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.sfxG); this.voice(s, [s, f, g]); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  },
  // combat sounds that can repeat many times a second; dropped first when the mix is busy
  busyDrop: { shot: 1, rifle: 1, arrow: 1, stab: 1, claw: 1, thud: 1, splat: 1, groan: 1, bile: 1, bolt: 1 },
  play(k, gain = 1) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    try { this.play1(k, gain); } catch (e) { this.fail(e); }
  },
  play1(k, gain) {
    const now = this.ctx.currentTime;
    if (now - (this.last[k] || 0) < 0.07) return;
    if (this.busyDrop[k] && this.voices > this.maxVoices * 0.6) return;
    this.last[k] = now;
    const v = Number.isFinite(gain) && gain > 0 ? gain : 1;
    switch (k) {
      case 'click': this.tone(880, 0.05, { type: 'triangle', vol: 0.06 * v }); break;
      case 'select': this.tone(520, 0.07, { type: 'triangle', vol: 0.06 * v }); this.tone(700, 0.07, { type: 'triangle', vol: 0.04 * v, at: 0.04 }); break;
      case 'order': this.tone(330, 0.09, { type: 'triangle', vol: 0.07 * v, slide: 1.3 }); break;
      case 'error': this.tone(180, 0.18, { type: 'square', vol: 0.04 * v, slide: 0.8 }); break;
      case 'place': this.noise(0.12, { vol: 0.12 * v, freq: 500, q: 1 }); this.tone(110, 0.15, { type: 'triangle', vol: 0.1 * v, slide: 0.7 }); break;
      case 'built': [392, 523].forEach((f, i) => this.tone(f, 0.25, { type: 'triangle', vol: 0.05 * v, at: i * 0.08 })); this.noise(0.15, { vol: 0.08 * v, freq: 700 }); break;
      case 'shot': this.noise(0.09, { vol: 0.16 * v, freq: 1800, q: 0.7, slide: 0.3 }); this.tone(90, 0.08, { type: 'square', vol: 0.05 * v, slide: 0.5 }); break;
      case 'rifle': this.noise(0.22, { vol: 0.22 * v, freq: 1200, q: 0.6, slide: 0.2 }); this.tone(70, 0.18, { type: 'square', vol: 0.07 * v, slide: 0.4 }); break;
      case 'arrow': this.noise(0.1, { vol: 0.05 * v, freq: 3200, slide: 0.5, q: 3 }); this.tone(220, 0.08, { type: 'triangle', vol: 0.03 * v, slide: 0.7 }); break;
      case 'bolt': this.tone(140, 0.2, { type: 'sawtooth', vol: 0.06 * v, slide: 0.5 }); this.noise(0.18, { vol: 0.1 * v, freq: 900, slide: 0.4, q: 2 }); break;
      case 'bile': this.noise(0.25, { vol: 0.07 * v, freq: 500, q: 6, slide: 0.5 }); break;
      case 'stab': this.noise(0.07, { vol: 0.08 * v, freq: 2400, q: 3 }); break;
      case 'claw': this.noise(0.08, { vol: 0.07 * v, freq: 900 + Math.random() * 500, q: 2 }); break;
      case 'thud': this.tone(90 + Math.random() * 30, 0.12, { type: 'triangle', vol: 0.08 * v, slide: 0.6 }); this.noise(0.08, { vol: 0.06 * v, freq: 400 }); break;
      case 'splat': this.noise(0.18, { vol: 0.08 * v, freq: 350, q: 1.5, slide: 0.5 }); break;
      case 'death': this.tone(260, 0.4, { type: 'sawtooth', vol: 0.04 * v, slide: 0.4 }); this.noise(0.2, { vol: 0.06 * v, freq: 400 }); break;
      case 'groan': this.tone(95 + Math.random() * 25, 0.9, { type: 'sawtooth', vol: 0.035 * v, slide: 0.75, attack: 0.15 }); this.noise(0.8, { vol: 0.03 * v, freq: 300, q: 4, slide: 0.7 }); break;
      case 'crumble': this.noise(0.35, { vol: 0.12 * v, freq: 300, q: 0.7, slide: 0.5 }); break;
      case 'collapse': this.noise(1.2, { vol: 0.28 * v, freq: 200, q: 0.5, type: 'lowpass', slide: 0.4 }); this.tone(45, 1.3, { vol: 0.35 * v, slide: 0.6 }); break;
      case 'burst': this.noise(0.6, { vol: 0.22 * v, freq: 260, q: 0.6, type: 'lowpass' }); this.tone(55, 0.5, { vol: 0.25 * v, slide: 0.5 }); break;
      case 'boom': this.noise(0.8, { vol: 0.25 * v, freq: 300, q: 0.6, type: 'lowpass' }); this.tone(60, 0.7, { vol: 0.3 * v, slide: 0.5 }); break;
      case 'alarm': [0, 0.28].forEach(at => { this.tone(660, 0.2, { type: 'square', vol: 0.035 * v, at }); this.tone(520, 0.2, { type: 'square', vol: 0.035 * v, at: at + 0.14 }); }); break;
      case 'warn': [0, 0.5, 1.0].forEach(at => this.tone(196, 0.4, { type: 'triangle', vol: 0.08 * v, at })); break;
      case 'horn': this.tone(98, 2.4, { type: 'sawtooth', vol: 0.06 * v, attack: 0.4, slide: 0.94 }); this.tone(147, 2.4, { type: 'sawtooth', vol: 0.04 * v, attack: 0.5, slide: 0.94 }); break;
      case 'dawn': [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 1.2, { type: 'sine', vol: 0.05 * v, at: i * 0.18, attack: 0.05 })); break;
      case 'research': [523, 784, 1046].forEach((f, i) => this.tone(f, 0.7, { type: 'sine', vol: 0.06 * v, at: i * 0.08 })); break;
      case 'ready': this.tone(440, 0.15, { type: 'triangle', vol: 0.06 * v }); this.tone(660, 0.2, { type: 'triangle', vol: 0.06 * v, at: 0.1 }); break;
      case 'pickup': this.tone(1200, 0.12, { vol: 0.05 * v, slide: 1.5 }); this.tone(1600, 0.1, { vol: 0.03 * v, at: 0.05 }); break;
      case 'flare': this.noise(0.5, { vol: 0.12 * v, freq: 3000, q: 1, slide: 0.3 }); this.tone(1400, 0.6, { vol: 0.03 * v, slide: 0.5 }); break;
      case 'victory': [262, 330, 392, 523, 659, 784].forEach((f, i) => this.tone(f, 1.6, { type: 'triangle', vol: 0.07, at: i * 0.15, attack: 0.03 })); break;
      case 'defeat': [392, 349, 311, 262, 196].forEach((f, i) => this.tone(f, 1.6, { type: 'sawtooth', vol: 0.03, at: i * 0.3, attack: 0.05 })); break;
    }
  },
  // A slow minor progression; pad + sparse plucks + low drone, with a heartbeat after dark. Designed to sit underneath play for hours.
  startMusic() { this.musicOn = true; if (this.ctx) this.nextBar = this.ctx.currentTime + 0.2; },
  stopMusic() { this.musicOn = false; },
  tick() {
    const c = this.ctx; if (!c || !this.musicOn || this.vol.music <= 0 || c.state !== 'running') return;
    // after a pause, a hidden tab or an interruption, start the next bar now rather than replaying every missed one
    if (this.nextBar < c.currentTime) this.nextBar = c.currentTime + 0.1;
    if (c.currentTime < this.nextBar - 0.3) return;
    try { this.bar1(c); } catch (e) { this.fail(e); this.nextBar = c.currentTime + 6.4; }
  },
  bar1(c) {
    const prog = [[45, 52, 57, 60], [41, 48, 53, 57], [43, 50, 55, 58], [40, 47, 52, 56], [45, 52, 57, 64], [38, 45, 50, 53], [41, 48, 53, 56], [40, 47, 52, 55]];
    const ch = prog[this.bar % prog.length], t0 = this.nextBar, bar = 6.4;
    const hz = m => 440 * Math.pow(2, (m - 69) / 12);
    // pad
    for (const m of ch.slice(1)) for (const det of [-4, 4]) {
      const o = c.createOscillator(), g = c.createGain();
      o.type = 'sawtooth'; o.frequency.value = hz(m); o.detune.value = det;
      g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(0.018, t0 + 2.2); g.gain.linearRampToValueAtTime(0.012, t0 + bar - 1); g.gain.linearRampToValueAtTime(0.0001, t0 + bar + 1.2);
      o.connect(g); g.connect(this.padF); this.voice(o, [o, g], true); o.start(t0); o.stop(t0 + bar + 1.3);
    }
    // drone
    const o = c.createOscillator(), g = c.createGain();
    o.type = 'sine'; o.frequency.value = hz(ch[0] - 12);
    g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(0.08, t0 + 1.5); g.gain.linearRampToValueAtTime(0.0001, t0 + bar + 0.8);
    o.connect(g); g.connect(this.musG); this.voice(o, [o, g], true); o.start(t0); o.stop(t0 + bar + 1);
    // plucks: sparse arpeggio, sent to the echo
    const pool = [...ch.slice(1), ch[1] + 12, ch[2] + 12];
    for (let k = 0; k < 8; k++) {
      if (Math.random() < 0.45) continue;
      const at = t0 + k * (bar / 8) + (Math.random() - 0.5) * 0.04, m = pool[(Math.random() * pool.length) | 0] + 12;
      const p = c.createOscillator(), pg = c.createGain();
      p.type = 'triangle'; p.frequency.value = hz(m);
      pg.gain.setValueAtTime(0.0001, at); pg.gain.exponentialRampToValueAtTime(0.05, at + 0.01); pg.gain.exponentialRampToValueAtTime(0.0001, at + 1.6);
      p.connect(pg); pg.connect(this.musG); pg.connect(this.dly); this.voice(p, [p, pg], true); p.start(at); p.stop(at + 1.7);
    }
    if (this.night) for (let k = 0; k < 8; k++) { const at = t0 + k * 0.8; this.tone(55, 0.18, { vol: 0.12 * this.night, at: at - c.currentTime, dest: this.musG }); this.tone(50, 0.2, { vol: 0.09 * this.night, at: at + 0.22 - c.currentTime, dest: this.musG }); }
    this.nextBar += bar; this.bar++;
  },
};

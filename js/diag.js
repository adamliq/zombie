'use strict';
// ── crash reporting ─────────────────────────────────────────────
// Phones rarely show errors anywhere a player can see them, and iOS kills a page that uses too much
// memory without a word. This shows any error on screen, and keeps a small heartbeat in storage:
// if the page dies while it is on screen, the next visit says so, with what the game was doing.
const Diag = {
  errs: [], shown: new Set(), beatInfo: null,
  KEY_RUN: 'lastlantern.diag.run', KEY_ERRS: 'lastlantern.diag.errs',
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (_) { return null; } },
  set(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} },

  init() {
    const prev = this.get(this.KEY_RUN), prevErrs = this.get(this.KEY_ERRS) || [];
    this.set(this.KEY_ERRS, null);
    // the previous visit was still marked running: it never got to hide or close cleanly
    if (prev && prev.running) this.later(() => this.panel('The game stopped unexpectedly last time',
      'Your phone or browser closed the page while it was running. This usually means it ran out of memory.', { last: prev.beat, errors: prevErrs }));
    else if (prevErrs.length) this.later(() => this.panel('The game hit an error last time', '', { errors: prevErrs }));
    this.mark(true);
    addEventListener('error', e => this.report(e.error || e.message, 'error'));
    addEventListener('unhandledrejection', e => this.report(e.reason, 'promise'));
    // leaving the page (or putting it in the background, where iOS may freely discard it) is a clean exit
    document.addEventListener('visibilitychange', () => this.mark(!document.hidden));
    addEventListener('pagehide', () => this.mark(false));
    addEventListener('pageshow', () => this.mark(!document.hidden));
  },
  later(f) { if (document.body) setTimeout(f, 600); else addEventListener('DOMContentLoaded', () => setTimeout(f, 600)); },
  mark(running) { this.set(this.KEY_RUN, { running, t: Date.now(), beat: this.beatInfo }); },
  // called every few seconds by the game with a short summary of what it is doing
  beat(info) { this.beatInfo = info; if (!document.hidden) this.mark(true); },

  report(err, where) {
    const msg = String(err && err.message || err || 'unknown error');
    const stack = String(err && err.stack || '').split('\n').slice(0, 6).join('\n');
    const e = { where, msg, stack, t: new Date().toISOString(), state: this.beatInfo };
    this.errs.push(e); if (this.errs.length > 8) this.errs.shift();
    this.set(this.KEY_ERRS, this.errs);
    console.error('[' + where + ']', err);
    if (this.shown.has(msg) || this.shown.size >= 3) return; // say each problem once
    this.shown.add(msg);
    this.later(() => this.panel('Something went wrong', 'The game will try to keep going.', { errors: [e] }));
  },

  panel(title, text, data) {
    const details = JSON.stringify({ ...data, ua: navigator.userAgent, screen: `${innerWidth}x${innerHeight}@${devicePixelRatio}` }, null, 1);
    const box = document.createElement('div');
    box.className = 'diag';
    box.innerHTML = `<h4></h4><p></p><pre></pre><div class="row"><button class="copy">Copy details</button><button class="close">Close</button></div>`;
    box.querySelector('h4').textContent = title;
    box.querySelector('p').textContent = text + ' If it keeps happening, send these details.';
    box.querySelector('pre').textContent = details;
    box.querySelector('.close').onclick = () => box.remove();
    box.querySelector('.copy').onclick = e => {
      const done = () => { e.target.textContent = 'Copied'; };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(details).then(done, () => this.selectText(box));
      else this.selectText(box);
    };
    document.body.appendChild(box);
  },
  selectText(box) { const r = document.createRange(); r.selectNodeContents(box.querySelector('pre')); const s = getSelection(); s.removeAllRanges(); s.addRange(r); },
};
Diag.init();

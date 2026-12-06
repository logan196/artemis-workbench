/* Artemis portal shell motion. Needs motion.js first. Markup:
   <div class="mx-roll" data-lead="Built for" data-words="a|b|c"></div>
   <p class="mx-scr" data-phrases="one|two"></p> */
(() => {
  const { S, step, clamp, after, cancel } = Motion;
  document.querySelectorAll('.mx-roll').forEach(roll => {
    const WORDS = roll.dataset.words.split('|'), lead = roll.dataset.lead;
    roll.setAttribute('role', 'button'); roll.tabIndex = 0;
    roll.innerHTML = '<span class="mx-lead" aria-hidden="true"></span><span class="mx-slot" aria-hidden="true"></span>';
    roll.firstChild.textContent = lead;
    const slot = roll.lastChild, width = S(0, 320, 30);
    let live = [], i = 0, timer = null;
    const make = word => {
      const el = document.createElement('span'); el.className = 'mx-word';
      const letters = [...word].map(ch => { const l = document.createElement('span'); l.className = 'mx-ch'; l.textContent = ch; el.appendChild(l); return { el: l, s: S(1, 420, 26) }; });
      slot.appendChild(el); return { el, letters, out: false };
    };
    const show = (word, first) => {
      live.forEach(w => { if (w.out) return; w.out = true; w.letters.forEach((l, k) => after(k * .022, () => { l.s.t = -1; })); after(1, () => { w.el.remove(); live = live.filter(x => x !== w); }); });
      const w = make(word);
      w.letters.forEach((l, k) => { if (first) l.s.x = l.s.t = 0; else after(.06 + k * .028, () => { l.s.t = 0; }); });
      live.push(w); width.t = w.el.offsetWidth; if (first) width.x = width.t;
      roll.setAttribute('aria-label', lead + ' ' + word);
    };
    const schedule = () => { if (timer) cancel(timer); timer = after(2.6, next); };
    const next = () => { i = (i + 1) % WORDS.length; show(WORDS[i]); schedule(); };
    roll.addEventListener('click', next);
    roll.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); next(); } });
    show(WORDS[0], true); schedule();
    if (document.fonts) document.fonts.ready.then(() => { const w = live[live.length - 1]; if (w) width.t = w.el.offsetWidth; });
    Motion.register({
      frame(dt) { step(width, dt); live.forEach(w => w.letters.forEach(l => step(l.s, dt))); },
      render() {
        slot.style.width = width.x + 'px';
        live.forEach(w => w.letters.forEach(l => { const y = l.s.x; l.el.style.transform = `translateY(${y * 105}%)`; l.el.style.opacity = clamp(1 - Math.abs(y) * .9, 0, 1); }));
      },
    });
  });

  const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789#%&*+=/<>';
  const glyph = () => GLYPHS[(Math.random() * GLYPHS.length) | 0];
  document.querySelectorAll('.mx-scr').forEach(line => {
    const PHRASES = line.dataset.phrases.split('|'), HOLD = 2.8, FLICKER = .055;
    line.setAttribute('role', 'status');
    const caret = document.createElement('span'); caret.className = 'caret'; caret.setAttribute('aria-hidden', 'true'); line.appendChild(caret);
    let cells = [], clock = 0, idx = 0, running = false, hold = HOLD;
    function decode(text) {
      const n = Math.max(text.length, cells.length);
      while (cells.length < n) { const el = document.createElement('span'); el.className = 'c'; el.setAttribute('aria-hidden', 'true'); line.insertBefore(el, caret); cells.push({ el }); }
      cells.forEach((c, k) => { c.to = text[k] ?? ''; c.at = clock + .18 + k * .035 + Math.random() * .28; c.tick = 0; c.done = false; c.el.classList.remove('ok'); });
      running = true; line.setAttribute('aria-label', text);
    }
    line.addEventListener('pointerenter', () => { if (!running) decode(PHRASES[idx]); });
    decode(PHRASES[0]);
    Motion.register({
      frame(dt) { clock += dt; if (!running && (hold -= dt) <= 0) { idx = (idx + 1) % PHRASES.length; decode(PHRASES[idx]); } },
      render() {
        if (running) {
          let left = 0;
          cells.forEach(c => {
            if (c.done) return;
            if (clock >= c.at) { c.done = true; if (c.to === '') c.el.remove(); else { c.el.textContent = c.to; c.el.classList.add('ok'); } }
            else { left++; if (c.to === ' ') { c.el.textContent = ' '; c.el.classList.add('ok'); } else if (clock >= c.tick) { c.el.textContent = glyph(); c.tick = clock + FLICKER; } }
          });
          if (!left) { cells = cells.filter(c => c.to !== ''); running = false; hold = HOLD; }
        }
        caret.style.opacity = running || (clock * 1.8) % 2 < 1 ? 1 : 0;
      },
    });
  });
})();

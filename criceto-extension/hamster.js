// Criceto virtuale: pixel art su ogni pagina, insegue il cursore.
// Nessuna immagine esterna e nessuna rete: gli sprite sono disegnati su canvas
// a partire dai dati di sprites.js (generati da tools/build-sprites.mjs).
(() => {
  'use strict';
  if (window.top !== window.self) return;                // solo finestra principale
  if (document.getElementById('criceto-host')) return;   // evita doppioni

  const SPRITES = globalThis.__CRICETO_SPRITES;
  if (!SPRITES) return;                                  // sprites.js non caricato

  // ---------- Impostazioni (modificale a piacere) ----------
  const SIZE = 64;           // dimensione in px
  const STOP_DISTANCE = 70;  // distanza a cui si ferma dal cursore
  const MAX_SPEED = 340;     // velocità massima (px al secondo)
  const RUN_SPEED = 200;     // sopra questa velocità corre invece di camminare
  const SLEEP_SPEED = 90;    // velocità mentre va a dormire sul cursore
  const SLEEP_AFTER = 10000; // ms di quiete prima di addormentarsi
  const HAPPY_MS = 900;      // durata dell'animazione dopo una carezza
  const STORAGE_KEY = 'criceto.colore';

  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- Stile ----------
  const CSS = `
    .pet{position:fixed;top:0;left:0;width:${SIZE}px;height:${SIZE}px;pointer-events:auto;
      cursor:pointer;user-select:none;-webkit-user-select:none;will-change:transform}
    .flip,.hop{width:100%;height:100%}
    .hop{transform-origin:50% 100%}
    canvas{display:block;width:100%;height:100%;image-rendering:pixelated;image-rendering:crisp-edges}
    .hop.jump{animation:jump .6s ease-out}
    .zzz{position:absolute;left:38px;top:-4px;font:700 14px/1 system-ui,sans-serif;color:#7c8cf8;
      text-shadow:0 0 3px #fff;opacity:0;pointer-events:none;transition:opacity .25s}
    .zzz.on{opacity:1;animation:zzz 2.4s ease-out infinite}
    .heart{position:absolute;top:2px;font:16px/1 system-ui,sans-serif;color:#ff5c85;pointer-events:none;
      animation:heart 1s ease-out both}
    .menu{position:fixed;z-index:2147483647;pointer-events:auto;display:none;flex-direction:column;gap:2px;
      padding:4px;border-radius:10px;background:rgba(28,32,42,.97);box-shadow:0 8px 24px rgba(0,0,0,.4);
      font:500 12px/1.2 system-ui,sans-serif;color:#f2f4f8;min-width:158px}
    .menu.on{display:flex}
    .menu .item{all:unset;display:block;padding:6px 8px;border-radius:6px;cursor:pointer;white-space:nowrap}
    .menu .item:hover{background:rgba(255,255,255,.12)}

    @keyframes jump{0%{transform:scale(1,1)}15%{transform:translateY(2px) scale(1.1,.88)}
      45%{transform:translateY(-22px) scale(.94,1.08)}70%{transform:translateY(0) scale(1.08,.92)}
      85%{transform:translateY(-5px) scale(1,1)}100%{transform:none}}
    @keyframes zzz{0%{opacity:0;transform:translate(0,8px) scale(.7)}25%{opacity:1}
      100%{opacity:0;transform:translate(10px,-14px) scale(1.15)}}
    @keyframes heart{0%{opacity:0;transform:translate(0,0) scale(.5)}20%{opacity:1}
      100%{opacity:0;transform:translate(var(--dx),-40px) scale(1.2)}}

    @media print{.pet,.menu{display:none}}
    @media (prefers-reduced-motion:reduce){.hop.jump,.zzz.on,.heart{animation:none!important}}
  `;

  // ---------- Utility ----------
  const div = (cls, parent) => {
    const d = document.createElement('div');
    d.className = cls;
    if (parent) parent.appendChild(d);
    return d;
  };

  const rgb = (hex) => [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
  ];

  // ---------- Costruzione del criceto ----------
  const pet = div('pet');
  const flip = div('flip', pet);
  const hop = div('hop', flip);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  hop.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const zzz = div('zzz', pet);
  zzz.textContent = 'Z z';

  // ---------- Montaggio nella pagina (Shadow DOM: la pagina non lo altera) ----------
  const host = document.createElement('div');
  host.id = 'criceto-host';
  host.style.cssText = 'all:initial!important;position:fixed!important;top:0!important;' +
    'left:0!important;width:0!important;height:0!important;z-index:2147483647!important;' +
    'pointer-events:none!important';
  const root = host.attachShadow({ mode: 'closed' });
  try {
    const sheet = new CSSStyleSheet();   // non soggetto alle CSP restrittive delle pagine
    sheet.replaceSync(CSS);
    root.adoptedStyleSheets = [sheet];
  } catch (_) {
    const st = document.createElement('style');
    st.textContent = CSS;
    root.appendChild(st);
  }
  const menu = div('menu', root);        // menu contestuale (fuori dal pet: usa position:fixed)
  root.appendChild(pet);
  document.documentElement.appendChild(host);

  // ---------- Sprite: i frame sono indici di palette, il colore arriva dalla colorazione ----------
  let palIdx = 0;
  const palette = () => SPRITES.palettes[palIdx];
  const bitmaps = new Map();

  function bitmap(state, index) {
    const frames = SPRITES.frames[state];
    const key = palIdx + '|' + state + '|' + (index % frames.length);
    const cached = bitmaps.get(key);
    if (cached) return cached;

    const rows = frames[index % frames.length].px.split('\n');
    const colors = palette().colors;
    const c = document.createElement('canvas');
    c.width = SPRITES.width;
    c.height = SPRITES.height;
    const g = c.getContext('2d');
    const img = g.createImageData(SPRITES.width, SPRITES.height);
    for (let y = 0; y < SPRITES.height; y++) {
      for (let x = 0; x < SPRITES.width; x++) {
        const ch = rows[y][x];
        if (ch === '.' || !colors[ch]) continue;
        const [r, gg, b] = rgb(colors[ch]);
        const o = (y * SPRITES.width + x) * 4;
        img.data[o] = r;
        img.data[o + 1] = gg;
        img.data[o + 2] = b;
        img.data[o + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    bitmaps.set(key, c);
    return c;
  }

  // ---------- Colorazioni (persistite) ----------
  const store = {
    get(key, cb) {
      try {
        if (globalThis.chrome?.storage?.local) return chrome.storage.local.get(key, (r) => cb(r[key]));
        if (globalThis.browser?.storage?.local) return browser.storage.local.get(key).then((r) => cb(r[key]));
      } catch (_) { /* storage non disponibile */ }
      try { cb(JSON.parse(localStorage.getItem(key))); } catch (_) { cb(undefined); }
    },
    set(key, value) {
      try {
        if (globalThis.chrome?.storage?.local) return chrome.storage.local.set({ [key]: value });
        if (globalThis.browser?.storage?.local) return browser.storage.local.set({ [key]: value });
      } catch (_) { /* storage non disponibile */ }
      try { localStorage.setItem(key, JSON.stringify(value)); } catch (_) { /* niente */ }
    },
  };

  let drawn = '';
  function setPalette(index, save) {
    const n = SPRITES.palettes.length;
    palIdx = ((index % n) + n) % n;
    drawn = '';                          // forza il ridisegno
    if (save) store.set(STORAGE_KEY, palIdx);
  }
  store.get(STORAGE_KEY, (v) => { if (typeof v === 'number') setPalette(v, false); });

  // ---------- Comportamento ----------
  let x = innerWidth - 100, y = innerHeight - 50;  // centro del criceto
  let tx = x, ty = y;                              // posizione del cursore
  let facing = 1;                                  // 1 = destra, -1 = sinistra
  let state = 'idle', frame = 0, frameAt = 0;      // stato dell'animazione
  let happyUntil = 0, asleep = false, hidden = false;
  let sleepTimer = 0, last = 0, raf = 0, menuOpen = false;

  const renderPos = () => {
    pet.style.transform =
      `translate3d(${(x - SIZE / 2).toFixed(1)}px,${(y - SIZE / 2).toFixed(1)}px,0)`;
  };

  function paint(name, index) {
    const key = palIdx + '|' + facing + '|' + name + '|' + index; // il verso entra nella chiave
    if (key === drawn) return;
    drawn = key;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, SIZE, SIZE);
    if (facing < 0) ctx.setTransform(-1, 0, 0, 1, SIZE, 0);
    ctx.drawImage(bitmap(name, index), 0, 0, SIZE, SIZE);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  function animate(now, moving, speed) {
    const wanted = now < happyUntil ? 'happy'
      : asleep ? 'sleep'
        : moving ? (speed > RUN_SPEED ? 'run' : 'walk')
          : 'idle';
    if (wanted !== state) { state = wanted; frame = 0; frameAt = now; }
    const frames = SPRITES.frames[state];
    if (!reduceMotion && now - frameAt >= frames[frame % frames.length].ms) {
      frameAt = now;
      frame = (frame + 1) % frames.length;
    }
    paint(state, reduceMotion ? 0 : frame);
    zzz.classList.toggle('on', asleep && now >= happyUntil);
  }

  // Il ciclo gira sempre, ma ridisegna solo al cambio di frame: costo minimo.
  function loop(now) {
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    if (document.hidden) { raf = requestAnimationFrame(loop); return; }

    const dx = tx - x, dy = ty - y;
    const dist = Math.hypot(dx, dy) || 0.001;
    const gap = dist - (asleep ? 4 : STOP_DISTANCE);   // dormendo si acciambella sul cursore
    let moving = false, speed = 0;

    if (gap > 1) {
      speed = asleep ? SLEEP_SPEED : Math.min(MAX_SPEED, 20 + gap * 4);  // rallenta avvicinandosi
      const step = Math.min(speed * dt, gap);
      x += (dx / dist) * step;
      y += (dy / dist) * step;
      if (Math.abs(dx) > 3) {
        const f = dx > 0 ? 1 : -1;
        if (f !== facing) { facing = f; flip.style.transform = f > 0 ? '' : 'scaleX(-1)'; }
      }
      moving = true;
      renderPos();
    }

    animate(now, moving, speed);
    raf = requestAnimationFrame(loop);
  }

  const startLoop = () => {
    if (!raf) { last = performance.now(); raf = requestAnimationFrame(loop); }
  };

  function armSleep() {
    clearTimeout(sleepTimer);
    sleepTimer = setTimeout(() => {
      if (!asleep && !hidden && !menuOpen) { asleep = true; startLoop(); }
    }, SLEEP_AFTER);
  }

  function wake() {
    asleep = false;
    armSleep();
    startLoop();
  }

  // ---------- Carezza: cuori + saltello ----------
  function petting() {
    asleep = false;
    happyUntil = performance.now() + HAPPY_MS;
    hop.classList.remove('jump');
    void hop.offsetWidth;                 // riavvia l'animazione anche con click ravvicinati
    hop.classList.add('jump');
    for (let i = 0; i < 3; i++) {
      const h = div('heart', pet);
      h.textContent = '\u2665';
      h.style.left = 20 + Math.random() * 24 + 'px';
      h.style.setProperty('--dx', Math.random() * 30 - 15 + 'px');
      h.style.animationDelay = i * 0.12 + 's';
      h.addEventListener('animationend', () => h.remove());
    }
    armSleep();
    startLoop();
  }

  hop.addEventListener('animationend', (e) => {
    if (e.animationName === 'jump') hop.classList.remove('jump');
  });
  pet.addEventListener('click', petting);

  // ---------- Menu contestuale ----------
  const closeMenu = () => {
    menuOpen = false;
    menu.classList.remove('on');
  };

  function openMenu(cx, cy) {
    menu.textContent = '';
    const item = (label, action) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'item';
      b.textContent = label;
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        closeMenu();
        action();
      });
      menu.appendChild(b);
    };

    item('Accarezza', petting);
    item(asleep ? 'Sveglia' : 'Dormi qui', () => (asleep ? wake() : (asleep = true, startLoop())));
    item('Colore: ' + palette().label, () => setPalette(palIdx + 1, true));
    item('Nascondi  (Alt+Maiusc+H)', () => setHidden(true));

    menu.classList.add('on');
    const w = menu.offsetWidth, h = menu.offsetHeight;
    menu.style.left = Math.min(cx, innerWidth - w - 8) + 'px';
    menu.style.top = Math.min(cy, innerHeight - h - 8) + 'px';
    menuOpen = true;
  }

  pet.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    e.stopPropagation();
    openMenu(e.clientX, e.clientY);
  });
  // click fuori dal criceto: chiude il menu (il retarget dello Shadow DOM dà host come target)
  addEventListener('pointerdown', (e) => {
    if (menuOpen && e.target !== host) closeMenu();
  }, true);

  // ---------- Cursore ----------
  addEventListener('mousemove', (e) => {
    if (hidden) return;
    const moved = Math.hypot(e.clientX - tx, e.clientY - ty);
    tx = e.clientX;
    ty = e.clientY;
    if (asleep) {
      if (moved > 4) wake();             // si sveglia se il cursore si muove davvero
      return;
    }
    armSleep();                          // ogni movimento rimanda il sonno
    startLoop();
    if (!raf && Math.abs(tx - x) > 3) facing = tx > x ? 1 : -1;
  }, { passive: true, capture: true });

  // ---------- Nascondi / mostra ----------
  function setHidden(value) {
    hidden = value;
    pet.style.display = hidden ? 'none' : '';
    if (hidden) {
      closeMenu();
      clearTimeout(sleepTimer);
    } else {
      armSleep();
      startLoop();
    }
  }

  addEventListener('keydown', (e) => {
    if (!(e.altKey && e.shiftKey && e.code === 'KeyH')) return;
    setHidden(!hidden);
  }, true);

  addEventListener('resize', () => {
    x = Math.min(x, innerWidth - SIZE / 2);
    y = Math.min(y, innerHeight - SIZE / 2);
    renderPos();
  });

  renderPos();
  armSleep();
  startLoop();
})();

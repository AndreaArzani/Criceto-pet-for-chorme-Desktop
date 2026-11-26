// Criceto virtuale: pixel art su ogni pagina. Ogni criceto insegue il cursore,
// si fa accarezzare, si addormenta e ha un nome.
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
  const TAG_MS = 2500;       // ms di targhetta dopo un click
  const SPACING = 64;        // px extra tra un criceto e l'altro vicino al cursore
  const MAX_PETS = 8;        // oltre questo numero non se ne aggiungono
  const WANDER_RADIUS = 26;  // di quanto si sposta a zonzo quando il cursore è fermo
  const WANDER_SPEED = 52;   // velocità del vagabondaggio (px al secondo)
  const WANDER_PAUSE = [1100, 3200]; // pausa tra uno spostamento e l'altro (ms)
  const NAMES = ['Luna', 'Siria', 'Andrea', 'Coto', 'Luffy', 'Pixy'];
  const STORAGE_KEY = 'criceto.stato';    // criceti salvati: nome, colore, posizione
  const LEGACY_KEY = 'criceto.colore';    // vecchia preferenza singola (migrazione)
  const SAVE_DEBOUNCE = 900;              // ms di quiete prima di scrivere su storage

  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- Stile ----------
  const CSS = `
    .pet{position:fixed;top:0;left:0;width:${SIZE}px;height:${SIZE}px;pointer-events:auto;
      cursor:pointer;user-select:none;-webkit-user-select:none;will-change:transform}
    .hop{width:100%;height:100%;transform-origin:50% 100%}
    canvas{display:block;width:100%;height:100%;image-rendering:pixelated;image-rendering:crisp-edges}
    .hop.jump{animation:jump .6s ease-out}
    .zzz{position:absolute;left:38px;top:-4px;font:700 14px/1 system-ui,sans-serif;color:#7c8cf8;
      text-shadow:0 0 3px #fff;opacity:0;pointer-events:none;transition:opacity .25s}
    .zzz.on{opacity:1;animation:zzz 2.4s ease-out infinite}
    .tag{position:absolute;left:50%;bottom:-15px;transform:translateX(-50%);padding:1px 8px;
      border-radius:999px;background:#111;color:#fff;font:600 11px/1.5 system-ui,sans-serif;
      white-space:nowrap;opacity:0;transition:opacity .15s;pointer-events:none}
    .pet.show-tag .tag{opacity:1}
    .heart{position:absolute;top:2px;font:16px/1 system-ui,sans-serif;color:#ff5c85;pointer-events:none;
      animation:heart 1s ease-out both}
    .menu{position:fixed;z-index:2147483647;pointer-events:auto;display:none;flex-direction:column;gap:2px;
      padding:4px;border-radius:10px;background:rgba(28,32,42,.97);box-shadow:0 8px 24px rgba(0,0,0,.4);
      font:500 12px/1.2 system-ui,sans-serif;color:#f2f4f8;min-width:172px}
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
  const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
  const rgb = (hex) => [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
  ];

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
  const menu = div('menu', root);        // menu condiviso, agisce sul criceto che lo apre
  document.documentElement.appendChild(host);

  // ---------- Sprite: i frame sono indici di palette, il colore arriva dalla colorazione ----------
  let defaultPal = 0;                 // colorazione del primo criceto (persistita)
  const bitmaps = new Map();

  function bitmap(pal, state, index) {
    const frames = SPRITES.frames[state];
    const key = pal + '|' + state + '|' + (index % frames.length);
    const cached = bitmaps.get(key);
    if (cached) return cached;

    const rows = frames[index % frames.length].px.split('\n');
    const colors = SPRITES.palettes[pal].colors;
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

  /** Cambia la colorazione di UN criceto: ognuno ha la sua e non tocca gli altri. */
  function setPalette(pet, index) {
    const n = SPRITES.palettes.length;
    pet.pal = ((index % n) + n) % n;
    pet.drawn = '';                      // forza il ridisegno di quel criceto
    queueSave();
  }

  // ---------- Stato globale ----------
  const pets = [];
  let tx = innerWidth - 120, ty = innerHeight - 80;   // posizione del cursore
  let sleepTimer = 0, hidden = false, menuPet = null, menuOpen = false, last = 0, raf = 0;

  // ---------- Un criceto ----------
  function createPet(name, pal, pos) {
    const el = div('pet');
    const hop = div('hop', el);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIZE;
    hop.appendChild(canvas);
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    const zzz = div('zzz', el);
    zzz.textContent = 'Z z';
    const tag = div('tag', el);
    tag.textContent = name;
    root.appendChild(el);

    const slot = pets.length;
    const pet = {
      name, pal, el, hop, canvas, ctx, zzz, tag, slot,
      x: pos ? clamp(pos.x, SIZE / 2, innerWidth - SIZE / 2) : innerWidth - 100 - slot * 44,
      y: pos ? clamp(pos.y, SIZE / 2, innerHeight - SIZE / 2) : innerHeight - 60 - (slot % 2) * 46,
      facing: 1, state: 'idle', frame: 0, frameAt: 0,
      happyUntil: 0, asleep: false, drawn: '', hover: false, tagUntil: 0,
      wanderTo: null, nextWander: 0, moving: false,
    };
    if (pet.x < SIZE) pet.x = SIZE;
    if (pet.y < SIZE) pet.y = SIZE;
    renderPos(pet);

    el.addEventListener('click', (e) => {
      e.stopPropagation();
      petting(pet);
    });
    el.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      e.stopPropagation();
      openMenu(pet, e.clientX, e.clientY);
    });
    el.addEventListener('mouseenter', () => { pet.hover = true; });
    el.addEventListener('mouseleave', () => { pet.hover = false; });

    pets.push(pet);
    return pet;
  }

  function nextName() {
    const used = new Set(pets.map((p) => p.name));
    return NAMES.find((n) => !used.has(n)) || 'Criceto ' + (pets.length + 1);
  }

  /** Prima colorazione non ancora usata sulla pagina. */
  function nextPalette() {
    const used = new Set(pets.map((p) => p.pal));
    for (let i = 0; i < SPRITES.palettes.length; i++) if (!used.has(i)) return i;
    return pets.length % SPRITES.palettes.length;
  }

  function spawn(name, pal, pos) {
    if (pets.length >= MAX_PETS) return null;
    const n = SPRITES.palettes.length;
    const wanted = Number.isInteger(pal) ? ((pal % n) + n) % n
      : pets.length === 0 ? defaultPal : nextPalette();
    const pet = createPet(name || nextName(), wanted, pos);
    armSleep();
    queueSave();
    return pet;
  }

  // ---------- Persistenza: nome, colore e posizione sopravvivono al reload ----------
  let saveTimer = 0;
  const snapshot = () => ({
    v: 1,
    pets: pets.map((p) => ({ name: p.name, pal: p.pal, x: Math.round(p.x), y: Math.round(p.y) })),
  });
  function queueSave() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => store.set(STORAGE_KEY, snapshot()), SAVE_DEBOUNCE);
  }
  function flushSave() {
    clearTimeout(saveTimer);
    store.set(STORAGE_KEY, snapshot());
  }

  function restore() {
    store.get(STORAGE_KEY, (state) => {
      const saved = state && Array.isArray(state.pets) ? state.pets.slice(0, MAX_PETS) : [];
      store.get(LEGACY_KEY, (legacy) => {
        for (const p of saved) {
          if (!p || typeof p !== 'object') continue;
          const pos = Number.isFinite(p.x) && Number.isFinite(p.y) ? { x: p.x, y: p.y } : null;
          const pet = spawn(typeof p.name === 'string' ? p.name : undefined,
            Number.isInteger(p.pal) ? p.pal : undefined, pos);
          if (pet) pet.nextWander = performance.now() + 800;
        }
        if (!pets.length) {
          // primo avvio: si riparte dalla vecchia preferenza, se c'era
          defaultPal = Number.isInteger(legacy) ? legacy : 0;
          spawn(NAMES[0]);
        }
        armSleep();
        startLoop();
      });
    });
  }

  // ---------- Disegno ----------
  function renderPos(pet) {
    pet.el.style.transform =
      `translate3d(${(pet.x - SIZE / 2).toFixed(1)}px,${(pet.y - SIZE / 2).toFixed(1)}px,0)`;
  }

  function paint(pet, state, index) {
    const key = pet.pal + '|' + pet.facing + '|' + state + '|' + index;
    if (key === pet.drawn) return;
    pet.drawn = key;
    const ctx = pet.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, SIZE, SIZE);
    // il verso è dato dal canvas: il muso guarda sempre il cursore
    if (pet.facing < 0) ctx.setTransform(-1, 0, 0, 1, SIZE, 0);
    ctx.drawImage(bitmap(pet.pal, state, index), 0, 0, SIZE, SIZE);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  function animate(pet, now, moving, speed) {
    const wanted = now < pet.happyUntil ? 'happy'
      : pet.asleep ? 'sleep'
        : moving ? (speed > RUN_SPEED ? 'run' : 'walk')
          : 'idle';
    if (wanted !== pet.state) {
      pet.state = wanted;
      pet.frame = 0;
      pet.frameAt = now;
    }
    const frames = SPRITES.frames[pet.state];
    if (!reduceMotion && now - pet.frameAt >= frames[pet.frame % frames.length].ms) {
      pet.frameAt = now;
      pet.frame = (pet.frame + 1) % frames.length;
    }
    paint(pet, pet.state, reduceMotion ? 0 : pet.frame);
    pet.zzz.classList.toggle('on', pet.asleep && now >= pet.happyUntil);
    pet.el.classList.toggle('show-tag', pet.hover || now < pet.tagUntil);
  }

  function step(pet, now, dt) {
    const ring = pet.slot * SPACING;                     // ognuno ha il suo posto attorno al cursore
    let goalX = tx, goalY = ty;
    let stop = STOP_DISTANCE + ring;

    if (pet.asleep) {
      stop = 6 + ring;                                   // si acciambella sul cursore
    } else {
      const distCursor = Math.hypot(tx - pet.x, ty - pet.y);

      // cursore fermo e gia' arrivato: si sposta di poco nei paraggi
      if (!pet.wanderTo && distCursor <= stop + 4 && now > pet.nextWander) {
        const ang = Math.random() * Math.PI * 2;
        const r = 8 + Math.random() * (WANDER_RADIUS - 8);
        let wx = pet.x + Math.cos(ang) * r;
        let wy = pet.y + Math.sin(ang) * r * 0.8;
        const dxw = wx - tx, dyw = wy - ty;               // resta nel recinto attorno al cursore
        const dw = Math.hypot(dxw, dyw) || 1;
        if (dw > stop + WANDER_RADIUS) {
          wx = tx + (dxw / dw) * (stop + WANDER_RADIUS);
          wy = ty + (dyw / dw) * (stop + WANDER_RADIUS);
        }
        pet.wanderTo = {
          x: Math.min(Math.max(wx, SIZE / 2), innerWidth - SIZE / 2),
          y: Math.min(Math.max(wy, SIZE / 2), innerHeight - SIZE / 2),
        };
      }

      if (pet.wanderTo) {
        goalX = pet.wanderTo.x;
        goalY = pet.wanderTo.y;
        stop = 0;
      }
    }

    const dx = goalX - pet.x, dy = goalY - pet.y;
    const dist = Math.hypot(dx, dy) || 0.001;
    const gap = dist - stop;
    let moving = false, speed = 0;

    if (gap > 1) {
      speed = pet.asleep ? SLEEP_SPEED
        : pet.wanderTo ? WANDER_SPEED
          : Math.min(MAX_SPEED, 20 + gap * 4);
      const s = Math.min(speed * dt, gap);
      pet.x += (dx / dist) * s;
      pet.y += (dy / dist) * s;
      moving = true;
      renderPos(pet);
    } else if (pet.wanderTo) {
      pet.wanderTo = null;                               // arrivato: pausa, poi si muove ancora
      pet.nextWander = now + WANDER_PAUSE[0] + Math.random() * (WANDER_PAUSE[1] - WANDER_PAUSE[0]);
    }

    // il muso segue la direzione di marcia e, da fermo, il cursore
    if (!pet.asleep) {
      const faceDx = moving ? dx : tx - pet.x;
      if (Math.abs(faceDx) > 6) pet.facing = faceDx > 0 ? 1 : -1;
    }

    if (pet.moving && !moving) queueSave();     // si è fermato: la posizione va salvata
    pet.moving = moving;

    animate(pet, now, moving, speed);
  }

  // Il ciclo gira sempre, ma ogni criceto ridisegna solo al cambio di frame.
  function loop(now) {
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    if (!document.hidden) for (const pet of pets) step(pet, now, dt);
    raf = requestAnimationFrame(loop);
  }

  const startLoop = () => {
    if (!raf) { last = performance.now(); raf = requestAnimationFrame(loop); }
  };

  function armSleep() {
    clearTimeout(sleepTimer);
    sleepTimer = setTimeout(() => {
      if (hidden || menuOpen) return;
      for (const pet of pets) {
        pet.wanderTo = null;
        if (!pet.asleep) pet.asleep = true;
      }
      startLoop();
    }, SLEEP_AFTER);
  }

  function wakeAll() {
    for (const pet of pets) {
      pet.asleep = false;
      pet.happyUntil = 0;
    }
    startLoop();
  }

  // ---------- Carezza: cuori + saltello ----------
  function petting(pet) {
    pet.asleep = false;
    pet.happyUntil = performance.now() + HAPPY_MS;
    pet.tagUntil = performance.now() + TAG_MS;     // la targhetta resta un po' col nome
    pet.hop.classList.remove('jump');
    void pet.hop.offsetWidth;                      // riavvia l'animazione anche con click ravvicinati
    pet.hop.classList.add('jump');
    for (let i = 0; i < 3; i++) {
      const h = div('heart', pet.el);
      h.textContent = '\u2665';
      h.style.left = 20 + Math.random() * 24 + 'px';
      h.style.setProperty('--dx', Math.random() * 30 - 15 + 'px');
      h.style.animationDelay = i * 0.12 + 's';
      h.addEventListener('animationend', () => h.remove());
    }
    armSleep();
    startLoop();
  }

  // rimuove l'animazione di salto quando finisce
  root.addEventListener('animationend', (e) => {
    if (e.animationName === 'jump') e.target.classList.remove('jump');
  });

  // ---------- Menu contestuale ----------
  const closeMenu = () => {
    menuOpen = false;
    menuPet = null;
    menu.classList.remove('on');
  };

  function openMenu(pet, cx, cy) {
    menu.textContent = '';
    const item = (label, action) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'item';
      b.textContent = label;
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        const target = menuPet;
        closeMenu();
        action(target);
      });
      menu.appendChild(b);
    };

    menuPet = pet;
    item('Accarezza', (p) => p && petting(p));
    item(pet.asleep ? 'Sveglia' : 'Dormi qui', (p) => {
      if (!p) return;
      if (p.asleep) wakeAll(); else p.asleep = true;
      startLoop();
    });
    item('Rinomina…', (p) => {
      if (!p) return;
      let name = null;
      try { name = prompt('Nome del criceto', p.name); } catch (_) { name = null; }
      if (name && name.trim()) {
        p.name = name.trim().slice(0, 24);
        p.tag.textContent = p.name;
        p.tagUntil = performance.now() + TAG_MS;
        queueSave();
      }
    });
    item(pets.length < MAX_PETS ? 'Nuovo criceto' : 'Massimo raggiunto', () => {
      if (pets.length < MAX_PETS) spawn();
    });
    item('Colore: ' + SPRITES.palettes[pet.pal].label, (p) => {
      if (p) setPalette(p, p.pal + 1);       // cambia solo questo criceto
    });
    item('Nascondi tutti  (Alt+Maiusc+H)', () => setHidden(true));

    menu.classList.add('on');
    const w = menu.offsetWidth, h = menu.offsetHeight;
    menu.style.left = Math.min(cx, innerWidth - w - 8) + 'px';
    menu.style.top = Math.min(cy, innerHeight - h - 8) + 'px';
    menuOpen = true;
  }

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
    if (moved > 4) {
      if (pets.some((p) => p.asleep)) wakeAll();
      for (const pet of pets) pet.wanderTo = null;   // torna a inseguire il cursore
      armSleep();                        // ogni movimento rimanda il sonno
    }
    startLoop();
  }, { passive: true, capture: true });

  // ---------- Nascondi / mostra ----------
  function setHidden(value) {
    hidden = value;
    for (const pet of pets) pet.el.style.display = hidden ? 'none' : '';
    if (hidden) {
      closeMenu();
      clearTimeout(sleepTimer);
    } else {
      armSleep();
      startLoop();
    }
  }

  addEventListener('keydown', (e) => {
    if (!e.altKey || !e.shiftKey) return;
    if (e.code === 'KeyH') {
      e.preventDefault();
      setHidden(!hidden);
    } else if (e.code === 'KeyN') {
      e.preventDefault();
      const pet = spawn();
      if (pet) pet.tagUntil = performance.now() + TAG_MS;   // mostra subito il nome
      startLoop();
    }
  }, true);

  addEventListener('resize', () => {
    for (const pet of pets) {
      pet.x = Math.min(Math.max(pet.x, SIZE / 2), innerWidth - SIZE / 2);
      pet.y = Math.min(Math.max(pet.y, SIZE / 2), innerHeight - SIZE / 2);
      renderPos(pet);
    }
  });

  addEventListener('pagehide', flushSave);
  document.addEventListener('visibilitychange', () => { if (document.hidden) flushSave(); });

  restore();
})();

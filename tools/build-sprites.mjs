#!/usr/bin/env node
// Genera gli sprite del criceto con la pipeline di Pixel Studio
// (https://github.com/Lexy0825/Pixealrt-Sprite-generator-xAgent).
//
//   node tools/build-sprites.mjs
//
// Output:
//   sprites/criceto-<colore>.pixproj   progetto v1 apribile in Pixel Studio (14 frame)
//   criceto-extension/sprites.js       dati usati dall'estensione (palette indicizzata)
//   img-example/criceto-sprites.png    foglio di contatto per il README
//
// I frame sono disegnati in una griglia 32x32 di INDICI di palette: il colore
// finale viene scelto a runtime, così una sola animazione vale per tutte le
// colorazioni. Ogni .pixproj ha invece i colori già "cotti" (RGBA), perché
// l'editor lavora su pixel veri.

import { writeFileSync, mkdirSync } from 'node:fs';
import zlib from 'node:zlib';

const W = 32;
const H = 32;

// ---------------------------------------------------------------- raster ----

const blank = () => Array.from({ length: H }, () => new Array(W).fill('.'));

function set(g, x, y, ch) {
  if (x >= 0 && x < W && y >= 0 && y < H) g[y][x] = ch;
}

function ellipse(g, cx, cy, rx, ry, ch) {
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const dx = (x - cx) / rx;
      const dy = (y - cy) / ry;
      if (dx * dx + dy * dy <= 1) g[y][x] = ch;
    }
  }
}

const circle = (g, cx, cy, r, ch) => ellipse(g, cx, cy, r, r, ch);

/** Sposta il disegno di `dx` colonne: tiene il criceto dentro la griglia. */
function shift(g, dx) {
  return g.map((row) => {
    const out = new Array(W).fill('.');
    for (let x = 0; x < W; x++) {
      const src = x - dx;
      if (src >= 0 && src < W) out[x] = row[src];
    }
    return out;
  });
}

/** Bordo di 1px attorno alla sagoma: è quello che rende leggibile il pixel art. */
function outline(g, ch = '7') {
  const out = g.map((r) => r.slice());
  const solid = (x, y) =>
    x >= 0 && x < W && y >= 0 && y < H && g[y][x] !== '.';
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (g[y][x] !== '.') continue;
      if (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1)) {
        out[y][x] = ch;
      }
    }
  }
  return out;
}

// ---------------------------------------------------------------- pose ------
//
// Criceto di profilo rivolto a destra, come l'SVG originale.
//   1 pelo   2 pelo scuro   3 pelo chiaro   4 rosa (orecchie/naso)
//   5 occhio 6 riflesso     7 contorno      8 guance

function awake(o = {}) {
  const g = blank();
  const bob = o.bob | 0;
  const up = o.earsUp ? 1 : 0;
  const eyes = o.eyes || 'open';
  const bodyRy = o.bodyRy || 9;
  const hind = o.hind || [12, 27];
  const front = o.front || [18, 27];

  circle(g, 3.5, 20 + bob, 1.4, '2'); // coda
  for (const foot of [hind, front]) {
    ellipse(g, foot[0], foot[1], 1.9, 1.7, '3'); // zampa appoggiata
    set(g, foot[0], foot[1] + 1, '4'); // cuscinetto
  }

  ellipse(g, 13.5, 19 + bob, 9.5, bodyRy, '1'); // corpo tondo
  ellipse(g, 9, 18 + bob, 4.5, 6.5, '2'); // ombra sul groppone (lato coda)
  ellipse(g, 17, 23.5 + bob, 6, 3.4, '3'); // pancia chiara

  ellipse(g, 21, 15.5 + bob, 7.5, 7, '1'); // testa che sporge verso il muso

  ellipse(g, 13, 8.5 + bob - up, 2.3, 2.3, '2'); // orecchio piccolo
  ellipse(g, 13, 8.5 + bob - up, 1, 1, '3');
  ellipse(g, 20, 7.5 + bob - up, 3, 3, '2'); // orecchio grande rosa
  ellipse(g, 20, 7.5 + bob - up, 1.7, 1.7, '4');

  ellipse(g, 27, 19.5 + bob, 3.2, 2.6, '3'); // muso chiaro
  set(g, 29, 18 + bob, '4'); // naso
  set(g, 29, 19 + bob, '4');
  set(g, 28, 21 + bob, '4'); // labbro

  if (eyes === 'open') { // occhio grande con riflesso
    for (let x = 23; x <= 26; x++) {
      set(g, x, 14 + bob, '5');
      set(g, x, 15 + bob, '5');
    }
    set(g, 24, 13 + bob, '5');
    set(g, 25, 13 + bob, '5');
    set(g, 24, 16 + bob, '5');
    set(g, 25, 16 + bob, '5');
    set(g, 25, 14 + bob, '6');
  } else if (eyes === 'closed') {
    for (let x = 23; x <= 26; x++) set(g, x, 15 + bob, '5');
  } else { // occhio sorridente
    set(g, 23, 15 + bob, '5');
    set(g, 24, 14 + bob, '5');
    set(g, 25, 14 + bob, '5');
    set(g, 26, 15 + bob, '5');
  }

  ellipse(g, 19, 24 + bob, 2, 2, '3'); // zampa davanti raccolta
  ellipse(g, 22.5, 22.5 + bob, 1.6, 1.6, '3');
  set(g, 19, 25 + bob, '4');
  set(g, 22, 22 + bob, '4');

  return outline(shift(g, -1));
}

function asleep(o = {}) {
  const g = blank();
  const bodyRy = o.bodyRy || 5.5;
  const bob = o.bob | 0;

  circle(g, 3.5, 23 + bob, 1.4, '2'); // coda
  ellipse(g, 15, 22 + bob, 10, bodyRy, '1'); // corpo acciambellato
  ellipse(g, 10, 20 + bob, 4.5, 4.5, '2'); // ombra sul groppone
  ellipse(g, 18, 25.5 + bob, 6, 2.6, '3'); // pancia appoggiata
  ellipse(g, 21, 19.5 + bob, 6.5, 5.5, '1'); // testa appoggiata
  ellipse(g, 13, 16.5 + bob, 2.2, 2.2, '2'); // orecchio piccolo, abbassato
  ellipse(g, 13, 16.5 + bob, 1, 1, '3');
  ellipse(g, 20, 14.5 + bob, 2.6, 2.6, '2'); // orecchio grande, abbassato
  ellipse(g, 20, 14.5 + bob, 1.4, 1.4, '4');
  ellipse(g, 26, 21.5 + bob, 3, 2.4, '3'); // muso
  set(g, 29, 20 + bob, '4');
  set(g, 28, 22 + bob, '4');
  for (let x = 23; x <= 26; x++) set(g, x, 19 + bob, '5'); // occhio chiuso
  return outline(shift(g, -1));
}

// ------------------------------------------------------------- animazioni ---

/** [nome stato, durata ms, griglia] */
const FRAMES = [
  ['idle', 520, awake({})],
  ['idle', 520, awake({ bodyRy: 10, eyes: 'closed' })],

  ['walk', 130, awake({ hind: [12, 26], front: [20, 27] })],
  ['walk', 130, awake({ hind: [13, 27], front: [19, 26], bob: -1 })],
  ['walk', 130, awake({ hind: [14, 27], front: [18, 26] })],
  ['walk', 130, awake({ hind: [13, 26], front: [19, 27], bob: -1 })],

  ['run', 90, awake({ hind: [10, 26], front: [22, 26], bob: -1 })],
  ['run', 90, awake({ hind: [13, 28], front: [19, 26] })],
  ['run', 90, awake({ hind: [16, 26], front: [16, 26], bob: -1 })],
  ['run', 90, awake({ hind: [13, 26], front: [19, 28] })],

  ['sleep', 900, asleep({})],
  ['sleep', 900, asleep({ bodyRy: 6.8 })],

  ['happy', 200, awake({ eyes: 'happy', earsUp: true, bob: -1 })],
  ['happy', 200, awake({ eyes: 'happy', earsUp: true })],
];

// ------------------------------------------------------------- colorazioni --

const PALETTES = [
  {
    id: 'dorato',
    label: 'Dorato',
    colors: { 1: '#E9A95D', 2: '#C97D35', 3: '#FFF0D4', 4: '#E7788A', 5: '#2A1B10', 6: '#FFFFFF', 7: '#4A2E17', 8: '#F6A5A5' },
  },
  {
    id: 'bianco',
    label: 'Bianco (albino)',
    colors: { 1: '#F7F3EC', 2: '#DED6C8', 3: '#FFFFFF', 4: '#F2A7B4', 5: '#C0392B', 6: '#FFFFFF', 7: '#8A7C6B', 8: '#F8C8CE' },
  },
  {
    id: 'nero',
    label: 'Nero',
    colors: { 1: '#4A4441', 2: '#33302E', 3: '#8E8681', 4: '#C98C93', 5: '#140F0D', 6: '#FFFFFF', 7: '#100D0C', 8: '#B06A72' },
  },
  {
    id: 'grigio',
    label: 'Grigio',
    colors: { 1: '#B9B3AC', 2: '#918A82', 3: '#EFEAE3', 4: '#D9919B', 5: '#2A1B10', 6: '#FFFFFF', 7: '#5C5550', 8: '#E2A5AC' },
  },
  {
    id: 'cannella',
    label: 'Cannella',
    colors: { 1: '#D98E52', 2: '#A9602C', 3: '#FBE6C9', 4: '#E7788A', 5: '#2A1B10', 6: '#FFFFFF', 7: '#5A3418', 8: '#F0A0A8' },
  },
  {
    id: 'menta',
    label: 'Menta',
    colors: { 1: '#9FD9C4', 2: '#6FB7A0', 3: '#E9FBF3', 4: '#E58AA0', 5: '#1D2B27', 6: '#FFFFFF', 7: '#2F5B4E', 8: '#EDA9B4' },
  },
];

// ------------------------------------------------------------------ PNG ------

const CRC_TABLE = (() => {
  const t = new Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

/** PNG RGBA da un buffer di pixel (4 byte per pixel). */
function png(width, height, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0;
    rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const hex = (s) => [
  parseInt(s.slice(1, 3), 16),
  parseInt(s.slice(3, 5), 16),
  parseInt(s.slice(5, 7), 16),
  255,
];

function sheet() {
  const scale = 4;
  const cell = W * scale;
  const gap = 2;
  const cols = FRAMES.length;
  const width = cols * (cell + gap) + gap;
  const height = PALETTES.length * (cell + gap) + gap;
  const rgba = Buffer.alloc(width * height * 4);
  const put = (x, y, [r, g, b, a]) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const i = (y * width + x) * 4;
    rgba[i] = r;
    rgba[i + 1] = g;
    rgba[i + 2] = b;
    rgba[i + 3] = a;
  };
  // sfondo a scacchiera scura, così la trasparenza resta leggibile
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const dark = (Math.floor(x / 8) + Math.floor(y / 8)) % 2 === 0;
      put(x, y, dark ? [40, 42, 48, 255] : [52, 55, 62, 255]);
    }
  }
  FRAMES.forEach(([, , grid], c) => {
    PALETTES.forEach((pal, p) => {
      const ox = gap + c * (cell + gap);
      const oy = gap + p * (cell + gap);
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const ch = grid[y][x];
          if (ch === '.') continue;
          const color = hex(pal.colors[ch]);
          for (let dy = 0; dy < scale; dy++) {
            for (let dx = 0; dx < scale; dx++) {
              put(ox + x * scale + dx, oy + y * scale + dy, color);
            }
          }
        }
      }
    });
  });
  return png(width, height, rgba);
}

// ---------------------------------------------------------------- output ----

const pixelsOf = (grid, pal) =>
  grid.flat().map((ch) => (ch === '.' ? [0, 0, 0, 0] : hex(pal.colors[ch])));

function pixproj(pal) {
  return JSON.stringify(
    {
      version: 1,
      project: {
        name: `Criceto ${pal.label}`,
        width: W,
        height: H,
        fps: 12,
        active_frame: 0,
        frames: FRAMES.map(([, ms, grid]) => ({
          grid: { width: W, height: H, pixels: pixelsOf(grid, pal) },
          duration_ms: ms,
        })),
        palette: Object.keys(pal.colors)
          .sort()
          .map((k) => hex(pal.colors[k])),
      },
    },
  );
}

mkdirSync('sprites', { recursive: true });
for (const pal of PALETTES) {
  writeFileSync(`sprites/criceto-${pal.id}.pixproj`, pixproj(pal) + '\n');
}

const js = `// Generato da tools/build-sprites.mjs — non modificare a mano.
// Ogni frame è una griglia ${W}x${H} di indici di palette (righe separate da \\n),
// '.' = trasparente. Il colore finale dipende dalla colorazione scelta.
globalThis.__CRICETO_SPRITES = {
  width: ${W},
  height: ${H},
  frames: ${JSON.stringify(
    FRAMES.reduce((acc, [state, ms, grid]) => {
      (acc[state] ||= []).push({ ms, px: grid.map((r) => r.join('')).join('\n') });
      return acc;
    }, {}),
    null,
    2,
  )},
  palettes: ${JSON.stringify(
    PALETTES.map(({ id, label, colors }) => ({ id, label, colors })),
    null,
    2,
  )},
};
`;
writeFileSync('criceto-extension/sprites.js', js);

mkdirSync('img-example', { recursive: true });
writeFileSync('img-example/criceto-sprites.png', sheet());

console.log(`ok: ${PALETTES.length} .pixproj, ${FRAMES.length} frame, sprites.js e foglio di contatto`);

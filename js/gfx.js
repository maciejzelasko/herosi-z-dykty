// Grafika: sprite'y 32 px rysowane wektorowo, potem przyciągane do palety Endesga 32,
// automatycznie cieniowane (rampy palety) i obrysowane ciemnym kolorem sąsiada.
// Teren i pole bitwy renderowane raz w gładkich przejściach i kwantyzowane z ditheringiem Bayera 4×4.
import { PAL, PALETTE, UNITS } from './data.js';
const P = PAL;
export const TS = 32; // rozmiar pola

// ---------- paleta, rampy, kwantyzacja ----------
const hex2rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const RGB = PALETTE.map(hex2rgb);
const KEY = ([r, g, b]) => (r << 16) | (g << 8) | b;
const IDX = new Map(RGB.map((c, i) => [KEY(c), i]));
const LUT = new Uint8Array(32768);
for (let i = 0; i < 32768; i++) {
  const r = (i >> 10) << 3 | 4, g = ((i >> 5) & 31) << 3 | 4, b = (i & 31) << 3 | 4;
  let best = 0, bd = 1e9;
  RGB.forEach(([pr, pg, pb], k) => { const d = 2 * (r - pr) ** 2 + 4 * (g - pg) ** 2 + 3 * (b - pb) ** 2; if (d < bd) { bd = d; best = k; } });
  LUT[i] = best;
}
const nearest = (r, g, b) => LUT[((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3)];
// rampy: jaśniejszy / ciemniejszy odcień w obrębie palety
const RAMP = {
  rust: ['clay', 'dbrown'], clay: ['tan', 'rust'], sand: ['white', 'tan'], tan: ['sand', 'brown'], brown: ['tan', 'dbrown'],
  dbrown: ['brown', 'ddbrown'], ddbrown: ['dbrown', 'black'], dred: ['red', 'ddbrown'], red: ['salmon', 'dred'], orange: ['amber', 'rust'],
  amber: ['yellow', 'orange'], yellow: ['white', 'amber'], green: ['yellow', 'green2'], green2: ['green', 'dgreen'], dgreen: ['green2', 'ddgreen'],
  ddgreen: ['dgreen', 'black'], dblue: ['blue', 'navy'], blue: ['cyan', 'dblue'], cyan: ['white', 'blue'], white: ['white', 'lgray'],
  lgray: ['white', 'gray'], gray: ['lgray', 'dgray'], dgray: ['gray', 'slate'], slate: ['dgray', 'navy'], navy: ['slate', 'black'],
  black: ['navy', 'black'], pink: ['salmon', 'dred'], purple: ['fuchsia', 'ddbrown'], fuchsia: ['salmon', 'purple'], salmon: ['skin', 'fuchsia'],
  skin: ['sand', 'skin2'], skin2: ['skin', 'brown'],
};
const NAMES = Object.keys(PAL);
const LIGHT = NAMES.map(n => NAMES.indexOf(RAMP[n][0])), DARK = NAMES.map(n => NAMES.indexOf(RAMP[n][1]));
const BLACK = NAMES.indexOf('black');

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v / 16 - 0.5) * 36);
// pełna kwantyzacja z ditheringiem (teren, tła) — wywoływana raz, nie co klatkę
export function quantize(ctx, w, h, dither = true) {
  const img = ctx.getImageData(0, 0, w, h), d = img.data;
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
    if (IDX.has((d[i] << 16) | (d[i + 1] << 8) | d[i + 2])) { d[i + 3] = 255; continue; }
    const t = dither ? BAYER[(y & 3) * 4 + (x & 3)] : 0, q = c => Math.max(0, Math.min(255, c + t));
    const [r, g, b] = RGB[nearest(q(d[i]), q(d[i + 1]), q(d[i + 2]))];
    d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
}

// ---------- płótna ----------
export function canvas(w, h, ram = false) {
  const c = typeof document !== 'undefined' ? Object.assign(document.createElement('canvas'), { width: w, height: h }) : new OffscreenCanvas(w, h);
  if (ram) c.getContext('2d', { willReadFrequently: true }); // sprite w RAM: przeglądarka nie wyczyści go przy braku pamięci GPU
  return c;
}
function painter(w, h, S = 1, hd = false) { // hd: współrzędne co pół piksela, linie wektorowe (pod nadpróbkowanie)
  const c = canvas(w * S, h * S, true), x = c.getContext('2d');
  if (S !== 1) x.scale(S, S);
  const col = v => P[v] || v;
  const pt = {
    c, x, w, h,
    r: (X, Y, W, H, k) => { if (!k) return; const q = hd ? v => Math.round(v * 2) / 2 : Math.round; x.fillStyle = col(k); x.fillRect(q(X), q(Y), Math.max(hd ? 0.5 : 0, q(W)), Math.max(hd ? 0.5 : 0, q(H))); },
    p: (X, Y, k) => pt.r(X, Y, 1, 1, k),
    e: (cx, cy, rx, ry, k) => { if (!k) return; x.fillStyle = col(k); x.beginPath(); x.ellipse(cx, cy, Math.max(.5, rx), Math.max(.5, ry), 0, 0, 7); x.fill(); },
    poly: (pts, k) => { x.fillStyle = col(k); x.beginPath(); pts.forEach(([a, b], i) => i ? x.lineTo(a, b) : x.moveTo(a, b)); x.closePath(); x.fill(); },
    l: (x0, y0, x1, y1, k, wd = 1) => { // linia pikselowa (Bresenham) o grubości wd
      if (hd) return pt.sl(x0 + 0.5, y0 + 0.5, x1 + 0.5, y1 + 0.5, k, wd);
      x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
      const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let er = dx + dy;
      const o = Math.floor((wd - 1) / 2);
      for (;;) { pt.r(x0 - o, y0 - o, wd, wd, k); if (x0 === x1 && y0 === y1) break; const e2 = 2 * er; if (e2 >= dy) { er += dy; x0 += sx; } if (e2 <= dx) { er += dx; y0 += sy; } }
    },
    ring: (cx, cy, rr, k, lw = 1.6) => { x.strokeStyle = col(k); x.lineWidth = lw; x.beginPath(); x.arc(cx, cy, rr, 0, 7); x.stroke(); },
    sl: (x0, y0, x1, y1, k, wd = 1) => { if (!k) return; x.strokeStyle = col(k); x.lineWidth = wd; x.lineCap = 'round'; x.beginPath(); x.moveTo(x0, y0); x.lineTo(x1, y1); x.stroke(); }, // linia wektorowa, zaokrąglone końce
    half: (cx, cy, rx, ry, k) => { x.fillStyle = col(k); x.beginPath(); x.ellipse(cx, cy, rx, ry, 0, Math.PI, 2 * Math.PI); x.closePath(); x.fill(); }, // górna połowa elipsy (kask, czapka)
    clipE: (cx, cy, rx, ry, f) => { x.save(); x.beginPath(); x.ellipse(cx, cy, rx, ry, 0, 0, 7); x.clip(); f(); x.restore(); },
    wheel: (cx, cy, rr, hub = 'gray') => { pt.e(cx, cy, rr, rr, 'black'); pt.e(cx, cy, rr * 0.5, rr * 0.5, hub); pt.p(cx - 1, cy - 1, 'lgray'); },
  };
  return pt;
}
// przyciąga do palety, cieniuje i obrysowuje
function finish(src, { shade = true, outline = true } = {}, S = 1) {
  const od = S >= 3 ? 2 : 1, d = od; // przy wysokiej rozdzielczości grubszy obrys i cieniowanie
  const w = src.width, h = src.height, W = w + 2 * od, H = h + 2 * od;
  const sx = src.getContext('2d').getImageData(0, 0, w, h).data;
  const id = new Int16Array(W * H).fill(-1);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    if (sx[i + 3] < 128) continue;
    const k = IDX.get((sx[i] << 16) | (sx[i + 1] << 8) | sx[i + 2]);
    id[(y + od) * W + x + od] = k ?? nearest(sx[i], sx[i + 1], sx[i + 2]);
  }
  const g = (x, y) => (x < 0 || y < 0 || x >= W || y >= H) ? -1 : id[y * W + x];
  const out = Int16Array.from(id);
  if (shade) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const c = g(x, y); if (c < 0 || c === BLACK) continue;
    let edgeL = false, edgeD = false, upc = false, dnc = false;
    for (let k = 1; k <= d; k++) {
      const up = g(x, y - k), lf = g(x - k, y), dn = g(x, y + k), rt = g(x + k, y);
      if (up < 0 || lf < 0) edgeL = true; if (dn < 0 || rt < 0) edgeD = true;
      if (up !== c) upc = true; if (dn !== c) dnc = true;
    }
    if (edgeL) out[y * W + x] = LIGHT[c];
    else if (edgeD) out[y * W + x] = DARK[c];
    else if (upc && g(x, y + d) === c && g(x, y + 2 * d) === c) out[y * W + x] = LIGHT[c];
    else if (dnc && g(x, y - d) === c && g(x, y - 2 * d) === c && g(x - 1, y) === c) out[y * W + x] = DARK[c];
  }
  if (outline) for (let pass = 0, src2 = id; pass < od; pass++) {
    const g2 = (x, y) => (x < 0 || y < 0 || x >= W || y >= H) ? -1 : src2[y * W + x], nxt = Int16Array.from(out);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (src2[y * W + x] >= 0) continue;
      const n = [g2(x, y + 1), g2(x - 1, y), g2(x + 1, y), g2(x, y - 1)].find(v => v >= 0);
      if (n !== undefined) nxt[y * W + x] = pass ? out[(g2(x, y + 1) >= 0 ? (y + 1) * W + x : g2(x - 1, y) >= 0 ? y * W + x - 1 : g2(x + 1, y) >= 0 ? y * W + x + 1 : (y - 1) * W + x)] : DARK[DARK[DARK[n]]];
    }
    out.set(nxt); src2 = Int16Array.from(out);
  }
  const c = canvas(W, H, true), cx = c.getContext('2d'), img = cx.createImageData(W, H);
  for (let i = 0; i < W * H; i++) if (out[i] >= 0) { const [r, gg, b] = RGB[out[i]]; img.data.set([r, gg, b, 255], i * 4); }
  cx.putImageData(img, 0, 0);
  return c;
}
function flipped(src) { const c = canvas(src.width, src.height, true), x = c.getContext('2d'); x.scale(-1, 1); x.drawImage(src, -src.width, 0); c.S = src.S; return c; }
// rysuje sprite w jednostkach logicznych (32 px na pole), niezależnie od jego rozdzielczości
export function blit(ctx, img, x, y, k = 1) { const S = img.S || 1; ctx.drawImage(img, x, y, img.width / S * k, img.height / S * k); }
const cache = new Map();
// gdy przeglądarka odtworzy płótno po utracie pamięci (jest wtedy puste), wyrzuć je z pamięci podręcznej — narysuje się od nowa
function keep(map, key, c) { c.addEventListener?.('contextrestored', () => { if (map.get(key) === c) map.delete(key); }); map.set(key, c); return c; }
// Wygładzające powiększenie pixel-artu (Scale2x / Scale3x, jak w emulatorach): ostrzejsze skosy i łuki bez rozmycia
function epx(src, k) {
  const w = src.width, h = src.height, W = w * k, H = h * k, si = new Uint32Array(src.getContext('2d').getImageData(0, 0, w, h).data.buffer);
  const c = canvas(W, H, true), x = c.getContext('2d'), out = x.createImageData(W, H), o = new Uint32Array(out.data.buffer);
  const g = (X, Y) => si[Math.min(h - 1, Math.max(0, Y)) * w + Math.min(w - 1, Math.max(0, X))];
  for (let y = 0; y < h; y++) for (let X = 0; X < w; X++) {
    const A = g(X - 1, y - 1), B = g(X, y - 1), C = g(X + 1, y - 1), D = g(X - 1, y), E = g(X, y), F = g(X + 1, y), Gg = g(X - 1, y + 1), Hh = g(X, y + 1), I = g(X + 1, y + 1);
    const put = (i, j, v) => { o[(y * k + j) * W + X * k + i] = v; };
    if (k === 2) {
      put(0, 0, D === B && D !== Hh && B !== F ? D : E); put(1, 0, B === F && B !== D && F !== Hh ? F : E);
      put(0, 1, D === Hh && D !== B && Hh !== F ? D : E); put(1, 1, Hh === F && D !== Hh && B !== F ? F : E);
    } else {
      const db = D === B && D !== Hh && B !== F, bf = B === F && B !== D && F !== Hh, dh = D === Hh && D !== B && Hh !== F, hf = Hh === F && D !== Hh && B !== F;
      put(0, 0, db ? D : E); put(1, 0, (db && E !== C) || (bf && E !== A) ? B : E); put(2, 0, bf ? F : E);
      put(0, 1, (db && E !== Gg) || (dh && E !== A) ? D : E); put(1, 1, E); put(2, 1, (bf && E !== I) || (hf && E !== C) ? F : E);
      put(0, 2, dh ? D : E); put(1, 2, (dh && E !== I) || (hf && E !== Gg) ? Hh : E); put(2, 2, hf ? F : E);
    }
  }
  x.putImageData(out, 0, 0);
  return c;
}
export function upscale(c, S) {
  let r = c;
  for (const k of { 1: [], 2: [2], 3: [3], 4: [2, 2], 6: [3, 2], 8: [2, 2, 2], 9: [3, 3] }[S] || []) r = epx(r, k);
  return r;
}
// sprite: rysowany w 32 px (paleta, cień, obrys), potem wygładzająco powiększany do rozdzielczości S
function make(key, w, h, draw, opts = {}) {
  if (!opts.native) return makeHD(key, w, h, draw, opts); // wszystko w 2× z nadpróbkowaniem; stary tor tylko dla sprite'ów natywnych
  const S = opts.S || 1; key += '@' + S;
  if (!cache.has(key)) {
    const base = opts.native || S === 1 ? null : cache.get(key.replace(/@\d+$/, '@1'));
    let c;
    if (opts.native) { const pt = painter(w, h, S); draw(pt); c = finish(pt.c, opts, S); }
    else { const b = base || (() => { const pt = painter(w, h, 1); draw(pt); const f = finish(pt.c, opts, 1); f.S = 1; keep(cache, key.replace(/@\d+$/, '@1'), f); return f; })(); c = upscale(b, S); }
    c.S = S; keep(cache, key, c);
  }
  return cache.get(key);
}
// Postacie w wysokiej rozdzielczości: rysowane w 2× (albo wprost w 3×) z nadpróbkowaniem 4×4; każdy piksel dostaje
// dominujący kolor palety z próbek — czyste krawędzie bez mieszanych odcieni, potem paleta, cień, obrys i wygładzające powiększenie.
function modeDown(src, f) {
  const sw = src.width, W = sw / f, H = src.height / f, d = src.getContext('2d').getImageData(0, 0, sw, src.height).data;
  const c = canvas(W, H, true), x = c.getContext('2d'), out = x.createImageData(W, H), cnt = new Map();
  for (let y = 0; y < H; y++) for (let X = 0; X < W; X++) {
    cnt.clear(); let op = 0, best = -1, bn = 0, blend = -1;
    for (let j = 0; j < f; j++) for (let i = 0; i < f; i++) {
      const k = ((y * f + j) * sw + X * f + i) * 4; if (d[k + 3] < 128) continue; op++;
      const key = (d[k] << 16) | (d[k + 1] << 8) | d[k + 2];
      if (!IDX.has(key)) { blend = key; continue; }
      const n = (cnt.get(key) || 0) + 1; cnt.set(key, n); if (n > bn) { bn = n; best = key; }
    }
    if (op * 2 < f * f) continue;
    if (best < 0) { const [r, g, b] = RGB[nearest(blend >> 16, (blend >> 8) & 255, blend & 255)]; best = (r << 16) | (g << 8) | b; }
    out.data.set([best >> 16, (best >> 8) & 255, best & 255, 255], (y * W + X) * 4);
  }
  x.putImageData(out, 0, 0);
  return c;
}
function makeHD(key, w, h, draw, opts = {}) {
  const S = opts.S || 1; key += '@' + S;
  if (!cache.has(key)) {
    const b = S >= 2 && S % 2 === 0 ? 2 : S, bk = key.replace(/@\d+$/, '@b' + b);
    if (!cache.has(bk)) { const pt = painter(w, h, b * 4, true); draw(pt); const f = finish(modeDown(pt.c, 4), opts, 1); f.S = b; keep(cache, bk, f); }
    const base = cache.get(bk), c = b === S ? base : upscale(base, S / b); c.S = S; keep(cache, key, c);
  }
  return cache.get(key);
}
const flipCache = (key, base) => { if (!cache.has(key)) keep(cache, key, flipped(base)); return cache.get(key); };

// ---------- ludzie (32×32 logicznie, rysowani w 2× z nadpróbkowaniem; patrzą w prawo) ----------
// hr: promień głowy, tw/th: tułów, lh: nogi, lw: grubość kończyn
const BUILD = {
  normal: { tw: 9, th: 8, lh: 8, hr: 4.7, lw: 2.7 }, thin: { tw: 7.5, th: 8, lh: 9, hr: 4.5, lw: 2.2 }, fat: { tw: 11, th: 8.5, lh: 7, hr: 4.9, lw: 2.9, belly: 1 },
  big: { tw: 12, th: 9.5, lh: 8.5, hr: 4.9, lw: 3.3 }, old: { tw: 9, th: 7.5, lh: 7.5, hr: 4.7, lw: 2.5, hunch: 1.5 }, woman: { tw: 8, th: 7.5, lh: 8.5, hr: 4.6, lw: 2.2 },
};
function human(pt, o) {
  const B = BUILD[o.build || 'normal'], skin = o.skin || 'skin', hair = o.hair || 'dbrown', top = o.top || 'dgray', legs = o.legs || 'navy', shoes = o.shoes || 'black';
  const { e, sl } = pt, ground = 30.5;
  let seat = null;
  if (o.mount) seat = mount(pt, o);
  const cx = 15 + (o.mount === 'horse' ? -1 : 0);
  const legTop = seat !== null ? seat - 0.5 : ground - B.lh;
  const tTop = legTop - B.th + (seat !== null ? 1 : 0);
  const tl = cx - B.tw / 2, tr = tl + B.tw, r = B.hr;
  const hx = cx + 1 + (B.hunch || 0), hy = tTop - r * 0.82 + (B.hunch ? 1 : 0);
  // tył: skrzydła husarskie, peleryna, długie włosy, kaptur
  if (o.wings) { sl(tl, tTop + 6, tl - 3, tTop - 9, 'dbrown', 1.6); for (let i = 0; i < 6; i++) e(tl - 3.6 + i * 0.4, tTop - 8 + i * 2.6, 1.8, 1.3, i % 2 ? 'white' : 'lgray'); }
  if (o.cape) pt.poly([[tl + 1.5, tTop + 0.5], [tl - 3, legTop + 6], [tl + 4, legTop + 6], [tl + 4, tTop + 1]], o.cape);
  hairBack(pt, o, hx, hy, r, hair);
  if (o.hat === 'hood') e(hx - 0.6, hy + 0.6, r * 1.3, r * 1.3, o.hatC || 'dgray');
  // tylne ramię i noga (ciemniejsze)
  sl(tl + 1.6, tTop + 2, tl + 0.4, tTop + B.th - 0.5, DARKN(top), 2.6);
  e(tl + 0.4, tTop + B.th, 1.1, 1.1, 'skin2');
  if (seat === null) {
    const st = o.stride ?? 1.8, back = [cx - st, ground - 1], front = [cx + 1.5 + st, ground - 1];
    if (!o.dress) sl(cx - 0.6, legTop + 1, back[0], back[1], DARKN(legs), B.lw);
    else sl(cx - 0.6, legTop + 3, back[0], back[1], 'skin2', B.lw * 0.8);
    e(back[0] + 0.9, ground - 0.5, B.lw * 0.6 + 0.9, 1.1, DARKN(shoes));
    sl(cx + 1.2, legTop + 1, front[0], front[1], o.dress ? skin : legs, o.dress ? B.lw * 0.8 : B.lw);
    if (o.socks) pt.r(front[0] - B.lw / 2, ground - 3, B.lw, 1.5, 'white');
    e(front[0] + 1.1, ground - 0.5, B.lw * 0.6 + 1, 1.1, shoes);
    if (o.dress) pt.poly([[tl + 0.5, legTop - 1.5], [tr - 0.5, legTop - 1.5], [tr + 1.5, legTop + 4.5], [tl - 1.5, legTop + 4.5]], o.dress);
  } else {
    sl(cx, seat - 1, cx + 5, seat - 1, legs, B.lw + 0.4); sl(cx + 5, seat - 1, cx + 5.5, seat + 4.5, legs, B.lw); e(cx + 6.6, seat + 5, 2, 1.1, shoes);
  }
  // tułów
  const coatLen = o.coat ? 4.5 : 0;
  pt.x.fillStyle = P[top] || top; pt.x.beginPath(); pt.x.roundRect(tl, tTop, B.tw, B.th + coatLen, [3, 3, 1, 1]); pt.x.fill();
  if (B.belly || o.belly) e(tr - 0.8, tTop + B.th * 0.62, 3, 3.4, top);
  if (o.coat) sl(cx + 1.5, tTop + 3, cx + 1.5, tTop + B.th + coatLen - 0.5, DARKN(top), 0.6);
  if (o.cloth === 'track') { sl(tr - 1.2, tTop + 1, tr - 1.2, tTop + B.th - 0.5, 'white', 0.8); sl(cx, tTop + 1, cx, tTop + B.th - 0.5, LIGHTN(top), 0.6); }
  if (o.cloth === 'uniform') { pt.r(tl, tTop + B.th - 2.5, B.tw, 1.2, 'black'); pt.r(cx + 1, tTop + B.th - 2.5, 1.2, 1.2, 'amber'); pt.r(tl + 0.5, tTop, 3.5, 1, 'amber'); e(tr - 2, tTop + 3, 0.6, 0.6, 'amber'); e(tr - 2, tTop + 5, 0.6, 0.6, 'amber'); }
  if (o.cloth === 'hoodie') { pt.x.fillStyle = P[DARKN(top)]; pt.x.beginPath(); pt.x.roundRect(cx - 1, tTop + B.th - 4, 5.5, 3, 1); pt.x.fill(); sl(cx + 1, tTop + 0.5, cx + 1, tTop + 3, 'white', 0.5); sl(cx + 2.6, tTop + 0.5, cx + 2.6, tTop + 3, 'white', 0.5); }
  if (o.cloth === 'suit') { pt.poly([[cx, tTop], [cx + 4, tTop], [cx + 2, tTop + 4.5]], 'white'); sl(cx - 0.3, tTop + 0.2, cx + 1.6, tTop + 5, DARKN(top), 0.7); sl(cx + 4.3, tTop + 0.2, cx + 2.4, tTop + 5, DARKN(top), 0.7); }
  if (o.cloth === 'sweater') { for (let x = tl + 1; x < tr - 0.5; x += 2) { sl(x, tTop + 3.5, x + 1, tTop + 4.5, LIGHTN(top), 0.6); sl(x + 1, tTop + 4.5, x + 2, tTop + 3.5, LIGHTN(top), 0.6); } }
  if (o.vest) { pt.x.fillStyle = P.amber; pt.x.beginPath(); pt.x.roundRect(tl, tTop + 0.5, B.tw, B.th - 0.5, [2.5, 2.5, 1, 1]); pt.x.fill(); pt.r(tl, tTop + 3, B.tw, 1, 'lgray'); pt.r(tl, tTop + 5.5, B.tw, 1, 'lgray'); }
  if (o.tie) pt.poly([[cx + 1.5, tTop], [cx + 2.7, tTop], [cx + 3, tTop + 5], [cx + 2.1, tTop + 6], [cx + 1.2, tTop + 5]], o.tie);
  if (o.armband) pt.r(tl + 0.5, tTop + 3, 2, 2, o.armband);
  if (o.scarf) { pt.x.fillStyle = P[o.scarf]; pt.x.beginPath(); pt.x.roundRect(tl + 1, tTop - 1, B.tw - 1, 2.8, 1.2); pt.x.fill(); pt.r(tr - 2.5, tTop + 1.5, 2, 6, o.scarf); for (let i = tl + 2; i < tr - 1; i += 2) pt.r(i, tTop - 0.5, 1, 1.8, 'white'); pt.r(tr - 2.5, tTop + 6.5, 2, 0.8, 'white'); }
  if (o.badge) e(tr - 2.2, tTop + 2.6, 1.1, 1.1, o.badge);
  // głowa
  pt.r(hx - 1.5, tTop - 1.5, 3, 2.5, skin); // szyja
  e(hx, hy, r, r * 1.04, skin);
  e(hx + r * 0.55, hy + r * 0.55, r * 0.5, r * 0.4, skin); // żuchwa
  e(hx - r * 0.2, hy + r * 0.12, r * 0.22, r * 0.3, 'skin2'); // ucho
  hairTop(pt, o, hx, hy, r, hair);
  if (o.hat === 'hood') pt.clipE(hx - 0.6, hy + 0.6, r * 1.3, r * 1.3, () => pt.r(hx - r * 2, hy - r * 2, r * 4, r * 1.35, o.hatC || 'dgray'));
  face(pt, o, hx, hy, r, hair);
  hatDraw(pt, o, hx, hy, r);
  // przednie ramię i przedmiot
  const pose = o.pose || ITEM_POSE[o.item] || 'down';
  const sx = tr - 1.6, sy = tTop + 2;
  const hand = pose === 'up' ? [tr + 2, tTop - 4] : pose === 'hold' ? [tr + 3, tTop + 5] : pose === 'face' ? [hx + r + 0.5, hy + 1] : [tr + 0.8, tTop + B.th + 0.5];
  sl(sx, sy, hand[0] - 0.6, hand[1] - 0.6, top, 2.6);
  if (o.item) item(pt, o.item, hand[0], hand[1], o, { tl, tr, tTop, ground });
  e(hand[0] - 0.3, hand[1] - 0.3, 1.3, 1.3, o.gloves || skin);
  if (o.shield) { pt.x.fillStyle = P.lgray; pt.x.beginPath(); pt.x.roundRect(tr + 0.5, tTop - 2, 5.5, 15, 1.5); pt.x.fill(); pt.r(tr + 1.5, tTop - 1, 3.5, 13, 'white'); pt.r(tr + 1.5, tTop + 3, 3.5, 2, 'blue'); }
  if (o.cane) sl(tr + 1, hand[1], tr + 3, ground, 'dbrown', 1);
}
// oczy, brwi, nos, usta, zarost, okulary
function face(pt, o, hx, hy, r, hair) {
  const { e, sl } = pt, brow = hair === 'white' || hair === 'lgray' ? 'gray' : DARKN(hair);
  e(hx + r * 0.98, hy + r * 0.18, 1, 1.15, o.skin || 'skin'); // nos
  if (o.beard === 'full') { e(hx + r * 0.35, hy + r * 0.62, r * 0.82, r * 0.55, hair); e(hx - r * 0.25, hy + r * 0.2, r * 0.35, r * 0.55, hair); }
  e(hx + r * 0.42, hy - r * 0.08, 1.05, 1.3, 'white'); e(hx + r * 0.55, hy - r * 0.02, 0.6, 0.85, 'black'); // oko
  sl(hx + r * 0.1, hy - r * 0.42, hx + r * 0.8, hy - r * 0.5, brow, 0.8);
  sl(hx + r * 0.42, hy + r * 0.62, hx + r * 0.88, hy + r * 0.56, o.lips || 'dred', 0.7);
  if (o.beard === 'must') e(hx + r * 0.72, hy + r * 0.42, r * 0.42, r * 0.17, hair);
  if (o.beard === 'stub') for (let i = 0; i < 4; i++) pt.r(hx + r * (0.05 + i * 0.22), hy + r * (0.78 - i * 0.03), 0.5, 0.5, 'skin2');
  if (o.glasses === 'sun') { pt.x.fillStyle = P.black; pt.x.beginPath(); pt.x.roundRect(hx + r * 0.1, hy - r * 0.38, r * 0.95, r * 0.55, 0.8); pt.x.fill(); sl(hx - r * 0.1, hy - r * 0.15, hx + r * 0.2, hy - r * 0.15, 'black', 0.6); pt.r(hx + r * 0.3, hy - r * 0.3, 0.6, 0.5, 'gray'); }
  if (o.glasses === 'round') { pt.ring(hx + r * 0.5, hy - r * 0.05, 1.5, 'black', 0.6); sl(hx - r * 0.1, hy - r * 0.1, hx + r * 0.2, hy - r * 0.1, 'black', 0.5); }
}
function hairStyle(o, hair) { return o.hairStyle || (o.hat === 'long' ? 'long' : o.hat === 'bun' ? 'bun' : o.hair ? 'short' : 'bald'); }
function hairBack(pt, o, hx, hy, r, hair) {
  const st = hairStyle(o, hair);
  if (st === 'long') { pt.x.fillStyle = P[hair] || hair; pt.x.beginPath(); pt.x.roundRect(hx - r * 1.2, hy - r * 0.7, r * 1.55, r * 2.4, [r, r * 0.4, 1, 1]); pt.x.fill(); }
  if (st === 'bun') pt.e(hx - r * 0.75, hy - r * 0.85, r * 0.48, r * 0.48, hair);
  if (st === 'pony') { pt.e(hx - r * 1.15, hy + r * 0.35, r * 0.42, r * 0.95, hair); pt.e(hx - r * 0.95, hy - r * 0.3, r * 0.3, r * 0.3, o.hairC || 'red'); }
  if (st === 'curly') for (let a = 2.4; a < 5.6; a += 0.5) pt.e(hx + Math.cos(a) * r * 0.95, hy + Math.sin(a) * r * 0.95, r * 0.42, r * 0.42, hair);
}
function hairTop(pt, o, hx, hy, r, hair) {
  const st = hairStyle(o, hair);
  if (st === 'bald') { pt.clipE(hx, hy, r, r * 1.04, () => pt.r(hx - r, hy - r * 0.05, r * 0.55, r * 0.5, hair === 'black' ? 'skin2' : 'lgray')); return; }
  if (st === 'mohawk') { pt.e(hx - r * 0.1, hy - r * 0.95, r * 0.85, r * 0.42, o.hairC || 'pink'); return; }
  pt.clipE(hx, hy, r + 0.6, r * 1.04 + 0.6, () => { pt.r(hx - r - 1, hy - r - 1, r * 2 + 2, r * 0.62 + 1, hair); pt.e(hx - r * 0.75, hy - r * 0.2, r * 0.7, r * 0.95, hair); });
  pt.e(hx - r * 0.2, hy + r * 0.12, r * 0.22, r * 0.3, 'skin2'); // ucho na włosach
  if (st === 'comb') pt.e(hx + r * 0.35, hy - r * 0.8, r * 0.75, r * 0.32, hair);
  if (st === 'curly') for (let x = -0.7; x <= 0.5; x += 0.4) pt.e(hx + x * r, hy - r * 0.9, r * 0.33, r * 0.33, hair);
  if (st === 'long' || st === 'pony' || st === 'bun') pt.e(hx + r * 0.3, hy - r * 0.62, r * 0.55, r * 0.28, hair); // grzywka
}
function hatDraw(pt, o, hx, hy, r) {
  const c = o.hatC || 'dgray', { e, sl } = pt;
  switch (o.hat) {
    case 'helmet': pt.half(hx - 0.2, hy + 0.3, r * 1.18, r * 1.25, c); pt.r(hx - r * 1.2, hy + 0.3, r * 2.1, 1.2, DARKN(c)); sl(hx + r * 0.2, hy - r * 0.62, hx + r * 1.25, hy - r * 0.62, 'lgray', 1); sl(hx + r * 1.25, hy - r * 0.62, hx + r * 1.3, hy + r * 0.75, 'lgray', 0.9); sl(hx + r * 1.3, hy + r * 0.75, hx + r * 0.7, hy + r * 0.95, 'lgray', 0.8); break; // przezroczysta przyłbica: tylko rama
    case 'bike': pt.half(hx - 0.3, hy - r * 0.3, r * 1.1, r * 0.85, c); for (const dx of [-0.4, 0.1]) sl(hx + dx * r, hy - r * 1.05, hx + (dx + 0.2) * r, hy - r * 0.45, 'black', 0.5); pt.r(hx + r * 0.6, hy - r * 0.45, 2, 0.8, c); break;
    case 'cap': pt.half(hx - 0.2, hy - r * 0.35, r * 1.02, r * 0.75, c); pt.x.fillStyle = P[c] || c; pt.x.beginPath(); pt.x.roundRect(hx + r * 0.4, hy - r * 0.48, r * 1.15, 1.2, 0.6); pt.x.fill(); e(hx - r * 0.1, hy - r * 1.05, 0.6, 0.5, LIGHTN(c)); break;
    case 'beret': e(hx - r * 0.1, hy - r * 0.78, r * 1.18, r * 0.48, c); pt.r(hx - 0.3, hy - r * 1.35, 0.8, 1.2, c); break;
    case 'foil': pt.poly([[hx - r * 1.05, hy - r * 0.35], [hx + r * 0.95, hy - r * 0.35], [hx - r * 0.05, hy - r - 6]], 'lgray'); sl(hx - r * 0.5, hy - r * 0.6, hx - r * 0.1, hy - r - 2, 'white', 0.5); sl(hx + r * 0.3, hy - r * 0.5, hx, hy - r - 1, 'gray', 0.5); e(hx - r * 0.05, hy - r - 6.3, 0.8, 0.8, 'white'); break;
    case 'fire': pt.half(hx - 0.2, hy - r * 0.2, r * 1.05, r * 0.95, c); pt.x.fillStyle = P[c] || c; pt.x.beginPath(); pt.x.roundRect(hx - r * 1.6, hy - r * 0.32, r * 2.8, 1.4, 0.7); pt.x.fill(); pt.poly([[hx - 0.2, hy - r * 1.2], [hx + 1, hy - r * 0.6], [hx - 0.2, hy - r * 0.35], [hx - 1.4, hy - r * 0.6]], 'amber'); break;
    case 'beanie': pt.half(hx - 0.2, hy - r * 0.25, r * 1.05, r * 1.0, c); pt.x.fillStyle = P[LIGHTN(c)]; pt.x.beginPath(); pt.x.roundRect(hx - r * 1.1, hy - r * 0.5, r * 2.1, 1.8, 0.8); pt.x.fill(); e(hx - 0.2, hy - r * 1.35, 1.3, 1.3, 'white'); break;
    case 'hood': break; // rysowany przy głowie
    case 'headband': pt.clipE(hx, hy, r + 0.3, r * 1.04 + 0.3, () => pt.r(hx - r - 1, hy - r * 0.62, r * 2 + 2, 1.5, c)); sl(hx - r, hy - r * 0.5, hx - r - 2.5, hy - r * 0.1, c, 1); sl(hx - r, hy - r * 0.5, hx - r - 2, hy + r * 0.3, c, 0.9); break;
    case 'beret_mil': e(hx - r * 0.05, hy - r * 0.75, r * 1.1, r * 0.4, c); e(hx + r * 0.45, hy - r * 0.7, 0.6, 0.6, 'amber'); break;
    case 'hussar': pt.half(hx - 0.2, hy - r * 0.2, r * 1.05, r * 0.95, c); sl(hx - 0.2, hy - r * 1.1, hx - 1.5, hy - r - 5, 'lgray', 1.2); pt.r(hx - r * 1.05, hy - r * 0.25, 1.4, r * 1.1, c); break;
  }
}
const nameOf = c => P[c] ? c : NAMES.find(n => P[n] === c);
const DARKN = c => { const i = NAMES.indexOf(nameOf(c)); return i < 0 ? c : NAMES[DARK[i]]; }, LIGHTN = c => { const i = NAMES.indexOf(nameOf(c)); return i < 0 ? c : NAMES[LIGHT[i]]; };
const ITEM_POSE = { flare: 'up', clip: 'hold', banner: 'up', mega: 'hold', selfie: 'up', ext: 'hold', foam: 'hold', baton: 'hold', pen: 'hold', phone: 'hold', calc: 'hold', cup: 'hold', flyers: 'hold', dowse: 'hold', binoc: 'face', drum: 'hold', cat: 'hold', cash: 'hold', sausage: 'hold', shovel: 'hold', oil: 'hold', net: 'hold', ring: 'up', sign: 'up', rosary: 'down', fan: 'hold' };

// przedmiot w dłoni (x,y = pozycja dłoni)
function item(pt, it, x, y, o, B) {
  const c = o.itemC;
  switch (it) {
    case 'baton': pt.l(x, y, x + 5, y - 9, 'black', 2); pt.p(x + 5, y - 10, 'slate'); break;
    case 'case': pt.r(x - 1, y + 1, 9, 7, c || 'dbrown'); pt.r(x + 2, y - 1, 3, 2, 'ddbrown'); pt.r(x - 1, y + 3, 9, 1, DARKN(c || 'dbrown')); pt.p(x + 3, y + 4, 'amber'); if (o.caseLabel) pt.r(x + 1, y + 5, 4, 1, 'white'); break;
    case 'selfie': pt.l(x, y, x + 6, y - 10, 'gray'); pt.r(x + 5, y - 15, 5, 7, 'black'); pt.r(x + 6, y - 14, 3, 5, 'cyan'); break;
    case 'cup': pt.r(x, y - 3, 5, 8, 'white'); pt.r(x - 1, y - 4, 7, 2, 'dbrown'); pt.e(x + 2.5, y + 1, 1.5, 1.5, 'green2'); pt.p(x + 2, y - 7, 'lgray'); pt.p(x + 3, y - 9, 'lgray'); break;
    case 'ext': case 'foam':
      pt.r(x - 1, y - 2, 6, 12, 'red'); pt.r(x, y + 1, 4, 3, 'white'); pt.r(x, y - 4, 4, 2, 'black'); pt.l(x + 3, y - 4, x + 8, y - 6, 'black', 2);
      if (it === 'foam') { pt.e(x + 11, y - 7, 3.5, 3, 'white'); pt.e(x + 13, y - 3, 2.5, 2.5, 'white'); pt.e(x + 14, y - 9, 2, 2, 'lgray'); }
      break;
    case 'flyers': pt.r(x, y - 3, 6, 7, 'white'); pt.r(x + 1, y - 1, 4, 1, 'orange'); pt.r(x + 1, y + 1, 3, 1, 'gray'); pt.poly([[x + 8, y - 10], [x + 13, y - 11], [x + 12, y - 6], [x + 7, y - 6]], 'white'); pt.p(x + 9, y - 8, 'red'); break;
    case 'banner': pt.l(x, y + 16, x, y - 6, 'brown', 2); pt.r(x + 1, y - 6, 13, 9, 'white'); pt.r(x + 2, y - 4, 11, 2, c || 'red'); pt.r(x + 2, y - 1, 8, 1, 'black'); pt.r(x + 2, y + 1, 10, 1, 'black'); break;
    case 'sign': pt.l(x, y + 14, x, y - 4, 'brown', 2); pt.r(x - 2, y - 13, 12, 9, 'sand'); pt.r(x - 1, y - 11, 10, 1, c || 'red'); pt.r(x - 1, y - 8, 7, 1, 'black'); break;
    case 'pen': pt.l(x - 1, y + 3, x + 8, y - 8, 'red', 2); pt.p(x + 9, y - 9, 'black'); pt.l(x - 1, y + 3, x + 1, y + 1, 'white', 2); break;
    case 'oil': pt.r(x, y - 4, 4, 8, 'dbrown'); pt.r(x, y - 1, 4, 3, 'sand'); pt.r(x + 1, y - 7, 2, 3, 'black'); pt.e(x + 2, y - 8, 1.2, 1.2, 'amber'); pt.r(x + 5, y + 1, 3, 5, 'green2'); break;
    case 'phone': pt.r(x, y - 6, 5, 8, 'black'); pt.r(x + 1, y - 5, 3, 5, 'cyan'); pt.p(x + 2, y - 4, 'red'); pt.p(x + 2, y - 2, 'white'); break;
    case 'calc': pt.r(x - 1, y - 6, 7, 9, 'gray'); pt.r(x, y - 5, 5, 2, 'green'); for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) pt.p(x + i * 2, y - 2 + j * 2, 'black'); break;
    case 'sausage': pt.l(x, y, x + 9, y - 4, 'rust', 3); pt.l(x + 9, y - 4, x + 11, y + 2, 'rust', 3); pt.p(x + 4, y - 2, 'clay'); pt.p(x + 11, y + 3, 'dbrown'); break;
    case 'mega': pt.poly([[x, y - 2], [x + 3, y - 2], [x + 10, y - 6], [x + 10, y + 4], [x + 3, y + 1], [x, y + 1]], 'white'); pt.r(x + 9, y - 6, 2, 11, 'red'); pt.r(x + 2, y + 1, 2, 3, 'black'); break;
    case 'dowse': pt.l(x, y, x + 7, y - 6, 'brown'); pt.l(x, y + 2, x + 7, y - 6, 'brown'); pt.l(x + 7, y - 6, x + 10, y - 10, 'brown'); pt.p(x + 10, y - 11, 'amber'); break;
    case 'binoc': pt.r(x - 2, y - 2, 4, 4, 'black'); pt.r(x - 2, y + 2, 4, 1, 'slate'); pt.l(B.tl + 2, B.tTop + 6, B.tr + 6, B.tTop + 2, 'brown'); pt.e(B.tr + 8, B.tTop + 1, 3, 3, 'lgray'); break;
    case 'drum': pt.e(B.tr + 1, B.tTop + 8, 5, 4, c || 'amber'); pt.e(B.tr + 1, B.tTop + 5, 5, 1.5, 'white'); pt.l(B.tr - 3, B.tTop + 6, B.tr + 5, B.tTop + 10, 'red'); pt.l(x, y, x + 4, y - 5, 'brown'); break;
    case 'bag': pt.r(x - 1, y + 1, 6, 5, c || 'salmon'); pt.l(x, y + 1, x + 2, y - 1, 'black'); pt.p(x + 2, y + 3, 'amber'); break;
    case 'cat': pt.e(x + 4, y + 1, 5, 3, 'orange'); pt.e(x + 9, y - 2, 3, 3, 'orange'); pt.p(x + 8, y - 5, 'orange'); pt.p(x + 11, y - 5, 'orange'); pt.p(x + 10, y - 2, 'black'); pt.l(x - 1, y + 1, x - 3, y - 4, 'orange'); pt.p(x + 4, y, 'amber'); pt.p(x + 6, y + 2, 'amber'); break;
    case 'cash': pt.r(x - 1, y - 3, 8, 5, 'green'); pt.r(x, y - 2, 6, 3, 'green2'); pt.p(x + 3, y - 1, 'yellow'); pt.r(x + 2, y - 6, 6, 3, 'green'); break;
    case 'shovel': pt.l(x - 4, y - 10, x + 3, y + 8, 'brown', 2); pt.poly([[x + 1, y + 7], [x + 6, y + 5], [x + 8, y + 10], [x + 3, y + 12]], 'gray'); break;
    case 'net': pt.l(x, y, x + 6, y - 12, 'brown'); pt.e(x + 8, y - 14, 4, 3, 'lgray'); pt.e(x + 8, y - 14, 2.5, 1.8, 'dgray'); break;
    case 'ring': pt.l(x, y + 8, x, y - 4, 'black'); pt.e(x, y - 9, 5, 5, 'white'); pt.e(x, y - 9, 3, 3, 'black'); break;
    case 'fan': pt.poly([[x, y], [x + 9, y - 7], [x + 10, y + 3]], c || 'cyan'); pt.l(x, y, x + 9, y - 3, 'white'); break;
    case 'rosary': pt.r(x - 1, y + 1, 5, 6, 'purple'); pt.r(x, y - 1, 3, 2, 'purple'); break;
    case 'flare': pt.l(x, y + 2, x + 3, y - 6, 'dred', 2); pt.e(x + 4, y - 9, 2.5, 3, 'orange'); pt.e(x + 4, y - 10, 1.5, 2, 'yellow'); pt.p(x + 4, y - 13, 'red'); pt.e(x + 1, y - 15, 2, 1.5, 'lgray'); pt.e(x - 1, y - 18, 2.5, 2, 'gray'); break;
    case 'clip': pt.r(x - 1, y - 5, 7, 10, 'brown'); pt.r(x, y - 4, 5, 8, 'white'); pt.r(x + 1, y - 6, 3, 2, 'gray'); pt.r(x + 1, y - 2, 3, 1, 'black'); pt.r(x + 1, y, 3, 1, 'black'); break;
  }
}
// wierzchowce; zwraca wysokość siodła
function mount(pt, o) {
  const c = o.mountC || 'red';
  switch (o.mount) {
    case 'moto': pt.wheel(6, 26, 4); pt.wheel(25, 26, 4); pt.poly([[8, 22], [22, 20], [26, 24], [9, 26]], c); pt.e(16, 20, 5, 2.5, c); pt.r(9, 19, 8, 2, 'black'); pt.l(23, 21, 25, 14, 'gray', 2); pt.r(23, 13, 5, 1, 'black'); pt.r(26, 17, 3, 3, 'yellow'); pt.r(4, 23, 5, 2, 'gray'); pt.l(10, 25, 4, 26, 'lgray'); return 19;
    case 'scooter': pt.r(7, 27, 18, 2, 'dgray'); pt.wheel(8, 29, 2); pt.wheel(24, 29, 2); pt.l(23, 27, 25, 9, 'gray', 2); pt.r(22, 9, 6, 2, 'black'); pt.r(25, 12, 2, 2, 'green'); return null;
    case 'bike': case 'cargo':
      pt.ring(6, 25, 4.5, 'black'); pt.ring(25, 25, 4.5, 'black'); pt.p(6, 25, 'gray'); pt.p(25, 25, 'gray');
      pt.l(6, 25, 13, 25, c === 'red' ? 'cyan' : c); pt.l(13, 25, 22, 17, c === 'red' ? 'cyan' : c); pt.l(10, 18, 13, 25, c === 'red' ? 'cyan' : c); pt.l(10, 18, 22, 18, c === 'red' ? 'cyan' : c); pt.l(22, 17, 25, 25, 'gray'); pt.r(20, 14, 5, 1, 'black'); pt.r(8, 17, 5, 2, 'black');
      if (o.mount === 'cargo') { pt.r(21, 15, 11, 9, o.mountC || 'green2'); pt.r(22, 16, 9, 2, LIGHTN(o.mountC || 'green2')); pt.e(25, 13, 2, 2, 'brown'); pt.p(24, 11, 'brown'); pt.r(28, 12, 2, 4, 'red'); }
      return 18;
    case 'horse':
      pt.e(14, 20, 10, 5, 'dbrown'); pt.poly([[21, 18], [25, 9], [29, 9], [31, 13], [27, 14], [25, 20]], 'dbrown'); pt.p(28, 11, 'black'); pt.r(25, 8, 2, 2, 'dbrown');
      pt.r(23, 9, 2, 8, 'black'); for (const lx of [6, 9, 18, 21]) { pt.r(lx, 23, 2, 7, 'dbrown'); pt.r(lx, 29, 2, 1, 'black'); }
      pt.l(4, 17, 1, 25, 'black', 2); pt.poly([[8, 16], [20, 16], [21, 23], [7, 23]], o.mountC || 'red'); pt.r(8, 21, 13, 1, 'amber');
      return 16;
  }
  return null;
}

// ---------- pojazdy (32×32, dół na y=30) ----------
function vehicle(pt, o) {
  const c = o.c, c2 = o.c2, W = pt.wheel;
  switch (o.kind) {
    case 'van':
      pt.x.fillStyle = P[c]; pt.x.beginPath(); pt.x.roundRect(1, 9, 30, 17, [6, 8, 2, 2]); pt.x.fill();
      pt.r(23, 11, 6, 6, 'cyan'); pt.r(23, 11, 2, 6, 'blue'); pt.r(4, 12, 6, 4, 'slate'); pt.r(12, 12, 8, 4, 'slate'); pt.r(1, 19, 30, 2, c2); pt.l(21, 10, 21, 25, DARKN(c)); pt.r(29, 21, 2, 2, 'yellow'); pt.r(1, 22, 2, 2, 'red');
      W(7, 27, 3.5); W(25, 27, 3.5);
      if (o.extra === 'siren') { pt.r(12, 6, 3, 3, 'blue'); pt.r(15, 6, 3, 3, 'red'); pt.r(11, 8, 8, 1, 'gray'); pt.r(5, 21, 9, 1, 'white'); }
      if (o.extra === 'tv') { pt.e(10, 4, 5, 2, 'lgray'); pt.l(10, 6, 10, 9, 'gray'); pt.r(18, 5, 1, 4, 'gray'); pt.r(4, 22, 14, 2, 'red'); pt.r(5, 17, 10, 2, c2); pt.p(6, 17, 'white'); pt.p(9, 17, 'white'); pt.p(12, 17, 'white'); }
      break;
    case 'truck':
      pt.r(1, 12, 21, 14, c); pt.x.fillStyle = P[c]; pt.x.beginPath(); pt.x.roundRect(21, 8, 10, 18, [4, 3, 0, 0]); pt.x.fill();
      pt.r(24, 10, 5, 6, 'cyan'); pt.r(1, 20, 30, 2, c2); pt.r(29, 22, 2, 2, 'yellow'); pt.r(2, 14, 18, 1, DARKN(c));
      W(6, 27, 3.5); W(14, 27, 3.5); W(26, 27, 3.5);
      if (o.extra === 'water') { pt.r(6, 8, 10, 4, 'gray'); pt.e(11, 7, 4, 2.5, 'dgray'); pt.l(13, 6, 24, 1, 'lgray', 2); pt.e(27, 0.5, 3, 1.5, 'cyan'); pt.e(30, 2, 2, 1.5, 'blue'); pt.r(22, 6, 2, 2, 'blue'); pt.r(25, 6, 2, 2, 'blue'); pt.r(3, 16, 16, 2, 'blue'); }
      if (o.extra === 'ladder') { pt.r(1, 9, 22, 1, 'lgray'); pt.r(1, 11, 22, 1, 'lgray'); for (let i = 2; i < 23; i += 3) pt.r(i, 9, 1, 3, 'lgray'); pt.r(23, 6, 3, 2, 'blue'); pt.r(27, 6, 3, 2, 'red'); for (let i = 3; i < 20; i += 4) pt.r(i, 15, 2, 3, 'lgray'); }
      break;
    case 'limo':
      pt.x.fillStyle = P[c]; pt.x.beginPath(); pt.x.roundRect(0, 17, 32, 9, 3); pt.x.fill(); pt.poly([[7, 17], [10, 11], [23, 11], [27, 17]], c);
      pt.r(11, 12, 5, 5, 'slate'); pt.r(17, 12, 5, 5, 'slate'); pt.p(12, 12, 'dgray'); pt.r(0, 21, 32, 1, 'gray'); pt.r(30, 19, 2, 2, 'yellow'); pt.r(0, 19, 2, 2, 'red');
      W(6, 26, 3.5); W(25, 26, 3.5);
      pt.r(15, 9, 2, 2, 'blue'); pt.p(16, 8, 'cyan');
      pt.l(29, 17, 29, 11, 'lgray'); pt.r(30, 11, 2, 1, 'white'); pt.r(30, 12, 2, 1, 'red'); pt.l(3, 17, 3, 11, 'lgray'); pt.r(4, 11, 2, 1, 'white'); pt.r(4, 12, 2, 1, 'red');
      break;
    case 'car':
      pt.x.fillStyle = P[c]; pt.x.beginPath(); pt.x.roundRect(1, 16, 31, 10, 3); pt.x.fill(); pt.poly([[3, 16], [6, 9], [24, 9], [28, 16]], c);
      pt.r(7, 10, 7, 6, 'cyan'); pt.r(15, 10, 6, 6, 'cyan'); pt.r(22, 11, 3, 5, 'cyan'); pt.r(1, 20, 31, 1, c2); pt.r(30, 18, 2, 2, 'yellow'); pt.r(1, 18, 2, 2, 'red');
      pt.r(5, 8, 20, 1, 'dgray'); W(7, 26, 3.5); W(25, 26, 3.5); pt.r(11, 22, 3, 2, 'rust'); pt.r(19, 23, 2, 1, 'rust');
      if (o.extra === 'smoke') { pt.e(-1, 22, 3, 2.5, 'dgray'); pt.e(1, 18, 2.5, 2, 'gray'); pt.e(-1, 15, 2, 2, 'lgray'); }
      break;
    case 'bus':
      pt.x.fillStyle = P[c]; pt.x.beginPath(); pt.x.roundRect(1, 6, 30, 20, [3, 6, 2, 2]); pt.x.fill();
      pt.r(3, 9, 6, 5, 'cyan'); pt.r(10, 9, 6, 5, 'cyan'); pt.r(17, 9, 5, 5, 'cyan'); pt.r(24, 8, 6, 7, 'cyan'); pt.r(1, 18, 30, 2, c2); pt.r(29, 21, 2, 2, 'yellow');
      pt.r(3, 4, 22, 2, 'dgray'); pt.r(4, 0, 7, 4, 'brown'); pt.r(12, 1, 5, 3, 'dbrown'); pt.r(18, 2, 6, 2, 'blue'); pt.l(4, 2, 24, 2, 'black');
      pt.e(6, 22, 2.5, 1.5, 'white'); pt.p(5, 22, 'black'); W(7, 27, 3.5); W(25, 27, 3.5);
      break;
    case 'tractor':
      pt.r(14, 15, 16, 8, c); pt.r(27, 13, 3, 3, c); pt.r(5, 5, 11, 13, c); pt.r(7, 7, 7, 7, 'cyan'); pt.r(4, 4, 13, 2, DARKN(c));
      pt.r(24, 8, 2, 7, 'black'); pt.e(25, 7, 1.5, 1, 'dgray'); pt.e(10, 23, 7.5, 7.5, 'black'); pt.e(10, 23, 4, 4, c2 || 'yellow'); pt.e(10, 23, 1.5, 1.5, 'gray');
      for (let a = 0; a < 6.28; a += 0.8) pt.p(10 + Math.cos(a) * 7, 23 + Math.sin(a) * 7, 'dgray');
      W(26, 27, 3.5); pt.r(18, 17, 6, 4, 'blue'); pt.p(20, 18, 'yellow'); pt.p(22, 19, 'yellow');
      break;
    case 'combine':
      pt.r(3, 9, 21, 16, c); pt.r(15, 2, 10, 8, c); pt.r(17, 4, 6, 5, 'cyan'); pt.r(3, 9, 21, 2, DARKN(c));
      pt.r(23, 16, 9, 11, 'gray'); for (let i = 23; i < 32; i += 3) pt.r(i, 16, 1, 11, 'dgray'); pt.e(27, 15, 4, 2, 'rust');
      pt.l(4, 9, 0, 1, 'dgray', 2); pt.r(0, 0, 4, 3, 'white'); pt.r(5, 3, 3, 2, 'white'); pt.p(1, 1, 'black');
      pt.e(9, 25, 5.5, 5.5, 'black'); pt.e(9, 25, 2.5, 2.5, 'gray'); W(20, 27, 3);
      pt.r(6, 13, 9, 6, c2 || 'blue'); pt.e(10.5, 16, 2, 2, 'red'); pt.r(7, 20, 7, 1, 'white');
      break;
    case 'camper':
      pt.x.fillStyle = P[c]; pt.x.beginPath(); pt.x.roundRect(1, 9, 30, 17, 3); pt.x.fill(); pt.r(19, 6, 12, 5, c);
      pt.r(25, 13, 5, 5, 'cyan'); pt.r(4, 12, 5, 4, 'slate'); pt.r(12, 12, 6, 7, 'dgray'); pt.p(16, 15, 'amber'); pt.r(1, 19, 30, 2, c2); pt.r(1, 22, 30, 1, c2);
      pt.l(6, 9, 6, 1, 'gray'); pt.l(3, 3, 9, 3, 'gray'); pt.l(4, 5, 8, 5, 'gray'); pt.e(13, 6, 3.5, 2, 'lgray'); pt.l(13, 8, 13, 9, 'gray'); pt.r(20, 8, 4, 2, 'lgray'); pt.p(21, 8, 'white');
      W(7, 27, 3.5); W(24, 27, 3.5);
      break;
    case 'stage':
      pt.x.fillStyle = P[c2]; pt.x.beginPath(); pt.x.roundRect(23, 12, 9, 14, [4, 2, 0, 0]); pt.x.fill(); pt.r(25, 14, 5, 5, 'cyan');
      pt.r(0, 21, 24, 4, 'dgray'); pt.r(1, 7, 6, 14, 'black'); pt.e(4, 11, 2, 2, 'gray'); pt.e(4, 17, 2, 2, 'gray'); pt.r(16, 9, 6, 12, 'black'); pt.e(19, 13, 2, 2, 'gray'); pt.e(19, 18, 2, 2, 'gray');
      pt.r(7, 6, 9, 7, c); pt.r(8, 8, 7, 1, 'white'); pt.r(8, 10, 5, 1, 'white'); pt.l(11, 13, 11, 21, 'lgray'); pt.r(8, 2, 2, 2, 'yellow'); pt.r(13, 2, 2, 2, 'cyan'); pt.l(7, 4, 16, 4, 'gray');
      W(5, 27, 3.5); W(14, 27, 3.5); W(27, 27, 3.5);
      break;
    case 'digger':
      pt.r(2, 23, 20, 6, 'black'); for (let i = 3; i < 22; i += 3) pt.r(i, 24, 2, 4, 'dgray'); pt.e(4, 26, 2.5, 2.5, 'gray'); pt.e(20, 26, 2.5, 2.5, 'gray');
      pt.r(3, 17, 18, 6, c); pt.r(5, 8, 10, 10, c); pt.r(7, 10, 6, 6, 'cyan'); pt.r(5, 7, 10, 2, DARKN(c)); pt.r(1, 15, 4, 6, 'dgray');
      pt.l(14, 16, 22, 4, c, 3); pt.l(22, 4, 29, 13, c, 3); pt.poly([[26, 13], [32, 13], [31, 20], [27, 19]], 'dgray'); for (let i = 27; i < 32; i += 2) pt.p(i, 20, 'lgray');
      pt.r(16, 19, 4, 2, 'black'); pt.p(17, 18, 'red'); pt.r(6, 19, 8, 2, c2 || 'black'); pt.p(8, 19, 'yellow');
      break;
    case 'cannon':
      pt.e(6, 13, 5, 7, 'red'); pt.r(4, 4, 4, 3, 'black'); pt.r(5, 9, 3, 6, 'white');
      pt.poly([[9, 13], [28, 9], [29, 15], [9, 18]], c); pt.r(27, 7, 4, 10, 'lgray'); pt.e(31, 12, 2, 4, 'white');
      pt.poly([[5, 19], [21, 17], [22, 21], [6, 23]], 'brown'); pt.e(13, 24, 6, 6, 'dbrown'); pt.e(13, 24, 4, 4, 'brown'); pt.e(13, 24, 1.5, 1.5, 'black'); pt.l(5, 22, 1, 29, 'brown', 2);
      break;
  }
}
function tower(pt) {
  pt.poly([[11, 30], [21, 30], [17, 4], [15, 4]], '#00000000');
  pt.l(11, 30, 15, 3, 'gray', 2); pt.l(21, 30, 17, 3, 'gray', 2);
  for (let y = 6; y < 29; y += 4) { const k = (y - 3) / 27; pt.l(15 - 4 * k, y, 17 + 4 * k, y + 4, 'lgray'); pt.l(17 + 4 * k, y, 15 - 4 * k, y + 4, 'lgray'); }
  pt.r(9, 3, 14, 2, 'dgray'); pt.r(7, 1, 3, 6, 'white'); pt.r(22, 1, 3, 6, 'white'); pt.r(14, 0, 4, 3, 'lgray');
  pt.e(16, 25, 7, 5, 'lgray'); for (let i = 0; i < 10; i++) pt.p(11 + (i * 7) % 11, 22 + (i * 3) % 7, i % 2 ? 'white' : 'gray');
  pt.e(25, 12, 5, 5, 'red'); pt.e(25, 12, 3.5, 3.5, 'white'); pt.r(23, 11, 2, 3, 'black'); pt.r(26, 11, 2, 3, 'black'); pt.l(21, 9, 29, 15, 'red', 2);
  pt.e(16, 8, 1.5, 1.5, 'red');
}

function animal(pt, o) {
  const { r, e, l, p, poly } = pt;
  if (o.kind === 'pigeons') {
    const pig = (x, y, fly) => {
      e(x, y, 4.5, 3, 'gray'); e(x + 4, y - 3, 2.2, 2.2, 'dgray'); p(x + 5, y - 4, 'red'); r(x + 6, y - 3, 2, 1, 'tan'); r(x + 2, y - 1, 2, 2, 'purple'); p(x + 3, y, 'green2');
      poly([[x - 4, y - 1], [x - 8, y - 2], [x - 6, y + 1]], 'slate');
      if (fly) { poly([[x - 2, y - 1], [x - 6, y - 9], [x + 2, y - 2]], 'lgray'); r(x - 5, y - 8, 2, 1, 'dgray'); }
      else { r(x - 3, y - 1, 5, 2, 'lgray'); r(x - 1, y + 3, 1, 3, 'salmon'); r(x + 1, y + 3, 1, 3, 'salmon'); }
    };
    pig(10, 23, false); pig(22, 26, false); pig(19, 12, true); e(6, 29, 1.5, 1, 'white'); e(27, 30, 1, 1, 'white');
  }
  if (o.kind === 'boar') {
    e(14, 19, 11, 7, 'dbrown'); for (let x = 5; x < 22; x += 2) l(x, 12, x + 1, 9 + (x % 4), 'ddbrown');
    poly([[22, 14], [30, 18], [31, 23], [22, 24]], 'dbrown'); e(30, 21, 2, 2.5, 'salmon'); p(30, 20, 'black'); p(30, 22, 'black');
    p(25, 16, 'black'); p(25, 15, 'white'); poly([[23, 13], [25, 9], [26, 14]], 'dbrown');
    l(27, 23, 29, 19, 'white'); l(28, 23, 30, 20, 'sand');
    for (const lx of [6, 10, 17, 21]) { r(lx, 24, 3, 6, 'ddbrown'); r(lx, 29, 3, 1, 'black'); }
    l(3, 17, 1, 21, 'ddbrown'); e(12, 22, 6, 2, 'brown');
  }
  if (o.kind === 'beaver') {
    poly([[1, 26], [9, 22], [12, 28], [3, 31]], 'ddbrown'); for (let i = 0; i < 4; i++) l(3 + i * 2, 29 - i, 6 + i * 2, 24 + i, 'dbrown');
    e(15, 21, 8, 8, 'brown'); e(15, 23, 5, 5, 'tan'); e(22, 13, 5.5, 5, 'brown'); e(24, 15, 3.5, 3, 'tan');
    p(23, 11, 'black'); p(27, 14, 'black'); r(25, 17, 3, 3, 'white'); p(26, 19, 'dbrown'); p(19, 9, 'dbrown'); p(18, 9, 'brown');
    e(21, 9, 6, 3, 'yellow'); r(15, 9, 12, 2, 'amber'); p(21, 6, 'white');
    r(10, 26, 4, 4, 'dbrown'); r(17, 26, 4, 4, 'dbrown'); r(20, 20, 3, 4, 'brown');
    l(24, 21, 28, 27, 'brown', 2); r(27, 26, 5, 4, 'gray');
  }
}

export function unitSprite(u, flip = false, S = 1) {
  const base = makeHD('u' + u.id, 32, 32, pt => {
    let s = u.spr;
    if (u.upg) s = s.k === 'h' ? { ...s, cape: s.cape || 'amber', badge: 'yellow' } : s.k === 'v' ? { ...s, c2: 'amber' } : s; // wersja 2.0: złote akcenty
    if (s.k === 'h') human(pt, s); else if (s.k === 'v') vehicle(pt, s); else if (s.k === 'a') animal(pt, s); else tower(pt);
    if (u.upg) pt.poly([[4, 0], [5.2, 3], [8.5, 3.2], [6, 5.2], [7, 8.5], [4, 6.6], [1, 8.5], [2, 5.2], [-0.5, 3.2], [2.8, 3]], 'yellow'); // gwiazdka
  }, { S });
  return flip ? flipCache('uf' + u.id + '@' + S, base) : base;
}
const HERO_MOUNT = { kod: 'moto', euro: 'scooter', front: 'horse', fem: 'bike' };
export function heroMapSprite(f, color, lid = 0, S = 2) {
  const L = f.leaders?.[lid] || f.leader;
  return makeHD('hm' + f.id + lid + color, 32, 32, pt => {
    human(pt, { ...L.spr, mount: L.spr.mount || HERO_MOUNT[f.id], mountC: L.spr.mountC || (f.color === P.yellow ? 'amber' : NAMES.find(n => P[n] === f.color)) });
    pt.l(3, 30, 3, 0, 'dbrown'); pt.p(3, 0, 'amber'); pt.poly([[4, 1], [14, 1], [11.5, 4.5], [14, 8], [4, 8]], color); pt.r(4, 1, 8, 1, LIGHTN(NAMES.find(n => P[n] === color) || 'white')); pt.r(6, 3.5, 3, 2, 'white'); // chorągiew w kolorze gracza
  }, { S });
}
// portret: popiersie (głowa i ramiona w zbliżeniu), bez przedmiotu w dłoni
export function heroPortrait(f, lid = 0, S = 2) { const L = f.leaders?.[lid] || f.leader; return makeHD('hp' + f.id + lid, 32, 32, pt => { pt.x.translate(16, 18); pt.x.scale(1.6, 1.6); pt.x.translate(-16.5, -13.5); human(pt, { ...L.spr, mount: null, item: null, pose: 'down', shield: null, cane: null }); }, { S }); }

// ---------- miasta (64×64) ----------
function drawTown(pt, f, color) {
  {
    const { r, e, poly, l } = pt;
    const win = (x0, y0, cols, rows, dx, dy, k, w = 3, h = 3) => { for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) r(x0 + i * dx, y0 + j * dy, w, h, (i * 7 + j * 3) % 5 === 0 ? 'yellow' : k); };
    const flag = (x, y) => { l(x, y, x, y - 12, 'gray'); poly([[x + 1, y - 12], [x + 10, y - 10], [x + 1, y - 7]], color); };
    switch (f.town) {
      case 'prl': // blok z wielkiej płyty + kiosk
        r(6, 14, 44, 46, 'lgray'); for (let y = 16; y < 58; y += 7) r(6, y + 5, 44, 1, 'gray'); for (let x = 6; x < 50; x += 11) r(x, 14, 1, 46, 'gray');
        win(9, 17, 4, 6, 11, 7, 'slate', 6, 4); r(23, 52, 9, 8, 'dbrown'); r(22, 50, 11, 2, 'blue'); r(6, 12, 44, 2, 'dgray');
        r(30, 6, 2, 6, 'gray'); r(26, 6, 10, 1, 'gray'); e(42, 10, 4, 2, 'lgray'); r(51, 44, 12, 16, 'blue'); r(50, 42, 14, 3, 'red'); r(53, 48, 8, 5, 'cyan'); flag(12, 12); break;
      case 'glass': // biurowiec ze szkła + gwiazdki
        r(18, 4, 28, 56, 'blue'); for (let y = 6; y < 58; y += 5) r(19, y, 26, 3, 'cyan'); for (let x = 25; x < 45; x += 7) r(x, 4, 1, 56, 'dblue');
        r(2, 28, 18, 32, 'dblue'); win(4, 31, 3, 6, 5, 5, 'cyan'); r(46, 36, 16, 24, 'slate'); win(48, 39, 3, 4, 4, 5, 'cyan');
        for (let i = 0; i < 12; i++) { const a = i / 12 * 6.28; r(32 + Math.cos(a) * 9, 16 + Math.sin(a) * 9, 2, 2, 'yellow'); }
        r(27, 52, 10, 8, 'navy'); flag(20, 4); break;
      case 'fire': // remiza z wieżą
        r(2, 26, 40, 34, 'rust'); for (let y = 27; y < 60; y += 3) { r(2, y, 40, 1, 'dred'); for (let x = (y % 2) * 3; x < 42; x += 6) r(2 + x, y, 1, 3, 'dred'); }
        r(6, 38, 13, 22, 'dred'); r(23, 38, 13, 22, 'dred'); for (let y = 40; y < 60; y += 4) { r(7, y, 11, 1, 'red'); r(24, y, 11, 1, 'red'); }
        poly([[0, 27], [22, 14], [44, 27]], 'dred'); r(44, 6, 16, 54, 'rust'); poly([[42, 7], [52, 0], [62, 7]], 'dred'); r(48, 12, 8, 8, 'navy'); e(52, 16, 3, 3, 'amber');
        r(47, 26, 10, 1, 'dred'); r(48, 30, 3, 6, 'cyan'); r(53, 30, 3, 6, 'cyan'); r(8, 29, 28, 5, 'white'); r(10, 31, 24, 1, 'red'); flag(4, 26); break;
      case 'villa': // willa z kolumnami i płotem
        r(4, 28, 56, 30, 'sand'); poly([[0, 29], [32, 10], [64, 29]], 'rust'); poly([[22, 29], [32, 20], [42, 29]], 'sand'); e(32, 25, 3, 3, 'orange');
        for (let x = 8; x < 58; x += 8) { r(x, 30, 3, 26, 'white'); r(x - 1, 30, 5, 2, 'lgray'); }
        win(12, 34, 6, 2, 8, 9, 'navy', 3, 5); r(28, 46, 8, 12, 'dbrown'); r(0, 55, 64, 2, 'black'); for (let x = 0; x < 64; x += 3) { r(x, 50, 1, 6, 'black'); r(x, 49, 1, 1, 'amber'); }
        e(56, 57, 3, 2, 'orange'); r(55, 54, 1, 2, 'orange'); flag(32, 10); break;
      case 'tent': // miasteczko namiotowe protestu
        poly([[2, 60], [20, 26], [38, 60]], 'fuchsia'); poly([[20, 26], [26, 60], [14, 60]], 'purple'); poly([[28, 60], [46, 20], [64, 60]], 'salmon'); poly([[46, 20], [52, 60], [40, 60]], 'fuchsia');
        r(17, 48, 6, 12, 'black'); r(43, 46, 6, 14, 'black'); l(20, 26, 20, 18, 'brown'); l(46, 20, 46, 12, 'brown');
        r(4, 36, 14, 8, 'white'); r(5, 38, 12, 2, 'red'); r(50, 32, 13, 8, 'yellow'); r(51, 34, 10, 1, 'black'); r(51, 36, 8, 1, 'black');
        for (let i = 0; i < 8; i++) r(8 + i * 6, 10 + (i % 2) * 2, 3, 3, ['red', 'yellow', 'green', 'cyan'][i % 4]); l(6, 11, 58, 13, 'black'); flag(32, 30); break;
      case 'dome': // kopuła z folii i anteny
        e(32, 44, 28, 20, 'lgray'); r(4, 44, 56, 16, 'lgray'); for (let i = 0; i < 70; i++) pt.p(6 + (i * 37) % 52, 26 + (i * 23) % 33, i % 3 ? 'white' : 'gray');
        r(27, 46, 10, 14, 'slate'); r(10, 44, 6, 5, 'cyan'); r(48, 44, 6, 5, 'cyan');
        l(18, 26, 14, 4, 'gray'); l(10, 8, 18, 8, 'gray'); l(11, 12, 17, 12, 'gray'); e(42, 16, 7, 4, 'white'); l(42, 20, 40, 26, 'gray'); l(52, 26, 56, 6, 'gray'); r(54, 5, 4, 2, 'red'); e(32, 22, 3, 3, 'cyan'); flag(30, 24); break;
      case 'pavilion': // pawilon handlowy z szyldami
        r(2, 26, 60, 34, 'lgray'); r(0, 22, 64, 5, 'green2'); r(4, 8, 56, 14, 'yellow'); r(6, 10, 52, 10, 'red'); for (let x = 8; x < 56; x += 7) r(x, 13, 4, 4, 'yellow');
        r(5, 31, 22, 14, 'cyan'); r(6, 32, 20, 3, 'white'); r(7, 37, 18, 3, 'red'); r(34, 31, 12, 29, 'slate'); r(35, 32, 10, 12, 'cyan'); r(50, 31, 10, 10, 'orange'); r(51, 33, 8, 2, 'white'); r(51, 36, 6, 1, 'black');
        for (let x = 3; x < 62; x += 4) r(x, 26, 2, 2, 'white'); r(5, 48, 22, 12, 'dgray'); for (let x = 6; x < 27; x += 2) r(x, 48, 1, 12, 'gray'); flag(58, 22); break;
    }
  }
}
export function townSprite(f, color, S = 1) { return make('t' + f.id + color, 64, 64, pt => drawTown(pt, f, color), { S }); }
// ratusz w panoramie: ten sam rysunek w skali 1,5 (wektorowo, potem przyciągnięty do palety)
export function hallSprite(f, color, S = 1) { return make('hall' + f.id + color, 96, 96, pt => { pt.x.scale(1.5, 1.5); drawTown(pt, f, color); }, { S }); }

// ---------- mury oblężnicze (32×32) ----------
// zamek przy bramie miasta: dwie baszty z blankami, brama i chorągwie w kolorze gracza
export function castleSprite(f, color, S = 1) {
  return make('castle' + f.id + color, 120, 72, pt => {
    const { r, e, l, poly } = pt;
    const [wall, dark] = { slab: ['lgray', 'gray'], glass: ['blue', 'dblue'], brick: ['rust', 'dred'], fence: ['gray', 'dgray'], placard: ['salmon', 'fuchsia'], foil: ['lgray', 'gray'], sheet: ['green2', 'dgreen'] }[f.wall] || ['gray', 'dgray'];
    r(28, 26, 64, 46, wall); for (let x = 28; x < 92; x += 10) r(x, 20, 6, 7, wall); // mur nad bramą
    for (const y of [36, 46, 56]) r(28, y, 64, 1, dark);
    e(60, 48, 17, 15, 'black'); r(43, 48, 34, 24, 'black'); e(60, 49, 14, 13, 'dbrown'); r(46, 49, 28, 23, 'dbrown');
    for (let x = 49; x < 74; x += 6) r(x, 38, 1.5, 34, 'ddbrown'); r(46, 54, 28, 2, 'dgray'); r(46, 64, 28, 2, 'dgray'); r(59, 38, 2, 34, 'black'); r(56, 58, 2, 3, 'amber'); r(62, 58, 2, 3, 'amber');
    for (const X of [4, 90]) { // baszty
      r(X, 18, 26, 54, wall); r(X + 18, 18, 8, 54, dark); for (let x = 0; x < 28; x += 8) r(X - 2 + x, 10, 6, 9, wall); r(X - 2, 17, 30, 3, dark);
      r(X + 8, 28, 5, 9, 'black'); r(X + 9, 30, 3, 6, 'yellow'); r(X + 8, 46, 5, 9, 'black');
      l(X + 12, 10, X + 12, 0, 'dbrown'); poly([[X + 13, 0], [X + 25, 3], [X + 13, 7]], color);
    }
    r(48, 28, 24, 7, color); r(50, 30, 20, 1, 'white'); r(50, 32, 14, 1, 'white'); // szyld
  }, { S });
}
export function wallSprite(style, state, S = 1) {
  return make('w' + style + state, 32, 32, pt => {
    const { r, e, l } = pt;
    if (state === 2) { e(16, 27, 14, 5, 'dgray'); e(10, 23, 6, 4, 'gray'); e(21, 24, 6, 3, 'gray'); r(5, 26, 3, 2, 'lgray'); r(22, 21, 4, 2, 'lgray'); return; }
    const S = { slab: ['lgray', 'gray'], glass: ['cyan', 'blue'], brick: ['rust', 'dred'], fence: ['black', 'amber'], placard: ['white', 'fuchsia'], foil: ['lgray', 'white'], sheet: ['green2', 'dgreen'] }[style] || ['gray', 'dgray'];
    if (state === 'gate') { r(2, 4, 28, 28, 'dbrown'); for (let x = 4; x < 30; x += 5) r(x, 4, 2, 28, 'ddbrown'); r(2, 12, 28, 2, 'black'); r(2, 24, 28, 2, 'black'); r(0, 0, 32, 5, S[0]); r(22, 16, 3, 3, 'amber'); return; }
    switch (style) {
      case 'slab': r(0, 0, 32, 32, S[0]); r(15, 0, 2, 32, S[1]); r(0, 15, 32, 2, S[1]); r(4, 5, 2, 2, 'dgray'); r(24, 22, 2, 2, 'dgray'); r(3, 24, 8, 1, 'gray'); break;
      case 'glass': r(0, 0, 32, 32, 'slate'); r(2, 2, 12, 28, S[0]); r(18, 2, 12, 28, S[0]); l(4, 12, 10, 4, 'white'); l(20, 12, 26, 4, 'white'); r(7, 20, 2, 2, 'yellow'); r(23, 20, 2, 2, 'yellow'); break;
      case 'brick': r(0, 0, 32, 32, S[0]); for (let y = 0; y < 32; y += 5) { r(0, y, 32, 1, S[1]); for (let x = (y / 5 % 2) * 5; x < 32; x += 10) r(x, y, 1, 5, S[1]); } r(0, 0, 32, 3, 'dred'); break;
      case 'fence': r(0, 26, 32, 6, 'gray'); for (let x = 2; x < 32; x += 5) { r(x, 6, 2, 20, S[0]); pt.poly([[x - 1, 7], [x + 1, 2], [x + 3, 7]], S[1]); } r(0, 11, 32, 2, S[0]); r(0, 20, 32, 2, S[0]); e(16, 16, 3, 3, S[1]); break;
      case 'placard': r(0, 8, 32, 24, 'dbrown'); r(0, 4, 16, 12, S[0]); r(2, 7, 12, 3, S[1]); r(2, 12, 9, 1, 'black'); r(16, 10, 16, 11, 'yellow'); r(18, 13, 12, 1, 'black'); r(18, 16, 9, 1, 'black'); r(3, 20, 15, 11, 'salmon'); r(5, 23, 10, 2, 'white'); r(19, 24, 12, 7, 'green'); break;
      case 'foil': r(0, 0, 32, 32, S[0]); for (let i = 0; i < 60; i++) r((i * 13) % 31, (i * 7) % 31, 2, 1, i % 3 ? S[1] : 'gray'); break;
      case 'sheet': r(0, 0, 32, 32, S[0]); for (let x = 0; x < 32; x += 4) r(x, 0, 2, 32, S[1]); r(8, 10, 4, 3, 'rust'); r(22, 22, 5, 3, 'rust'); r(0, 0, 32, 2, 'gray'); break;
    }
    if (state === 1) { pt.poly([[8, 0], [22, 0], [18, 9], [12, 6]], '#00000000'); pt.x.clearRect(10, 0, 10, 6); r(23, 14, 3, 6, 'black'); r(5, 20, 4, 2, 'black'); }
  }, { S });
}

// ---------- przeszkody na polu bitwy ----------
export function obstacleSprite(v, S = 2) {
  return make('ob' + (v % 7), 32, 32, pt => {
    const { r, e, l, poly } = pt;
    switch (v % 7) {
      case 5: e(16, 27, 9, 3, 'dbrown'); r(9, 9, 14, 18, 'brown'); e(16, 9, 7, 2, 'tan'); for (const y of [12, 22]) r(8, y, 16, 2, 'dgray'); r(11, 14, 2, 6, 'tan'); break; // beczka po śledziach
      case 6: e(16, 28, 7, 2.5, 'dbrown'); r(14, 0, 4, 28, 'dbrown'); r(15, 0, 1, 28, 'brown'); r(6, 6, 20, 2, 'dbrown'); l(7, 8, 3, 28, 'tan'); l(25, 8, 29, 28, 'tan'); r(17, 1, 8, 5, 'red'); break; // maszt z olinowaniem

      case 0: e(16, 24, 12, 7, 'dgray'); e(13, 19, 8, 7, 'gray'); e(20, 22, 6, 5, 'dgray'); r(10, 14, 4, 2, 'lgray'); break; // głaz
      case 1: for (const [x, y] of [[8, 24], [24, 26], [16, 14]]) { poly([[x - 5, y + 4], [x, y - 10], [x + 5, y + 4]], 'orange'); r(x - 3, y - 3, 6, 2, 'white'); r(x - 6, y + 3, 12, 2, 'black'); } break; // pachołki
      case 2: e(16, 22, 13, 7, 'dbrown'); e(16, 22, 10, 5, 'blue'); e(13, 21, 4, 1.5, 'cyan'); break; // dziura w asfalcie z wodą
      case 3: r(5, 12, 20, 12, '#00000000'); l(4, 12, 26, 12, 'lgray'); for (let x = 5; x < 26; x += 3) l(x, 12, x + 2, 24, 'gray'); l(6, 24, 24, 24, 'lgray'); l(26, 12, 29, 8, 'gray', 2); pt.wheel(8, 27, 2); pt.wheel(22, 27, 2); r(9, 14, 6, 4, 'red'); break; // wózek sklepowy
      case 4: e(16, 22, 13, 8, 'dgreen'); e(10, 18, 7, 6, 'green2'); e(21, 17, 7, 6, 'green2'); e(15, 13, 6, 5, 'green'); r(8, 16, 2, 2, 'red'); r(20, 13, 2, 2, 'red'); break; // krzak
    }
  }, { S });
}

// ---------- obiekty mapy ----------
// bryły budynków w rzucie 3/4: [x, y, szer., wys. frontu, ściana, dach] — dach: [szczyt x, szczyt y, okap y, kolor] albo 'flat'
const BOX = {
  kiosk: [4, 10, 24, 18, 'blue', [16, 3, 11, 'red']], agency: [3, 9, 26, 19, 'sand', [16, 2, 10, 'dbrown']], quest: [6, 12, 20, 16, 'tan', [16, 5, 13, 'rust']],
  bank: [4, 10, 24, 18, 'lgray', [16, 3, 11, 'dgray']], kurs: [4, 12, 24, 16, 'rust', [16, 5, 13, 'dred']], dotacje: [4, 12, 24, 16, 'white', [16, 4, 13, 'dblue']],
  metro: [6, 14, 20, 16, 'dgray', [16, 10, 15, 'gray']], stocznia: [3, 14, 15, 14, 'slate', [10, 9, 15, 'dgray']], zappka: [2, 7, 28, 21, 'lgray', 'flat'],
  areszt: [4, 8, 24, 20, 'gray', 'flat'], trolle: [2, 8, 28, 20, 'dgray', 'flat'], betoniarnia: [18, 4, 6, 26, 'gray', 'flat'], sondaz: [4, 10, 24, 18, 'gray', 'flat'],
};
export function objSprite(type, color, S = 2) {
  return make('o' + type + (color || ''), 36, 32, pt => {
    const { r, e, l, p, poly } = pt;
    const wet = type === 'boat' || type === 'hull' || type === 'flotsam', bx = BOX[type];
    if (wet) { e(16, 27, 14, 3, 'dblue'); l(5, 28, 10, 28, 'cyan'); l(21, 29, 27, 29, 'cyan'); }
    if (bx) { // boczna ściana i tył dachu (światło z lewej), cokół z chodnikiem
      const [x, y, w, h, wall, roof] = bx, R = x + w, D = 4, U = 2.5;
      r(x - 1, y + h - 1, w + D + 1, 2.5, 'gray'); r(x - 1, y + h - 1, w + 1, 1, 'lgray');
      poly([[R, y], [R + D, y - U], [R + D, y + h - U], [R, y + h]], DARKN(wall));
      if (roof === 'flat') poly([[x, y], [x + D, y - U], [R + D, y - U], [R, y]], LIGHTN(wall));
      else { const [ax, ay, ey, rc] = roof; poly([[ax, ay], [ax + D, ay - U], [R + 2 + D, ey - U], [R + 2, ey]], DARKN(rc)); }
    }
    if (type === 'boat' || type === 'hull') { // łódź z żaglem; „hull” to sam kadłub rysowany przed bohaterem
      if (type === 'boat') { l(15, 3, 15, 21, 'dbrown'); poly([[16, 4], [16, 19], [27, 19]], 'white'); poly([[14, 6], [14, 19], [6, 19]], 'lgray'); r(15, 1, 5, 3, 'red'); }
      poly([[2, 20], [30, 20], [26, 27], [6, 27]], 'dbrown'); r(3, 20, 26, 2, 'brown'); r(8, 23, 16, 1, 'amber');
    }
    switch (type) {
      case 'flotsam': r(9, 17, 13, 9, 'brown'); r(9, 17, 13, 2, 'tan'); l(9, 21, 22, 21, 'dbrown'); r(14, 18, 3, 8, 'dbrown'); r(23, 15, 3, 10, 'green2'); r(24, 13, 1, 3, 'green2'); r(23, 19, 3, 3, 'white'); break; // skrzynka i butelka z listem
      case 'stocznia': r(3, 14, 15, 14, 'slate'); poly([[2, 15], [10, 9], [19, 15]], 'dgray'); r(6, 18, 4, 4, 'cyan'); r(12, 20, 4, 8, 'dgray'); r(22, 6, 2, 22, 'yellow'); l(23, 6, 30, 6, 'yellow'); l(23, 10, 29, 6, 'amber'); l(29, 6, 29, 14, 'gray'); r(27, 14, 4, 3, 'red'); r(20, 26, 12, 2, 'dbrown'); break; // hala i dźwig

      case 'gold': for (const [x, y] of [[9, 24], [21, 25], [15, 20], [11, 17], [20, 18], [16, 13]]) { e(x, y, 5, 3, 'amber'); e(x, y - 1, 3, 1.5, 'yellow'); } r(4, 22, 8, 6, 'dbrown'); r(5, 20, 6, 2, 'brown'); r(7, 23, 2, 2, 'amber'); break;
      case 'chest': r(4, 13, 24, 15, 'dbrown'); poly([[4, 13], [7, 7], [25, 7], [28, 13]], 'brown'); r(4, 13, 24, 2, 'amber'); r(4, 22, 24, 2, 'amber'); r(14, 15, 4, 6, 'yellow'); r(15, 17, 2, 2, 'black'); r(6, 7, 2, 21, 'amber'); r(24, 7, 2, 21, 'amber'); break;
      case 'kiosk': r(4, 10, 24, 18, 'blue'); poly([[2, 11], [16, 3], [30, 11]], 'red'); r(7, 13, 18, 9, 'cyan'); r(8, 14, 4, 6, 'white'); r(13, 15, 5, 5, 'yellow'); r(19, 14, 5, 7, 'salmon'); r(4, 23, 24, 5, 'dblue'); r(10, 6, 12, 3, 'white'); r(11, 7, 10, 1, 'red'); break;
      case 'zappka': r(2, 10, 28, 18, 'white'); r(2, 7, 28, 5, 'green'); e(8, 9.5, 2.5, 2, 'yellow'); r(12, 8, 14, 2, 'white'); r(4, 15, 12, 13, 'cyan'); r(10, 15, 1, 13, 'lgray'); r(18, 15, 10, 7, 'green2'); r(19, 16, 3, 2, 'red'); r(23, 16, 3, 2, 'yellow'); r(19, 19, 7, 2, 'white'); break;
      case 'agency': r(3, 9, 26, 19, 'sand'); poly([[1, 10], [16, 2], [31, 10]], 'dbrown'); r(5, 12, 22, 5, 'yellow'); r(7, 14, 18, 1, 'black'); r(6, 19, 7, 6, 'cyan'); r(19, 19, 6, 9, 'slate'); r(20, 20, 4, 4, 'cyan'); r(14, 20, 4, 2, 'white'); r(14, 23, 4, 1, 'red'); break;
      case 'orlent': r(2, 6, 28, 4, 'white'); r(2, 6, 28, 2, 'red'); r(4, 10, 2, 18, 'lgray'); r(26, 10, 2, 18, 'lgray'); r(11, 15, 10, 13, 'red'); r(13, 17, 6, 4, 'white'); r(14, 22, 4, 4, 'dgray'); l(21, 18, 24, 22, 'black'); e(25, 3, 4, 3, 'amber'); r(23, 2, 4, 2, 'red'); break;
      case 'art': e(16, 27, 11, 3, 'dgray'); r(8, 20, 16, 7, 'lgray'); r(7, 18, 18, 3, 'white'); e(16, 12, 6, 6, 'yellow'); e(16, 12, 3.5, 3.5, 'white'); for (const [dx, dy] of [[-9, -6], [9, -7], [-7, 5], [8, 4], [0, -10]]) p(16 + dx, 12 + dy, 'yellow'); r(14, 16, 4, 4, 'amber'); break; // artefakt na postumencie
      case 'obelisk': e(16, 29, 9, 2.5, 'dgray'); r(11, 4, 10, 25, 'lgray'); r(11, 4, 2, 25, 'white'); poly([[10, 4], [16, 0], [22, 4]], 'gray'); r(12, 9, 8, 9, 'tan'); r(13, 10, 6, 7, 'sand'); l(13, 11, 18, 16, 'red'); l(18, 11, 13, 16, 'red'); r(12, 21, 8, 1, 'gray'); r(12, 24, 8, 1, 'gray'); break; // słup z mapą skarbu
      case 'metro': r(6, 14, 20, 16, 'dgray'); poly([[4, 15], [16, 10], [28, 15]], 'gray'); r(10, 18, 12, 12, 'black'); for (let y = 20; y < 30; y += 3) r(11, y, 10, 1, 'dgray'); e(16, 6, 6, 6, 'red'); r(13, 4, 2, 5, 'white'); r(17, 4, 2, 5, 'white'); r(15, 5, 2, 2, 'white'); break; // wejście do metra z „M”
      case 'quest': r(6, 12, 20, 16, 'tan'); poly([[4, 13], [16, 5], [28, 13]], 'rust'); r(13, 19, 6, 9, 'dbrown'); r(8, 15, 4, 4, 'cyan'); r(20, 15, 4, 4, 'cyan'); r(10, 6, 12, 5, 'white'); r(11, 7, 10, 1, 'red'); r(11, 9, 6, 1, 'black'); e(25, 4, 3, 3, 'yellow'); r(24, 2, 2, 4, 'black'); break; // biuro poselskie z „!”
      case 'areszt': r(4, 10, 24, 18, 'gray'); r(4, 8, 24, 3, 'dgray'); for (let x = 7; x < 26; x += 4) r(x, 14, 1, 10, 'black'); r(6, 14, 20, 1, 'black'); r(6, 23, 20, 1, 'black'); e(16, 19, 3, 3, 'skin'); r(14, 21, 4, 3, 'orange'); r(10, 2, 12, 5, 'white'); r(11, 3, 10, 2, 'navy'); break; // areszt z więźniem
      case 'bank': r(4, 10, 24, 18, 'lgray'); poly([[2, 11], [16, 3], [30, 11]], 'dgray'); for (let x = 6; x < 28; x += 5) r(x, 12, 2, 16, 'white'); e(16, 21, 6, 6, 'gray'); e(16, 21, 4, 4, 'amber'); l(16, 17, 16, 25, 'dgray'); l(12, 21, 20, 21, 'dgray'); r(10, 4, 12, 4, 'yellow'); break; // skarbiec partii
      case 'betoniarnia': r(2, 14, 16, 16, 'lgray'); for (let y = 16; y < 30; y += 3) r(2, y, 16, 1, 'gray'); r(18, 4, 6, 26, 'gray'); poly([[16, 4], [21, 0], [26, 4]], 'dgray'); e(26, 22, 6, 5, 'orange'); e(26, 22, 3.5, 3, 'amber'); l(20, 22, 32, 18, 'dgray'); pt.wheel(22, 29, 2); pt.wheel(30, 29, 2); r(4, 24, 8, 6, 'tan'); r(4, 24, 8, 1, 'brown'); break;
      case 'trolle': r(4, 10, 24, 18, 'dgray'); r(2, 8, 28, 3, 'black'); for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { r(6 + i * 8, 13 + j * 7, 6, 5, 'cyan'); p(7 + i * 8, 14 + j * 7, 'white'); } r(13, 0, 6, 8, 'white'); poly([[14, 4], [16, 1], [18, 4]], 'blue'); r(14, 4, 4, 3, 'blue'); r(10, 22, 12, 6, 'navy'); break;
      case 'r_beton': for (const [x, y] of [[6, 22], [16, 22], [11, 16], [22, 24]]) { r(x, y, 10, 6, 'lgray'); r(x, y, 10, 1, 'white'); r(x + 2, y + 2, 6, 1, 'gray'); } r(18, 10, 10, 8, 'tan'); r(19, 12, 8, 2, 'red'); break;
      case 'r_paliwo': for (const [x, y, c] of [[6, 14, 'red'], [16, 16, 'red'], [10, 20, 'green2']]) { r(x, y, 9, 12, c); r(x, y, 9, 1, LIGHTN(c)); r(x + 1, y + 3, 7, 1, DARKN(c)); r(x + 5, y - 2, 2, 2, 'gray'); } r(22, 20, 8, 9, 'yellow'); r(23, 18, 3, 2, 'black'); break;
      case 'r_lajki': r(8, 8, 16, 22, 'black'); r(9, 10, 14, 16, 'blue'); r(13, 13, 4, 8, 'white'); r(12, 17, 8, 5, 'white'); r(13, 12, 3, 2, 'white'); for (const [x, y] of [[4, 6], [26, 10], [24, 2]]) { e(x, y, 3, 3, 'red'); p(x, y, 'white'); } break;
      case 'silownia': l(6, 28, 6, 10, 'gray', 2); l(26, 28, 26, 10, 'gray', 2); l(6, 10, 26, 10, 'lgray', 2); l(16, 10, 16, 18, 'dgray'); e(16, 20, 3, 3, 'red'); r(8, 22, 16, 2, 'gray'); r(6, 20, 2, 6, 'black'); r(24, 20, 2, 6, 'black'); r(10, 26, 12, 3, 'green2'); break;
      case 'kurs': r(4, 12, 24, 16, 'rust'); poly([[2, 13], [16, 5], [30, 13]], 'dred'); r(12, 18, 8, 10, 'dred'); r(6, 15, 4, 4, 'cyan'); r(22, 15, 4, 4, 'cyan'); r(8, 6, 16, 5, 'yellow'); r(9, 7, 14, 1, 'black'); r(9, 9, 10, 1, 'black'); break;
      case 'rowery': r(2, 26, 28, 2, 'gray'); for (let i = 0; i < 3; i++) { pt.wheel(5 + i * 9, 24, 3, 'gray'); l(5 + i * 9, 24, 9 + i * 9, 19, 'orange', 2); pt.wheel(12 + i * 9, 24, 3, 'gray'); } r(24, 6, 6, 14, 'white'); r(25, 8, 4, 4, 'cyan'); r(25, 14, 4, 1, 'orange'); break;
      case 'dotacje': r(4, 12, 24, 16, 'white'); poly([[2, 13], [16, 4], [30, 13]], 'dblue'); for (let x = 6; x < 28; x += 5) r(x, 14, 2, 14, 'lgray'); r(12, 18, 8, 10, 'navy'); for (let i = 0; i < 12; i++) { const a = i / 12 * 6.28; p(16 + Math.cos(a) * 3, 9 + Math.sin(a) * 2, 'yellow'); } e(26, 28, 4, 2, 'amber'); break;
      case 'sondaz': r(4, 10, 24, 18, 'lgray'); r(6, 12, 20, 12, 'white'); r(8, 20, 3, 3, 'red'); r(12, 17, 3, 6, 'blue'); r(16, 14, 3, 9, 'orange'); r(20, 18, 3, 5, 'green'); l(7, 15, 24, 13, 'black'); r(14, 24, 4, 6, 'dgray'); break;
      case 'mlyn': r(11, 12, 10, 17, 'sand'); poly([[10, 13], [16, 6], [22, 13]], 'rust'); r(14, 21, 4, 8, 'dbrown'); e(16, 9, 2, 2, 'dgray'); // śmigła rysuje mapa (obracają się) r(23, 24, 7, 5, 'dblue'); r(24, 25, 5, 1, 'yellow'); break; // wiatrak z tablicą unijną
      case 'coach': r(6, 22, 20, 7, 'dbrown'); r(4, 20, 24, 3, 'brown'); r(12, 6, 8, 14, 'navy'); e(16, 5, 3.5, 3.5, 'skin'); r(13, 1, 6, 2, 'dbrown'); r(15, 8, 2, 8, 'red'); l(12, 9, 6, 4, 'navy', 2); r(4, 2, 4, 4, 'skin'); r(22, 8, 8, 6, 'white'); r(23, 10, 6, 1, 'green2'); r(23, 12, 4, 1, 'orange'); break; // trener na scenie
      case 'kapliczka': e(16, 29, 8, 2, 'dgray'); r(13, 14, 6, 15, 'lgray'); r(11, 8, 10, 8, 'white'); poly([[10, 9], [16, 3], [22, 9]], 'dblue'); r(13, 10, 6, 5, 'navy'); e(16, 12.5, 2, 2, 'yellow'); r(15, 0, 2, 4, 'amber'); r(14, 1, 4, 1, 'amber'); for (const x of [8, 24]) { r(x - 1, 24, 2, 5, 'green2'); e(x, 22, 2, 2, x < 16 ? 'red' : 'yellow'); } break; // kapliczka z kwiatkami
      case 'drzewo': r(14, 18, 4, 11, 'dbrown'); e(16, 13, 12, 10, 'green2'); e(11, 10, 6, 5, 'green'); e(21, 9, 6, 5, 'green'); for (const [x, y] of [[9, 14], [20, 15], [15, 7], [23, 12]]) { r(x, y, 4, 3, 'white'); r(x + 1, y + 1, 2, 1, 'dgray'); } r(18, 22, 9, 6, 'white'); r(19, 23, 2, 2, 'black'); r(22, 23, 4, 1, 'gray'); break; // drzewo z karteczkami
      case 'ring': r(3, 18, 26, 10, 'dgray'); r(3, 16, 26, 3, 'lgray'); for (const x of [3, 28]) r(x, 8, 2, 12, 'gray'); for (const y of [9, 12, 15]) l(4, y, 28, y, y === 12 ? 'white' : 'red'); r(10, 4, 12, 5, 'black'); r(11, 5, 10, 3, 'yellow'); e(16, 22, 4, 2, 'red'); break; // ring z banerem
      case 'fontanna': e(16, 25, 13, 5, 'gray'); e(16, 24, 11, 4, 'blue'); e(13, 23, 4, 1.5, 'cyan'); r(14, 12, 4, 12, 'lgray'); e(16, 11, 5, 2, 'lgray'); for (const [x, y] of [[10, 9], [22, 9], [16, 4]]) e(x, y, 2, 3, 'cyan'); for (const [x, y] of [[9, 24], [21, 25], [17, 26]]) e(x, y, 1.5, 1, 'amber'); break; // fontanna z monetami
      case 'grill': r(8, 16, 16, 3, 'dgray'); r(9, 19, 14, 4, 'black'); l(10, 23, 7, 29, 'gray'); l(22, 23, 25, 29, 'gray'); for (const x of [10, 15, 20]) { r(x, 14, 4, 2, 'dred'); r(x + 1, 14, 2, 1, 'salmon'); } for (const [x, y] of [[12, 9], [17, 6], [20, 10]]) e(x, y, 2, 2, 'lgray'); r(25, 10, 5, 12, 'green2'); r(26, 8, 3, 3, 'green2'); r(26, 14, 3, 5, 'amber'); break; // grill z kiełbasą i piwem
    }
    if (color) { l(28, 30, 28, 8, 'dbrown'); poly([[29, 8], [32, 10], [29, 13]], color); }
  }, { S });
}
// dekoracje terenu: drzewa i góry (wyższe niż pole, 32×40)
// drzewa (24×34, dwa na pole lasu) i masywy górskie (48×44, zachodzą na sąsiadów); światło z lewej góry
export function decoSprite(t, v = 0, S = 2) {
  const k = v % 8;
  if (t === 3) return make('tree' + k, 24, 34, pt => {
    const { r, e, poly, sl } = pt;
    if (k < 5) { // liściaste: cień korony od dołu z prawej, światło z lewej góry
      const s = [1, 0.9, 1.05, 0.85, 0.95][k], cx = 12, cy = 15;
      r(10.5, 22, 3, 11, 'dbrown'); r(10.5, 22, 1, 10, 'brown'); sl(12, 25, 16, 21, 'dbrown', 1.2);
      e(cx, cy + 2, 10 * s, 9 * s, 'dgreen');
      e(cx - 4 * s, cy, 6 * s, 5.5 * s, 'green2'); e(cx + 3 * s, cy - 3 * s, 6 * s, 5 * s, 'green2'); e(cx, cy - 6 * s, 5 * s, 4.5 * s, 'green2');
      e(cx - 5 * s, cy - 2 * s, 3.2 * s, 2.6 * s, 'green'); e(cx - 1 * s, cy - 8 * s, 2.6 * s, 2 * s, 'green'); e(cx + 2 * s, cy - 4 * s, 2.2 * s, 1.8 * s, 'green');
      e(cx + 5 * s, cy + 5 * s, 4 * s, 3 * s, 'ddgreen');
      if (k === 2) { r(7, 14, 1.5, 1.5, 'red'); r(14, 11, 1.5, 1.5, 'red'); r(10, 19, 1.5, 1.5, 'red'); } // jabłonka
    } else { // świerki: piętra igliwia, jaśniejsza lewa krawędź
      const top = [2, 0, 4][k - 5];
      r(10.5, 28, 3, 5, 'dbrown');
      for (let i = 0; i < 4; i++) { const y0 = top + i * 6.5, w = 4 + i * 2.6;
        poly([[12, y0], [12 - w, y0 + 9], [12 + w, y0 + 9]], 'dgreen');
        poly([[12, y0], [12 - w, y0 + 9], [12 - w * 0.2, y0 + 8]], 'green2');
        poly([[12, y0 + 1], [12 - w * 0.55, y0 + 6], [12 - w * 0.3, y0 + 6]], 'green'); }
    }
  }, { S });
  const big = t === 'big', W = big ? 80 : 48, H = big ? 66 : 44;
  return make((big ? 'mtnL' : 'mtn') + k, W, H, pt => { // góry: oświetlone lewe zbocze, cień z prawej, śnieg na wyższych; co trzecia z brązowej skały
    const { r, e, poly, sl } = pt, z = big ? 1.65 : 1, B = H - 1;
    const [lit, sh, hi, deep] = k % 3 === 2 ? ['tan', 'brown', 'sand', 'dbrown'] : ['gray', 'dgray', 'lgray', 'slate'];
    const pk = big ? [40, 36, 44, 38, 42, 35, 45, 39][k] : [22, 26, 19, 28, 24, 21, 27, 23][k], ty = big ? [3, 6, 2, 5, 4, 8, 3, 6][k] : [4, 9, 2, 11, 6, 3, 8, 12][k];
    for (const bx of big ? [14, 66] : [pk > 24 ? 12 : 36]) { const bt = ty + 10 * z + (bx > 40 ? 4 : 0), bw = 13 * z; // szczyty w tle
      poly([[bx - bw, B], [bx, bt], [bx + bw, B]], deep); poly([[bx - bw, B], [bx, bt], [bx - 2, B]], sh); if (big && bx < 40) poly([[bx - 3, bt + 5], [bx, bt], [bx + 4, bt + 6], [bx + 1, bt + 4]], 'lgray'); }
    poly([[1, B], [pk, ty], [W - 1, B]], sh);
    poly([[1, B], [pk, ty], [pk - 2 * z, ty + 9 * z], [pk + 2 * z, ty + 17 * z], [pk - 3 * z, ty + 25 * z], [pk + z, B]], lit);
    poly([[pk, ty], [pk - 6 * z, ty + 11 * z], [pk - 2 * z, ty + 9 * z]], hi);
    sl(pk + 4 * z, ty + 9 * z, pk + 9 * z, ty + 22 * z, deep, 1.2); sl(pk + 10 * z, ty + 16 * z, pk + 15 * z, ty + 28 * z, deep, 1); sl(pk - 8 * z, ty + 20 * z, pk - 12 * z, ty + 30 * z, sh, 1);
    if (big) { sl(pk + 3, ty + 30, pk + 12, ty + 50, deep, 1.2); sl(pk - 14, ty + 34, pk - 20, ty + 52, sh, 1); }
    if (ty < 8 || big) poly([[pk - 5 * z, ty + 7 * z], [pk, ty], [pk + 6 * z, ty + 8 * z], [pk + 3 * z, ty + 6 * z], [pk + z, ty + 9 * z], [pk - 2 * z, ty + 6 * z]], 'white');
    else poly([[pk - 2, ty + 3], [pk, ty], [pk + 3, ty + 4], [pk, ty + 3]], hi);
    e(6, B - 1, 5, 2.2, 'dgreen'); e(W - 8, B - 1, 6, 2.2, 'dgreen'); e(9, B - 2, 2.5, 1.5, 'green2'); r(W * 0.6, B - 3, 3, 2, lit); r(W * 0.6 + 1, B - 3, 1.5, 1, hi); // podnóże
  }, { S });
}
export function shadowSprite(S = 1) {
  return make('shadow', 26, 8, pt => { pt.e(13, 4, 12, 3.5, 'black'); const q = 1 / S; for (let y = 0; y < 8 * S; y++) for (let x = (y % 2); x < 26 * S; x += 2) pt.x.clearRect(x * q, y * q, q, q); }, { shade: false, outline: false, S, native: true });
}
// znacznik pola (dithering szachownicowy w kolorze palety)
export function tileMark(color, dense = true, S = 2) {
  const n = 31 * S, c = make('mark' + color + dense + S, n, n, pt => { // rysowane natywnie w pikselach wysokiej rozdzielczości
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (dense ? (x + y) % 2 === 0 : ((x + y) % 2 === 0 && (x >> 1) % 3 === 0 && (y >> 1) % 3 === 0) || x < S || y < S || x >= n - S || y >= n - S) pt.p(x, y, color);
  }, { shade: false, outline: false });
  c.S = S; return c;
}

// ---------- teren mapy: jedno płótno, gładkie przejścia + dithering ----------
function noise(seed) { let s = seed >>> 0; return () => ((s = Math.imul(s ^ s >>> 15, 2246822507) + 0x9E3779B9 | 0) >>> 0) / 4294967296; }
// podłoża: [kolor, jaśniejsza łata, ciemniejsza łata, odcień drzew, odcień gór]
const GROUND = {
  0: ['#6fae58', '#7bb964', '#64a34f', '#2c6b45', '#7d8794'], 5: ['#e2c890', '#ebd5a4', '#d7ba80', '#7f8a4a', '#b98d5f'],
  6: ['#dde7ee', '#eaf1f6', '#cddbe5', '#7fa3a8', '#a3b4c6'], 7: ['#b9a656', '#c5b366', '#ab984b', '#b4602c', '#8a7462'],
};
// podłoże każdego pola; las, góry, woda i drogi biorą je od najbliższego sąsiada
export function groundMap(tiles, MW, MH) {
  const g = new Int8Array(MW * MH).fill(-1), q = [];
  tiles.forEach((t, i) => { if (GROUND[t]) { g[i] = t; q.push(i); } });
  for (const i of q) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = i % MW + dx, y = ((i / MW) | 0) + dy, n = y * MW + x; if (x >= 0 && y >= 0 && x < MW && y < MH && g[n] < 0) { g[n] = g[i]; q.push(n); } }
  return g.map(v => Math.max(0, v));
}
// drzewa i góry na mapie: przygaszone odcieniem krainy, bo to tło, a nie cel wyprawy
export function landDeco(t, v, S, g) {
  v >>>= 0; // skrót pola po przesunięciu bywa ujemny
  const key = ['land', t, v % 24, g, S].join(':');
  if (cache.has(key)) return cache.get(key);
  const src = t === 'prop' ? propSprite(v % 2 ? 1 : 7, S) : decoSprite(t, t === 3 ? v : [0, 1, 3, 4, 6, 7][v % 6], S), c = canvas(src.width, src.height, true), x = c.getContext('2d');
  x.drawImage(src, 0, 0); x.globalCompositeOperation = 'source-atop'; x.globalAlpha = t === 'prop' ? 0.35 : 0.5; x.fillStyle = GROUND[g][t === 'prop' ? 0 : t === 3 ? 3 : 4]; x.fillRect(0, 0, c.width, c.height);
  c.S = S; return keep(cache, key, c);
}
// jasna obwódka wokół tego, z czym można coś zrobić; kolor mówi, co to jest
const rims = new WeakMap();
export function rimmed(img, color) {
  const m = rims.get(img) || rims.set(img, new Map()).get(img); if (m.has(color)) return m.get(color);
  const S = img.S || 1, w = Math.max(1, Math.round(S * 1.2)), c = canvas(img.width + 2 * w, img.height + 2 * w, true), x = c.getContext('2d');
  for (let k = 0; k < 16; k++) x.drawImage(img, w + Math.round(Math.cos(k * Math.PI / 8) * w), w + Math.round(Math.sin(k * Math.PI / 8) * w));
  x.globalCompositeOperation = 'source-in'; x.fillStyle = color; x.fillRect(0, 0, c.width, c.height); x.globalCompositeOperation = 'source-over'; x.drawImage(img, w, w);
  c.S = S; c.rim = w / S; return keep(m, color, c);
}
export function renderTerrain(tiles, MW, MH, seed = 1, S = 2) {
  const W = MW * TS, H = MH * TS, c = canvas(W * S, H * S), x = c.getContext('2d'), rnd = noise(seed);
  c.S = S; x.scale(S, S);
  const tile = (i) => tiles[i];
  // podłoża krain: spokojne, jasne kolory bez ditheringu, żeby obiekty odcinały się od tła
  const base = groundMap(tiles, MW, MH);
  x.fillStyle = GROUND[0][0]; x.fillRect(0, 0, W, H);
  // filtr rozmycia liczy się przy każdym rysowaniu osobno — kształty jednego koloru idą jedną ścieżką (start gry: z ~20 s do ułamka sekundy)
  for (const g of [7, 5, 6]) { x.filter = `blur(${4 * S}px)`; x.fillStyle = GROUND[g][0]; const pth = new Path2D(); for (let i = 0; i < MW * MH; i++) if (base[i] === g) pth.rect(i % MW * TS - 2, ((i / MW) | 0) * TS - 2, TS + 4, TS + 4); x.fill(pth); }
  x.filter = `blur(${10 * S}px)`; // łagodne łaty światła i cienia
  for (const g of [0, 5, 6, 7]) for (const k of [1, 2]) { const pth = new Path2D(); for (let i = 0; i < MW * MH; i++) if (base[i] === g && rnd() < 0.22) { const X = (i % MW + rnd()) * TS, Y = (((i / MW) | 0) + rnd()) * TS, R = 10 + rnd() * 16; pth.moveTo(X + R, Y); pth.arc(X, Y, R, 0, 7); } x.fillStyle = GROUND[g][k]; x.fill(pth); }
  // piasek, potem woda z piaszczystym brzegiem, droga
  const layer = (type, color, grow, blur) => {
    x.filter = `blur(${blur * S}px)`; x.fillStyle = color; const pth = new Path2D();
    const jr = noise(seed + type * 101); // woda: zlepek kół o losowym promieniu — brzeg nieregularny zamiast kratki
    for (let i = 0; i < MW * MH; i++) if (tile(i) === type) { const tx = i % MW, ty = (i / MW) | 0;
      if (type !== 2) { pth.rect(tx * TS - grow, ty * TS - grow, TS + 2 * grow, TS + 2 * grow); continue; }
      for (let k = 0; k < 3; k++) { const X = tx * TS + 16 + (k ? jr() * 16 - 8 : 0), Y = ty * TS + 16 + (k ? jr() * 16 - 8 : 0), R = Math.max(2, (k ? 9 : 19) + grow + jr() * 3); pth.moveTo(X + R, Y); pth.arc(X, Y, R, 0, 7); } }
    x.fill(pth);
  };
  x.globalAlpha = 0.72; layer(3, '#1f4a35', 2, 7); layer(4, '#55586a', 2, 7); x.globalAlpha = 1; // cień pod lasem i górami: od razu widać, gdzie się nie wejdzie
  layer(2, '#d8bd86', 5, 5);
  layer(2, '#4fa3d1', 0, 4); // płycizna, zaokrąglone rogi
  layer(2, '#2a6fa8', -5, 9);
  layer(2, '#16508a', -10, 12); // głębia
  x.filter = 'none';
  // drogi: linie między sąsiednimi polami drogi
  x.lineCap = 'round'; x.strokeStyle = '#6f4c33'; x.lineWidth = 19; x.filter = `blur(${1 * S}px)`;
  const road = new Path2D(), knots = new Path2D(), inner = new Path2D();
  for (let i = 0; i < MW * MH; i++) if (tile(i) === 1) {
    const tx = i % MW, ty = (i / MW) | 0;
    for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) { const nx = tx + dx, ny = ty + dy; if (nx < MW && ny >= 0 && ny < MH && tiles[ny * MW + nx] === 1 && !(dx && dy && (tiles[ty * MW + nx] === 1 || tiles[ny * MW + tx] === 1))) { road.moveTo(tx * TS + 16, ty * TS + 16); road.lineTo(nx * TS + 16, ny * TS + 16); if (dx + dy === 1 && dx * dy === 0) { inner.moveTo(tx * TS + 16, ty * TS + 16); inner.lineTo(nx * TS + 16, ny * TS + 16); } } }
    knots.moveTo(tx * TS + 24, ty * TS + 16); knots.arc(tx * TS + 16, ty * TS + 16, 8, 0, 7);
  }
  x.stroke(road); x.strokeStyle = x.fillStyle = '#b98d62'; x.lineWidth = 15; x.stroke(road); x.fill(knots); // jasna droga z ciemną krawędzią
  x.strokeStyle = '#cba47a'; x.lineWidth = 5; x.stroke(inner);
  x.filter = 'none';
  // faktura: drobny szum jasności
  const img = x.getImageData(0, 0, W * S, H * S), d = img.data;
  for (let i = 0; i < d.length; i += 4) { const n = (rnd() - 0.5) * 7; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
  x.putImageData(img, 0, 0);
  { // piana przy brzegu: piksele wody stykające się z lądem (pierścień 1 pełny, pierścień 2 w szachownicę)
    const im = x.getImageData(0, 0, W * S, H * S), q = im.data, WW = W * S, HH = H * S, wet = new Uint8Array(WW * HH);
    for (let i = 0; i < WW * HH; i++) wet[i] = q[i * 4 + 2] > q[i * 4] + 40; // gładki obraz przed kwantyzacją: niebieskie = woda (na lądzie nic nie jest niebieskie)
    const fw = hex2rgb(P.white), fc = hex2rgb(P.cyan), R = Math.max(1, S);
    for (let y = 0; y < HH; y++) for (let X = 0; X < WW; X++) {
      const i = y * WW + X; if (!wet[i]) continue;
      let d = 9; for (let dy = -2 * R; dy <= 2 * R && d > 1; dy++) for (let dx = -2 * R; dx <= 2 * R; dx++) { const yy = y + dy, xx = X + dx; if (yy < 0 || xx < 0 || yy >= HH || xx >= WW || wet[yy * WW + xx]) continue; d = Math.min(d, Math.max(Math.abs(dx), Math.abs(dy))); }
      if (d <= R) q.set(fw, i * 4); else if (d <= 2 * R && (X + y) % 2 === 0) q.set(fc, i * 4);
    }
    x.putImageData(im, 0, 0);
  }
  // drobne detale: kępki trawy i fale
  for (let i = 0; i < MW * MH; i++) {
    const tx = i % MW, ty = (i / MW) | 0, t = tile(i);
    for (let k = 0; k < 3; k++) {
      const px = tx * TS + Math.floor(rnd() * 28) + 2, py = ty * TS + Math.floor(rnd() * 28) + 2;
      if (t === 0 && k === 0 && rnd() < 0.4) { x.globalAlpha = 0.5; tuft(x, px, py, S, rnd); x.globalAlpha = 1; }
      if (t === 2 && rnd() < 0.5 && [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([dx, dy]) => tile((ty + dy) * MW + tx + dx) === 2)) { // zmarszczki z dala od brzegu
        x.fillStyle = PAL.blue; x.fillRect(px, py, 2, 1); x.fillRect(px + 2, py - 1, 3, 1); x.fillRect(px + 5, py, 2, 1); x.fillStyle = PAL.cyan; x.fillRect(px + 2, py - 1, 1.5, 1); }
    }
  }
  return c;
}
// ---------- heksy pola bitwy (spiczaste, rzędy co 27 px, nieparzyste przesunięte o pół) ----------
export const HEX = { w: 32, ry: 27, hw: 16, hh: 18 };
export const hexCenter = (x, y) => [x * HEX.w + HEX.hw + (y & 1) * HEX.hw, y * HEX.ry + HEX.hh];
const hexNorm = (dx, dy) => Math.max(Math.abs(dx) / HEX.hw, (Math.abs(dy) + Math.abs(dx) * 9 / 16) / HEX.hh); // ≤1 wewnątrz heksu
// heks pod punktem (współrzędne pola): {x, y, n} — n to „odległość” od środka (1 = krawędź)
export function hexAt(px, py) {
  let best = null; const r0 = Math.round((py - HEX.hh) / HEX.ry);
  for (let y = r0 - 1; y <= r0 + 1; y++) { const c0 = Math.round((px - HEX.hw - (y & 1) * HEX.hw) / HEX.w); for (let x = c0 - 1; x <= c0 + 1; x++) { const [cx, cy] = hexCenter(x, y), n = hexNorm(px - cx, py - cy); if (!best || n < best.n) best = { x, y, n }; } }
  return best;
}
// znacznik heksu (dithering w kolorze palety), kotwica: lewy górny róg prostokąta 32×36 wokół heksu
export function hexMark(color, dense = true, S = 2) {
  const W = 32 * S, H = 36 * S, c = make('hmark' + color + dense + S, W, H, pt => {
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const n = hexNorm((x + 0.5) / S - 16, (y + 0.5) / S - 18), edge = n > 1 - 2.2 / 16;
      if (n <= 1 - 0.8 / 16 && (dense ? (x + y) % 2 === 0 : edge || ((x + y) % 2 === 0 && (x >> 1) % 3 === 0 && (y >> 1) % 3 === 0))) pt.p(x, y, color);
    }
  }, { shade: false, outline: false });
  c.S = S; return c;
}
// kępka trawy w pikselach wysokiej rozdzielczości
function tuft(x, px, py, S, rnd) {
  const q = 1 / S;
  x.fillStyle = PAL.dgreen; x.fillRect(px, py, q, 3 * q); x.fillRect(px + 2 * q, py - q, q, 4 * q); x.fillRect(px + 4 * q, py + q, q, 2 * q);
  x.fillStyle = PAL.green; x.fillRect(px + q, py - q, q, 3 * q); x.fillRect(px + 3 * q, py, q, 2 * q);
  if (rnd() < 0.08) { x.fillStyle = rnd() < 0.5 ? PAL.yellow : PAL.white; x.fillRect(px + q, py - 3 * q, 2 * q, 2 * q); }
}
// tło pola bitwy: spokojna trawa (jednostki mają być czytelne), siatka pól
// motywy pól bitwy zależne od terenu mapy: [góra, dół, łaty, siatka, kępki]
// [góra, dół, ciemne łaty, siatka, kępki, jasne łaty, scenografia za polem: drzewa / góry]
const FIELD = {
  grass: ['#5aa84a', '#468f47', '#3d8546', 'dgreen', 1, '#6cbb52', 'trees'], forest: ['#3e7a3a', '#2e5f33', '#264f2c', 'dgreen', 1, '#4f8e42', 'forest'], sand: ['#d9b57a', '#c49a62', '#b98c58', 'brown', 0.3, '#e8c88e', 'dunes'],
  road: ['#5aa84a', '#468f47', '#3d8546', 'dgreen', 1, '#6cbb52', 'trees'], water: ['#be8a5a', '#a8744a', '#9a6a44', 'dbrown', 0, '#c99a68', null], snow: ['#dde7ee', '#c3d2de', '#b4c5d3', 'gray', 0.2, '#eef4f8', 'mountains'], steppe: ['#b9a656', '#a08d45', '#94813d', 'dbrown', 0.4, '#c9b86c', 'trees'], rocky: ['#7a8a6a', '#5f6e56', '#4f5c48', 'dgray', 0.4, '#8c9c7a', 'mountains'], town: ['#8b9bb4', '#6f7f99', '#5a6988', 'dgray', 0, '#9aaac2', null],
};
export function renderField(cols, rows, seed = 1, S = 2, top = 0, side = 0, theme = 'grass') {
  const W = (cols + 0.5) * TS + 2 * side, H = (rows - 1) * HEX.ry + 2 * HEX.hh + top, c = canvas(W * S, H * S), x = c.getContext('2d'), rnd = noise(seed), F = FIELD[theme] || FIELD.grass;
  c.S = S; x.scale(S, S);
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, F[0]); g.addColorStop(1, F[1]);
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.filter = `blur(${12 * S}px)`;
  for (let i = 0; i < 24; i++) { x.fillStyle = i % 2 ? F[2] : F[5]; x.globalAlpha = (i % 2 ? 1 : 0.4) * (theme === 'town' ? 0.35 : 1); x.beginPath(); x.ellipse(rnd() * W, rnd() * H, 14 + rnd() * 26, 9 + rnd() * 14, rnd() * 3, 0, 7); x.fill(); } x.globalAlpha = 1; // łagodne łaty światła i cienia
  if (F[4] >= 1) { x.globalAlpha = 0.45; x.fillStyle = '#8a6a48'; for (let i = 0; i < 4; i++) { x.beginPath(); x.ellipse(rnd() * W, top + rnd() * (H - top), 10 + rnd() * 16, 5 + rnd() * 6, 0, 0, 7); x.fill(); } x.globalAlpha = 1; } // wydeptana ziemia
  x.filter = 'none';
  if (theme === 'road') { x.fillStyle = '#9a7a55'; x.fillRect(0, top + H * 0.42, W, 34); x.fillStyle = '#b8936a'; x.fillRect(0, top + H * 0.42 + 12, W, 10); }
  if (theme === 'water') { // pokłady dwóch łodzi z deskami, woda za burtą (górny pas i boki)
    for (let yy = top + 4, k = 0; yy < H; yy += 11, k++) { if (k % 2) { x.fillStyle = '#ffffff14'; x.fillRect(0, yy + 1, W, 10); } x.fillStyle = '#3e2731'; x.fillRect(0, yy, W, 1); } // deski na zmianę jaśniejsze
    for (let i = 0; i < 40; i++) { x.fillRect(Math.floor(rnd() * W), top + Math.floor(rnd() * (H - top) / 11) * 11 + 4, 1, 11); }
    x.fillStyle = '#28597a'; x.fillRect(0, 0, W, top + 3); x.fillRect(0, 0, side + 3, H); x.fillRect(W - side - 3, 0, side + 3, H);
    x.fillStyle = '#4a3020'; x.fillRect(W / 2 - 1, top, 3, H); x.fillRect(0, top, W, 3); x.fillRect(side, top, 3, H); x.fillRect(W - side - 3, top, 3, H); // burty i styk pokładów
  }

  { // winieta: brzegi pola ciemniejsze, środek w świetle
    const v = x.createRadialGradient(W / 2, H * 0.55, W * 0.3, W / 2, H * 0.55, W * 0.75); v.addColorStop(0, '#00000000'); v.addColorStop(1, '#0a0a1a4c');
    x.fillStyle = v; x.fillRect(0, 0, W, H);
  }
  quantize(x, W * S, H * S); // z ditheringiem: łaty i winieta przechodzą płynnie zamiast plakatowych plam
  for (let i = 0; i < 70 * F[4]; i++) tuft(x, Math.floor(rnd() * W), Math.floor(rnd() * H), S, rnd);
  if (theme === 'sand') for (let i = 0; i < 40; i++) { x.fillStyle = rnd() < 0.5 ? PAL.tan : PAL.brown; x.fillRect(Math.floor(rnd() * W), Math.floor(rnd() * H), 1, 1 / S); }
  if (theme === 'town') for (let yy = top, k = 0; yy < H; yy += 6, k++) for (let xx = (k % 2) * 5 - 5; xx < W; xx += 10) { // kocie łby: szczelina, jasny wierzch kamienia
    x.fillStyle = PAL.dgray; x.fillRect(xx, yy + 5, 10, 1); x.fillRect(xx + 9, yy, 1, 6); if ((xx / 10 + k) & 1) { x.fillStyle = PAL.lgray; x.fillRect(xx + 2, yy + 1, 4, 1); } }
  if (theme === 'water') { // fale za burtą, piana przy kadłubie, gwoździe w deskach, reling
    for (let i = 0; i < 26; i++) { const px = Math.floor(rnd() * W), py = Math.floor(rnd() * (top - 6)) + 1; x.fillStyle = PAL.blue; x.fillRect(px, py, 3, 1); x.fillRect(px + 3, py - 1, 3, 1); x.fillStyle = PAL.cyan; x.fillRect(px + 3, py - 1, 1, 1); }
    for (let px = 0; px < W; px += 2) { x.fillStyle = (px / 2) % 3 ? PAL.cyan : PAL.white; x.fillRect(px, top - 1 - ((px >> 3) % 2), 2, 1); }
    x.fillStyle = PAL.ddbrown; for (let yy = top + 4; yy < H; yy += 11) for (let px = 6 + (yy % 22 ? 8 : 0); px < W; px += 16) { x.fillRect(px, yy + 2, 1, 1); x.fillRect(px, yy + 8, 1, 1); }
    for (let px = 2; px < W; px += 14) { x.fillStyle = PAL.dbrown; x.fillRect(px, top - 6, 2, 8); x.fillStyle = PAL.brown; x.fillRect(px, top - 6, 1, 8); }
    x.fillStyle = PAL.brown; x.fillRect(0, top - 7, W, 2); x.fillStyle = PAL.tan; x.fillRect(0, top - 7, W, 1);
  }
  if (theme !== 'water' && theme !== 'town') for (let i = 0; i < 30; i++) { const px = Math.floor(rnd() * W), py = top + Math.floor(rnd() * (H - top)); x.fillStyle = PAL.dgray; x.fillRect(px, py + 1, 3, 1); x.fillStyle = PAL.gray; x.fillRect(px, py, 2, 1); } // kamyki
  // siatka heksów: kropkowana krawędź w palecie, wyraźna, ale nie krzykliwa
  const q = 1 / S; x.fillStyle = PAL[F[3]];
  for (let iy = 0; iy < H * S; iy++) for (let ix = (iy & 1); ix < W * S; ix += 2) {
    const h = hexAt((ix + 0.5) / S - side, (iy + 0.5) / S - top);
    if (h.x >= 0 && h.y >= 0 && h.x < cols && h.y < rows && h.n > 1 - 1.3 / 16) x.fillRect(ix * q, iy * q, q, q);
  }
  // scenografia za polem (górny margines): ściana lasu, pasmo gór albo wydmy; dalsze rzędy niżej przykrywają wyższe
  const sc = F[6], put = [];
  if (sc === 'trees' || sc === 'forest') for (let row = 0; row < (sc === 'forest' ? 2 : 1); row++) for (let px = -10 + row * 7; px < W; px += sc === 'forest' ? 11 : 13 + rnd() * 16) put.push([decoSprite(3, Math.floor(rnd() * 1e6), S), px + rnd() * 4, top - 30 - row * 9 + rnd() * 5]);
  if (sc === 'mountains' || sc === 'dunes') for (let px = -20; px < W; px += 34 + rnd() * 10) put.push([decoSprite(4, sc === 'dunes' ? [2, 5][Math.floor(rnd() * 2)] : [0, 1, 3, 4, 6, 7][Math.floor(rnd() * 6)], S), px, top - 40 + rnd() * 6]);
  x.setTransform(1, 0, 0, 1, 0, 0); x.scale(S, S); x.imageSmoothingEnabled = false;
  if (theme === 'town') for (let px = -4; px < W; ) { // panorama bloków nad placem
    const w = 18 + Math.floor(rnd() * 16), h = 16 + Math.floor(rnd() * 14), y0 = top - h + 2, c = rnd() < 0.5 ? PAL.slate : PAL.dgray;
    x.fillStyle = PAL.black; x.fillRect(px - 1, y0 - 1, w + 2, h + 1); x.fillStyle = c; x.fillRect(px, y0, w, h); x.fillStyle = PAL.gray; x.fillRect(px, y0, w, 1);
    for (let wy = y0 + 3; wy < top - 2; wy += 4) for (let wx = px + 2; wx < px + w - 2; wx += 4) { x.fillStyle = rnd() < 0.35 ? PAL.yellow : PAL.navy; x.fillRect(wx, wy, 2, 2); }
    px += w + 2 + Math.floor(rnd() * 4);
  }
  put.sort((a, b) => a[2] - b[2]).forEach(([img, px, py]) => blit(x, img, px, py));
  return c;
}

// ---------- efekty bitwy ----------
// biała sylwetka (błysk trafienia)
export function hitSprite(u, flip, S = 1) {
  const key = 'hit' + u.id + flip + S;
  if (!cache.has(key)) {
    const src = unitSprite(u, flip, S), c = canvas(src.width, src.height, true), x = c.getContext('2d'); c.S = S;
    x.drawImage(src, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = P.white; x.fillRect(0, 0, c.width, c.height);
    keep(cache, key, c);
  }
  return cache.get(key);
}
// zwłoki: sprite położony na boku i przyciemniony rampą palety
export function corpseSprite(u, flip, S = 1) {
  const key = 'corpse' + u.id + flip + S;
  if (!cache.has(key)) {
    const src = unitSprite(u, flip, S), W = src.width, H = src.height, c = canvas(W, H, true), x = c.getContext('2d'); c.S = S;
    if (u.spr.k === 'h') { x.translate(W / 2, H / 2 + 6 * S); x.rotate(flip ? Math.PI / 2 : -Math.PI / 2); x.scale(0.8, 0.8); x.drawImage(src, -W / 2, -H / 2); }
    else { x.translate(0, H * 0.4); x.scale(1, 0.6); x.drawImage(src, 0, 0); } // wrak / zwierzę: spłaszczone
    const img = x.getImageData(0, 0, W, H), d = img.data;
    for (let i = 0; i < d.length; i += 4) if (d[i + 3]) {
      const k = IDX.get((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]) ?? nearest(d[i], d[i + 1], d[i + 2]);
      const [rr, gg, bb] = RGB[DARK[DARK[k]]]; d[i] = rr; d[i + 1] = gg; d[i + 2] = bb; d[i + 3] = 255;
    }
    x.setTransform(1, 0, 0, 1, 0, 0); x.putImageData(img, 0, 0);
    keep(cache, key, c);
  }
  return cache.get(key);
}
// pocisk zależny od strzelca
const SHOT = {
  ubek: 'case', latte: 'cup', ochotnik: 'foam', dzialo: 'foam', ulotki: 'paper', korekt: 'pen', zielarka: 'bottle', ksiegowa: 'paper',
  armatka: 'water', tvrzep: 'bolt', platforma: 'note', wieza: 'wave', influ: 'star',
};
export function projectileSprite(uid, S = 2) {
  const kind = SHOT[uid] || 'stone';
  return make('pr' + kind, 12, 12, pt => {
    const { r, e, l, p, poly } = pt;
    switch (kind) {
      case 'case': r(1, 3, 9, 6, 'dbrown'); r(4, 1, 3, 2, 'ddbrown'); r(2, 6, 4, 1, 'white'); break;
      case 'cup': r(3, 2, 5, 8, 'white'); r(2, 1, 7, 2, 'dbrown'); e(5.5, 6, 1.5, 1.5, 'green2'); break;
      case 'foam': e(6, 6, 5, 4, 'white'); e(3, 4, 2.5, 2.5, 'lgray'); e(9, 8, 2, 2, 'white'); break;
      case 'paper': poly([[1, 3], [10, 1], [11, 8], [2, 10]], 'white'); r(3, 4, 5, 1, 'red'); r(3, 6, 6, 1, 'gray'); break;
      case 'pen': l(1, 10, 10, 1, 'red', 2); p(11, 0, 'black'); break;
      case 'bottle': r(4, 3, 4, 8, 'green2'); r(5, 0, 2, 3, 'amber'); p(5, 5, 'yellow'); break;
      case 'water': e(6, 6, 5, 4, 'cyan'); e(4, 5, 2, 1.5, 'white'); e(9, 8, 2, 2, 'blue'); break;
      case 'bolt': poly([[7, 0], [2, 7], [6, 7], [4, 12], [11, 4], [7, 4]], 'yellow'); break;
      case 'note': r(3, 2, 2, 7, 'black'); r(3, 2, 7, 2, 'black'); r(8, 2, 2, 6, 'black'); e(3, 9, 2.5, 2, 'fuchsia'); e(8, 8, 2.5, 2, 'fuchsia'); break;
      case 'wave': for (let i = 0; i < 3; i++) pt.ring(2, 6, 3 + i * 3, i % 2 ? 'red' : 'salmon'); break;
      case 'star': poly([[6, 0], [7.5, 4.5], [12, 5], [8.5, 8], [10, 12], [6, 9.5], [2, 12], [3.5, 8], [0, 5], [4.5, 4.5]], 'yellow'); p(6, 6, 'white'); break;
      default: e(6, 6, 3, 3, 'gray');
    }
  }, { S });
}
// ozdoby mapy (wtapiane w teren)
export function propSprite(kind, S = 2) {
  return make('prop' + kind, 32, 32, pt => {
    const { r, e, l, p, poly } = pt;
    switch (kind % 8) {
      case 0: e(16, 26, 8, 4, 'dgreen'); e(12, 22, 6, 5, 'green2'); e(20, 22, 6, 5, 'green2'); e(16, 19, 5, 4, 'green'); p(13, 20, 'red'); p(19, 19, 'red'); p(17, 23, 'red'); break; // krzak z owocami
      case 1: e(10, 26, 5, 3, 'gray'); e(9, 24, 3, 2, 'lgray'); e(21, 27, 4, 2.5, 'dgray'); e(19, 25, 2, 1.5, 'gray'); break; // kamienie
      case 2: r(12, 22, 8, 7, 'dbrown'); e(16, 22, 4, 1.5, 'tan'); pt.ring(16, 22, 2, 'brown'); r(19, 25, 4, 2, 'dbrown'); e(10, 28, 3, 1, 'dgreen'); break; // pień
      case 3: e(16, 22, 10, 8, 'amber'); e(16, 18, 7, 5, 'yellow'); for (let i = 0; i < 6; i++) l(8 + i * 3, 26, 9 + i * 3, 16, 'orange'); r(14, 10, 4, 3, 'yellow'); break; // stóg siana
      case 4: for (let x = 2; x < 31; x += 6) { r(x, 14, 2, 14, 'brown'); p(x, 13, 'tan'); } r(0, 17, 32, 2, 'tan'); r(0, 23, 32, 2, 'tan'); break; // płot
      case 5: r(4, 22, 24, 3, 'brown'); r(4, 18, 24, 2, 'brown'); r(6, 25, 2, 5, 'dgray'); r(24, 25, 2, 5, 'dgray'); r(5, 20, 1, 3, 'dgray'); r(26, 20, 1, 3, 'dgray'); break; // ławka
      case 6: r(14, 14, 2, 16, 'dgray'); r(17, 14, 2, 16, 'dgray'); r(2, 2, 28, 14, 'white'); r(3, 3, 26, 12, ['blue', 'red', 'green', 'orange'][kind % 4]); r(5, 5, 14, 2, 'white'); r(5, 9, 18, 1, 'white'); r(5, 11, 10, 1, 'white'); e(25, 8, 3, 3, 'yellow'); break; // billboard
      case 7: for (let i = 0; i < 5; i++) { const x = 6 + (i * 5) % 20, y = 16 + (i * 7) % 12; l(x, y + 6, x, y + 2, 'green2'); e(x, y, 2, 2, ['yellow', 'white', 'salmon', 'red', 'fuchsia'][i]); p(x, y, 'amber'); } break; // kwiaty
    }
  }, { S });
}
// scena miasta do ekranu miasta i odprawy: niebo, wzgórza, budynek, mieszkańcy
export function townScene(f, color, units = []) {
  const W = 200, H = 108, c = canvas(W, H), x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0f7fc8'); g.addColorStop(0.5, '#3cc4ee'); g.addColorStop(0.51, '#6cb85a'); g.addColorStop(1, '#3c8346');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.fillStyle = '#4f9a50'; x.beginPath(); x.ellipse(40, 66, 70, 16, 0, 0, 7); x.fill(); x.beginPath(); x.ellipse(170, 62, 60, 14, 0, 0, 7); x.fill();
  x.fillStyle = '#ffffff'; for (const [cx, cy, rr] of [[30, 14, 9], [42, 12, 11], [55, 15, 8], [140, 22, 8], [152, 19, 10]]) { x.beginPath(); x.arc(cx, cy, rr, 0, 7); x.fill(); }
  quantize(x, W, H);
  x.drawImage(townSprite(f, color), W / 2 - 33, 22);
  units.forEach((u, i) => { const ux = [12, 40, 140, 166][i % 4], uy = 64 + (i % 2) * 6; x.drawImage(shadowSprite(), ux + 3, uy + 26); x.drawImage(unitSprite(u, i >= 2), ux, uy); });
  return c;
}


// ---------- widok miasta (panorama jak w Heroes, 480×300) ----------
// materiały frakcji: ściana, wykończenie, dach, okna; archetyp nadaje bryłę
const STYLE = {
  prl: { wall: 'lgray', trim: 'gray', roof: 'dgray', win: 'slate' }, glass: { wall: 'blue', trim: 'dblue', roof: 'navy', win: 'cyan' },
  fire: { wall: 'rust', trim: 'dred', roof: 'dred', win: 'cyan' }, villa: { wall: 'sand', trim: 'white', roof: 'rust', win: 'navy' },
  tent: { wall: 'salmon', trim: 'fuchsia', roof: 'purple', win: 'black' }, dome: { wall: 'lgray', trim: 'white', roof: 'gray', win: 'cyan' },
  pavilion: { wall: 'lgray', trim: 'green2', roof: 'green2', win: 'cyan' },
};
// typ bryły każdego siedliska (poziomy 1–6)
const ARCH = {
  kod: ['tenement', 'warehouse', 'garage', 'pavilion', 'hangar', 'tower'],
  euro: ['cafe', 'kiosk', 'pavilion', 'tenement', 'barn', 'office'],
  front: ['tower', 'warehouse', 'studio', 'stable', 'hangar', 'garage'],
  pis: ['house', 'kiosk', 'tenement', 'garage', 'office', 'studio'],
  fem: ['tent', 'tenement', 'pavilion', 'house', 'container', 'stage'],
  folia: ['dome', 'house', 'stable', 'tower', 'tent', 'mast'],
  janusz: ['container', 'block', 'market', 'pavilion', 'garage', 'warehouse'],
};
const colName = c => nameOf(c) || 'red';
// pomocnicze elementy architektury
function kit(pt, M) {
  const { r, p } = pt;
  return {
    win: (x0, y0, cols, rows, dx, dy, w = 4, h = 5, seed = 0) => { for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const lit = (i * 7 + j * 5 + seed) % 6 === 0; r(x0 + i * dx, y0 + j * dy, w, h, lit ? 'yellow' : M.win); r(x0 + i * dx, y0 + j * dy, w, 1, M.trim); if (!lit) p(x0 + i * dx + 1, y0 + j * dy + 1, 'white'); } },
    door: (x, y, w = 8, h = 12) => { r(x, y, w, h, 'dbrown'); r(x + 1, y + 1, w - 2, h - 1, 'brown'); r(x + w / 2, y + 1, 1, h - 1, 'dbrown'); p(x + w - 3, y + h / 2, 'amber'); },
    sign: (x, y, w, h, c) => { r(x, y, w, h, 'white'); r(x + 1, y + 1, w - 2, h - 2, c); for (let i = x + 3; i < x + w - 3; i += 3) r(i, y + h / 2 - 0.5, 2, 1, 'white'); },
    shutter: (x, y, w, h) => { r(x, y, w, h, 'gray'); for (let yy = y + 1; yy < y + h; yy += 2) r(x, yy, w, 1, 'dgray'); r(x - 1, y - 2, w + 2, 2, M.trim); },
  };
}
function archDraw(pt, arch, M, acc, o = {}) {
  const { r, e, l, p, poly } = pt, K = kit(pt, M), G0 = 80; // linia gruntu
  switch (arch) {
    case 'block': r(20, 16, 56, 64, M.wall); for (let y = 24; y < 80; y += 8) r(20, y, 56, 1, M.trim); r(18, 13, 60, 4, M.roof); K.win(24, 19, 6, 7, 8, 8, 4, 4, 1); r(44, 66, 8, 14, 'dbrown'); r(20, 18, 56, 1, acc); r(30, 6, 2, 8, 'gray'); r(26, 6, 10, 1, 'gray'); e(64, 10, 5, 2.5, 'lgray'); break;
    case 'office': r(28, 6, 40, 74, M.win); for (let x = 30; x < 68; x += 5) r(x, 6, 1, 74, M.trim); for (let y = 9; y < 78; y += 6) r(28, y, 40, 1, 'white'); r(26, 3, 44, 4, M.roof); K.sign(32, 10, 32, 7, acc); r(40, 66, 16, 14, 'navy'); r(42, 68, 5, 12, 'cyan'); r(49, 68, 5, 12, 'cyan'); r(14, 50, 16, 30, M.wall); K.win(16, 54, 3, 3, 5, 8, 3, 4); break;
    case 'house': poly([[12, 46], [48, 18], [84, 46]], M.roof); for (let y = 26; y < 46; y += 4) l(48 - (y - 18) * 1.29, y, 48 + (y - 18) * 1.29, y, LIGHTN(M.roof)); r(18, 46, 60, 34, M.wall); r(62, 20, 6, 14, 'dred'); r(61, 18, 8, 2, 'dgray'); K.win(24, 52, 2, 1, 40, 0, 10, 10); K.door(43, 66, 10, 14); r(40, 62, 16, 3, M.trim); r(20, 76, 14, 4, 'green'); p(23, 75, 'red'); p(29, 75, 'yellow'); break;
    case 'tenement': r(16, 22, 64, 58, M.wall); r(14, 18, 68, 5, M.trim); for (let x = 18; x < 80; x += 8) r(x, 15, 4, 3, M.trim); K.win(22, 28, 6, 2, 9, 12, 5, 8, 2); for (let x = 22; x < 76; x += 9) e(x + 2.5, 28, 2.5, 2, M.trim);
      r(16, 54, 64, 2, M.trim); poly([[14, 58], [82, 58], [78, 64], [18, 64]], acc); for (let x = 18; x < 78; x += 6) r(x, 58, 3, 6, 'white'); r(20, 66, 18, 14, 'cyan'); r(58, 66, 18, 14, 'cyan'); K.door(43, 66, 10, 14); break;
    case 'garage': r(6, 44, 84, 36, M.wall); r(4, 40, 88, 5, M.roof); for (let i = 0; i < 3; i++) K.shutter(10 + i * 27, 56, 22, 24); K.sign(26, 46, 44, 8, acc); r(8, 80, 80, 0, M.trim); break;
    case 'hangar': e(48, 80, 42, 40, M.wall); for (let x = 10; x < 88; x += 6) l(x, 80, x + (48 - x) * 0.1, 80 - Math.sqrt(Math.max(0, 1 - ((x - 48) / 42) ** 2)) * 40, M.trim); r(30, 54, 36, 26, 'dgray'); for (let y = 56; y < 80; y += 3) r(30, y, 36, 1, 'gray'); K.sign(34, 46, 28, 6, acc); break;
    case 'tower': r(10, 44, 50, 36, M.wall); for (let y = 47; y < 80; y += 4) r(10, y, 50, 1, M.trim); poly([[6, 45], [35, 30], [64, 45]], M.roof); K.shutter(16, 58, 18, 22); K.shutter(38, 58, 18, 22);
      r(64, 12, 18, 68, M.wall); poly([[61, 13], [73, 0], [85, 13]], M.roof); r(68, 18, 10, 8, 'navy'); e(73, 22, 3, 3, 'amber'); K.win(68, 34, 2, 4, 6, 10, 3, 5); r(62, 30, 22, 2, M.trim); break;
    case 'kiosk': r(30, 50, 36, 30, M.wall); poly([[24, 51], [48, 38], [72, 51]], acc); r(34, 56, 28, 12, 'cyan'); r(35, 57, 6, 10, 'white'); r(42, 58, 7, 9, 'yellow'); r(51, 57, 9, 10, 'salmon'); r(30, 68, 36, 3, M.trim);
      r(70, 66, 10, 14, 'brown'); r(71, 64, 8, 3, 'dbrown'); r(14, 70, 12, 10, 'tan'); l(14, 70, 26, 80, 'brown'); r(16, 62, 8, 8, 'white'); r(17, 64, 6, 1, 'red'); break;
    case 'cafe': r(14, 44, 68, 36, M.wall); r(12, 40, 72, 5, M.roof); poly([[12, 46], [84, 46], [88, 56], [8, 56]], acc); for (let x = 10; x < 86; x += 8) poly([[x, 46], [x + 4, 46], [x + 4, 56], [x, 56]], 'white');
      r(20, 60, 20, 16, 'cyan'); K.door(56, 64, 10, 16); for (const tx of [26, 74]) { r(tx - 6, 74, 12, 2, 'white'); r(tx, 76, 1, 4, 'dgray'); r(tx - 8, 72, 3, 8, 'brown'); } r(70, 58, 1, 16, 'lgray'); poly([[62, 60], [71, 52], [80, 60]], acc); break;
    case 'studio': r(10, 48, 64, 32, M.wall); r(8, 44, 68, 5, M.roof); K.win(14, 54, 5, 1, 12, 0, 8, 6); r(40, 64, 16, 16, 'navy'); r(14, 66, 20, 3, 'red'); p(16, 67, 'white'); r(19, 67, 12, 1, 'white');
      e(30, 34, 12, 6, 'lgray'); e(30, 34, 9, 4, 'white'); l(30, 40, 30, 44, 'gray', 2); l(30, 34, 38, 28, 'dgray'); l(76, 80, 82, 6, 'gray', 2); l(88, 80, 82, 6, 'gray', 2); for (let y = 14; y < 80; y += 8) l(77, y, 87, y + 6, 'lgray'); e(82, 5, 2, 2, 'red'); break;
    case 'tent': poly([[6, 80], [48, 18], [90, 80]], M.wall); for (let i = -3; i <= 3; i++) poly([[48, 18], [48 + i * 13 - 3, 80], [48 + i * 13 + 3, 80]], i % 2 ? M.trim : acc); r(40, 58, 16, 22, 'black'); poly([[40, 58], [48, 46], [56, 58]], 'black');
      l(48, 18, 48, 6, 'brown'); poly([[49, 6], [60, 9], [49, 12]], acc); for (const fx of [10, 86]) { l(fx, 80, fx, 52, 'brown'); poly([[fx, 52], [fx + 7, 55], [fx, 58]], 'yellow'); } l(10, 54, 48, 22, 'lgray'); l(86, 54, 48, 22, 'lgray'); break;
    case 'dome': r(12, 56, 72, 24, M.wall); e(48, 56, 36, 30, M.wall); for (let i = 0; i < 40; i++) r(16 + (i * 29) % 64, 30 + (i * 17) % 46, 3, 1, i % 3 ? 'white' : 'gray'); r(40, 60, 16, 20, 'slate'); e(48, 60, 8, 5, 'slate');
      l(66, 32, 74, 10, 'gray', 2); l(68, 14, 80, 14, 'gray'); l(70, 20, 78, 20, 'gray'); e(30, 30, 7, 4, 'white'); e(48, 26, 3, 3, 'cyan'); break;
    case 'barn': r(14, 42, 52, 38, 'rust'); poly([[10, 44], [20, 26], [60, 26], [70, 44]], 'dred'); for (let x = 16; x < 66; x += 4) r(x, 44, 1, 36, 'dred'); r(30, 56, 20, 24, 'dbrown'); l(30, 56, 50, 80, 'white'); l(50, 56, 30, 80, 'white'); r(36, 32, 8, 7, 'white');
      r(72, 22, 16, 58, 'lgray'); e(80, 22, 8, 5, 'gray'); for (let y = 28; y < 80; y += 6) r(72, y, 16, 1, 'gray'); r(18, 74, 8, 6, 'yellow'); r(58, 72, 10, 8, 'amber'); r(54, 30, 10, 7, 'blue'); for (let i = 0; i < 5; i++) p(56 + i * 1.5, 33 + (i % 2), 'yellow'); break;
    case 'warehouse': r(6, 40, 84, 40, M.wall); for (let x = 6; x < 90; x += 3) r(x, 40, 1, 40, M.trim); poly([[4, 41], [48, 30], [92, 41]], M.roof); K.shutter(14, 56, 24, 24); K.shutter(58, 56, 24, 24); K.sign(32, 44, 32, 8, acc);
      r(42, 72, 12, 8, 'brown'); for (let x = 42; x < 54; x += 4) r(x, 72, 1, 8, 'dbrown'); r(43, 66, 10, 6, 'tan'); break;
    case 'stable': r(8, 46, 80, 34, 'brown'); for (let x = 8; x < 88; x += 3) r(x, 46, 1, 34, 'dbrown'); poly([[4, 47], [48, 28], [92, 47]], M.roof); for (let i = 0; i < 4; i++) { r(14 + i * 19, 58, 14, 22, 'ddbrown'); r(14 + i * 19, 58, 14, 8, 'dbrown'); e(21 + i * 19, 64, 3, 3, 'dbrown'); } r(42, 34, 12, 8, 'navy'); e(48, 38, 3, 3, acc); e(86, 76, 7, 5, 'amber'); e(86, 72, 5, 3, 'yellow'); break;
    case 'container': for (const [x, y, c] of [[8, 58, acc], [42, 58, 'blue'], [20, 36, 'orange'], [54, 36, 'green2']]) { r(x, y, 32, 22, c); for (let xx = x + 2; xx < x + 32; xx += 3) r(xx, y + 2, 1, 18, DARKN(c)); r(x, y, 32, 2, LIGHTN(c)); } r(62, 64, 10, 16, 'cyan'); r(10, 62, 12, 6, 'white'); r(11, 64, 10, 1, 'black'); break;
    case 'stage': r(6, 64, 84, 16, 'dgray'); r(6, 62, 84, 3, 'gray'); for (const x of [8, 84]) { r(x, 18, 4, 46, 'lgray'); for (let y = 20; y < 64; y += 6) l(x, y, x + 3, y + 5, 'gray'); } r(8, 16, 80, 4, 'lgray'); for (let x = 20; x < 80; x += 14) { r(x, 20, 4, 4, 'black'); p(x + 1, 23, 'yellow'); }
      r(14, 40, 12, 24, 'black'); e(20, 48, 3.5, 3.5, 'gray'); e(20, 58, 3, 3, 'gray'); r(70, 40, 12, 24, 'black'); e(76, 48, 3.5, 3.5, 'gray'); e(76, 58, 3, 3, 'gray'); r(32, 28, 32, 14, acc); r(35, 31, 26, 2, 'white'); r(35, 35, 20, 2, 'white'); break;
    case 'mast': r(18, 58, 30, 22, M.wall); r(16, 55, 34, 4, M.roof); K.door(28, 66); r(36, 62, 8, 6, 'cyan'); l(58, 80, 68, 6, 'gray', 2); l(78, 80, 68, 6, 'gray', 2); for (let y = 12; y < 80; y += 7) { const k = (y - 6) / 74; l(68 - 10 * k, y, 68 + 10 * k, y + 7, 'lgray'); l(68 + 10 * k, y, 68 - 10 * k, y + 7, 'lgray'); }
      r(58, 4, 20, 3, 'dgray'); r(56, 0, 4, 10, 'white'); r(76, 0, 4, 10, 'white'); e(68, 66, 12, 8, 'lgray'); for (let i = 0; i < 12; i++) p(58 + (i * 7) % 20, 60 + (i * 5) % 12, 'white'); break;
    case 'market': for (let i = 0; i < 3; i++) { const x = 6 + i * 30, c = [acc, 'blue', 'orange'][i]; r(x + 2, 52, 2, 28, 'gray'); r(x + 24, 52, 2, 28, 'gray'); poly([[x, 54], [x + 14, 44], [x + 28, 54]], c); for (let xx = x + 2; xx < x + 26; xx += 5) l(x + 14, 44, xx, 54, 'white'); r(x + 2, 66, 24, 6, 'brown'); for (let k = 0; k < 4; k++) e(x + 6 + k * 5, 65, 2, 1.5, ['red', 'green', 'yellow', 'salmon'][k]); r(x + 6, 58, 16, 4, 'white'); } break;
    case 'pavilion': r(10, 48, 76, 32, M.wall); r(8, 44, 80, 5, M.roof); for (let x = 8; x < 88; x += 4) r(x, 44, 1, 5, DARKN(M.roof)); K.sign(14, 50, 68, 8, acc); r(14, 62, 30, 14, 'cyan'); r(16, 64, 26, 3, 'white'); K.door(56, 64, 12, 16); r(72, 62, 10, 10, 'orange'); r(73, 64, 8, 2, 'white'); break;
  }
}
export function dwellingSprite(f, tier, S = 1, up = false) {
  return make('dw' + f.id + tier + (up ? 'u' : ''), 96, 84, pt => {
    const M = STYLE[f.town], acc = colName(f.color);
    pt.e(48, 81, 44, 3, 'dgreen');
    archDraw(pt, ARCH[f.id][tier - 1], M, acc);
    for (let i = 0; i < tier; i++) pt.r(4 + i * 4, 76, 3, 3, acc); // znaczek poziomu
    if (up) { pt.l(88, 80, 88, 50, 'gray'); pt.r(76, 50, 12, 9, 'yellow'); pt.r(77, 52, 2, 5, 'black'); pt.r(80, 52, 1, 1, 'black'); pt.r(82, 52, 3, 5, 'black'); pt.r(83, 53, 1, 3, 'yellow'); } // flaga „2.0”
  }, { S });
}
export function specialSprite(f, id, color, S = 1) {
  return make('sp' + f.id + id + color, 96, 84, pt => {
    const { r, e, l, p, poly } = pt, M = STYLE[f.town], acc = colName(f.color), K = kit(pt, M);
    e(48, 81, 44, 3, 'dgreen');
    switch (id) {
      case 'hall2': archDraw(pt, 'block', M, acc); l(50, 13, 50, 0, 'gray'); poly([[51, 0], [62, 3], [51, 6]], colName(color)); break;
      case 'hall3': archDraw(pt, 'office', M, acc); l(48, 3, 48, -10, 'gray'); poly([[49, 0], [60, 3], [49, 6]], colName(color)); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.28; p(48 + Math.cos(a) * 6, 13 + Math.sin(a) * 2, 'yellow'); } break;
      case 'tavern': // Bar Mleczny
        r(12, 40, 72, 40, M.wall); r(10, 36, 76, 5, M.roof); r(18, 26, 60, 10, acc); r(20, 28, 56, 6, 'white'); for (let x = 22; x < 74; x += 4) r(x, 30, 2, 2, acc);
        r(18, 46, 22, 18, M.win); r(56, 46, 22, 18, M.win); for (const x0 of [18, 56]) for (let x = x0; x < x0 + 22; x += 2) r(x, 46, 1, 4, x % 4 ? acc : 'white'); K.door(43, 62, 10, 18);
        r(84, 70, 10, 2, 'brown'); r(85, 72, 1, 8, 'brown'); r(92, 72, 1, 8, 'brown'); poly([[80, 62], [89, 54], [96, 62]], 'red'); l(89, 62, 89, 70, 'lgray'); e(4, 74, 4, 6, 'green2'); break;
      case 'bank': r(22, 36, 52, 44, 'amber'); r(18, 30, 60, 7, 'orange'); for (let x = 26; x < 72; x += 8) r(x, 37, 3, 43, 'yellow'); r(30, 44, 36, 16, 'cyan'); for (let x = 31; x < 66; x += 4) r(x, 44, 1, 16, 'dgray'); r(34, 62, 28, 6, 'green');
        for (let x = 36; x < 60; x += 6) r(x, 63, 3, 3, 'yellow'); K.door(43, 68, 10, 12); e(48, 20, 8, 7, 'yellow'); r(47, 15, 2, 10, 'green2'); r(44, 17, 8, 1, 'green2'); r(44, 22, 8, 1, 'green2'); break;
      case 'horde': r(4, 8, 46, 30, 'white'); r(6, 10, 42, 26, acc); r(10, 14, 26, 4, 'white'); r(10, 22, 34, 3, 'white'); r(10, 28, 20, 3, 'white'); r(25, 38, 3, 42, 'dgray');
        r(54, 46, 36, 34, 'lgray'); r(52, 42, 40, 5, acc); r(58, 52, 14, 12, 'cyan'); K.door(76, 62, 10, 18); poly([[62, 34], [74, 28], [74, 40]], 'white'); r(58, 35, 5, 3, 'red'); r(8, 72, 12, 8, 'tan'); r(10, 66, 8, 6, 'white'); break;
      case 'walls': case 'walls2': for (const x of [6, 70]) { r(x, 30, 20, 50, M.wall); r(x - 2, 24, 24, 7, M.roof); for (let k = 0; k < 4; k++) r(x - 2 + k * 6, 20, 4, 4, M.roof); r(x + 7, 42, 6, 10, 'black'); }
        r(26, 46, 44, 34, M.wall); for (let y = 50; y < 80; y += 5) r(26, y, 44, 1, M.trim); r(36, 56, 24, 24, 'dbrown'); for (let x = 39; x < 60; x += 5) r(x, 56, 2, 24, 'ddbrown'); poly([[86, 24], [86, 10], [96, 13], [86, 17]], acc);
        if (id === 'walls2') { r(0, 76, 96, 6, 'dblue'); for (let x = 2; x < 96; x += 7) r(x, 78, 3, 1, 'cyan'); r(36, 74, 24, 4, 'brown'); for (const x of [0, 84]) { r(x, 12, 12, 64, M.wall); r(x - 1, 8, 14, 5, M.roof); r(x + 4, 24, 4, 6, 'black'); } } break;
    }
  }, { S });
}
// Sztab Wyborczy (gildia magów): smukła wieża, rośnie z poziomem — anteny, talerze, maszt na szczycie
export function guildSprite(f, level, S = 1) {
  return make('gd' + f.id + level, 44, 120, pt => {
    const { r, e, l, p, poly } = pt, M = STYLE[f.town], acc = colName(f.color), top = 120 - (52 + level * 20);
    pt.e(22, 117, 20, 3, 'dgreen');
    r(10, top, 24, 118 - top, M.wall); for (let y = top + 6; y < 116; y += 8) { r(13, y, 5, 4, (y / 8 | 0) % 3 ? M.win : 'yellow'); r(26, y, 5, 4, (y / 8 | 0) % 4 ? M.win : 'yellow'); }
    r(8, top - 3, 28, 4, M.roof); r(17, 104, 10, 14, 'dbrown'); r(6, 92, 32, 7, 'white'); r(7, 93, 30, 5, acc); r(10, 95, 6, 1, 'white'); r(19, 95, 14, 1, 'white');
    l(22, top - 3, 22, top - 18, 'gray', 2); e(22, top - 19, 2, 2, 'red');
    if (level >= 2) { e(36, top + 14, 7, 4, 'lgray'); e(36, top + 14, 5, 3, 'white'); l(36, top + 14, 40, top + 10, 'dgray'); e(8, top + 30, 5, 3, 'lgray'); }
    if (level >= 3) { for (let y = top - 36; y < top - 18; y += 4) { l(18, y + 4, 26, y, 'lgray'); l(26, y + 4, 18, y, 'lgray'); } r(17, top - 40, 10, 4, 'dgray'); e(22, top - 42, 3, 3, 'yellow'); poly([[4, top + 2], [0, top - 6], [8, top - 2]], acc); poly([[40, top + 2], [44, top - 6], [36, top - 2]], acc); }
    for (let i = 0; i < level; i++) p(3 + i * 3, 114, acc);
  }, { S });
}
// Bazar: trzy stragany z parasolami
export function marketSprite(S = 1) {
  return make('mkt', 64, 48, pt => {
    const { r, e, l, poly } = pt;
    e(32, 45, 30, 3, 'dgreen');
    [['red', 6], ['blue', 26], ['orange', 46]].forEach(([c, x], i) => { l(x + 6, 46, x + 6, 18, 'gray'); poly([[x - 4, 22], [x + 6, 12 + i % 2 * 2], [x + 16, 22]], c); for (let k = x - 2; k < x + 15; k += 4) l(x + 6, 13, k, 22, 'white'); r(x - 2, 32, 16, 5, 'brown'); for (let k = 0; k < 4; k++) e(x + k * 4, 31, 1.6, 1.3, ['red', 'green', 'yellow', 'salmon'][(k + i) % 4]); });
    r(22, 38, 10, 8, 'tan'); l(22, 38, 32, 46, 'brown');
  }, { S });
}
// Warsztat Samochodowy (kuźnia): garaż z kluczem i oponami
export function smithSprite(S = 1) {
  return make('smith', 64, 48, pt => {
    const { r, e, l, poly } = pt;
    e(32, 45, 30, 3, 'dgreen'); r(6, 18, 48, 27, 'lgray'); r(4, 15, 52, 4, 'red'); for (let y = 24; y < 45; y += 2) r(12, y, 22, 1, y % 4 ? 'gray' : 'dgray'); r(12, 22, 22, 2, 'dgray');
    r(38, 24, 12, 10, 'cyan'); r(8, 6, 40, 9, 'white'); r(10, 8, 36, 5, 'navy'); l(14, 9, 20, 12, 'yellow', 2); l(24, 10, 42, 10, 'white');
    e(57, 41, 5, 5, 'black'); e(57, 41, 2, 2, 'gray'); e(57, 33, 5, 4, 'black'); e(57, 33, 2, 1.5, 'gray');
  }, { S });
}
export function plotSprite(S = 1) { // pusta działka: wytyczony trawnik z palikami, taśmą i tablicą — tło, nie atrakcja
  return make('plot3', 60, 34, pt => {
    const { r, e, l, poly } = pt;
    e(30, 24, 26, 7, 'green2'); e(24, 24, 7, 2.5, 'dbrown'); e(38, 26, 5, 2, 'dbrown'); e(24, 23.5, 5, 1.5, 'brown');
    const pegs = [[8, 22], [52, 22], [14, 29], [46, 29]];
    l(9, 20, 51, 20, 'orange'); l(9, 20, 15, 27, 'orange'); l(51, 20, 45, 27, 'orange'); l(15, 27, 45, 27, 'orange');
    for (const [x, y] of pegs) { r(x, y - 5, 2, 6, 'tan'); r(x, y - 5, 2, 1, 'white'); }
    r(29, 9, 2, 14, 'dbrown'); r(22, 1, 16, 10, 'white'); r(23, 2, 14, 2, 'red'); r(24, 6, 10, 1, 'gray'); r(24, 8, 12, 1, 'gray');
  }, { S });
}
// ---------- rekwizyty miast (40×40, stoją na dole w środku: x 20, y 38) ----------
export function townProp(kind, S = 2) {
  return make('tp' + kind, 40, 40, pt => {
    const { r, e, l, p, poly, ring } = pt;
    switch (kind) {
      // KOD / PRL
      case 'trzepak': l(6, 38, 6, 18, 'gray', 2); l(34, 38, 34, 18, 'gray', 2); l(6, 18, 34, 18, 'lgray', 2); l(6, 26, 34, 26, 'gray'); r(14, 18, 10, 12, 'red'); for (let x = 15; x < 24; x += 3) r(x, 19, 1, 10, 'dred'); break;
      case 'maluch': e(20, 30, 17, 7, 'red'); e(20, 22, 10, 7, 'red'); r(13, 18, 6, 5, 'cyan'); r(21, 18, 6, 5, 'cyan'); pt.wheel(10, 34, 3.5); pt.wheel(30, 34, 3.5); r(3, 28, 3, 2, 'yellow'); r(16, 27, 8, 1, 'dred'); break;
      case 'ruch': r(8, 16, 24, 22, 'blue'); poly([[5, 17], [20, 9], [35, 17]], 'red'); r(10, 20, 20, 9, 'cyan'); r(11, 21, 5, 7, 'white'); r(17, 22, 5, 6, 'yellow'); r(23, 21, 6, 7, 'salmon'); r(12, 11, 16, 4, 'white'); r(14, 12, 2, 2, 'red'); r(18, 12, 2, 2, 'red'); r(22, 12, 2, 2, 'red'); break;
      case 'latarnia': l(20, 38, 20, 6, 'dgray', 2); l(20, 6, 28, 6, 'dgray', 2); r(26, 6, 6, 3, 'gray'); r(27, 9, 4, 2, 'yellow'); e(29, 14, 4, 2, 'yellow'); break;
      case 'smietnik': r(12, 22, 16, 16, 'green2'); r(10, 20, 20, 3, 'dgreen'); for (let x = 14; x < 27; x += 4) r(x, 24, 1, 12, 'dgreen'); r(16, 16, 6, 4, 'white'); p(30, 34, 'tan'); break;
      // Euro
      case 'flagaue': l(12, 38, 12, 2, 'lgray', 2); r(13, 3, 20, 13, 'dblue'); for (let i = 0; i < 12; i++) { const a = i / 12 * 6.28; p(23 + Math.cos(a) * 4, 9.5 + Math.sin(a) * 4, 'yellow'); } break;
      case 'stojak': for (let i = 0; i < 4; i++) ring(8 + i * 8, 30, 5, 'lgray'); r(4, 35, 34, 2, 'gray'); pt.wheel(12, 32, 4, 'gray'); l(12, 32, 20, 26, 'green', 2); pt.wheel(26, 32, 4, 'gray'); l(20, 26, 26, 32, 'green', 2); break;
      case 'tablica': l(8, 38, 8, 14, 'gray', 2); l(32, 38, 32, 14, 'gray', 2); r(4, 6, 32, 16, 'white'); r(5, 7, 30, 6, 'dblue'); for (let i = 0; i < 6; i++) p(8 + i * 2, 9 + (i % 2), 'yellow'); r(6, 15, 20, 1, 'black'); r(6, 18, 26, 1, 'black'); break;
      case 'donica': r(10, 28, 20, 10, 'lgray'); r(9, 26, 22, 3, 'white'); e(20, 16, 10, 10, 'green'); e(20, 14, 7, 7, 'green2'); r(19, 22, 2, 5, 'dbrown'); break;
      case 'panel': poly([[4, 26], [30, 18], [36, 26], [10, 34]], 'dblue'); for (let i = 0; i < 4; i++) l(4 + i * 7, 26 - i * 2, 10 + i * 7, 34 - i * 2, 'cyan'); l(20, 30, 20, 38, 'gray', 2); break;
      // Front
      case 'hydrant': r(14, 16, 12, 22, 'red'); e(20, 16, 6, 4, 'red'); r(10, 22, 20, 4, 'dred'); r(18, 10, 4, 4, 'dred'); r(16, 30, 8, 2, 'dred'); break;
      case 'raca': l(20, 38, 20, 26, 'dbrown', 2); e(20, 24, 3, 3, 'yellow'); e(20, 23, 2, 2, 'white'); for (let i = 0; i < 6; i++) e(20 + (i % 2 ? 3 : -2) + i, 18 - i * 3, 4 + i, 3 + i * 0.6, i < 2 ? 'red' : i < 4 ? 'salmon' : 'lgray'); break;
      case 'barykada': for (let i = 0; i < 3; i++) { r(4 + i * 6, 30 - i * 6, 32 - i * 12, 6, i % 2 ? 'white' : 'red'); } l(6, 38, 6, 30, 'dgray', 2); l(34, 38, 34, 30, 'dgray', 2); r(16, 10, 8, 6, 'amber'); break;
      case 'baner': l(6, 38, 6, 4, 'dbrown', 2); l(34, 38, 34, 4, 'dbrown', 2); r(6, 6, 28, 18, 'white'); r(8, 8, 24, 4, 'red'); r(15, 14, 4, 8, 'red'); r(14, 13, 6, 2, 'dgray'); r(22, 16, 8, 2, 'black'); break;
      case 'waz': e(20, 30, 14, 8, 'dred'); ring(20, 30, 10, 'red'); ring(20, 30, 6, 'red'); e(20, 30, 3, 2, 'gray'); l(32, 33, 38, 37, 'red', 2); break;
      // Pis
      case 'krasnal': poly([[14, 16], [20, 2], [26, 16]], 'red'); e(20, 22, 6, 6, 'skin'); e(20, 27, 6, 5, 'white'); r(14, 28, 12, 10, 'blue'); r(13, 34, 14, 4, 'dbrown'); p(18, 21, 'black'); p(22, 21, 'black'); break;
      case 'kot': e(20, 32, 10, 6, 'orange'); e(28, 24, 6, 5, 'orange'); poly([[23, 21], [24, 15], [27, 20]], 'orange'); poly([[29, 20], [32, 15], [33, 21]], 'orange'); l(10, 32, 4, 22, 'orange', 2); p(27, 23, 'black'); p(31, 23, 'black'); for (let x = 14; x < 26; x += 4) r(x, 28, 2, 6, 'rust'); break;
      case 'maszt': l(20, 38, 20, 2, 'lgray', 2); r(21, 3, 16, 10, 'white'); r(21, 8, 16, 5, 'red'); e(20, 2, 2, 2, 'amber'); break;
      case 'zywoplot': r(2, 20, 36, 18, 'dgreen'); for (let x = 4; x < 38; x += 6) e(x, 21, 4, 4, 'green2'); r(2, 26, 36, 1, 'green'); break;
      case 'fontanna': e(20, 34, 16, 5, 'lgray'); e(20, 33, 13, 3.5, 'blue'); r(18, 18, 4, 14, 'lgray'); e(20, 18, 6, 2, 'lgray'); for (let i = 0; i < 6; i++) p(14 + i * 2.4, 14 + Math.abs(i - 2.5) * 2, 'cyan'); p(20, 12, 'white'); break;
      // Fem
      case 'girlanda': l(4, 38, 4, 6, 'dgray', 2); l(36, 38, 36, 6, 'dgray', 2); for (let i = 0; i <= 16; i++) { const x = 4 + i * 2, y = 6 + Math.sin(i / 16 * Math.PI) * 8; p(x, y, 'dgray'); if (i % 2) r(x - 0.5, y + 1, 2, 2, ['yellow', 'fuchsia', 'cyan', 'salmon'][i % 4]); } break;
      case 'transparenty': for (let i = 0; i < 3; i++) { const x = 6 + i * 11; l(x + 4, 38, x + 4, 14 - i * 3, 'brown'); r(x, 6 - i * 3, 9, 10, ['fuchsia', 'white', 'yellow'][i]); r(x + 1, 9 - i * 3, 7, 1, 'black'); r(x + 1, 12 - i * 3, 5, 1, 'black'); } break;
      case 'graffiti': r(2, 12, 36, 26, 'lgray'); for (let x = 2; x < 38; x += 6) r(x, 12, 1, 26, 'gray'); e(12, 22, 7, 5, 'fuchsia'); e(26, 26, 8, 5, 'cyan'); l(6, 32, 34, 18, 'yellow', 2); r(18, 16, 10, 3, 'purple'); break;
      case 'glosnik': r(10, 10, 20, 28, 'black'); e(20, 18, 6, 6, 'dgray'); e(20, 18, 3, 3, 'gray'); e(20, 31, 4, 4, 'dgray'); r(10, 10, 20, 2, 'dgray'); break;
      case 'foodtruck': r(2, 14, 34, 18, 'yellow'); r(30, 18, 8, 14, 'yellow'); r(32, 20, 5, 5, 'cyan'); r(6, 18, 18, 8, 'black'); r(7, 19, 16, 1, 'white'); r(4, 13, 22, 2, 'fuchsia'); pt.wheel(9, 33, 4); pt.wheel(30, 33, 4); r(8, 6, 16, 6, 'white'); r(9, 8, 14, 2, 'green'); break;
      // Folia
      case 'drzewofolia': r(18, 24, 4, 14, 'dbrown'); e(20, 16, 12, 11, 'lgray'); for (let i = 0; i < 14; i++) r(10 + (i * 7) % 20, 8 + (i * 5) % 16, 2, 1, i % 3 ? 'white' : 'gray'); break;
      case 'antena': e(18, 18, 12, 8, 'lgray'); e(18, 18, 9, 5, 'white'); l(18, 18, 26, 12, 'dgray'); e(26, 12, 2, 2, 'red'); l(18, 24, 18, 38, 'gray', 2); r(12, 36, 12, 2, 'dgray'); break;
      case 'znak5g': l(20, 38, 20, 18, 'gray', 2); poly([[20, 2], [36, 22], [4, 22]], 'yellow'); poly([[20, 5], [33, 20.5], [7, 20.5]], 'white'); r(13, 11, 14, 6, 'black'); r(14, 12, 3, 4, 'white'); r(18, 12, 4, 4, 'white'); l(6, 21, 34, 5, 'red', 2); break;
      case 'ul': r(10, 20, 20, 18, 'yellow'); r(8, 16, 24, 5, 'amber'); for (let y = 24; y < 38; y += 4) r(10, y, 20, 1, 'amber'); r(17, 30, 6, 3, 'dbrown'); p(32, 14, 'black'); p(6, 22, 'black'); break;
      case 'piramida': poly([[4, 38], [20, 6], [36, 38]], 'lgray'); poly([[20, 6], [36, 38], [24, 38]], 'gray'); for (let i = 0; i < 10; i++) r(10 + (i * 5) % 20, 20 + (i * 7) % 16, 2, 1, 'white'); e(20, 4, 3, 2, 'cyan'); break;
      // Januszex
      case 'wozek': r(8, 14, 24, 14, '#00000000'); l(8, 14, 32, 14, 'lgray'); for (let x = 9; x < 32; x += 3) l(x, 14, x + 1, 28, 'gray'); l(10, 28, 30, 28, 'lgray'); l(32, 14, 37, 8, 'gray', 2); pt.wheel(12, 33, 3); pt.wheel(28, 33, 3); r(12, 16, 8, 6, 'red'); r(21, 17, 6, 5, 'yellow'); break;
      case 'opony': for (let i = 0; i < 4; i++) { e(20, 34 - i * 6, 13, 4, 'black'); e(20, 33 - i * 6, 7, 2, 'dgray'); } break;
      case 'passat': e(20, 30, 19, 6, 'gray'); poly([[8, 26], [14, 18], [28, 18], [34, 26]], 'gray'); r(15, 19, 6, 6, 'cyan'); r(22, 19, 6, 6, 'cyan'); pt.wheel(10, 34, 4); pt.wheel(31, 34, 4); r(1, 29, 3, 2, 'white'); e(39, 32, 2, 1.5, 'lgray'); r(14, 28, 14, 3, 'white'); r(15, 29, 12, 1, 'red'); break;
      case 'parasol': l(20, 38, 20, 8, 'gray'); poly([[2, 14], [20, 4], [38, 14]], 'red'); for (let x = 5; x < 36; x += 6) l(20, 4, x, 14, 'white'); r(8, 26, 24, 4, 'brown'); for (let k = 0; k < 5; k++) e(11 + k * 4.5, 25, 2, 1.5, ['red', 'yellow', 'green', 'orange', 'salmon'][k]); break;
      case 'palety': for (let j = 0; j < 3; j++) { r(4, 32 - j * 7, 32, 2, 'tan'); r(4, 35 - j * 7, 32, 1, 'brown'); for (let x = 4; x < 36; x += 10) r(x, 33 - j * 7, 3, 3, 'brown'); } r(8, 6, 22, 10, 'tan'); l(8, 6, 30, 16, 'brown'); break;
      case 'dmuchaniec': poly([[16, 38], [24, 38], [22, 14], [18, 14]], 'red'); e(20, 10, 5, 6, 'red'); p(18, 9, 'white'); p(22, 9, 'white'); l(18, 18, 4, 8, 'red', 3); l(22, 18, 36, 22, 'red', 3); r(14, 36, 12, 2, 'black'); break;
      case 'sprzedam': l(12, 38, 12, 14, 'brown', 2); r(2, 6, 30, 14, 'white'); r(4, 9, 26, 2, 'red'); r(4, 14, 18, 1, 'black'); r(4, 16, 22, 1, 'black'); break;
    }
  }, { S });
}
// punkty orientacyjne w tle (80×110, stoją na linii horyzontu y = 108)
function landmark(f, S) {
  return make('lm' + f.id, 80, 110, pt => {
    const { r, e, l, p, poly } = pt;
    switch (f.id) {
      case 'kod': for (let y = 10; y < 108; y += 12) { const w = 10 + (y - 10) * 0.1; r(40 - w / 2, y, w, 12, (y / 12) % 2 < 1 ? 'red' : 'white'); } r(34, 6, 12, 4, 'dgray'); for (let i = 0; i < 4; i++) e(44 + i * 5, 2 - i * 2, 4 + i * 2, 3 + i, 'lgray'); r(4, 70, 22, 38, 'gray'); r(6, 74, 18, 8, 'red'); r(8, 76, 14, 4, 'white'); break; // komin elektrociepłowni + neon
      case 'euro': for (const [x, h] of [[14, 70], [40, 96], [66, 60]]) { l(x, 108, x, 108 - h, 'white', 2); e(x, 108 - h, 2, 2, 'lgray'); for (let k = 0; k < 3; k++) { const a = k * 2.09 + x; l(x, 108 - h, x + Math.cos(a) * 16, 108 - h + Math.sin(a) * 16, 'white', 2); } } break; // wiatraki
      case 'front': r(30, 20, 20, 88, 'rust'); for (let y = 22; y < 108; y += 4) r(30, y, 20, 1, 'dred'); r(26, 14, 28, 8, 'dred'); poly([[24, 15], [40, 0], [56, 15]], 'dred'); e(40, 8, 3, 3, 'red'); r(34, 26, 12, 10, 'navy'); e(40, 31, 3, 3, 'amber'); for (let i = 0; i < 5; i++) e(8 + i * 3, 60 - i * 10, 5 + i, 4 + i, i < 2 ? 'dgray' : 'gray'); break; // wieża z syreną + dym
      case 'pis': l(40, 108, 40, 4, 'lgray', 2); for (let y = 14; y < 108; y += 10) { const w = (y - 4) / 104 * 16; l(40 - w, y, 40 + w, y + 10, 'gray'); l(40 + w, y, 40 - w, y + 10, 'gray'); } e(40, 3, 3, 3, 'red'); r(18, 84, 44, 24, 'lgray'); r(16, 80, 48, 5, 'white'); e(40, 70, 9, 8, 'orange'); poly([[33, 66], [34, 58], [38, 64]], 'orange'); poly([[42, 64], [46, 58], [47, 66]], 'orange'); break; // maszt TV + pomnik kota
      case 'fem': { const cx = 40, cy = 48; for (let i = 0; i < 16; i++) { const a = i / 16 * 6.28; l(cx, cy, cx + Math.cos(a) * 36, cy + Math.sin(a) * 36, 'purple'); p(cx + Math.cos(a) * 36, cy + Math.sin(a) * 36, ['yellow', 'fuchsia', 'cyan'][i % 3]); r(cx + Math.cos(a) * 36 - 2, cy + Math.sin(a) * 36 + 1, 5, 4, ['fuchsia', 'cyan', 'yellow', 'salmon'][i % 4]); } pt.ring(cx, cy, 36, 'fuchsia'); l(cx, cy, cx - 18, 108, 'purple', 2); l(cx, cy, cx + 18, 108, 'purple', 2); e(cx, cy, 4, 4, 'yellow'); break; } // diabelski młyn
      case 'folia': e(40, 30, 30, 9, 'lgray'); e(40, 26, 14, 9, 'cyan'); e(40, 30, 30, 3, 'gray'); for (let i = 0; i < 6; i++) e(16 + i * 10, 32, 2, 1.5, ['yellow', 'red', 'green'][i % 3]); poly([[28, 36], [52, 36], [70, 108], [10, 108]], '#d1fff280'); break; // UFO z promieniem
      case 'janusz': l(20, 108, 20, 40, 'gray', 3); l(60, 108, 60, 40, 'gray', 3); r(2, 4, 76, 40, 'white'); r(4, 6, 72, 36, 'red'); r(8, 10, 64, 14, 'yellow'); r(12, 13, 10, 8, 'red'); r(26, 13, 10, 8, 'red'); r(40, 13, 8, 8, 'red'); r(52, 13, 14, 8, 'red'); r(10, 28, 40, 4, 'white'); r(10, 34, 28, 3, 'white'); e(64, 33, 7, 6, 'yellow'); break; // billboard PROMOCJA
    }
  }, { S });
}
// motywy miast: niebo, panorama, grunt, nawierzchnia, rekwizyty
const THEME = {
  kod: { sky: ['#5a6988', '#c0cbdc'], clouds: ['#8b9bb4', 14], far: '#8b9bb4', near: '#5a6988', sky2: 'blocks', ground: ['#5d8a4a', '#3e6a40'], pave: '#9aa6b8', pattern: 'slabs', props: ['trzepak', 'maluch', 'ruch', 'latarnia', 'smietnik', 'latarnia'] },
  euro: { sky: ['#1e7bd6', '#a6e8f7'], sun: '#fee761', clouds: ['#ffffff', 5], far: '#73b6e6', near: '#3d8bd0', sky2: 'glass', ground: ['#76d05a', '#4cae46'], pave: '#ead4aa', pattern: 'slabs', props: ['flagaue', 'stojak', 'tablica', 'donica', 'panel', 'donica'] },
  front: { sky: ['#3e2731', '#f77622'], sun: '#feae34', clouds: ['#5a4a52', 9], far: '#733e39', near: '#4a2a2a', sky2: 'chimneys', ground: ['#4f7a3a', '#2f5a30'], pave: '#6d5a58', pattern: 'cobble', props: ['hydrant', 'raca', 'barykada', 'baner', 'waz', 'raca'] },
  pis: { sky: ['#e86a2a', '#fee761'], sun: '#fff1b0', clouds: ['#f6b48a', 4], far: '#4a7a3a', near: '#2f5a30', sky2: 'villas', ground: ['#63c74d', '#3e8948'], pave: '#e4a672', pattern: 'gravel', props: ['krasnal', 'kot', 'maszt', 'zywoplot', 'fontanna', 'kot'] },
  fem: { sky: ['#120e1c', '#68386c'], moon: 1, stars: 60, clouds: ['#3b2a4a', 4], far: '#3b2a4a', near: '#25182e', sky2: 'tents', ground: ['#3e6a48', '#24462e'], pave: '#4a4a62', pattern: 'lanes', props: ['girlanda', 'transparenty', 'graffiti', 'glosnik', 'foodtruck', 'girlanda'] },
  folia: { sky: ['#0f2a2a', '#4f8a5a'], moon: 1, stars: 25, trails: 1, clouds: ['#5a7a6a', 3], far: '#1e3e36', near: '#12261f', sky2: 'masts', ground: ['#3a5a3a', '#26402c'], pave: '#a8b4c0', pattern: 'foil', props: ['drzewofolia', 'antena', 'znak5g', 'ul', 'piramida', 'drzewofolia'] },
  janusz: { sky: ['#f0c060', '#fff4c0'], sun: '#ffffff', clouds: ['#f8e0a0', 2], far: '#a89a8a', near: '#7a6a5e', sky2: 'halls', ground: ['#b8a45a', '#8a7a40'], pave: '#5a6070', pattern: 'parking', props: ['wozek', 'opony', 'passat', 'parasol', 'palety', 'dmuchaniec', 'sprzedam'] },
};
const TW = 480, TH = 344, HZ = 128; // HZ: linia horyzontu
// układy budynków: x środka, y dołu; pr — miejsca na rekwizyty, lm — x punktu orientacyjnego
const L_A = { slots: { hall2: [150, 150], hall3: [330, 150], hall: [240, 160], d5: [58, 172], d6: [422, 172], d3: [92, 222], horde: [184, 216], tavern: [300, 218], d4: [392, 222], d1: [64, 282], d2: [166, 286], bank: [318, 286] }, extra: { guild: [104, 136], market: [424, 290], smith: [36, 240] }, pr: [[18, 236], [462, 240], [240, 240], [250, 196], [460, 296], [404, 268]], lm: 60 };
const L_C = { slots: { hall: [100, 166], hall2: [222, 144], hall3: [334, 144], d6: [432, 170], d5: [62, 228], horde: [172, 214], tavern: [290, 220], d4: [404, 228], d1: [110, 288], d3: [232, 292], d2: [350, 288], bank: [452, 292] }, extra: { guild: [162, 134], market: [231, 252], smith: [162, 252] }, pr: [[20, 280], [466, 236], [162, 252], [350, 250], [30, 180], [282, 176]], lm: 280 };
const L_D = { slots: { d5: [70, 162], hall: [200, 164], hall2: [320, 146], d6: [430, 166], d3: [110, 222], tavern: [226, 226], horde: [336, 216], d4: [440, 228], d1: [56, 288], bank: [170, 292], d2: [298, 288], hall3: [414, 294] }, extra: { guild: [134, 136], market: [234, 292], smith: [268, 252] }, pr: [[16, 228], [466, 280], [268, 252], [380, 256], [130, 258], [262, 180]], lm: 400 };
const L_E = { slots: { hall2: [80, 148], d6: [190, 150], hall: [320, 164], hall3: [436, 150], d4: [64, 224], d5: [174, 218], horde: [290, 216], tavern: [402, 222], d1: [72, 290], d2: [192, 292], d3: [312, 290], bank: [426, 292] }, extra: { guild: [135, 136], market: [252, 292], smith: [236, 248] }, pr: [[16, 262], [470, 252], [236, 248], [126, 184], [356, 250], [460, 196]], lm: 130 };
const mirror = L => ({ slots: Object.fromEntries(Object.entries(L.slots).map(([k, [x, y]]) => [k, [TW - x, y]])), extra: Object.fromEntries(Object.entries(L.extra).map(([k, [x, y]]) => [k, [TW - x, y]])), pr: L.pr.map(([x, y]) => [TW - x, y]), lm: TW - L.lm });
const LAYOUT = { kod: L_A, euro: L_C, front: mirror(L_A), pis: mirror(L_D), fem: L_D, folia: mirror(L_C), janusz: L_E };
const TS2 = 2; // rozdzielczość widoku miasta (×2)

const bgCache = new Map();
function townBackground(f) {
  if (bgCache.has(f.id)) return bgCache.get(f.id);
  const th = THEME[f.id], L = LAYOUT[f.id], S = TS2, c = canvas(TW * S, TH * S), x = c.getContext('2d'), rnd = noise(f.id.length * 977 + f.id.charCodeAt(0));
  x.scale(S, S);
  // niebo
  let g = x.createLinearGradient(0, 0, 0, HZ); g.addColorStop(0, th.sky[0]); g.addColorStop(1, th.sky[1]); x.fillStyle = g; x.fillRect(0, 0, TW, HZ + 4);
  if (th.sun) { const sx = 60 + rnd() * 360, sy = f.id === 'pis' ? HZ - 26 : 30 + rnd() * 20, rr = f.id === 'pis' ? 30 : 16; x.fillStyle = th.sun + '55'; x.beginPath(); x.arc(sx, sy, rr * 1.8, 0, 7); x.fill(); x.fillStyle = th.sun; x.beginPath(); x.arc(sx, sy, rr, 0, 7); x.fill(); }
  if (th.moon) { x.fillStyle = '#ead4aa'; x.beginPath(); x.arc(400, 34, 13, 0, 7); x.fill(); x.fillStyle = th.sky[0]; x.beginPath(); x.arc(394, 30, 12, 0, 7); x.fill(); }
  x.fillStyle = th.clouds[0];
  for (let i = 0; i < th.clouds[1]; i++) { const cx = rnd() * TW, cy = 10 + rnd() * (f.id === 'kod' ? 60 : 44); for (let k = 0; k < 5; k++) { x.beginPath(); x.ellipse(cx + k * 9, cy + (k % 2) * 3, 10 + rnd() * 8, 5 + rnd() * 4, 0, 0, 7); x.fill(); } }
  if (f.id === 'front') for (let i = 0; i < 4; i++) { let sx = 40 + i * 120 + rnd() * 30, sy = HZ - 30; x.fillStyle = i % 2 ? '#4a3a42' : '#5a4a52'; for (let k = 0; k < 9; k++) { x.beginPath(); x.arc(sx, sy, 5 + k * 2, 0, 7); x.fill(); sx += 4 + k; sy -= 8; } }
  // panorama: dalsza i bliższa warstwa
  const skyline = (col, base, hMin, hMax, near) => {
    x.fillStyle = col;
    for (let X = -10; X < TW;) {
      const w = 14 + rnd() * 34, h = hMin + rnd() * (hMax - hMin);
      switch (th.sky2) {
        case 'blocks': x.fillRect(X, base - h, w + 8, h + 6); if (near) { x.fillRect(X + w / 2, base - h - 8, 1.5, 8); } X += w + 10; break;
        case 'glass': x.fillRect(X, base - h * 1.3, w, h * 1.3 + 6); if (rnd() < 0.4) { x.beginPath(); x.moveTo(X, base - h * 1.3); x.lineTo(X + w / 2, base - h * 1.3 - 14); x.lineTo(X + w, base - h * 1.3); x.fill(); } X += w + 6; break;
        case 'chimneys': x.fillRect(X, base - h * 0.6, w + 10, h * 0.6 + 6); if (rnd() < 0.6) x.fillRect(X + w / 2, base - h * 1.3, 6, h); X += w + 14; break;
        case 'villas': x.beginPath(); x.moveTo(X, base - h * 0.5); x.lineTo(X + w / 2 + 6, base - h * 0.5 - 14); x.lineTo(X + w + 12, base - h * 0.5); x.lineTo(X + w + 12, base + 6); x.lineTo(X, base + 6); x.fill(); if (rnd() < 0.7) { x.beginPath(); x.ellipse(X + w + 20, base - h * 0.6, 5, h * 0.6, 0, 0, 7); x.fill(); } X += w + 26; break;
        case 'tents': x.beginPath(); x.moveTo(X, base + 6); x.lineTo(X + w / 2 + 8, base - h * 0.8); x.lineTo(X + w + 16, base + 6); x.fill(); X += w + 4; break;
        case 'masts': x.beginPath(); x.moveTo(X, base + 6); for (let k = 0; k <= 6; k++) x.lineTo(X + k * (w + 10) / 6, base - h * 0.5 - (k % 2) * 10 * rnd()); x.lineTo(X + w + 10, base + 6); x.fill(); if (rnd() < 0.35) { x.fillRect(X + w / 2, base - h * 1.4, 2, h * 1.4); x.fillRect(X + w / 2 - 6, base - h * 1.4 + 4, 14, 2); } X += w + 6; break;
        case 'halls': x.beginPath(); x.moveTo(X, base + 6); x.lineTo(X, base - h * 0.5); x.quadraticCurveTo(X + (w + 30) / 2, base - h * 0.5 - 16, X + w + 30, base - h * 0.5); x.lineTo(X + w + 30, base + 6); x.fill(); if (rnd() < 0.3) { x.fillRect(X + 10, base - h * 1.2, 2, h); x.fillRect(X + 4, base - h * 1.2, 14, 2); } X += w + 36; break;
      }
    }
  };
  skyline(th.far, HZ - 4, 24, 60, false);
  skyline(th.near, HZ + 2, 14, 40, true);
  // grunt
  g = x.createLinearGradient(0, HZ, 0, TH); g.addColorStop(0, th.ground[1]); g.addColorStop(0.3, th.ground[0]); g.addColorStop(1, th.ground[1]); x.fillStyle = g; x.fillRect(0, HZ, TW, TH - HZ);
  // ulice: główna od ratusza do bramy, odnogi do każdej działki
  const [hx, hy] = L.slots.hall;
  x.strokeStyle = th.pave; x.fillStyle = th.pave; x.lineCap = 'round'; x.lineJoin = 'round';
  x.lineWidth = 30; x.beginPath(); x.moveTo(hx, hy - 4); x.bezierCurveTo(hx, hy + 60, 240, TH - 60, 240, TH + 20); x.stroke();
  x.beginPath(); x.ellipse(hx, hy + 2, 62, 16, 0, 0, 7); x.fill();
  x.lineWidth = 14;
  for (const [id, [sx, sy]] of Object.entries(L.slots)) { if (id === 'hall') continue; const t = Math.min(1, Math.max(0, (sy - hy) / (TH - hy))), mx = hx + (240 - hx) * t; x.beginPath(); x.moveTo(sx, sy - 2); x.lineTo(mx, sy + 6); x.stroke(); x.beginPath(); x.ellipse(sx, sy - 2, 40, 9, 0, 0, 7); x.fill(); }
  x.lineCap = 'butt';
  const img = x.getImageData(0, 0, TW * S, TH * S), d = img.data;
  for (let i = 0; i < d.length; i += 4) { const n = (rnd() - 0.5) * 10; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
  x.putImageData(img, 0, 0); quantize(x, TW * S, TH * S);
  // detale w kolorach palety (piksele wysokiej rozdzielczości)
  const q = 1 / S, onPave = (X, Y) => { const i = (Math.floor(Y * S) * TW * S + Math.floor(X * S)) * 4, pv = hex2rgb(PALETTE[nearest(...hex2rgb(th.pave))]); return Math.abs(d[i] - pv[0]) + Math.abs(d[i + 1] - pv[1]) + Math.abs(d[i + 2] - pv[2]) < 40; };
  const id2 = x.getImageData(0, 0, TW * S, TH * S); d.set(id2.data);
  if (th.stars) for (let i = 0; i < th.stars; i++) { x.fillStyle = rnd() < 0.8 ? P.white : P.yellow; x.fillRect(Math.floor(rnd() * TW), Math.floor(rnd() * (HZ - 40)), q * (rnd() < 0.2 ? 2 : 1), q * (rnd() < 0.2 ? 2 : 1)); }
  if (th.trails) { x.fillStyle = P.white; for (let k = 0; k < 4; k++) { const y0 = 10 + rnd() * 60, sl = (rnd() - 0.5) * 0.4; for (let X = 0; X < TW; X += q) if ((X * S) % 7 < 5) x.fillRect(X, y0 + X * sl, q, q); } }
  // okna w panoramie
  if (['blocks', 'glass', 'halls', 'chimneys'].includes(th.sky2)) for (let i = 0; i < 160; i++) { const X = rnd() * TW, Y = HZ - 6 - rnd() * 60; const k = (Math.floor(Y * S) * TW * S + Math.floor(X * S)) * 4; if (hex2rgb(th.near).every((v, j) => Math.abs(d[k + j] - hex2rgb(PALETTE[nearest(...hex2rgb(th.near))])[j]) < 30) || hex2rgb(th.far).every((v, j) => Math.abs(d[k + j] - hex2rgb(PALETTE[nearest(...hex2rgb(th.far))])[j]) < 30)) { x.fillStyle = rnd() < 0.5 ? P.yellow : (th.sky2 === 'glass' ? P.cyan : P.amber); x.fillRect(X, Y, 1.5, 1.5); } }
  // nawierzchnia
  for (let Y = HZ + 6; Y < TH; Y += 1) for (let X = 0; X < TW; X += 1) {
    if (!onPave(X + 0.25, Y + 0.25)) { if (rnd() < 0.012) { x.fillStyle = P.dgreen; x.fillRect(X, Y, q, 3 * q); x.fillRect(X + 2 * q, Y - q, q, 4 * q); x.fillStyle = P.green; x.fillRect(X + q, Y - q, q, 3 * q); } continue; }
    switch (th.pattern) {
      case 'slabs': if (Y % 8 === 0 || X % 12 === (Y >> 3) % 2 * 6) { x.fillStyle = P.gray; x.fillRect(X, Y, 1, q); } break;
      case 'cobble': if ((X + (Y >> 2) * 2) % 5 === 0 && Y % 4 !== 0) { x.fillStyle = P.dgray; x.fillRect(X, Y, q, 1); } else if (Y % 4 === 0) { x.fillStyle = P.dgray; x.fillRect(X, Y, 1, q); } break;
      case 'gravel': if (rnd() < 0.12) { x.fillStyle = rnd() < 0.5 ? P.tan : P.brown; x.fillRect(X, Y, q, q); } break;
      case 'lanes': if (rnd() < 0.04) { x.fillStyle = P.dgray; x.fillRect(X, Y, q, q); } break;
      case 'foil': if (rnd() < 0.08) { x.fillStyle = rnd() < 0.6 ? P.white : P.gray; x.fillRect(X, Y, 2 * q, q); } break;
      case 'parking': if ((X % 18 === 0 && Y % 30 < 14) || rnd() < 0.02) { x.fillStyle = X % 18 === 0 ? P.white : P.dgray; x.fillRect(X, Y, X % 18 === 0 ? q * 2 : q, 1); } break;
    }
  }
  if (th.pattern === 'lanes') { x.fillStyle = P.fuchsia; for (let Y = TH; Y > hy; Y -= 1) { const t = (TH - Y) / (TH - hy), X = 240 + (hx - 240) * t * t; if (Y % 6 < 4) x.fillRect(X - 9, Y, 2 * q, 1); x.fillStyle = Y % 12 < 6 ? P.cyan : P.yellow; if (Y % 6 < 4) x.fillRect(X + 8, Y, 2 * q, 1); x.fillStyle = P.fuchsia; } }
  if (f.id === 'folia') { x.fillStyle = P.tan; const cx = L.pr[2][0], cy = L.pr[2][1] - 6; for (let a = 0; a < 6.28; a += 0.02) for (const rr of [14, 9, 4]) x.fillRect(cx + Math.cos(a) * rr * 1.6, cy + Math.sin(a) * rr * 0.5, q, q); } // krąg w zbożu
  // punkt orientacyjny i rekwizyty
  x.imageSmoothingEnabled = false;
  const lm = landmark(f, S); blit(x, lm, L.lm - 40, HZ - 104);
  L.pr.forEach(([px, py], i) => { const kind = th.props[i % th.props.length], sp = townProp(kind, S); blit(x, shadowSprite(S), px - 13, py - 5); blit(x, sp, px - 20, py - 38); });
  keep(bgCache, f.id, c);
  return c;
}
export function townView(f, town, color) {
  const S = TS2, L = LAYOUT[f.id], c = canvas(TW * S, TH * S), x = c.getContext('2d'), regions = [];
  x.imageSmoothingEnabled = false; x.scale(S, S);
  x.drawImage(townBackground(f), 0, 0, TW, TH);
  const order = [...Object.entries(L.slots), ...Object.entries(L.extra)].sort((a, b) => a[1][1] - b[1][1]);
  for (const [id, [sx, sy]] of order) {
    if (id === 'guild') {
      const lv = town.built.guild3 ? 3 : town.built.guild2 ? 2 : town.built.guild1 ? 1 : 0;
      if (lv) { blit(x, guildSprite(f, lv, S), sx - 22, sy - 120); regions.push({ id: 'guild' + lv, x: sx - 20, y: sy - 120, w: 40, h: 120, built: true }); }
      else { blit(x, plotSprite(S), sx - 30, sy - 34); regions.push({ id: 'guild1', x: sx - 30, y: sy - 36, w: 60, h: 36, built: false }); }
      continue;
    }
    if (id === 'smith') {
      if (town.built.smith) { blit(x, smithSprite(S), sx - 32, sy - 48); regions.push({ id: 'smith', x: sx - 30, y: sy - 46, w: 60, h: 46, built: true }); }
      else { blit(x, plotSprite(S), sx - 30, sy - 34); regions.push({ id: 'smith', x: sx - 30, y: sy - 36, w: 60, h: 36, built: false }); }
      continue;
    }
    if (id === 'market') {
      if (town.built.market) { blit(x, marketSprite(S), sx - 32, sy - 48); regions.push({ id: 'market', x: sx - 30, y: sy - 46, w: 60, h: 46, built: true }); }
      else { blit(x, plotSprite(S), sx - 30, sy - 34); regions.push({ id: 'market', x: sx - 30, y: sy - 36, w: 60, h: 36, built: false }); }
      continue;
    }
    if (id === 'hall') { const sp = hallSprite(f, color, S); blit(x, sp, sx - 48, sy - 96); regions.push({ id: 'hall', x: sx - 48, y: sy - 96, w: 96, h: 96 }); continue; }
    if (town.built[id]) {
      const tier = id[0] === 'd' ? +id[1] : 0, sp = tier ? dwellingSprite(f, tier, S, !!town.built['u' + tier]) : specialSprite(f, id, color, S);
      blit(x, sp, sx - 48, sy - 84);
      if (tier) { blit(x, shadowSprite(S), sx + 22, sy - 8); blit(x, unitSprite(town.built['u' + tier] ? UNITS[f.units[tier - 1].id + '_p'] : f.units[tier - 1], false, S), sx + 20, sy - 34); }
      regions.push({ id, x: sx - 46, y: sy - 84, w: 92, h: 84, built: true });
    } else {
      blit(x, plotSprite(S), sx - 30, sy - 34);
      regions.push({ id, x: sx - 32, y: sy - 36, w: 64, h: 36, built: false });
    }
  }
  if (town.built.walls) {
    for (let X = 0; X < TW; X += 32) { const gate = X >= 192 && X < 288, w = wallSprite(f.wall, gate ? 'gate' : 0, S); x.drawImage(w, 0, 0, 34 * S, 24 * S, X, TH - 24, 34, 24); }
    if (town.built.walls2) { x.fillStyle = P.dblue; x.fillRect(0, TH - 4, 192, 4); x.fillRect(288, TH - 4, TW - 288, 4); x.fillStyle = P.cyan; for (let X = 3; X < TW; X += 9) if (X < 190 || X > 290) x.fillRect(X, TH - 3, 3, 1); }
    regions.push({ id: 'walls2', x: 0, y: TH - 24, w: TW, h: 24, built: !!town.built.walls2 }); // po murach: fosa i baszty
  } else {
    x.fillStyle = P.dbrown; for (let X = 4; X < TW; X += 20) { if (X > 196 && X < 284) continue; x.fillRect(X, TH - 12, 2, 10); } x.fillRect(0, TH - 9, 196, 1); x.fillRect(284, TH - 9, TW - 284, 1);
    regions.push({ id: 'walls', x: 0, y: TH - 16, w: TW, h: 16, built: false });
  }
  blit(x, castleSprite(f, color, S), 240 - 61, TH - 73); regions.push({ id: 'castle', x: 182, y: TH - 70, w: 116, h: 71, built: true }); // zamek nad bramą: werbunek wszystkich jednostek
  regions.sort((a, b) => (b.y + b.h) - (a.y + a.h));
  const [hx, hy] = L.slots.hall, night = !!THEME[f.id].stars || !!THEME[f.id].moon;
  return { canvas: c, regions, W: TW, H: TH, HZ, night, street: [[hx, hy + 6], [hx, hy + 60], [240, TH - 60], [240, TH + 20]], sky: THEME[f.id].clouds[0] }; // ulica i niebo: do ożywienia widoku
}

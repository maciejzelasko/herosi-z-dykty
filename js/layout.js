// Układ mapy przygody: 3×3 strefy rozdzielone górami i lasem, drogi między nimi, wąskie przejścia pod strażą.
// Czysty teren i miejsca (bez obiektów); obiekty stawia newGame w map.js.
const D8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]], D4 = D8.slice(0, 4);
const GRASS = 0, ROAD = 1, WATER = 2, FOREST = 3, ROCK = 4, SAND = 5, SNOW = 6, STEPPE = 7;
export const CORNERS = [0, 8, 2, 6]; // strefy startowe graczy: przeciwległe rogi najpierw
const PASS = new Set([GRASS, ROAD, SAND, SNOW, STEPPE]);

// losuje układ, aż strefy będą szczelne (przejście tylko przez straż), a po otwarciu przejść wszystkie połączone
export function makeLayout(W, H, nPlayers, r) {
  let L; for (let i = 0; i < 30; i++) { L = draw(W, H, nPlayers, r); if (L.sound) break; }
  return L;
}
function draw(W, H, nPlayers, r) {
  const T = new Uint8Array(W * H), at = (x, y) => y * W + x, inside = (x, y) => x > 0 && y > 0 && x < W - 1 && y < H - 1;
  const rnd = n => Math.floor(r() * n), shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const cx = [Math.round(W / 6), W >> 1, W - 1 - Math.round(W / 6)], cy = [Math.round(H / 6), H >> 1, H - 2 - Math.round(H / 6)];
  const hubs = Array.from({ length: 9 }, (_, i) => ({ x: cx[i % 3], y: cy[(i / 3) | 0] }));
  // granice stref: najbliższy środek, z falowaniem, żeby nie były proste
  const ph = Array.from({ length: 6 }, () => r() * 7), amp = Math.min(W, H) / 24;
  const Z = new Int8Array(W * H).fill(-1);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const wx = x + amp * (Math.sin(y / 2.6 + ph[0]) + Math.sin(y / 5 + ph[1]) + 0.5 * Math.sin(x / 1.7 + ph[2])), wy = y + amp * (Math.sin(x / 2.9 + ph[3]) + Math.sin(x / 5.5 + ph[4]) + 0.5 * Math.sin(y / 1.9 + ph[5]));
    let bd = Infinity; hubs.forEach((h, i) => { const d = ((wx - h.x) / W) ** 2 + ((wy - h.y) / H) ** 2; if (d < bd) { bd = d; Z[at(x, y)] = i; } });
  }
  hubs.forEach((h, z) => { for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) if (inside(h.x + x, h.y + y)) Z[at(h.x + x, h.y + y)] = z; }); // granica nie podchodzi pod miasto
  // miasta: gracze w rogach, neutralne na środku i przy dwóch krawędziach
  const starts = CORNERS.slice(0, nPlayers), neutral = [4, ...shuffle([1, 3, 5, 7]).slice(0, 2)], towns = new Set([...starts, ...neutral]);
  // każda kraina ma swoje podłoże, inne niż sąsiednie; stolice stoją na trawie, pustynie najwyżej dwie (kosztują ruch)
  const ground = Array(9).fill(GRASS), side = z => [z % 3 && z - 1, z % 3 < 2 && z + 1, z > 2 && z - 3, z < 6 && z + 3].filter(q => q !== false && (q || z === 1 || z === 3));
  for (const z of shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8].filter(z => !starts.includes(z)))) {
    const used = g => ground.filter(q => q === g).length, ok = shuffle([GRASS, SAND, SNOW, STEPPE]).filter(g => !side(z).some(q => (g !== GRASS || starts.includes(q)) && ground[q] === g) && (g !== SAND || used(SAND) < 2));
    ground[z] = ok.sort((a, b) => used(a) - used(b))[0] ?? GRASS;
  }
  const rocky = z => ground[z] === SAND || ground[z] === SNOW;
  const kind = {}, ridge = new Set();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = at(x, y), z = Z[i];
    if (!inside(x, y)) { T[i] = y === 0 || y === H - 1 ? ROCK : FOREST; continue; }
    const o = D8.map(([dx, dy]) => Z[at(x + dx, y + dy)]).find(q => q !== z);
    if (o === undefined) { T[i] = ground[z]; continue; }
    T[i] = kind[Math.min(z, o) * 9 + Math.max(z, o)] ??= r() < 0.55 ? ROCK : FOREST; ridge.add(i);
  }
  // jeziora z wyspą tam, gdzie stykają się cztery strefy
  const near = (x, y, d) => hubs.some(h => Math.max(Math.abs(h.x - x), Math.abs(h.y - y)) <= d), islands = [];
  for (const j of shuffle([0, 1, 2, 3]).slice(0, W * H < 1200 ? 1 : W * H < 2000 ? 2 : 3)) {
    const X = Math.round(W * (j % 2 ? 2 : 1) / 3), Y = Math.round(H * (j > 1 ? 2 : 1) / 3), R = W * H < 1200 ? 3 : W * H < 2000 ? 4 : 5, I = R > 4 ? 5 : 2;
    for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) if (x * x + y * y <= R * R + 1 + r() * 2 && inside(X + x, Y + y) && !near(X + x, Y + y, 2)) T[at(X + x, Y + y)] = WATER;
    // wyspa: co najmniej 3×3 pola, żeby dokoła nagrody było gdzie wysiąść z łodzi
    const isle = []; for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) if (x * x + y * y <= I) { T[at(X + x, Y + y)] = GRASS; isle.push(at(X + x, Y + y)); }
    islands.push({ x: X, y: Y, big: I > 2, isle });
  }
  const isle = new Set(islands.flatMap(q => q.isle));
  // miasto zajmuje pole bramy i trzy pola za nią; droga wychodzi zawsze w dół, spod bramy
  const wall = new Set();
  hubs.forEach((h, z) => {
    for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) if (inside(h.x + x, h.y + y)) T[at(h.x + x, h.y + y)] = ground[z];
    if (towns.has(z)) for (const [a, b] of [[0, 0], [-1, -1], [0, -1], [-1, 0], [1, 0], [1, -1]]) wall.add(at(h.x + a, h.y + b));
  });
  // miasto portowe: jezioro przed bramą, z boku, po stronie krawędzi mapy
  const ponds = [];
  if (W * H >= 1200) for (const z of neutral.slice(1)) if (r() < 0.6) {
    const h = hubs[z], s = z === 3 ? -1 : z === 5 ? 1 : r() < 0.5 ? -1 : 1, set = [];
    for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) { const X = h.x + s * 4 + x, Y = h.y + 3 + y, i = at(X, Y); if (x * x + y * y <= 10 && Y > h.y && inside(X, Y) && X !== h.x && Z[i] === z && !ridge.has(i)) set.push([i, T[i]]); }
    if (set.length >= 20) { set.forEach(([i]) => { T[i] = WATER; }); T[at(h.x + s, h.y + 1)] = WATER; set.push([at(h.x + s, h.y + 1), ground[z]]); ponds.push({ z, set }); }
  }
  // połączenia: pierścień ośmiu stref (każda ma dwa wyjścia, więc żadna nie jest ślepa) i 2–4 drogi do środka
  const links = [[0, 1], [1, 2], [2, 5], [5, 8], [7, 8], [6, 7], [3, 6], [0, 3], ...shuffle([[1, 4], [3, 4], [4, 5], [4, 7]]).slice(0, 2 + rnd(3))];
  const gate = z => at(hubs[z].x, hubs[z].y + 1), gates = [];
  const route = (a, b) => { // najtańsza droga: po istniejących drogach, omijając wodę i cudze strefy; grzbiet przecina raz
    const D = new Map([[gate(a), 0]]), P = new Map(), B = [[gate(a)]], done = new Set();
    for (let c = 0; c < B.length; c++) for (const i of B[c] || []) {
      if (done.has(i)) continue; done.add(i); if (i === gate(b)) { const p = [i]; let k = i; while (P.has(k)) p.unshift(k = P.get(k)); return p; }
      const x = i % W, y = (i / W) | 0;
      for (const [dx, dy] of D4) {
        const X = x + dx, Y = y + dy, n = at(X, Y); if (!inside(X, Y) || done.has(n) || wall.has(n) || isle.has(n) || T[n] === WATER || (Z[n] !== a && Z[n] !== b)) continue;
        const d = c + (T[n] === ROAD ? 1 : ridge.has(n) ? 12 : 3 + noise[n] + (X < 2 || Y < 2 || X > W - 3 || Y > H - 3 ? 4 : 0));
        if (d < (D.get(n) ?? Infinity)) { D.set(n, d); P.set(n, i); (B[d] ||= []).push(n); }
      }
    }
    return null;
  };
  const noise = Array.from({ length: W * H }, () => rnd(4));
  for (const [a, b] of links) {
    let p = route(a, b);
    if (!p) { for (const q of ponds) if (q.z === a || q.z === b) q.set.forEach(([i, t]) => { T[i] = t; }); p = route(a, b); } // staw odciął drogę: zasyp
    if (!p) continue;
    p.forEach(i => { T[i] = ROAD; }); 
    let lo = p.findIndex((i, k) => k && Z[i] !== Z[p[k - 1]]), hi = lo; // odcinek przez grzbiet wokół zmiany strefy
    while (lo > 0 && ridge.has(p[lo - 1])) lo--; while (hi < p.length - 1 && ridge.has(p[hi + 1])) hi++;
    gates.push({ a, b, cut: p.slice(lo, hi + 1) });
  }
  for (const z of towns) T[at(hubs[z].x, hubs[z].y)] = ROAD;
  const solid = new Set([...towns].flatMap(z => { const h = hubs[z]; return [at(h.x - 1, h.y - 1), at(h.x, h.y - 1), at(h.x - 1, h.y)]; }));
  const open = i => PASS.has(T[i]) && !solid.has(i), nb = i => D8.map(([dx, dy]) => i + dy * W + dx).filter(open);
  // straż stoi w najwęższym miejscu przejścia
  const apart = (i, j) => Math.max(Math.abs(i % W - j % W), Math.abs(((i / W) | 0) - ((j / W) | 0)));
  for (const g of gates) g.at = g.cut.map(i => [nb(i).length + (gates.some(q => q.at !== undefined && apart(q.at, i) < 3) ? 9 : 0), i]).sort((p, q) => p[0] - q[0])[0][1];
  const posts = new Set(gates.map(g => g.at)), fill = z => rocky(z) ? ROCK : FOREST;
  const flood = (from, ok) => { const s = new Set([from]), q = [from]; while (q.length) for (const n of nb(q.pop())) if (!s.has(n) && ok(n)) { s.add(n); q.push(n); } return s; };
  const whole = z => flood(gate(z), i => Z[i] === z && !posts.has(i));
  // zagajniki i skałki we wnętrzu strefy: nigdy nie dzielą jej na części
  for (let z = 0; z < 9; z++) {
    let land = whole(z);
    for (let i = 0; i < W * H; i++) if (Z[i] === z && open(i) && T[i] !== ROAD && !land.has(i) && !isle.has(i)) T[i] = fill(z);
    for (let k = 0, area = land.size; k < area / 13; k++) {
      const c = [...land][rnd(land.size)], X = c % W, Y = (c / W) | 0, t = r() < (rocky(z) ? 0.25 : 0.7) ? FOREST : ROCK, blob = [];
      for (const [dx, dy] of [[0, 0], ...D8]) { const x = X + dx, y = Y + dy, i = at(x, y); if (inside(x, y) && (Math.abs(dx) + Math.abs(dy) < 2 || r() < 0.35) && land.has(i) && !near(x, y, 2) && T[i] !== ROAD && !nb(i).some(n => T[n] === ROAD)) blob.push([i, T[i]]); }
      if (blob.length < 2) continue;
      blob.forEach(([i]) => { T[i] = t; });
      const left = whole(z); if (left.size === land.size - blob.length) land = left; else blob.forEach(([i, v]) => { T[i] = v; });
    }
    // szczeliny szerokie na jedno pole zarastają: poza drogą chodzi się tylko po polach z wolnym kwadratem 2×2
    const wide = i => [[1, W], [-1, W], [1, -W], [-1, -W]].some(([a, b]) => open(i + a) && open(i + b) && open(i + a + b));
    const linked = i => { const ring = nb(i), seen = ring.slice(0, 1); for (const a of seen) for (const q of ring) if (!seen.includes(q) && apart(a, q) < 2) seen.push(q); return seen.length === ring.length; };
    for (let again = true; again;) { again = false; for (const i of land) if (T[i] !== ROAD && open(i) && !wide(i) && linked(i)) { T[i] = fill(z); land.delete(i); again = true; } }
  }
  const zones = hubs.map((_, z) => flood(gate(z), i => !posts.has(i))), all = flood(gate(0), () => true);
  const sound = starts.every(z => zones[z].size >= Math.min(75, W * H / 21)) && gates.length === links.length && hubs.every((_, z) => all.has(gate(z)) && hubs.every((_, q) => q === z || !zones[z].has(gate(q))));
  return { sound, T, Z, hubs, starts, neutral, ground, gates, islands };
}

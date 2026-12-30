// Mapa przygody: generowanie, tury, ekonomia, AI mapy. Bitwy przez hak G.hooks.battle (UI albo auto).
import { SKILLS, SIZES, GRAAL, DIFF, UPG, FACTIONS, FMAP, UNITS, NEUTRAL, ECON, BUILDINGS, MINES, WEEKS, DILEMMAS, MSG, AGENCY, RES, RESN, SITES, SPELLS, ARTS, MARKET, artById, artText, unitRes, pick, fmt, unitCost } from './data.js';
import { mulberry, unitStats } from './battle.js';
import { buyArmy } from './balance.js';
import { makeLayout } from './layout.js';

export let MW = 36, MH = 28; // rozmiar mapy ustawiany przy nowej grze / wczytaniu
export function setSize(w, h) { MW = w; MH = h; }
export const PASS = new Set([0, 1, 5, 6, 7]); // trawa, droga, piasek, śnieg, step
const D8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
export const PCOL = ['#e43b44', '#0099db', '#63c74d', '#feae34']; // kolory flag graczy (różne od frakcji)

export function armyValue(army) { return army.reduce((v, a) => v + a.count * unitCost(UNITS[a.uid]), 0); }
// siła gracza: wojsko bohaterów i garnizonów
export const power = (G, p) => [...G.heroes.filter(h => h.owner === p.id).map(h => h.army), ...G.towns.filter(t => t.owner === p.id).map(t => t.garrison)].reduce((v, a) => v + armyValue(a), 0);
export function addUnits(army, uid, count) {
  const s = army.find(a => a.uid === uid);
  if (s) s.count += count; else if (army.length < 7) army.push({ uid, count }); else return false;
  return true;
}

// poziom trudności z poprawkami misji: start gracza, dochód komputera, dzień, od którego atakuje stolice
const level = G => ({ ...(DIFF[G.difficulty] || DIFF.normalny), ...G.tune });
// rivals: kolejni gracze przy tym samym komputerze [{ fid, lid }]; tune: poprawki poziomu i mnożnik armii startowej (kampania)
export function newGame({ humanFid, humanLid = 0, rivals = [], opponents = 2, seed = Date.now() % 1e9, difficulty = 'normalny', size = 'srednia', goal = 'podboj', goalGold = 0, goalTowns = 0, days = 0, tune }) {
  const SZ = SIZES[size] || SIZES.srednia; setSize(SZ.w, SZ.h); const K = MW * MH / (46 * 36); // liczby obiektów rosną z powierzchnią
  const r = mulberry(seed);
  const others = FACTIONS.map(f => f.id).filter(id => id !== humanFid && !rivals.some(q => q.fid === id)).sort(() => r() - 0.5).slice(0, opponents);
  const humans = 1 + rivals.length, G = { seed, r, difficulty, tune, goal, goalGold, goalTowns, days, me: 0, humans, mw: MW, mh: MH, day: 1, tiles: new Uint8Array(MW * MH), blockedTiles: new Set(), objects: [], players: [], heroes: [], towns: [], nextId: 1, log: [], over: null, hooks: {} }, D0 = level(G);
  const players = [humanFid, ...rivals.map(q => q.fid), ...others], L = makeLayout(MW, MH, players.length, r), corners = L.starts.map(z => [L.hubs[z].x, L.hubs[z].y]);
  const T = G.tiles = L.T, set = (x, y, t) => { T[y * MW + x] = t; };
  // gracze, miasta, bohaterowie
  players.forEach((fid, i) => {
    const f = FMAP[fid], [x, y] = corners[i];
    const p = { id: i, fid, human: i < humans, gold: Math.round(ECON.startGold * (i < humans ? D0.start : 1)), res: Object.fromEntries(Object.entries(ECON.startRes).map(([k, v]) => [k, Math.round(v * (i < humans ? D0.start : 1))])), obelisks: [], alive: true, color: PCOL[i], strike: false, name: i >= humans ? f.short : humans > 1 ? 'Gracz ' + (i + 1) : 'Ty', lid: i === 0 ? humanLid : rivals[i - 1]?.lid ?? Math.floor(r() * f.leaders.length) };
    G.players.push(p);
    const town = { id: G.nextId++, owner: i, fid, x, y, name: f.capital, built: { d1: 1, tavern: 1 }, pool: {}, garrison: [], builtToday: false, spells: [1, 2, 3].flatMap(l => SPELLS.filter(q => q.level === l && !q.adv).sort(() => r() - 0.5).slice(0, l === 3 ? 1 : 2).map(q => q.id)) };
    for (const u of f.units.slice(0, 1)) town.pool[u.id] = u.growth;
    G.towns.push(town);
    townBlock(x, y).forEach(([bx, by]) => { G.blockedTiles.add(bx + ',' + by); });
    set(x, y, 1);
    const k = p.human && tune?.army || 1; spawnHero(G, p, town, [{ uid: f.units[0].id, count: Math.round(18 * k) }, { uid: f.units[1].id, count: Math.round(6 * k) }], p.lid);
  });
  // miasta neutralne (jak w Heroes): do zdobycia, z garnizonem; pilnuje ich „gracz” bez tur
  const neutral = { id: players.length, fid: 'neutral', neutral: true, human: false, alive: false, gold: 0, res: { beton: 0, paliwo: 0, lajki: 0 }, color: '#c0cbdc', name: 'Niezależni' };
  G.players.push(neutral);
  const names = NEUTRAL_NAMES.slice(0, 8).sort(() => r() - 0.5);
  L.neutral.forEach((z, k) => addNeutralTown(G, L.hubs[z].x, L.hubs[z].y, names[k], r));
  const open = (x, y) => passable(G, x, y) && !thingAt(G, x, y);
  // czy pola tworzą jedną całość (sąsiadują bokiem albo rogiem)
  const ringed = ring => { const seen = ring.slice(0, 1); for (const a of seen) for (const q of ring) if (!seen.includes(q) && Math.abs(q % MW - a % MW) < 2 && Math.abs(((q / MW) | 0) - ((a / MW) | 0)) < 2) seen.push(q); return seen.length === ring.length; };
  // pole wolno zastawić, gdy wolne pola dookoła nadal tworzą jedną całość: obiekt niczego nie zamyka
  const harmless = (x, y) => {
    const ring = D8.map(([dx, dy]) => [x + dx, y + dy]).filter(([a, b]) => open(a, b)); if (ring.length < 3) return false;
    return ringed(ring.map(([a, b]) => b * MW + a));
  };
  // tylko pola osiągalne z pierwszego miasta są przechodnie; większe jeziora przy lądzie dostają stocznię, ich wyspy zostają
  const land = flood(G, G.towns[0].x, G.towns[0].y), reach = new Set(land), sea = new Set(), lakes = [], keep = new Set();
  const nbr = k => D8.map(([dx, dy]) => [k % MW + dx, ((k / MW) | 0) + dy]).filter(([x, y]) => x >= 0 && y >= 0 && x < MW && y < MH).map(([x, y]) => y * MW + x);
  const nearTown = (x, y, d) => G.towns.some(t => Math.max(Math.abs(t.x - x), Math.abs(t.y - y)) < d);
  for (let i = 0; i < MW * MH; i++) if (T[i] === 2 && !sea.has(i)) {
    const lake = flood(G, i % MW, (i / MW) | 0, true); lake.forEach(k => sea.add(k));
    const shore = [...lake].filter(k => nbr(k).some(n => land.has(n))).sort(() => r() - 0.5);
    const yard = shore.flatMap(k => nbr(k).filter(n => land.has(n) && T[n] !== 1 && !nearTown(n % MW, (n / MW) | 0, 3) && L.gates.every(g => Math.max(Math.abs(g.at % MW - n % MW), Math.abs(((g.at / MW) | 0) - ((n / MW) | 0))) > 1) && harmless(n % MW, (n / MW) | 0)).flatMap(n => nbr(n).filter(a => land.has(a) && a !== n).map(a => [k, n, a])))[0];
    if (lake.size < 20 || !yard) continue;
    lakes.push([...lake].filter(k => k !== yard[0])); keep.add(yard[2]); // nabrzeże stoczni wolne na wodowanie, jedno pole lądu wolne na dojście
    G.objects.push({ id: G.nextId++, x: yard[1] % MW, y: (yard[1] / MW) | 0, type: 'site', site: 'stocznia', seen: [] });
    for (const k of lake) { reach.add(k); for (const n of nbr(k)) if (!reach.has(n) && PASS.has(T[n]) && !G.blockedTiles.has(n % MW + ',' + ((n / MW) | 0))) flood(G, n % MW, (n / MW) | 0).forEach(q => reach.add(q)); }
  }
  for (let i = 0; i < MW * MH; i++) if (PASS.has(T[i]) && !reach.has(i)) T[i] = 3;
  // obiekty: nigdy na drodze ani w przejściu, z odstępem i zawsze z dojściem; straż w przejściach między strefami
  const guard = (x, y, mul) => makeGuard(G, x, y, mul, r), dist = (o, x, y) => Math.max(Math.abs(o.x - x), Math.abs(o.y - y));
  const add = (x, y, o) => { G.objects.push({ id: G.nextId++, x, y, ...o }); return G.objects.at(-1); };
  for (const g of L.gates) { const x = g.at % MW, y = (g.at / MW) | 0, home = L.starts.includes(g.a) || L.starts.includes(g.b); add(x, y, { type: 'monster', gate: true }).guard = guard(x, y, home ? 2.4 : 2.8); }
  const cells = L.hubs.map(() => []);
  for (const i of land) { const x = i % MW, y = (i / MW) | 0; if (T[i] !== 1 && !keep.has(i) && !nearTown(x, y, 3) && L.gates.every(g => Math.max(Math.abs(g.at % MW - x), Math.abs(((g.at / MW) | 0) - y)) > 1)) cells[L.Z[i]].push([x, y]); }
  const wild = L.hubs.map((_, z) => z).filter(z => !L.starts.includes(z)), every = L.hubs.map((_, z) => z), load = L.hubs.map(() => 0);
  const roadNear = (x, y) => { for (let d = 1; d <= 3; d++) for (let b = -d; b <= d; b++) for (let a = -d; a <= d; a++) if (T[(y + b) * MW + x + a] === 1) return d; return 4; };
  const BUILT = new Set(['mine', 'site', 'bank', 'agency']);
  // najlepsze miejsce w strefie: budynki tyłem do lasu lub gór i frontem do drogi, strzeżone skarby na uboczu, luźne przy szlaku
  const spotIn = (z, o, gap) => {
    let best = null, bs = -Infinity;
    for (const [x, y] of cells[z]) {
      if (G.objects.some(q => dist(q, x, y) < (o.guard && q.guard ? gap + 1 : gap)) || !harmless(x, y)) continue;
      const back = [[-1, -1], [0, -1], [1, -1]].filter(([a, b]) => !passable(G, x + a, y + b)).length, shut = D8.filter(([a, b]) => !passable(G, x + a, y + b)).length, rd = roadNear(x, y);
      const sc = r() * 3 + (BUILT.has(o.type) ? back * 1.5 - rd * 1.2 + (open(x, y + 1) ? 2 : -3) : o.guard ? shut * 0.8 + rd : -rd * 0.5);
      if (sc > bs) { bs = sc; best = [x, y]; }
    }
    return best;
  };
  // guard: mnożnik siły straży; zones: dozwolone strefy, najpierw najmniej zapełnione
  const place = (o, zones = every) => {
    for (const gap of [3, 2]) for (const z of zones.slice().sort((a, b) => load[a] / (cells[a].length + 1) - load[b] / (cells[b].length + 1))) {
      const s = spotIn(z, o, gap); if (!s) continue;
      load[z]++; const mul = o.guard, q = add(s[0], s[1], { ...o }); if (mul) q.guard = guard(q.x, q.y, mul); return q;
    }
    return null;
  };
  const site = (id, extra = {}, zones) => place({ type: 'site', site: id, seen: [], ...extra }, zones), res = (i, zones) => { const rs = RES[i % RES.length]; return place({ type: 'res', res: rs.id, amount: Math.round((3 + Math.floor(r() * 4)) * 100 / rs.value * 2) }, zones); };
  // każda stolica ma w swojej strefie to samo: beton i kiosk pod lekką strażą oraz surowce na rozruch
  for (const z of L.starts) {
    place({ type: 'mine', mine: 'betoniarnia', owner: -1, guard: 0.6 }, [z]); place({ type: 'mine', mine: 'kiosk', owner: -1, guard: 0.6 }, [z]);
    res(0, [z]); res(1, [z]); place({ type: 'gold', amount: 700 }, [z]); place({ type: 'chest', amount: 1000, guard: 0.8 }, [z]); site('mlyn', { res: 'beton' }, [z]);
  }
  for (const { x, y, big } of L.islands) if (reach.has(y * MW + x)) { // wyspy: nagroda na środku, dokoła wolny brzeg do lądowania
    const mine = { type: 'mine', mine: 'zappka', owner: -1 }, chest = { type: 'chest', amount: 2000 };
    if (big) { add(x - 1, y, mine).guard = guard(x, y, 1); add(x + 1, y, chest); } else add(x, y, r() < 0.5 ? mine : chest).guard = guard(x, y, 1);
  }
  for (let i = 0; i < 6; i++) site('obelisk');
  const left = () => cells[wild[Math.floor(r() * wild.length)]].filter(([x, y]) => open(x, y));
  { let c = []; for (let i = 0; i < 20 && !c.length; i++) c = left(); const [gx, gy] = c[Math.floor(r() * c.length)] ?? [G.towns[0].x, G.towns[0].y + 2]; G.grail = { x: gx, y: gy, found: false }; for (const l of cells) { const i = l.findIndex(q => q[0] === gx && q[1] === gy); if (i >= 0) l.splice(i, 1); } } // zakopany skarb (pole bez obiektu)
  for (let i = 0; i < Math.round(11 * K); i++) place({ type: 'mine', mine: MINES[(i + 2) % MINES.length].id, owner: -1, guard: 1 + i % 3 * 0.4 }, wild);
  { const list = ARTS.slice().sort(() => r() - 0.5).slice(0, Math.min(ARTS.length, Math.round(9 * K))); list.forEach((a, i) => place({ type: 'art', art: a.id, ...(i % 3 ? { guard: 1 } : {}) }, i % 3 ? wild : every)); }
  for (let i = 0; i < Math.max(2, Math.round(3 * K)); i++) { // skarbce partii: silna straż z dwóch oddziałów, bogata nagroda
    const o = place({ type: 'bank', gold: 3000 + Math.floor(r() * 5) * 500, res: RES[Math.floor(r() * RES.length)].id, art: r() < 0.5, guard: 1.6 }, wild); if (!o) continue;
    const b = guard(o.x, o.y, 1.2); o.guard.army.push(...b.army.filter(q => q.uid !== o.guard.army[0].uid));
  }
  for (let i = 0; i < Math.max(2, Math.round(3 * K)); i++) { // agencje pracy tymczasowej
    const u = NEUTRAL.units[2 + Math.floor(r() * 5)], o = place({ type: 'agency', uid: u.id, stock: u.growth, owner: -1, guard: 1 }, wild); if (o) o.guard = { fid: 'neutral', army: [{ uid: u.id, count: u.growth * 3 }] };
  }
  for (let i = 0; i < Math.max(1, Math.round(2 * K)); i++) { // metro: dwie stacje w różnych strefach
    const a = site('metro', {}, wild), b = a && site('metro', {}, every.filter(z => z !== L.Z[a.y * MW + a.x]));
    if (!b) { if (a) G.objects.splice(G.objects.indexOf(a), 1); break; }
    a.pair = b.id; b.pair = a.id; a.line = b.line = 'M' + (i + 1);
  }
  for (let i = 0; i < Math.round(3 * K); i++) { // biura poselskie: zadania
    const k = Math.floor(r() * 4), rs = RES[Math.floor(r() * RES.length)];
    const quest = [{ kind: 'res', res: rs.id, n: Math.round((8 + Math.floor(r() * 8)) * 100 / rs.value * 2) }, { kind: 'gold', n: 3000 + Math.floor(r() * 5) * 500 }, { kind: 'level', n: 4 + Math.floor(r() * 4) }, { kind: 'army', n: 8000 + Math.floor(r() * 8) * 2000 }][k];
    site('quest', { quest, reward: { gold: [4000, 0, 3000, 6000][k], art: k === 1 || k === 2, xp: 1500 } }, wild);
  }
  for (let i = 0; i < Math.max(1, Math.round(2 * K)); i++) site('areszt', { prisoner: (f => ({ fid: f.id, lid: Math.floor(r() * f.leaders.length) }))(FACTIONS[Math.floor(r() * FACTIONS.length)]) }, wild);
  for (let i = 0; i < Math.round(7 * K); i++) place({ type: 'chest', amount: 1000 + Math.floor(r() * 6) * 200, guard: 1.1 }, wild);
  // luźne surowce i złoto: bez straży, do zebrania po drodze
  for (let i = 0; i < Math.round(9 * K); i++) { place({ type: 'gold', amount: 300 + Math.floor(r() * 6) * 100 }); res(i); }
  const spell = () => { const pool = SPELLS.filter(q => q.level <= 2); return pool[Math.floor(r() * pool.length)].id; };
  const extra = ['silownia', 'kurs', 'dotacje', 'sondaz', 'coach', 'kapliczka', 'fontanna', 'grill', 'mlyn', 'ring', 'drzewo', 'rowery', 'coach', 'silownia', 'kurs', 'mlyn', 'dotacje', 'sondaz', 'kapliczka', 'fontanna', 'grill', 'coach', 'rowery', 'mlyn'];
  for (const [i, id] of extra.slice(0, Math.round(16 * K)).entries()) site(id, id === 'mlyn' ? { res: RES[i % RES.length].id } : id === 'coach' ? { skill: SKILLS[Math.floor(r() * SKILLS.length)].id } : id === 'kapliczka' ? { spell: spell() } : {});
  // na wodzie: paczki dla żeglarzy i piraci, z odstępem i na otwartej wodzie, żeby nie korkowały cieśnin ani przystani
  for (const lake of lakes) for (let i = 0; i < 3; i++) {
    const spots = lake.filter(k => { const x = k % MW, y = (k / MW) | 0, ring = D8.map(([a, b]) => (y + b) * MW + x + a); return !G.objects.some(o => dist(o, x, y) < 2) && ring.filter(n => T[n] === 2).length > 4 && ringed(ring.filter(n => T[n] === 2)); });
    if (!spots.length) break;
    const k = spots[Math.floor(r() * spots.length)], x = k % MW, y = (k / MW) | 0, pay = n => ({ type: 'flotsam', amount: n + Math.floor(r() * 6) * 100, res: RES[Math.floor(r() * RES.length)].id });
    if (i) add(x, y, pay(400)); else add(x, y, r() < 0.5 ? { type: 'monster' } : pay(1500)).guard = guard(x, y, 0.9 + r() * 0.4);
  }
  // puste ślepe zaułki zarastają: za wąskim gardłem coś musi być (obiekt, droga albo zakopany skarb)
  for (let again = true; again;) {
    again = false;
    for (const c of land) {
      if (T[c] === 1 || !PASS.has(T[c]) || G.objects.some(o => o.y * MW + o.x === c)) continue;
      const ring = nbr(c).filter(n => PASS.has(T[n]) && !G.blockedTiles.has(n % MW + ',' + ((n / MW) | 0))); if (ringed(ring)) continue;
      for (const n of ring) {
        const part = new Set([n]); for (const q of part) { if (part.size > 30) break; for (const m of nbr(q)) if (m !== c && PASS.has(T[m]) && !G.blockedTiles.has(m % MW + ',' + ((m / MW) | 0))) part.add(m); }
        if (part.size > 30 || [...part].some(q => T[q] === 1 || q === G.grail.y * MW + G.grail.x || G.objects.some(o => dist(o, q % MW, (q / MW) | 0) < 2))) continue;
        for (const q of part) T[q] = [5, 6].includes(T[q]) ? 4 : 3; again = true; break;
      }
    }
  }
  G.fog = new Uint8Array(MW * MH); reveal(G);
  return G;
}

// tura kolejnego gracza przy tym samym komputerze: każdy ma własną mgłę
export function setMe(G, id) { (G.fogs ||= {})[G.me] = G.fog; G.me = id; G.fog = G.fogs[id] ||= new Uint8Array(MW * MH); reveal(G); }

// mgła wojny gracza, który teraz gra: odkrywa okolice bohaterów, miast i kopalń
export function revealAt(G, cx, cy, r) { for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) if (G.fog && x >= 0 && y >= 0 && x < MW && y < MH && (x - cx) ** 2 + (y - cy) ** 2 <= r * r + 1) G.fog[y * MW + x] = 1; }
export function reveal(G) {
  if (!G.fog) return;
  const open = (cx, cy, r) => { for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) if (x >= 0 && y >= 0 && x < MW && y < MH && (x - cx) ** 2 + (y - cy) ** 2 <= r * r + 1) G.fog[y * MW + x] = 1; };
  for (const h of G.heroes) if (h.owner === G.me) open(h.x, h.y, 5 + 2 * sk(h, 'zwiad'));
  for (const t of G.towns) if (t.owner === G.me) open(t.x, t.y, 6);
  for (const o of G.objects) if (o.type === 'mine' && o.owner === G.me) open(o.x, o.y, 2);
}

// straże: głównie neutralni (im dalej od stolic, tym wyższy poziom), czasem dezerterzy z frakcji
const HORDE = 1.08; // podzielona banda jest słabsza od jednego dużego oddziału, więc liczniejsza (zmierzone próbnymi bitwami)
// banda staje do bitwy w kilku oddziałach (jak w Heroes); po bitwie znów jest jedną grupą
export const split = (army, id) => army.flatMap(a => { const k = Math.min(army.length > 1 ? 2 : 2 + id * 7 % 3, Math.ceil(a.count / 2)); return Array.from({ length: k }, (_, i) => ({ uid: a.uid, count: Math.floor((a.count + i) / k) })); });
export function makeGuard(G, x, y, mul = 1, r = Math.random) {
  const near = Math.min(...G.towns.map(t => Math.max(Math.abs(t.x - x), Math.abs(t.y - y)))), lvl = Math.min(6, 1 + Math.floor(near / 4));
  const pool = r() < 0.75 ? NEUTRAL.units.filter(u => Math.abs(u.tier - lvl) <= 1) : [FACTIONS[Math.floor(r() * FACTIONS.length)].units[Math.min(5, lvl) - 1]];
  const u = pool[Math.floor(r() * pool.length)];
  return { fid: u.fid, army: [{ uid: u.id, count: Math.max(2, Math.round(mul * HORDE * (500 + near * 180) / unitCost(u))) }] };
}
function flood(G, sx, sy, water = false) {
  const seen = new Set([sy * MW + sx]), q = [[sx, sy]];
  while (q.length) {
    const [x, y] = q.pop();
    for (const [dx, dy] of D8) {
      const nx = x + dx, ny = y + dy, i = ny * MW + nx;
      if (nx < 0 || ny < 0 || nx >= MW || ny >= MH || seen.has(i) || (water ? G.tiles[i] !== 2 : !PASS.has(G.tiles[i])) || G.blockedTiles.has(nx + ',' + ny)) continue;
      seen.add(i); q.push([nx, ny]);
    }
  }
  return seen;
}

export const heroBaseMp = fid => 18 + (FMAP[fid].mods.spd ? 3 : 0);
export const MAXH = 3; // limit bohaterów jednego gracza (tawerna, areszt)
// miasto neutralne z garnizonem; zajmuje pole (droga) i trzy pola zabudowy nad nim i obok (generator i edytor)
export const NEUTRAL_NAMES = ['Wąchock', 'Pcim Dolny', 'Szczebrzeszyn', 'Bździszewo', 'Kozia Wólka', 'Mrozy Wielkie', 'Pipidówka', 'Psie Pole', 'Koziegłowy', 'Ciechocinek', 'Łomianki', 'Pacanów'];
export const townBlock = (x, y) => [[x - 1, y - 1], [x, y - 1], [x - 1, y]];
export function placeTown(G, t, x, y) {
  for (const [bx, by] of townBlock(t.x, t.y)) G.blockedTiles.delete(bx + ',' + by);
  t.x = x; t.y = y; G.tiles[y * MW + x] = 1;
  for (const [bx, by] of townBlock(x, y)) { if (!PASS.has(G.tiles[by * MW + bx])) G.tiles[by * MW + bx] = 0; G.blockedTiles.add(bx + ',' + by); }
}
export function addNeutralTown(G, x, y, name, r = Math.random, fid = FACTIONS[Math.floor(r() * FACTIONS.length)].id) {
  const f = FMAP[fid], neutral = G.players.find(p => p.neutral);
  const town = { id: G.nextId++, owner: neutral.id, fid: f.id, x, y, name, built: { d1: 1, d2: 1, tavern: 1 }, pool: {}, builtToday: false,
    garrison: [{ uid: f.units[0].id, count: 30 + Math.floor(r() * 20) }, { uid: f.units[1].id, count: 12 + Math.floor(r() * 8) }, { uid: f.units[2].id, count: 5 + Math.floor(r() * 4) }],
    spells: [1, 2, 3].flatMap(l => SPELLS.filter(q => q.level === l && !q.adv).sort(() => r() - 0.5).slice(0, l === 3 ? 1 : 2).map(q => q.id)) };
  G.towns.push(town); placeTown(G, town, x, y);
  return town;
}
export function spawnHero(G, p, town, army = [], lid = 0, fid = p.fid) {
  const f = FMAP[fid];
  const h = { id: G.nextId++, owner: p.id, fid, lid, name: f.leaders[lid].name, x: town.x, y: town.y, army, att: 1, def: 1, level: 1, xp: 0, skills: { [SKILLS[(lid * 5 + fid.length * 3) % SKILLS.length].id]: 1 }, machines: {}, spells: [], mana: 20, maxMana: 20, power: 1, luck: 0, morale: 0, spd: 0, arts: [] };
  h.mpMax = heroBaseMp(fid); h.mp = h.mpMax;
  G.heroes.push(h);
  if (!p.human) mergeGarrison(town, h); learnSpells(G, h, town); reveal(G); // człowiek przerzuca wojsko sam w oknie miasta
  return h;
}
export function mergeGarrison(town, h) {
  town.garrison = town.garrison.filter(a => !addUnits(h.army, a.uid, a.count));
}

export const passable = (G, x, y) => x >= 0 && y >= 0 && x < MW && y < MH && PASS.has(G.tiles[y * MW + x]) && !G.blockedTiles.has(x + ',' + y);
export function thingAt(G, x, y) {
  return G.heroes.find(h => h.x === x && h.y === y) && { kind: 'hero', obj: G.heroes.find(h => h.x === x && h.y === y) }
    || (G.towns.find(t => t.x === x && t.y === y) && { kind: 'town', obj: G.towns.find(t => t.x === x && t.y === y) })
    || (G.objects.find(o => o.x === x && o.y === y) && { kind: 'obj', obj: G.objects.find(o => o.x === x && o.y === y) });
}

export const sk = (h, id) => h?.skills?.[id] || 0;
export const mpFull = (G, h) => Math.round(h.mpMax * (1 + 0.1 * sk(h, 'logi'))) + ({ konferencja: 3, strajk: -2 }[G?.week?.id] || 0);
// koszt wejścia na pole (jak w Heroes): droga 1, trawa 1,5, piasek 2; Znajomość Skrótów zmniejsza karę
export const stepCost = (G, x, y, h) => { const c = ({ 1: 1, 2: 1, 5: 2 })[G.tiles[y * MW + x]] ?? 1.5; return 1 + (c - 1) * (1 - 0.25 * sk(h, 'sciezki')); };
// awans: losowa cecha główna + wybór umiejętności (człowiek w oknie, AI losowo)
export function skillOffers(h) {
  const own = Object.keys(h.skills || {}), up = own.filter(id => h.skills[id] < 3), fresh = own.length < 8 ? SKILLS.filter(k => !own.includes(k.id)).map(k => k.id) : [];
  const pick1 = a => a.length ? a[Math.floor(Math.random() * a.length)] : null, o = [pick1(up), pick1(fresh)].filter(Boolean);
  if (o.length < 2) { const more = pick1([...up, ...fresh].filter(x => !o.includes(x))); if (more) o.push(more); }
  return o;
}
export const learnSkill = (h, id) => { (h.skills ||= {})[id] = Math.min(3, (h.skills[id] || 0) + 1); if (id === 'logi') h.mp = Math.max(h.mp, 0); };
// łódź: z lądu wchodzi się tylko na pole z łodzią; z wody wychodzi się na puste pole lądu (koniec ruchu)
const isWater = (G, x, y) => G.tiles[y * MW + x] === 2;
const canStep = (G, sea, x, y) => x >= 0 && y >= 0 && x < MW && y < MH && (sea
  ? isWater(G, x, y) || (passable(G, x, y) && (!thingAt(G, x, y) || boardTarget(G, x, y)))
  : passable(G, x, y) || (isWater(G, x, y) && shoreTarget(G, x, y)));
// z lądu na wodę: wsiadanie do łodzi albo abordaż (piraci, bohater w łodzi) bez schodzenia z brzegu
const shoreTarget = (G, x, y) => { const t = thingAt(G, x, y); return t && (t.kind === 'hero' || t.obj.type === 'boat' || t.obj.type === 'monster'); };
// z wody na ląd: desant na bandę, bohatera stojącego przy brzegu albo miasto z bramą nad wodą
const boardTarget = (G, x, y) => { const t = thingAt(G, x, y); return t.kind === 'hero' || t.kind === 'town' || t.obj?.type === 'monster'; };
export function leaveBoat(G, h) { if (h.boat) { G.objects.push({ id: G.nextId++, x: h.x, y: h.y, type: 'boat' }); h.boat = false; } }
// Dijkstra (kolejka kubełkowa co pół punktu ruchu); obiekty zatrzymują ruch (można na nie wejść, nie przez nie)
export function distMap(G, h) {
  const start = h.y * MW + h.x, D = new Map([[start, { d: 0 }]]), B = [[start]], done = new Set(), sea = !!h.boat;
  for (let bi = 0; bi < B.length; bi++) for (const k of B[bi] || []) {
    if (done.has(k)) continue; done.add(k);
    const x = k % MW, y = (k / MW) | 0, d = D.get(k).d;
    if (k !== start && (thingAt(G, x, y) || (sea && !isWater(G, x, y)))) continue;
    for (const [dx, dy] of D8) {
      const nx = x + dx, ny = y + dy, nk = ny * MW + nx;
      if (done.has(nk) || !canStep(G, sea, nx, ny)) continue;
      const nd = d + stepCost(G, nx, ny, h), cur = D.get(nk);
      if (cur && cur.d <= nd) continue;
      D.set(nk, { d: nd, px: x, py: y }); (B[Math.round(nd * 2)] ||= []).push(nk);
    }
  }
  return D;
}
export function pathFrom(D, x, y) {
  const p = []; let n = D.get(y * MW + x);
  while (n && n.d > 0) { p.unshift({ x, y }); x = n.px; y = n.py; n = D.get(y * MW + x); }
  return p;
}

// Sztab Wyborczy (gildia): bohater w mieście uczy się czarów z wybudowanych poziomów i odnawia manę
export const guildLevel = t => t.built.guild3 ? 3 : t.built.guild2 ? 2 : t.built.guild1 ? 1 : 0;
export function learnSpells(G, h, t) {
  const L = guildLevel(t); if (!L || t.owner !== h.owner) return [];
  const fresh = [...(t.spells || []), ...SPELLS.filter(q => q.adv).map(q => q.id)].filter(id => SPELLS.find(q => q.id === id).level <= L && !h.spells.includes(id));
  h.spells.push(...fresh); h.mana = Math.max(h.mana, h.maxMana);
  return fresh;
}
// surowce: płaci się złotem i surowcami
export const hasRes = (p, c) => Object.entries(c || {}).every(([k, n]) => (p.res[k] || 0) >= n);
const lacking = (p, c) => Object.entries(c || {}).map(([k, n]) => [k, n - (p.res[k] || 0)]).filter(([, n]) => n > 0);
export const missingRes = (p, c) => lacking(p, c).map(([k, n]) => `${n}${RESN[k].icon}`);
const payRes = (p, c, mul = 1) => { for (const [k, n] of Object.entries(c || {})) p.res[k] -= n * mul; };
export const buildCost = (G, b) => Math.round(b.cost * (G.week?.id === 'ustawa' ? 0.75 : 1));
export function resIncome(G, p) {
  const r = {};
  for (const t of G.towns) if (t.owner === p.id) for (const [k, n] of Object.entries(ECON.townRes)) r[k] = (r[k] || 0) + n;
  for (const o of G.objects) if (o.type === 'mine' && o.owner === p.id) { const m = MINES.find(m => m.id === o.mine); if (m.res) r[m.res] = (r[m.res] || 0) + m.amount; }
  return r;
}
export function income(G, p) {
  let g = 0;
  for (const t of G.towns) if (t.owner === p.id) g += ECON.townIncome + BUILDINGS.reduce((v, b) => v + (t.built[b.id] && b.income || 0), 0);
  for (const o of G.objects) if (o.type === 'mine' && o.owner === p.id) g += MINES.find(m => m.id === o.mine).income || 0;
  for (const h of G.heroes) if (h.owner === p.id) g += [0, 100, 250, 500][sk(h, 'gosp')];
  return Math.round(g * (FMAP[p.fid].mods.income || 1) * (G.week?.id === 'podatek' ? 0.8 : 1));
}

// wiadomość dla gracza, który może akurat nie siedzieć przy komputerze: wtedy czeka na jego turę
function news(G, p, text) { if (p.id === G.me) msg(G, text); else (p.news ||= []).push(text); }
function msg(G, text) { G.log.push({ day: G.day, text }); G.hooks.msg?.(text); }

export function newDay(G) {
  (G.hist ||= []).push(G.players.filter(p => !p.neutral).map(p => power(G, p))); // do wykresu na koniec gry
  G.day++;
  for (const p of G.players) if (p.alive) {
    let inc = Math.round(income(G, p) * (p.human ? 1 : level(G).ai));
    if (p.strike) { inc = Math.round(inc / 2); p.strike = false; if (p.human) news(G, p, 'Strajk! Połowa dochodu poszła na transparenty.'); }
    p.gold += inc;
    for (const [k, n] of Object.entries(resIncome(G, p))) p.res[k] = (p.res[k] || 0) + n;
  }
  for (const p of G.players.slice(0, G.humans)) if (p.alive && !G.over && ((G.goal === 'bogactwo' && p.gold >= (G.goalGold || 50000))
    || (G.goal === 'miasta' && G.towns.filter(t => t.owner === p.id).length >= G.goalTowns) || (G.goal === 'przetrwaj' && G.day > G.days))) { G.over = 'win'; G.winner = p.id; }
  if ((G.day - 1) % 7 === 0) { // nowy tydzień: wydarzenie z efektem
    let ev = WEEKS[Math.floor(G.r() * WEEKS.length)];
    if (G.r() < 0.3) { const pool = FACTIONS.flatMap(f => f.units.filter(u => u.tier <= 3)), u = pool[Math.floor(G.r() * pool.length)]; ev = { id: 'jednostka', uid: u.id, name: `Tydzień: ${u.name}`, desc: `Moda na ${u.name}: podwójny przyrost tej jednostki w miastach, które mają jej siedlisko.` }; }
    G.week = ev;
    for (const p of G.players) if (p.alive) {
      if (ev.id === 'tasmy') p.gold = Math.round(p.gold * 0.9);
      if (ev.id === 'paliwo') p.res.paliwo += 4;
      if (ev.id === 'paski') p.res.lajki += 4;
      if (ev.id === 'beton') p.res.beton += 8;
      if (ev.id === 'dotacja') p.gold += 1500;
    }
    for (const o of G.objects) if (o.type === 'monster') o.guard.army[0].count = Math.ceil(o.guard.army[0].count * 1.1); // bandy rosną co tydzień
    if (G.day > 1 && (G.day - 1) % 28 === 0) { // nowy miesiąc
      const M = [{ id: 'zaraza', name: 'Miesiąc Grypy Sezonowej', desc: 'Pół kraju na L4: rekruci w miastach o połowę mniej liczni.' }, { id: 'golebie', name: 'Miesiąc Gołębi', desc: 'Na mapie pojawiają się nowe stada gołębi.' }, { id: 'wyz', name: 'Miesiąc Wyżu Demograficznego', desc: 'Przyrost jednostek w miastach +50%.' }, { id: 'spokoj', name: 'Spokojny Miesiąc', desc: 'Nic się nie dzieje. Podejrzane.' }][Math.floor(G.r() * 4)];
      ev = { ...ev, month: M }; G.month = M;
      if (M.id === 'golebie') for (let i = 0; i < Math.round(6 * MW * MH / 1008); i++) { const x = 1 + Math.floor(G.r() * (MW - 2)), y = 1 + Math.floor(G.r() * (MH - 2)); if (passable(G, x, y) && !thingAt(G, x, y) && !G.towns.some(t => Math.abs(t.x - x) + Math.abs(t.y - y) < 4)) G.objects.push({ id: G.nextId++, x, y, type: 'monster', guard: { fid: 'neutral', army: [{ uid: 'golebie', count: 20 + G.day }] } }); }
    }
    if (ev.id === 'debata' || ev.id === 'grzyby') for (const o of G.objects) if (o.type === 'monster') o.guard.army[0].count = Math.max(1, Math.round(o.guard.army[0].count * (ev.id === 'debata' ? 1.25 : 0.8)));
    if (ev.id === 'sondaz') for (const h of G.heroes) gainXp(G, h, 400);
    for (const o of G.objects) if (o.type === 'site' && (o.site === 'dotacje' || o.site === 'mlyn')) o.taken = false;
    for (const t of G.towns) for (const u of FMAP[t.fid].units) if (t.built['d' + u.tier]) t.pool[u.id] = (t.pool[u.id] || 0) + Math.round(weeklyGrowth(t, u) * ((ev.id === 'kielbasa' && u.tier === 1) || (ev.id === 'nabor' && u.tier >= 5) ? 1.5 : 1) * (ev.uid === u.id ? 2 : 1) * (ev.month?.id === 'zaraza' ? 0.5 : ev.month?.id === 'wyz' ? 1.5 : 1));
    for (const o of G.objects) if (o.type === 'agency') o.stock += UNITS[o.uid].growth;
    msg(G, `${ev.name}! ${ev.desc} W miastach nowi rekruci.`);
    G.hooks.week?.(ev);
  }
  for (const h of G.heroes) { h.mp = mpFull(G, h); h.mana = Math.min(h.maxMana, h.mana + 2 + 2 * sk(h, 'mistyka')); }
  if (G.day % 7 === 4) for (const p of G.players) if (p.human && p.alive) p.dilemma = pick(DILEMMAS.filter(q => q.id !== p.lastDilemma), G.r).id; // w połowie tygodnia ktoś dzwoni
  reveal(G);
  for (const t of G.towns) t.builtToday = false;
  if (G.days && G.day > G.days && !G.over) G.over = 'lose'; // misja z terminem
}

// dylemat tygodnia: czy gracza stać na wybór i co on zmienia (skarbiec, najlepszy bohater, garnizon pierwszego miasta)
export const canChoose = (p, o) => p.gold + (o.gold || 0) >= 0 && Object.entries(o.res || {}).every(([k, n]) => (p.res[k] || 0) + n >= 0);
export function choose(G, p, o) {
  if (!canChoose(p, o)) return false;
  const h = G.heroes.filter(h => h.owner === p.id).sort((a, b) => b.level - a.level)[0], t = G.towns.find(t => t.owner === p.id);
  p.lastDilemma = p.dilemma; p.dilemma = null; p.gold += o.gold || 0;
  for (const [k, n] of Object.entries(o.res || {})) p.res[k] = (p.res[k] || 0) + n;
  if (h && o.xp) gainXp(G, h, o.xp);
  if (h && o.mp) h.mp = Math.max(0, h.mp + o.mp);
  if (h) for (const k of ['morale', 'luck']) if (o[k]) (h.tmp ||= {})[k] = o[k];
  if (t && o.recruits) { const u = FMAP[t.fid].units[0]; t.pool[u.id] = (t.pool[u.id] || 0) + o.recruits; }
  return true;
}

export const weeklyGrowth = (t, u) => Math.round(u.growth * (t.built.horde && u.tier <= 2 ? 1.5 : 1));
export const missingReq = (t, b) => b.req.filter(r => !t.built[r]);
export function canBuild(G, t, b) {
  if (t.built[b.id] || t.builtToday) return false;
  if (b.req.some(r => !t.built[r])) return false;
  const p = G.players[t.owner];
  return p.gold >= buildCost(G, b) && hasRes(p, b.res);
}
// bazar: ile kosztuje dokupienie surowców brakujących do budowy (0 = nie trzeba albo się nie da)
export function topUp(G, t, b) {
  const p = G.players[t.owner], cost = lacking(p, b.res).reduce((v, [k, n]) => v + n * MARKET[k][1], 0);
  return cost && t.built.market && !t.built[b.id] && !t.builtToday && !missingReq(t, b).length && p.gold >= cost + buildCost(G, b) ? cost : 0;
}
export function buyMissing(G, t, b) {
  const p = G.players[t.owner], cost = topUp(G, t, b); if (!cost) return false;
  for (const [k, n] of lacking(p, b.res)) p.res[k] = (p.res[k] || 0) + n;
  p.gold -= cost; return true;
}
export function build(G, t, b) {
  if (!canBuild(G, t, b)) return false;
  const p = G.players[t.owner]; p.gold -= buildCost(G, b); payRes(p, b.res); t.built[b.id] = 1; t.builtToday = true;
  if (b.tier) { const u = FMAP[t.fid].units[b.tier - 1]; t.pool[u.id] = (t.pool[u.id] || 0) + u.growth; }
  return true;
}
export function heroInTown(G, t) { return G.heroes.find(h => h.x === t.x && h.y === t.y); }
export function recruit(G, t, uid, n) {
  const p = G.players[t.owner], u = UNITS[uid], cost = unitCost(u), base = u.base || uid; // jednostki 2.0 korzystają z puli podstawowej
  if (u.upg && !t.built['u' + u.tier]) return 0;
  n = Math.min(n, t.pool[base] || 0, Math.floor(p.gold / cost), ...Object.entries(unitRes(u)).map(([k, c]) => Math.floor((p.res[k] || 0) / c)));
  if (n <= 0) return 0;
  const h = heroInTown(G, t);
  if (!(h && h.owner === t.owner && addUnits(h.army, uid, n)) && !addUnits(t.garrison, uid, n)) return 0; // pełna armia bohatera: reszta do garnizonu
  p.gold -= n * cost; payRes(p, unitRes(u), n); t.pool[base] -= n;
  return n;
}

// ulepszanie oddziałów w mieście z modernizacją siedliska: dopłata różnicy ceny (jak w Heroes)
export const upgCost = uid => unitCost(UNITS[UPG[uid]]) - unitCost(UNITS[uid]);
export function canUpgrade(t, uid) { const u = UNITS[uid]; return !!(UPG[uid] && u.fid === t.fid && t.built['u' + u.tier]); }
export function upgradeStack(G, t, army, i, max = Infinity) {
  const st = army[i], p = G.players[t.owner]; if (!st || !canUpgrade(t, st.uid)) return 0;
  const c = upgCost(st.uid), n = Math.min(st.count, max, Math.floor(p.gold / c)); if (n <= 0) return 0;
  const up = UPG[st.uid], ex = army.find(a => a.uid === up);
  if (n < st.count && !ex && army.length >= 7) return 0;
  p.gold -= n * c; st.count -= n;
  if (ex) ex.count += n; else army.splice(i + (st.count ? 1 : 0), 0, { uid: up, count: n });
  if (!st.count) army.splice(army.indexOf(st), 1);
  return n;
}

// czary przygody; zwraca komunikat lub null, gdy się nie da
export const questText = q => q.kind === 'res' ? `przynieś ${q.n} ${RESN[q.res].icon} (${RESN[q.res].name.toLowerCase()})` : q.kind === 'gold' ? `wpłać ${q.n} zł „na fundację”` : q.kind === 'level' ? `przyślij bohatera z poziomem co najmniej ${q.n}` : `pokaż armię wartą co najmniej ${q.n} zł`;
export function castAdv(G, h, id) {
  const sp = SPELLS.find(q => q.id === id); if (!sp?.adv || !h.spells.includes(id) || h.mana < sp.cost) return null;
  if (id === 'portal') {
    const t = G.towns.filter(t => t.owner === h.owner && !heroInTown(G, t)).sort((a, b) => Math.hypot(a.x - h.x, a.y - h.y) - Math.hypot(b.x - h.x, b.y - h.y))[0];
    if (!t) return null;
    leaveBoat(G, h); h.x = t.x; h.y = t.y; if (!G.players[h.owner].human) mergeGarrison(t, h); learnSpells(G, h, t);
  }
  if (id === 'wizja') revealAt(G, h.x, h.y, 12);
  if (id === 'marsz') h.mp += 6;
  h.mana -= sp.cost; reveal(G);
  return sp.name;
}
// kopanie (jak w Heroes): wymaga pełnego ruchu; na polu skarbu daje Złoty Kontrakt
export function dig(G, h) {
  if (h.boat) return 'woda';
  if (h.mp < mpFull(G, h)) return 'zmeczony';
  h.mp = 0;
  if (G.grail && !G.grail.found && h.x === G.grail.x && h.y === G.grail.y) {
    G.grail.found = true; G.players[h.owner].gold += 5000;
    applyArt(h, GRAAL);
    if (G.goal === 'graal' && G.players[h.owner].human) { G.over = 'win'; G.winner = h.owner; }
    return 'skarb';
  }
  (G.holes ||= []).push([h.x, h.y]);
  return 'pusto';
}

// --- walka i interakcje (wspólne dla człowieka i AI) ---
// pusta stolica broni się sama: Straż Miejska z lokalnych rekrutów
export function militia(G, t) {
  const u = FMAP[t.fid].units;
  return [{ uid: u[0].id, count: 35 + 3 * G.day }, { uid: u[1].id, count: 12 + G.day }, { uid: u[2].id, count: 4 + (G.day >> 1) }];
}
function sideOf(G, h) { return { fid: h.fid, hero: { name: h.name, lid: h.lid || 0, att: h.att, def: h.def, level: h.level, spells: h.spells || [], mana: h.mana || 0, power: (h.power || 1) + sk(h, 'madrosc'), luck: (h.luck || 0) + sk(h, 'fart') + (h.tmp?.luck || 0), morale: (h.morale || 0) + sk(h, 'przyw') + (h.tmp?.morale || 0), spd: h.spd || 0, skills: h.skills || {}, machines: h.machines || {} }, army: h.army, human: G.players[h.owner].human, owner: h.owner }; }
function gainXp(G, h, xp) {
  h.xp += Math.round(xp);
  while (h.xp >= h.level * 1000) {
    h.level++;
    const q = G.r(); if (q < 0.35) h.att++; else if (q < 0.7) h.def++; else if (q < 0.85) h.power = (h.power || 1) + 1; else h.maxMana += 5; // cecha główna
    if (G.players[h.owner].human) { h.points = (h.points || 0) + 1; msg(G, `${h.name} awansuje na poziom ${h.level}! Nowa teczka, nowe możliwości.`); }
    else { const o = skillOffers(h); if (o.length) learnSkill(h, o[Math.floor(G.r() * o.length)]); }
  }
}
// artefakt zmienia cechy bohatera; sign = -1 zdejmuje (oddanie innemu bohaterowi)
function applyArt(h, a, sign = 1) {
  for (const k of ['att', 'def', 'luck', 'morale', 'power', 'spd']) if (a[k]) h[k] = (h[k] || 0) + sign * a[k];
  if (a.mp) { h.mpMax += sign * a.mp; h.mp = Math.max(0, h.mp + sign * a.mp); }
  if (a.mana) { h.maxMana += sign * a.mana; h.mana = Math.max(0, Math.min(h.maxMana, h.mana + sign * a.mana)); }
  if (sign > 0) (h.arts ||= []).push(a.id); else h.arts.splice(h.arts.indexOf(a.id), 1);
}
export function giveArt(from, to, id) { const a = artById(id); if (!a || !(from.arts || []).includes(id)) return false; applyArt(from, a, -1); applyArt(to, a); return true; }
const freeArt = G => ARTS.find(a => !G.heroes.some(x => (x.arts || []).includes(a.id)) && !G.objects.some(q => q.type === 'art' && q.art === a.id));
export function dismissHero(G, h) { if (G.heroes.filter(x => x.owner === h.owner).length + G.towns.filter(t => t.owner === h.owner).length < 2) return false; killHero(G, h); return true; }
function killHero(G, h) { leaveBoat(G, h); G.heroes.splice(G.heroes.indexOf(h), 1); }
function checkElim(G) {
  for (const p of G.players) if (p.alive && !G.towns.some(t => t.owner === p.id) && !G.heroes.some(h => h.owner === p.id)) {
    p.alive = false;
    G.heroes.filter(h => h.owner === p.id).forEach(h => killHero(G, h));
    msg(G, `${FMAP[p.fid].name} znika z mapy politycznej. Elektorat szuka nowej partii.`);
  }
  const alive = G.players.filter(p => p.alive);
  if (!G.players.slice(0, G.humans).some(p => p.alive)) G.over = 'lose';
  else if (alive.length === 1) { G.over = 'win'; G.winner = alive[0].id; }
}

async function fight(G, h, def) {
  const attSide = sideOf(G, h);
  let defSide, siege = null;
  if (def.kind === 'obj') defSide = { fid: def.obj.guard.fid, hero: null, army: split(def.obj.guard.army, def.obj.id), human: false, owner: -1, neutral: true };
  else if (def.kind === 'hero') defSide = sideOf(G, def.obj);
  else {
    const t = def.obj, inside = heroInTown(G, t);
    if (inside) mergeGarrison(t, inside);
    defSide = inside ? sideOf(G, inside) : { fid: t.fid, hero: null, army: t.garrison.length ? t.garrison : militia(G, t), human: G.players[t.owner].human, owner: t.owner, militia: !t.garrison.length };
    if (t.built.walls) siege = { hp: 260 * (FMAP[t.fid].mods.rangedTaken < 1 ? 1.5 : 1), style: FMAP[t.fid].wall, tower: 25 + 4 * Object.keys(t.built).length, towers: t.built.walls2 ? 3 : 1, moat: t.built.walls2 ? 50 + 3 * Object.keys(t.built).length : 0 };
  }
  // teren pola bitwy: z okolicy miejsca starcia (las, piasek, droga, skały, miasto)
  const bx = def.obj.x, by = def.obj.y, cnt = t => { let n = 0; for (let y = by - 2; y <= by + 2; y++) for (let x = bx - 2; x <= bx + 2; x++) if (x >= 0 && y >= 0 && x < MW && y < MH && G.tiles[y * MW + x] === t) n++; return n; };
  const terrain = def.kind === 'town' ? 'town' : isWater(G, bx, by) || h.boat ? 'water' : cnt(3) >= 7 ? 'forest' : cnt(4) >= 6 ? 'rocky' : G.tiles[by * MW + bx] === 5 || cnt(5) >= 8 ? 'sand' : G.tiles[by * MW + bx] === 6 || cnt(6) >= 8 ? 'snow' : G.tiles[by * MW + bx] === 7 || cnt(7) >= 8 ? 'steppe' : G.tiles[by * MW + bx] === 1 ? 'road' : 'grass';
  if (terrain === 'water') for (const s of [attSide, defSide]) if (s.hero) s.hero = { ...s.hero, machines: {} }; // na łodzi nie ma miejsca na machiny
  const res = await G.hooks.battle({ terrain, sides: [attSide, defSide], siege, seed: Math.floor(G.r() * 1e9), place: def.kind === 'town' ? def.obj.name : null });
  // strajk i fundusze działają też na mapie
  res.sides.forEach((s, i) => {
    const owner = [attSide, defSide][i].owner;
    if (owner >= 0 && s.goldGain) { G.players[owner].gold += s.goldGain; if (G.players[owner].human) msg(G, `Fundusze Unijne: +${s.goldGain} zł do skarbca.`); }
    const other = [attSide, defSide][1 - i].owner;
    if (s.strike && other >= 0) G.players[other].strike = true;
  });
  h.mana = res.sides[0].mana ?? h.mana; h.tmp = null; // fontanna i grill działają do najbliższej bitwy
  const defHero = def.kind === 'hero' ? def.obj : def.kind === 'town' ? heroInTown(G, def.obj) : null;
  if (defHero && res.sides[1].mana !== undefined) defHero.mana = res.sides[1].mana;
  if (defHero) defHero.tmp = null;
  // ucieczka: bohater znika z mapy (do ponownego najęcia), armia przepada; kapitulacja: płaci połowę wartości armii i wraca z nią do miasta
  const flee = (hero, army) => {
    const p = G.players[hero.owner];
    if (res.fled.kind === 'surrender') {
      const cost = Math.min(p.gold, Math.round(armyValue(army) * 0.5)), t = G.towns.find(t => t.owner === hero.owner && !heroInTown(G, t));
      if (t) { p.gold -= cost; leaveBoat(G, hero); hero.army = army; hero.x = t.x; hero.y = t.y; hero.saved = true; if (p.human) news(G, p, `${hero.name} kapituluje za ${cost} zł i wraca do miasta ${t.name} z armią.`); return; }
    }
    killHero(G, hero); hero.saved = true;
    if (p.human) news(G, p, `${hero.name} wycofuje się z polityki. Do najęcia ponownie w karczmie.`);
  };
  if (res.fled?.side === 0) { flee(h, res.survivors[0]); checkElim(G); return false; }
  if (res.fled?.side === 1 && defHero) flee(defHero, res.survivors[1]);
  h.army = res.survivors[0];
  if (res.winner === 0) {
    gainXp(G, h, res.lost[1] / 8);
    if (defHero && !defHero.saved && G.players[defHero.owner].human) news(G, G.players[defHero.owner], `${defHero.name} przegrywa z: ${h.name}.`);
    if (def.kind === 'hero' && !def.obj.saved) killHero(G, def.obj);
    if (def.kind === 'town') { const inside = heroInTown(G, def.obj); if (inside && !inside.saved) killHero(G, inside); def.obj.garrison = []; }
    if (defHero) delete defHero.saved;
    if (def.kind === 'obj') delete def.obj.guard;
    return true;
  }
  if (def.kind === 'hero') { def.obj.army = res.survivors[1]; gainXp(G, def.obj, res.lost[0] / 8); }
  else if (def.kind === 'town') { const inside = heroInTown(G, def.obj); if (inside) { inside.army = res.survivors[1]; gainXp(G, inside, res.lost[0] / 8); } else if (!defSide.militia) def.obj.garrison = res.survivors[1]; }
  else def.obj.guard.army = res.survivors[1];
  killHero(G, h);
  if (G.players[h.owner].human) msg(G, pick(MSG.lose, G.r));
  return false;
}

// Bohater wchodzi na pole (x,y) z obiektem. Zwraca true, jeśli stoi na nim po wszystkim.
export function agencyRecruit(G, o, h, n) {
  const p = G.players[h.owner], c = unitCost(UNITS[o.uid]), ur = unitRes(UNITS[o.uid]);
  n = Math.min(n, o.stock, Math.floor(p.gold / c), ...Object.entries(ur).map(([k, q]) => Math.floor((p.res[k] || 0) / q)));
  if (n <= 0 || !addUnits(h.army, o.uid, n)) return 0;
  p.gold -= n * c; payRes(p, ur, n); o.stock -= n;
  return n;
}
export async function interact(G, h, th) {
  const p = G.players[h.owner], who = p.human ? 'Twoja ekipa' : FMAP[p.fid].short;
  if (th.kind === 'hero') {
    if (th.obj.owner === h.owner) { if (p.human) await G.hooks.meet?.(h, th.obj); else aiHandOver(h, th.obj); return false; }
    await fight(G, h, th); checkElim(G); return false;
  }
  if (th.kind === 'town') {
    const t = th.obj;
    if (h.boat) { leaveBoat(G, h); h.mp = 0; } // desant na miasto: łódź zostaje przy nabrzeżu, koniec ruchu
    if (t.owner === h.owner) { h.x = t.x; h.y = t.y; if (!p.human) mergeGarrison(t, h); const nw = learnSpells(G, h, t); if (p.human && nw.length) msg(G, `${h.name} uczy się w sztabie: ${nw.map(id => SPELLS.find(q => q.id === id).name).join(', ')}.`); if (p.human) await G.hooks.townVisit?.(t); return true; }
    if (!(await fight(G, h, th))) { checkElim(G); return false; }
    const prev = G.players[t.owner];
    t.owner = h.owner; h.x = t.x; h.y = t.y;
    msg(G, fmt(pick(MSG.town, G.r), { who, what: t.name }));
    if (prev.human) news(G, prev, `Tracisz miasto ${t.name}! Ratusz przechodzi pod zarząd komisaryczny.`);
    checkElim(G);
    return true;
  }
  const o = th.obj;
  if (o.type === 'boat') {
    if (h.boat) return false;
    G.objects.splice(G.objects.indexOf(o), 1); h.boat = true; h.x = o.x; h.y = o.y;
    if (p.human) msg(G, `${h.name} wsiada do łodzi. Kapok obowiązkowy, kurs — na wyspy.`);
    return true;
  }
  if (o.type === 'flotsam') {
    if (o.guard && !(await fight(G, h, th))) return false;
    p.gold += o.amount; p.res[o.res] = (p.res[o.res] || 0) + 3; G.objects.splice(G.objects.indexOf(o), 1);
    if (p.human) msg(G, `Wyłowiona paczka: ${o.amount} zł i 3 ${RESN[o.res].icon}. Nadawca nieznany, zwrot niemożliwy.`);
    h.x = o.x; h.y = o.y; return true;
  }
  const ashore = !h.boat && isWater(G, o.x, o.y); // abordaż z brzegu: bohater zostaje na lądzie
  const moveTo = () => { if (ashore) return false; if (h.boat && !isWater(G, o.x, o.y)) { leaveBoat(G, h); h.mp = 0; } h.x = o.x; h.y = o.y; return true; }; // desant: łódź zostaje, koniec ruchu
  if (o.type === 'monster' && o.guard) { // bandy przy dużej przewadze uciekają albo chcą się przyłączyć
    const ratio = armyValue(h.army) / Math.max(1, armyValue(o.guard.army)), g = o.guard.army[0];
    const take = () => { G.objects.splice(G.objects.indexOf(o), 1); return moveTo(); };
    if (ratio > 7) { gainXp(G, h, armyValue(o.guard.army) / 16); if (p.human) msg(G, `${UNITS[g.uid].name} uciekają na widok twojej armii. Zostaje tylko kurz.`); return take(); }
    if (ratio > 3 - 0.5 * sk(h, 'dyplo')) {
      const cost = Math.round(armyValue(o.guard.army) * 0.6 * (1 - 0.2 * sk(h, 'dyplo'))), fits = h.army.length < 7 || h.army.some(a => a.uid === g.uid);
      const ok = fits && p.gold >= cost && (p.human ? await G.hooks.join?.(o, h, cost) : p.gold >= cost + 2500);
      if (ok && addUnits(h.army, g.uid, g.count)) { p.gold -= cost; if (p.human) msg(G, `${UNITS[g.uid].name} dołączają do armii. Umowa śmieciowa podpisana.`); return take(); }
    }
  }
  if (o.guard && !(await fight(G, h, th))) return false;
  if (!G.heroes.includes(h)) return false;
  if (o.type === 'monster') { G.objects.splice(G.objects.indexOf(o), 1); return moveTo(); }
  if (o.type === 'agency') {
    if (o.owner !== h.owner) { o.owner = h.owner; if (p.human) msg(G, `${AGENCY} przejęta. Umowy śmieciowe gotowe do podpisu.`); }
    if (p.human) await G.hooks.agency?.(o, h);
    else agencyRecruit(G, o, h, 9999);
    return false;
  }
  if (o.type === 'gold' || o.type === 'chest') {
    const xp = Math.round(o.amount * 0.015) * 50; // skrzynia: złoto albo doświadczenie; komputer bierze doświadczenie, gdy ma z czego żyć
    const learn = o.type === 'chest' && (p.human ? await G.hooks.choose?.('Skrzynia', 'W środku koperty. Można je zatrzymać albo rozdać ludziom i zyskać opinię dobrego gospodarza.', [`Zatrzymuję: ${o.amount} zł`, `Rozdaję: +${xp} doświadczenia`]) === 1 : p.gold > 6000);
    G.objects.splice(G.objects.indexOf(o), 1);
    if (learn) { gainXp(G, h, xp); if (p.human) msg(G, `Koperty rozdane: ${h.name} zyskuje ${xp} doświadczenia.`); }
    else { p.gold += o.amount; if (p.human) msg(G, fmt(pick(MSG.gold, G.r), { n: o.amount })); }
    h.x = o.x; h.y = o.y; return true;
  }
  if (o.type === 'bank') {
    const got = [`${o.gold} zł`, `5 ${RESN[o.res].icon}`]; p.gold += o.gold; p.res[o.res] = (p.res[o.res] || 0) + 5;
    if (o.art) { const a = freeArt(G); if (a) { applyArt(h, a); got.push(a.name); } }
    G.objects.splice(G.objects.indexOf(o), 1); gainXp(G, h, 600);
    if (p.human) msg(G, `Skarbiec Partii splądrowany: ${got.join(', ')}.`);
    h.x = o.x; h.y = o.y; return true;
  }
  if (o.type === 'art') {
    const a = ARTS.find(a => a.id === o.art);
    applyArt(h, a); G.objects.splice(G.objects.indexOf(o), 1);
    if (p.human) msg(G, `Artefakt: ${a.name} (${artText(a)}).`);
    h.x = o.x; h.y = o.y; return true;
  }
  if (o.type === 'res') {
    p.res[o.res] = (p.res[o.res] || 0) + o.amount; G.objects.splice(G.objects.indexOf(o), 1);
    if (p.human) msg(G, `${RESN[o.res].icon} +${o.amount} ${RESN[o.res].name.toLowerCase()}. ${pick(['Nikt nie pytał, skąd.', 'Leżało przy drodze, więc jest nasze.', 'Wpisano w koszty kampanii.'], G.r)}`);
    h.x = o.x; h.y = o.y; return true;
  }
  if (o.type === 'site') {
    const S = SITES[o.site], once = id => { if (o.seen.includes(id)) return false; o.seen.push(id); return true; };
    let got = null;
    if (o.site === 'silownia' && once(h.id)) { h.att++; got = '+1 atak'; }
    if (o.site === 'kurs' && once(h.id)) { h.def++; got = '+1 obrona'; }
    if (o.site === 'sondaz' && once(h.id)) { gainXp(G, h, 800); got = '+800 doświadczenia'; }
    if (o.site === 'rowery' && once(h.id + ':' + G.day)) { h.mp += 6; got = '+6 ruchu'; }
    if (o.site === 'metro') {
      const o2 = G.objects.find(q => q.id === o.pair), spot = o2 && D8.map(([dx, dy]) => [o2.x + dx, o2.y + dy]).find(([x, y]) => passable(G, x, y) && !thingAt(G, x, y));
      if (spot) { h.x = spot[0]; h.y = spot[1]; reveal(G); if (p.human) msg(G, `Linia ${o.line}: następna stacja — gdzieś indziej. Proszę uważać przy wysiadaniu.`); return false; }
    }
    if (o.site === 'quest') {
      const q = o.quest, txt = questText(q);
      if (o.done) { if (p.human) await G.hooks.info?.(S.name, 'Poseł już podziękował. Teraz zajmuje się „sprawami okręgu”.'); return false; }
      const ok = q.kind === 'res' ? (p.res[q.res] || 0) >= q.n : q.kind === 'gold' ? p.gold >= q.n : q.kind === 'level' ? h.level >= q.n : armyValue(h.army) >= q.n;
      if (!ok) { if (p.human) await G.hooks.info?.(S.name, `Poseł prosi: ${txt}. Wróć, gdy spełnisz prośbę.`); return false; }
      if (q.kind === 'res') p.res[q.res] -= q.n; if (q.kind === 'gold') p.gold -= q.n;
      o.done = true; p.gold += o.reward.gold; gainXp(G, h, o.reward.xp);
      const art = o.reward.art ? freeArt(G) : null; if (art) applyArt(h, art);
      if (p.human) await G.hooks.info?.(S.name, `Prośba spełniona (${txt}). Nagroda: ${[o.reward.gold ? o.reward.gold + ' zł' : '', o.reward.xp + ' doświadczenia', art ? art.name : ''].filter(Boolean).join(', ')}. Poseł zapewnia, że to nie łapówka, tylko „dieta”.`);
      return false;
    }
    if (o.site === 'areszt' && !o.freed) {
      const mine = G.heroes.filter(x => x.owner === p.id).length, spot = D8.map(([dx, dy]) => [o.x + dx, o.y + dy]).find(([x, y]) => passable(G, x, y) && !thingAt(G, x, y));
      if (mine < MAXH && spot) {
        o.freed = true; const pr = o.prisoner, nh = spawnHero(G, p, { x: spot[0], y: spot[1], garrison: [], built: {} }, [{ uid: FMAP[pr.fid].units[0].id, count: 12 }], pr.lid, pr.fid);
        gainXp(G, nh, 6000);
        if (p.human) await G.hooks.info?.(S.name, `${nh.name} wychodzi z aresztu („wszystko zostało wyjaśnione”) i dołącza do ciebie na poziomie ${nh.level}.`);
        return false;
      }
      if (p.human) msg(G, mine >= MAXH ? `Areszt: masz już ${MAXH} bohaterów — więcej partia nie utrzyma. Wróć, gdy ktoś odejdzie.` : 'Areszt: wokół celi nie ma wolnego miejsca — odsuń bohaterów.'); return false;
    }
    if (o.site === 'obelisk' && !(p.obelisks ||= []).includes(o.id)) { p.obelisks.push(o.id); got = `mapa skarbu odsłonięta w ${p.obelisks.length}/6`; if (p.human) G.hooks.puzzle?.(); }
    if (o.site === 'mlyn' && !o.taken) { const n = 3 + Math.floor(G.r() * 3); o.taken = true; p.res[o.res] = (p.res[o.res] || 0) + n; got = `+${n} ${RESN[o.res].icon}`; }
    if (o.site === 'drzewo' && once(h.id)) { gainXp(G, h, h.level * 1000 - h.xp); got = `poziom ${h.level}`; }
    if (o.site === 'fontanna' && !h.tmp?.luck) { (h.tmp ||= {}).luck = 1; got = '+1 szczęścia do najbliższej bitwy'; }
    if (o.site === 'grill' && !h.tmp?.morale) { (h.tmp ||= {}).morale = 1; got = '+1 morale do najbliższej bitwy'; }
    if (o.site === 'coach' && !o.seen.includes(h.id)) {
      const n = SKILLS.find(k => k.id === o.skill).name;
      if (sk(h, o.skill)) got = `${n} — ${h.name} już to umie, trener tylko się uśmiecha`;
      else if (Object.keys(h.skills || {}).length >= 8) got = `${n} — w głowie nie ma już miejsca (8 umiejętności)`;
      else { o.seen.push(h.id); learnSkill(h, o.skill); got = `nowa umiejętność: ${n}`; }
    }
    if (o.site === 'kapliczka' && !(h.spells ||= []).includes(o.spell)) { h.spells.push(o.spell); got = `nowy czar: ${SPELLS.find(q => q.id === o.spell).name}`; }
    if (o.site === 'ring' && once(h.id)) {
      const k = p.human ? await G.hooks.choose?.(S.name, 'Promotor gali proponuje kontrakt. Czego się uczysz?', ['+2 atak (cios z obrotu)', '+2 obrona (unik przed pytaniem)']) : h.def < h.att ? 1 : 0;
      if (k === 1) { h.def += 2; got = '+2 obrona'; } else { h.att += 2; got = '+2 atak'; }
    }
    if (o.site === 'stocznia') {
      const spot = D8.map(([dx, dy]) => [o.x + dx, o.y + dy]).find(([x, y]) => x >= 0 && y >= 0 && x < MW && y < MH && isWater(G, x, y) && !thingAt(G, x, y));
      if (!spot) { if (p.human) msg(G, `${S.name}: przy nabrzeżu już coś cumuje. Odpłyń, żeby zwodować następną łódź.`); return false; }
      if (p.gold < 1000 || (p.res.beton || 0) < 5) { if (p.human) await G.hooks.info?.(S.name, 'Łódź kosztuje 1000 zł i 5 🧱. Kasa pusta, stocznia dalej w likwidacji.'); return false; }
      if (p.human && (await G.hooks.choose?.(S.name, 'Szkutnik zbuduje łódź za 1000 zł i 5 🧱. Bohater wsiada od razu przy nabrzeżu.', ['Kupuję', 'Nie teraz'])) !== 0) return false;
      p.gold -= 1000; p.res.beton -= 5; h.boat = true; h.x = spot[0]; h.y = spot[1]; reveal(G);
      msg(G, `${S.name}: łódź zwodowana, ${h.name} na pokładzie. Szampan rozbity o burtę, burta lekko pękła.`); return false;
    }
    if (o.site === 'dotacje' && !o.taken) { o.taken = true; p.gold += 800; p.res.beton += 3; got = '+800 zł i 3 🧱'; }
    if (p.human) msg(G, got ? `${S.name}: ${got}.` : `${S.name}: ${pick(['Zamknięte, wróć w przyszłym tygodniu.', 'Już tu byłeś. Pani w okienku pamięta.', 'Brak wolnych terminów.'], G.r)}`);
    return false;
  }
  if (o.type === 'mine') {
    if (o.owner !== h.owner) {
      const name = MINES.find(m => m.id === o.mine).name;
      const txt = fmt(pick(MSG.mine, G.r), { who, what: name }), prev = G.players[o.owner];
      if (p.human) msg(G, txt); if (prev?.human) news(G, prev, p.human ? `${p.name} przejmuje: ${name}.` : txt);
      o.owner = h.owner;
    }
    return false; // kopalnia blokuje pole, bohater zostaje obok
  }
  return false;
}

// Ruch bohatera po ścieżce; onStep do animacji. Zwraca true, gdy zabrakło punktów ruchu przed celem
export async function walk(G, h, path, onStep) {
  for (const st of path) {
    const c = stepCost(G, st.x, st.y, h);
    if (!G.heroes.includes(h) || G.over) return;
    if (h.mp < c) return true;
    const th = thingAt(G, st.x, st.y), from = { x: h.x, y: h.y }; // skąd szedł: do animacji kroku
    if (th && G.players[h.owner].human) G.hooks.before?.(); // zapis tuż przed spotkaniem: odświeżenie w bitwie wraca tutaj
    h.mp -= c;
    if (h.boat && !th && !isWater(G, st.x, st.y)) { leaveBoat(G, h); h.x = st.x; h.y = st.y; h.mp = 0; if (h.owner === G.me) reveal(G); await onStep?.(h, from); return; } // zejście na ląd kończy ruch
    if (th) { await interact(G, h, th); await onStep?.(h, from); return; }
    h.x = st.x; h.y = st.y; if (h.owner === G.me) reveal(G);
    await onStep?.(h, from);
  }
}

// --- AI mapy ---
export function townDefense(G, t) {
  const inside = heroInTown(G, t);
  const g = inside || t.garrison.length ? armyValue(t.garrison) : armyValue(militia(G, t));
  return (g + (inside ? armyValue(inside.army) : 0)) * (t.built.walls ? 1.6 : 1);
}
function aiTown(G, p, t, recruitNow) {
  const order = ['d2', 'hall2', 'd3', 'guild1', 'smith', 'u1', 'market', 'horde', 'u2', 'd4', 'bank', 'u3', 'guild2', 'walls', 'hall3', 'walls2', 'u4', 'd5', 'd6', 'u5', 'guild3', 'u6'];
  for (const id of order) {
    const b = BUILDINGS.find(x => x.id === id);
    if (id === 'walls' && G.day < 10) continue;
    const extra = topUp(G, t, b); if (extra && p.gold >= extra + buildCost(G, b) + 3000) buyMissing(G, t, b); // nadwyżkę złota zamienia na brakujący beton
    if (canBuild(G, t, b)) { build(G, t, b); break; }
  }
  if (recruitNow) {
    const { army } = buyArmy(t.fid, p.gold, t.pool);
    for (const a of army) recruit(G, t, a.uid, a.count);
    const h = heroInTown(G, t), arm = h && h.owner === p.id ? h.army : t.garrison; // AI ulepsza od najwyższego poziomu
    if (h && h.owner === p.id && t.built.smith) for (const [k, c] of [['namiot', 750], ['furgonetka', 1000], ['wyrzutnia', 2500]]) if (!h.machines?.[k] && p.gold > c + 3000) { p.gold -= c; (h.machines ||= {})[k] = true; }
    [...arm.keys()].sort((a, b) => UNITS[arm[b].uid].tier - UNITS[arm[a].uid].tier).forEach(() => { for (let i = 0; i < arm.length; i++) if (canUpgrade(t, arm[i].uid) && p.gold > 1500) { upgradeStack(G, t, arm, i); break; } });
  }
}
// AI: ile wart jest obiekt dla bohatera (0 = nie warto)
function objValue(G, p, h, o, my) {
  if (o.guard && armyValue(o.guard.army) * 1.25 > my) return 0;
  const mn = o.type === 'mine' && MINES.find(m => m.id === o.mine);
  return (o.type === 'mine' ? (o.owner === p.id ? 0 : (mn.res ? mn.amount * RESN[mn.res].value : mn.income) * 12)
          : o.type === 'res' ? o.amount * RESN[o.res].value
          : o.type === 'art' ? 2500
          : o.type === 'bank' ? o.gold * 1.5
          : o.type === 'site' && o.site === 'areszt' ? (o.freed || G.heroes.filter(x => x.owner === p.id).length >= MAXH ? 0 : 4000)
          : o.type === 'site' && o.site === 'quest' ? (o.done || !(o.quest.kind === 'level' ? h.level >= o.quest.n : o.quest.kind === 'army' ? my >= o.quest.n : o.quest.kind === 'gold' ? p.gold >= o.quest.n + 3000 : (p.res[o.quest.res] || 0) >= o.quest.n) ? 0 : o.reward.gold + 2000)
          : o.type === 'site' ? ({ silownia: 1500, kurs: 1500, sondaz: 1200, rowery: 0, dotacje: o.taken ? 0 : 1600, mlyn: o.taken ? 0 : 1200, drzewo: 2500, ring: 2500,
              fontanna: h.tmp?.luck ? 0 : 400, grill: h.tmp?.morale ? 0 : 400, coach: sk(h, o.skill) || Object.keys(h.skills || {}).length >= 8 ? 0 : 1200, kapliczka: (h.spells || []).includes(o.spell) ? 0 : 1000 }[o.site] || 0) * (o.seen.includes(h.id) && !['dotacje', 'mlyn'].includes(o.site) ? 0 : 1)
          : o.type === 'monster' ? armyValue(o.guard.army) * 0.4 + (o.gate ? 1000 : 0) // straż w przejściu otwiera drogę dalej
          : o.type === 'agency' ? Math.min(p.gold, o.stock * unitCost(UNITS[o.uid])) * 0.5 + (o.owner === p.id ? 0 : 1500)
          : o.amount) || 0;
}
// AI na wodzie: najlepsze lądowanie przy celu nieosiągalnym pieszo (spoza Dland) albo paczka do wyłowienia; S — mapa odległości z łodzi
function seaTarget(G, p, h, S, Dland, my) {
  const comp = new Map(), shore = [];
  for (const k of S.keys()) { const x = k % MW, y = (k / MW) | 0; if (isWater(G, x, y)) continue; if (!comp.has(k)) { const id = k; flood(G, x, y).forEach(q => comp.set(q, id)); } shore.push(k); }
  let best = null;
  const offer = (x, y, v, d) => { const sc = v / (d + 3); if (sc > (best?.sc || 0)) best = { x, y, v, sc }; };
  for (const o of G.objects) {
    const i = o.y * MW + o.x;
    if (isWater(G, o.x, o.y)) { if (S.has(i)) offer(o.x, o.y, o.type === 'flotsam' && !o.guard ? o.amount * 1.5 : objValue(G, p, h, o, my), S.get(i).d); continue; }
    const c = comp.get(i); if (c === undefined || Dland.has(i)) continue;
    const v = objValue(G, p, h, o, my); if (!v) continue;
    for (const k of shore) if (comp.get(k) === c) { const x = k % MW, y = (k / MW) | 0, gap = Math.max(Math.abs(x - o.x), Math.abs(y - o.y)); offer(x, y, v / (1 + 0.1 * gap), S.get(k).d + 1.5 * gap); }
  }
  return best;
}
// siła bohatera w polu: wartość armii z premią za atak i obronę
export const force = h => armyValue(h.army) * (1 + 0.04 * (h.att + h.def));
// pomocnik oddaje wojsko głównemu bohaterowi; zostaje mu garstka najtańszych (bohater nie chodzi bez armii)
const spare = h => { const low = h.army.reduce((a, b) => unitCost(UNITS[b.uid]) < unitCost(UNITS[a.uid]) ? b : a, h.army[0]); return h.army.map(a => ({ uid: a.uid, count: a === low ? Math.max(0, a.count - 10) : a.count })).filter(a => a.count > 0); };
function aiHandOver(from, to) {
  for (const a of spare(from)) if (addUnits(to.army, a.uid, a.count)) from.army.find(q => q.uid === a.uid).count -= a.count;
  from.army = from.army.filter(a => a.count > 0);
}
// zagrożenia: wrodzy bohaterowie i ich zasięg (rywale nie ruszają się w tej turze, więc liczone raz)
function aiThreats(G, p) {
  const list = G.heroes.filter(e => e.owner !== p.id).map(e => ({ e, D: distMap(G, e), mp: mpFull(G, e) }));
  const turns = (q, x, y) => { const n = q.D.get(y * MW + x); return n && G.heroes.includes(q.e) ? Math.max(1, Math.ceil(n.d / q.mp)) : Infinity; }; // za ile dni tu dojdzie
  return {
    // czy silniejszy rywal dopadnie bohatera na tym polu w następnej turze (we własnym mieście pomagają mury i garnizon)
    risky(h, x, y, except) {
      const t = G.towns.find(t => t.x === x && t.y === y && t.owner === p.id), my = t ? (armyValue(t.garrison) + force(h)) * (t.built.walls ? 1.6 : 1) : force(h);
      return list.some(q => q.e !== except && force(q.e) > my * 1.3 && turns(q, x, y) <= 1);
    },
    // najgroźniejszy rywal, który w dwa dni może zdobyć miasto; without: obrona liczona bez tego bohatera
    onTown(t, without) {
      const inside = heroInTown(G, t), def = without && inside === without ? (t.garrison.length ? armyValue(t.garrison) : armyValue(militia(G, t))) * (t.built.walls ? 1.6 : 1) : townDefense(G, t);
      return list.map(q => ({ e: q.e, turns: turns(q, t.x, t.y) })).filter(q => q.turns <= 2 && force(q.e) * 1.1 > def).sort((a, b) => force(b.e) - force(a.e))[0];
    },
  };
}
export async function aiTurn(G, p, onStep) {
  const towns = G.towns.filter(t => t.owner === p.id);
  const weekEnd = G.day % 7 === 0 || G.day % 7 === 6;
  for (const t of towns) aiTown(G, p, t, weekEnd || heroInTown(G, t) || G.heroes.some(h => h.owner !== p.id && Math.max(Math.abs(h.x - t.x), Math.abs(h.y - t.y)) < 10));
  // AI: pierwszy bohater zawsze, drugi, gdy kasa pozwala (jak w Heroes — zbieracz surowców), trzeci na dużej mapie
  const mine = G.heroes.filter(h => h.owner === p.id);
  if (towns.length && (!mine.length ? p.gold >= ECON.heroCost : mine.length < (MW * MH > 2000 ? MAXH : 2) && G.day > 7 * mine.length && p.gold >= ECON.heroCost + 2000 + 2000 * mine.length)) {
    const t = towns.find(t => !heroInTown(G, t)), free = FMAP[p.fid].leaders.map((_, i) => i).filter(i => !mine.some(h => h.lid === i));
    if (t && free.length) { p.gold -= ECON.heroCost; spawnHero(G, p, t, [{ uid: FMAP[p.fid].units[0].id, count: 10 }], free[Math.floor(G.r() * free.length)]); aiTown(G, p, t, true); }
  }
  const T = aiThreats(G, p);
  for (const h of G.heroes.filter(h => h.owner === p.id).sort((a, b) => force(a) - force(b))) { // najpierw pomocnicy: zdążą oddać wojsko głównemu
    for (let guard = 0; guard < 8 && h.mp >= 1 && G.heroes.includes(h) && !G.over; guard++) {
      const D = distMap(G, h), my = armyValue(h.army);
      let best = null, bs = 0;
      const home = G.towns.find(t => t.owner === p.id && t.x === h.x && t.y === h.y), siege = home && T.onTown(home, h);
      const holds = siege && !T.risky(h, h.x, h.y); // stoi w zagrożonym mieście i jest w stanie je utrzymać
      const consider = (x, y, value, th) => {
        const n = D.get(y * MW + x); if (!n || !value) return;
        if (holds && th?.obj !== siege.e) return; // załoga nie wychodzi, chyba że na samego napastnika
        const sc = value * (T.risky(h, x, y, th?.obj) ? 0.15 : 1) / (n.d + 3);
        if (sc > bs) { bs = sc; best = { x, y, th }; }
      };
      for (const o of G.objects) {
        consider(o.x, o.y, objValue(G, p, h, o, my), { kind: 'obj', obj: o });
      }
      if (!h.boat) for (const o of G.objects) { // łódź albo stocznia, jeśli z wody da się dostać do czegoś wartościowego
        if (!(o.type === 'boat' || (o.site === 'stocznia' && p.gold >= 2500 && (p.res.beton || 0) >= 5)) || !D.has(o.y * MW + o.x)) continue;
        const spot = o.type === 'boat' ? [o.x, o.y] : D8.map(([dx, dy]) => [o.x + dx, o.y + dy]).find(([x, y]) => x >= 0 && y >= 0 && x < MW && y < MH && isWater(G, x, y) && !thingAt(G, x, y));
        const t = spot && seaTarget(G, p, h, distMap(G, { ...h, x: spot[0], y: spot[1], boat: true }), D, my);
        if (t) consider(o.x, o.y, t.v * 0.6, { kind: 'obj', obj: o });
      }
      if (h.boat) { // na wodzie: płyń do celu, a bez celu wysiądź na najbliższym brzegu
        const t = seaTarget(G, p, h, D, D, my);
        if (t) consider(t.x, t.y, t.v, null);
        else for (const [k, n] of D) if (!isWater(G, k % MW, (k / MW) | 0)) consider(k % MW, (k / MW) | 0, 1 / (n.d + 1), null);
      }
      for (const e of G.heroes) if (e.owner !== p.id && force(e) * 1.3 < force(h)) consider(e.x, e.y, armyValue(e.army) + 3000 + (G.towns.some(t => t.owner === p.id && T.onTown(t, h)?.e === e) ? 15000 : 0), { kind: 'hero', obj: e }); // napastnik pod własnym miastem najpierw
      const main = G.heroes.filter(q => q.owner === p.id && q !== h && !q.boat && !h.boat).sort((a, b) => force(b) - force(a))[0];
      if (main && force(main) > force(h)) { const v = armyValue(spare(h)); if (v > 2000) consider(main.x, main.y, v * 0.6, { kind: 'hero', obj: main }); } // wojsko dla głównego bohatera
      for (const t of G.towns) {
        if (t.owner !== p.id) { if (townDefense(G, t) * 1.3 < my && (G.day >= level(G).rush || G.players[t.owner].neutral)) consider(t.x, t.y, 25000, { kind: 'town', obj: t }); } // stolice graczy dopiero od 2. tygodnia
        else if (!heroInTown(G, t)) { // wróć po rekrutów, jeśli jest za co ich kupić
          const can = Object.entries(t.pool).reduce((v, [uid, n]) => v + n * unitCost(UNITS[uid]), 0);
          const worth = Math.min(can, p.gold) + armyValue(t.garrison), foe = T.onTown(t), n = D.get(t.y * MW + t.x);
          const saves = foe && n && n.d <= h.mp + (foe.turns - 1) * mpFull(G, h) && (armyValue(t.garrison) + force(h)) * (t.built.walls ? 1.6 : 1) * 1.2 > force(foe.e); // zdąży i pomoże utrzymać
          consider(t.x, t.y, saves ? 20000 + worth : worth > 1500 ? worth * 0.6 : 0, { kind: 'town', obj: t });
        }
      }
      if (!holds && T.risky(h, h.x, h.y) && (!best || T.risky(h, best.x, best.y, best.th?.obj) || D.get(best.y * MW + best.x).d > h.mp)) { // odwrót: najbliższe bezpieczne pole, najchętniej własne miasto
        let run = null, rs = Infinity;
        for (const [k, n] of D) {
          const x = k % MW, y = (k / MW) | 0; if (!n.d || n.d > h.mp) continue;
          const th = thingAt(G, x, y), own = th?.kind === 'town' && th.obj.owner === p.id, sc = n.d - (own ? 10 : 0);
          if ((!th || own) && sc < rs && !T.risky(h, x, y)) { rs = sc; run = { x, y }; }
        }
        if (run) { await walk(G, h, pathFrom(D, run.x, run.y), onStep); break; }
      }
      if (!best) break;
      const path = pathFrom(D, best.x, best.y);
      if (!path.length) break;
      await walk(G, h, path, onStep);
    }
  }
  for (const t of towns) if (t.owner === p.id) aiTown(G, p, t, heroInTown(G, t) && heroInTown(G, t).owner === p.id);
}
export { unitStats };

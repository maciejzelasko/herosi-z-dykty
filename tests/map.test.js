// Testy mapy i komputerowego rywala: `npm test`
import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../js/map.js';
import { createBattle, autoBattle, survivors, lostValue } from '../js/battle.js';
import { FACTIONS, FMAP, CAMPAIGN } from '../js/data.js';

const battle = cfg => { const b = createBattle(cfg); autoBattle(b); return { winner: b.winner, survivors: [survivors(b, 0), survivors(b, 1)], lost: [lostValue(b, 0), lostValue(b, 1)], sides: b.sides.map(s => ({ goldGain: s.goldGain, strike: s.strike, mana: s.hero ? s.mana : undefined })), fled: b.fled }; };
const game = o => { const G = M.newGame({ humanFid: 'kod', ...o }); G.hooks = { battle }; return G; };
const unit = (fid, i) => FMAP[fid].units[i].id;
// pusta łąka: miasto komputera (gracz 1) i bohaterowie obu stron w podanych miejscach
function arena(heroes) {
  const G = game({ opponents: 1, seed: 5 }), t = G.towns.find(t => t.owner === 1);
  G.tiles.fill(0); G.objects = []; G.blockedTiles.clear(); G.day = 3; G.heroes = [];
  G.towns = [G.towns.find(q => q.owner === 0), t]; M.placeTown(G, t, 20, 14); t.garrison = []; t.pool = {}; G.players[1].gold = 0;
  const hs = heroes.map(([owner, x, y, count]) => M.spawnHero(G, G.players[owner], { x, y, garrison: [], built: {}, owner }, [{ uid: unit(G.players[owner].fid, 1), count }], owner));
  return { G, t, hs, p: G.players[1] };
}
const at = (h, o) => h.x === o.x && h.y === o.y;

const D8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]], key = (x, y) => x + ',' + y;
// pola, na które wejdzie bohater spod bramy pierwszego miasta, omijając wszystko, co stoi na mapie (poza tym, co przepuści `through`)
function walkable(G, through = () => false) {
  const at = new Map([...G.objects, ...G.towns].map(o => [key(o.x, o.y), o])), seen = new Set(), q = [[G.towns[0].x, G.towns[0].y + 1]];
  while (q.length) { const [x, y] = q.pop(), k = key(x, y), o = at.get(k); if (seen.has(k) || !M.passable(G, x, y) || (o && !through(o))) continue; seen.add(k); for (const [a, b] of D8) q.push([x + a, y + b]); }
  return seen;
}
const maps = [...Array.from({ length: 90 }, (_, i) => [i + 1, { seed: (i + 1) * 31, opponents: 1 + i % 3, size: ['mala', 'srednia', 'duza'][(i / 3 | 0) % 3] }]), ...CAMPAIGN.map(m => [m.name, { ...m, humanFid: m.fid, goalGold: m.gold }])].map(([id, o]) => { const G = game(o); return [id, G, M.MW, M.MH]; });
const next = (seen, o) => D8.some(([a, b]) => seen.has(key(o.x + a, o.y + b)));

test('układ mapy: wszędzie da się dojść, drogi są puste, straże nie stoją na kupie', () => {
  for (const [id, G, w, h] of maps) {
    M.setSize(w, h);
    const wet = o => G.tiles[o.y * M.MW + o.x] === 2, seen = walkable(G, o => o.gate), isles = [];
    for (const t of G.towns) assert.ok(seen.has(key(t.x, t.y + 1)), `${id}: brak dojścia do ${t.name}`);
    for (const o of G.objects) {
      if (wet(o)) continue;
      if (G.tiles[o.y * M.MW + o.x] === 1) assert.ok(o.gate, `${id}: ${o.type} ${o.site || ''} na drodze`);
      if (!o.gate && !next(seen, o)) isles.push(o);
      if (o.guard) assert.ok(!G.objects.some(q => q !== o && q.guard && !wet(q) && Math.max(Math.abs(q.x - o.x), Math.abs(q.y - o.y)) < 2), `${id}: straże obok siebie`);
    }
    assert.ok(isles.length <= 3 && isles.every(o => D8.concat(D8.map(([a, b]) => [2 * a, 2 * b])).some(([a, b]) => G.tiles[(o.y + b) * M.MW + o.x + a] === 2)), `${id}: niedostępne poza wyspami: ${isles.map(o => o.type + key(o.x, o.y))}`);
    for (let y = 1; y < M.MH - 1; y++) for (let x = 1; x < M.MW - 1; x++) if (G.tiles[y * M.MW + x] === 1) assert.ok(D8.filter(([a, b]) => M.passable(G, x + a, y + b)).length >= 2, `${id}: droga donikąd ${x},${y}`);
  }
});

test('strefa startowa: komplet kopalń w środku, wyjścia tylko przez straż', () => {
  for (const [id, G, w, h] of maps) {
    M.setSize(w, h);
    const seen = walkable(G);
    for (const t of G.towns.slice(1)) assert.ok(!seen.has(key(t.x, t.y + 1)), `${id}: ${t.name} dostępne z pominięciem straży`);
    const mines = G.objects.filter(o => o.type === 'mine' && next(seen, o)).map(o => o.mine);
    assert.ok(mines.includes('betoniarnia') && mines.includes('kiosk'), `${id}: brakuje kopalni startowej`);
    assert.ok(G.objects.filter(o => o.gate && next(seen, o)).length >= 2, `${id}: tylko jedno wyjście`);
    assert.equal(G.objects.filter(o => o.site === 'obelisk').length, 6);
    assert.ok(M.passable(G, G.grail.x, G.grail.y) && !M.thingAt(G, G.grail.x, G.grail.y));
    for (const o of G.objects) if (o.site === 'metro') assert.ok(G.objects.some(q => q.id === o.pair));
  }
});

test('komputer gra 30 dni bez błędów i z poprawnym stanem', async () => {
  for (let seed = 1; seed <= 9; seed++) {
    const G = game({ seed, humanFid: FACTIONS[seed % FACTIONS.length].id, opponents: 1 + seed % 3, size: ['mala', 'srednia', 'duza'][seed % 3] });
    G.players[0].human = false;
    for (let d = 0; d < 30 && !G.over; d++) {
      for (const p of G.players) if (p.alive && !p.neutral && !G.over) await M.aiTurn(G, p);
      for (const h of G.heroes) { assert.ok(h.army.length && h.army.every(a => a.count > 0), 'bohater bez armii'); assert.ok(h.army.length <= 7); }
      for (const p of G.players) { assert.ok(p.gold >= 0, 'dług'); assert.ok(G.heroes.filter(h => h.owner === p.id).length <= M.MAXH); }
      M.newDay(G);
    }
  }
});

test('bohater wraca bronić zagrożonego miasta i w nim zostaje', async () => {
  const { G, t, hs, p } = arena([[0, 20, 24, 150], [1, 14, 14, 130]]);
  await M.aiTurn(G, p); assert.ok(at(hs[1], t), 'nie wrócił');
  hs[1].mp = 18; G.objects.push({ id: 999, x: 24, y: 14, type: 'gold', amount: 1000 });
  await M.aiTurn(G, p); assert.ok(at(hs[1], t), 'wyszedł z oblężonego miasta');
});

test('słabszy bohater ucieka poza zasięg silniejszego', async () => {
  const { G, hs, p } = arena([[0, 8, 14, 900], [1, 12, 14, 20]]);
  await M.aiTurn(G, p);
  const n = M.distMap(G, hs[0]).get(hs[1].y * M.MW + hs[1].x);
  assert.ok(G.heroes.includes(hs[1]) && (!n || n.d > M.mpFull(G, hs[0])), 'został w zasięgu');
});

test('pomocnik oddaje wojsko głównemu bohaterowi', async () => {
  const { G, hs, p } = arena([[1, 12, 10, 200], [1, 15, 10, 60]]);
  await M.aiTurn(G, p);
  assert.equal(hs[0].army[0].count, 250); assert.equal(hs[1].army[0].count, 10);
});

test('marsz: walk mówi, czy zabrakło ruchu przed celem', async () => {
  const { G, hs } = arena([[1, 5, 10, 50]]), h = hs[0], go = async x => { const D = M.distMap(G, h); return M.walk(G, h, M.pathFrom(D, x, 10)); };
  assert.equal(await go(30), true); assert.ok(h.x > 5 && h.x < 30);
  h.mp = 18; assert.equal(await go(h.x + 2), undefined);
});

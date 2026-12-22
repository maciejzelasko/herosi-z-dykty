// Testy mapy i komputerowego rywala: `npm test`
import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../js/map.js';
import { createBattle, autoBattle, survivors, lostValue } from '../js/battle.js';
import { FACTIONS, FMAP } from '../js/data.js';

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

test('każde miasto osiągalne lądem', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const G = game({ seed, opponents: 1 + seed % 3, size: ['mala', 'srednia', 'duza'][seed % 3] }), seen = new Set(), q = [[G.towns[0].x, G.towns[0].y]];
    while (q.length) { const [x, y] = q.pop(), k = x + ',' + y; if (seen.has(k) || !M.passable(G, x, y)) continue; seen.add(k); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) q.push([x + a, y + b]); }
    for (const t of G.towns) assert.ok(seen.has(t.x + ',' + t.y), `ziarno ${seed}: ${t.name}`);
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

// Gra na zmianę, cele kampanii, dylematy tygodnia i zapis z pliku
import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../js/map.js';
import { checkSave } from '../js/save.js';
import { score, title, addFame, readFame, FAME } from '../js/score.js';
import { BUILDINGS, CAMPAIGN, DILEMMAS, FMAP, GOALS } from '../js/data.js';

const save = G => ({ ...JSON.parse(JSON.stringify({ ...G, hooks: undefined, r: undefined, tiles: [...G.tiles], fog: [...G.fog], fogs: G.fogs && Object.fromEntries(Object.entries(G.fogs).map(([k, f]) => [k, [...f]])), blockedTiles: [...G.blockedTiles] })) });
const two = o => M.newGame({ humanFid: 'kod', rivals: [{ fid: 'fem', lid: 2 }], opponents: 1, seed: 5, size: 'mala', ...o });

test('gra na zmianę: osobne frakcje, przywódcy i mgła, wygrywa ostatni gracz', () => {
  const G = two(); assert.deepEqual(G.players.map(p => p.human), [true, true, false, false]);
  assert.equal(G.players[1].fid, 'fem'); assert.equal(G.heroes[1].name, FMAP.fem.leaders[2].name); assert.notEqual(G.players[2].fid, 'fem');
  const [a, b] = G.towns, seen = t => G.fog[t.y * M.MW + t.x];
  assert.ok(seen(a) && !seen(b)); M.setMe(G, 1); assert.ok(seen(b) && !seen(a)); M.setMe(G, 0); assert.ok(seen(a) && !seen(b));
  assert.deepEqual(two({ opponents: 0 }).players.map(p => p.human), [true, true, false]);
});

test('gra na zmianę: odpadnięcie jednego gracza nie kończy gry, wiadomość czeka na jego turę', async () => {
  const G = two(), [h, foe] = G.heroes, t = G.towns[1]; foe.x = 1; foe.y = 1;
  G.hooks = { battle: cfg => ({ winner: 0, survivors: [cfg.sides[0].army, []], lost: [0, 100], sides: [{}, {}] }) };
  await M.interact(G, h, { kind: 'town', obj: t }); assert.equal(t.owner, 0); assert.equal(G.over, null); assert.match(G.players[1].news[0], /Tracisz miasto/);
  await M.interact(G, h, { kind: 'hero', obj: foe }); assert.equal(G.players[1].alive, false); assert.equal(G.over, null);
  G.heroes = [h]; G.towns.forEach(q => { q.owner = 0; }); G.objects = []; G.heroes.push({ ...foe, id: 999, owner: 2 });
  await M.interact(G, h, { kind: 'hero', obj: G.heroes[1] }); assert.equal(G.over, 'win'); assert.equal(G.winner, 0);
});

test('cele: większość miast i przetrwanie do terminu', () => {
  const G = M.newGame({ humanFid: 'fem', goal: 'miasta', goalTowns: 2, days: 9, seed: 3 }); M.newDay(G); assert.equal(G.over, null);
  G.towns.at(-1).owner = 0; M.newDay(G); assert.equal(G.over, 'win');
  const S = M.newGame({ humanFid: 'front', goal: 'przetrwaj', days: 3, seed: 3 }); M.newDay(S); M.newDay(S); assert.equal(S.over, null); M.newDay(S); assert.equal(S.over, 'win');
  for (const m of CAMPAIGN) assert.ok(GOALS[m.goal] && FMAP[m.fid] && (m.goal !== 'miasta' || m.towns) && (m.goal !== 'przetrwaj' || m.days), m.name);
  assert.equal(new Set(CAMPAIGN.map(m => m.fid)).size, 7);
});

test('dylemat: pojawia się czwartego dnia tygodnia, nie można wydać więcej, niż się ma', () => {
  const G = M.newGame({ humanFid: 'kod', seed: 3 }), p = G.players[0]; for (let i = 0; i < 3; i++) M.newDay(G);
  assert.ok(DILEMMAS.some(d => d.id === p.dilemma));
  p.gold = 100; assert.equal(M.choose(G, p, { gold: -500 }), false); assert.equal(p.gold, 100); assert.ok(p.dilemma);
  assert.equal(M.choose(G, p, { gold: -100, res: { beton: 2 }, recruits: 5, morale: 1 }), true); assert.equal(p.gold, 0); assert.equal(p.dilemma, null); assert.equal(G.heroes[0].tmp.morale, 1);
  for (const d of DILEMMAS) assert.ok(d.opts.some(o => M.canChoose({ gold: 0, res: {} }, o)), `${d.id}: bez wyjścia dla biednego`);
});

test('zapis z pliku: prawdziwy przechodzi, uszkodzony i złośliwy nie', () => {
  const G = two(); for (let i = 0; i < 8; i++) M.newDay(G); const ok = save(G); assert.ok(checkSave(ok));
  const bad = f => { const S = save(G); f(S); return checkSave(S); };
  for (const f of [S => { S.tiles.pop(); }, S => { S.players[0].color = 'red;x'; }, S => { S.players[0].gold = '<img src=x>'; }, S => { S.heroes[0].name = '<b>x</b>'; }, S => { S.towns[0].garrison = [{ uid: 'nie_ma', count: 1 }]; }, S => { S.heroes[0].x = 999; }, S => { S.me = 2; }, S => { S.hist[0][0] = '1'; }, S => { S.hist[2].pop(); }]) assert.equal(bad(f), null, String(f));
  for (const v of [null, 5, {}, []]) assert.equal(checkSave(v), null);
});

test('gra na 3 i 4 osoby: osobne frakcje, mgła i dylematy, komputer też gra, zapis przechodzi', async () => {
  for (const [n, opponents] of [[3, 1], [4, 0]]) {
    const G = M.newGame({ humanFid: 'kod', rivals: ['fem', 'pis', 'janusz'].slice(0, n - 1).map(fid => ({ fid, lid: 1 })), opponents, seed: 8, size: 'srednia' });
    G.hooks = { battle: cfg => ({ winner: 0, survivors: [cfg.sides[0].army, []], lost: [0, 100], sides: [{}, {}] }) };
    assert.equal(G.players.filter(p => p.human).length, n); assert.equal(new Set(G.players.map(p => p.fid)).size, n + opponents + 1);
    for (let d = 0; d < 9; d++) {
      for (let i = 0; i < n; i++) { M.setMe(G, i); const t = G.towns.find(q => q.owner === i); assert.ok(G.fog[t.y * M.MW + t.x]); }
      if (d === 0) for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const t = G.towns.find(q => q.owner === j); assert.equal(!!G.fogs[i]?.[t.y * M.MW + t.x] || (i === G.me && !!G.fog[t.y * M.MW + t.x]), i === j, `gracz ${i} widzi miasto ${j}`); }
      for (const p of G.players) if (!p.human && p.alive) await M.aiTurn(G, p);
      M.setMe(G, 0); M.newDay(G);
      if (G.day === 4) assert.ok(G.players.slice(0, n).every(p => !p.alive || p.dilemma));
    }
    assert.equal(G.hist.length, 9); assert.ok(G.hist.every(r => r.length === n + opponents)); assert.ok(checkSave(save(G)));
  }
});

test('Galeria sław: punkty, kolejność, limit i uszkodzona pamięć', () => {
  const g = { day: 40, difficulty: 'normalny', size: 'srednia', rivals: 2 }, s = score(g);
  for (const o of [{ day: 60 }, { difficulty: 'latwy' }, { size: 'mala' }, { rivals: 1 }]) assert.ok(score({ ...g, ...o }) < s);
  assert.ok(score({ ...g, day: 999 }) > 0); assert.notEqual(title(0), title(9999));
  let l = []; for (let i = 1; i <= FAME; i++) l = addFame(l, { pts: i * 10 }).list;
  assert.equal(addFame(l, { pts: 5 }).place, 0); assert.equal(addFame(l, { pts: 55 }).place, 6); assert.equal(addFame(l, { pts: 55 }).list.length, FAME);
  for (const v of [null, '{', '{}', '[null,{"pts":"x"}]']) assert.deepEqual(readFame(v), []);
});

test('banda dzieli się na 2–4 oddziały bez zmiany liczebności, po bitwie wraca jako jedna grupa', async () => {
  for (let id = 1; id < 9; id++) for (const n of [1, 2, 3, 7, 40]) { const s = M.split([{ uid: 'golebie', count: n }], id); assert.equal(s.reduce((v, a) => v + a.count, 0), n); assert.ok(s.length <= 4 && s.every(a => a.count > 0)); if (n > 6) assert.ok(s.length > 1); }
  const G = M.newGame({ humanFid: 'kod', seed: 3 }), h = G.heroes[0], o = G.objects.find(q => q.type === 'monster'); let seen;
  o.guard = { fid: 'neutral', army: [{ uid: 'golebie', count: 90 }] };
  G.hooks = { battle: cfg => { seen = cfg.sides[1].army; return { winner: 1, survivors: [[], [{ uid: 'golebie', count: 50 }]], lost: [100, 0], sides: [{}, {}] }; } };
  await M.interact(G, h, { kind: 'obj', obj: o }); assert.ok(seen.length > 1); assert.deepEqual(o.guard.army, [{ uid: 'golebie', count: 50 }]);
});

test('skrzynia: złoto albo doświadczenie', async () => {
  for (const pick of [0, 1]) {
    const G = M.newGame({ humanFid: 'kod', seed: 3 }), h = G.heroes[0], p = G.players[0], g = p.gold, o = { id: 9999, x: h.x, y: h.y, type: 'chest', amount: 1000 }; G.objects.push(o);
    G.hooks = { choose: async () => pick }; await M.interact(G, h, { kind: 'obj', obj: o });
    assert.equal(p.gold - g, pick ? 0 : 1000); assert.equal(h.xp, pick ? 750 : 0); assert.ok(!G.objects.includes(o));
  }
});

test('bazar dokupuje dokładnie tyle surowców, ile brakuje do budowy', () => {
  const G = M.newGame({ humanFid: 'kod', opponents: 1, seed: 9, size: 'mala' }), p = G.players[0], t = G.towns.find(t => t.owner === 0), b = BUILDINGS.find(b => b.id === 'd4');
  Object.assign(t.built, { d1: 1, d2: 1, d3: 1 }); t.builtToday = false; p.res = { beton: 4, paliwo: 3, lajki: 0 }; p.gold = 4199; // brakuje 6 betonu po 200 zł, budynek kosztuje 3000
  assert.equal(M.topUp(G, t, b), 0); t.built.market = 1;
  assert.equal(M.topUp(G, t, b), 0); p.gold = 4200;
  assert.equal(M.topUp(G, t, b), 1200); assert.ok(M.buyMissing(G, t, b) && M.build(G, t, b));
  assert.deepEqual([p.gold, p.res], [0, { beton: 0, paliwo: 0, lajki: 0 }]);
});

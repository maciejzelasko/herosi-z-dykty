// Gra na zmianę, cele kampanii, dylematy tygodnia i zapis z pliku
import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../js/map.js';
import { checkSave } from '../js/save.js';
import { CAMPAIGN, DILEMMAS, FMAP, GOALS } from '../js/data.js';

const save = G => ({ ...JSON.parse(JSON.stringify({ ...G, hooks: undefined, r: undefined, tiles: [...G.tiles], fog: [...G.fog], blockedTiles: [...G.blockedTiles] })) });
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
  for (const f of [S => { S.tiles.pop(); }, S => { S.players[0].color = 'red;x'; }, S => { S.players[0].gold = '<img src=x>'; }, S => { S.heroes[0].name = '<b>x</b>'; }, S => { S.towns[0].garrison = [{ uid: 'nie_ma', count: 1 }]; }, S => { S.heroes[0].x = 999; }, S => { S.me = 2; }]) assert.equal(bad(f), null, String(f));
  for (const v of [null, 5, {}, []]) assert.equal(checkSave(v), null);
});

// Test balansu: AI kontra AI, każdy z każdym, z zamianą stron.
// Przeglądarka: w konsoli `testBalansu()`. Node: `node js/balance.js [bitew_na_parę]`.
import { FACTIONS, FMAP, unitCost } from './data.js';
import { createBattle, autoBattle, mulberry } from './battle.js';

export const BAL = { weekGold: 8000, scale: 3 }; // scale: armia jak z kilku miast — mniej skoków na pojedynczych jednostkach T6

// Zakup proporcjonalny (ta sama część przyrostu każdego poziomu), reszta złota od góry.
// Tego samego używa AI na mapie. Proporcja zamiast „od góry” — inaczej premia złota działa progami (cały T6 albo nic).
export function buyArmy(fid, gold, avail) {
  const units = [...FMAP[fid].units].reverse(), cnt = {};
  const full = units.reduce((v, u) => v + (avail[u.id] || 0) * unitCost(u), 0);
  const frac = full ? Math.min(1, gold / full) : 0;
  for (const u of units) { cnt[u.id] = Math.floor((avail[u.id] || 0) * frac); gold -= cnt[u.id] * unitCost(u); }
  for (const u of units) { const n = Math.min((avail[u.id] || 0) - cnt[u.id], Math.floor(gold / unitCost(u))); cnt[u.id] += n; gold -= n * unitCost(u); }
  return { army: units.filter(u => cnt[u.id] > 0).map(u => ({ uid: u.id, count: cnt[u.id] })), gold };
}

// Armia po `weeks` tygodniach rozwoju (ekonomia frakcji wpływa na budżet)
export function testArmy(fid, weeks, jitter = 1) {
  const f = FMAP[fid], avail = {};
  for (const u of f.units) avail[u.id] = u.growth * weeks * BAL.scale;
  return buyArmy(fid, Math.round(weeks * BAL.scale * BAL.weekGold * jitter * (f.mods.income || 1)), avail).army;
}

export function simulate(fa, fb, weeks, seed, la = 0, lb = 0) {
  const r = mulberry(seed * 7919); // budżet każdej strony ±15% — w prawdziwej grze armie nigdy nie są równe
  const side = (fid, lid) => ({ fid, hero: { name: FMAP[fid].leaders[lid].name, lid, att: weeks, def: weeks, level: weeks }, army: testArmy(fid, weeks, 0.85 + 0.3 * r()) });
  return autoBattle(createBattle({ sides: [side(fa, la), side(fb, lb)], seed }));
}

export function testBalansu(perPair = 40, log = console.log) {
  const ids = FACTIONS.map(f => f.id), win = {}, games = {}, lw = {}, lg = {};
  ids.forEach(i => { win[i] = 0; games[i] = 0; });
  let seed = 1;
  // przywódcy rotują: każda para gra wszystkimi kombinacjami przywódców (8×8), strony zamieniane
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
    for (let k = 0; k < perPair; k++) {
      const swap = k % 2, a = swap ? ids[j] : ids[i], b = swap ? ids[i] : ids[j], m = Math.floor(k / 2), NL = FMAP[a].leaders.length, la = m % NL, lb = Math.floor(m / NL) % NL;
      const w = simulate(a, b, 1 + (m % 4), seed++, la, lb), wa = w === 0;
      win[wa ? a : b]++; games[a]++; games[b]++;
      for (const [f, l, won] of [[a, la, wa], [b, lb, !wa]]) { const key = f + l; lw[key] = (lw[key] || 0) + won; lg[key] = (lg[key] || 0) + 1; }
    }
  }
  const rows = ids.map(id => ({ frakcja: FMAP[id].name, wygrane: win[id], bitwy: games[id], proc: +(100 * win[id] / games[id]).toFixed(1),
    przywodcy: FMAP[id].leaders.map((L, l) => ({ name: L.name, proc: +(100 * lw[id + l] / lg[id + l]).toFixed(1) })) }));
  log(`Test balansu: ${perPair} bitew na parę (z zamianą stron), ${ids.length * (ids.length - 1) / 2 * perPair} bitew`);
  rows.forEach(r => log(`${r.frakcja.padEnd(28)} ${String(r.proc).padStart(5)}%   ` + r.przywodcy.map(p => `${p.name} ${p.proc}%`).join(' · ')));
  return rows;
}

if (typeof window !== 'undefined') window.testBalansu = testBalansu;
if (typeof process !== 'undefined' && process.argv?.[1]?.endsWith('balance.js')) testBalansu(+process.argv[2] || 100);

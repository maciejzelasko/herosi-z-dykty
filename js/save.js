// Sprawdzenie zapisu wczytanego z pliku: plik może pochodzić od kogokolwiek, a jego teksty trafiają do HTML
import { FMAP, UNITS, DIFF, GOALS, CAMPAIGN } from './data.js';

const plain = v => typeof v === 'string' ? !/[<>"]/.test(v) : v === null || typeof v !== 'object' || Object.entries(v).every(([k, q]) => plain(k) && plain(q));
const army = a => Array.isArray(a) && a.length <= 7 && a.every(q => UNITS[q.uid] && Number.isInteger(q.count) && q.count > 0);
const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
// zwraca zapis albo null, gdy to nie jest cały i bezpieczny stan gry
export function checkSave(S) {
  try {
    const n = S.mw * S.mh, on = o => int(o.x, 0, S.mw - 1) && int(o.y, 0, S.mh - 1) && Number.isInteger(o.id), own = o => int(o.owner, 0, S.players.length - 1);
    const ok = plain(S) && int(S.mw, 20, 100) && int(S.mh, 20, 100) && S.tiles.length === n && S.tiles.every(t => int(t, 0, 7)) && (S.fog === null || S.fog.length === n)
      && Object.values(S.fogs || {}).every(f => f.length === n) && int(S.day, 1, 1e5) && Number.isFinite(S.seed) && DIFF[S.difficulty] && GOALS[S.goal]
      && S.players.length > 1 && S.players.every((p, i) => p.id === i && (p.neutral || FMAP[p.fid]) && Number.isFinite(p.gold) && p.res && /^#[0-9a-f]{6}$/i.test(p.color))
      && int(S.humans ?? 1, 1, 4) && S.players[S.me ?? 0].human && (S.mission == null || CAMPAIGN[S.mission])
      && S.towns.length > 0 && S.towns.every(t => on(t) && own(t) && FMAP[t.fid] && army(t.garrison) && t.built && t.pool)
      && S.heroes.every(h => on(h) && own(h) && FMAP[h.fid]?.leaders[h.lid || 0] && army(h.army))
      && S.objects.every(o => on(o) && (!o.guard || army(o.guard.army))) && (S.hist || []).every(r => r.length === S.players.filter(p => !p.neutral).length && r.every(Number.isFinite)) && Array.isArray(S.blockedTiles) && Array.isArray(S.log);
    return ok ? S : null;
  } catch { return null; }
}

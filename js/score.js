// Punkty za wygraną, tytuły i Galeria sław (bez DOM)
const LV = { latwy: 0.7, normalny: 1, trudny: 1.4, ekspert: 1.8 }, SZ = { mala: 0.8, srednia: 1, duza: 1.25 };
// szybciej, trudniej, na większej mapie i z większą liczbą rywali = więcej punktów
export const score = g => Math.round(Math.max(20, 220 - g.day) * (LV[g.difficulty] || 1) * (SZ[g.size] || 1) * (0.8 + 0.2 * g.rivals));
const TITLES = [[0, 'Radny Osiedlowy'], [70, 'Sołtys'], [110, 'Wójt z Przypadku'], [150, 'Starosta'], [200, 'Marszałek Województwa'], [260, 'Minister bez Teki'], [330, 'Premier z Nadania'], [420, 'Naczelnik Państwa'], [520, 'Cesarz Trzech Kiosków']];
export const title = n => TITLES.findLast(([min]) => n >= min)[1];
export const FAME = 10;
// lista posortowana i przycięta; miejsce nowego wpisu (0 = nie zmieścił się)
export function addFame(list, e) {
  const l = [...list, e].sort((a, b) => b.pts - a.pts).slice(0, FAME); return { list: l, place: l.indexOf(e) + 1 };
}
// wpisy z pamięci przeglądarki: tylko całe i poprawne
export const readFame = s => { try { const l = JSON.parse(s); return Array.isArray(l) ? l.filter(e => e && Number.isFinite(e.pts) && Number.isFinite(e.day) && typeof e.name === 'string' && typeof e.fid === 'string') : []; } catch { return []; } };

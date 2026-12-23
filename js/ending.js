// Podsumowanie partii: wykres siły wojsk i Galeria sław
import { FMAP, DIFF, SIZES } from './data.js';
import { MW, power } from './map.js';
import { score, title, addFame, readFame } from './score.js';
import { $, G, at, esc, menu, modal } from './main.js';

const KEY = 'herosi-slawa', DASH = ['', '9 4', '2 4', '11 4 2 4']; // wzór kreski: kolory flag nie wystarczą przy daltonizmie
const num = n => n.toLocaleString('pl-PL');
const load = () => { try { return readFame(localStorage.getItem(KEY)); } catch { return []; } };
const who = p => p.human && G.humans > 1 ? p.name : FMAP[p.fid].short;
const line = (i, color, w = 26) => `<svg width="${w}" height="10" aria-hidden="true"><line x1="0" y1="5" x2="${w}" y2="5" stroke="${color}" stroke-width="2" stroke-dasharray="${DASH[i]}"/></svg>`;

export const statsHTML = () => '<h3>Siła wojsk dzień po dniu</h3><div id="chart"></div>';
// rysowany po wstawieniu okna, bo zna wtedy szerokość (na telefonie napisy nie maleją)
export function drawStats() {
  const el = $('#chart'), ps = G.players.filter(p => !p.neutral), H = [...(G.hist || []), ps.map(p => power(G, p))], n = H.length, day0 = G.day - n + 1;
  const W = Math.max(260, el.clientWidth), hgt = 190, L = 52, R = 12, T = 10, B = 24, top = Math.max(1, ...H.flat());
  const step = [1, 2, 5].map(k => k * 10 ** Math.floor(Math.log10(top / 3))).concat(10 ** Math.ceil(Math.log10(top / 3))).find(s => top / s <= 4) || top, max = Math.ceil(top / step) * step;
  const X = i => L + (n > 1 ? i / (n - 1) : 0.5) * (W - L - R), Y = v => T + (1 - v / max) * (hgt - T - B), short = v => max >= 10000 ? `${+(v / 1000).toFixed(1)} tys.`.replace('.', ',').replace('tys,', 'tys.') : num(v);
  const ticks = []; for (let v = 0; v <= max; v += step) ticks.push(v);
  const days = [...new Set([0, Math.floor((n - 1) / 2), n - 1])], weeks = H.map((_, i) => i).filter(i => i === n - 1 || (i + day0 - 1) % 7 === 0);
  el.innerHTML = `<div class="legend">${ps.map((p, i) => `<span>${line(i, p.color)} ${esc(who(p))}</span>`).join('')}</div>
    <div class="plot" tabindex="0" role="group" aria-label="Wykres siły wojsk. Strzałki w lewo i w prawo wybierają dzień, liczby są też w tabeli poniżej."><svg width="${W}" height="${hgt}" aria-hidden="true">
      ${ticks.map(v => `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="#3a4466"/><text x="${L - 6}" y="${Y(v) + 4}" text-anchor="end">${short(v)}</text>`).join('')}
      ${days.map(i => `<text x="${X(i)}" y="${hgt - 6}" text-anchor="${n < 2 ? 'middle' : i === n - 1 ? 'end' : i ? 'middle' : 'start'}">dzień ${i + day0}</text>`).join('')}
      ${ps.map((p, k) => `<path d="M${H.map((r, i) => `${X(i).toFixed(1)} ${Y(r[k]).toFixed(1)}`).join('L')}" fill="none" stroke="${p.color}" stroke-width="2" stroke-linejoin="round" stroke-dasharray="${DASH[k]}"/><circle cx="${X(n - 1)}" cy="${Y(H[n - 1][k])}" r="4" fill="${p.color}" stroke="#262b44" stroke-width="2"/>`).join('')}
      <line id="cross" y1="${T}" y2="${hgt - B}" stroke="#8b9bb4" visibility="hidden"/></svg><div class="ctip" hidden></div></div>
    <details><summary>Tabela tydzień po tygodniu</summary><table><tr><th>Dzień</th>${ps.map(p => `<th class="num">${esc(who(p))}</th>`).join('')}</tr>${weeks.map(i => `<tr><td>${i + day0}</td>${H[i].map(v => `<td class="num">${num(v)}</td>`).join('')}</tr>`).join('')}</table></details>`;
  const plot = el.querySelector('.plot'), tip = el.querySelector('.ctip'), cross = el.querySelector('#cross'); let cur = n - 1;
  const show = i => {
    cur = Math.max(0, Math.min(n - 1, i)); const x = X(cur); cross.setAttribute('x1', x); cross.setAttribute('x2', x); cross.setAttribute('visibility', 'visible'); tip.hidden = false;
    tip.innerHTML = `<span class="muted">Dzień ${cur + day0}</span>${ps.map((p, k) => `<div>${line(k, p.color, 18)} <b>${num(H[cur][k])}</b> <span class="muted">${esc(who(p))}</span></div>`).join('')}`;
    tip.style.left = (x > W / 2 ? x - tip.offsetWidth - 10 : x + 10) + 'px';
  };
  const hide = () => { tip.hidden = true; cross.setAttribute('visibility', 'hidden'); };
  plot.onpointermove = plot.onpointerdown = e => show(Math.round((e.clientX - plot.getBoundingClientRect().left - L) / (W - L - R) * (n - 1)));
  plot.onpointerleave = plot.onblur = hide; plot.onfocus = () => show(cur);
  plot.onkeydown = e => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); show(cur + d); } };
}

// wygrana poza kampanią: punkty i miejsce; G.fame pilnuje, żeby odświeżenie strony nie dopisało jej drugi raz
export function fameHTML() {
  if (G.over !== 'win' || G.humans > 1 || G.mission != null || G.custom) return '';
  if (!G.fame) {
    const p = G.players[0], size = Object.keys(SIZES).find(k => SIZES[k].w === MW), pts = score({ day: G.day, difficulty: G.difficulty, size, rivals: G.players.filter(q => !q.neutral).length - 1 });
    const r = addFame(load(), { pts, day: G.day, name: FMAP[p.fid].leaders[p.lid || 0].name, fid: p.fid, diff: G.difficulty, size });
    G.fame = { pts, place: r.place }; try { localStorage.setItem(KEY, JSON.stringify(r.list)); } catch { /* bez galerii */ }
  }
  return `<p><b>${G.fame.pts} punktów.</b> Tytuł: <b>${title(G.fame.pts)}</b>.${G.fame.place ? ` Miejsce ${G.fame.place} w Galerii sław.` : ''}</p>`;
}
export function fameScreen() {
  at('slawa');
  const l = load();
  modal(`<h2>🏆 Galeria sław</h2><p class="muted">Dziesięć najlepszych zwycięstw w tej przeglądarce. Punkty dają: mało dni, wyższy poziom, większa mapa, więcej rywali. Kampania, własne mapy i gra na zmianę się nie liczą.</p>
    ${l.length ? `<table><tr><th></th><th>Kto</th><th>Partia</th><th class="num">Punkty</th></tr>${l.map((e, i) => `<tr><td>${i + 1}.</td><td>${esc(FMAP[e.fid]?.symbol || '')} ${esc(e.name)}<div class="unitinfo">${title(e.pts)}</div></td><td class="muted">${esc(DIFF[e.diff]?.name || '')}, mapa ${esc(SIZES[e.size]?.name.toLowerCase() || '?')}, dzień ${e.day}</td><td class="num">${e.pts}</td></tr>`).join('')}</table>` : '<p class="quote">Pusto. Historia czeka na kogoś z megafonem.</p>'}
    <div class="row"><span class="sep"></span><button class="main" data-a="back">◀ Menu</button></div>`, a => { if (a === 'back') menu(); });
}

// Samouczek pierwszej misji: krótkie podpowiedzi nad mapą, krok znika, gdy gracz zrobi to, o co prosi. Postęp siedzi w stanie gry (G.tut).
import { G, BT, screen, renderHud } from './main.js';

const mine = o => o.owner === G.me, home = () => G.towns.find(mine), hero = () => G.heroes.find(mine);
const pool = () => G.towns.filter(mine).reduce((v, t) => v + Object.values(t.pool).reduce((a, b) => a + b, 0), 0);
// [tekst, czy zrobione]
export const STEPS = [
  ['Ruch bohatera: stuknij pole na mapie, żeby zobaczyć trasę, i stuknij je drugi raz, żeby ruszyć. Złoto i surowce (żółta obwódka) zbiera się, wchodząc na nie.', T => { const h = hero(); return !h || h.x !== T.x || h.y !== T.y; }],
  ['Budowa: stuknij swoje miasto na mapie, wejdź do Ratusza i wybuduj coś. Dziennie można postawić jeden budynek.', () => !home() || Object.keys(home().built).length > 2],
  ['Wojsko: w mieście wejdź do Zamku i kup jednostki. Trafią do bohatera w bramie, a gdy go nie ma, do garnizonu.', T => { const n = pool(), less = n < T.pool; T.pool = n; return less; }],
  ['Gdy skończy się ruch, kliknij „Koniec dnia”. Rano wraca ruch i wpływa dochód, a co siedem dni pojawiają się nowi rekruci.', T => G.day > T.day],
  ['Kopalnie dają dochód co dzień. Znajdź betoniarnię albo kiosk (biała obwódka), pokonaj straż i przejmij je. Liczba przy straży to jej liczebność.', () => G.objects.some(o => o.type === 'mine' && mine(o))],
  ['Z twojej krainy wychodzą przejścia pilnowane przez większą straż. Zbierz wojsko z tygodnia albo dwóch i przebij się przez jedną.', T => G.objects.filter(o => o.gate).length < T.gates],
  ['Droga wolna! Znajdź stolicę rywala i zdobądź ją. Broń też swojej: zostaw w garnizonie trochę wojska.', () => false],
];
const FIGHT = 'Żółte pola: tam dojdziesz. Czerwone: wróg w zasięgu, stuknij go, żeby zaatakować. Prawy przycisk albo przytrzymanie pokazuje kartę oddziału.';
export function startTutorial(G) { const h = G.heroes.find(h => h.owner === 0); G.tut = { i: 0, x: h.x, y: h.y, day: 1, pool: 0, gates: G.objects.filter(o => o.gate).length }; }
export function showTip() {
  const el = document.querySelector('#tip'), T = G?.tut, fight = screen === 'battle' && BT && !BT.deploy;
  if (!T || T.i >= STEPS.length || (screen !== 'map' && !fight) || (fight && T.fought)) { el.hidden = true; return; }
  if (!fight) while (STEPS[T.i][1](T)) if (STEPS[++T.i][0].startsWith('Gdy skończy')) T.day = G.day;
  el.hidden = false;
  el.innerHTML = `<span><b>${fight ? 'Bitwa' : `Samouczek ${T.i + 1}/${STEPS.length}`}</b> ${fight ? FIGHT : STEPS[T.i][0]}</span><button aria-label="Zamknij podpowiedź">${fight || T.i === STEPS.length - 1 ? 'OK' : 'Pomiń'}</button>`;
  el.querySelector('button').onclick = () => { if (fight) T.fought = true; else T.i = STEPS.length; renderHud(); };
}

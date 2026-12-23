// Edytor map: malowanie terenu i stawianie obiektów na wygenerowanej mapie. Stan gry żyje w main.js.
import { ARTS, FMAP, MINES, RES as RESOURCES, SITES } from './data.js';
import { $, G, SES, at, bakeTerrain, chosen, chosenLid, closeModal, diff, enterGame, esc, goal, loadGame, menu, modal, msize, opp, redraw, refreshMini, renderHud, renderPanel, saveGame, saveInfo, say, setGame, setSel } from './main.js';
import { MH, MW, NEUTRAL_NAMES, PASS, addNeutralTown, makeGuard, newGame, passable, placeTown, reveal, townBlock } from './map.js';

export const MAPKEY = 'herosi-mapa', LAND = [...PASS];
export let ED = null; let edBake = 0;
const edN = {}, edCycle = k => (edN[k] = (edN[k] || 0) + 1) - 1;
const ETERR = [[0, '🌿 Trawa'], [1, '🟫 Droga'], [5, '🏜 Piasek'], [6, '❄️ Śnieg'], [7, '🍂 Step'], [2, '🌊 Woda'], [3, '🌲 Las'], [4, '⛰ Góry']];
const EOBJ = [ // [id, nazwa, (x, y) => obiekt, na wodzie?]
  ['gold', '💰 Złoto', () => ({ type: 'gold', amount: 1000 })],
  ['chest', '📦 Skrzynia', (x, y) => ({ type: 'chest', amount: 1500, guard: makeGuard(G, x, y, 1.1) })],
  ['res', '🧱 Surowiec', () => { const r = RESOURCES[edCycle('res') % RESOURCES.length]; return { type: 'res', res: r.id, amount: Math.round(900 / r.value) }; }],
  ['mine', '⛏ Kopalnia', (x, y) => ({ type: 'mine', mine: MINES[edCycle('mine') % MINES.length].id, owner: -1, guard: makeGuard(G, x, y, 1.2) })],
  ['monster', '👹 Banda', (x, y) => ({ type: 'monster', guard: makeGuard(G, x, y, 1) })],
  ['art', '✦ Artefakt', (x, y) => { const a = ARTS.find(a => !G.objects.some(o => o.art === a.id) && !G.heroes.some(h => (h.arts || []).includes(a.id))); return a && { type: 'art', art: a.id, guard: makeGuard(G, x, y, 1) }; }],
  ...['silownia', 'kurs', 'sondaz', 'drzewo', 'ring', 'fontanna', 'grill', 'dotacje', 'stocznia'].map(id => [id, SITES[id].name, () => ({ type: 'site', site: id, seen: [] })]),
  ['mlyn', SITES.mlyn.name, () => ({ type: 'site', site: 'mlyn', seen: [], res: RESOURCES[edCycle('mlyn') % RESOURCES.length].id })],
  ['flotsam', '📦 Paczka (woda)', () => ({ type: 'flotsam', amount: 600, res: RESOURCES[edCycle('fl') % RESOURCES.length].id }), true],
  ['pirates', '🏴 Piraci (woda)', (x, y) => ({ type: 'monster', guard: makeGuard(G, x, y, 1) }), true],
];
export function editorMenu() {
  at('edytor');
  const has = saveInfo(MAPKEY);
  modal(`<h2>🗺 Edytor map</h2><p class="muted">Nowa mapa powstaje z ustawień menu (frakcja, rozmiar, przeciwnicy, cel). Potem malujesz teren i stawiasz obiekty: wybierz narzędzie na dolnym pasku i stukaj w pola. Przeciąganie przesuwa widok.</p>
    ${has ? `<p>Zapisana mapa: <b>${esc(has)}</b></p>` : ''}
    <div class="row"><button data-a="back">◀ Wróć</button><span class="sep"></span>${has ? '<button data-a="edit">Edytuj zapisaną</button><button data-a="play">Zagraj na zapisanej ▶</button>' : ''}<button class="main" data-a="new">Nowa mapa</button></div>`, a => {
    if (a === 'back') return menu();
    if (a === 'new') { closeModal(); setGame(newGame({ humanFid: chosen, humanLid: chosenLid, opponents: opp, difficulty: diff, size: msize, goal })); G.humanFid = chosen; G.humanLid = chosenLid; enterGame(); }
    else loadGame(MAPKEY);
    if (a === 'play') return edPlay(true);
    at('edytor/mapa'); ED = { tool: 't0' }; G.fog = null; renderHud(); renderPanel(); say('Edytor: wybierz narzędzie na dolnym pasku i stukaj w mapę.');
  });
}
export function edPanel() {
  const p = $('#panel'), b = (id, txt) => `<button data-ed="${id}" class="${ED.tool === id ? 'main' : ''}">${esc(txt)}</button>`;
  p.innerHTML = `<div class="edbar">${ETERR.map(([v, n]) => b('t' + v, n)).join('')}${b('erase', '🧽 Gumka')}</div><div class="edbar">${EOBJ.map(([id, n]) => b(id, n)).join('')}</div>
    <div class="edbar">${b('move', ED.pick ? `✋ Przenieś: ${ED.pick.name} → stuknij cel` : '✋ Przenieś miasto/bohatera')}${b('town', '🏘 Miasto neutralne')}${b('owner', '🚩 Właściciel miasta')}</div>
    <div class="edbar"><button data-ed="clear">🧹 Usuń wszystkie obiekty</button><span class="sep"></span><button data-ed="save">💾 Zapisz mapę</button><button data-ed="quit">✖ Wyjdź</button><button class="main" data-ed="play">Zagraj ▶</button></div>`;
  p.querySelectorAll('[data-ed]').forEach(el => el.onclick = () => {
    const a = el.dataset.ed;
    if (a === 'save') { const ok = saveGame(MAPKEY); say(ok ? 'Mapa zapisana. Znajdziesz ją w menu: 🗺 Edytor.' : 'Nie udało się zapisać mapy.'); return; }
    if (a === 'quit') { ED = null; return menu(); }
    if (a === 'play') return edPlay();
    if (a === 'clear') { G.objects = []; edRebake(); renderHud(); say('Mapa wyczyszczona z obiektów. Miasta i bohaterowie zostają.'); return; }
    ED.tool = a; ED.pick = null; edPanel();
  });
}
function edRebake() { clearTimeout(edBake); edBake = setTimeout(() => { if (G) { bakeTerrain(); refreshMini(); } }, 400); redraw(); }
export function edTap(x, y) {
  const t = ED.tool, i = y * MW + x, obj = G.objects.find(o => o.x === x && o.y === y);
  if (x < 1 || y < 1 || x >= MW - 1 || y >= MH - 1) return say('Brzegu mapy nie ruszamy.');
  const fixed = G.towns.some(q => q.x === x && q.y === y) || G.blockedTiles.has(x + ',' + y) || G.heroes.some(h => h.x === x && h.y === y);
  const town = G.towns.find(q => q.x === x && q.y === y), hero = G.heroes.find(h => h.x === x && h.y === y);
  if (t === 'move' || t === 'town' || t === 'owner') return edTown(t, x, y, town, hero);
  if (t === 'erase' && town) {
    if (!G.players[town.owner].neutral) return say('Usunąć można tylko miasto neutralne. Stolice graczy przenieś albo oddaj.');
    if (hero) return say('W mieście stoi bohater.');
    for (const [bx, by] of townBlock(x, y)) G.blockedTiles.delete(bx + ',' + by);
    G.towns.splice(G.towns.indexOf(town), 1); edRebake(); renderHud(); return say(`${town.name} znika z mapy.`);
  }
  if (t === 'erase') { if (!obj) return say('Tu nie ma czego zmazać.'); G.objects.splice(G.objects.indexOf(obj), 1); }
  else if (/^t\d$/.test(t)) {
    if (fixed) return say('Pod miastem i bohaterem terenu nie zmienisz.');
    const v = +t.slice(1), wasWet = G.tiles[i] === 2; G.tiles[i] = v;
    if (obj && (v === 3 || v === 4 || (v === 2) !== wasWet)) G.objects.splice(G.objects.indexOf(obj), 1); // obiekt nie pasuje do nowego terenu
  } else {
    const def = EOBJ.find(e => e[0] === t);
    if (fixed || obj) return say('Pole zajęte.');
    if (def[3] ? G.tiles[i] !== 2 : !LAND.includes(G.tiles[i])) return say(def[3] ? 'To stawia się na wodzie.' : 'To stawia się na lądzie (trawa, droga, piasek, śnieg, step).');
    const o = def[2](x, y); if (!o) return say('Wszystkie artefakty już leżą na mapie.');
    G.objects.push({ id: G.nextId++, x, y, ...o });
  }
  edRebake();
}
// miasta i bohaterowie: przenoszenie (dwa stuknięcia), nowe miasto neutralne, zmiana właściciela
const edFree = (x, y, self) => x >= 1 && y >= 1 && x < MW - 1 && y < MH - 1 && LAND.concat(3).includes(G.tiles[y * MW + x])
  && !G.objects.some(o => o.x === x && o.y === y) && !G.towns.some(q => q !== self && (q.x === x && q.y === y || townBlock(q.x, q.y).some(([bx, by]) => bx === x && by === y)))
  && !G.heroes.some(h => h !== self && h.x === x && h.y === y);
const edTownFits = (x, y, self) => edFree(x, y, self) && townBlock(x, y).every(([bx, by]) => edFree(bx, by, self) && !G.heroes.some(h => h.x === bx && h.y === by));
function edTown(t, x, y, town, hero) {
  if (t === 'owner') {
    if (!town) return say('Stuknij miasto.');
    if (hero) return say('W mieście stoi bohater — najpierw go przenieś.');
    const owners = G.players.filter(p => p.alive || p.neutral).map(p => p.id), i = owners.indexOf(town.owner);
    town.owner = owners[(i + 1) % owners.length];
    if (G.players[town.owner].neutral && !town.garrison.length) town.garrison = [{ uid: FMAP[town.fid].units[0].id, count: 30 }, { uid: FMAP[town.fid].units[1].id, count: 12 }];
    renderHud(); redraw(); return say(`${town.name}: teraz ${G.players[town.owner].neutral ? 'niezależne' : G.players[town.owner].name}.`);
  }
  if (t === 'town') {
    if (!edTownFits(x, y)) return say('Miasto potrzebuje wolnego lądu: to pole oraz pola nad nim i po lewej.');
    const name = NEUTRAL_NAMES.find(n => !G.towns.some(q => q.name === n)) || 'Nowe Osiedle';
    addNeutralTown(G, x, y, name); edRebake(); renderHud(); return say(`Nowe miasto neutralne: ${name}.`);
  }
  if (!ED.pick) { // przenoszenie: pierwsze stuknięcie wybiera
    const pick = hero || town; if (!pick) return say('Stuknij miasto albo bohatera.');
    ED.pick = pick; edPanel(); return say(`${pick.name}: stuknij nowe miejsce.${hero && town ? ' Stuknij to samo pole jeszcze raz, żeby przenieść całe miasto.' : ''}`);
  }
  if (ED.pick === hero && town) { ED.pick = town; edPanel(); return say(`${town.name} (z bohaterem): stuknij nowe miejsce.`); }
  const p = ED.pick; ED.pick = null; edPanel();
  if (G.towns.includes(p)) {
    if (!edTownFits(x, y, p)) return say('Tu się nie zmieści: miasto potrzebuje wolnego lądu (pole, nad nim i po lewej).');
    const inside = G.heroes.filter(h => h.x === p.x && h.y === p.y);
    placeTown(G, p, x, y); inside.forEach(h => { h.x = x; h.y = y; });
  } else {
    const tw = G.towns.find(q => q.x === x && q.y === y);
    if (tw) { if (tw.owner !== p.owner || G.heroes.some(h => h !== p && h.x === x && h.y === y)) return say('Bohater wejdzie tylko do własnego, pustego miasta.'); }
    else if (!edFree(x, y, p) || G.tiles[y * MW + x] === 3 || G.blockedTiles.has(x + ',' + y)) return say('Bohater stanie tylko na wolnym lądzie.');
    p.x = x; p.y = y;
  }
  edRebake(); renderHud(); say(`${p.name}: nowe miejsce ${x}, ${y}.`);
}
// miasta, do których nie da się dojść lądem od twojej stolicy (obiekty pomijamy — da się je pokonać)
function edUnreach() {
  const t0 = G.towns[0], seen = new Set([t0.y * MW + t0.x]), q = [[t0.x, t0.y]];
  while (q.length) { const [x, y] = q.pop(); for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const nx = x + dx, ny = y + dy, k = ny * MW + nx; if (!seen.has(k) && passable(G, nx, ny)) { seen.add(k); q.push([nx, ny]); } } }
  return G.towns.filter(t => !seen.has(t.y * MW + t.x));
}
async function edPlay(fromSave) {
  const bad = edUnreach();
  if (bad.length && (await G.hooks.choose('Mapa ma wyspy bez drogi', `Lądem nie dojdziesz do: ${bad.map(t => t.name).join(', ')}. Bez stoczni i łodzi mogą być nie do zdobycia.`, ['Graj mimo to', 'Wróć do edycji'])) !== 0) { if (fromSave) { at('edytor/mapa'); ED = { tool: 't0' }; G.fog = null; renderHud(); renderPanel(); } return; }
  ED = null; at('mapa'); G.custom = true; G.fog = new Uint8Array(MW * MH); reveal(G); saveGame(SES);
  setSel(G.heroes.find(h => h.owner === G.me)); renderHud(); renderPanel(); redraw();
  say('Gra na twojej mapie. Kartograf życzy powodzenia.');
}
export const closeEditor = () => { ED = null; };

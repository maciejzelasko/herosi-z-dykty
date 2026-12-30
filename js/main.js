// UI: mapa, bitwa, miasto, menu. Grafika na niskiej rozdzielczości + warstwa tekstu w pełnej rozdzielczości.
import { SKILLN, SKILL_LV, MACHINES, SIZES, GOALS, DILEMMAS, goalDesc, CAMPAIGN, GRAAL, DIFF, artById, UPG, abilityText, SPELLN, artText, SPEC, RES as RESOURCES, RESN, MINES, SITES, mineText, resText, unitRes, FACTIONS, FMAP, UNITS, BUILDINGS, ECON, MSG, PAL, AGENCY, pick, traitText, unitCost, specText } from './data.js';
import { sfx, toggleMute, isMuted, music, toggleMusic, musicOn } from './sfx.js';
import { questText } from './map.js';
import { mulberry, COLS, ROWS, hexDist, hexNb, leaderOf, canCast, spellPower, createBattle, act, aiAct, autoBattle, survivors, lostValue, reach, stackAt, wallAt, canShoot, alive, calcDmg, tacticsZone, deploy, SPELL_DMG, isMoat, attackSpots, cellsOf } from './battle.js';
import { TS, HEX, hexAt, hexMark, blit, unitSprite, heroMapSprite, heroPortrait, townSprite, wallSprite, objSprite, obstacleSprite, shadowSprite, renderTerrain, groundMap, landDeco, rimmed, renderField, hitSprite, corpseSprite, projectileSprite, townScene } from './gfx.js';
import { MW, MH, newGame, distMap, pathFrom, walk, thingAt, newDay, aiTurn, income, heroInTown, MAXH, armyValue, agencyRecruit, passable, weeklyGrowth, castAdv, dig, skillOffers, learnSkill, mpFull, setMe, choose, canChoose, setSize, missingRes, resIncome, giveArt, dismissHero, heroBaseMp, power, force, townDefense } from './map.js';
import { testBalansu } from './balance.js';
import { createRouter } from './router.js';
import { ED, MAPKEY, LAND, editorMenu, edPanel, edTap, closeEditor } from './editor.js';
import { town, inTown, townScreen } from './town.js';
import { startTutorial, showTip } from './tutorial.js';
import { checkSave } from './save.js';
import { statsHTML, drawStats, fameHTML, fameScreen } from './ending.js';

export const $ = s => document.querySelector(s);
const px = $('#px'), fx = $('#fx'), pc = px.getContext('2d'), fc = fx.getContext('2d');
let speed = 1; // tempo animacji: ×1, ×2, ×4
try { speed = [1, 2, 4].find(v => v === +localStorage.getItem('herosi-tempo')) || 1; } catch {}
const sleep = ms => new Promise(r => setTimeout(r, ms / speed));
const T = TS;
let RES = 2; const TOP = 30, SIDE = 10; // RES: piksele płótna na piksel logiczny (32 na pole), dobierane do ekranu; TOP: margines nad polem bitwy na wysokie jednostki
// heks (x,y) → pozycja „pudełka” 32×32 jednostki w jednostkach pola (×T = piksele logiczne)
const vis = (x, y) => ({ x: x + (y & 1) * 0.5, y: (y * HEX.ry + 2) / T });
// pozycja rysowania oddziału: duży stoi między głową a ogonem
const svis = (st, x = st.x, y = st.y) => { const v = vis(x, y); if (st?.u.sp.big) v.x += st.side ? 0.5 : -0.5; return v; };
const stById = id => BT.b.stacks.find(q => q.id === id);
const bTop = () => screen === 'battle' ? TOP : 0, bSide = () => screen === 'battle' ? SIDE : 0;
let zoom = 1; // powiększenie mapy: szczypanie, kółko myszy
try { zoom = Math.max(0.6, Math.min(2, +localStorage.getItem('herosi-zoom') || 1)); } catch {}
export let screen = 'menu', G = null, sel = null, plan = null, cam = { x: 0, y: 0 }, busy = false, dirty = true;
let V = { lw: 200, lh: 150, scale: 2, css: 2, dpr: 1, ox: 0, oy: 0 }; // scale: piksele urządzenia na piksel grafiki
export let BT = null; // stan bitwy w UI
const floats = []; // latające liczby {x,y,text,color,t0}

// ---------- układ i pętla ----------
export const tune = () => music(screen === 'battle' ? (BT?.b.walls ? 'siege' : 'battle') : screen === 'map' ? (inTown ? 'town_' + inTown : 'map') : null);
function layout() {
  tune();
  const r = $('#view').getBoundingClientRect(), dpr = V.dpr = Math.min(3, window.devicePixelRatio || 1);
  if (screen !== 'battle') $('#view').style.background = '';
  if (screen === 'battle') {
    V.lw = (COLS + 0.5) * T + 2 * SIDE; V.lh = (ROWS - 1) * HEX.ry + 2 * HEX.hh + TOP;
    const s = Math.min(r.width * dpr / V.lw, r.height * dpr / V.lh), f = Math.floor(s * RES) / RES;
    V.scale = f >= 1 && f / s > 0.85 ? f : s; // skala całkowita względem płótna, chyba że marnuje dużo miejsca
  } else {
    V.scale = Math.max(1, Math.round((r.width < 640 ? 36 : Math.max(48, Math.min(72, r.width / 22))) * zoom * dpr / T * 6) / 6); // pole mapy: 48–72 px zależnie od ekranu
    V.lw = Math.ceil(r.width * dpr / V.scale); V.lh = Math.ceil(r.height * dpr / V.scale);
  }
  RES = screen === 'battle' ? (V.scale >= 3.4 ? 4 : 2) : (V.scale >= 2.6 ? 3 : 2); // bitwa: 2/4 (jednostki 1,5× → sprite 3/6), mapa: 2/3
  V.css = V.scale / dpr;
  const cw = V.lw * V.css, ch = V.lh * V.css;
  V.ox = Math.round((r.width - cw) / 2); V.oy = Math.round((r.height - ch) / 2);
  px.width = V.lw * RES; px.height = V.lh * RES; pc.imageSmoothingEnabled = false;
  fx.width = Math.round(V.lw * V.scale); fx.height = Math.round(V.lh * V.scale);
  for (const c of [px, fx]) Object.assign(c.style, { width: cw + 'px', height: ch + 'px', left: V.ox + 'px', top: V.oy + 'px' });
  px.style.imageRendering = screen === 'battle' && V.scale < RES ? 'auto' : ''; // zmniejszany raster tła bez wygładzania zamienia się w szachownicę
  if (screen === 'map' && G) clampCam();
  dirty = true;
}
window.addEventListener('resize', layout);
function frame() {
  requestAnimationFrame(frame);
  if (floats.length || BT?.anim) dirty = true;
  if (!dirty) return;
  dirty = false;
  if (screen === 'map' && G) drawMap();
  else if (screen === 'battle' && BT) drawBattle();
}
// tekst na warstwie pełnej rozdzielczości, współrzędne w pikselach niskiej rozdzielczości
function text(s, x, y, { size = 6, color = '#fff', align = 'center', bold = false, box = null, fit = false } = {}) {
  fc.font = `${bold ? 700 : 400} ${/\D/.test(s) ? size * 1.15 : size}px Rubik, "Jersey 20", sans-serif`;
  fc.textAlign = align; fc.textBaseline = 'middle';
  if (fit) { const m = fc.getTransform(), w = fc.measureText(s).width / 2 + 2; x = Math.max(w - m.e / m.a, Math.min((fx.width - m.e) / m.a - w, x)); } // cały napis na ekranie
  if (box) { const w = fc.measureText(s).width + 2; fc.fillStyle = box; fc.fillRect(align === 'center' ? x - w / 2 : align === 'right' ? x - w : x - 1, y - size / 2 - 0.5, w, size + 1); }
  fc.lineWidth = size / 4; fc.strokeStyle = '#181425'; fc.lineJoin = 'round';
  if (!box) fc.strokeText(s, x, y); // na tle obrys tylko zamazuje cyfry
  fc.fillStyle = color; fc.fillText(s, x, y);
}
function beginFx() { fc.setTransform(1, 0, 0, 1, 0, 0); fc.clearRect(0, 0, fx.width, fx.height); fc.setTransform(V.scale, 0, 0, V.scale, V.scale * bSide(), V.scale * bTop()); }
const minPx = n => n / V.css; // rozmiar w pikselach logicznych, który na ekranie ma co najmniej n px CSS
function drawFloats(ox = 0, oy = 0) {
  const now = performance.now();
  for (let i = floats.length - 1; i >= 0; i--) {
    const f = floats[i], t = (now - f.t0) / 1100;
    if (t >= 1) { floats.splice(i, 1); continue; }
    fc.globalAlpha = 1 - t * t;
    text(f.text, Math.max(28, Math.min(V.lw - 28, f.x - ox)), Math.max(8, f.y - oy - t * 18), { size: Math.max(11, minPx(15)), color: f.color, bold: true });
    fc.globalAlpha = 1;
  }
}
const float = (x, y, text, color = '#fee761') => floats.push({ x, y, text, color, t0: performance.now() });

// ---------- komunikaty ----------
export function say(s) {
  const t = $('#ticker'), d = document.createElement('div');
  d.textContent = s; t.append(d);
  while (t.children.length > 3) t.firstChild.remove();
}
export function modal(html, onclick) {
  $('#mbox').innerHTML = html; $('#modal').hidden = false;
  $('#mbox').onclick = e => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) onclick?.(b.dataset.a, b); };
  $('#mbox').scrollTop = 0;
}
export const closeModal = () => { $('#modal').hidden = true; $('#modal').classList.remove('cover'); $('#mbox').onclick = null; };
function icon(sprite, size = 36) {
  const c = document.createElement('canvas'); c.width = sprite.width; c.height = sprite.height; c.className = 'ico';
  c.getContext('2d').drawImage(sprite, 0, 0); c.style.width = c.style.height = size + 'px';
  return c;
}
const iconURL = new WeakMap(); // sprite → data URL (przegląd królestwa rysuje dziesiątki ikon)
export const iconHTML = (sprite, size = 36) => { if (!iconURL.has(sprite)) { const c = document.createElement('canvas'); c.width = sprite.width; c.height = sprite.height; c.getContext('2d').drawImage(sprite, 0, 0); iconURL.set(sprite, c.toDataURL()); } return `<img src="${iconURL.get(sprite)}" width="${size}" height="${size}" style="image-rendering:pixelated" alt="">`; };
export const sceneCache = new Map();
function sceneURL(f, color) {
  const k = f.id + color;
  if (!sceneCache.has(k)) sceneCache.set(k, townScene(f, color, [f.units[0], f.units[2], f.units[1], f.units[3]]).toDataURL());
  return sceneCache.get(k);
}
export const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---------- menu i odprawa ----------
export let chosen = 'kod', chosenLid = 0, opp = 2, diff = 'normalny', msize = 'srednia', goal = 'podboj';
let hot = 1, rivals = []; // hot: ilu graczy przy tym komputerze; rivals: wybory graczy od drugiego
export const setGame = g => { G = g; }, setSel = h => { sel = h; }, redraw = () => { dirty = true; }, refreshMini = () => { miniBase = null; dirty = true; };
const leaveMap = () => { screen = 'menu'; G = null; closeEditor(); renderHud(); };
export function menu() {
  leaveMap(); at('menu');
  const cards = FACTIONS.map(f => `<button class="fcard ${f.id === chosen ? 'sel' : ''}" data-a="f:${f.id}" style="border-color:${f.color}">
    <span class="row" style="margin:0">${iconHTML(unitSpriteFor(f), 44)}<span class="sym" style="color:${f.color}">${f.symbol}</span></span>
    <b>${esc(f.name)}</b><span class="muted">${esc(f.capital)}</span></button>`).join('');
  modal(`<h1>Herosi z Dykty</h1>
    <p class="muted">Satyryczna strategia w duchu klasycznych Herosów. Wybierz frakcję, zbuduj stolicę, zbierz armię i przejmij kraj — jeden kiosk na raz.</p>
    <h3>Wybierz frakcję</h3><div class="grid">${cards}</div>
    <div class="row"><span>Poziom:</span>${Object.entries(DIFF).map(([k, d]) => `<button data-a="d:${k}" class="${k === diff ? 'main' : ''}">${d.name}</button>`).join('')}</div>
    <div class="row"><span>Mapa:</span>${Object.entries(SIZES).map(([k, d]) => `<button data-a="m:${k}" class="${k === msize ? 'main' : ''}">${d.name}</button>`).join('')}<span>Cel:</span>${Object.entries(GOALS).filter(([, d]) => !d.camp).map(([k, d]) => `<button data-a="g:${k}" title="${esc(d.desc)}" class="${k === goal ? 'main' : ''}">${d.name}</button>`).join('')}</div>
    <div class="row"><span>Gracze przy tym komputerze:</span>${[1, 2, 3, 4].map(n => `<button data-a="p:${n}" class="${n === hot ? 'main' : ''}">${n}</button>`).join('')}
      <span>Komputerowi rywale:</span>${[0, 1, 2, 3].filter(n => hot + n > 1 && hot + n < 5).map(n => `<button data-a="o:${n}" class="${n === opp ? 'main' : ''}">${n}</button>`).join('')}</div>
    <div class="row">
      <span class="sep"></span>${saveInfo(SES) && !savedOver(SES) ? `<button class="main" data-a="ses" title="${esc(saveInfo(SES))}">↩ Wróć do gry</button>` : ''}<button data-a="load">📂 Wczytaj</button><button data-a="fame">🏆 Sława</button><button data-a="bal">Test balansu</button><button data-a="camp">📜 Kampania</button><button data-a="ed">🗺 Edytor</button><button class="main" data-a="go">Odprawa ▶</button></div>`,
  a => {
    if (a.startsWith('f:')) { chosen = a.slice(2); chosenLid = 0; menu(); }
    else if (a.startsWith('o:')) { opp = +a.slice(2); menu(); }
    else if (a.startsWith('d:')) { diff = a.slice(2); menu(); }
    else if (a.startsWith('m:')) { msize = a.slice(2); menu(); }
    else if (a.startsWith('g:')) { goal = a.slice(2); menu(); }
    else if (a === 'go') { if (hot > 1) playersScreen(); else briefing(); }
    else if (a === 'bal') balanceScreen();
    else if (a === 'fame') fameScreen();
    else if (a === 'camp') campaignScreen();
    else if (a === 'ed') editorMenu();
    else if (a.startsWith('p:')) { hot = +a.slice(2); opp = Math.max(hot > 1 ? 0 : 1, Math.min(opp, 4 - hot)); menu(); }
    else if (a === 'load') savesScreen();
    else if (a === 'ses') loadGame(SES);
  });
}
// gra na zmianę: każdy gracz wybiera frakcję (bez powtórek) i przywódcę
function playersScreen() {
  at('gracze');
  const list = () => [{ fid: chosen, lid: chosenLid }, ...rivals]; rivals.length = Math.min(rivals.length, hot - 1);
  while (rivals.length < hot - 1) rivals.push({ fid: FACTIONS.find(f => !list().some(q => q.fid === f.id)).id, lid: 0 });
  const sel = (i, k, opts, cur) => `<select data-p="${i}" data-k="${k}" aria-label="Gracz ${i + 1}: ${k === 'fid' ? 'frakcja' : 'przywódca'}">${opts.map(([v, n]) => `<option value="${v}" ${v === cur ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>`;
  modal(`<h2>Gra na zmianę</h2><p class="muted">Każdy gra swój dzień, potem oddaje komputer następnej osobie. Mapa jest zasłonięta do chwili, gdy kolejny gracz potwierdzi, że siedzi przed ekranem. Bitwy między graczami rozgrywacie razem, na zmianę.</p>
    <div class="list">${list().map((q, i) => { const f = FMAP[q.fid]; return `<div class="li">${iconHTML(heroPortrait(f, q.lid), 56)}<b style="color:${f.color}">Gracz ${i + 1}</b><span class="grow row" style="margin:0">${sel(i, 'fid', FACTIONS.map(f => [f.id, f.name]), q.fid)}${sel(i, 'lid', f.leaders.map((L, j) => [j, L.name]), q.lid)}</span></div>`; }).join('')}</div>
    <p><span class="tag">Cel: ${esc(GOALS[goal].name)}</span> ${esc(GOALS[goal].desc)} Wygrywa pierwszy, komu się uda.</p>
    <div class="row"><button data-a="back">◀ Wróć</button><span class="sep"></span><button class="main" data-a="start">Do boju!</button></div>`, a => { if (a === 'back') menu(); if (a === 'start') start(); });
  $('#mbox').querySelectorAll('select').forEach(el => el.onchange = () => {
    const i = +el.dataset.p, all = list(), v = el.value, was = all[i].fid;
    if (el.dataset.k === 'lid') all[i].lid = +v; else { const other = all.find((q, j) => j !== i && q.fid === v); if (other) Object.assign(other, { fid: was, lid: 0 }); Object.assign(all[i], { fid: v, lid: 0 }); } // zajęta frakcja: zamiana
    chosen = all[0].fid; chosenLid = all[0].lid; playersScreen();
  });
}
const unitSpriteFor = f => heroPortrait(f);
function briefing() {
  at('odprawa/' + chosen);
  const f = FMAP[chosen];
  const units = f.units.map(u => `<div class="li">${iconHTML(unitSprite(u, false, 2), 52)}<div class="grow"><b>${esc(u.name)}</b> <span class="muted">poz. ${u.tier}${u.shots ? ' · strzela' : ''}</span><div class="unitinfo">${esc(u.desc)} <i>(${esc(specText(u))})</i></div></div></div>`).join('');
  modal(`<img class="scene" src="${sceneURL(f, f.color)}" alt="">
    <h2 style="color:${f.color}">${f.symbol} ${esc(f.name)}</h2>
    <p>${esc(f.desc)}</p>
    <p><span class="tag" style="color:${f.color}">Premia frakcji</span> ${esc(traitText(f))}</p>
    <h3>Wybierz przywódcę</h3><div class="grid lgrid">${leaderCards(f, chosenLid, 'l')}</div>
    <div class="quote">${esc(f.leaders[chosenLid].quote)}</div>
    <p><span class="tag">Cel: ${esc(GOALS[goal].name)}</span> ${esc(GOALS[goal].desc)}</p>
    <p class="muted">Misja: zachowaj stolicę <b>${esc(f.capital)}</b> i zdobądź stolice wszystkich rywali. Kopalnie dają złoto i surowce (🧱 beton, ⛽ paliwo, 👍 lajki) potrzebne do budowy i najsilniejszych jednostek. Co tydzień nowi rekruci i wydarzenie tygodnia. Prawy przycisk (albo przytrzymanie) pokazuje szczegóły jednostki.</p>
    <p class="muted keys">Klawisze: spacja — koniec dnia, H — następny bohater, M — marsz po trasie, N — nazwy obiektów, T — miasto, K — królestwo, S — zapis, strzałki — kamera, X — tempo. W bitwie: spacja — obrona, W — czekaj, C — czary, A — auto.</p>
    <h3>Jednostki</h3><div class="list">${units}</div>
    <div class="row"><button data-a="back">◀ Wróć</button><span class="sep"></span><button class="main" data-a="start">Do boju!</button></div>`,
  a => { if (a === 'back') menu(); if (a === 'start') start(); if (a.startsWith('l:')) { chosenLid = +a.slice(2); briefing(); } });
}
// karty przywódców: portret, imię, umiejętność (odprawa i Bar Mleczny)
export const leaderCards = (f, sel, act, dis = () => false) => f.leaders.map((L, i) => `<button class="fcard lcard ${i === sel ? 'sel' : ''}" data-a="${act}:${i}" style="border-color:${f.color}" ${dis(i) ? 'disabled' : ''}>
  <span class="row" style="margin:0">${iconHTML(heroPortrait(f, i), 56)}<b>${esc(L.name)}</b></span>
  <span class="tag" style="color:${f.color}">${esc(L.abilityName)}</span><span class="unitinfo">${esc(abilityText(L))} (raz na bitwę)</span></button>`).join('');
function balanceScreen() {
  at('balans');
  modal('<h2>Test balansu</h2><p>Liczę bitwy AI kontra AI… (to chwilę potrwa)</p>');
  setTimeout(() => {
    if (router.path !== 'balans') return; // gracz zdążył wyjść
    const rows = testBalansu(36, () => {});
    modal(`<h2>Test balansu</h2><p class="muted">Każda para frakcji: 36 bitew, połowa z zamianą stron, wszystkie pary przywódców, armie z 1–4 tygodni rozwoju. W konsoli: <code>testBalansu(liczba)</code>.</p>
      <table><tr><th>Frakcja</th><th class="num">Wygrane</th><th class="num">Bitwy</th><th class="num">%</th></tr>
      ${rows.map(r => `<tr><td>${esc(r.frakcja)}</td><td class="num">${r.wygrane}</td><td class="num">${r.bitwy}</td><td class="num" style="color:${r.proc >= 45 && r.proc <= 55 ? 'var(--good)' : 'var(--bad)'}">${r.proc}%</td></tr><tr><td colspan="4" class="unitinfo">${r.przywodcy.map(p => `${esc(p.name)} ${p.proc}%`).join(' · ')}</td></tr>`).join('')}</table>
      <div class="row"><span class="sep"></span><button class="main" data-a="back">OK</button></div>`, () => menu());
  }, 50);
}

// ---------- kampania: misje po kolei, postęp w przeglądarce ----------
const CAMP = 'herosi-kampania';
const VET = 'herosi-weteran', VKEYS = ['level', 'xp', 'att', 'def', 'power', 'maxMana', 'luck', 'morale', 'spd', 'skills', 'spells', 'arts', 'machines', 'points'];
// weteran: najbardziej doświadczony bohater wygranej misji przechodzi do następnej (cechy, umiejętności, czary, artefakty; bez armii)
const vetFor = i => { try { const v = JSON.parse(localStorage.getItem(VET)); return v && v.from === i - 1 ? v : null; } catch { return null; } };
const vetText = v => `${v.name}, poz. ${v.level} · atak ${v.att} · obrona ${v.def} · ${Object.keys(v.skills || {}).length} umiejętności · ${(v.arts || []).length} artefaktów`;
const campDone = () => { try { return +localStorage.getItem(CAMP) || 0; } catch { return 0; } };
function campaignScreen() {
  at('kampania');
  const done = campDone();
  modal(`<h2>📜 Kampania</h2><p class="muted">Siedem misji po kolei, każda inną frakcją, na stałej mapie i z własnym celem. Ukończona misja odblokowuje następną.</p>
    <div class="list">${CAMPAIGN.map((m, i) => { const f = FMAP[m.fid]; return `<button class="li" data-a="m:${i}" style="text-align:left" ${i > done ? 'disabled' : ''}>${iconHTML(heroPortrait(f), 44)}<div class="grow"><b>${i + 1}. ${esc(m.name)}</b> ${i < done ? '✅' : i > done ? '🔒' : '▶'} <span class="unitinfo">${esc(f.name)} · mapa ${esc(SIZES[m.size].name.toLowerCase())} · ${esc(DIFF[m.difficulty].name.toLowerCase())} · ${esc(goalDesc(m.goal, m))}</span></div></button>`; }).join('')}</div>
    <div class="row"><button data-a="back">◀ Wróć</button></div>`, a => { if (a === 'back') menu(); else if (a.startsWith('m:')) { chosenLid = 0; missionBriefing(+a.slice(2)); } });
}
function missionBriefing(i) {
  at('kampania/' + (i + 1));
  const m = CAMPAIGN[i], f = FMAP[m.fid];
  modal(`<img class="scene" src="${sceneURL(f, f.color)}" alt="">
    <h2 style="color:${f.color}">Misja ${i + 1}: ${esc(m.name)}</h2>
    <p class="quote">${esc(m.story)}</p>
    <p><span class="tag">Cel</span> ${esc(goalDesc(m.goal, m))}</p>
    <p><span class="tag" style="color:${f.color}">${f.symbol} ${esc(f.name)}</span> ${esc(traitText(f))}</p>
    ${vetFor(i) ? `<p><span class="tag">Weteran</span> ${esc(vetText(vetFor(i)))}. Doświadczenie, umiejętności, czary i artefakty przejdą na wybranego przywódcę (armia zostaje w poprzedniej misji).</p>` : ''}
    <h3>Wybierz przywódcę</h3><div class="grid lgrid">${leaderCards(f, chosenLid, 'l')}</div>
    <div class="row"><button data-a="back">◀ Misje</button><span class="sep"></span><button class="main" data-a="start">Do boju!</button></div>`,
  a => { if (a === 'back') campaignScreen(); if (a === 'start') { chosen = m.fid; start({ humanFid: m.fid, opponents: m.opponents, difficulty: m.difficulty, size: m.size, goal: m.goal, goalGold: m.gold, goalTowns: m.towns, days: m.days, seed: m.seed, tune: m.tune }, i); } if (a.startsWith('l:')) { chosenLid = +a.slice(2); missionBriefing(i); } });
}

// ---------- gra na mapie ----------
function start(opts = { humanFid: chosen, rivals, opponents: opp, difficulty: diff, size: msize, goal }, mission) {
  closeModal();
  if (hot === 1) rivals = [];
  G = newGame({ ...opts, humanLid: chosenLid });
  G.humanFid = chosen; G.humanLid = chosenLid; G.mission = mission; if (mission === 0) startTutorial(G);
  const v = mission !== undefined && vetFor(mission), h0 = G.heroes.find(h => h.owner === G.me);
  if (v && h0) { for (const k of VKEYS) if (v[k] !== undefined) h0[k] = structuredClone(v[k]); h0.mpMax = heroBaseMp(h0.fid) + (v.mpBonus || 0); h0.mp = mpFull(G, h0); h0.mana = h0.maxMana; }
  enterGame(); at('mapa'); saveGame(SES);
  if (v && h0) say(`${h0.name} przejmuje doświadczenie weterana: poziom ${h0.level}.`);
  say(`Dzień 1. ${FMAP[chosen].leaders[chosenLid].name}: ${FMAP[chosen].leaders[chosenLid].quote}${mission !== undefined ? ` Misja: ${goalDesc(G.goal, { gold: G.goalGold, towns: G.goalTowns, days: G.days })}` : ''}`);
}
// zapis gry w przeglądarce (localStorage): stan bez płócien i funkcji
const SAVE = 'herosi-zapis', SLOTS = [SAVE, SAVE + '-2', SAVE + '-3'], AUTO = 'herosi-autozapis';
export const SES = 'herosi-sesja'; const store = key => key === SES ? sessionStorage : localStorage; // sesja: gra z tej karty, wraca po odświeżeniu strony i nie rusza zapisów
const savedOver = key => { try { return !!JSON.parse(store(key).getItem(key)).over; } catch { return false; } };
let slot = SAVE; // miejsce, do którego trafia szybki zapis (S)
const packGame = () => JSON.stringify({ ...G, hooks: undefined, terrain: undefined, r: undefined, pendingWeek: undefined, tiles: [...G.tiles], fog: G.fog ? [...G.fog] : null, fogs: G.fogs && Object.fromEntries(Object.entries(G.fogs).map(([k, f]) => [k, [...f]])), blockedTiles: [...G.blockedTiles], log: G.log.slice(-30), savedAt: new Date().toLocaleString('pl-PL') });
export function saveGame(key = slot) { try { store(key).setItem(key, packGame()); return true; } catch { return false; } }
export function loadGame(key) {
  let S; try { S = JSON.parse(store(key).getItem(key)); } catch { S = null; }
  if (!S) { say('Brak zapisu.'); return false; }
  openGame(S, key === MAPKEY, key === SES); return true;
}
function openGame(S, map, ses) {
  closeModal();
  setSize(S.mw || 36, S.mh || 28);
  G = { ...S, me: S.me || 0, humans: S.humans || 1, tiles: Uint8Array.from(S.tiles), fog: S.fog ? Uint8Array.from(S.fog) : null, fogs: S.fogs && Object.fromEntries(Object.entries(S.fogs).map(([k, f]) => [k, Uint8Array.from(f)])), blockedTiles: new Set(S.blockedTiles), r: mulberry((S.seed + S.day * 7919) >>> 0) };
  chosen = G.humanFid || G.players[0].fid; chosenLid = G.humanLid || 0;
  enterGame(); showGoal(); renderPanel(); say(`Wczytano grę: dzień ${G.day}.`);
  if (map) return;
  at('mapa'); if (!ses) saveGame(SES);
  if (G.humans > 1 && !G.over) passScreen(); else afterAction(); // zaległy awans albo koniec gry
}
export const saveInfo = key => { try { const S = JSON.parse(store(key).getItem(key)); return S ? `${S.humans > 1 ? S.humans + ' graczy' : FMAP[S.players[0].fid].short}, dzień ${S.day}${S.mission >= 0 && CAMPAIGN[S.mission] ? ', misja ' + (S.mission + 1) : ''} (${S.savedAt || ''})` : null; } catch { return null; } };
// ekran zapisów: z menu tylko wczytuje, w grze (jako okno) także zapisuje
function savesScreen(note = '') {
  const inG = !!G; if (!inG) at('zapisy');
  const row = (key, name, auto) => { const i = saveInfo(key); return `<div class="li"><div class="grow"><b>${name}</b><div class="unitinfo">${i ? esc(i) : 'puste'}</div></div>${inG && !auto ? `<button data-a="s:${key}">${i ? 'Nadpisz' : 'Zapisz'}</button>` : ''}<button data-a="l:${key}" ${i ? '' : 'disabled'}>Wczytaj</button></div>`; };
  modal(`<h2>💾 Zapisy</h2>${note ? `<p class="good">${esc(note)}</p>` : ''}<div class="list">${row(AUTO, 'Autozapis z początku dnia', true)}${SLOTS.map((k, i) => row(k, 'Miejsce ' + (i + 1))).join('')}</div>
    <p class="muted">Zapisy leżą w tej przeglądarce. Plik przeniesie grę na inny komputer albo telefon.</p>
    <div class="row">${inG ? '<button data-a="file">⬇ Zapisz do pliku</button>' : ''}<button data-a="pick">⬆ Wczytaj z pliku</button><input id="savef" type="file" accept=".json,application/json" hidden><span class="sep"></span>${inG ? '<button data-a="menu">Wyjdź do menu</button>' : ''}<button class="main" data-a="x">${inG ? 'Wróć do gry' : '◀ Menu'}</button></div>`, a => {
    const key = a.slice(2);
    if (a === 'x') { if (inG) closeModal(); else menu(); }
    if (a === 'menu') { saveGame(SES); menu(); }
    if (a.startsWith('s:')) { slot = key; savesScreen(saveGame(key) ? 'Gra zapisana. Kopia zapasowa w szufladzie biurka.' : 'Nie udało się zapisać (pamięć przeglądarki?).'); }
    if (a.startsWith('l:')) { if (SLOTS.includes(key)) slot = key; loadGame(key); }
    if (a === 'file') { const u = URL.createObjectURL(new Blob([packGame()], { type: 'application/json' })), q = document.createElement('a'); q.href = u; q.download = `herosi-dzien-${G.day}.json`; q.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); }
    if (a === 'pick') $('#savef').click();
  });
  $('#savef').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    let S = null; try { S = checkSave(JSON.parse(await f.text())); } catch { /* to nie JSON */ }
    if (S) openGame(S); else savesScreen('Ten plik nie jest zapisem tej gry albo jest uszkodzony.');
  };
}
$('#bSave').onclick = () => { if (G && !busy && !G.over) savesScreen(); };
const quickSave = () => say(saveGame() ? `Gra zapisana (miejsce ${SLOTS.indexOf(slot) + 1}). Kopia zapasowa w szufladzie biurka.` : 'Nie udało się zapisać (pamięć przeglądarki?).');
// teren mapy z wtopionymi drzewami i górami; po utracie płótna przez przeglądarkę piecze się ponownie
export function bakeTerrain() {
  G.terrain = renderTerrain(G.tiles, MW, MH, G.seed, Math.max(1, Math.min(RES, Math.floor(Math.sqrt(16.7e6 / (MW * MH * T * T)))))); // limit płótna w Safari: 16,7 mln pikseli
  { const x = G.terrain.getContext('2d'); x.setTransform(G.terrain.S, 0, 0, G.terrain.S, 0, 0); x.imageSmoothingEnabled = false; // drzewa i góry wtopione w teren, rzędami od góry
    const busy = new Set([...G.objects, ...G.towns].flatMap(o => [o.x + ',' + o.y, (o.x - 1) + ',' + o.y, o.x + ',' + (o.y - 1), (o.x - 1) + ',' + (o.y - 1)]));
    for (let y = 1; y < MH - 1; y++) for (let tx = 1; tx < MW - 1; tx++) {
      const v = hash(tx * 3, y * 5), t = G.tiles[y * MW + tx];
      if (LAND.includes(t) && t !== 1 && passable(G, tx, y) && !busy.has(tx + ',' + y) && v % 100 < 6) blit(x, landDeco('prop', v >> 6, G.terrain.S, t), tx * T - 1, y * T - 1); // tylko kamyki i kwiaty: ozdoba nie może udawać obiektu
    }
    // las: dwa drzewa na pole, góry: masyw zachodzący na sąsiadów; rysowane od góry, żeby bliższe przykrywały dalsze
    const deco = [], done = new Set(), land = groundMap(G.tiles, MW, MH), S = G.terrain.S;
    // pod wolnym polem drzewa i góry są niższe, żeby go nie zasłaniały
    const put = (z, img, dx, dy, k) => deco.push([z, img, dx + img.width / S * (1 - k) / 2, dy + img.height / S * (1 - k), k]);
    for (let y = 0; y < MH; y++) for (let tx = 0; tx < MW; tx++) {
      const t = G.tiles[y * MW + tx], v = hash(tx, y), j = n => (v >> n) % 5 - 2;
      const g = land[y * MW + tx], low = y && LAND.includes(G.tiles[(y - 1) * MW + tx]) ? 0.72 : 1;
      if (t === 3) { put(y * T + 14 + j(4), landDeco(3, v, S, g), tx * T - 3 + j(8), y * T - 18 + j(4), low); put(y * T + 24 + j(12), landDeco(3, v >> 3, S, g), tx * T + 9 + j(16), y * T - 8 + j(12), low); put(y * T + 18 + j(6), landDeco(3, v >> 5, S, g), tx * T + 5 + j(10), y * T - 13 + j(2), low); }
      if (t === 4 && !done.has(y * MW + tx)) {
        const blk = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([dx, dy]) => (y + dy) * MW + tx + dx);
        if (low === 1 && v % 3 && tx < MW - 1 && y < MH - 1 && blk.every(i => G.tiles[i] === 4 && !done.has(i))) { blk.forEach(i => done.add(i)); put(y * T + 50, landDeco('big', v >> 2, S, g), tx * T - 8 + j(8), y * T - 6 + j(4), 0.92); } // masyw na 2×2 pola
        else put(y * T + 20, landDeco(4, v >> 2, S, g), tx * T - 9 + j(8), y * T - 14 + j(4), low * 0.92);
      }
    }
    deco.sort((a, b) => a[0] - b[0]).forEach(([, img, dx, dy, k]) => blit(x, img, dx, dy, k)); }
  G.terrain.addEventListener?.('contextrestored', () => { if (G) { bakeTerrain(); dirty = true; } });
}
export function enterGame() {
  mini.width = MW; mini.height = MH; miniBase = null;
  G.hooks = { before: () => saveGame(SES), battle: battleHook, msg: say, townVisit: t => townScreen(t), agency: (o, h) => agencyScreen(o, h), week: ev => { G.pendingWeek = ev; }, meet: (a, b) => meetScreen(a, b), info: (title, text) => new Promise(r => modal(`<h2>${esc(title)}</h2><p class="quote">${esc(text)}</p><div class="row"><span class="sep"></span><button class="main" data-a="ok">OK</button></div>`, () => { closeModal(); r(); })), puzzle: () => { G.pendingPuzzle = true; }, choose: (title, text, opts) => new Promise(r => modal(`<h2>${esc(title)}</h2><p class="quote">${esc(text)}</p><div class="row"><span class="sep"></span>${opts.map((o, i) => `<button class="${i ? '' : 'main'}" data-a="${i}">${esc(o)}</button>`).join('')}</div>`, a => { closeModal(); r(+a); })), join: (o, h, cost) => joinOffer(o, h, cost) };
  screen = 'map'; layout(); // najpierw skala ekranu — od niej zależy rozdzielczość terenu
  bakeTerrain();
  screen = 'map'; layout();
  sel = G.heroes.find(h => h.owner === G.me); centerOn(sel || G.towns.find(t => t.owner === G.me));
  renderHud(); renderPanel();
}
function centerOn(h) { if (!h) return; cam.x = h.x * T + 16 - V.lw / 2; cam.y = h.y * T + 16 - V.lh / 2; clampCam(); dirty = true; }
function clampCam() { cam.x = Math.max(0, Math.min(MW * T - V.lw, cam.x)); cam.y = Math.max(0, Math.min(MH * T - V.lh, cam.y)); }
const hash = (x, y) => ((x * 73856093) ^ (y * 19349663)) >>> 0;

// mgła: maska 1 px na pole, rozmyta i wypełniona fakturą chmur; przeliczana tylko po zmianie odkrytych pól
let fogC = null, fogSig = '', cloudC = null, fogTex = null;
function fogLayer() {
  let sig = 0; for (let i = 0; i < G.fog.length; i++) if (G.fog[i]) sig = (sig * 31 + i) | 0;
  if (fogC && fogSig === sig + ':' + MW) return fogC;
  fogSig = sig + ':' + MW;
  const K = 8, m = document.createElement('canvas'); m.width = MW + 2; m.height = MH + 2; const mx = m.getContext('2d');
  mx.fillStyle = '#000'; mx.fillRect(0, 0, MW + 2, MH + 2);
  for (let i = 0; i < MW * MH; i++) if (G.fog[i]) mx.clearRect(i % MW + 1, ((i / MW) | 0) + 1, 1, 1);
  fogC ||= document.createElement('canvas'); fogC.width = (MW + 2) * K; fogC.height = (MH + 2) * K;
  const f = fogC.getContext('2d'); f.clearRect(0, 0, fogC.width, fogC.height);
  f.imageSmoothingEnabled = true; f.filter = `blur(${K * 0.35}px)`; f.drawImage(m, 0, 0, fogC.width, fogC.height); f.filter = 'none';
  if (!fogTex) { // faktura chmur: ciemny fiolet z jaśniejszymi smugami
    fogTex = document.createElement('canvas'); fogTex.width = fogTex.height = 128; const t = fogTex.getContext('2d'), rnd = mulberry(7);
    t.fillStyle = '#0f0d18'; t.fillRect(0, 0, 128, 128); t.filter = 'blur(5px)';
    for (let i = 0; i < 40; i++) { t.fillStyle = rnd() < 0.5 ? '#262040' : '#1a1528'; t.beginPath(); t.ellipse(rnd() * 128, rnd() * 128, 8 + rnd() * 18, 5 + rnd() * 9, 0, 0, 7); t.fill(); }
  }
  f.globalCompositeOperation = 'source-in'; f.fillStyle = f.createPattern(fogTex, 'repeat'); f.fillRect(0, 0, fogC.width, fogC.height); f.globalCompositeOperation = 'source-over';
  return fogC;
}
function cloudShadow() {
  if (cloudC) return cloudC;
  cloudC = document.createElement('canvas'); cloudC.width = 240; cloudC.height = 150; const x = cloudC.getContext('2d'); x.filter = 'blur(14px)'; x.fillStyle = '#0b1a2a';
  for (const [a, b, rx, ry] of [[80, 80, 55, 35], [130, 65, 60, 40], [170, 85, 45, 30], [110, 95, 70, 28]]) { x.beginPath(); x.ellipse(a, b, rx, ry, 0, 0, 7); x.fill(); }
  return cloudC;
}
const HV = new WeakMap(); // bohater → pozycja w trakcie marszu i kierunek patrzenia
// płynny krok między polami: przesuw, podskok, zwrot w stronę ruchu
function march(h, a, ms) {
  ms /= speed;
  dirty = true; if (!a || (a.x === h.x && a.y === h.y) || Math.abs(a.x - h.x) > 1 || Math.abs(a.y - h.y) > 1) return; // skok (kapitulacja do miasta) bez przesuwu
  const b = { x: h.x, y: h.y }, face = b.x < a.x ? true : b.x > a.x ? false : HV.get(h)?.face, t0 = performance.now();
  return new Promise(res => { const f = () => { const k = Math.min(1, (performance.now() - t0) / ms); HV.set(h, k < 1 ? { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, face, k } : { face }); dirty = true; if (k < 1) requestAnimationFrame(f); else res(); }; f(); });
}
const RIM = { foe: '#1a1026', site: '#ffffff', loot: '#fee761' }; // obwódki: wróg, budynek, do zabrania
let names = false; // podpisy obiektów (N)
function drawMap() {
  pc.setTransform(RES, 0, 0, RES, 0, 0); pc.imageSmoothingEnabled = false;
  pc.fillStyle = PAL.black; pc.fillRect(0, 0, V.lw, V.lh);
  const cx = Math.round(cam.x * RES) / RES, cy = Math.round(cam.y * RES) / RES;
  if (G.terrain) blit(pc, G.terrain, -cx, -cy); // teren piecze się chwilę po starcie / odzyskaniu kontekstu
  for (const [hx, hy] of G.holes || []) { pc.fillStyle = '#3e2731'; pc.beginPath(); pc.ellipse(hx * T - cx + 16, hy * T - cy + 22, 9, 4, 0, 0, 7); pc.fill(); } // wykopane dziury
  if (plan && sel) plan.path.forEach((st, i) => {
    const last = i === plan.path.length - 1, x = st.x * T - cx + 16, y = st.y * T - cy + 16, c = (plan.costs?.[i] ?? i) <= sel.mp ? PAL.green : PAL.red;
    if (last) { pc.fillStyle = PAL.black; pc.fillRect(x - 4, y - 4, 8, 8); pc.fillStyle = c; pc.fillRect(x - 3, y - 3, 6, 6); return; }
    const nx = plan.path[i + 1]; pc.save(); pc.translate(x, y); pc.rotate(Math.atan2(nx.y - st.y, nx.x - st.x)); pc.lineCap = pc.lineJoin = 'round'; // strzałka w stronę następnego kroku
    for (const [col, w] of [[PAL.black, 4], [c, 2]]) { pc.strokeStyle = col; pc.lineWidth = w; pc.beginPath(); pc.moveTo(-3, -4); pc.lineTo(2, 0); pc.lineTo(-3, 4); pc.stroke(); }
    pc.restore();
  });
  // obiekty, miasta i bohaterowie w kolejności od góry (głębia)
  const items = [];
  const seen = (x, y) => !G.fog || G.fog[y * MW + x];
  const shade = (x, y, rx) => { pc.globalAlpha = 0.3; pc.fillStyle = PAL.black; pc.beginPath(); pc.ellipse(x + 3, y, rx, rx * 0.28, 0, 0, 7); pc.fill(); pc.globalAlpha = 1; };
  // sprite z obwódką w skali k, zakotwiczony środkiem dołu
  const put = (img, x, y, k, rim) => { const s = rim ? rimmed(img, rim) : img, w = s.width / s.S * k, h = s.height / s.S * k; pc.imageSmoothingEnabled = k !== 1; pc.drawImage(s, x - w / 2, y - h + (s.rim || 0) * k, w, h); pc.imageSmoothingEnabled = false; };
  for (const o of G.objects) if (seen(o.x, o.y)) items.push([o.y, () => {
    const now = performance.now(), X = o.x * T - cx + 16, Y = o.y * T - cy + 31, wet = G.tiles[o.y * MW + o.x] === 2;
    if (o.type === 'monster') { // oddycha i patrzy na wybranego bohatera; straż przejścia jest większa
      const k = o.gate ? 1.35 : 1.15, br = 1 + Math.sin(now / 600 + o.x * 1.7 + o.y) * 0.035; if (!wet) shade(X, Y - 2, 11 * k);
      pc.save(); pc.translate(X, Y - (wet ? 8 : 0)); pc.scale(1, br); put(unitSprite(UNITS[o.guard.army[0].uid], !(sel && sel.x > o.x), RES), 0, 0, k, RIM.foe); pc.restore();
      if (wet) blit(pc, objSprite('hull', null, RES), X - 17, Y - 32); return; // piraci w łodzi
    }
    const owned = (o.type === 'mine' || o.type === 'agency') && o.owner >= 0 ? G.players[o.owner].color : null, built = ['mine', 'site', 'bank', 'agency'].includes(o.type), k = built ? 1.4 : 1.1;
    if (!wet) shade(X, Y - 2, built ? 19 : 11);
    // obwódka: kolor właściciela, biała = budynek, żółta = do zabrania
    put(objSprite(o.type === 'mine' ? o.mine : o.type === 'res' ? 'r_' + o.res : o.type === 'site' ? o.site : o.type, owned, RES), X, Y, k, owned || (built ? RIM.site : RIM.loot));
    pc.save(); pc.translate(X - 17 * k, Y - 32 * k); pc.scale(k, k);
    if (o.site === 'mlyn') { // śmigła wiatraka: cień i obrys, potem białe łopaty
      const a0 = now / 900, hx = 16, hy = 9;
      for (const [col, lw] of [[PAL.black, 3.2], [PAL.white, 1.8]]) { pc.strokeStyle = col; pc.lineWidth = lw; pc.beginPath(); for (let k = 0; k < 4; k++) { const a = a0 + k * Math.PI / 2; pc.moveTo(hx, hy); pc.lineTo(hx + Math.cos(a) * 12, hy + Math.sin(a) * 12); } pc.stroke(); }
      pc.fillStyle = PAL.dgray; pc.fillRect(hx - 1, hy - 1, 2, 2);
    }
    const smoke = o.mine === 'betoniarnia' ? [21, 0] : o.mine === 'trolle' ? [16, 0] : o.site === 'grill' ? [16, 6] : null;
    if (smoke) for (let k = 0; k < 3; k++) { // dym z komina: kłęby rosną, bledną i dryfują z wiatrem
      const ph = (now / 1800 + k / 3) % 1; pc.globalAlpha = 0.55 * (1 - ph); pc.fillStyle = PAL.lgray;
      pc.beginPath(); pc.arc(smoke[0] + ph * 6 + Math.sin(now / 400 + k) * 1.2, smoke[1] - ph * 16, 1.5 + ph * 3.5, 0, 7); pc.fill(); pc.globalAlpha = 1;
    }
    pc.restore();
    if (o.type === 'res' || o.type === 'chest' || o.type === 'art') { // skarby migoczą
      const v = hash(o.x, o.y), ph = (now / 1100 + (v % 1000) / 1000) % 1;
      if (ph < 0.25) { const a = Math.sin(ph / 0.25 * Math.PI), px = o.x * T - cx + 6 + v % 20, py = o.y * T - cy + 8 + (v >> 4) % 14; pc.globalAlpha = a; pc.fillStyle = PAL.white; pc.fillRect(px - 1.5 * a, py, 3 * a + 1, 1); pc.fillRect(px, py - 1.5 * a, 1, 3 * a + 1); pc.globalAlpha = 1; }
    }
    if (o.guard) { shade(X - 15, Y, 10); put(unitSprite(UNITS[o.guard.army[0].uid], true, RES), X - 15, Y + 2, 1, RIM.foe); }
  }]);
  for (const t of G.towns) if (seen(t.x, t.y)) items.push([t.y, () => { shade(t.x * T - cx, t.y * T - cy + 26, 36); put(townSprite(FMAP[t.fid], G.players[t.owner].color, RES), t.x * T - cx, t.y * T - cy + 29, 1.3, G.players[t.owner].color); }]);
  const bob = Math.round(Math.sin(performance.now() / 220) * RES) / RES;
  for (const h of G.heroes) if (seen(h.x, h.y)) { const v = HV.get(h) || {}, hx = v.x ?? h.x, hy = v.y ?? h.y; items.push([hy + 0.5, () => {
    const px = hx * T - cx, py = hy * T - cy, col = G.players[h.owner].color, mv = v.k != null, hop = mv ? Math.abs(Math.sin(v.k * Math.PI)) * 2.5 : 0;
    if (!h.boat) {
      blit(pc, shadowSprite(RES), px + 3, py + 26);
      pc.beginPath(); pc.ellipse(px + 16, py + 28.5, 11, 3.5, 0, 0, 7); pc.fillStyle = col + '44'; pc.fill(); pc.lineWidth = h === sel ? 1.5 : 1; pc.strokeStyle = h === sel ? PAL.yellow : col; pc.stroke(); // podstawka w kolorze gracza
    }
    if (mv && !h.boat) for (let i = 0; i < 2; i++) { const q = (v.k + i * 0.5) % 1, dx = v.face ? 1 : -1; pc.globalAlpha = 0.45 * (1 - q); pc.fillStyle = PAL.tan; pc.beginPath(); pc.arc(px + 16 + dx * (5 + q * 6), py + 28 - q * 3, 1 + q * 2.5, 0, 7); pc.fill(); pc.globalAlpha = 1; } // kurz spod nóg
    pc.save(); const ax = px + 16, ay = py + 29; pc.translate(ax, ay); if (mv) pc.rotate(Math.sin(v.k * Math.PI * 2) * 0.06); if (v.face) pc.scale(-1, 1); pc.translate(-ax, -ay);
    put(heroMapSprite(FMAP[h.fid], col, h.lid || 0, RES), px + 16, py + 30 - (h.boat ? 6 : 0) - hop + (h === sel && !mv ? bob : 0), 1.25, h === sel ? RIM.loot : col);
    if (h.boat) blit(pc, objSprite('hull', null, RES), px - 1, py - 1); // kadłub przed bohaterem: siedzi w łodzi
    pc.restore();
  }]); }
  items.sort((a, b) => a[0] - b[0]).forEach(([, f]) => f());
  if (sel) dirty = true; // podskakujący bohater
  const now = performance.now(), x0 = Math.max(0, Math.floor(cx / T)), x1 = Math.min(MW - 1, Math.floor((cx + V.lw) / T)), y0 = Math.max(0, Math.floor(cy / T)), y1 = Math.min(MH - 1, Math.floor((cy + V.lh) / T));
  // błyski słońca na wodzie
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) if (G.tiles[ty * MW + tx] === 2) for (let k = 0; k < 2; k++) {
    const v = hash(tx * 7 + k, ty * 13), ph = (now / 1400 + (v % 1000) / 1000) % 1; if (ph > 0.3) continue;
    const a = Math.sin(ph / 0.3 * Math.PI), px = tx * T - cx + 4 + v % 22, py = ty * T - cy + 4 + (v >> 5) % 22;
    pc.globalAlpha = a; pc.fillStyle = PAL.white; pc.fillRect(px, py, 3 * a + 1, 1); pc.fillStyle = PAL.cyan; pc.fillRect(px + 1, py - 1, 1, 1); pc.globalAlpha = 1;
  }
  // cienie chmur płynące nad mapą
  pc.imageSmoothingEnabled = true; pc.globalAlpha = 0.07;
  for (let i = 0; i < 4; i++) { const wx = MW * T + 500, px = ((now / 60 * (0.8 + i * 0.15) + i * 977) % wx) - 250, py = ((i * 613) % (MH * T)) + Math.sin(now / 9000 + i) * 30; pc.drawImage(cloudShadow(), px - cx, py - cy, 240, 150); }
  pc.globalAlpha = 1;
  // mgła wojny: miękka, chmurna krawędź
  if (G.fog) pc.drawImage(fogLayer(), -cx - T, -cy - T, (MW + 2) * T, (MH + 2) * T);
  pc.imageSmoothingEnabled = false;
  dirty = true; // woda i chmury żyją
  beginFx();
  const ts = Math.max(8, minPx(13));
  for (const t of G.towns) if (seen(t.x, t.y)) text(t.name, t.x * T - cx, t.y * T - cy + 30, { size: ts, color: G.players[t.owner].color, box: '#181425cc', bold: true });
  for (const o of G.objects) if (o.guard && seen(o.x, o.y)) text(String(o.guard.army[0].count), o.x * T - cx + (o.type === 'monster' ? 26 : 2), o.y * T - cy + 28, { size: Math.max(9, minPx(17)), box: '#a22633', bold: true });
  if (names) for (const o of G.objects) if (o.type !== 'monster' && seen(o.x, o.y)) text(label(o), o.x * T - cx + 16, o.y * T - cy + 38, { size: ts * 0.85, color: PAL.white, box: '#181425bb' });
  for (const h of G.heroes) if (h.owner !== G.me && seen(h.x, h.y)) text(h.name, h.x * T - cx + 16, h.y * T - cy - 6, { size: ts * 0.9, color: G.players[h.owner].color, box: '#181425aa' });
  if (plan?.costs && sel) { const e = plan.path.at(-1), over = plan.costs.at(-1) - sel.mp, days = over <= 0 ? 1 : 1 + Math.ceil(over / Math.max(1, mpFull(G, sel))); // ile dni drogi
    if (days > 1) text(`${days} dni`, e.x * T - cx + 16, e.y * T - cy + 4, { size: ts * 0.9, color: PAL.white, box: '#a22633dd' }); }
  if (mouseT && !ptr && !busy) { const over = townOver(mouseT.x, mouseT.y), th = over ? { kind: 'town', obj: over } : thingAt(G, mouseT.x, mouseT.y); // podpis tego, co pod kursorem
    if (th && seen(mouseT.x, mouseT.y) && th.obj !== sel) {
      const X = mouseT.x * T - cx + 16, Y = mouseT.y * T - cy - 4, d = threat(th);
      text(describe(th).split(/[.(:]/)[0].trim(), X, Y - (d ? ts * 1.3 : 0), { size: ts, color: PAL.white, box: '#181425dd' });
      if (d) text(d[0], X, Y, { size: ts, color: d[1], box: '#181425dd', bold: true });
    } }
  if (dayBanner) { const k = (performance.now() - dayBanner) / 2200; if (k >= 1) dayBanner = 0; else { // napis nowego dnia
    fc.globalAlpha = Math.min(1, k * 6, (1 - k) * 3); text(`Dzień ${G.day}${(G.day - 1) % 7 === 0 ? ` · tydzień ${Math.ceil(G.day / 7)}` : ''}`, V.lw / 2, V.lh * 0.3 - (1 - k) * 6, { size: Math.max(16, minPx(30)), color: PAL.yellow, bold: true }); fc.globalAlpha = 1; } }
  drawFloats(cx, cy);
  drawMini();
}
// minimapa jak w Heroes: teren, właściciele, bohaterowie i ramka widoku
const mini = $('#mini'), mc = mini.getContext('2d');
const MINI_COL = { 0: PAL.green2, 1: PAL.tan, 2: PAL.dblue, 3: PAL.dgreen, 4: PAL.dgray, 5: PAL.sand, 6: PAL.white, 7: '#b9a656' };
let miniBase = null, miniTick = 0;
function drawMini() {
  if (++miniTick % 6 && miniBase) return; // co kilka klatek wystarczy
  if (!miniBase || miniBase.G !== G) {
    miniBase = { G, img: mc.createImageData(MW, MH) };
    for (let i = 0; i < MW * MH; i++) { const c = MINI_COL[G.tiles[i]], v = [1, 3, 5].map(k => parseInt(c.slice(k, k + 2), 16)); miniBase.img.data.set([...v, 255], i * 4); }
  }
  mc.putImageData(miniBase.img, 0, 0);
  const fogged = (x, y) => G.fog && !G.fog[y * MW + x];
  for (const o of G.objects) if ((o.type === 'mine' || o.type === 'agency') && !fogged(o.x, o.y)) { mc.fillStyle = o.owner >= 0 ? G.players[o.owner].color : PAL.lgray; mc.fillRect(o.x, o.y, 1, 1); }
  for (const t of G.towns) if (!fogged(t.x, t.y)) { mc.fillStyle = G.players[t.owner].color; mc.fillRect(t.x - 1, t.y - 1, 2, 2); }
  if (G.fog) { mc.fillStyle = '#0f0d18'; for (let i = 0; i < MW * MH; i++) if (!G.fog[i]) mc.fillRect(i % MW, (i / MW) | 0, 1, 1); }
  for (const h of G.heroes) if (!fogged(h.x, h.y)) { mc.fillStyle = h.owner === G.me ? PAL.white : G.players[h.owner].color; mc.fillRect(h.x, h.y, 1, 1); }
  mc.strokeStyle = PAL.white; mc.lineWidth = 0.5; mc.strokeRect(cam.x / T + 0.25, cam.y / T + 0.25, V.lw / T - 0.5, V.lh / T - 0.5);
}
mini.addEventListener('pointerdown', e => {
  if (screen !== 'map' || !G) return;
  const r = mini.getBoundingClientRect();
  cam.x = (e.clientX - r.left) / r.width * MW * T - V.lw / 2; cam.y = (e.clientY - r.top) / r.height * MH * T - V.lh / 2;
  clampCam(); miniTick = 0; dirty = true; e.stopPropagation();
});

export function renderHud() { hud(); showTip(); }
function hud() {
  const hd = $('#hud'), on = screen === 'map' && G;
  mini.style.display = on ? '' : 'none';
  if (on && ED) { for (const id of ['#bHero', '#bTown', '#bEnd', '#bKing', '#bSave']) $(id).style.display = 'none'; const side = $('#side'); if (side.style.display !== 'none') { side.style.display = 'none'; layout(); } hd.innerHTML = `<b>🗺 Edytor map</b><span class="muted">${MW}×${MH} · ${G.towns.length} miast · ${G.objects.length} obiektów</span>`; return; }
  for (const id of ['#bHero', '#bTown', '#bEnd', '#bKing', '#bSave']) $(id).style.display = on ? '' : 'none';
  $('#bNam').style.display = on ? '' : 'none';
  const side = $('#side'), was = side.style.display; side.style.display = on ? '' : 'none'; if (was !== side.style.display) layout();
  if (!on) { hd.innerHTML = screen === 'battle' && BT ? `<b>Bitwa</b> runda ${BT.b.round}` : '<b>Herosi z Dykty</b>'; return; }
  const p = G.players[G.me], f = FMAP[p.fid];
  const ri = resIncome(G, p);
  hd.innerHTML = `<span style="color:${f.color}">${f.symbol} ${esc(f.short)}</span><span>💰 <b>${p.gold}</b> <span class="muted">(+${income(G, p)})</span></span>${RESOURCES.map(r => `<span title="${r.name}">${r.icon} <b>${p.res[r.id] || 0}</b>${ri[r.id] ? `<span class="muted">(+${ri[r.id]})</span>` : ''}</span>`).join('')}${G.humans > 1 ? `<b style="color:${p.color}">${esc(p.name)}</b>` : ''}<span>Dzień <b>${G.day}</b> · tydz. ${Math.ceil(G.day / 7)}</span>`
    + (sel ? `<span>Ruch <b>${Math.floor(sel.mp)}</b>/${mpFull(G, sel)}</span>` : '');
  $('#bEnd').disabled = busy;
}
function armyHTML(army, size = 36) {
  return army.map(a => `<div class="stack" title="${esc(UNITS[a.uid].name)}">${iconHTML(unitSprite(UNITS[a.uid], false, 2), size)}<span class="n">${a.count}</span></div>`).join('') || '<span class="muted">pusto</span>';
}
// panel boczny jak w Heroes: bohaterowie (pasek ruchu i many) i miasta; klik = wybierz/pokaż, podwójny klik w miasto = wejdź
function renderSide() {
  const side = $('#side'); if (screen !== 'map' || !G) return;
  const hs = G.heroes.filter(h => h.owner === G.me), ts = G.towns.filter(t => t.owner === G.me), col = G.players[G.me].color;
  const bar = (v, c) => `<i style="height:${Math.round(100 * Math.max(0, Math.min(1, v)))}%;background:${c}"></i>`;
  side.innerHTML = `<div class="sidehd">Bohaterowie <span class="muted">${hs.length}/${MAXH}</span></div>`
    + hs.map((h, i) => `<button class="sitem ${h === sel ? 'sel' : ''}" data-sh="${i}" title="${esc(h.name)} · poz. ${h.level} · ruch ${Math.floor(h.mp)}/${mpFull(G, h)} · mana ${h.mana || 0}/${h.maxMana || 0}">${iconHTML(heroPortrait(FMAP[h.fid], h.lid || 0), 52)}<span class="bars"><span class="bar">${bar(h.mp / mpFull(G, h), '#63c74d')}</span><span class="bar">${bar((h.mana || 0) / (h.maxMana || 1), '#0099db')}</span></span></button>`).join('')
    + `<div class="sidehd">Miasta <span class="muted">${ts.length}</span></div>`
    + ts.map((t, i) => `<button class="sitem town" data-st="${i}" title="${esc(t.name)} — klik: pokaż, podwójny klik: wejdź${heroInTown(G, t) ? ' · w mieście: ' + esc(heroInTown(G, t).name) : ''}">${iconHTML(townSprite(FMAP[t.fid], col, 1), 52)}<span class="tn">${esc(t.name)}</span>${t.builtToday ? '' : '<span class="dot" title="Można dziś budować"></span>'}</button>`).join('')
    + (ts.length ? '' : '<span class="muted" style="font-size:12px">brak — zdobądź jakieś!</span>');
  side.querySelectorAll('[data-sh]').forEach(b => b.onclick = () => { if (busy) return; const h = hs[+b.dataset.sh]; if (h === sel) { unitCard(null, { hero: h }); return; } sel = h; showGoal(); centerOn(sel); renderHud(); renderPanel(); });
  side.querySelectorAll('[data-st]').forEach(b => { const t = ts[+b.dataset.st];
    b.onclick = () => { cam.x = t.x * T + 16 - V.lw / 2; cam.y = t.y * T + 16 - V.lh / 2; clampCam(); dirty = true; };
    b.ondblclick = () => { if (!busy) townScreen(t); }; });
}
export function renderPanel() {
  const p = $('#panel');
  if (screen !== 'map' || !G) return;
  if (ED) return edPanel();
  if (!sel || !G.heroes.includes(sel)) { sel = G.heroes.find(h => h.owner === G.me) || null; }
  if (!sel) { p.innerHTML = '<span class="muted">Brak bohatera — najmij nowego w mieście.</span>'; return; }
  const mine = G.heroes.filter(h => h.owner === G.me);
  renderSide();
  p.innerHTML = `<div class="unitinfo" title="Karta bohatera"><b>${esc(sel.name)}</b> ℹ<br>poz. ${sel.level} · Atak ${sel.att} · Obr. ${sel.def} · 📖 ${sel.mana || 0}</div>${armyHTML(sel.army)}`;
  p.querySelector('.unitinfo').onclick = () => unitCard(null, { hero: sel }); p.querySelector('.unitinfo').style.cursor = 'pointer';
  p.querySelectorAll('.stack').forEach((el, i) => { el.style.cursor = 'pointer'; el.title += ' — kliknij: podziel / rozwiąż'; el.onclick = () => stackMenu(sel.army, i); });
  const sp = document.createElement('span'); sp.className = 'sep'; p.append(sp);
  const btn = (txt, title, fn) => { const b = document.createElement('button'); b.textContent = txt; b.title = title; b.onclick = fn; p.append(b); };
  if (sel.spells?.some(id => SPELLN[id].adv)) btn('📖 Czary', 'Czary przygody', advBook);
  if (plan && sel.goal) btn('▶ Idź', 'Rusz po wyznaczonej trasie (M)', goOn);
  btn('⛏ Kop', 'Kop w poszukiwaniu Złotego Kontraktu (zużywa cały ruch)', () => {
    if (busy) return; const r = dig(G, sel);
    if (r === 'woda') say('Z łodzi się nie kopie. Najpierw zejdź na ląd.');
    else if (r === 'zmeczony') say('Kopać można tylko z pełnym ruchem — rano, zanim ekipa się rozejdzie.');
    else if (r === 'skarb') { sfx('win'); modal(`<h2>Złoty Kontrakt Rządowy!</h2><p class="quote">Pod ziemią leżała teczka z umową na wszystko. Bez przetargu.</p><p>${esc(sel.name)}: ${esc(artText(GRAAL))}, a do skarbca wpada 5000 zł.</p><div class="row"><span class="sep"></span><button class="main" data-a="ok">Bierzemy!</button></div>`, () => { closeModal(); afterAction(); }); }
    else say(pick(['Nic. Tylko kabel światłowodowy.', 'Pusto. Ktoś tu już kopał w 1989.', 'Znaleziono kapsel i stary bilet MPK.']));
    afterAction();
  });
}

// wejście: przeciąganie mapy i stuknięcia
let ptr = null, mouseT = null, dayBanner = 0;
const localXY = e => { const r = fx.getBoundingClientRect(); return [(e.clientX - r.left) / V.css, (e.clientY - r.top) / V.css]; };
const fingers = new Map(); let pinch = null; // dwa palce: powiększanie mapy
function setZoom(z, x, y) { // punkt (x, y) ekranu zostaje w miejscu
  z = Math.max(0.6, Math.min(2, z)); if (z === zoom) return;
  const r = fx.getBoundingClientRect(), lx = (x - r.left) / V.css, ly = (y - r.top) / V.css, wx = cam.x + lx, wy = cam.y + ly, old = V.css;
  zoom = z; layout(); cam.x = wx - lx * old / V.css; cam.y = wy - ly * old / V.css; clampCam();
  try { localStorage.setItem('herosi-zoom', zoom); } catch {}
}
fx.addEventListener('wheel', e => { if (screen !== 'map' || !G) return; e.preventDefault(); setZoom(zoom * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), e.clientX, e.clientY); }, { passive: false });
for (const t of ['pointerup', 'pointercancel']) fx.addEventListener(t, e => { fingers.delete(e.pointerId); if (!fingers.size) pinch = null; });
function hoverAt(e) {
  if (screen !== 'battle' || !BT) return;
  BT.touch = e.pointerType !== 'mouse';
  const [lx, ly] = localXY(e), h = hexAt(lx - SIDE, ly - TOP), k = h.n <= 1 && h.x >= 0 && h.y >= 0 && h.x < COLS && h.y < ROWS ? h : null; if (k?.x !== BT.hover?.x || k?.y !== BT.hover?.y) { BT.hover = k; dirty = true; } BT.mouse = { lx: lx - SIDE, ly: ly - TOP, n: h.n };
}
fx.addEventListener('pointerdown', e => {
  fingers.set(e.pointerId, e);
  if (fingers.size === 2 && screen === 'map') { const [a, b] = [...fingers.values()]; pinch = { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), zoom }; clearTimeout(ptr?.lp); ptr = null; }
  if (pinch) return;
  hoverAt(e);
  if (e.button === 2) { if (BT?.targeting) { BT.targeting = null; say('Czar anulowany.'); dirty = true; return; } infoAt(e); return; } // prawy przycisk: karta jednostki (jak w Heroes)
  ptr = { x: e.clientX, y: e.clientY, cx: cam.x, cy: cam.y, drag: false };
  ptr.lp = setTimeout(() => { if (ptr && !ptr.drag) { ptr.long = true; infoAt(e); } }, 500); // długie przytrzymanie na dotyku
  fx.setPointerCapture(e.pointerId);
});
fx.addEventListener('pointermove', e => {
  if (fingers.has(e.pointerId)) fingers.set(e.pointerId, e);
  if (pinch) { if (fingers.size === 2) { const [a, b] = [...fingers.values()]; setZoom(pinch.zoom * Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) / pinch.d, (a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2); } return; }
  hoverAt(e);
  if (screen === 'map' && e.pointerType === 'mouse') { const [lx, ly] = localXY(e), x = Math.floor((lx + cam.x) / T), y = Math.floor((ly + cam.y) / T); if (x !== mouseT?.x || y !== mouseT?.y) mouseT = { x, y }; }
  if (!ptr) return;
  const dx = e.clientX - ptr.x, dy = e.clientY - ptr.y;
  if (Math.abs(dx) + Math.abs(dy) > 8) { ptr.drag = true; clearTimeout(ptr.lp); }
  if (ptr.drag && screen === 'map') { cam.x = ptr.cx - dx / V.css; cam.y = ptr.cy - dy / V.css; clampCam(); dirty = true; }
});
fx.addEventListener('pointerleave', e => { mouseT = null; if (BT && e.pointerType === 'mouse') { BT.hover = null; dirty = true; } });
fx.addEventListener('pointerup', e => {
  if (!ptr) return;
  clearTimeout(ptr.lp);
  const wasDrag = ptr.drag || ptr.long; ptr = null;
  if (wasDrag || e.button === 2) return;
  const r = fx.getBoundingClientRect(), lx = (e.clientX - r.left) / V.css, ly = (e.clientY - r.top) / V.css;
  if (screen === 'map') mapTap(Math.floor((lx + cam.x) / T), Math.floor((ly + cam.y) / T));
  else if (screen === 'battle') battleTap(lx - SIDE, ly - TOP);
});

// czary przygody (mapa)
function advBook() {
  const list = sel.spells.filter(id => SPELLN[id].adv);
  modal(`<h2>📖 Czary przygody</h2><p class="muted">${esc(sel.name)} · mana ${sel.mana}/${sel.maxMana}</p><div class="list">${list.map(id => { const q = SPELLN[id]; return `<button class="li" data-a="${id}" style="text-align:left" ${sel.mana >= q.cost ? '' : 'disabled'}><b>${esc(q.name)}</b> <span class="muted">${q.cost} many</span><span class="unitinfo">${esc(q.desc)}</span></button>`; }).join('')}</div><div class="row"><span class="sep"></span><button data-a="x">Zamknij</button></div>`, a => {
    closeModal(); if (!SPELLN[a]) return;
    const r = castAdv(G, sel, a);
    if (r) { sfx('spell'); say(`${sel.name}: ${r}!`); centerOn(sel); } else say('Nie da się (brak many albo wolnego miasta).');
    plan = null; afterAction();
  });
}
// mapa skarbu (obeliski): wycinek terenu wokół skarbu zakryty kawałkami układanki
function puzzleScreen() {
  const p = G.players[G.me], n = (p.obelisks || []).length, g = G.grail, W = 12, H = 9, ox = Math.max(0, Math.min(MW - W, g.x - 4 - (G.seed % 4))), oy = Math.max(0, Math.min(MH - H, g.y - 3 - (G.seed % 3)));
  const c = document.createElement('canvas'), px = 32, S = G.terrain.S; c.width = W * px; c.height = H * px; const x = c.getContext('2d'); x.imageSmoothingEnabled = false;
  x.drawImage(G.terrain, ox * T * S, oy * T * S, W * T * S, H * T * S, 0, 0, W * px, H * px);
  x.strokeStyle = PAL.red; x.lineWidth = 4; const cx = (g.x - ox + 0.5) * px, cy = (g.y - oy + 0.5) * px; x.beginPath(); x.moveTo(cx - 9, cy - 9); x.lineTo(cx + 9, cy + 9); x.moveTo(cx + 9, cy - 9); x.lineTo(cx - 9, cy + 9); x.stroke();
  const pieces = [...Array(12).keys()].sort((a, b) => ((a * 7 + G.seed) % 12) - ((b * 7 + G.seed) % 12)), shown = new Set(pieces.slice(0, n * 2));
  for (let i = 0; i < 12; i++) if (!shown.has(i)) { x.fillStyle = '#733e39'; x.fillRect((i % 4) * W * px / 4, Math.floor(i / 4) * H * px / 3, W * px / 4, H * px / 3); x.strokeStyle = '#3e2731'; x.lineWidth = 2; x.strokeRect((i % 4) * W * px / 4 + 1, Math.floor(i / 4) * H * px / 3 + 1, W * px / 4 - 2, H * px / 3 - 2); }
  modal(`<h2>Mapa skarbu</h2><p class="muted">Odwiedzone obeliski: ${n}/6. ${G.grail.found ? 'Skarb już wykopany.' : 'Krzyżyk to miejsce skarbu — podejdź tam bohaterem z pełnym ruchem i kliknij „⛏ Kop”.'}</p><img src="${c.toDataURL()}" style="width:100%;max-width:560px;image-rendering:pixelated;display:block;margin:0 auto;border:3px solid #181425" alt="Mapa skarbu"><div class="row"><span class="sep"></span><button class="main" data-a="x">Zamknij</button></div>`, () => closeModal());
}
// dzielenie / rozwiązywanie oddziału (jak w Heroes z Shiftem)
function stackMenu(army, i) {
  const st = army[i]; if (!st) return; const u = UNITS[st.uid];
  modal(`<div class="row">${iconHTML(unitSprite(u, false, 2), 64)}<div class="grow"><h3>${esc(u.name)} × ${st.count}</h3>
    ${st.count > 1 ? `<label>Oddziel: <b id="splitV">${st.count >> 1}</b><br><input id="splitN" type="range" min="1" max="${st.count - 1}" value="${st.count >> 1}" style="width:100%"></label>` : ''}</div></div>
    <div class="row"><button data-a="split" ${st.count > 1 && army.length < 7 ? '' : 'disabled'}>Oddziel</button><button data-a="merge">Połącz takie same</button><button data-a="drop" ${army.length > 1 ? '' : 'disabled'}>Rozwiąż oddział</button><span class="sep"></span><button class="main" data-a="x">Zamknij</button></div>`, a => {
    const n = +($('#splitN')?.value || 0);
    if (a === 'split' && n > 0 && n < st.count && army.length < 7) { st.count -= n; army.splice(i + 1, 0, { uid: st.uid, count: n }); }
    if (a === 'merge') for (let j = army.length - 1; j >= 0; j--) { const k = army.findIndex(q => q.uid === army[j].uid); if (k < j) { army[k].count += army[j].count; army.splice(j, 1); } }
    if (a === 'drop' && army.length > 1) { army.splice(i, 1); say(`${u.name} rozwiązani. Poszli do konkurencji.`); }
    closeModal(); renderPanel(); dirty = true;
  });
  $('#splitN')?.addEventListener('input', e => { $('#splitV').textContent = e.target.value; });
}
// sloty armii jak w Heroes: klik = zaznacz, klik w inny slot = przenieś / zamień / połącz; Shift+klik albo tryb „Dziel” = podział
// rows: [{ label, army, min }] — min: ile oddziałów rząd musi zachować (bohater 1, garnizon 0)
let slotSel = null, slotSplit = null, slotDivide = false;
export const resetSlots = () => { slotSel = slotSplit = null; slotDivide = false; };
export function slotsHTML(rows) {
  const cell = (r, i) => { const st = rows[r].army[i], on = slotSel && slotSel.r === r && slotSel.i === i;
    return `<div class="slot${on ? ' on' : ''}${st ? '' : ' empty'}" data-slot="${r}:${i}" title="${st ? esc(UNITS[st.uid].name) + ' × ' + st.count : 'pusty slot'}">${st ? iconHTML(unitSprite(UNITS[st.uid], false, 2), 52) + `<span class="n">${st.count}</span>` : ''}</div>`; };
  const sp = slotSplit && rows[slotSplit.from.r].army[slotSplit.from.i];
  return `<div class="slots">${rows.map((row, r) => `<div class="slotrow"><span class="slotlbl">${esc(row.label)}</span>${[...Array(7).keys()].map(i => cell(r, i)).join('')}</div>`).join('')}
    <div class="row slotbar">${sp ? `<span>Przenieś <b id="slotV">${sp.count >> 1 || 1}</b> z ${sp.count}</span><input id="slotN" type="range" min="1" max="${sp.count}" value="${sp.count >> 1 || 1}" class="grow"><button class="main" data-slotok="1">OK</button><button data-slotno="1">Anuluj</button>`
      : `<span class="muted grow">${slotSel ? 'Kliknij slot docelowy' + (slotDivide ? ' — podział' : '') + '.' : 'Kliknij oddział, potem slot docelowy. Shift+klik albo „Dziel” — podział oddziału.'}</span><button data-slotdiv="1" class="${slotDivide ? 'main' : ''}">✂ Dziel</button>`}</div></div>`;
}
// zwraca true, jeśli coś się zmieniło
function slotMove(rows, from, to, n) {
  const src = rows[from.r].army, dst = rows[to.r].army, st = src[from.i], tg = dst[to.i];
  if (!st || (from.r === to.r && from.i === to.i)) return false;
  n = Math.max(1, Math.min(n ?? st.count, st.count));
  const leaves = n === st.count, canLeave = from.r === to.r || src.length - 1 >= rows[from.r].min;
  if (tg && tg.uid === st.uid) { if (leaves && !canLeave) return false; tg.count += n; st.count -= n; if (!st.count) src.splice(from.i, 1); return true; }
  if (tg) { if (!leaves) return false; src[from.i] = tg; dst[to.i] = st; return true; }
  if (leaves) { if (from.r === to.r) { src.push(src.splice(from.i, 1)[0]); return true; } if (dst.length >= 7 || !canLeave) return false; src.splice(from.i, 1); dst.push(st); return true; }
  if (dst.length >= 7) return false; st.count -= n; dst.push({ uid: st.uid, count: n }); return true;
}
export function bindSlots(rows, draw) {
  const box = $('#mbox .slots'); if (!box) return;
  const redraw = () => { const y = $('#mbox').scrollTop; draw(); $('#mbox').scrollTop = y; }; // modal() przewija na górę
  $('#slotN')?.addEventListener('input', e => { $('#slotV').textContent = e.target.value; });
  box.onclick = e => {
    e.stopPropagation();
    if (e.target.closest('[data-slotdiv]')) { slotDivide = !slotDivide; return redraw(); }
    if (e.target.closest('[data-slotno]')) { slotSplit = null; slotSel = null; return redraw(); }
    if (e.target.closest('[data-slotok]')) { if (slotSplit && !slotMove(rows, slotSplit.from, slotSplit.to, +$('#slotN').value)) say('Nie da się tak podzielić — brak wolnego slotu albo inny oddział.'); slotSplit = null; slotSel = null; slotDivide = false; return redraw(); }
    const el = e.target.closest('[data-slot]'); if (!el) return;
    const [r, i] = el.dataset.slot.split(':').map(Number), st = rows[r].army[i];
    if (!slotSel) { if (st) slotSel = { r, i }; return redraw(); }
    const from = slotSel, to = { r, i }; slotSel = null;
    if (from.r === r && from.i === i) return redraw();
    if ((e.shiftKey || slotDivide) && rows[from.r].army[from.i].count > 1) { slotSel = from; slotSplit = { from, to }; return redraw(); }
    if (!slotMove(rows, from, to)) say(rows[from.r].army.length <= rows[from.r].min ? 'Bohater musi zachować przynajmniej jeden oddział.' : 'Brak wolnego slotu.');
    slotDivide = false; redraw();
  };
}
// spotkanie dwóch bohaterów gracza: przenoszenie oddziałów (każdy musi zachować choć jeden)
function meetScreen(a, b) {
  return new Promise(resolve => {
    resetSlots();
    const rows = [{ label: a.name, army: a.army, min: 1 }, { label: b.name, army: b.army, min: 1 }];
    // artefakty: kliknięcie przekazuje drugiemu bohaterowi
    const arts = (h, k) => `<p><b>${esc(h.name)}:</b> ${(h.arts || []).map(id => { const q = artById(id); return `<button class="tag" data-a="art:${k}:${id}" title="${esc(artText(q))} — kliknij, żeby oddać">${esc(q.name)} →</button>`; }).join(' ') || '<span class="muted">brak artefaktów</span>'}</p>`;
    const draw = () => { modal(`<h2>Spotkanie</h2>${slotsHTML(rows)}<h3>Artefakty</h3>${arts(a, 0)}${arts(b, 1)}<div class="row"><span class="sep"></span><button class="main" data-a="x">Gotowe</button></div>`, act => {
      if (act.startsWith('art:')) { const [, k, id] = act.split(':'); if (k === '0') giveArt(a, b, id); else giveArt(b, a, id); draw(); return; }
      closeModal(); renderPanel(); resolve(); }); bindSlots(rows, draw); };
    draw();
  });
}
// plotki w tawernie (jak Gildia Złodziei): ranking partii; im więcej tawern, tym więcej szczegółów
export function rankingHTML() {
  const ps = G.players.filter(p => p.alive && !p.neutral), info = G.towns.filter(t => t.owner === G.me && t.built.tavern).length;
  const army = p => power(G, p);
  const place = (p, f) => 1 + ps.filter(q => f(q) > f(p)).length;
  const best = p => G.heroes.filter(h => h.owner === p.id).sort((a, b) => b.level - a.level)[0];
  const rows = ps.map(p => { const f = FMAP[p.fid], b = best(p); return `<tr><td style="color:${p.color}">${f.symbol} ${esc(f.short)}</td><td>${G.towns.filter(t => t.owner === p.id).length}</td><td>${G.heroes.filter(h => h.owner === p.id).length}</td><td>${place(p, q => q.gold)}.</td><td>${place(p, army)}.</td><td>${info >= 2 || p.id === G.me ? (b ? `${esc(b.name)} (${b.level})` : '—') : '?'}</td></tr>`; }).join('');
  return `<h3>Sondaż przy barze</h3><table class="rank"><tr><th>Partia</th><th>Miasta</th><th>Bohaterowie</th><th>Złoto</th><th>Armia</th><th>Najlepszy bohater</th></tr>${rows}</table><p class="muted">Miejsca w rankingu, nie liczby. Najlepszych bohaterów rywali zdradzą plotki dopiero z dwóch tawern.</p>`;
}
// karta jednostki: nazwa, statystyki, zdolności, aktualne efekty (prawy przycisk / przytrzymanie)
function infoAt(e) {
  const [lx, ly] = localXY(e);
  if (screen === 'battle' && BT) {
    const h = hexAt(lx - SIDE, ly - TOP), st = h.n <= 1.1 && stackAt(BT.b, h.x, h.y);
    if (st) unitCard(st.u, { stack: st, side: BT.b.sides[st.side], mine: st.side === BT.hs });
  } else if (screen === 'map' && G) {
    const th = thingAt(G, Math.floor((lx + cam.x) / T), Math.floor((ly + cam.y) / T)), o = th?.obj;
    if (o?.guard) unitCard(UNITS[o.guard.army[0].uid], { count: o.guard.army[0].count, note: o.type === 'monster' ? 'Wędrowna banda. Zaatakuj, żeby przejść.' : 'Pilnuje obiektu.' });
    else if (th?.kind === 'hero') unitCard(null, { hero: o });
  }
}
function unitCard(u, o = {}) {
  if (o.hero) {
    const h = o.hero, f = FMAP[h.fid], L = f.leaders[h.lid || 0];
    modal(`<div class="row">${iconHTML(heroPortrait(f, h.lid || 0), 96)}<div class="grow"><h2 style="color:${f.color}">${esc(h.name)}</h2><span class="muted">${esc(f.name)} · poz. ${h.level} · doświadczenie ${h.xp}/${h.level * 1000}</span>
      <div class="unitinfo">Atak <b>${h.att}</b> · Obrona <b>${h.def}</b> · Moc czarów <b>${h.power || 1}</b> · Mana <b>${h.mana || 0}/${h.maxMana || 0}</b> · Morale <b>${h.morale || 0}</b> · Szczęście <b>${h.luck || 0}</b> · Ruch <b>${Math.floor(h.mp)}/${h.mpMax}</b></div>
      <p><span class="tag" style="color:${f.color}">${esc(L.abilityName)}</span> ${esc(abilityText(L))}</p></div></div><div class="row">${armyHTML(h.army, 48)}</div>
      <h3>Czary</h3><p>${(h.spells || []).map(id => `<span class="tag" title="${esc(SPELLN[id].desc)}">${esc(SPELLN[id].name)} (${SPELLN[id].cost})</span>`).join(' ') || '<span class="muted">brak — zbuduj Sztab Wyborczy i odwiedź miasto</span>'}</p>
      <h3>Umiejętności</h3><p>${Object.entries(h.skills || {}).map(([id, l]) => `<span class="tag" title="${esc(SKILLN[id].txt(l))}">${esc(SKILLN[id].name)} (${SKILL_LV[l]})</span>`).join(' ') || '<span class="muted">brak</span>'}</p>
      ${Object.keys(h.machines || {}).length ? `<h3>Machiny</h3><p>${Object.keys(h.machines).map(k => `<span class="tag" title="${esc(MACHINES[k].desc)}">${esc(MACHINES[k].name)}</span>`).join(' ')}</p>` : ''}
      <h3>Artefakty</h3><p>${(h.arts || []).map(id => { const a = artById(id); return `<span class="tag" title="${esc(artText(a))}">${esc(a.name)}</span>`; }).join(' ') || '<span class="muted">brak — szukaj ich na mapie</span>'}</p>
      <div class="row">${h.owner === G.me && G.heroes.includes(h) ? '<button data-a="fire">Zwolnij</button>' : ''}<span class="sep"></span><button class="main" data-a="x">Zamknij</button></div>`, a => {
        if (a === 'fire') {
          G.hooks.choose('Zwolnić bohatera?', `${h.name} odejdzie razem z całą armią i artefaktami.`, ['Anuluj', 'Zwolnij']).then(k => {
            if (k !== 1) return;
            if (!dismissHero(G, h)) { say('Nie można zwolnić ostatniego bohatera, gdy nie masz żadnego miasta.'); return; }
            if (sel === h) sel = G.heroes.find(x => x.owner === G.me) || null;
            say(`${h.name} odchodzi „do biznesu”. Rada nadzorcza już czeka.`); plan = null; renderHud(); renderPanel(); dirty = true;
          });
          return;
        }
        closeModal(); dirty = true; });
    return;
  }
  const s = o.stack, f = FMAP[u.fid], m = f.mods || {}, hero = o.side?.hero;
  const hp = s ? s.u.hp : Math.round(u.hp * (m.hp || 1)), att = s ? s.u.att : u.att + (m.att || 0), def = s ? s.u.def : u.def + (m.def || 0), spd = s ? s.u.spd : u.spd + (m.spd || 0);
  const fx_ = [];
  if (s) {
    if (s.stun) fx_.push('traci następną turę');
    if (s.atkDown) fx_.push(`atak −${s.atkDown} (osłabienie)`);
    if (s.defending) fx_.push('w obronie (+30% obrony)');
    if (s.waited) fx_.push('czeka');
    const sd = o.side;
    if (sd.okopy > 0) fx_.push(`obrona +${sd.okopyV} (${sd.okopy - 1} rund)`);
    if (sd.klatwa > 0 && !s.u.sp.immune) fx_.push(`atak −${sd.klatwaV} (${sd.klatwa - 1} rund)`);
    if (sd.premia > 0) fx_.push(`premia obrażeń ×${sd.premiaV}`);
    if (sd.badania > 0) fx_.push('wrogie pociski nie trafiają');
    if (s.count > s.orig) fx_.push(`+${s.count - s.orig} posiłków`);
  }
  const row = (k, v) => `<tr><td>${k}</td><td class="num"><b>${v}</b></td></tr>`;
  const bonus = n => n ? ` <span class="muted">(+${n} bohater)</span>` : '';
  modal(`<div class="ucard"><div class="uimg" style="border-color:${s ? (o.mine ? 'var(--good)' : 'var(--bad)') : 'var(--line)'}">${iconHTML(unitSprite(u, false, 3), 128)}</div>
    <div class="grow"><h2 style="color:${f.color}">${esc(u.name)}</h2>
    <span class="muted">${esc(f.name)} · poziom ${u.tier}${s ? ` · ${o.mine ? 'twój oddział' : 'wróg'}` : ''}</span>
    <table>${row('Liczebność', s ? `${s.count}` : o.count ?? '—')}${row('Atak', att + bonus(hero?.att))}${row('Obrona', def + bonus(hero?.def))}${row('Obrażenia', `${u.min}–${u.max}`)}
      ${row('Życie', s ? `${s.hpTop} / ${hp}` : hp)}${row('Szybkość', spd)}${u.shots ? row('Strzały', s ? s.shots : u.shots) : ''}${row('Koszt', unitCost(u) + ' zł')}</table></div></div>
    <h3>Zdolności</h3><ul class="abil">${Object.keys(u.sp).map(k => SPEC[k] ? `<li>${esc(SPEC[k])}</li>` : '').join('') || '<li class="muted">brak</li>'}${f.trait ? `<li class="muted">${esc(traitText(f))}</li>` : ''}</ul>
    ${fx_.length ? `<h3>Efekty</h3><p>${fx_.map(esc).join(' · ')}</p>` : ''}
    <p class="quote">${esc(u.desc)}</p>${o.note ? `<p class="muted">${esc(o.note)}</p>` : ''}
    <div class="row"><span class="muted">Prawy przycisk albo przytrzymanie palca pokazuje tę kartę.</span><span class="sep"></span><button class="main" data-a="x">Zamknij</button></div>`, () => { closeModal(); dirty = true; });
}

let ptrMeet = false;
// trasa do pola; cel zostaje w bohaterze, więc po nocy (i po wczytaniu gry) trasa wraca sama
function planTo(h, x, y) {
  const D = distMap(G, h), path = pathFrom(D, x, y);
  plan = path.length ? { x, y, path, costs: path.map(q => D.get(q.y * MW + q.x).d) } : null;
}
function showGoal() { plan = null; if (sel?.goal) { planTo(sel, sel.goal.x, sel.goal.y); if (!plan) sel.goal = null; } dirty = true; }
async function goOn() { // marsz po wyznaczonej trasie
  if (busy || !plan || !sel || G.over) return;
  const h = sel, { path } = plan; busy = true; plan = null; renderHud();
  const tired = await walk(G, h, path, (q, from) => { centerSoft(q); renderHud(); return march(q, from, 150); });
  if (!tired) h.goal = null; // doszedł albo coś go zatrzymało
  busy = false; showGoal(); afterAction();
}
// miasto, którego budynek (nie bramę) widać na polu
const townOver = (x, y) => (!G.fog || G.fog[y * MW + x]) && !thingAt(G, x, y) ? G.towns.find(t => x >= t.x - 1 && x <= t.x && y >= t.y - 2 && y <= t.y) : null;
async function mapTap(x, y) {
  if (ED && G) { edTap(x, y); renderHud(); return; }
  if (busy || !G || G.over) return;
  // klik w budynek: własne miasto od razu się otwiera (jak w Heroes), do cudzego prowadzi trasa przez bramę
  const over = townOver(x, y); if (over?.owner === G.me) { ptrMeet = false; townScreen(over); return; } if (over) { x = over.x; y = over.y; }
  const th = thingAt(G, x, y);
  // własny bohater: pierwsze stuknięcie wybiera; gdy inny bohater ma już do niego trasę — drugie idzie na spotkanie
  if (th?.kind === 'hero' && th.obj.owner === G.me && !(sel && th.obj !== sel && plan && plan.x === x && plan.y === y)) {
    if (sel && th.obj !== sel) { const D = distMap(G, sel), path = pathFrom(D, x, y); if (path.length && !ptrMeet) { plan = { x, y, path }; sel.goal = { x, y }; ptrMeet = true; say(`${th.obj.name}: stuknij ponownie, aby się spotkać i wymienić oddziały (albo wybierz go w panelu).`); dirty = true; return; } }
    if (th.obj === sel) { const t = G.towns.find(t => t.owner === G.me && t.x === x && t.y === y); if (t) { ptrMeet = false; townScreen(t); return; } } // wybrany bohater stoi w bramie
    ptrMeet = false; sel = th.obj; showGoal(); renderHud(); renderPanel(); dirty = true; return;
  }
  ptrMeet = false;
  if (th?.kind === 'town' && th.obj.owner === G.me && (!sel || (sel.x === x && sel.y === y))) { townScreen(th.obj); return; }
  if (!sel) return;
  if (plan && plan.x === x && plan.y === y) {
    return goOn();
  }
  planTo(sel, x, y); sel.goal = plan && { x, y };
  if (th && plan) { const d = threat(th); say(describe(th) + (d ? ` Ocena sztabu: ${d[0]}.` : '')); }
  dirty = true; renderPanel();
}
function describe(th) {
  if (G.fog && !G.fog[th.obj.y * MW + th.obj.x]) return 'Nieznany teren. Wyślij tam bohatera.';
  if (th.kind === 'town') return `${th.obj.name} (${FMAP[th.obj.fid].short}). Stuknij ponownie, aby ${th.obj.owner === G.me ? 'wejść' : 'zaatakować'}.`;
  if (th.kind === 'hero' && th.obj.owner === G.me) return `${th.obj.name}: twój bohater.`;
  if (th.kind === 'hero') return `${th.obj.name}: armia ~${armyValue(th.obj.army)} zł. Stuknij ponownie, aby zaatakować.`;
  const o = th.obj, g = o.guard ? ` Strzeże: ${o.guard.army[0].count} × ${UNITS[o.guard.army[0].uid].name}.` : '';
  if (o.type === 'monster') return `${o.gate ? 'Straż przejścia: ' : ''}${G.tiles[o.y * MW + o.x] === 2 ? 'Piraci: ' : ''}${o.guard.army[0].count} × ${UNITS[o.guard.army[0].uid].name} (${specText(UNITS[o.guard.army[0].uid])}). Stuknij ponownie, aby zaatakować${G.tiles[o.y * MW + o.x] === 2 ? ' (bitwa na pokładach, bez machin)' : ''}.`;
  const mn = o.type === 'mine' && MINES.find(m => m.id === o.mine);
  const what = mn ? `${mn.name} (${mineText(mn)})${o.owner === G.me ? ', twoja' : o.owner >= 0 ? `, należy do: ${FMAP[G.players[o.owner].fid].short}` : ''}` : o.type === 'res' ? `${RESN[o.res].icon} ${RESN[o.res].name} (${o.amount})` : o.type === 'site' ? `${SITES[o.site].name}: ${o.site === 'quest' ? (o.done ? 'zadanie wykonane' : 'prośba — ' + questText(o.quest)) : o.site === 'areszt' && o.freed ? 'pusty' : o.site === 'metro' ? 'linia ' + o.line + '. ' + SITES[o.site].desc : o.site === 'coach' ? 'uczy: ' + SKILLN[o.skill].name + ' (raz na bohatera)' : o.site === 'kapliczka' ? 'uczy czaru: ' + SPELLN[o.spell].name : o.site === 'mlyn' ? `${o.taken ? 'w tym tygodniu już rozdano' : 'czeka na odbiór'} (${RESN[o.res].icon} ${RESN[o.res].name.toLowerCase()})` : SITES[o.site].desc}` : o.type === 'agency' ? `${AGENCY}: ${UNITS[o.uid].name}, dostępnych ${o.stock}` : o.type === 'boat' ? 'Łódź. Wsiądź, żeby pływać po jeziorze; zejście na ląd kończy ruch' : o.type === 'flotsam' ? `Dryfująca paczka (${o.amount} zł i 3 ${RESN[o.res].icon}), tylko z łodzi` : o.type === 'gold' ? `Złoto (${o.amount})` : `Skrzynia (${o.amount} zł albo doświadczenie)`;
  return `${what}.${g} Stuknij ponownie, aby iść.`;
}
// jak groźny jest przeciwnik dla wybranego bohatera; progi z próbnych bitew
function threat(th) {
  const o = th.obj, v = th.kind === 'hero' ? (o.owner !== G.me ? force(o) : 0) : th.kind === 'town' ? (o.owner !== G.me ? townDefense(G, o) : 0) : o.guard ? armyValue(o.guard.army) : 0;
  if (!v || !sel) return null;
  const k = force(sel) / v;
  return k >= 2.5 ? ['łatwizna', PAL.green] : k >= 1.4 ? ['do wygrania, małe straty', PAL.green] : k >= 1 ? ['wyrównana walka, duże straty', PAL.amber] : k >= 0.75 ? ['ryzykownie', PAL.orange] : ['nie podchodź', PAL.salmon];
}
const label = o => describe({ kind: 'obj', obj: o }).split(/[.(:,]/)[0].trim();
function centerSoft(h) {
  const sx = h.x * T - cam.x, sy = h.y * T - cam.y;
  if (sx < 64 || sy < 64 || sx > V.lw - 96 || sy > V.lh - 96) centerOn(h);
}
function afterAction() {
  renderHud(); renderPanel(); dirty = true;
  if (G.over) return gameOver();
  const me = G.players[G.me];
  if (!me.alive) return modal(`<h2>${esc(me.name)} odpada</h2><p class="quote">Bez miast i bohaterów zostaje już tylko komentowanie w internecie.</p><div class="row"><span class="sep"></span><button class="main" data-a="ok">Dalej</button></div>`, () => { closeModal(); endDay(); });
  if (G.pendingWeek) { sfx('week'); const ev = G.pendingWeek; G.pendingWeek = null; modal(`${ev.month ? `<h2>${esc(ev.month.name)}</h2><p class="quote">${esc(ev.month.desc)}</p>` : ''}<h2>${esc(ev.name)}</h2><p class="quote">${esc(ev.desc)}</p><p class="muted">W miastach pojawili się nowi rekruci.</p><div class="row"><span class="sep"></span><button class="main" data-a="ok">Dalej</button></div>`, () => { closeModal(); afterAction(); }); return; }
  const D = me.dilemma && DILEMMAS.find(q => q.id === me.dilemma);
  if (D) return modal(`<h2>${esc(D.name)}</h2><p class="quote">${esc(D.text)}</p><div class="list">${D.opts.map((o, i) => `<button data-a="${i}" ${canChoose(me, o) ? '' : 'disabled'}>${esc(o.txt)}</button>`).join('')}</div>`, a => { const o = D.opts[a]; if (choose(G, me, o)) { closeModal(); say(o.out); afterAction(); } });
  if (G.pendingPuzzle) { G.pendingPuzzle = false; return puzzleScreen(); }
  const lv = G.heroes.find(h => h.owner === G.me && h.points > 0);
  if (lv) levelUp(lv);
}
// awans: gracz wybiera premię (jak umiejętności w Heroes, tylko krócej)
function levelUp(h) {
  sfx('level');
  const offers = skillOffers(h);
  if (!offers.length) { h.points--; return afterAction(); }
  modal(`<h2>Awans: ${esc(h.name)}, poziom ${h.level}</h2><p class="muted">Cecha główna już wzrosła. Wybierz umiejętność (najwyżej 8, każda do poziomu eksperckiego).</p><div class="list">${offers.map(id => { const k = SKILLN[id], l = (h.skills?.[id] || 0) + 1; return `<button class="li" data-a="${id}" style="text-align:left"><b>${esc(k.name)}</b> <span class="tag">${SKILL_LV[l]}</span><span class="unitinfo">${esc(k.txt(l))}</span></button>`; }).join('')}</div>`, a => {
    if (!SKILLN[a]) return;
    learnSkill(h, a); h.points--; closeModal(); renderHud(); afterAction();
  });
}
$('#bHero').onclick = () => { const hs = G.heroes.filter(h => h.owner === G.me); if (!hs.length) return; const i = hs.indexOf(sel), next = hs.map((_, k) => hs[(i + 1 + k) % hs.length]); sel = next.find(h => h !== sel && h.mp >= 1) || next[0]; /* najpierw ci, którzy mogą jeszcze iść */ showGoal(); centerOn(sel); renderHud(); renderPanel(); };
$('#bTown').onclick = () => { const t = G.towns.find(t => t.owner === G.me); if (t) townScreen(t); };
// jak w Heroes: przypomnienie o bohaterze, który dziś się nie ruszył; kto ma stać, o tego gra pyta tylko raz
function askEnd() {
  if (busy || !G || G.over || ED) return;
  const pos = h => h.x + ',' + h.y, idle = G.heroes.filter(h => h.owner === G.me && h.mp >= mpFull(G, h) && h.idle !== pos(h));
  if (!idle.length) return endDay();
  modal(`<h2>Koniec dnia?</h2><p>Pełny ruch do wykorzystania: ${idle.map(h => `<b>${esc(h.name)}</b>`).join(', ')}.</p><p class="muted">Kto ma zostać na miejscu, o tego gra drugi raz nie zapyta.</p><div class="row"><button data-a="no">Pokaż</button><span class="sep"></span><button class="main" data-a="yes">Kończ dzień</button></div>`, a => {
    closeModal();
    if (a === 'yes') { for (const h of idle) h.idle = pos(h); endDay(); } else { sel = idle[0]; showGoal(); centerOn(sel); renderHud(); renderPanel(); }
  });
}
$('#bEnd').onclick = askEnd;
$('#bKing').onclick = kingdom;
// sondaż poparcia (jak gildia złodziei w Heroes): porównanie graczy, miejsca w rankingach
function ranking() {
  const ps = G.players.filter(p => !p.neutral && p.alive), heroes = p => G.heroes.filter(h => h.owner === p.id);
  const cols = [['Miasta', p => G.towns.filter(t => t.owner === p.id).length], ['Bohaterowie', p => heroes(p).length], ['Złoto', p => p.gold], ['Kopalnie', p => G.objects.filter(o => o.type === 'mine' && o.owner === p.id).length],
    ['Siła armii', p => heroes(p).reduce((v, h) => v + armyValue(h.army), 0)], ['Najlepszy bohater', p => Math.max(0, ...heroes(p).map(h => h.level))], ['Artefakty', p => heroes(p).reduce((v, h) => v + (h.arts || []).length, 0)]];
  const place = (f, p) => 1 + ps.filter(q => f(q) > f(p)).length;
  modal(`<h2>📊 Sondaż Poparcia</h2><p class="muted">Ośrodek badania opinii „Prawie Rzetelny”. Miejsce w rankingu (1 = najlepiej). Dokładne liczby — tylko twoje.</p>
    <table><tr><th>Kategoria</th>${ps.map(p => `<th style="color:${p.color}">${esc(p.id === G.me ? 'Ty' : p.human ? p.name : FMAP[p.fid].short)}</th>`).join('')}</tr>
    ${cols.map(([n, f]) => `<tr><td>${n}</td>${ps.map(p => `<td class="num">${place(f, p)}.${p.id === G.me ? ` <span class="muted">(${f(p)})</span>` : ''}</td>`).join('')}</tr>`).join('')}</table>
    <div class="row"><span class="sep"></span><button class="main" data-a="x">Zamknij</button></div>`, () => closeModal());
}
const sndIcon = () => { $('#bSnd').textContent = isMuted() ? '🔇' : '🔊'; $('#bMus').style.opacity = musicOn() ? 1 : 0.4; };
$('#bMus').onclick = () => { toggleMusic(); sndIcon(); };
$('#bSnd').onclick = () => { toggleMute(); sndIcon(); }; sndIcon();
$('#bNam').onclick = () => { names = !names; $('#bNam').classList.toggle('on', names); dirty = true; };
const spdIcon = () => { $('#bSpd').textContent = '×' + speed; };
$('#bSpd').onclick = () => { speed = speed === 4 ? 1 : speed * 2; try { localStorage.setItem('herosi-tempo', speed); } catch {} spdIcon(); }; spdIcon();

// ---------- skróty klawiszowe ----------
document.addEventListener('click', e => { if (e.detail) e.target.closest?.('button')?.blur(); }); // po kliknięciu myszą spacja i Enter nie powtarzają przycisku
const KEYS = {
  map: { ' ': askEnd, e: askEnd, m: goOn, n: () => $('#bNam').click(), h: () => $('#bHero').click(), t: () => $('#bTown').click(), k: kingdom, s: quickSave },
  battle: { ' ': () => doAction({ type: 'defend' }), d: () => doAction({ type: 'defend' }), w: () => doAction({ type: 'wait' }), a: () => BT && !BT.deploy && !BT.duel && toggleAuto(),
    c: () => { const sd = BT?.b.sides[BT.hs]; if (humanTurn() && sd.castRound !== BT.b.round && sd.hero?.spells?.some(id => !SPELLN[id].adv)) spellBook(); },
    enter: () => BT?.deploy?.done(), escape: () => { if (BT?.targeting) { BT.targeting = null; say('Czar anulowany.'); dirty = true; } } },
};
const PAN = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] };
document.addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input, select, textarea')) return;
  const k = e.key.toLowerCase();
  if ((k === ' ' || k === 'enter') && e.target.closest?.('button')) return; // przycisk wybrany tabulatorem działa po swojemu
  if (!$('#modal').hidden) { // okno: Enter zatwierdza jedyny główny przycisk, Esc zamyka
    const main = $('#mbox').querySelectorAll('button.main:not(:disabled)'), b = k === 'enter' && main.length === 1 ? main[0] : k === 'escape' ? $('#mbox').querySelector('[data-a="x"], [data-a="no"], [data-a="back"], [data-a="close"]') : null;
    if (b && !e.repeat) { e.preventDefault(); b.click(); }
    return;
  }
  if (screen === 'map' && G && PAN[k]) { e.preventDefault(); cam.x += PAN[k][0] * T; cam.y += PAN[k][1] * T; clampCam(); dirty = true; return; }
  const fn = k === 'x' ? () => $('#bSpd').click() : screen === 'map' && (!G || busy || ED || G.over) ? null : KEYS[screen]?.[k];
  if (fn) { e.preventDefault(); if (!e.repeat) fn(); }
});
document.addEventListener('click', e => { if (e.target.closest('button:not(:disabled)')) sfx('click'); });
// przegląd królestwa: miasta, bohaterowie, kopalnie, dochód
// Przegląd królestwa jak w Heroes 3: zakładki bohaterów, miast i skarbca
let kTab = 'h';
function kingdom() {
  at('krolestwo');
  const p = G.players[G.me], ri = resIncome(G, p), towns = G.towns.filter(t => t.owner === G.me), heroes = G.heroes.filter(h => h.owner === G.me), goal = GOALS[G.goal] || GOALS.podboj;
  const slots = army => `<div class="kslots">${[...Array(7)].map((_, i) => { const a = army[i]; return a ? `<div class="kslot" title="${esc(UNITS[a.uid].name)}">${iconHTML(unitSprite(UNITS[a.uid], false, 2), 36)}<span class="n">${a.count}</span></div>` : '<div class="kslot empty"></div>'; }).join('')}</div>`;
  const stat = (label, v) => `<span><i>${label}</i><b>${v}</b></span>`;
  const heroCard = h => { const f = FMAP[h.fid];
    return `<button class="kcard" data-a="h:${h.id}">${iconHTML(heroPortrait(f, h.lid || 0), 56)}<div class="kbody"><div class="khead"><b style="color:${f.color}">${esc(h.name)}</b><span class="muted">poz. ${h.level} · ${esc(f.leaders[h.lid || 0].abilityName)}${h === sel ? ' · wybrany' : ''}</span></div>
      <div class="kstats">${stat('Atak', h.att)}${stat('Obrona', h.def)}${stat('Moc', h.power || 1)}${stat('Mana', `${h.mana || 0}/${h.maxMana || 0}`)}${stat('Ruch', `${Math.floor(h.mp)}/${mpFull(G, h)}`)}${stat('Morale', h.morale || 0)}${stat('Szczęście', h.luck || 0)}${stat('Dośw.', `${h.xp}/${h.level * 1000}`)}</div>
      ${slots(h.army)}
      <div class="ktags">${Object.entries(h.skills || {}).map(([id, l]) => `<span class="tag" title="${esc(SKILLN[id].txt(l))}">${esc(SKILLN[id].name)} ${'I'.repeat(l)}</span>`).join('')}${(h.arts || []).map(id => { const a = artById(id); return `<span class="tag art" title="${esc(artText(a))}">✦ ${esc(a.name)}</span>`; }).join('')}${Object.keys(h.machines || {}).map(k => `<span class="tag" title="${esc(MACHINES[k].desc)}">⚙ ${esc(MACHINES[k].name)}</span>`).join('')}</div></div></button>`; };
  const townIncome = t => ECON.townIncome + BUILDINGS.reduce((v, b) => v + (t.built[b.id] && b.income || 0), 0);
  const townCard = t => { const f = FMAP[t.fid], hall = t.built.hall3 ? 'Urząd Marszałkowski' : t.built.hall2 ? 'Urząd Gminy' : 'Ratusz', fort = t.built.walls2 ? 'mury, fosa i baszty' : t.built.walls ? 'mury' : 'bez murów', h = heroInTown(G, t);
    const recruits = f.units.filter(u => t.built['d' + u.tier]).map(u => { const up = t.built['u' + u.tier] ? UNITS[UPG[u.id]] : u; return `<div class="kslot" title="${esc(up.name)}: do kupienia ${t.pool[u.id] || 0}, przyrost ${weeklyGrowth(t, u)}/tydz.">${iconHTML(unitSprite(up, false, 2), 36)}<span class="n">${t.pool[u.id] || 0}</span></div>`; }).join('');
    return `<button class="kcard" data-a="t:${t.id}">${iconHTML(townSprite(f, p.color, 1), 56)}<div class="kbody"><div class="khead"><b style="color:${f.color}">${f.symbol} ${esc(t.name)}</b><span class="muted">${esc(hall)} · ${fort} · +${townIncome(t)} zł/dzień${h ? ' · w mieście: ' + esc(h.name) : ''}</span><span class="${t.builtToday ? 'bad' : 'good'}">${t.builtToday ? 'dziś już budowano' : 'można budować'}</span></div>
      <div class="krow"><div><i class="muted">Garnizon</i>${slots(t.garrison)}</div><div><i class="muted">Do werbunku (przyrost co tydzień)</i><div class="kslots">${recruits || '<span class="muted">brak siedlisk</span>'}</div></div></div></div></button>`; };
  const mines = MINES.map(m => ({ m, n: G.objects.filter(o => o.type === 'mine' && o.mine === m.id && o.owner === G.me).length }));
  const gold = { miasta: towns.reduce((v, t) => v + townIncome(t), 0), kopalnie: mines.reduce((v, { m, n }) => v + (m.income || 0) * n, 0), umiejętności: heroes.reduce((v, h) => v + [0, 100, 250, 500][h.skills?.gosp || 0], 0) };
  const treasury = `<div class="kres">${[['💰', 'Złoto', p.gold, income(G, p)], ...RESOURCES.map(r => [r.icon, r.name, p.res[r.id] || 0, ri[r.id] || 0])].map(([ic, n, v, d]) => `<div><span class="big">${ic}</span><b>${v}</b><span class="muted">${esc(n)} · +${d}/dzień</span></div>`).join('')}</div>
    <h3>Dochód złota</h3><table class="rank">${Object.entries(gold).map(([k, v]) => `<tr><td>${k[0].toUpperCase() + k.slice(1)}</td><td>+${v} zł</td></tr>`).join('')}<tr><td><b>Razem dziennie</b>${FMAP[p.fid].mods.income ? ` <span class="muted">(premia frakcji ×${FMAP[p.fid].mods.income})</span>` : ''}${G.week?.id === 'podatek' ? ' <span class="bad">(Tydzień Nowego Podatku −20%)</span>' : ''}</td><td><b>+${income(G, p)} zł</b></td></tr></table>
    <h3>Kopalnie</h3><div class="kmines">${mines.map(({ m, n }) => `<div class="${n ? '' : 'none'}">${iconHTML(objSprite(m.id, n ? p.color : null, RES), 44)}<b>${n}×</b><span>${esc(m.name)}<br><span class="muted">${mineText(m)}${n > 1 ? ' każda' : ''}</span></span></div>`).join('')}</div>
    <p class="row"><button data-a="rank">📊 Sondaż Poparcia</button><button data-a="puzzle">🗺 Mapa skarbu (${(p.obelisks || []).length}/6)</button></p>`;
  const tabs = [['h', `Bohaterowie (${heroes.length}/${MAXH})`], ['t', `Miasta (${towns.length})`], ['s', 'Skarbiec']];
  modal(`<h2>Przegląd królestwa</h2>
    <p class="muted">Dzień ${G.day}, tydzień ${Math.ceil(G.day / 7)}${G.week ? ` — <i>${esc(G.week.name)}</i>` : ''}${G.month ? ` · <i>${esc(G.month.name)}</i>` : ''} · ${G.mission !== undefined ? `misja: <b>${esc(CAMPAIGN[G.mission].name)}</b> · ` : ''}cel: <b>${esc(goal.name)}</b> — ${esc(goalDesc(G.goal, { gold: G.goalGold, towns: G.goalTowns, days: G.days }))}${G.days ? ` (zostało ${Math.max(0, G.days - G.day + 1)} dni)` : ''}</p>
    <div class="ktabs">${tabs.map(([k, n]) => `<button data-a="tab:${k}" class="${kTab === k ? 'main' : ''}">${n}</button>`).join('')}</div>
    <div class="klist">${kTab === 'h' ? heroes.map(heroCard).join('') || '<p class="muted">Brak bohaterów — najmij kogoś w Barze Mlecznym.</p>' : kTab === 't' ? towns.map(townCard).join('') || '<p class="muted">Brak miast.</p>' : treasury}</div>
    <div class="row"><span class="sep"></span><button class="main" data-a="x">Zamknij</button></div>`, a => {
    if (a.startsWith('tab:')) { kTab = a.slice(4); return kingdom(); }
    closeModal(); at('mapa');
    if (a === 'puzzle') return puzzleScreen();
    if (a === 'rank') return ranking();
    if (a.startsWith('t:')) townScreen(G.towns.find(t => t.id === +a.slice(2)));
    if (a.startsWith('h:')) { sel = G.heroes.find(h => h.id === +a.slice(2)); plan = null; centerOn(sel); renderHud(); renderPanel(); }
  });
}
async function endDay() {
  if (busy || !G || G.over || ED) return;
  const next = G.players.find(p => p.human && p.alive && p.id > G.me);
  if (next) { setMe(G, next.id); saveGame(SES); return passScreen(); }
  saveGame(SES); busy = true; plan = null; renderHud(); // odświeżenie w bitwie obronnej wraca do końca własnej tury
  for (const p of G.players) {
    if (p.human || !p.alive || G.over) continue;
    say(`Tura: ${FMAP[p.fid].name}…`);
    await aiTurn(G, p, (h, from) => { if (!(G.fog?.[h.y * MW + h.x] || G.fog?.[from.y * MW + from.x])) { dirty = true; return; } centerSoft(h); return march(h, from, 110); }); // widoczny marsz rywala (kamera za nim), poza mgłą bez zwłoki
  }
  if (!G.over) {
    const first = G.players.find(p => p.human && p.alive); if (first.id !== G.me) setMe(G, first.id);
    newDay(G); say(`Dzień ${G.day}.`); dayBanner = performance.now(); if (sel && G.heroes.includes(sel)) centerOn(sel); saveGame(AUTO); saveGame(SES); // kamera wraca do twojego bohatera
  }
  busy = false; if (G.humans > 1 && !G.over) return passScreen();
  showGoal(); afterAction();
}
// gra na zmianę: zasłona między turami, potem wiadomości z czasu, gdy grali inni
function passScreen() {
  const p = G.players[G.me], f = FMAP[p.fid]; plan = sel = null; $('#ticker').innerHTML = '';
  $('#modal').classList.add('cover');
  modal(`<h2 style="color:${p.color}">Teraz: ${esc(p.name)}</h2><p>${f.symbol} ${esc(f.name)} · dzień ${G.day}</p><p class="muted">Oddaj komputer. Reszta patrzy w sufit i nie komentuje.</p><div class="row"><span class="sep"></span><button class="main" data-a="ok">Siedzę, gramy ▶</button></div>`, () => {
    closeModal(); sel = G.heroes.find(h => h.owner === G.me) || null; centerOn(sel || G.towns.find(t => t.owner === G.me));
    if (G.day > 1 && G.day % 7 === 1) G.pendingWeek = G.week;
    const news = p.news || []; p.news = []; dayBanner = performance.now(); showGoal(); renderHud();
    if (!news.length) return afterAction();
    modal(`<h2>Co cię ominęło</h2><ul class="abil">${news.map(t => `<li>${esc(t)}</li>`).join('')}</ul><div class="row"><span class="sep"></span><button class="main" data-a="ok">Trudno</button></div>`, () => { closeModal(); afterAction(); });
  });
}
function gameOver() {
  const win = G.over === 'win', W = G.players[win ? G.winner ?? G.me : G.me], f = FMAP[W.fid], L = f.leaders[W.lid || 0], mi = G.mission;
  if (mi !== undefined) { // misja kampanii: postęp, epilog, następna misja albo powtórka
    const m = CAMPAIGN[mi], next = CAMPAIGN[mi + 1];
    const vet = G.heroes.filter(h => h.owner === G.me).sort((a, b) => b.xp - a.xp)[0];
    if (win) try {
      localStorage.setItem(CAMP, String(Math.max(campDone(), mi + 1)));
      if (vet && next) localStorage.setItem(VET, JSON.stringify({ from: mi, name: vet.name, mpBonus: vet.mpMax - heroBaseMp(vet.fid), ...Object.fromEntries(VKEYS.map(k => [k, vet[k]])) }));
    } catch { /* bez zapisu postępu */ }
    modal(`<h2>${win ? 'Misja wykonana!' : 'Misja nieudana'}</h2><p class="quote">${esc(win ? m.outro : G.days && G.day > G.days ? 'Termin minął. Sponsorzy wycofali się, a sztab rozjechał się do domów.' : 'Twoja frakcja zniknęła z mapy. Komentatorzy już piszą, że „to było do przewidzenia”.')}</p>
      ${statsHTML()}<p class="muted">${esc(m.name)} · dzień ${G.day}.${win && vet && next ? ` Do następnej misji przechodzi weteran: ${esc(vet.name)} (poz. ${vet.level}).` : ''}</p><div class="row"><button data-a="camp">📜 Kampania</button><span class="sep"></span>${win ? (next ? `<button class="main" data-a="next">Misja ${mi + 2}: ${esc(next.name)} ▶</button>` : '<button class="main" data-a="camp">Kampania ukończona!</button>') : '<button class="main" data-a="retry">Spróbuj ponownie</button>'}</div>`,
      a => { if (a === 'next') { chosenLid = 0; missionBriefing(mi + 1); } else if (a === 'retry') missionBriefing(mi); else if (a === 'camp') campaignScreen(); });
    return drawStats();
  }
  modal(`<h2>${win ? (G.humans > 1 ? `Wygrywa: ${esc(W.name)}` : 'Zwycięstwo!') : 'Koniec kadencji'}</h2>
    <p>${win && G.goal === 'graal' && G.grail?.found ? `${esc(L.name)} podpisuje Złoty Kontrakt i przejmuje kraj bez wyborów. ${esc(L.quote)}` : win && G.goal === 'bogactwo' && W.gold >= 50000 ? `Skarbiec pęka w szwach. ${esc(L.name)} kupuje kraj za gotówkę.` : win ? `${esc(L.name)} przejmuje cały kraj. ${esc(L.quote)}` : 'Twoja frakcja zniknęła z mapy. Komentatorzy już piszą, że „to było do przewidzenia”.'}</p>
    <p class="muted">Dzień ${G.day}.</p>${fameHTML()}${statsHTML()}<div class="row">${win ? '<button data-a="fame">🏆 Galeria sław</button>' : ''}<span class="sep"></span><button class="main" data-a="new">Nowa gra</button></div>`, a => { if (a === 'fame') { leaveMap(); fameScreen(); } if (a === 'new') menu(); });
  drawStats(); saveGame(SES);
}

// ---------- agencja pracy tymczasowej ----------
function agencyScreen(o, h) {
  return new Promise(resolve => {
    const draw = () => {
      const u = UNITS[o.uid], c = unitCost(u), p = G.players[G.me];
      modal(`<h2>${AGENCY}</h2><p class="muted">„Elastyczne formy zatrudnienia”. Co tydzień nowi chętni. 💰 ${p.gold} zł</p>
        <div class="li">${iconHTML(unitSprite(u, false, 2), 64)}<div class="grow"><b>${esc(u.name)}</b><div class="unitinfo">${esc(u.desc)}<br><i>${esc(specText(u))}</i></div></div>
        <span class="muted">${c} zł ${resText(unitRes(u))} · dost. ${o.stock}</span><button data-a="r1" ${o.stock && p.gold >= c && !missingRes(p, unitRes(u)).length ? '' : 'disabled'}>Kup 1</button><button data-a="rm" ${o.stock && p.gold >= c && !missingRes(p, unitRes(u)).length ? '' : 'disabled'}>Kup max</button></div>
        <div class="row"><span class="sep"></span><button class="main" data-a="close">Zamknij</button></div>`, a => {
        if (a === 'r1') agencyRecruit(G, o, h, 1);
        if (a === 'rm') agencyRecruit(G, o, h, 9999);
        if (a === 'close') { closeModal(); renderHud(); renderPanel(); resolve(); return; }
        renderHud(); renderPanel(); draw();
      });
    };
    draw();
  });
}

// ---------- bitwa ----------
// podsumowanie bitwy jak w Heroes: wynik, straty obu stron, doświadczenie
function battleResult(b, hs, again = false) { // again: po szybkiej bitwie można ją rozegrać od nowa samemu; zwraca true, gdy gracz to wybrał
  return new Promise(resolve => {
    const win = b.winner === hs, duel = b.sides.every(s => G.players[s.owner]?.human), lost = side => b.stacks.filter(s => s.side === side).map(s => ({ uid: s.uid, count: b.fled?.side === side && b.fled.kind === 'retreat' ? s.orig : s.orig - Math.min(s.count, s.orig) })).filter(x => x.count > 0);
    const names = b.sides.map(s => s.hero?.name || 'Niezrzeszeni');
    sfx(win ? 'win' : 'lose');
    modal(`<h2>${b.fled?.side === hs ? (b.fled.kind === 'retreat' ? 'Odwrót' : 'Kapitulacja') : duel ? `Wygrywa: ${esc(G.players[b.sides[b.winner].owner].name)}` : win ? 'Zwycięstwo!' : 'Porażka'}</h2>
      <p class="quote">${esc(win ? pick(MSG.win) : pick(MSG.lose))}</p>
      <div class="row" style="align-items:flex-start"><div class="grow"><b>${esc(names[hs])}</b> — straty:<div class="row">${armyHTML(lost(hs), 40)}</div></div>
      <div class="grow"><b>${esc(names[1 - hs])}</b> — straty:<div class="row">${armyHTML(lost(1 - hs), 40)}</div></div></div>
      ${win && b.sides[hs].hero ? `<p>Doświadczenie: +${Math.round(lostValue(b, 1 - hs) / 8)}</p>` : ''}
      <div class="row">${again ? '<button data-a="again">↺ Rozegraj ręcznie</button>' : ''}<span class="sep"></span><button class="main" data-a="ok">Dalej</button></div>`, a => { closeModal(); resolve(a === 'again'); });
  });
}
// szanse przed bitwą: komputer rozgrywa ją próbnie na innych kościach
function forecast(cfg, hs) {
  const own = armyValue(cfg.sides[hs].army) || 1, end = performance.now() + 150; let n = 0, wins = 0, lost = 0;
  while (n < 15 && (n < 5 || performance.now() < end)) { const b = createBattle({ ...cfg, seed: cfg.seed + 1 + n++ }); autoBattle(b); if (b.winner === hs) { wins++; lost += lostValue(b, hs) / own; } }
  const q = wins / n, word = q > 0.9 ? 'pewne zwycięstwo' : q > 0.65 ? 'przewaga po twojej stronie' : q >= 0.35 ? 'wynik na styku' : q >= 0.1 ? 'marne szanse' : 'pewna porażka';
  return `<p><span class="tag">Sondaż</span> <b>${word}</b>: komputer wygrywa za ciebie ${wins} z ${n} próbnych bitew${wins ? `, średnia strata ${Math.min(100, Math.round(100 * lost / wins))}% armii` : ''}.</p>`;
}
// banda chce się przyłączyć (jak w Heroes): za opłatą
function joinOffer(o, h, cost) {
  return new Promise(resolve => {
    const g = o.guard.army[0], u = UNITS[g.uid], p = G.players[G.me];
    modal(`<div class="row">${iconHTML(unitSprite(u, false, 3), 96)}<div class="grow"><h2>${esc(u.name)} × ${g.count}</h2><p>Widząc twoją armię, banda proponuje: „Weźcie nas do siebie. Za ${cost} zł nie będziemy pytać, dla kogo pracujemy”.</p></div></div>
      <div class="row"><span class="sep"></span><button data-a="no">Walczymy</button><button class="main" data-a="yes" ${p.gold >= cost && (h.army.length < 7 || h.army.some(a => a.uid === g.uid)) ? '' : 'disabled'}>Przyjmij (${cost} zł)</button></div>`, a => { closeModal(); resolve(a === 'yes'); });
  });
}
async function battleHook(cfg) {
  let b = createBattle(cfg); const own = cfg.sides.findIndex(s => s.human && s.owner === G.me), hs = own >= 0 ? own : cfg.sides.findIndex(s => s.human), duel = cfg.sides.every(s => s.human);
  if (hs < 0) autoBattle(b);
  else {
    const names = cfg.sides.map(s => s.hero?.name || (s.neutral ? 'Niezrzeszeni' : 'Garnizon')), en = cfg.sides[1 - hs];
    const quick = await new Promise(r => modal(`<h2>Bitwa${cfg.place ? ' o ' + esc(cfg.place) : ''}</h2>${duel ? '<p><b>Bitwa dwóch graczy:</b> siadacie razem i ruszacie się na zmianę.</p>' : G.humans > 1 && own < 0 ? `<p><b>Broni się: ${esc(G.players[cfg.sides[hs].owner].name)}.</b> Ta osoba siada teraz do komputera.</p>` : ''}<p>${esc(names[hs])} kontra ${esc(names[1 - hs])}.</p><div class="row">${armyHTML(en.army, 40)}</div>${duel ? '' : forecast(cfg, hs)}
      <p class="muted">Szybka bitwa: komputer rozegra ją za ciebie (z czarami i umiejętnością przywódcy) i pokaże wynik.${duel ? '' : ' Jeśli ci się nie spodoba, rozegrasz ją od nowa ręcznie.'}</p>
      <div class="row"><span class="sep"></span><button data-a="q">Szybka bitwa</button><button class="main" data-a="f">Walcz osobiście</button></div>`, a => { closeModal(); r(a === 'q'); }));
    if (quick) autoBattle(b);
    if (quick && !await battleResult(b, hs, !duel)) { /* wynik przyjęty */ } else { if (quick) b = createBattle(cfg); await interactiveBattle(b, hs, cfg, duel); }
  }
  return { winner: b.winner, survivors: [survivors(b, 0), survivors(b, 1)], lost: [lostValue(b, 0), lostValue(b, 1)], sides: b.sides.map(s => ({ goldGain: s.goldGain, strike: s.strike, mana: s.hero ? s.mana : undefined })), fled: b.fled };
}
function interactiveBattle(b, hs, cfg, duel) {
  return new Promise(async resolve => {
    const prev = screen;
    BT = { b, hs, duel, auto: false, pos: {}, anim: null, wait: null, flash: null, hover: null, bg: null, seed: cfg.seed, terrain: cfg.terrain || 'grass', hits: {}, parts: [], pose: {}, dying: null, hitDir: {}, fx: [] };
    b.stacks.forEach(s => BT.pos[s.id] = svis(s));
    screen = 'battle'; layout(); renderHud();
    const names = cfg.sides.map(s => s.hero?.name || (s.neutral ? 'Niezrzeszeni' : 'Garnizon'));
    say(`Bitwa${cfg.place ? ' o ' + cfg.place : ''}: ${names[0]} kontra ${names[1]}!`);
    if (b.walls) say(`Oblężenie! Mury trzeba najpierw rozwalić.${b.walls.towers > 1 ? ` Strzelają ${b.walls.towers} baszty.` : ''}${b.walls.moat ? ' Przed murem fosa — kto do niej wejdzie, staje i obrywa.' : ''}`);
    const tz = tacticsZone(b);
    if (tz && (duel || tz.side === hs)) { // faza taktyki: rozstawianie przed pierwszą rundą
      BT.hs = tz.side; BT.deploy = { sel: null, tz };
      say(`Taktyka: rozstaw oddziały w ${tz.cols} pierwszych kolumnach (stuknij oddział, potem pole). Potem „Do boju!”.`);
      renderDeployPanel();
      await new Promise(r => BT.deploy.done = r);
      BT.deploy = null;
    } else if (tz) say('Rywal ma lepszą Taktykę i rozstawił oddziały przed bitwą.');
    if (innerHeight > innerWidth && innerWidth < 640) say('Wskazówka: obróć telefon poziomo — pole bitwy będzie dwa razy większe.');
    while (!b.over) {
      const s = b.active; if (duel) BT.hs = s.side; // steruje ten, czyj oddział ma ruch
      renderBattlePanel();
      let a;
      if (s.side === BT.hs && !BT.auto) a = await new Promise(r => BT.wait = r);
      else { await sleep(BT.auto ? 120 : 380); a = aiAct(b); }
      BT.wait = null;
      let ev;
      try { ev = act(b, a); } catch (e) { say(e.message); continue; }
      await play(ev);
      renderHud();
    }
    await battleResult(b, hs); // podsumowanie, póki pole bitwy jest jeszcze w tle
    BT = null; screen = prev; $('#bq').innerHTML = ''; layout(); renderHud(); renderPanel();
    resolve();
  });
}
const humanTurn = () => BT && BT.b.active && BT.b.active.side === BT.hs && !BT.auto && BT.wait;
function doAction(a) { if (!humanTurn()) return; BT.armed = null; if (BT.touch) BT.hover = null; BT.wait(a); }

function renderDeployPanel() {
  const p = $('#panel'); p.innerHTML = '<div class="unitinfo grow">Faza taktyki: zamieniaj i przestawiaj swoje oddziały w podświetlonym obszarze.</div>';
  const x = document.createElement('button'); x.className = 'main'; x.textContent = 'Do boju!'; x.onclick = () => BT.deploy.done(); p.append(x); dirty = true;
}
function deployTap(h) {
  const b = BT.b, D = BT.deploy, t = stackAt(b, h.x, h.y);
  if (t && t.side === BT.hs && (!D.sel || D.sel === t)) { D.sel = D.sel === t ? null : t; dirty = true; return; }
  if (!D.sel) return;
  if (!deploy(b, D.sel.id, h.x, h.y)) { say('Tu nie można postawić oddziału.'); return; }
  for (const q of b.stacks) BT.pos[q.id] = svis(q);
  D.sel = null; dirty = true;
}
function toggleAuto() { BT.auto = !BT.auto; if (BT.auto && BT.wait) BT.wait(aiAct(BT.b)); renderBattlePanel(); }
function renderBattlePanel() {
  const b = BT.b, s = b.active, p = $('#panel');
  if (!s) return;
  const sd = b.sides[BT.hs], f = FMAP[sd.fid], mine = s.side === BT.hs;
  p.innerHTML = '';
  // kolejka: aktywny, reszta rundy, czekający (jak w HotA)
  const bq = $('#bq'), duel0 = BT.duel; bq.innerHTML = '';
  const qItem = (st, now) => { const d = document.createElement('div'); d.className = 'q' + (now ? ' now' : ''); d.style.borderColor = st.side === (duel0 ? 0 : BT.hs) ? PAL.blue : PAL.red; d.title = st.u.name; d.append(icon(unitSprite(st.u, st.side === 1, 2), now ? 46 : 34)); const n = document.createElement('b'); n.textContent = st.count; d.append(n); bq.append(d); };
  qItem(s, true);
  const rest = [...b.queue, ...b.waitq].filter(q => q.count > 0 && q !== s).slice(0, innerWidth < 520 ? 7 : 11);
  rest.forEach((q, i) => { if (i === b.queue.filter(z => z.count > 0 && z !== s).length && b.waitq.length) { const sp2 = document.createElement('i'); sp2.className = 'sep2'; bq.append(sp2); } qItem(q); });
  p.append(icon(unitSprite(s.u, s.side === 1, 2), 44));
  const info = document.createElement('div'); info.className = 'unitinfo';
  info.innerHTML = `${BT.duel ? `<b>Ruch: ${esc(G.players[sd.owner]?.name || '')}</b> · ` : ''}<b style="color:${mine ? 'var(--good)' : 'var(--bad)'}">${esc(s.u.name)} × ${s.count}</b> <i>${esc(specText(s.u))}</i><br>Atak ${s.u.att} · Obrona ${s.u.def} · Obrażenia ${s.u.min}–${s.u.max} · ♥ ${s.hpTop}/${s.u.hp} · szyb. ${s.u.spd}${s.u.shots ? ` · strzały ${s.shots}` : ''}`;
  p.append(info);
  const sp = document.createElement('span'); sp.className = 'sep'; p.append(sp);
  const btn = (label, fn, dis = false, cls = '', key = '') => { const x = document.createElement('button'); x.textContent = label; if (key) x.title = `Klawisz: ${key}`; x.onclick = fn; x.disabled = dis; if (cls) x.className = cls; p.append(x); };
  const can = mine && !BT.auto;
  btn('Czekaj', () => doAction({ type: 'wait' }), !can || s.waited, '', 'W');
  btn('Obrona', () => doAction({ type: 'defend' }), !can, '', 'D albo spacja');
  if (sd.hero) btn(leaderOf(sd).abilityName, () => doAction({ type: 'ability' }), !can || sd.used, 'main');
  if (sd.hero?.spells?.some(id => !SPELLN[id].adv)) btn(`📖 Czary (${sd.mana})`, spellBook, !can || sd.castRound === b.round, '', 'C');
  if (sd.hero) btn('Uciekaj', () => confirmFlee('retreat'), !can);
  if (sd.hero && b.sides[1 - BT.hs].hero) btn('Kapituluj', () => confirmFlee('surrender'), !can);
  if (!BT.duel) btn(BT.auto ? 'Ręcznie' : 'Auto', toggleAuto, false, '', 'A');
  dirty = true;
}

// księga czarów (jak w Heroes): wybór czaru, potem cel na polu
function spellBook() {
  const b = BT.b, sd = b.sides[BT.hs], P = spellPower(sd);
  modal(`<h2>📖 Księga czarów</h2><p class="muted">${esc(sd.hero.name)} · mana ${sd.mana} · moc ${P} · jeden czar na rundę</p><div class="list">${sd.hero.spells.filter(id => !SPELLN[id].adv).map(id => { const sp = SPELLN[id]; return `<button class="li" data-a="${id}" style="text-align:left" ${canCast(b, BT.hs, id) ? '' : 'disabled'}><b>${esc(sp.name)}</b> <span class="tag">poz. ${sp.level}</span> <span class="muted">${sp.cost} many</span><span class="unitinfo">${esc(sp.desc)}</span></button>`; }).join('')}</div><div class="row"><span class="sep"></span><button data-a="x">Zamknij</button></div>`, a => {
    closeModal(); if (a === 'x' || !SPELLN[a]) return;
    if (SPELLN[a].target === 'none') return doAction({ type: 'spell', spell: a });
    BT.targeting = a; say(`${SPELLN[a].name}: wskaż ${SPELLN[a].target === 'enemy' ? 'wrogi' : SPELLN[a].target === 'any' ? 'dowolny' : 'swój'} oddział (${BT.touch ? 'puste pole' : 'prawy przycisk'} anuluje).`); dirty = true;
  });
}
function confirmFlee(kind) {
  const b = BT.b, army = alive(b, BT.hs), cost = Math.round(army.reduce((v, s) => v + s.count * s.u.cost, 0) * 0.5);
  modal((kind === 'retreat' ? '<h2>Ucieczka</h2><p>Bohater ucieka z pola bitwy i traci całą armię. Będzie go można ponownie nająć w karczmie.</p>' : `<h2>Kapitulacja</h2><p>Płacisz ${cost} zł (połowa wartości armii), a bohater wraca z armią do miasta.</p>`)
    + '<div class="row"><span class="sep"></span><button data-a="no">Walczę dalej</button><button class="main" data-a="yes">Tak</button></div>', a => { closeModal(); if (a === 'yes') doAction({ type: kind }); });
}
// pole, z którego padnie cios: wskazuje je miejsce kursora na celu (przy krawędzi strona ataku, w środku najkrótsza droga)
function strikeFrom(b, s, t, R, { lx, ly, n }) {
  const far = o => { const v = vis(o.x, o.y); return Math.hypot(v.x * T + 16 - lx, v.y * T + 16 - ly) + (n < 0.35 ? o.d * 40 : 0); };
  return attackSpots(b, s, t, R).map(o => ({ ...o, far: far(o) })).sort((a, c) => a.far - c.far)[0];
}
// dotyk nie ma kursora: pierwsze stuknięcie pokazuje podgląd ciosu, drugie w ten sam cel go wykonuje (jak na mapie)
function armed(t, lx, ly, from) {
  if (!BT.touch) return { from };
  const a = BT.armed;
  if (a && a.id === t.id && a.spell === BT.targeting && (a.from?.x === from?.x && a.from?.y === from?.y || Math.hypot(a.lx - lx, a.ly - ly) * V.css < 12)) return a;
  BT.armed = { id: t.id, spell: BT.targeting, lx, ly, from }; say(`${t.u.name}: stuknij ponownie, aby ${BT.targeting ? 'rzucić czar' : 'zaatakować'}.`); dirty = true;
  return null;
}
function battleTap(lx, ly) {
  if (BT?.deploy) { const h = hexAt(lx, ly); if (h.n <= 1.1) deployTap(h); return; }
  if (!humanTurn()) return;
  const h = hexAt(lx, ly); if (h.n > 1.1) return;
  const b = BT.b, s = b.active, tx = h.x, ty = h.y;
  if (BT.targeting) { // celowanie czarem
    const sp = SPELLN[BT.targeting], t = stackAt(b, tx, ty);
    if (!t && BT.touch) { BT.targeting = null; say('Czar anulowany.'); dirty = true; return; }
    if (t && (sp.target === 'any' || (sp.target === 'enemy') === (t.side !== s.side)) && !(t.side !== s.side && t.u.sp.immune)) { if (!armed(t, lx, ly)) return; BT.targeting = null; return doAction({ type: 'spell', spell: sp.id, target: t.id }); }
    say(t?.u.sp.immune ? 'Ten oddział jest odporny na czary.' : 'Zły cel. Wskaż właściwy oddział.'); return;
  }
  const R = reach(b, s), t = stackAt(b, tx, ty);
  if (t && t.side !== s.side) {
    if (canShoot(b, s)) return armed(t, lx, ly) && doAction({ type: 'shoot', target: t.id });
    const spot = strikeFrom(b, s, t, R, { lx, ly, n: h.n });
    if (!spot) { say('Za daleko! Nawet na hulajnodze.'); return; }
    const from = armed(t, lx, ly, spot)?.from; if (!from) return;
    return doAction({ type: 'attack', target: t.id, from: { x: from.x, y: from.y } });
  }
  const w = wallAt(b, tx, ty);
  if (w && w.hp > 0 && s.side === 0) {
    if (canShoot(b, s) && Math.abs(s.x - tx) > 1) return doAction({ type: 'wall', seg: ty });
    if (hexDist(s.x, s.y, tx, ty) === 1) return doAction({ type: 'wall', seg: ty });
    const opts = hexNb(tx, ty).filter(([x, y]) => !wallAt(b, x, y) && R.has(`${x},${y}`)).map(([x, y]) => ({ x, y, d: R.get(`${x},${y}`).d }));
    if (opts.length) { opts.sort((a, c) => a.d - c.d); return doAction({ type: 'wall', seg: ty, from: opts[0] }); }
    say('Do muru za daleko.'); return;
  }
  if (!t && R.has(`${tx},${ty}`)) return doAction({ type: 'move', x: tx, y: ty });
}

// animacja zdarzeń
function tween(ms, fn) {
  ms /= speed;
  return new Promise(res => {
    const t0 = performance.now();
    BT.anim = true;
    const step = () => { const k = Math.min(1, (performance.now() - t0) / ms); fn(k); dirty = true; if (k < 1) requestAnimationFrame(step); else { BT.anim = null; res(); } };
    step();
  });
}
// poza oddziału na czas animacji: face (odbicie), rot (przechył wokół stóp), sy (ugięcie), alpha
const pose = id => (BT.pose[id] ||= {});
const faceTo = (id, tx) => { const p = BT.pos[id], P = pose(id); if (Math.abs(tx - p.x) > 0.05) P.face = tx < p.x; return (P.face ?? stById(id).side === 1) ? -1 : 1; }; // -1: patrzy w lewo
async function play(ev) {
  const fast = BT.auto ? 0.4 : 1;
  BT.pose = {}; BT.dying = new Set(ev.filter(e => e.t === 'death').map(e => e.id)); // zabici stoją, dopóki nie przyjdzie ich kolej
  for (const e of ev) {
    if (e.t === 'move' && e.fly) {
      const p = BT.pos[e.id], st = stById(e.id), f0 = svis(st, e.from.x, e.from.y), to = svis(st, e.path.at(-1).x, e.path.at(-1).y), P = pose(e.id), d = faceTo(e.id, to.x);
      await tween(300 * fast, k => { p.x = f0.x + (to.x - f0.x) * k; p.y = f0.y + (to.y - f0.y) * k - Math.sin(k * Math.PI) * 0.6; P.rot = d * 0.18 * Math.sin(k * Math.PI); P.sy = 1 + 0.06 * Math.sin(k * Math.PI * 6); });
      P.rot = 0; P.sy = 1;
    } else if (e.t === 'move') {
      const p = BT.pos[e.id], st = stById(e.id), pts = [e.from, ...e.path].map(q => svis(st, q.x, q.y)), P = pose(e.id);
      for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], c = pts[i], w = i % 2 ? 1 : -1; faceTo(e.id, c.x); await tween(95 * fast, k => { const h = Math.sin(k * Math.PI); p.x = a.x + (c.x - a.x) * k; p.y = a.y + (c.y - a.y) * k - h * 0.07; P.rot = w * 0.09 * h; P.sy = 1 - 0.05 * (1 - h); }); } // kołysanie tekturowej figury
      P.rot = 0; P.sy = 1;
    } else if (e.t === 'push') {
      const p = BT.pos[e.id], st = stById(e.id), f0 = svis(st, e.from.x, e.from.y), to = svis(st, e.to.x, e.to.y); await tween(250 * fast, k => { p.x = f0.x + (to.x - f0.x) * k; });
      floatAt(e.id, `-${e.dmg}`, PAL.orange);
    } else if (e.t === 'attack' || e.t === 'retal' || e.t === 'shoot') {
      sfx(e.t === 'shoot' ? 'shoot' : 'hit');
      const a = BT.pos[e.id], tp = BT.pos[e.target], P = pose(e.id), d = faceTo(e.id, tp.x);
      const uid = BT.b.stacks.find(q => q.id === e.id).uid;
      BT.hitDir[e.target] = d;
      if (e.t === 'shoot') {
        await tween(110 * fast, k => { P.rot = -d * 0.12 * k; P.sy = 1 - 0.04 * k; }); // napięcie przed strzałem
        P.rot = d * 0.05; P.sy = 1.03;
        await tween(240 * fast, k => { BT.shot = { uid, x: a.x + (tp.x - a.x) * k, y: a.y + (tp.y - a.y) * k - Math.sin(k * Math.PI) * 0.5, k }; if (k > 0.3) { P.rot = 0; P.sy = 1; } }); BT.shot = null;
      } else {
        const ox = a.x, oy = a.y, dx = tp.x - ox, dy = tp.y - oy;
        await tween(120 * fast, k => { a.x = ox - dx * 0.1 * k; a.y = oy - dy * 0.1 * k; P.rot = -d * 0.16 * k; P.sy = 1 - 0.05 * k; }); // zamach
        await tween(90 * fast, k => { const q = -0.1 + 0.45 * k; a.x = ox + dx * q; a.y = oy + dy * q; P.rot = d * (-0.16 + 0.38 * k); P.sy = 1 + 0.06 * k; }); // cios
        await tween(140 * fast, k => { const q = 0.35 * (1 - k); a.x = ox + dx * q; a.y = oy + dy * q; P.rot = d * 0.22 * (1 - k); P.sy = 1 + 0.06 * (1 - k); });
        a.x = ox; a.y = oy; P.rot = 0; P.sy = 1;
      }
      floatAt(e.target, e.dmg ? `-${e.dmg}${e.kills ? ` (✝${e.kills})` : ''}` : 'pudło', e.luck > 1 ? PAL.yellow : e.luck < 1 ? PAL.gray : PAL.white);
      if (e.dmg) { BT.hits[e.target] = performance.now(); burst(tp, 8, e.luck > 1 ? ['yellow', 'white'] : ['lgray', 'tan', 'white']); }
      await sleep(120 * fast);
    } else if (e.t === 'splash') { floatAt(e.target, `-${e.dmg}`, PAL.cyan); BT.hits[e.target] = performance.now(); burst(BT.pos[e.target], 14, ['white', 'cyan', 'lgray']); }
    else if (e.t === 'heal') { sfx('heal'); floatAt(e.id, `+${e.amount}`, PAL.green); burst(BT.pos[e.id], 10, ['green', 'yellow'], -0.6); }
    else if (e.t === 'stun' || e.t === 'stunned') floatAt(e.id, e.t === 'stun' ? 'traci turę' : e.label || 'STRAJK!', PAL.amber);
    else if (e.t === 'debuff') { floatAt(e.id, e.label || 'atak −3', PAL.salmon); burst(BT.pos[e.id], 6, ['purple', 'salmon']); }
    else if (e.t === 'buff') { floatAt(e.id, e.label, PAL.cyan); burst(BT.pos[e.id], 6, ['cyan', 'white'], -0.6); }
    else if (e.t === 'spell') { sfx('spell'); say(e.text + '!'); BT.flash = { color: e.side === BT.hs ? 'yellow' : 'red', t0: performance.now(), text: '📖 ' + e.name }; spellFx(e); await tween(900, () => {}); BT.flash = null; }
    else if (e.t === 'morale') { floatAt(e.id, e.label, e.label.startsWith('morale') ? PAL.yellow : PAL.purple); burst(BT.pos[e.id], 8, e.label.startsWith('morale') ? ['yellow', 'white'] : ['purple', 'dgray']); }
    else if (e.t === 'summon') { BT.pos[e.id] = vis(e.x, e.y); floatAt(e.id, `+${e.n} gołębi`, PAL.cyan); burst(BT.pos[e.id], 14, ['white', 'lgray', 'cyan'], -0.8); }
    else if (e.t === 'reinf') { floatAt(e.id, `+${e.n} posiłki`, PAL.green); burst(BT.pos[e.id], 10, ['green', 'yellow'], -0.6); }
    else if (e.t === 'wallhit') { BT.flashWall = e.seg; { const v = vis(BT.b.walls.x, e.seg); float((v.x + 0.5) * T, (v.y + 0.3) * T, `-${e.dmg}`, PAL.lgray); } await sleep(150 * fast); BT.flashWall = null; }
    else if (e.t === 'ability') { sfx('spell'); say(e.text.endsWith('!') ? e.text : e.text + '!'); BT.flash = { color: e.side === BT.hs ? 'yellow' : 'red', t0: performance.now(), text: e.name }; for (const q of alive(BT.b)) burst(BT.pos[q.id], 6, [FMAP[BT.b.sides[e.side].fid].color === PAL.yellow ? 'amber' : 'white', 'yellow']); await tween(1100, () => {}); BT.flash = null; }
    else if (e.t === 'death') {
      sfx('death'); say(e.text); burst(BT.pos[e.id], 18, ['dgray', 'gray', 'lgray'], -0.3);
      const P = pose(e.id), d = BT.hitDir[e.id] || (stById(e.id).side === 1 ? 1 : -1); // pada w stronę ciosu
      await tween(380 * fast, k => { P.rot = d * 1.45 * k * k; P.alpha = 1 - 0.85 * k; });
      BT.dying.delete(e.id);
    }
    else if (e.t === 'msg') say(e.text);
    else if (e.t === 'round') renderHud();
  }
  BT.pose = {}; BT.dying = null; BT.hitDir = {};
  b_sync();
}
// efekty czarów na celu: każdy czar ma własny motyw (gazety, teczki, plusy, fala hejtu…)
const SPELL_FX = {
  fejk: [['rain', 'white']], kompromat: [['rain', 'amber'], ['ring', 'purple']], kontrola: [['rain', 'red'], ['ring', 'red']], oslep: [['beam', 'white'], ['ring', 'white']],
  immunitet: [['beam', 'yellow'], ['ring', 'yellow']], spin: [['ring', 'cyan'], ['rise', 'cyan']], odnowa: [['beam', 'green'], ['rise', 'green']], blogo: [['beam', 'yellow'], ['rise', 'yellow']],
  hejt: [['wave', 'red'], ['rise', 'red', '#']], afera: [['rain', 'dgray'], ['ring', 'purple']], dezinfo: [['beam', 'white'], ['ring', 'cyan']], tarcza: [['beam', 'cyan'], ['ring', 'blue']],
};
function spellFx(e) {
  const list = SPELL_FX[e.spell]; if (!list || !BT) return;
  const ids = e.spell === 'afera' ? alive(BT.b, 1 - e.side).map(q => q.id) : e.target != null ? [e.target] : [];
  const t0 = performance.now();
  for (const id of ids) { const p = BT.pos[id]; if (p) for (const [kind, color, glyph] of list) BT.fx.push({ kind, color: PAL[color], glyph, x: p.x, y: p.y, t0, dur: kind === 'wave' ? 700 : 650, seed: id * 7 + kind.length }); }
}
function drawSpellFx(now) {
  for (let i = BT.fx.length - 1; i >= 0; i--) {
    const f = BT.fx[i], k = (now - f.t0) / f.dur; if (k >= 1) { BT.fx.splice(i, 1); continue; }
    const cx = f.x * T + 16, fy = f.y * T + 27, top = fy - 40; pc.save();
    if (f.kind === 'ring' || f.kind === 'wave') { const R = (f.kind === 'wave' ? 10 + k * 46 : 6 + k * 16); pc.globalAlpha = 1 - k; pc.strokeStyle = f.color; pc.lineWidth = f.kind === 'wave' ? 3 : 2; pc.beginPath(); pc.ellipse(cx, fy, R, R * 0.35, 0, 0, 7); pc.stroke(); if (f.kind === 'ring') { pc.beginPath(); pc.ellipse(cx, fy - k * 18, R * 0.8, R * 0.28, 0, 0, 7); pc.stroke(); } }
    if (f.kind === 'beam') { const a = Math.sin(k * Math.PI), g = pc.createLinearGradient(0, -40, 0, fy); g.addColorStop(0, f.color + '00'); g.addColorStop(1, f.color); pc.globalAlpha = 0.55 * a; pc.fillStyle = g; pc.fillRect(cx - 9 * a, -40, 18 * a, fy + 40); pc.globalAlpha = a; pc.fillStyle = PAL.white; pc.fillRect(cx - 2 * a, -40, 4 * a, fy + 40); }
    if (f.kind === 'rain') for (let j = 0; j < 9; j++) { // spadające kartki: kołyszą się i lądują na celu
      const d = ((f.seed * 37 + j * 53) % 100) / 100, kk = Math.min(1, Math.max(0, k * 1.6 - d * 0.6)), X = cx - 14 + ((j * 29 + f.seed) % 28) + Math.sin(kk * 9 + j) * 3, Y = top - 30 + kk * 52;
      if (kk <= 0) continue; pc.globalAlpha = kk > 0.85 ? (1 - kk) / 0.15 : 1; pc.fillStyle = PAL.black; pc.fillRect(X - 0.5, Y - 0.5, 5, 6); pc.fillStyle = f.color; pc.fillRect(X, Y, 4, 5); pc.fillStyle = f.color === PAL.white ? PAL.gray : PAL.black; pc.fillRect(X + 1, Y + 1, 2, 0.6); pc.fillRect(X + 1, Y + 2.6, 2, 0.6);
    }
    if (f.kind === 'rise') for (let j = 0; j < 7; j++) { // unoszące się plusy albo hasztagi
      const d = j / 7, kk = (k + d) % 1, X = cx - 12 + ((j * 23 + f.seed) % 24), Y = fy - 6 - kk * 34; pc.globalAlpha = Math.sin(kk * Math.PI) * (1 - k * 0.5); pc.fillStyle = f.color;
      if (f.glyph === '#') { pc.fillRect(X, Y + 1, 5, 1); pc.fillRect(X, Y + 3, 5, 1); pc.fillRect(X + 1, Y, 1, 5); pc.fillRect(X + 3, Y, 1, 5); } else { pc.fillRect(X, Y + 1.5, 4, 1.2); pc.fillRect(X + 1.4, Y, 1.2, 4); }
    }
    pc.restore();
  }
  if (BT.fx.length) dirty = true;
}
// cząsteczki (piksele palety)
function burst(p, n, colors, vy0 = -1) {
  if (!p || !BT) return;
  for (let i = 0; i < n; i++) BT.parts.push({ x: (p.x + 0.5) * T, y: (p.y + 0.5) * T, vx: (Math.random() - 0.5) * 2.4, vy: vy0 - Math.random() * 1.5, c: PAL[colors[i % colors.length]] || colors[i % colors.length], t: 30 + Math.random() * 20 });
}
function b_sync() { for (const s of BT.b.stacks) BT.pos[s.id] = svis(s); dirty = true; }
function floatAt(id, txt, color) { const p = BT.pos[id]; if (p) float((p.x + 0.5) * T, (p.y + 0.2) * T, txt, color); }

const UK = 2; let US = 4; // jednostki w bitwie: sprite rysowany 2× większy od pola (jak w Heroes wystają ponad pole); całkowita skala = czyste piksele
const UX = 17.5 - 16.5 * UK, UY = 35 - 33 * UK; // środek sprite'a nad środkiem heksu, stopy przy dolnej krawędzi
const unitAt = (img, x, y) => blit(pc, img, x + UX, y + UY, UK);
function drawBattle() {
  const b = BT.b, s = b.active;
  US = RES * UK; pc.setTransform(RES, 0, 0, RES, RES * SIDE, RES * TOP); pc.imageSmoothingEnabled = false;
  if (!BT.bg || BT.bg.S !== RES) {
    BT.bg = renderField(COLS, ROWS, BT.seed, RES, TOP, SIDE, BT.terrain);
    const [a, c] = { forest: ['#2a5a2e', '#22462a'], sand: ['#a88050', '#8a6a44'], water: ['#1e4a6a', '#16384f'], rocky: ['#58664e', '#45503e'], town: ['#4a5670', '#3a4460'], snow: ['#8fa6b8', '#74899c'], steppe: ['#8c7a38', '#73632d'] }[BT.terrain] || ['#3d7a3a', '#2f6a3c'];
    $('#view').style.background = `linear-gradient(#181425 0%, ${a} 46%, ${c} 54%, #181425 100%)`; // pionowy ekran: pas nad i pod polem w kolorach terenu zamiast czerni
  }
  blit(pc, BT.bg, -SIDE, -TOP);
  if (b.walls?.moat) for (let y = 0; y < ROWS; y++) if (isMoat(b, b.walls.x - 1, y)) { const v = vis(b.walls.x - 1, y); blit(pc, hexMark('dblue', true, RES), v.x * T, v.y * T - 2); } // fosa
  if (BT.deploy) { // obszar taktyki i zaznaczony oddział
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (BT.deploy.tz.ok(x, y)) { const v = vis(x, y); blit(pc, hexMark('green', false, RES), v.x * T, v.y * T - 2); }
    if (BT.deploy.sel) { const v = vis(BT.deploy.sel.x, BT.deploy.sel.y); blit(pc, hexMark('yellow', true, RES), v.x * T, v.y * T - 2); }
  } else if (s && !BT.anim && s.side === BT.hs && !BT.auto) { // zasięg tylko w turze gracza
    const R = reach(b, s), mk = hexMark('yellow', false, RES), at = (img, x, y) => { const v = vis(x, y); blit(pc, img, v.x * T, v.y * T - 2); };
    for (const k of R.keys()) { const [x, y] = k.split(',').map(Number); if (x !== s.x || y !== s.y) at(mk, x, y); }
    for (const e of alive(b, 1 - s.side)) {
      const hit = canShoot(b, s) || attackSpots(b, s, e, R).length > 0;
      if (hit) for (const [cx, cy] of cellsOf(e)) at(hexMark('red', true, RES), cx, cy);
    }
    const foe = BT.hover && !BT.targeting && stackAt(b, BT.hover.x, BT.hover.y);
    if (foe && foe.side !== s.side) { // kursor na wrogu: dokąd sam dojdzie i skąd padnie twój cios
      for (const k of reach(b, foe).keys()) { const [x, y] = k.split(',').map(Number); at(hexMark('red', false, RES), x, y); }
      const from = !canShoot(b, s) && BT.mouse && strikeFrom(b, s, foe, R, BT.mouse);
      if (from) for (const [cx, cy] of cellsOf(s, from.x, from.y)) at(hexMark('green', true, RES), cx, cy);
    }
  }
  if (BT.targeting && s) { const sp = SPELLN[BT.targeting]; for (const q of alive(b)) if ((sp.target === 'any' || (sp.target === 'enemy') === (q.side !== s.side)) && !(q.side !== s.side && q.u.sp.immune)) { const v = vis(q.x, q.y); blit(pc, hexMark('cyan', true, RES), v.x * T, v.y * T - 2); } }
  if (BT.hover && !BT.anim) { const v = vis(BT.hover.x, BT.hover.y); blit(pc, hexMark('white', false, RES), v.x * T, v.y * T - 2); }
  for (const k of b.obst) { const [x, y] = k.split(',').map(Number), v = vis(x, y); blit(pc, shadowSprite(RES), v.x * T + 3, v.y * T + 22); blit(pc, obstacleSprite(({ forest: [4, 4, 0], sand: [0, 2, 0], snow: [0, 4, 0], steppe: [0, 4, 0], road: [1, 3, 2], rocky: [0, 0, 4], town: [1, 3, 2], water: [5, 6, 5] }[BT.terrain] || [0, 1, 2, 3, 4])[(x * 7 + y * 3) % ({ forest: 3, sand: 3, road: 3, rocky: 3, town: 3 }[BT.terrain] || 5)], RES), v.x * T - 1, v.y * T - 1); }
  if (b.walls) for (const w of b.walls.segs) {
    const st = w.hp <= 0 ? 2 : w.gate ? 'gate' : w.hp < w.max / 2 ? 1 : 0;
    const v = vis(b.walls.x, w.y);
    blit(pc, wallSprite(b.walls.style, st, RES), v.x * T - 1, v.y * T - 1);
    if (BT.flashWall === w.y) blit(pc, hexMark('white', true, RES), v.x * T, v.y * T - 2);
  }
  for (const st of b.stacks) if (st.count === 0 && !BT.dying?.has(st.id)) { const v = vis(st.x, st.y); unitAt(corpseSprite(st.u, st.side === 1, US), v.x * T, v.y * T); } // polegli
  const order = b.stacks.filter(q => q.count > 0 || BT.dying?.has(q.id)).sort((p, q) => BT.pos[p.id].y - BT.pos[q.id].y);
  const now = performance.now(), bob = Math.round(Math.sin(now / 180) * RES) / RES;
  for (const st of order) {
    const p = BT.pos[st.id], x = Math.round(p.x * T * RES) / RES, y = Math.round(p.y * T * RES) / RES, fl = st.side === 1, P = BT.pose[st.id] || {};
    // podstawka w kolorze strony: od razu widać, kto jest czyj
    if (st.count) {
      blit(pc, shadowSprite(RES), x + 3, y + 24);
      pc.beginPath(); pc.ellipse(x + 16, y + 27.5, st.u.sp.big ? 26 : 14, 4.5, 0, 0, 7);
      pc.fillStyle = fl ? '#a2263355' : '#124e8955'; pc.fill();
      pc.lineWidth = st === s ? 2 : 1.5; pc.strokeStyle = st === s ? PAL.yellow : fl ? PAL.red : PAL.cyan; pc.stroke();
    }
    const shake = now - (BT.hits[st.id] || 0) < 160 ? 2 : 0, face = P.face ?? fl;
    const img = shake ? hitSprite(st.u, face, US) : unitSprite(st.u, face, US), jx = (shake && (now >> 5) % 2 ? 1 : -1) * shake / 2;
    // oddech w spoczynku: ugięcie o jeden piksel sprite'a, każdy oddział we własnym rytmie; trafiony kuli się i odchyla
    const sy = (P.sy ?? 1) * (1 + Math.round(Math.sin(now / 520 + st.id * 1.7)) / 40) * (shake ? 0.92 : 1), rot = (P.rot || 0) + (shake ? (BT.hitDir[st.id] || 0) * 0.08 : 0);
    pc.save(); if (P.alpha != null) pc.globalAlpha = P.alpha;
    const ax = x + 16, ay = y + 27.5; pc.translate(ax, ay); pc.rotate(rot); pc.scale(2 - sy, sy); pc.translate(-ax, -ay);
    unitAt(img, x + jx, y + (st === s && !BT.anim ? bob : 0)); // pojazdy (2 pola) w tej skali mają już szerokość dwóch heksów
    pc.restore();
  }
  if (s || Object.keys(BT.hits).length) dirty = true;
  drawSpellFx(performance.now());
  if (BT.shot) { const sp = projectileSprite(BT.shot.uid, RES), w = sp.width / sp.S, h = sp.height / sp.S; blit(pc, sp, BT.shot.x * T + 16 - w * 0.75, BT.shot.y * T + 8 - h * 0.75, 1.5); if (Math.random() < 0.6) BT.parts.push({ x: BT.shot.x * T + 16, y: BT.shot.y * T + 8, vx: 0, vy: 0, c: PAL.lgray, t: 12 }); }
  for (let i = BT.parts.length - 1; i >= 0; i--) {
    const q = BT.parts[i]; q.x += q.vx; q.y += q.vy; q.vy += 0.08; q.t--;
    if (q.t <= 0) { BT.parts.splice(i, 1); continue; }
    pc.fillStyle = q.c; const z = q.t > 10 ? 1.5 : 1; pc.fillRect(Math.round(q.x * RES) / RES, Math.round(q.y * RES) / RES, z, z);
  }
  if (BT.parts.length) dirty = true;
  if (BT.flash) { const k = Math.min(1, (performance.now() - BT.flash.t0) / 450); pc.fillStyle = (BT.flash.color === 'yellow' ? '#fee761' : '#e43b44') + Math.round(60 * (1 - k)).toString(16).padStart(2, '0'); pc.fillRect(-SIDE, -TOP, V.lw, V.lh); dirty = true; }
  // warstwa tekstu: liczebność i paski życia (min. 14 px CSS, żeby dało się czytać na telefonie)
  beginFx();
  const ns = Math.max(11, Math.min(14, minPx(19))); // na telefonie liczba nie zakrywa jednostki
  for (const st of order) {
    if (!st.count) continue;
    const p = BT.pos[st.id], x = p.x * T, y = p.y * T, frac = ((st.count - 1) * st.u.hp + st.hpTop) / (st.start * st.u.hp);
    fc.fillStyle = '#181425'; fc.fillRect(x + 2, y + T - 3.5, T - 4, 3.5);
    fc.fillStyle = frac > 0.5 ? PAL.green : frac > 0.25 ? PAL.amber : PAL.red; fc.fillRect(x + 2.5, y + T - 3, (T - 5) * Math.min(1, frac), 2.5);
    text(String(st.count), x + (st.side ? ns * 0.9 : T - ns * 0.9), y + T - 3.5 - ns * 0.55, { size: ns, color: '#fff', box: st.side === 0 ? '#124e89' : '#a22633', bold: true });
    if (st.stun) text('zzz', x + T / 2, y - 12, { size: ns * 0.8, color: PAL.amber, bold: true });
  }
  // podpis oddziału pod kursorem + przewidywane obrażenia (jak w Heroes)
  const hv = BT.hover && !BT.anim && stackAt(b, BT.hover.x, BT.hover.y);
  if (hv) {
    const p = BT.pos[hv.id], ts = Math.max(9, minPx(14)), x = Math.max(60 - SIDE, Math.min(V.lw - SIDE - 60, p.x * T + 16)), y = Math.max(-TOP + ts * 1.9, p.y * T - 20);
    let line2 = '';
    const dead = (t, dmg) => Math.min(t.count, Math.floor((dmg + t.u.hp - t.hpTop) / t.u.hp));
    if (s && hv.side !== s.side && humanTurn()) {
      const cast = BT.targeting && SPELL_DMG[BT.targeting], ranged = canShoot(b, s), dmg = cast ? cast(spellPower(b.sides[BT.hs])) : calcDmg(b, s, hv, ranged, true), kills = dead(hv, dmg);
      if (cast) line2 = hv.u.sp.immune ? 'Odporny na czary' : `${SPELLN[BT.targeting].name}: ${dmg} obrażeń, zabije ${kills}`;
      else if (!BT.targeting) {
        line2 = `${ranged ? 'Strzał' : 'Atak'}: ~${dmg} obrażeń, zabije ~${kills}`;
        if (!ranged && !attackSpots(b, s, hv).length) line2 += ' (za daleko)';
        else if (!ranged && kills < hv.count && !s.u.sp.noRetal && (!hv.retal || hv.u.sp.unlimRetal)) line2 += ` · odwet zabije ~${dead(s, calcDmg(b, { ...hv, count: hv.count - kills }, s, false, true))}`; // jak w Heroes: ocal kontrę na później
        else if (!ranged) line2 += ' · bez odwetu';
      }
    }
    text(`${hv.u.name} ×${hv.count}`, x, y, { size: ts, color: hv.side === BT.hs ? '#9be8ff' : '#ffb0b0', box: '#181425ee', bold: true, fit: true });
    if (line2) text(line2, x, y + ts * 1.25, { size: ts * 0.9, color: PAL.yellow, box: '#181425ee', fit: true });
    text(BT.touch ? 'przytrzymaj: szczegóły' : 'prawy przycisk: szczegóły', x, y - ts * 1.15, { size: ts * 0.75, color: PAL.lgray, box: '#181425cc' });
  }
  if (b.walls) for (const w of b.walls.segs) if (w.hp > 0) { const v = vis(b.walls.x, w.y), x = v.x * T, y = v.y * T; fc.fillStyle = '#181425'; fc.fillRect(x + 3, y + 1, T - 6, 3.5); fc.fillStyle = PAL.lgray; fc.fillRect(x + 3.5, y + 1.5, (T - 7) * w.hp / w.max, 2.5); }
  if (BT.flash?.text) { const ts = Math.max(16, minPx(30)); text(BT.flash.text, (V.lw - 2 * SIDE) / 2, (V.lh - TOP) / 2 - 20, { size: ts, color: BT.flash.color === 'yellow' ? PAL.yellow : '#ffb0b0', box: '#181425dd', bold: true }); }
  drawFloats();
}

// ---------- start ----------
fx.addEventListener('contextmenu', e => e.preventDefault());
document.fonts?.ready.then(() => { dirty = true; });
// adresy: Wstecz zamyka okno, miasto i wreszcie grę (stan zostaje w sesji); w bitwie i w trakcie marszu nie działa
const GAME = ['mapa', 'miasto', 'krolestwo'], inGame = p => GAME.includes(p.split('/')[0]);
function show(path, prev) {
  const [a, b, c] = path.split('/');
  if (screen === 'battle') { say('Z bitwy nie ma wyjścia przyciskiem Wstecz. Jest „Uciekaj”.'); return false; }
  if (town) {
    if (a === 'miasto' && +b === town.t.id) return town.show(c);
    town.close(); if (busy) return at('mapa'); // miasto otwarte w trakcie marszu: najpierw marsz się kończy
    at(path);
  } else if (!$('#modal').hidden && G && !G.over && inGame(prev)) { // okno na mapie: Wstecz je zamyka, a pytania wymagające decyzji zostają
    $('#mbox').querySelector('[data-a="x"], [data-a="close"]')?.click();
    if (prev !== 'krolestwo' || !$('#modal').hidden) return false;
    at(path);
  }
  if (busy) return false;
  if (ED) { if (!confirm('Wyjść z edytora? Niezapisane zmiany mapy przepadną.')) return false; leaveMap(); }
  if (GAME.includes(a)) {
    if (!G && !loadGame(SES) && !loadGame(AUTO)) return menu();
    if (!$('#modal').hidden) return at('mapa'); // awans albo koniec gry ma pierwszeństwo
    const t = a === 'miasto' && G.towns.find(t => t.id === +b && t.owner === G.me);
    if (t) townScreen(t, c); else if (a === 'krolestwo') kingdom(); else at('mapa');
    return;
  }
  if (G && inGame(prev)) saveGame(SES);
  leaveMap();
  if (a === 'slawa') return fameScreen(); if (a === 'zapisy') return savesScreen(); if (a === 'gracze') { if (hot < 2) hot = 2; opp = Math.min(opp, 4 - hot); return playersScreen(); }
  if (a === 'kampania') { if (CAMPAIGN[b - 1] && b - 1 <= campDone()) { chosenLid = 0; missionBriefing(b - 1); } else campaignScreen(); }
  else if (a === 'odprawa') { if (FACTIONS.some(f => f.id === b) && b !== chosen) { chosen = b; chosenLid = 0; } briefing(); }
  else if (a === 'edytor') editorMenu(); else if (a === 'balans') balanceScreen(); else menu();
}
const router = createRouter(window, show);
export function at(path) { router.at(path); }
// odświeżenie albo zamknięcie karty: zapis tylko wtedy, gdy nic się nie dzieje (w bitwie zostaje poprzedni)
addEventListener('pagehide', () => { if (G && !ED && inGame(router.path) && screen === 'map' && (!busy || town)) saveGame(SES); });
layout(); requestAnimationFrame(frame); router.start();
window.HzD = { get G() { return G; }, get BT() { return BT; }, battle: battleHook, edTap: (x, y) => { edTap(x, y); renderHud(); } }; // do debugowania w konsoli

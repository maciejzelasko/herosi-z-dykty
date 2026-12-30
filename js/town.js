// Ekran miasta: panorama, ratusz (budowa), zamek (werbunek), tawerna, bazar. Stan gry żyje w main.js.
import { mulberry } from './battle.js';
import { BUILDINGS, ECON, FMAP, MACHINES, MARKET, PAL, RES as RESOURCES, UNITS, UPG, buildingDesc, buildingName, pick, resText, specText, unitCost, unitRes } from './data.js';
import { dwellingSprite, guildSprite, marketSprite, smithSprite, specialSprite, townView, unitSprite } from './gfx.js';
import { $, G, at, bindSlots, closeModal, esc, iconHTML, leaderCards, modal, rankingHTML, redraw, renderHud, renderPanel, say, sceneCache, sel, setSel, resetSlots, slotsHTML, tune } from './main.js';
import { MAXH, build, buildCost, buyMissing, canBuild, heroInTown, income, missingReq, missingRes, passable, recruit, reveal, spawnHero, thingAt, topUp, upgCost, upgradeStack, weeklyGrowth } from './map.js';
import { sfx } from './sfx.js';

export let inTown = null; // frakcja otwartego miasta: gra jej motyw
export let town = null; // otwarte miasto: { t, show(widok z adresu), close() }
const TVIEW = { zamek: 'castle', ratusz: 'hall' }, viewOf = v => TVIEW[v] || (BUILDINGS.some(b => b.id === v) ? v : 'main');
export function townScreen(t, v) {
  return new Promise(resolve => {
    let view = viewOf(v), shown = '', note = ''; inTown = t.fid; tune();
    town = { t, show: v => { view = viewOf(v); note = view === 'main' ? '' : title(view); draw(); }, close: () => onAct('close') };
    const p = G.players[t.owner], f = FMAP[t.fid], color = G.players[t.owner].color;
    const B = id => BUILDINGS.find(b => b.id === id);
    const title = id => id === 'hall' ? 'Ratusz: budowanie' : id === 'castle' ? 'Zamek: kupno jednostek' : buildingName(f, B(id));
    const thumb = id => { const k = 'th' + f.id + id + color; if (!sceneCache.has(k)) { const b = B(id); sceneCache.set(k, (b.tier ? dwellingSprite(f, b.tier) : b.upgOf ? dwellingSprite(f, +b.upgOf[1], 1, true) : id.startsWith('guild') ? guildSprite(f, +id[5]) : id === 'market' ? marketSprite() : id === 'smith' ? smithSprite() : specialSprite(f, id, color)).toDataURL()); } return sceneCache.get(k); };
    const status = b => t.built[b.id] ? ['✔ zbudowano', 'good'] : missingReq(t, b).length ? ['Wymaga: ' + missingReq(t, b).map(r => buildingName(f, B(r))).join(', '), 'bad'] : t.builtToday ? ['Dziś już budowano', 'bad'] : p.gold < buildCost(G, b) ? ['Za mało złota', 'bad'] : missingRes(p, b.res).length ? ['Brak: ' + missingRes(p, b.res).join(', '), 'bad'] : ['Można budować', 'good'];
    const costTxt = b => `${buildCost(G, b)} zł ${resText(b.res)}`;
    const topBtn = b => { const c = topUp(G, t, b); return c ? `<button data-a="top:${b.id}">Dokup za ${c} zł i buduj</button>` : ''; };
    // najpierw to, co można postawić dziś, potem czego brakuje, na końcu gotowe
    const rank = b => t.built[b.id] ? 3 : missingReq(t, b).length ? 2 : canBuild(G, t, b) ? 0 : 1;
    const buildCard = b => { const [st, cls] = status(b); return `<div class="bcard ${t.built[b.id] ? 'done' : ''}" data-a="v:${b.id}"><img src="${thumb(b.id)}" alt=""><b>${esc(buildingName(f, b))}</b><span class="muted">${costTxt(b)}</span>${canBuild(G, t, b) ? `<button class="main" data-a="b:${b.id}">Buduj</button>` : `<span class="${cls}">${esc(st)}</span>${topBtn(b)}`}</div>`; };
    const maxBuy = u => Math.min(t.pool[u.base || u.id] || 0, Math.floor(p.gold / unitCost(u)), ...Object.entries(unitRes(u)).map(([k, c]) => Math.floor((p.res[k] || 0) / c)));
    // suwak z liczbą i przycisk kupna
    const buyBox = u => { const c = unitCost(u), n = t.pool[u.base || u.id] || 0, m = maxBuy(u); return `<div class="buy"><span class="muted">${c} zł ${resText(unitRes(u))} · dostępnych <b>${n}</b> · +${weeklyGrowth(t, u)}/tydz.</span>
      ${m ? `<input type="range" min="1" max="${m}" value="${m}" data-c="${c}" aria-label="Ile kupić: ${esc(u.name)}"><button class="main" data-a="buyu:${u.id}">Kup ${m} za ${m * c} zł</button>` : `<span class="bad">${n ? 'Nie stać cię' : 'Wykupione, nowi w poniedziałek'}</span>`}</div>`; };
    const stats = u => { const s = unitStatsLite(u); return `Atak ${s.att} · Obrona ${s.def} · Obrażenia ${u.min}–${u.max} · Życie ${s.hp} · Szybkość ${s.spd}${u.shots ? ' · strzela' : ''}<br><i>${esc(specText(u))}</i>`; };
    const recruitRow = u => `<div class="li">${iconHTML(unitSprite(u, false, 2), 64)}<div class="grow"><b>${esc(u.name)}</b><div class="unitinfo">${stats(u)}<br>${esc(u.desc)}</div></div>${buyBox(u)}</div>`;
    // zamek: wszystkie jednostki miasta obok siebie; po modernizacji siedliska od razu wersja 2.0
    const unitTile = (base, i) => { const d = B('d' + (i + 1)), has = t.built[d.id], u = t.built['u' + (i + 1)] ? UNITS[UPG[base.id]] : base; return `<div class="ucard ${has ? '' : 'none'}">${iconHTML(unitSprite(u, false, 3), 84)}<b>${esc(u.name)}</b><div class="unitinfo">${stats(u)}</div>
      ${has ? buyBox(u) : `<span class="bad">Najpierw zbuduj: ${esc(buildingName(f, d))}</span><button data-a="v:hall">Do ratusza</button>`}</div>`; };
    const RUMORS = ['W Barze Mlecznym mówią, że kopalnie Orlentu da się przejąć bez przetargu.', 'Podobno Komornik krąży po lasach i zajmuje nawet grzyby.', 'Kelnerka szepcze: „Bóbr Budowlaniec przegryzł już trzy mury obronne”.', 'Ktoś przy stoliku twierdzi, że gołębie pracują dla obcego wywiadu.', 'Pierogi dziś ruskie. Polityka też trochę.'];
    const sub = () => {
      if (view === 'main') return `<p class="muted"><b>Zamek</b> przy bramie: kupno jednostek. <b>Ratusz</b>: budowanie. Inne budynki i puste place też można stuknąć.</p>`;
      if (view === 'hall') return `<h3>Ratusz — budowa <span class="muted" style="font-size:16px">(jedna dziennie)</span></h3><div class="bgrid">${[...BUILDINGS].sort((a, b) => rank(a) - rank(b)).map(buildCard).join('')}</div>`;
      if (view === 'castle') { const all = f.units.map((u, i) => t.built['d' + (i + 1)] && maxBuy(t.built['u' + (i + 1)] ? UNITS[UPG[u.id]] : u)).some(Boolean), h = heroInTown(G, t);
        return `<div class="row"><h3 class="grow">Zamek: werbunek</h3><span class="muted">Trafią do: ${h?.owner === t.owner ? esc(h.name) : 'garnizonu'}</span><button data-a="all" ${all ? '' : 'disabled'}>Kup wszystko</button></div><div class="ugrid">${f.units.map(unitTile).join('')}</div>`; }
      const b = B(view), [st, cls] = status(b), tier = b.tier;
      let html = `<div class="row"><img class="bimg" src="${thumb(b.id)}" alt=""><div class="grow"><h3>${esc(buildingName(f, b))}</h3><div class="unitinfo">${esc(buildingDesc(f, b))}</div>
        ${t.built[b.id] ? '' : `<p><span class="${cls}">${esc(st)}</span> · koszt ${costTxt(b)}</p><button class="main" data-a="b:${b.id}" ${canBuild(G, t, b) ? '' : 'disabled'}>Buduj</button> ${topBtn(b)}`}</div></div>`;
      if (tier && t.built[b.id]) {
        const base = f.units[tier - 1], ub = B('u' + tier), [ust, ucls] = status(ub);
        html += recruitRow(base);
        if (t.built['u' + tier]) {
          html += recruitRow(UNITS[UPG[base.id]]);
          const h = heroInTown(G, t), arms = [['Bohater', h && h.owner === t.owner ? h.army : null], ['Garnizon', t.garrison]].filter(([, a]) => a);
          const ups = arms.flatMap(([who, a]) => a.map((st, i) => st.uid === base.id ? `<button data-a="up:${who === 'Bohater' ? 'h' : 'g'}:${i}" ${p.gold >= upgCost(st.uid) ? '' : 'disabled'}>Ulepsz ${st.count} (${who.toLowerCase()}) — ${upgCost(st.uid)} zł/szt.</button>` : '')).join('');
          if (ups) html += `<div class="row">${ups}</div>`;
        } else html += `<div class="li"><img src="${thumb(ub.id)}" width="64" height="56" alt=""><div class="grow"><b>${esc(buildingName(f, ub))}</b><div class="unitinfo">${esc(buildingDesc(f, ub))}</div><span class="${ucls}">${esc(ust)}</span> · ${costTxt(ub)}</div><button class="main" data-a="b:${ub.id}" ${canBuild(G, t, ub) ? '' : 'disabled'}>Modernizuj</button></div>`;
      }
      if (b.id === 'smith' && t.built.smith) { const h = heroInTown(G, t); html += h && h.owner === t.owner ? `<h3>Machiny dla: ${esc(h.name)}</h3><div class="list">${Object.entries(MACHINES).map(([k, m]) => `<div class="li"><b>${esc(m.name)}</b><span class="unitinfo grow">${esc(m.desc)}</span>${h.machines?.[k] ? '<span class="good">✔ ma</span>' : `<button data-a="mach:${k}" ${p.gold >= m.cost ? '' : 'disabled'}>Kup (${m.cost} zł)</button>`}</div>`).join('')}</div>` : '<p class="muted">Machiny kupuje bohater stojący w mieście.</p>'; }
      if (b.id === 'market' && t.built.market) html += `<h3>Handel</h3><div class="list">${RESOURCES.map(r => `<div class="li"><b>${r.icon} ${r.name}</b><span class="muted grow">masz ${p.res[r.id] || 0} · sprzedaż ${MARKET[r.id][0]} zł · kupno ${MARKET[r.id][1]} zł</span>
        <button data-a="sell:${r.id}:1" ${(p.res[r.id] || 0) >= 1 ? '' : 'disabled'}>Sprzedaj 1</button><button data-a="sell:${r.id}:5" ${(p.res[r.id] || 0) >= 5 ? '' : 'disabled'}>×5</button>
        <button data-a="buy:${r.id}:1" ${p.gold >= MARKET[r.id][1] ? '' : 'disabled'}>Kup 1</button><button data-a="buy:${r.id}:5" ${p.gold >= 5 * MARKET[r.id][1] ? '' : 'disabled'}>×5</button></div>`).join('')}</div>`;
      if (b.id === 'tavern' && t.built.tavern) {
        const h = heroInTown(G, t), mine = G.heroes.filter(x => x.owner === t.owner), busyL = new Set(mine.filter(x => x.fid === f.id).map(x => x.lid || 0));
        html += `<p class="quote">${esc(RUMORS[(G.day + t.id) % RUMORS.length])}</p>` + rankingHTML() + (h && !gateSpot(t) ? '<span class="muted">Brama zablokowana — wyprowadź bohatera, żeby najmować kolejnych.</span>'
          : mine.length >= MAXH ? `<span class="muted">Masz już ${MAXH} bohaterów. Więcej się nie zmieści w budżecie partii.</span>`
          : `<p>Najmij bohatera (${ECON.heroCost} zł, przychodzi z małym oddziałem). Bohaterów: ${mine.length}/${MAXH}.</p><div class="grid lgrid">${leaderCards(f, -1, 'hire', i => p.gold < ECON.heroCost || busyL.has(i))}</div>`);
      }
      return html;
    };
    resetSlots();
    const rows = () => { const h = heroInTown(G, t); return [{ label: 'Garnizon', army: t.garrison, min: 0 }, ...(h ? [{ label: h.name, army: h.army, min: 1 }] : [])]; };
    const draw = () => {
      at(`miasto/${t.id}` + (view === 'main' ? '' : '/' + (Object.keys(TVIEW).find(k => TVIEW[k] === view) || view)));
      const full = view === 'hall' || view === 'castle', top = view === shown ? $('#mbox').scrollTop : 0; shown = view; // ratusz i zamek zajmują cały ekran, bez panoramy
      modal(`<div class="townhead"><h2 style="color:${f.color};margin:0">${f.symbol} ${esc(t.name)}</h2><span>💰 <b>${p.gold}</b> zł · +${income(G, p)}/dzień${t.builtToday ? ' · dziś już budowano' : ''}</span><span class="sep"></span>${view === 'main' ? '' : '<button data-a="v:main">◀ Miasto</button>'}${view === 'castle' ? '' : '<button data-a="v:castle">Zamek</button>'}${view === 'hall' ? '' : '<button data-a="v:hall">Ratusz</button>'}<button class="main" data-a="close">Wyjdź</button></div>
        <div class="tview"><canvas id="tv" ${full ? 'hidden' : ''}></canvas><div id="tvbar">${esc(note || 'Witamy w ' + t.name + '!')}</div></div>
        <div class="tsub">${sub()}</div>
        ${slotsHTML(rows())}`, onAct);
      $('#mbox').scrollTop = top; // po zakupie lista zostaje w miejscu
      $('#mbox').querySelectorAll('.buy input').forEach(q => { q.oninput = () => { q.nextElementSibling.textContent = `Kup ${q.value} za ${q.value * q.dataset.c} zł`; }; });
      bindSlots(rows(), () => { renderPanel(); draw(); });
      if (full) return;
      const tv = townView(f, t, color), cv = $('#tv');
      cv.width = tv.canvas.width; cv.height = tv.canvas.height; const cx = cv.getContext('2d'); cx.imageSmoothingEnabled = false; cx.scale(cv.width / tv.W, cv.height / tv.H);
      const selR = view !== 'main' && tv.regions.find(r => r.id === view);
      townLife(cv, cx, tv, selR, f);
      const hitAt = e => { const rc = cv.getBoundingClientRect(), x = (e.clientX - rc.left) * tv.W / rc.width, y = (e.clientY - rc.top) * tv.H / rc.height; return tv.regions.find(r => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h); };
      cv.onclick = e => { const r = hitAt(e); if (!r) return; view = r.id; note = title(r.id) + (r.built === false ? ' — plac budowy' : ''); draw(); };
      cv.onmousemove = e => { const r = hitAt(e); $('#tvbar').textContent = r ? title(r.id) + (r.built === false ? ' (do zbudowania)' : '') : note || t.name; cv.style.cursor = r ? 'pointer' : 'default'; };
    };
    const onAct = (a, el) => {
      const [k, id] = a.split(':');
      const hire = (u, n) => { const got = recruit(G, t, u.id, n); if (got) { note = `Kupiono: ${got} × ${u.name}.`; say(note); } else note = 'Brak miejsca: bohater i garnizon mają już po 7 oddziałów.'; };
      if (k === 'buyu') hire(UNITS[id], +el.previousElementSibling.value);
      if (k === 'all') for (const [i, u] of [...f.units.entries()].reverse()) { const q = t.built['u' + (i + 1)] ? UNITS[UPG[u.id]] : u; if (t.built['d' + (i + 1)] && maxBuy(q)) hire(q, 9999); } // najpierw najsilniejsi
      if (k === 'v') { view = id; note = id === 'main' ? '' : title(id); }
      if ((k === 'b' || (k === 'top' && buyMissing(G, t, B(id)))) && build(G, t, B(id))) { sfx('build'); note = buildingName(f, B(id)) + ': ' + pick(['budowa zakończona przed terminem. Podejrzane.', 'przecięto wstęgę nożyczkami z dotacji.', 'gotowe! Wykonawca już wysłał fakturę korygującą.']); say(note); if (view === 'hall') view = 'main'; } // nowy budynek od razu widać w panoramie
      if (k === 'mach') { const h = heroInTown(G, t), m = MACHINES[id]; if (h && m && p.gold >= m.cost && !h.machines?.[id]) { p.gold -= m.cost; (h.machines ||= {})[id] = true; sfx('build'); } }
      if (k === 'sell' || k === 'buy') { const n = +a.split(':')[2], [sp, bp] = MARKET[id]; if (k === 'sell' && p.res[id] >= n) { p.res[id] -= n; p.gold += n * sp; } if (k === 'buy' && p.gold >= n * bp) { p.gold -= n * bp; p.res[id] += n; } }
      if (k === 'up') { const h = heroInTown(G, t), arm = id === 'h' ? h?.army : t.garrison; if (arm) upgradeStack(G, t, arm, +a.split(':')[2]); }
      const spot = heroInTown(G, t) ? gateSpot(t) : [t.x, t.y]; // miasto zajęte: nowy bohater staje przed bramą
      if (k === 'hire' && spot && G.players[G.me].gold >= ECON.heroCost && G.heroes.filter(x => x.owner === G.me).length < MAXH) { G.players[G.me].gold -= ECON.heroCost; setSel(spawnHero(G, G.players[G.me], { ...t, x: spot[0], y: spot[1] }, [{ uid: f.units[0].id, count: 10 }], +id, f.id)); reveal(G); say(`${sel.name} wraca do gry. „Nie ma ludzi niezastąpionych, są tylko nieprzepłaceni.”`); }
      if (k === 'close') { town = inTown = null; tune(); closeModal(); at('mapa'); renderHud(); renderPanel(); redraw(); resolve(); return; }
      renderHud(); renderPanel(); draw();
    };
    draw();
  });
}
// ożywiony widok miasta: płynące chmury, ptaki, przechodnie na głównej ulicy; pętla gaśnie po zamknięciu okna
function townLife(cv, cx, tv, selR, f) {
  cv._life = { tv, selR }; if (cv._loop) return; cv._loop = true;
  const rnd = mulberry(7), cols = [PAL.red, PAL.blue, PAL.green2, PAL.amber, PAL.purple, PAL.lgray, PAL.orange], walkers = [...Array(7)].map((_, i) => ({ t: rnd(), v: (0.02 + rnd() * 0.03) * (i % 2 ? 1 : -1), c: cols[i % cols.length], off: (rnd() - 0.5) * 18 }));
  const bez = (P, t) => { const u = 1 - t; return [0, 1].map(j => u * u * u * P[0][j] + 3 * u * u * t * P[1][j] + 3 * u * t * t * P[2][j] + t * t * t * P[3][j]); };
  let last = performance.now();
  const tick = now => {
    if (!cv.isConnected) { cv._loop = false; return; }
    const { tv, selR } = cv._life, dt = Math.min(0.1, (now - last) / 1000); last = now;
    cx.drawImage(tv.canvas, 0, 0, tv.W, tv.H);
    cx.globalAlpha = 0.55; cx.fillStyle = tv.sky || '#ffffff'; // chmury w kolorze nieba frakcji dryfują nad panoramą
    for (let i = 0; i < 4; i++) { const X = ((now / 1000 * (4 + i * 2) + i * 157) % (tv.W + 120)) - 60, Y = 14 + i * 17; for (let k = 0; k < 4; k++) { cx.beginPath(); cx.ellipse(X + k * 8, Y + (k % 2) * 2, 8 + (k % 3) * 2, 4, 0, 0, 7); cx.fill(); } }
    cx.globalAlpha = 1; cx.fillStyle = PAL.black; // ptaki
    for (let i = 0; i < 3; i++) { const X = ((now / 1000 * (18 + i * 5) + i * 211) % (tv.W + 40)) - 20, Y = 30 + i * 12 + Math.sin(now / 700 + i) * 4, w = Math.sin(now / 120 + i) > 0 ? 1 : 0; cx.fillRect(X - 2, Y - w, 2, 1); cx.fillRect(X, Y, 1, 1); cx.fillRect(X + 1, Y - w, 2, 1); }
    for (const p of walkers) { // przechodnie: głowa, tułów, nogi na zmianę
      p.t += p.v * dt; if (p.t > 1 || p.t < 0) { p.v = -p.v; p.t = Math.max(0, Math.min(1, p.t)); }
      const [X0, Y0] = bez(tv.street, p.t), s = Math.round((0.6 + p.t * 0.6) * 2) / 2, X = Math.round(X0 + p.off * s), Y = Math.round(Y0), st = Math.floor(now / 160 + p.off) % 2;
      cx.fillStyle = '#18142555'; cx.fillRect(X - 2 * s, Y, 5 * s, 1);
      cx.fillStyle = PAL.navy; cx.fillRect(X - s + (st ? 0 : s), Y - 3 * s, s, 3 * s); cx.fillRect(X + (st ? s : 0), Y - 3 * s, s, 3 * s);
      cx.fillStyle = p.c; cx.fillRect(X - s, Y - 7 * s, 3 * s, 4 * s); cx.fillStyle = PAL.skin; cx.fillRect(X - 0.5 * s, Y - 9.5 * s, 2 * s, 2.5 * s);
    }
    if (selR) { cx.strokeStyle = PAL.yellow; cx.lineWidth = 1; cx.strokeRect(selR.x + 0.5, selR.y + 0.5, selR.w - 1, selR.h - 1); }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
function gateSpot(t) { for (const [dx, dy] of [[0, 1], [1, 1], [-1, 1], [1, 0], [-1, 0], [0, 2]]) { const x = t.x + dx, y = t.y + dy; if (passable(G, x, y) && !thingAt(G, x, y)) return [x, y]; } return null; }
function unitStatsLite(u) { const m = FMAP[u.fid].mods; return { hp: Math.round(u.hp * (m.hp || 1)), att: u.att + (m.att || 0), def: u.def + (m.def || 0), spd: u.spd + (m.spd || 0) }; }

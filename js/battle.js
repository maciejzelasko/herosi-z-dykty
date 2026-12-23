// Silnik bitwy taktycznej (bez DOM) + AI. Ten sam kod gra za człowieka, za komputer i w teście balansu.
import { FMAP, UNITS, ABIL, MSG, SPELLN, pick, fmt, unitCost } from './data.js';

export const COLS = 12, ROWS = 8;
export const AI = { wait: 0.3, threat: 0, exposure: 1.5 };
// Heksy jak w Heroes: rzędy przesunięte (nieparzyste o pół pola w prawo), 6 sąsiadów
const HD = [[[1, 0], [-1, 0], [-1, -1], [0, -1], [-1, 1], [0, 1]], [[1, 0], [-1, 0], [0, -1], [1, -1], [0, 1], [1, 1]]];
export const hexNb = (x, y) => HD[y & 1].map(([dx, dy]) => [x + dx, y + dy]);
const cube = (x, y) => [x - ((y - (y & 1)) >> 1), y];
export const hexDist = (ax, ay, bx, by) => { const [q1, r1] = cube(ax, ay), [q2, r2] = cube(bx, by), dq = q1 - q2, dr = r1 - r2; return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2; };

export function mulberry(seed) {
  let a = seed >>> 0;
  return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

// Statystyki jednostki po premiach frakcji
export function unitStats(uid) {
  const u = UNITS[uid], m = FMAP[u.fid].mods;
  return {
    ...u, cost: unitCost(u), hp: Math.max(1, Math.round(u.hp * (m.hp || 1))), att: u.att + (m.att || 0), def: u.def + (m.def || 0),
    spd: u.spd + (m.spd || 0), dmgMul: m.dmg || 1, rangedTaken: m.rangedTaken || 1, regen: m.regen || 0,
  };
}

const hpTotal = s => s.count > 0 ? (s.count - 1) * s.u.hp + s.hpTop : 0;
function setHp(s, total) {
  if (total <= 0) { s.count = 0; s.hpTop = 0; return; }
  s.count = Math.ceil(total / s.u.hp); s.hpTop = total - (s.count - 1) * s.u.hp;
}
export const stackValue = s => s.count * s.u.cost;
// przywódca strony (bohater nosi indeks lid) i parametry jego umiejętności (leader.p nadpisuje ABIL)
export const leaderOf = sd => { const f = FMAP[sd.fid]; return f.leaders?.[sd.hero?.lid || 0] || f.leader; };
const abilP = L => ({ ...ABIL[L.ability], ...L.p });
// duże jednostki (jak w Heroes): głowa na (x,y), ogon pole za nią (w stronę własnej krawędzi)
export const cellsOf = (s, x = s.x, y = s.y) => s.u.sp.big ? [[x, y], [x + (s.side ? 1 : -1), y]] : [[x, y]];
const dist = (a, b) => { let m = 99; for (const [ax, ay] of cellsOf(a)) for (const [bx, by] of cellsOf(b)) m = Math.min(m, hexDist(ax, ay, bx, by)); return m; };
export const stackDist = dist;

// sides: [{fid, hero:{name,att,def,level}|null, army:[{uid,count}], human, owner}]
export function createBattle({ sides, siege = null, seed = 1, obstacles = true, terrain = 'grass' }) {
  const b = {
    rand: mulberry(seed), round: 0, stacks: [], queue: [], waitq: [], active: null, over: false, winner: -1, ev: [],
    sides: sides.map(s => ({ ...s, used: false, premia: 0, badania: 0, okopy: 0, klatwa: 0, goldGain: 0, strike: false, mana: s.hero?.mana || 0, castRound: 0 })),
    walls: null, obst: new Set(), nextId: 1,
  };
  if (siege) {
    b.walls = { x: COLS - 4, style: siege.style, segs: [], tower: siege.tower || 0, towers: siege.towers || 1, moat: siege.moat || 0 };
    for (let y = 0; y < ROWS; y++) {
      const gate = y === 3 || y === 4, hp = Math.round(gate ? siege.hp * 0.6 : siege.hp);
      b.walls.segs.push({ y, hp, max: hp, gate });
    }
  } else if (obstacles) {
    const n = 2 + Math.floor(b.rand() * 4) + (terrain === 'forest' ? 3 : terrain === 'rocky' ? 2 : 0);
    for (let i = 0; i < n; i++) b.obst.add(`${3 + Math.floor(b.rand() * 6)},${Math.floor(b.rand() * ROWS)}`);
  }
  b.sides.forEach((sd, side) => {
    const army = sd.army.filter(a => a.count > 0);
    army.forEach((a, i) => {
      const y = Math.min(ROWS - 1, Math.round((i + 0.5) * ROWS / army.length - 0.5));
      const u = unitStats(a.uid); if (sd.hero?.spd) u.spd += sd.hero.spd; // artefakt: szybkość armii
      b.stacks.push({ id: b.nextId++, side, uid: a.uid, u, count: a.count, start: a.count, orig: a.count, hpTop: u.hp, x: side ? COLS - 1 - (u.sp.big ? 1 : 0) : (u.sp.big ? 1 : 0), y, retal: false, shots: u.shots, stun: 0, defending: false, waited: false });
    });
  });
  const tz = tacticsZone(b); if (tz) autoDeploy(b, tz.side, tz.cols);
  b.sides.forEach((sd, side) => { const f = new Set(b.stacks.filter(q => q.side === side).map(q => q.u.fid)); sd.morale = (sd.hero?.morale || 0) - Math.max(0, f.size - 1); sd.luck = sd.hero?.luck || 0; });
  checkOver(b);
  if (!b.over) { newRound(b); advance(b); }
  return b;
}

// Taktyka (jak w Heroes): strona z lepszą umiejętnością rozstawia oddziały w pierwszych kolumnach
export function tacticsZone(b) {
  const t = b.sides.map(sd => sd.hero?.skills?.taktyka || 0);
  if (t[0] === t[1]) return null;
  const side = t[0] > t[1] ? 0 : 1, cols = 1 + t[side];
  return { side, cols, ok: (x, y) => side === 0 ? x < cols && !isMoat(b, x, y) : x >= COLS - cols && !(b.walls && x <= b.walls.x) };
}
// komputer: piechota wychodzi do przodu, strzelcy zostają z tyłu
function autoDeploy(b, side, cols) {
  for (const s of b.stacks.filter(q => q.side === side && !q.u.shots)) {
    for (let k = cols - 1; k > 0; k--) { const x = side ? COLS - 1 - k : k; if (cellsOf(s, x, s.y).every(([cx, cy]) => tacticsZone(b).ok(cx, cy)) && fits(b, s, x, s.y)) { s.x = x; break; } }
  }
}
export function deploy(b, id, x, y) {
  const tz = tacticsZone(b), s = b.stacks.find(q => q.id === id);
  if (!tz || !s || s.side !== tz.side || !cellsOf(s, x, y).every(([cx, cy]) => cx >= 0 && cx < COLS && tz.ok(cx, cy))) return false;
  const o = stackAt(b, x, y);
  if (o && o !== s && !o.u.sp.big && !s.u.sp.big && o.side === s.side) { o.x = s.x; o.y = s.y; s.x = x; s.y = y; return true; } // zamiana miejscami
  if (!fits(b, s, x, y)) return false;
  s.x = x; s.y = y; return true;
}
// fosa: pole przed murem (poza bramą); oblegający muszą się w niej zatrzymać i dostają obrażenia
export const isMoat = (b, x, y) => !!(b.walls?.moat && x === b.walls.x - 1 && !b.walls.segs[y].gate);
function moatHurt(b, s) {
  if (s.side !== 0 || !inMoat(b, s) || s.count <= 0) return;
  const d = b.walls.moat, before = s.count; setHp(s, hpTotal(s) - d);
  b.ev.push({ t: 'msg', text: 'Fosa! Ktoś wpadł do szamba po remoncie.' }, { t: 'splash', target: s.id, dmg: d, kills: before - s.count });
  if (!s.count) b.ev.push({ t: 'death', id: s.id, text: fmt(pick(MSG.kill, b.rand), { u: s.u.name }) });
}
export const alive = (b, side) => b.stacks.filter(s => s.count > 0 && (side === undefined || s.side === side));
export const stackAt = (b, x, y) => b.stacks.find(s => s.count > 0 && s.y === y && (s.x === x || (s.u.sp.big && s.x + (s.side ? 1 : -1) === x)));
export const wallAt = (b, x, y) => b.walls && x === b.walls.x ? b.walls.segs[y] : null;

function blockedT(b, x, y, side) { // teren: krawędź, przeszkoda, mur
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return true;
  if (b.obst.has(`${x},${y}`)) return true;
  const w = wallAt(b, x, y);
  return !!(w && w.hp > 0 && !(w.gate && side === 1));
}
export function blocked(b, x, y, side) { return blockedT(b, x, y, side) || !!stackAt(b, x, y); }
// czy oddział (z ogonem) zmieści się z głową na (x,y)
export function fits(b, s, x, y) { return cellsOf(s, x, y).every(([cx, cy]) => { const o = stackAt(b, cx, cy); return (!o || o === s) && !blockedT(b, cx, cy, s.side); }); }
const inMoat = (b, s, x = s.x, y = s.y) => cellsOf(s, x, y).some(([cx, cy]) => cx >= 0 && cx < COLS && isMoat(b, cx, cy));

// BFS po polach osiągalnych w tej turze: Map "x,y" -> {d, px, py}
export function reach(b, s) {
  const res = new Map([[`${s.x},${s.y}`, { d: 0 }]]);
  if (s.u.sp.fly) { // lot: każde wolne pole w zasięgu, bez względu na przeszkody po drodze
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      const d = hexDist(x, y, s.x, s.y);
      if (d > 0 && d <= s.u.spd && fits(b, s, x, y)) res.set(`${x},${y}`, { d, px: s.x, py: s.y, fly: true });
    }
    return res;
  }
  let fr = [[s.x, s.y]];
  for (let d = 1; d <= s.u.spd && fr.length; d++) {
    const nf = [];
    for (const [x, y] of fr) for (const [nx, ny] of hexNb(x, y)) {
      const k = `${nx},${ny}`;
      if (res.has(k) || !fits(b, s, nx, ny)) continue;
      res.set(k, { d, px: x, py: y }); if (!(s.side === 0 && inMoat(b, s, nx, ny))) nf.push([nx, ny]); // z fosy nie idzie się dalej
    }
    fr = nf;
  }
  return res;
}
function pathTo(R, x, y) {
  const p = []; let k = `${x},${y}`, n = R.get(k);
  while (n && n.d > 0) { p.unshift({ x, y }); x = n.px; y = n.py; n = R.get(`${x},${y}`); }
  return p;
}

// pola (dla głowy), z których oddział sięgnie celu wręcz
export function attackSpots(b, s, t, R = reach(b, s)) {
  const out = [], tc = cellsOf(t);
  for (const [k, r] of R) { const [x, y] = k.split(',').map(Number); if (cellsOf(s, x, y).some(([cx, cy]) => tc.some(([tx, ty]) => hexDist(cx, cy, tx, ty) === 1))) out.push({ x, y, d: r.d }); }
  return out;
}
export const adjacentEnemy = (b, s) => alive(b, 1 - s.side).some(e => dist(e, s) === 1);
export const canShoot = (b, s) => s.shots > 0 && !adjacentEnemy(b, s);
function behindWall(b, a, t) {
  return b.walls && a.side === 0 && a.x < b.walls.x && t.x > b.walls.x && b.walls.segs.some(w => w.hp > 0);
}

export function calcDmg(b, a, t, ranged, avg = false) {
  const sa = b.sides[a.side], st = b.sides[t.side];
  const A = a.u.att + (sa.hero?.att || 0) - (a.atkDown || 0) - (sa.klatwa > 0 && !a.u.sp.immune ? sa.klatwaV : 0);
  let D = t.u.def + (st.hero?.def || 0) + (st.okopy > 0 ? st.okopyV : 0) + (t.defBuff || 0);
  if (a.u.sp.pierce) D = Math.round(D / 2);
  if (t.defending) D = Math.round(D * 1.3) + 1;
  let base;
  if (avg || a.bless) base = a.count * (a.bless ? a.u.max : (a.u.min + a.u.max) / 2);
  else { const n = Math.min(a.count, 10); let sum = 0; for (let i = 0; i < n; i++) sum += a.u.min + Math.floor(b.rand() * (a.u.max - a.u.min + 1)); base = sum * a.count / n; }
  let m = A >= D ? 1 + 0.05 * Math.min(A - D, 60) : Math.max(0.3, 1 - 0.025 * (D - A));
  m *= a.u.dmgMul;
  if (a.u.sp.charge && a.moved && !ranged) m *= 1 + 0.06 * a.moved;
  if (sa.premia > 0) m *= sa.premiaV;
  const sk = (sd, id) => sd.hero?.skills?.[id] || 0; // umiejętności bohaterów: łucznictwo / ofensywa / zbroja
  m *= (1 + 0.1 * sk(sa, ranged ? 'lucz' : 'ofens')) * (1 - 0.05 * sk(st, 'zbroja'));
  if (!avg) { const l = b.rand(), L = sa.luck || 0; b.luck = l < 0.1 + 0.04 * L ? 2 : l > 0.92 + 0.03 * L ? 0.5 : 1; m *= b.luck; } // szczęście / pech (artefakty przesuwają szanse)
  if (ranged) {
    if (st.badania > 0) return 0;
    m *= t.u.rangedTaken;
    if (dist(a, t) > 6) m *= 0.5;
    if (behindWall(b, a, t)) m *= 0.5;
  } else { if (a.u.shots > 0 && !a.u.sp.noMelee) m *= 0.5; if (t.shield) m *= 1 - t.shield; }
  return Math.max(1, Math.floor(base * m));
}

function hit(b, a, t, ranged, kind) {
  const dmg = calcDmg(b, a, t, ranged);
  const before = t.count;
  setHp(t, hpTotal(t) - dmg);
  b.ev.push({ t: kind, id: a.id, target: t.id, dmg, kills: before - t.count, ranged, luck: b.luck });
  if (dmg && b.luck !== 1) b.ev.push({ t: 'msg', text: b.luck > 1 ? `Szczęście! ${a.u.name} trafia podwójnie.` : `Pech! ${a.u.name} potyka się o krawężnik.` });
  if (dmg === 0) b.ev.push({ t: 'msg', text: 'Własne badania wykazały, że ten pocisk nie istnieje. Pudło!' });
  if (t.count === 0) b.ev.push({ t: 'death', id: t.id, text: fmt(pick(MSG.kill, b.rand), { u: t.u.name }) });
  const sp = a.u.sp;
  if (sp.drain && dmg && a.count > 0) { const max = a.start * a.u.hp, cur = hpTotal(a), h = Math.min(max - cur, Math.ceil(dmg / 2)); if (h > 0) { setHp(a, cur + h); b.ev.push({ t: 'heal', id: a.id, amount: h }); } }
  if (sp.loot && dmg) b.sides[a.side].goldGain += Math.round(dmg / 2);
  if (t.count > 0 && !t.u.sp.immune) {
    if (sp.stun && b.rand() < 0.25) { t.stun = Math.max(t.stun, 1); b.ev.push({ t: 'stunned', id: t.id, label: 'ogłuszony' }); }
    if (sp.weaken && (t.atkDown || 0) < 6) { t.atkDown = (t.atkDown || 0) + 3; b.ev.push({ t: 'debuff', id: t.id }); }
  }
  return dmg;
}
// oddział za celem (w linii od atakującego)
function behind(b, a, t) {
  const [aq, ar] = cube(a.x, a.y), [tq, tr] = cube(t.x, t.y), q2 = 2 * tq - aq, r2 = 2 * tr - ar; // ten sam kierunek w układzie sześciennym
  const q = stackAt(b, q2 + ((r2 - (r2 & 1)) >> 1), r2);
  return q && q.side !== a.side ? q : null;
}
function extraHits(b, a, t, ranged) {
  if (a.u.sp.line) { const q = behind(b, a, t); if (q) hit(b, a, q, ranged, ranged ? 'shoot' : 'attack'); }
  if (a.u.sp.splash && ranged) for (const q of alive(b, 1 - a.side)) if (q !== t && dist(q, t) === 1) hit(b, a, q, true, 'splash');
  if (a.u.sp.sweep && !ranged) for (const q of alive(b, 1 - a.side)) if (q !== t && dist(q, a) === 1) hit(b, a, q, false, 'attack');
}

function moveStack(b, s, x, y) {
  if (s.x === x && s.y === y) return;
  const R = reach(b, s), path = pathTo(R, x, y);
  if (!R.has(`${x},${y}`)) throw new Error('Pole poza zasięgiem');
  b.ev.push({ t: 'move', id: s.id, path, from: { x: s.x, y: s.y }, fly: !!s.u.sp.fly });
  s.moved = R.get(`${x},${y}`).d;
  s.x = x; s.y = y;
  moatHurt(b, s);
}

function hitWall(b, s, seg, ranged) {
  const w = b.walls.segs[seg];
  const base = s.count * (s.u.min + s.u.max) / 2 * s.u.dmgMul;
  const dmg = Math.max(1, Math.round(base * (s.u.sp.siege ? 2 : 0.25) * (ranged ? 1 : 1) * (FMAP[b.sides[1].fid].mods.rangedTaken || 1)));
  w.hp = Math.max(0, w.hp - dmg);
  b.ev.push({ t: 'wallhit', id: s.id, seg, dmg, ranged });
  if (w.hp === 0) b.ev.push({ t: 'msg', text: pick(MSG.wall, b.rand), wall: true });
}

function checkOver(b) {
  const a0 = alive(b, 0).length, a1 = alive(b, 1).length;
  if (a0 && a1 && b.round <= 60) return false;
  b.over = true;
  b.winner = !a1 && a0 ? 0 : !a0 && a1 ? 1 : (alive(b, 0).reduce((v, s) => v + stackValue(s), 0) > alive(b, 1).reduce((v, s) => v + stackValue(s), 0) ? 0 : 1);
  b.active = null;
  b.ev.push({ t: 'end', winner: b.winner });
  return true;
}

function newRound(b) {
  b.round++;
  for (const sd of b.sides) for (const k of ['premia', 'badania', 'okopy', 'klatwa']) if (sd[k] > 0) sd[k]--;
  const st = alive(b);
  for (const s of st) { s.retal = false; s.waited = false; s.moraleUsed = false; }
  b.queue = st.sort((p, q) => q.u.spd - p.u.spd || p.side - q.side || p.id - q.id);
  b.ev.push({ t: 'round', n: b.round });
  if (b.round > 1) b.sides.forEach((sd, side) => { // machiny wojenne bohaterów
    const M = sd.hero?.machines || {};
    if (M.wyrzutnia) { const t = alive(b, 1 - side).sort((p, q) => stackValue(q) - stackValue(p))[0]; if (t) { const d = Math.max(1, Math.round((10 + 4 * (sd.hero.att || 0)) * t.u.rangedTaken)), before = t.count; setHp(t, hpTotal(t) - d); b.ev.push({ t: 'msg', text: 'Wyrzutnia Jajek strzela!' }, { t: 'splash', target: t.id, dmg: d, kills: before - t.count }); if (!t.count) b.ev.push({ t: 'death', id: t.id, text: fmt(pick(MSG.kill, b.rand), { u: t.u.name }) }); } }
    if (M.namiot) { const t = alive(b, side).sort((p, q) => (q.start * q.u.hp - hpTotal(q)) - (p.start * p.u.hp - hpTotal(p)))[0]; if (t) { const max = t.start * t.u.hp, cur = hpTotal(t), h = Math.min(max - cur, 25 * (1 + (sd.hero.skills?.pomoc || 0))); if (h > 0) { setHp(t, cur + h); b.ev.push({ t: 'heal', id: t.id, amount: h }); } } }
  });
  if (b.walls && b.round > 1) { // oblężenie jak w Heroes: katapulta atakującego bohatera i baszta obrońcy
    const segs = b.walls.segs.filter(w => w.hp > 0);
    if (b.sides[0].hero && b.walls.towers > 1 && b.rand() < 0.25) { b.walls.towers--; b.ev.push({ t: 'msg', text: 'Koparka zrównała z ziemią basztę narożną!' }); }
    else if (b.sides[0].hero && segs.length) {
      const w = segs.sort((p, q) => (q.gate - p.gate) || p.hp - q.hp)[b.rand() < 0.6 ? 0 : Math.floor(b.rand() * segs.length)], d = Math.round(w.max * 0.35 * [1, 1.5, 2, 2.5][b.sides[0].hero.skills?.balist || 0]);
      w.hp = Math.max(0, w.hp - d); b.ev.push({ t: 'wallhit', seg: w.y, dmg: d, ranged: true }, { t: 'msg', text: w.hp ? 'Koparka dewelopera wali w mur!' : pick(MSG.wall, b.rand), wall: !w.hp });
    }
    for (let k = 0; k < b.walls.towers && b.walls.tower && segs.length; k++) { // główna baszta i narożne (słabsze)
      const tgt = alive(b, 0).sort((p, q) => stackValue(q) - stackValue(p))[0]; if (!tgt) break;
      const d = Math.max(1, Math.round(b.walls.tower * (k ? 0.5 : 1) * tgt.u.rangedTaken)), before = tgt.count;
      setHp(tgt, hpTotal(tgt) - d); b.ev.push({ t: 'msg', text: k ? 'Baszta narożna strzela!' : 'Baszta strzela!' }, { t: 'splash', target: tgt.id, dmg: d, kills: before - tgt.count });
      if (!tgt.count) b.ev.push({ t: 'death', id: tgt.id, text: fmt(pick(MSG.kill, b.rand), { u: tgt.u.name }) });
    }
  }
}

function advance(b) {
  for (let guard = 0; guard < 1000; guard++) {
    if (checkOver(b)) return;
    if (!b.queue.length && b.waitq.length) { b.queue = b.waitq.sort((p, q) => p.u.spd - q.u.spd || p.id - q.id); b.waitq = []; }
    if (!b.queue.length) { newRound(b); if (checkOver(b)) return; continue; }
    const s = b.queue.shift();
    if (s.count <= 0) continue;
    s.defending = false;
    if (s.u.regen > 0) {
      const max = s.start * s.u.hp, cur = hpTotal(s), heal = Math.min(max - cur, Math.ceil(max * s.u.regen));
      if (heal > 0) { setHp(s, cur + heal); b.ev.push({ t: 'heal', id: s.id, amount: heal }); }
    }
    if (s.u.sp.regen && s.hpTop < s.u.hp) { b.ev.push({ t: 'heal', id: s.id, amount: s.u.hp - s.hpTop }); s.hpTop = s.u.hp; }
    moatHurt(b, s); if (s.count <= 0) continue;
    if (s.stun > 0) { s.stun--; b.ev.push({ t: 'stun', id: s.id }); continue; }
    const mo = b.sides[s.side].morale;
    if (mo < 0 && b.rand() < -0.05 * mo) { b.ev.push({ t: 'morale', id: s.id, label: 'zwątpienie!' }); continue; } // złe morale: traci turę
    b.active = s; return;
  }
}

// --- umiejętności przywódców ---
function heal(b, side, pct) {
  for (const s of alive(b, side)) {
    const max = s.start * s.u.hp, cur = hpTotal(s), h = Math.min(max - cur, Math.ceil(max * pct));
    if (h > 0) { setHp(s, cur + h); b.ev.push({ t: 'heal', id: s.id, amount: h }); }
  }
}
function castAbility(b, side) {
  const sd = b.sides[side], L = leaderOf(sd), ab = L.ability, P = abilP(L), enemies = alive(b, 1 - side).filter(e => !e.u.sp.immune);
  sd.used = true;
  b.ev.push({ t: 'ability', side, name: L.abilityName, text: `${sd.hero?.name || L.name}: ${L.abilityName}` });
  const blast = (e, pct) => {
    const dmg = Math.max(1, Math.ceil(hpTotal(e) * pct * e.u.rangedTaken)), before = e.count;
    setHp(e, hpTotal(e) - dmg);
    b.ev.push({ t: 'splash', target: e.id, dmg, kills: before - e.count });
    if (!e.count) b.ev.push({ t: 'death', id: e.id, text: fmt(pick(MSG.kill, b.rand), { u: e.u.name }) });
  };
  if (ab === 'strajk') {
    for (const e of enemies.sort((p, q) => stackValue(q) - stackValue(p)).slice(0, P.n)) { e.stun++; b.ev.push({ t: 'stunned', id: e.id }); }
    sd.strike = true;
  } else if (ab === 'fundusze') { heal(b, side, P.pct); sd.goldGain += P.gold; }
  else if (ab === 'siostrzenstwo') heal(b, side, P.pct);
  else if (ab === 'grzmot') { const e = enemies.sort((p, q) => stackValue(q) - stackValue(p))[0]; if (e) blast(e, P.pct); }
  else if (ab === 'okopy') { sd.okopy = P.rounds + 1; sd.okopyV = P.def; }
  else if (ab === 'klatwa') { const o = b.sides[1 - side]; o.klatwa = P.rounds + 1; o.klatwaV = P.att; for (const e of enemies) b.ev.push({ t: 'debuff', id: e.id, label: `atak −${P.att}` }); }
  else if (ab === 'przyspieszenie') for (const s of alive(b, side)) { s.u = { ...s.u, spd: s.u.spd + P.spd, att: s.u.att + P.att }; b.ev.push({ t: 'buff', id: s.id, label: `szybkość +${P.spd}` }); }
  else if (ab === 'mobilizacja') for (const s of alive(b, side)) {
    const n = Math.floor(s.start * P.pct + b.rand()); if (!n) continue; // zaokrąglenie losowe: małe oddziały nie podwajają się
    s.count += n; s.start += n;
    b.ev.push({ t: 'reinf', id: s.id, n });
  }
  else if (ab === 'gaszenie') {
    for (const e of enemies) {
      const dmg = Math.max(1, Math.ceil(hpTotal(e) * P.pct * e.u.rangedTaken)), before = e.count;
      setHp(e, hpTotal(e) - dmg);
      b.ev.push({ t: 'splash', target: e.id, dmg, kills: before - e.count });
      if (!e.count) b.ev.push({ t: 'death', id: e.id, text: fmt(pick(MSG.kill, b.rand), { u: e.u.name }) });
    }
  } else if (ab === 'oredzie') {
    const dir = side === 0 ? 1 : -1;
    for (const e of enemies.sort((p, q) => dir * (q.x - p.x))) {
      const from = { x: e.x, y: e.y };
      for (let i = 0; i < P.n && fits(b, e, e.x + dir, e.y); i++) e.x += dir;
      const dmg = Math.max(1, Math.ceil(hpTotal(e) * P.pct)), before = e.count;
      setHp(e, hpTotal(e) - dmg);
      b.ev.push({ t: 'push', id: e.id, from, to: { x: e.x, y: e.y }, dmg, kills: before - e.count });
      if (!e.count) b.ev.push({ t: 'death', id: e.id, text: fmt(pick(MSG.kill, b.rand), { u: e.u.name }) });
    }
  } else if (ab === 'badania') sd.badania = P.rounds + 1;
  else if (ab === 'premia') { sd.premia = P.rounds + 1; sd.premiaV = P.mul; }
  checkOver(b);
}

// Wykonuje akcję aktywnego oddziału; zwraca zdarzenia do animacji
export function act(b, a) {
  b.ev = [];
  const s = b.active;
  if (b.over || !s) return b.ev;
  if (a.type === 'ability') { if (!b.sides[s.side].used) castAbility(b, s.side); return b.ev; }
  if (a.type === 'spell') { if (canCast(b, s.side, a.spell)) castSpell(b, s.side, a.spell, a.target); checkOver(b); return b.ev; }
  if (a.type === 'retreat' || a.type === 'surrender') { // ucieczka / kapitulacja: bitwa przegrana, bohater przeżywa
    b.fled = { side: s.side, kind: a.type }; b.over = true; b.winner = 1 - s.side; b.active = null;
    b.ev.push({ t: 'msg', text: a.type === 'retreat' ? 'Odwrót taktyczny! Rzecznik ogłasza sukces.' : 'Kapitulacja. Wynegocjowano honorowe warunki i fakturę.' }, { t: 'end', winner: b.winner });
    return b.ev;
  }
  if (a.type === 'wait' && !s.waited) { s.waited = true; b.waitq.push(s); } // jak w HoMM: czekający ruszają od najwolniejszego
  else if (a.type === 'wait' || a.type === 'defend') s.defending = true;
  else if (a.type === 'move') moveStack(b, s, a.x, a.y);
  else if (a.type === 'shoot') {
    const t = b.stacks.find(q => q.id === a.target);
    for (let k = s.u.sp.shoot2 ? 2 : 1; k > 0 && t.count > 0 && s.shots > 0; k--) { hit(b, s, t, true, 'shoot'); extraHits(b, s, t, true); if (!b.sides[s.side].hero?.machines?.furgonetka) s.shots--; }
  }
  else if (a.type === 'attack') {
    const t = b.stacks.find(q => q.id === a.target);
    s.moved = 0;
    moveStack(b, s, a.from.x, a.from.y);
    if (dist(s, t) !== 1) throw new Error('Cel nie jest obok');
    if (!s.count) { advance(b); return b.ev; } // utonął w fosie
    for (let k = s.u.sp.double ? 2 : 1; k > 0 && t.count > 0 && s.count > 0; k--) {
      hit(b, s, t, false, 'attack'); extraHits(b, s, t, false);
      if (t.count > 0 && s.count > 0 && !s.u.sp.noRetal && (!t.retal || t.u.sp.unlimRetal)) { t.retal = true; hit(b, t, s, false, 'retal'); }
    }
    s.moved = 0;
  } else if (a.type === 'wall') {
    if (a.from) { moveStack(b, s, a.from.x, a.from.y); if (!s.count) { advance(b); return b.ev; } }
    const ranged = canShoot(b, s) && !a.from && Math.abs(s.x - b.walls.x) > 1;
    hitWall(b, s, a.seg, ranged);
    if (ranged) s.shots--;
  }
  // dobre morale: szansa na dodatkowy ruch (raz na rundę)
  const mo = b.sides[s.side].morale;
  if (mo > 0 && s.count > 0 && !s.moraleUsed && ['move', 'attack', 'shoot', 'wall'].includes(a.type) && b.rand() < 0.05 * mo) {
    s.moraleUsed = true; b.queue.unshift(s); b.ev.push({ t: 'morale', id: s.id, label: 'morale! jeszcze raz' });
  }
  advance(b);
  return b.ev;
}

// --- czary (raz na rundę na stronę; nie zużywają ruchu oddziału) ---
export function canCast(b, side, id) {
  const sd = b.sides[side], sp = SPELLN[id];
  if (id === 'remont' && !(side === 0 && b.walls?.segs.some(w => w.hp > 0))) return false; // tylko oblegający
  return !!(sp && sd.hero?.spells?.includes(id) && sd.castRound !== b.round && sd.mana >= sp.cost);
}
export const SPELL_DMG = { fejk: P => 15 + 10 * P, hejt: P => 20 + 12 * P, afera: P => 10 + 6 * P }; // obrażenia czarów od mocy
export function spellPower(sd) { return Math.max(1, sd.hero?.power || 1); }
function castSpell(b, side, id, targetId) {
  const sd = b.sides[side], sp = SPELLN[id], P = spellPower(sd), t = b.stacks.find(q => q.id === targetId && q.count > 0);
  if (sp.target !== 'none' && (!t || (sp.target !== 'any' && (sp.target === 'enemy') !== (t.side !== side)) || (t.side !== side && t.u.sp.immune))) return;
  sd.mana -= sp.cost; sd.castRound = b.round;
  b.ev.push({ t: 'spell', side, name: sp.name, text: `${sd.hero.name}: ${sp.name}`, spell: id, target: t?.id });
  const dmgTo = (e, d) => { const before = e.count; setHp(e, hpTotal(e) - d); b.ev.push({ t: 'splash', target: e.id, dmg: d, kills: before - e.count }); if (!e.count) b.ev.push({ t: 'death', id: e.id, text: fmt(pick(MSG.kill, b.rand), { u: e.u.name }) }); };
  switch (id) {
    case 'fejk': dmgTo(t, SPELL_DMG.fejk(P)); break;
    case 'remont': for (const w of b.walls.segs.filter(w => w.hp > 0).sort(() => b.rand() - 0.5).slice(0, 2)) { const d = Math.round(w.max * (0.4 + 0.05 * P)); w.hp = Math.max(0, w.hp - d); b.ev.push({ t: 'wallhit', seg: w.y, dmg: d, ranged: true }); if (!w.hp) b.ev.push({ t: 'msg', text: pick(MSG.wall, b.rand), wall: true }); } break;
    case 'hejt': for (const e of [t, ...alive(b, 1 - side).filter(e => e !== t && dist(e, t) === 1 && !e.u.sp.immune)]) dmgTo(e, SPELL_DMG.hejt(P)); break;
    case 'afera': for (const e of alive(b, 1 - side).filter(e => !e.u.sp.immune)) dmgTo(e, SPELL_DMG.afera(P)); break;
    case 'kompromat': t.atkDown = (t.atkDown || 0) + 4; b.ev.push({ t: 'debuff', id: t.id, label: 'atak −4' }); break;
    case 'kontrola': t.u = { ...t.u, spd: Math.max(1, t.u.spd - 3) }; b.ev.push({ t: 'debuff', id: t.id, label: 'szybkość −3' }); break;
    case 'immunitet': t.defBuff = (t.defBuff || 0) + 4 + P; b.ev.push({ t: 'buff', id: t.id, label: `obrona +${4 + P}` }); break;
    case 'spin': t.u = { ...t.u, spd: t.u.spd + 3 }; b.ev.push({ t: 'buff', id: t.id, label: 'szybkość +3' }); break;
    case 'blogo': t.bless = true; b.ev.push({ t: 'buff', id: t.id, label: 'maks. obrażenia' }); break;
    case 'tarcza': t.shield = Math.min(0.5, 0.3 + 0.03 * P); b.ev.push({ t: 'buff', id: t.id, label: `tarcza −${Math.round(t.shield * 100)}%` }); break;
    case 'oslep': t.stun = Math.max(t.stun, P >= 5 ? 2 : 1); b.ev.push({ t: 'stunned', id: t.id, label: 'oślepiony' }); break;
    case 'dezinfo': if (t.side !== side) { t.defBuff = 0; t.bless = false; t.shield = 0; } else { t.atkDown = 0; t.stun = 0; } b.ev.push({ t: 'buff', id: t.id, label: 'dementi' }); break;
    case 'golebie': { // przywołanie: wolne pole przy własnej krawędzi; po bitwie znikają (orig = 0)
      const col = side ? COLS - 2 : 1, spot = [...Array(ROWS).keys()].map(y => [col, y]).concat([...Array(ROWS).keys()].map(y => [side ? COLS - 1 : 0, y])).find(([x, y]) => !blocked(b, x, y, side));
      if (spot) { const u = unitStats('golebie'), n = 8 + 4 * P, s2 = { id: b.nextId++, side, uid: 'golebie', u, count: n, start: n, orig: 0, hpTop: u.hp, x: spot[0], y: spot[1], retal: false, shots: 0, stun: 0, defending: false, waited: true }; b.stacks.push(s2); b.ev.push({ t: 'summon', id: s2.id, x: s2.x, y: s2.y, n }); }
      break;
    }
    case 'odnowa': { const max = t.start * t.u.hp, cur = hpTotal(t), h = Math.min(max - cur, 30 + 15 * P); if (h > 0) { setHp(t, cur + h); b.ev.push({ t: 'heal', id: t.id, amount: h }); } break; }
  }
}
// AI: wybiera czar o największej wartości (złoto wrogich strat / własnych zysków)
function aiSpell(b, side) {
  const sd = b.sides[side]; if (!sd.hero?.spells?.length || sd.castRound === b.round) return null;
  const P = spellPower(sd), en = alive(b, 1 - side).filter(e => !e.u.sp.immune), own = alive(b, side);
  const kill = (e, d) => Math.min(d, hpTotal(e)) / e.u.hp * e.u.cost;
  let best = null, bv = 0;
  const offer = (spell, target, v) => { if (v > bv && canCast(b, side, spell)) { bv = v; best = { type: 'spell', spell, target }; } };
  for (const e of en) {
    offer('fejk', e.id, kill(e, 15 + 10 * P));
    offer('hejt', e.id, [e, ...en.filter(q => q !== e && dist(q, e) === 1)].reduce((v, q) => v + kill(q, 20 + 12 * P), 0));
    if (!e.atkDown && b.round <= 3) offer('kompromat', e.id, stackValue(e) * 0.12);
    if (b.round <= 2) offer('kontrola', e.id, stackValue(e) * (e.shots ? 0.02 : 0.1));
  }
  offer('afera', null, en.reduce((v, q) => v + kill(q, 10 + 6 * P), 0));
  if (b.walls) offer('remont', null, b.walls.segs.filter(w => w.hp > 0).length * 150 + (b.walls.segs.some(w => w.gate && w.hp > 0) ? 400 : 0));
  offer('golebie', null, (8 + 4 * P) * unitStats('golebie').cost * 0.6);
  for (const e of en) { if (!e.stun && b.round <= 4) offer('oslep', e.id, stackValue(e) * 0.18); if (e.defBuff || e.bless || e.shield) offer('dezinfo', e.id, stackValue(e) * 0.1); }
  for (const o of own) {
    const miss = o.start * o.u.hp - hpTotal(o);
    offer('odnowa', o.id, Math.min(miss, 30 + 15 * P) / o.u.hp * o.u.cost);
    if ((o.atkDown || o.stun) && !o.shots) offer('dezinfo', o.id, stackValue(o) * 0.1);
    if (b.round <= 3 && !o.shots && !o.shield) offer('tarcza', o.id, stackValue(o) * 0.09);
    if (b.round <= 3) { if (!o.defBuff) offer('immunitet', o.id, stackValue(o) * 0.1); if (!o.bless) offer('blogo', o.id, stackValue(o) * 0.12); offer('spin', o.id, o.shots ? 0 : stackValue(o) * 0.06); }
  }
  return best;
}

// --- AI ---
function meleeScore(b, s, t) {
  const dmg = calcDmg(b, s, t, false, true), tot = hpTotal(t);
  let score = Math.min(dmg, tot) / t.u.hp * t.u.cost;
  if (dmg >= tot) score += 0.5 * stackValue(t);
  else if (!s.u.sp.noRetal && (!t.retal || t.u.sp.unlimRetal)) {
    const left = { ...t, count: Math.ceil((tot - dmg) / t.u.hp) };
    const back = calcDmg(b, left, s, false, true);
    score -= 0.6 * Math.min(back, hpTotal(s)) / s.u.hp * s.u.cost;
  }
  return score;
}
function shootScore(b, s, t) {
  const dmg = calcDmg(b, s, t, true, true), tot = hpTotal(t);
  let score = Math.min(dmg, tot) / t.u.hp * t.u.cost * (t.u.shots > 0 ? 1.3 : 1);
  if (dmg >= tot) score += 0.5 * stackValue(t);
  return score;
}

// odległość od każdego pola do najbliższego pola przy wrogu (ignoruje oddziały, nie ignoruje murów)
function field(b, side, goals) {
  const F = new Map(), q = [];
  for (const [x, y] of goals) for (const [nx, ny] of hexNb(x, y)) {
    const k = `${nx},${ny}`;
    if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS || F.has(k) || b.obst.has(k)) continue;
    const w = wallAt(b, nx, ny); if (w && w.hp > 0 && !(w.gate && side === 1)) continue;
    F.set(k, 0); q.push([nx, ny]);
  }
  for (let i = 0; i < q.length; i++) {
    const [x, y] = q[i], d = F.get(`${x},${y}`);
    for (const [nx, ny] of hexNb(x, y)) {
      const k = `${nx},${ny}`;
      if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS || F.has(k) || b.obst.has(k)) continue;
      const w = wallAt(b, nx, ny); if (w && w.hp > 0 && !(w.gate && side === 1)) continue;
      F.set(k, d + 1); q.push([nx, ny]);
    }
  }
  return F;
}

function wantAbility(b, side) {
  const sd = b.sides[side]; if (sd.used || !sd.hero) return false;
  const ab = leaderOf(sd).ability, own = alive(b, side), en = alive(b, 1 - side);
  const lost = own.reduce((v, s) => v + s.start * s.u.hp - hpTotal(s), 0) / Math.max(1, own.reduce((v, s) => v + s.start * s.u.hp, 0));
  if (ab === 'fundusze' || ab === 'siostrzenstwo') return lost > 0.3 || (b.round >= 4 && lost > 0.1);
  if (ab === 'badania') return en.some(e => e.shots > 0);
  if (ab === 'oredzie') return en.some(e => !e.u.shots && own.some(o => dist(o, e) <= e.u.spd + 1));
  if (ab === 'strajk') return b.round >= 3 || en.some(e => own.some(o => dist(o, e) <= Math.max(e.u.spd, o.u.spd) + 1)); // ogłuszenie z daleka się marnuje
  if (ab === 'okopy' || ab === 'klatwa') return b.round >= 2 || en.some(e => own.some(o => dist(o, e) <= e.u.spd + 1)) || en.some(e => e.shots > 0);
  if (ab === 'premia') return own.some(o => en.some(e => dist(o, e) <= o.u.spd + 1) || (o.shots > 0)) || b.round >= 2;
  return true; // gaszenie, grzmot, mobilizacja, przyspieszenie: od razu
}

export function aiAct(b) {
  const s = b.active, side = s.side, en = alive(b, 1 - side);
  if (wantAbility(b, side)) return { type: 'ability' };
  const sp = aiSpell(b, side); if (sp) return sp;
  const walls = b.walls && b.walls.segs.some(w => w.hp > 0) ? b.walls : null;
  if (canShoot(b, s)) {
    let best = null, bs = -1;
    for (const t of en) { const sc = shootScore(b, s, t); if (sc > bs) { bs = sc; best = t; } }
    if (walls && side === 0 && s.u.sp.siege) {
      const seg = walls.segs.filter(w => w.hp > 0).sort((p, q) => (q.gate - p.gate) || p.hp - q.hp)[0];
      if (seg && field(b, 0, en.flatMap(e => cellsOf(e))).get(`${s.x},${s.y}`) === undefined) return { type: 'wall', seg: seg.y };
    }
    if (best) return { type: 'shoot', target: best.id };
  }
  const R = reach(b, s);
  // zagrożenie pola: ile stosu stracimy, jeśli dobiegnie tam wroga piechota (bez celu ataku)
  const melee = en.filter(e => !e.shots);
  const danger = (x, y, skip) => Math.min(1.5, melee.reduce((v, e) => v + (e !== skip && hexDist(e.x, e.y, x, y) <= e.u.spd + 1 ? Math.min(1, calcDmg(b, e, s, false, true) / hpTotal(s)) : 0), 0));
  const early = b.round < 4;
  let best = null, bs = -Infinity;
  for (const t of en) for (const { x, y, d } of attackSpots(b, s, t, R)) {
    const r = { d };
    const sc = meleeScore(b, s, t) - r.d * 0.01 - (early ? AI.exposure * danger(x, y, t) * stackValue(s) : 0);
    if (sc > bs) { bs = sc; best = { type: 'attack', target: t.id, from: { x, y } }; }
  }
  // szybki oddział nie szarżuje sam: czeka, aż ruszą wolniejsi sojusznicy
  const allyLater = b.queue.some(q => q.side === side && q.count > 0 && !q.shots && q.u.spd < s.u.spd);
  if (!s.waited && allyLater && best && danger(best.from.x, best.from.y, b.stacks.find(t => t.id === best.target)) > AI.wait) return { type: 'wait' };
  if (best && (bs > 0 || !early || danger(s.x, s.y) > 0)) return best;
  if (walls && side === 1) return { type: 'defend' };
  let F = field(b, side, en.flatMap(e => cellsOf(e)));
  const here = F.get(`${s.x},${s.y}`);
  if (walls && side === 0 && here === undefined) {
    // brak przejścia: bij mur lub do niego podejdź
    for (const [x, y] of hexNb(s.x, s.y)) { const w = wallAt(b, x, y); if (w && w.hp > 0) return { type: 'wall', seg: w.y }; }
    F = field(b, side, walls.segs.filter(w => w.hp > 0).map(w => [walls.x, w.y]));
    let tile = null, bd = F.get(`${s.x},${s.y}`) ?? 99;
    for (const [k] of R) { const d = F.get(k); if (d !== undefined && d < bd) { bd = d; tile = k; } }
    if (tile) { const [x, y] = tile.split(',').map(Number); return { type: 'move', x, y }; }
    return { type: 'defend' };
  }
  if (s.shots > 0) return { type: 'defend' }; // strzelec zablokowany wręcz bez celu
  // podchodź, ale nie wbiegaj samotnie pod nos całej armii (λ maleje z rundami, żeby nie było pata)
  // na początku bitwy kończ ruch poza zasięgiem wrogiej piechoty, potem już szarża
  const cost = (x, y, d) => d + (early ? AI.threat * danger(x, y) : 0);
  let tile = null, bsc = cost(s.x, s.y, here ?? 99);
  for (const [k] of R) {
    const d = F.get(k); if (d === undefined) continue;
    const [x, y] = k.split(',').map(Number), c = cost(x, y, d);
    if (c < bsc) { bsc = c; tile = { x, y }; }
  }
  if (tile && !s.waited && allyLater && danger(tile.x, tile.y) > AI.wait) return { type: 'wait' };
  if (tile) return { type: 'move', ...tile };
  return { type: 'defend' };
}

export function autoBattle(b) {
  let n = 0;
  while (!b.over && n++ < 5000) act(b, aiAct(b));
  return b.winner;
}

// Wynik po bitwie: ocalałe armie każdej strony
export function survivors(b, side) {
  const m = new Map();
  for (const s of b.stacks) if (s.side === side && s.count > 0) m.set(s.uid, (m.get(s.uid) || 0) + Math.min(s.count, s.orig)); // posiłki z mobilizacji odchodzą po bitwie
  return [...m].filter(([, count]) => count > 0).map(([uid, count]) => ({ uid, count })); // przywołane oddziały znikają
}
export function lostValue(b, side) {
  return b.stacks.filter(s => s.side === side).reduce((v, s) => v + (s.orig - Math.min(s.count, s.orig)) * s.u.cost, 0);
}

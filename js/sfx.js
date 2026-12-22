// Efekty dźwiękowe syntezowane w WebAudio (bez plików): krótkie piski w stylu 8-bit
let ac = null, muted = false;
try { muted = localStorage.getItem('herosi-mute') === '1'; } catch {}
const tone = (type, f0, f1, dur, vol = 0.08, delay = 0) => {
  const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur + 0.02);
};
const melody = (notes, step = 0.12, type = 'square') => notes.forEach((n, i) => n && tone(type, n, n, step * 0.9, 0.06, i * step));
const FX = {
  click: () => tone('square', 660, 660, 0.03, 0.03),
  hit: () => { tone('square', 200, 60, 0.12, 0.09); tone('sawtooth', 90, 40, 0.1, 0.05); },
  shoot: () => tone('triangle', 900, 250, 0.16, 0.07),
  spell: () => { tone('sine', 300, 1200, 0.35, 0.07); tone('triangle', 600, 2400, 0.3, 0.03, 0.05); },
  death: () => tone('sawtooth', 220, 40, 0.45, 0.07),
  heal: () => melody([523, 659, 784], 0.07, 'triangle'),
  gold: () => melody([988, 1319], 0.08, 'triangle'),
  build: () => melody([196, 262, 330, 392], 0.09, 'square'),
  level: () => melody([523, 659, 784, 1047], 0.1, 'square'),
  week: () => melody([392, 392, 523, 0, 659], 0.11, 'square'),
  win: () => melody([523, 659, 784, 1047, 0, 784, 1047], 0.12, 'square'),
  lose: () => melody([392, 330, 262, 196], 0.18, 'triangle'),
};
export function sfx(kind) {
  if (muted || !FX[kind] || typeof AudioContext === 'undefined') return;
  try { ac ||= new AudioContext(); if (ac.state === 'suspended') ac.resume(); FX[kind](); } catch {}
}
export const isMuted = () => muted;
export function toggleMute() { muted = !muted; try { localStorage.setItem('herosi-mute', muted ? '1' : '0'); } catch {} return muted; }

// ---------- muzyka w tle: chiptune z dwoma głosami, osobne motywy mapy i bitwy ----------
const N = (n) => n ? 440 * 2 ** ((n - 69) / 12) : 0; // numer MIDI → Hz (0 = pauza)
const TRACKS = {
  // mapa: pogodny C-dur, marszowy rytm „wiejskiej dożynki”
  map: { bpm: 112, lead: [72, 0, 76, 79, 77, 76, 74, 0, 72, 74, 76, 0, 74, 72, 71, 0, 69, 0, 72, 76, 74, 72, 71, 0, 72, 0, 67, 0, 72, 0, 0, 0],
    bass: [48, 48, 55, 55, 53, 53, 50, 50, 48, 48, 55, 55, 50, 50, 55, 55] },
  // bitwa: a-moll, szybciej, z ostinato w basie
  battle: { bpm: 150, lead: [69, 72, 76, 72, 74, 72, 71, 68, 69, 0, 64, 69, 72, 71, 69, 0, 76, 74, 72, 71, 72, 74, 76, 79, 77, 76, 74, 72, 71, 68, 69, 0],
    bass: [45, 45, 52, 45, 43, 43, 50, 43, 41, 41, 48, 41, 40, 40, 47, 40] },
};
// oblężenie: ciężki marsz w d-moll
TRACKS.siege = { bpm: 126, lead: [62, 0, 62, 65, 69, 0, 67, 65, 62, 0, 62, 65, 70, 69, 67, 0, 62, 0, 65, 69, 74, 0, 72, 70, 69, 67, 65, 64, 62, 0, 0, 0],
  bass: [38, 38, 45, 38, 38, 38, 46, 45, 38, 38, 41, 41, 43, 45, 38, 38] };
// miasta: każda frakcja ma własny motyw
for (const [id, bpm, root, lead] of [
  ['kod', 96, 48, [67, 0, 67, 69, 71, 0, 72, 0, 74, 72, 71, 69, 67, 0, 0, 0]], // pochód z orkiestrą
  ['euro', 104, 53, [77, 0, 81, 0, 84, 81, 79, 77, 74, 0, 77, 0, 76, 72, 0, 0]], // kawiarnia
  ['front', 132, 45, [69, 69, 0, 69, 72, 0, 71, 69, 68, 0, 71, 0, 69, 0, 64, 0]], // syrena i marsz
  ['pis', 88, 50, [74, 0, 73, 74, 76, 0, 74, 0, 69, 0, 71, 73, 74, 0, 0, 0]], // akademia ku czci
  ['fem', 120, 52, [76, 0, 79, 76, 83, 0, 81, 79, 76, 79, 0, 81, 79, 0, 76, 0]], // samba
  ['folia', 80, 46, [70, 0, 76, 0, 75, 0, 70, 0, 72, 0, 78, 0, 77, 73, 0, 0]], // dziwne fale
  ['janusz', 140, 43, [67, 71, 74, 71, 67, 71, 74, 0, 72, 76, 79, 76, 74, 0, 67, 0]], // disco polo
]) TRACKS['town_' + id] = { bpm, lead, bass: [root, root + 7, root, root + 7, root + 5, root + 7, root, root] };
let musOn = true, musTimer = null, musName = null;
try { musOn = localStorage.getItem('herosi-music') !== '0'; } catch {}
function voice(type, f, at, dur, vol) {
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f, at);
  g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(vol, at + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(ac.destination); o.start(at); o.stop(at + dur + 0.02);
}
export function music(name) {
  if (name === musName && musTimer) return;
  clearInterval(musTimer); musTimer = null; musName = name;
  if (!name || !musOn || typeof AudioContext === 'undefined') return;
  try { ac ||= new AudioContext(); } catch { return; }
  const T = TRACKS[name], step = 60 / T.bpm / 2; let i = 0, next = ac.currentTime + 0.1;
  musTimer = setInterval(() => { // planowanie z wyprzedzeniem (stabilne tempo mimo opóźnień timera)
    if (ac.state === 'suspended') { ac.resume(); next = ac.currentTime + 0.1; return; }
    while (next < ac.currentTime + 0.25) {
      const l = N(T.lead[i % T.lead.length]), b = N(T.bass[(i >> 1) % T.bass.length]);
      if (l) voice('square', l, next, step * 0.85, 0.018);
      if (i % 2 === 0) voice('triangle', b, next, step * 1.8, 0.035);
      next += step; i++;
    }
  }, 60);
}
export const musicOn = () => musOn;
export function toggleMusic() { musOn = !musOn; try { localStorage.setItem('herosi-music', musOn ? '1' : '0'); } catch {} const n = musName; musName = null; music(musOn ? n : null); musName = n; return musOn; }

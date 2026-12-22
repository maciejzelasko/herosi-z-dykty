// Testy adresów ekranów: historia przeglądarki udawana, go() działa z opóźnieniem jak w prawdziwej
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRouter, parent } from '../js/router.js';

function browser(hash = '') {
  const list = [{ hash, state: null }]; let i = 0, pop;
  const win = {
    location: { get hash() { return list[i].hash; } }, setTimeout: (f, ms) => setTimeout(f, ms), clearTimeout,
    addEventListener: (_, f) => { pop = f; },
    history: {
      get state() { return list[i].state; },
      pushState: (state, _, hash) => { list.splice(++i, 99, { state, hash }); }, replaceState: (state, _, hash) => { list[i] = { state, hash }; },
      go: n => setImmediate(() => { if (list[i + n]) { i += n; pop(); } }),
    },
  };
  return { win, urls: () => list.slice(0, i + 1).map(q => q.hash), go: async n => { win.history.go(n); for (let k = 0; k < 5; k++) await new Promise(setImmediate); } };
}
const tick = async () => { for (let k = 0; k < 5; k++) await new Promise(setImmediate); };

test('adresy: ekran nadrzędny', () => {
  assert.equal(parent('miasto/3/zamek'), 'miasto/3'); assert.equal(parent('miasto/3'), 'mapa'); assert.equal(parent('mapa'), 'menu');
  assert.equal(parent('kampania/2'), 'kampania'); assert.equal(parent('odprawa/kod'), 'menu'); assert.equal(parent('bzdura'), '');
});

test('adresy: wejście w miasto i zamknięcie nie dokłada wpisów, Wstecz idzie ekran wyżej', async () => {
  const b = browser(), seen = []; let r;
  r = createRouter(b.win, p => { seen.push(p); if (!p) r.at('menu'); }); r.start();
  r.at('odprawa/kod'); r.at('mapa'); assert.deepEqual(b.urls(), ['#/menu', '#/mapa']); // odprawa zastąpiona mapą
  r.at('miasto/3'); r.at('miasto/3/zamek'); r.at('miasto/3/ratusz');
  assert.deepEqual(b.urls(), ['#/menu', '#/mapa', '#/miasto/3', '#/miasto/3/ratusz']);
  await b.go(-1); assert.equal(seen.at(-1), 'miasto/3'); assert.equal(r.path, 'miasto/3');
  r.at('miasto/3/zamek'); r.at('mapa'); await tick(); assert.deepEqual(b.urls(), ['#/menu', '#/mapa']);
  r.at('krolestwo'); r.at('mapa'); r.at('miasto/4'); await tick(); // zamknięcie i od razu nowy ekran
  assert.deepEqual(b.urls(), ['#/menu', '#/mapa', '#/miasto/4']);
});

test('adresy: odmowa przywraca bieżący ekran, nieznany adres jest zastępowany', async () => {
  const b = browser('#/bzdura'); let r, block = false;
  r = createRouter(b.win, p => { if (block) return false; if (p === 'bzdura') r.at('menu'); }); r.start();
  assert.deepEqual(b.urls(), ['#/menu']);
  r.at('mapa'); block = true; await b.go(-1); assert.equal(r.path, 'mapa'); assert.deepEqual(b.urls(), ['#/menu', '#/mapa']);
});

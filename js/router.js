// Adresy ekranów (#/mapa, #/miasto/3/zamek…). Ekrany zgłaszają się przez at(), a Wstecz/Dalej i ręczna zmiana adresu wołają show().
const ROOTS = { menu: '', odprawa: 'menu', kampania: 'menu', edytor: 'menu', balans: 'menu', zapisy: 'menu', gracze: 'menu', slawa: 'menu', mapa: 'menu', krolestwo: 'mapa', miasto: 'mapa' };
// ekran nadrzędny: miasto/3/zamek → miasto/3 → mapa → menu
export function parent(path) {
  const p = path.split('/'), flat = p[0] === 'miasto' || p[0] === 'odprawa' ? 2 : 1;
  return p.length > flat ? p.slice(0, -1).join('/') : ROOTS[p[0]] ?? '';
}
const above = (a, b) => { for (let p = parent(b); p; p = parent(p)) if (p === a) return true; return false; };

// show(path, poprzedni) pokazuje ekran; false = odmowa (np. trwa bitwa), wtedy adres wraca do bieżącego ekranu
export function createRouter(win, show) {
  let cur = '', routing = false, pending = 0;
  const here = () => win.location.hash.replace(/^#\/?/, '');
  // historia tej karty trzymana we wpisie, żeby zamknięcie ekranu cofało się do niego, a nie dokładało wpisów
  function sync() {
    const h = here(); if (pending || routing || h === cur) return;
    const trail = win.history.state?.trail || [h], back = trail.slice(0, -1).lastIndexOf(cur);
    if (back >= 0) { pending = win.setTimeout(() => { pending = 0; sync(); }, 1000); win.history.go(back - trail.length + 1); return; } // go() działa z opóźnieniem
    const swap = !(h.split('/')[0] in ROOTS) || above(cur, h) || parent(cur) === parent(h);
    win.history[swap ? 'replaceState' : 'pushState']({ trail: [...(swap ? trail.slice(0, -1) : trail), cur] }, '', '#/' + cur);
  }
  function open() {
    const prev = cur, want = here(); if (want === prev && prev) return;
    routing = true; cur = want;
    try { if (show(want, prev) === false) cur = prev; } finally { routing = false; }
    sync();
  }
  win.addEventListener('popstate', () => { if (pending) { win.clearTimeout(pending); pending = 0; sync(); } else open(); });
  return { at: path => { cur = path; sync(); }, start: open, get path() { return cur; } };
}

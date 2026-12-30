// Herosi z Dykty — dane: paleta, frakcje, jednostki, teksty.
// Wspólne dla przeglądarki i Node (test balansu).

// Paleta Endesga 32
export const PAL = {
  rust: '#be4a2f', clay: '#d77643', sand: '#ead4aa', tan: '#e4a672', brown: '#b86f50', dbrown: '#733e39',
  ddbrown: '#3e2731', dred: '#a22633', red: '#e43b44', orange: '#f77622', amber: '#feae34', yellow: '#fee761',
  green: '#63c74d', green2: '#3e8948', dgreen: '#265c42', ddgreen: '#193c3e', dblue: '#124e89', blue: '#0099db',
  cyan: '#2ce8f5', white: '#ffffff', lgray: '#c0cbdc', gray: '#8b9bb4', dgray: '#5a6988', slate: '#3a4466',
  navy: '#262b44', black: '#181425', pink: '#ff0044', purple: '#68386c', fuchsia: '#b55088', salmon: '#f6757a',
  skin: '#e8b796', skin2: '#c28569',
};
export const PALETTE = Object.values(PAL);
const P = PAL;

// Bazowe statystyki poziomów (przed premiami frakcji). Koszt rośnie szybciej niż siła — tanie jednostki nie mogą dominować.
export const T = [null,
  { hp: 10, att: 4, def: 3, min: 1, max: 3, spd: 5, cost: 70, growth: 14 },
  { hp: 22, att: 6, def: 5, min: 2, max: 5, spd: 5, cost: 150, growth: 9 },
  { hp: 40, att: 8, def: 7, min: 4, max: 8, spd: 6, cost: 300, growth: 6 },
  { hp: 70, att: 11, def: 10, min: 7, max: 13, spd: 6, cost: 580, growth: 4 },
  { hp: 120, att: 14, def: 13, min: 13, max: 22, spd: 7, cost: 1150, growth: 2 },
  { hp: 220, att: 18, def: 17, min: 24, max: 38, spd: 8, cost: 2500, growth: 1 },
];

export const VAR = { r: 1.0, f: 1, t: 1.1 }; // mnożniki wariantów, strojone testem
// o.r = strzelec, o.f = szybki, o.t = czołg, o.hp/o.dmg = mnożniki, sp = zdolności (opisy w SPEC)
export function U(id, name, tier, o = {}) {
  const b = T[tier];
  let { hp, att, def, min, max, spd } = b;
  if (o.r) { hp *= VAR.r; min *= VAR.r; max *= VAR.r; }
  if (o.f) { spd += 2; hp *= VAR.f; }
  if (o.t) { hp *= VAR.t; spd -= 1; }
  att += o.a || 0; def += o.d || 0; hp *= o.hp || 1; min *= o.dmg || 1; max *= o.dmg || 1;
  return {
    id, name, tier, hp: Math.round(hp), att, def, min: Math.max(1, Math.round(min)), max: Math.max(1, Math.round(max)),
    spd, shots: o.r ? 10 : 0, cost: b.cost, growth: b.growth, sp: { ...o.sp, ...(o.spr?.k === 'v' ? { big: 1 } : {}) }, spr: o.spr, desc: o.desc || '', // pojazdy (spr.k = 'v') zajmują 2 heksy
  };
}

// Siła umiejętności przywódców — strojone testem balansu (js/balance.js)
export const ABIL = {
  strajk: { n: 2 },               // tyle najcenniejszych wrogich oddziałów traci turę
  fundusze: { pct: 0.3, gold: 400 },
  gaszenie: { pct: 0.15 },          // % aktualnego życia każdego wrogiego oddziału
  oredzie: { n: 4, pct: 0.05 },    // odepchnięcie o n pól + drobne obrażenia
  siostrzenstwo: { pct: 0.8 },
  badania: { rounds: 2 },
  premia: { mul: 1.5, rounds: 2 },
  okopy: { def: 8, rounds: 4 },     // premia obrony własnej armii
  klatwa: { att: 6, rounds: 3 },    // kara ataku wroga
  mobilizacja: { pct: 0.15 },       // posiłki: +% liczebności każdego oddziału
  przyspieszenie: { spd: 2, att: 0 }, // do końca bitwy (rozpęd: też atak)
  grzmot: { pct: 0.35 },            // % życia najcenniejszego wrogiego oddziału
};

export const FACTIONS = [
  {
    id: 'kod', name: 'Komitet Obrony Demokracji', short: 'KOD', color: P.blue, dark: P.dblue, symbol: '🛡',
    capital: 'Wolnogród', town: 'prl', wall: 'slab',
    desc: 'Weterani wszystkich manifestacji „od lat 80.”. Pamiętają, kto na kogo donosił, i mają to w teczkach. Bronią się jak blok z wielkiej płyty: brzydko, ale skutecznie.',
    trait: 'Twarda obrona: +{def} obrony wszystkich jednostek.',
    mods: { def: 5, cost: 0.9 },
    leaders: [
      {
        name: 'TW Bolek', ability: 'strajk', abilityName: 'Strajk!', quote: '„Jestem za, a nawet przeciw!”',
        abilityDesc: 'Najgroźniejsze wrogie oddziały stają i tracą turę. Na mapie wróg traci połowę dochodu.',
        spr: { k: 'h', hair: 'dbrown', beard: 'must', top: 'slate', cloth: 'suit', tie: 'red', badge: 'white', legs: 'navy', item: 'pen', cape: 'blue' },
      },
      {
        name: 'Mecenas od Konstytucji', ability: 'okopy', abilityName: 'Trybunał', quote: '„Sprzeciw! Paragraf mi się nie podoba.”',
        abilityDesc: 'Wszystkie oddziały okopują się w paragrafach: +{def} obrony na {rounds} rundy.',
        spr: { k: 'h', build: 'thin', hair: 'gray', hairStyle: 'comb', glasses: 'round', top: 'black', cloth: 'suit', tie: 'white', legs: 'black', item: 'case', itemC: 'dbrown', cape: 'dblue' },
      },
      {
        name: 'Dziadek z Pochodu', ability: 'mobilizacja', abilityName: 'Wielki Marsz', quote: '„Byłem na każdym marszu od osiemdziesiątego pierwszego. Na tym też będę.”',
        abilityDesc: 'Na wezwanie dołączają posiłki: każdy oddział rośnie o {pct}% (posiłki odchodzą po bitwie).',
        spr: { k: 'h', build: 'old', hair: 'white', hairStyle: 'bald', beard: 'must', top: 'slate', coat: 1, legs: 'navy', item: 'banner', itemC: 'blue', cane: 1 },
      },
      {
        name: 'Sędzia w Stanie Spoczynku', ability: 'klatwa', abilityName: 'Wyrok w Zawieszeniu', quote: '„Proszę wstać. Albo nie, i tak przegracie.”',
        abilityDesc: 'Wrogowie czekają na uzasadnienie: wszystkie wrogie oddziały tracą {att} ataku na {rounds} rundy.',
        spr: { k: 'h', build: 'old', hair: 'white', hairStyle: 'comb', glasses: 'round', top: 'black', coat: 1, tie: 'red', legs: 'black', item: 'clip', cape: 'purple' },
      },
      {
        name: 'Lekarka z Białego Miasteczka', ability: 'siostrzenstwo', abilityName: 'Białe Miasteczko', quote: '„Strajk strajkiem, ale ciśnienie zmierzymy.”',
        abilityDesc: 'Namioty medyczne na tyłach: armia odzyskuje {pct}% życia, polegli wracają do szeregu.',
        spr: { k: 'h', build: 'woman', hairStyle: 'bun', hair: 'dbrown', top: 'white', coat: 1, legs: 'lgray', item: 'pen', cape: 'blue' },
      },
      {
        name: 'Redaktor z Gazety', ability: 'gaszenie', abilityName: 'Sprostowanie na Pierwszej Stronie', quote: '„Nie komentujemy. Publikujemy.”',
        abilityDesc: 'Druzgocący artykuł: wszystkie wrogie oddziały tracą {pct}% życia.',
        spr: { k: 'h', build: 'thin', hair: 'gray', hairStyle: 'long', beard: 'full', glasses: 'round', top: 'tan', cloth: 'sweater', legs: 'navy', item: 'flyers', cape: 'slate' },
      },
      {
        name: 'Kurier Solidarności', ability: 'przyspieszenie', abilityName: 'Bibuła Ekspres', quote: '„Ulotki same się nie rozniosą. Ja je rozniosę.”',
        abilityDesc: 'Wszyscy biegną z bibułą pod pachą: +{spd} szybkości i +{att} ataku do końca walki.',
        spr: { k: 'h', build: 'thin', hair: 'dbrown', hairStyle: 'long', beard: 'stub', top: 'tan', cloth: 'sweater', legs: 'navy', item: 'flyers', cape: 'blue', mount: 'bike', mountC: 'red' },
      },
      {
        name: 'Archiwistka z IPN', ability: 'grzmot', abilityName: 'Teczka na Biurko', quote: '„Mam tu coś o panu. Strona czterysta dwanaście.”',
        abilityDesc: 'Teczka ląduje na najcenniejszym wrogim oddziale i zabiera mu {pct}% życia.',
        spr: { k: 'h', build: 'woman', hair: 'gray', hairStyle: 'bun', glasses: 'round', top: 'slate', cloth: 'suit', legs: 'black', item: 'case', itemC: 'dbrown', caseLabel: 1, cape: 'dblue' },
      },
    ],
    units: [
      U('zomo', 'Zomowiec z Pałą', 1, { d: 2, hp: 1.1, dmg: 0.8, sp: { unlimRetal: 1 }, desc: 'Tarcza, pała i odruch: oddaje każdy cios.', spr: { k: 'h', build: 'big', hat: 'helmet', hatC: 'white', top: 'slate', cloth: 'uniform', legs: 'slate', item: 'baton', shield: 1 } }),
      U('ubek', 'Stary Ubek z Teczką', 2, { r: 1, sp: { weaken: 1 }, desc: 'Rzuca teczkami z hakiem — kompromat osłabia atak celu.', spr: { k: 'h', build: 'thin', hair: 'lgray', hairStyle: 'comb', glasses: 'sun', beard: 'must', top: 'dgray', coat: 1, legs: 'slate', item: 'case', caseLabel: 1 } }),
      U('ormo', 'Ormowiec na WSK-ce', 3, { f: 1, sp: { charge: 1 }, desc: 'Dwusuw, dwa biegi, rozbieg zwiększa obrażenia.', spr: { k: 'h', hat: 'cap', hatC: 'slate', top: 'dgray', cloth: 'uniform', armband: 'red', legs: 'slate', mount: 'moto', mountC: 'red' } }),
      U('tajniak', 'Tajniak w Ortalionie', 4, { a: 1, sp: { noRetal: 1 }, desc: 'Z zaskoczenia — wróg nie zdąży oddać.', spr: { k: 'h', hat: 'hood', hatC: 'blue', top: 'blue', cloth: 'track', legs: 'navy', glasses: 'sun', shoes: 'white', stride: 3 } }),
      U('nysa', 'Nysa Milicyjna', 5, { t: 1, sp: { stun: 1 }, desc: 'Zawijka! Cel może stracić turę.', spr: { k: 'v', kind: 'van', c: 'lgray', c2: 'dblue', extra: 'siren' } }),
      U('armatka', 'Armatka Wodna', 6, { r: 1, sp: { siege: 1, line: 1 }, desc: 'Strumień przebija się przez dwa oddziały i mury.', spr: { k: 'v', kind: 'truck', c: 'slate', c2: 'blue', extra: 'water' } }),
    ],
  },
  {
    id: 'euro', name: 'Eurokołhoźnicy', short: 'EURO', color: P.yellow, dark: P.amber, symbol: '★',
    capital: 'Brukselka', town: 'glass', wall: 'glass',
    desc: 'W Brukselce każdy krzak ma dopłatę, a każda dopłata ma krzak. Wojny wygrywają formularzem w trzech egzemplarzach i dochodem, którego zazdrości nawet kantor u szwagra.',
    trait: 'Dopłaty: +{income}% dochodu złota.',
    mods: { income: 1.1, cost: 0.966 },
    leaders: [
      {
        name: 'Pan z Brukseli', ability: 'fundusze', abilityName: 'Fundusze Unijne', quote: '„Na to też jest program operacyjny!”',
        abilityDesc: 'Leczy całą armię i wypłaca złoto do skarbca.',
        spr: { k: 'h', build: 'thin', hair: 'gray', hairStyle: 'comb', glasses: 'round', top: 'dblue', cloth: 'suit', tie: 'yellow', legs: 'navy', item: 'case', itemC: 'dblue', cape: 'yellow' },
      },
      {
        name: 'Komisarz od Krzywizny Banana', ability: 'klatwa', abilityName: 'Dyrektywa', quote: '„Ten miecz nie spełnia normy PN-EN 1234.”',
        abilityDesc: 'Wróg musi wypełnić formularze: wszystkie wrogie oddziały tracą {att} ataku na {rounds} rundy.',
        spr: { k: 'h', build: 'fat', hair: 'lgray', hairStyle: 'bald', glasses: 'round', top: 'blue', cloth: 'suit', tie: 'yellow', legs: 'navy', item: 'clip', cape: 'dblue' },
      },
      {
        name: 'Eurodeputowana na Rowerze', ability: 'przyspieszenie', abilityName: 'Zielony Ład', quote: '„Do Strasburga jeżdżę rowerem. Samolot leci za mną z bagażem.”',
        abilityDesc: 'Ścieżki rowerowe na całym polu bitwy: +{spd} szybkości i +{att} ataku do końca walki.',
        spr: { k: 'h', build: 'woman', hat: 'bike', hatC: 'yellow', hairStyle: 'pony', hair: 'amber', top: 'green', legs: 'navy', mount: 'bike', mountC: 'yellow' },
      },
      {
        name: 'Ekspertka od Praworządności', ability: 'okopy', abilityName: 'Procedura z Artykułu 7', quote: '„Wszczęliśmy procedurę. Potrwa to około dekady.”',
        abilityDesc: 'Armia chowa się za procedurami: +{def} obrony na {rounds} rundy.',
        spr: { k: 'h', build: 'woman', hairStyle: 'bun', hair: 'lgray', glasses: 'round', top: 'dblue', cloth: 'suit', legs: 'navy', item: 'case', itemC: 'dblue', cape: 'yellow' },
      },
      {
        name: 'Lobbystka Rolna', ability: 'mobilizacja', abilityName: 'Dopłata Bezpośrednia', quote: '„Kto ma hektar, ten ma dopłatę. Kto ma dopłatę, ten ma czas na bitwę.”',
        abilityDesc: 'Rolnicy z dopłatami dołączają: każdy oddział rośnie o {pct}% (posiłki odchodzą po bitwie).',
        spr: { k: 'h', build: 'woman', hat: 'cap', hatC: 'green2', hairStyle: 'pony', hair: 'amber', top: 'green', vest: 1, legs: 'navy', item: 'calc', cape: 'yellow' },
      },
      {
        name: 'Rzecznik Komisji', ability: 'grzmot', abilityName: 'Kara Finansowa', quote: '„Dzienna kara: milion. Albo trochę zdrowia.”',
        abilityDesc: 'Kara spada na najcenniejszy wrogi oddział i zabiera mu {pct}% życia.',
        spr: { k: 'h', hair: 'black', hairStyle: 'comb', glasses: 'sun', top: 'navy', cloth: 'suit', tie: 'yellow', legs: 'navy', item: 'mega', cape: 'dblue' },
      },
      {
        name: 'Audytorka z Luksemburga', ability: 'gaszenie', abilityName: 'Kontrola Wydatków', quote: '„Ta faktura jest piękna. Szkoda, że fikcyjna.”',
        abilityDesc: 'Audyt bez zapowiedzi: wszystkie wrogie oddziały tracą {pct}% życia.',
        spr: { k: 'h', build: 'woman', hair: 'amber', hairStyle: 'pony', glasses: 'round', top: 'dblue', cloth: 'suit', tie: 'yellow', legs: 'navy', item: 'calc', cape: 'yellow' },
      },
      {
        name: 'Stażysta z Erasmusa', ability: 'siostrzenstwo', abilityName: 'Fundusz Spójności', quote: '„Mówię w pięciu językach, ale kawy dalej nie umiem zrobić.”',
        abilityDesc: 'Grant na odbudowę: armia odzyskuje {pct}% życia, polegli wracają do szeregu.',
        spr: { k: 'h', build: 'thin', hair: 'rust', hairStyle: 'curly', top: 'blue', cloth: 'hoodie', legs: 'lgray', item: 'phone', cape: 'yellow', shoes: 'white' },
      },
    ],
    units: [
      U('hipster', 'Hipster z Kijkiem do Selfie', 1, { hp: 0.9, sp: { weaken: 1 }, desc: 'Ironiczny komentarz obniża atak wroga.', spr: { k: 'h', build: 'thin', hat: 'beanie', hatC: 'clay', hair: 'dbrown', beard: 'full', glasses: 'round', top: 'green2', cloth: 'sweater', legs: 'navy', socks: 1, item: 'selfie' } }),
      U('latte', 'Klientka z Latte na Wynos', 2, { r: 1, dmg: 0.6, sp: { shoot2: 1 }, desc: 'Dwa kubki naraz. Na mleku owsianym.', spr: { k: 'h', build: 'woman', hairStyle: 'long', hair: 'amber', glasses: 'sun', top: 'tan', coat: 1, legs: 'slate', item: 'cup' } }),
      U('korpo', 'Korpo na Hulajnodze', 3, { f: 1, hp: 0.9, sp: { fly: 1 }, desc: 'Omija korki, przeszkody i mury.', spr: { k: 'h', build: 'thin', hair: 'ddbrown', hairStyle: 'comb', top: 'white', tie: 'red', legs: 'navy', mount: 'scooter', item: 'phone' } }),
      U('lobbysta', 'Lobbysta z Walizką', 4, { sp: { loot: 1, drain: 1 }, desc: 'Każdy cios to prowizja: leczy się i zarabia.', spr: { k: 'h', build: 'fat', hair: 'black', hairStyle: 'comb', glasses: 'sun', top: 'navy', cloth: 'suit', tie: 'yellow', legs: 'navy', item: 'case', itemC: 'black' } }),
      U('traktor', 'Rolnik na Traktorze z Dopłatą', 5, { t: 1, sp: { charge: 1 }, desc: 'Rozpędzony traktor z dopłaty.', spr: { k: 'v', kind: 'tractor', c: 'green2', c2: 'yellow' } }),
      U('kombajn', 'Kombajn Biurokracji', 6, { t: 1, sp: { sweep: 1 }, desc: 'Kosi wszystkich dookoła i wypluwa pieczątki.', spr: { k: 'v', kind: 'combine', c: 'amber', c2: 'dblue' } }),
    ],
  },
  {
    id: 'front', name: 'Front Gaśnicowy', short: 'FRONT', color: P.red, dark: P.dred, symbol: '🧯',
    capital: 'Gaśnicowo', town: 'fire', wall: 'brick',
    desc: 'Dla Frontu wszystko jest prowokacją, a na każdą prowokację jest gaśnica. Piana gasi pociski, argumenty i — przy okazji — świeczki na torcie.',
    trait: 'Piana ochronna: −{ranged}% obrażeń od pocisków i artylerii, mocniejsze mury.',
    mods: { rangedTaken: 0.47 },
    leaders: [
      {
        name: 'Poseł z Gaśnicą', ability: 'gaszenie', abilityName: 'Wielkie Gaszenie', quote: '„Wszystko jest prowokacją!”',
        abilityDesc: 'Fala piany rani wszystkie wrogie oddziały.',
        spr: { k: 'h', hair: 'dbrown', hairStyle: 'comb', top: 'navy', cloth: 'suit', tie: 'red', legs: 'navy', item: 'ext', cape: 'red' },
      },
      {
        name: 'Wodzirej z Racą', ability: 'grzmot', abilityName: 'Raca Zgody', quote: '„To nie zadyma, to oprawa!”',
        abilityDesc: 'Raca ląduje w najcenniejszym wrogim oddziale i zabiera mu {pct}% życia.',
        spr: { k: 'h', build: 'big', hairStyle: 'bald', hair: 'black', beard: 'stub', top: 'black', cloth: 'hoodie', scarf: 'red', legs: 'slate', item: 'flare', cape: 'dred' },
      },
      {
        name: 'Komendant Pochodu', ability: 'mobilizacja', abilityName: 'Pospolite Ruszenie', quote: '„Kto nie z nami, ten nie przyszedł z gaśnicą.”',
        abilityDesc: 'Z bocznych uliczek dobiegają posiłki: każdy oddział rośnie o {pct}% (posiłki odchodzą po bitwie).',
        spr: { k: 'h', hat: 'fire', hatC: 'red', beard: 'full', hair: 'dbrown', top: 'dred', cloth: 'uniform', legs: 'navy', item: 'mega', cape: 'red' },
      },
      {
        name: 'Ochotniczka z Wężem', ability: 'okopy', abilityName: 'Kordon Strażacki', quote: '„Tu nie wolno stać. Chyba że jesteś nasz.”',
        abilityDesc: 'Kordon z węży strażackich: +{def} obrony na {rounds} rundy.',
        spr: { k: 'h', build: 'woman', hat: 'fire', hatC: 'amber', hairStyle: 'pony', hair: 'rust', top: 'dred', vest: 1, legs: 'navy', item: 'foam', cape: 'red' },
      },
      {
        name: 'Kapitan Straży', ability: 'siostrzenstwo', abilityName: 'Akcja Ratunkowa', quote: '„Spokojnie, to tylko ćwiczenia. Prawie.”',
        abilityDesc: 'Ratownicy wynoszą rannych z pola: armia odzyskuje {pct}% życia, polegli wracają do szeregu.',
        spr: { k: 'h', build: 'big', hat: 'helmet', hatC: 'amber', beard: 'must', top: 'navy', cloth: 'uniform', armband: 'red', legs: 'navy', item: 'ext', cape: 'dred' },
      },
      {
        name: 'Rzeczniczka Frontu', ability: 'klatwa', abilityName: 'Wszystko jest Prowokacją', quote: '„To pytanie to prowokacja. Ta odpowiedź też.”',
        abilityDesc: 'Wróg traci pewność siebie: wszystkie wrogie oddziały tracą {att} ataku na {rounds} rundy.',
        spr: { k: 'h', build: 'woman', hairStyle: 'long', hair: 'black', top: 'red', cloth: 'suit', legs: 'black', item: 'mega', cape: 'red' },
      },
      {
        name: 'Kierowca Wozu Bojowego', ability: 'przyspieszenie', abilityName: 'Na Sygnałach', quote: '„Czerwone światło to tylko sugestia.”',
        abilityDesc: 'Syreny wyją na całym polu: +{spd} szybkości i +{att} ataku do końca walki.',
        spr: { k: 'h', build: 'big', hat: 'fire', hatC: 'red', beard: 'must', top: 'dred', cloth: 'uniform', legs: 'black', item: 'ext', cape: 'orange', mount: 'moto', mountC: 'red' },
      },
      {
        name: 'Megafonistka Frontu', ability: 'oredzie', abilityName: 'Komunikat przez Tubę', quote: '„RAZ, RAZ! SŁYCHAĆ MNIE W OSTATNIM RZĘDZIE?”',
        abilityDesc: 'Ryk z megafonu odpycha wrogie oddziały pod ścianę.',
        spr: { k: 'h', build: 'woman', hair: 'red', hairStyle: 'pony', top: 'orange', vest: 1, cloth: 'track', legs: 'dred', item: 'mega', cape: 'red' },
      },
    ],
    units: [
      U('gasniczy', 'Gaśniczy z Gaśnicą', 1, { sp: { weaken: 1 }, desc: 'Proszek ABC w oczy: wróg słabiej bije.', spr: { k: 'h', hat: 'fire', hatC: 'red', beard: 'must', top: 'dred', cloth: 'uniform', legs: 'navy', item: 'ext' } }),
      U('ochotnik', 'Ochotnik z Pianą', 2, { r: 1, sp: { line: 1 }, desc: 'Strumień piany trafia dwa oddziały w linii.', spr: { k: 'h', build: 'big', hat: 'fire', hatC: 'amber', top: 'dred', vest: 1, legs: 'navy', item: 'foam' } }),
      U('krzykacz', 'Krzykacz z Megafonem', 3, { sp: { stun: 1 }, desc: 'Ogłusza argumentem — cel może stracić turę.', spr: { k: 'h', build: 'fat', hair: 'black', hairStyle: 'bald', beard: 'stub', top: 'red', cloth: 'hoodie', legs: 'navy', item: 'mega' } }),
      U('husarz', 'Husarz z Gaśnicą', 4, { f: 1, sp: { fly: 1, charge: 1 }, desc: 'Skrzydła niosą nad przeszkodami, szarża boli.', spr: { k: 'h', hat: 'hussar', hatC: 'lgray', top: 'dred', legs: 'dred', item: 'ext', mount: 'horse', mountC: 'red', wings: 1 } }),
      U('dzialo', 'Działo Pianowe', 5, { r: 1, sp: { siege: 1, splash: 1 }, desc: 'Piana zalewa cel i wszystko obok.', spr: { k: 'v', kind: 'cannon', c: 'red', c2: 'white' } }),
      U('woz', 'Wóz Strażacki Prawdy', 6, { t: 1, sp: { charge: 1, unlimRetal: 1 }, desc: 'Na sygnale: szarżuje i oddaje każdy cios.', spr: { k: 'v', kind: 'truck', c: 'red', c2: 'lgray', extra: 'ladder' } }),
    ],
  },
  {
    id: 'pis', name: 'Pisiory', short: 'PIS', color: P.orange, dark: P.rust, symbol: '🐈',
    capital: 'Nowogrodzka', town: 'villa', wall: 'fence',
    desc: 'Żelazny elektorat. Nie ruszy się z miejsca, chyba że do urny albo po przelew. Piechota przetrwa wszystko — nawet trzygodzinne orędzie z powtórką.',
    trait: 'Żelazny elektorat: +{hp}% życia wszystkich jednostek.',
    mods: { hp: 1.215 },
    leaders: [
      {
        name: 'Prezes z Kotem', ability: 'oredzie', abilityName: 'Orędzie', quote: '„Kot się nie myli. Ja też nie.”',
        abilityDesc: 'Wrogie oddziały cofają się pod ścianę, oszołomione przemową.',
        spr: { k: 'h', build: 'old', hair: 'lgray', hairStyle: 'comb', top: 'black', cloth: 'suit', tie: 'dred', legs: 'black', item: 'cat', cape: 'orange' },
      },
      {
        name: 'Ministra od Przelewów', ability: 'mobilizacja', abilityName: 'Plus Pięćset', quote: '„Przelew już poszedł. Głosy też pójdą.”',
        abilityDesc: 'Po przelewie elektorat sam się zgłasza: każdy oddział rośnie o {pct}% (posiłki odchodzą po bitwie).',
        spr: { k: 'h', build: 'woman', hairStyle: 'bun', hair: 'amber', top: 'orange', cloth: 'suit', legs: 'black', item: 'cash', cape: 'rust' },
      },
      {
        name: 'Rzecznik bez Pytań', ability: 'klatwa', abilityName: 'Konferencja bez Pytań', quote: '„Dziękuję, nie będzie pytań.”',
        abilityDesc: 'Wróg słucha komunikatu tak długo, że zapomina, po co przyszedł: wszystkie wrogie oddziały tracą {att} ataku na {rounds} rundy.',
        spr: { k: 'h', build: 'thin', hair: 'black', hairStyle: 'comb', top: 'navy', cloth: 'suit', tie: 'orange', badge: 'white', legs: 'navy', item: 'mega', cape: 'orange' },
      },
      {
        name: 'Senior z Klubu Gazety', ability: 'okopy', abilityName: 'Twierdza Nowogrodzka', quote: '„My tu stoimy od zawsze. I będziemy stać.”',
        abilityDesc: 'Elektorat okopuje się na ławkach: +{def} obrony na {rounds} rundy.',
        spr: { k: 'h', build: 'old', hat: 'beret', hatC: 'dred', hair: 'lgray', beard: 'must', top: 'dbrown', coat: 1, legs: 'ddbrown', item: 'flyers', cane: 1, cape: 'orange' },
      },
      {
        name: 'Kierowca Rządowej Limuzyny', ability: 'przyspieszenie', abilityName: 'Kolumna na Sygnale', quote: '„Ograniczenia prędkości są dla opozycji.”',
        abilityDesc: 'Wszyscy na sygnale: +{spd} szybkości i +{att} ataku do końca walki.',
        spr: { k: 'h', hat: 'cap', hatC: 'black', glasses: 'sun', top: 'black', cloth: 'suit', tie: 'orange', legs: 'black', mount: 'moto', mountC: 'black', cape: 'orange' },
      },
      {
        name: 'Prezes Telewizji', ability: 'grzmot', abilityName: 'Pasek Grozy', quote: '„Po przerwie: dlaczego oni chcą nam zabrać wszystko?”',
        abilityDesc: 'Pasek grozy wbija się w najcenniejszy wrogi oddział i zabiera mu {pct}% życia.',
        spr: { k: 'h', build: 'fat', hair: 'black', hairStyle: 'bald', glasses: 'round', top: 'navy', cloth: 'suit', tie: 'red', legs: 'navy', item: 'phone', cape: 'orange' },
      },
      {
        name: 'Skarbnik z Fundacji', ability: 'fundusze', abilityName: 'Dotacja Celowa', quote: '„Pieniądze się znalazły. Gdzie były, nie pytajmy.”',
        abilityDesc: 'Fundacja sypie groszem: armia odzyskuje {pct}% życia, a do skarbca wpada {gold} zł.',
        spr: { k: 'h', build: 'fat', hair: 'gray', hairStyle: 'comb', top: 'navy', cloth: 'suit', tie: 'red', badge: 'white', legs: 'navy', item: 'cash', cape: 'dred' },
      },
      {
        name: 'Kapelan Kampanii', ability: 'siostrzenstwo', abilityName: 'Kropidło Wyborcze', quote: '„Pobłogosławię, ale najpierw zapiszcie się do koła.”',
        abilityDesc: 'Poświęcenie oddziałów: armia odzyskuje {pct}% życia, polegli wracają do szeregu.',
        spr: { k: 'h', build: 'old', hair: 'white', hairStyle: 'bald', top: 'dgray', coat: 1, tie: 'white', legs: 'slate', item: 'cup', cape: 'purple', scarf: 'red' },
      },
    ],
    units: [
      U('beret', 'Mocherowy Beret', 1, { d: 1, sp: { regen: 1 }, desc: 'Termos z rosołem: co turę leczy rany.', spr: { k: 'h', build: 'old', hat: 'beret', hatC: 'fuchsia', hair: 'lgray', top: 'dbrown', coat: 1, legs: 'ddbrown', item: 'bag', itemC: 'ddbrown', cane: 1 } }),
      U('ulotki', 'Działacz z Ulotkami', 2, { r: 1, dmg: 0.6, sp: { shoot2: 1 }, desc: 'Ulotka w twarz. Druga gratis.', spr: { k: 'h', hair: 'dbrown', hairStyle: 'comb', top: 'dgray', cloth: 'suit', tie: 'red', badge: 'white', legs: 'slate', item: 'flyers' } }),
      U('radny', 'Radny z Kiełbasą Wyborczą', 3, { t: 1, sp: { drain: 1 }, desc: 'Kiełbasa wyborcza: zjada siły wroga.', spr: { k: 'h', build: 'fat', hair: 'black', beard: 'must', top: 'slate', cloth: 'suit', tie: 'red', legs: 'navy', item: 'sausage' } }),
      U('kolumna', 'Rządowa Kolumna', 4, { f: 1, sp: { noRetal: 1, charge: 1 }, desc: 'Immunitet i kogut: nikt nie odda, rozbieg boli.', spr: { k: 'v', kind: 'limo', c: 'black', c2: 'blue', extra: 'siren' } }),
      U('spolka', 'Prezes Spółki z Nominacji', 5, { a: 1, sp: { loot: 1, drain: 1 }, desc: 'Premia za wynik, wynik za premię.', spr: { k: 'h', build: 'big', hair: 'gray', hairStyle: 'comb', glasses: 'round', top: 'black', cloth: 'suit', tie: 'orange', legs: 'black', item: 'clip' } }),
      U('tvrzep', 'Wóz TV Rzepublika', 6, { r: 1, sp: { splash: 1 }, desc: 'Pasek grozy trafia cel i wszystkich obok.', spr: { k: 'v', kind: 'van', c: 'white', c2: 'orange', extra: 'tv' } }),
    ],
  },
  {
    id: 'fem', name: 'Feminazistki', short: 'FEM', color: P.fuchsia, dark: P.purple, symbol: '♀',
    capital: 'Manifestowo', town: 'tent', wall: 'placard',
    desc: 'Szybsze niż ustawa uchwalana w nocy. Siostrzeństwo, rowery i transparenty z hasłami, których nie da się przeczytać z daleka, ale wszyscy i tak wiedzą, o co chodzi.',
    trait: 'Masa krytyczna: +{spd} szybkości wszystkich jednostek, bohaterka chodzi dalej.',
    mods: { spd: 2, cost: 0.912 },
    leaders: [
      {
        name: 'Przewodnicząca Strajku', ability: 'siostrzenstwo', abilityName: 'Siostrzeństwo', quote: '„Siostry, na barykady! I weźcie termosy.”',
        abilityDesc: 'Leczy i podnosi na nogi całą armię.',
        spr: { k: 'h', build: 'woman', hairStyle: 'curly', hair: 'purple', top: 'black', armband: 'red', legs: 'navy', item: 'mega', cape: 'fuchsia' },
      },
      {
        name: 'Koordynatorka Blokady', ability: 'okopy', abilityName: 'Łańcuch Ludzi', quote: '„Siadamy. Nikt nie przejdzie, dopóki nie przyjedzie telewizja.”',
        abilityDesc: 'Oddziały łapią się za ręce: +{def} obrony na {rounds} rundy.',
        spr: { k: 'h', build: 'woman', hat: 'beanie', hatC: 'fuchsia', hairStyle: 'long', hair: 'black', top: 'purple', cloth: 'hoodie', legs: 'black', item: 'sign', itemC: 'fuchsia', cape: 'purple' },
      },
      {
        name: 'Influencerka z Zasięgami', ability: 'mobilizacja', abilityName: 'Zbiórka Followersów', quote: '„Link w bio, siostry. Kto nie przyjdzie, ten odobserwowany.”',
        abilityDesc: 'Na relację z bitwy zbiegają się obserwatorki: każdy oddział rośnie o {pct}% (posiłki odchodzą po bitwie).',
        spr: { k: 'h', build: 'woman', hairStyle: 'mohawk', hair: 'pink', hairC: 'pink', glasses: 'sun', top: 'white', cloth: 'hoodie', legs: 'black', shoes: 'white', item: 'selfie', cape: 'fuchsia' },
      },
      {
        name: 'Kurierka na Ostrym Kole', ability: 'przyspieszenie', abilityName: 'Masa Krytyczna', quote: '„Czerwone? Widziałam zielone.”',
        abilityDesc: 'Wszyscy na rowerach: +{spd} szybkości i +{att} ataku do końca walki.',
        spr: { k: 'h', build: 'woman', hat: 'bike', hatC: 'cyan', hairStyle: 'pony', hair: 'black', top: 'fuchsia', legs: 'black', mount: 'bike', mountC: 'fuchsia', cape: 'purple' },
      },
      {
        name: 'Poetka Slamu', ability: 'klatwa', abilityName: 'Slam Poetycki', quote: '„Twój patriarchat / ma kiepski rym / i jeszcze gorszy plan.”',
        abilityDesc: 'Wróg słucha wiersza do końca: wszystkie wrogie oddziały tracą {att} ataku na {rounds} rundy.',
        spr: { k: 'h', build: 'woman', hat: 'beanie', hatC: 'black', hairStyle: 'long', hair: 'red', glasses: 'round', top: 'black', cloth: 'sweater', legs: 'black', item: 'mega', cape: 'fuchsia' },
      },
      {
        name: 'Bębniarka Naczelna', ability: 'fundusze', abilityName: 'Zrzutka na Bębny', quote: '„Wrzućcie, ile możecie. Bęben sam się nie kupi.”',
        abilityDesc: 'Zrzutka w internecie: armia odzyskuje {pct}% życia, a do skarbca wpada {gold} zł.',
        spr: { k: 'h', build: 'woman', hairStyle: 'curly', hair: 'purple', top: 'purple', legs: 'black', item: 'drum', itemC: 'amber', cape: 'fuchsia' },
      },
      {
        name: 'Prawniczka od Strajku', ability: 'gaszenie', abilityName: 'Pozew Zbiorowy', quote: '„Do zobaczenia w sądzie. W każdym sądzie.”',
        abilityDesc: 'Pozew trafia do wszystkich naraz: wszystkie wrogie oddziały tracą {pct}% życia.',
        spr: { k: 'h', build: 'woman', hair: 'rust', hairStyle: 'long', glasses: 'round', top: 'slate', cloth: 'suit', tie: 'red', legs: 'dgray', item: 'case', itemC: 'dbrown', cape: 'fuchsia' },
      },
      {
        name: 'Raperka z Blokowiska', ability: 'grzmot', abilityName: 'Diss na Żywo', quote: '„Mikrofon jest mój, a twoja kariera już nie.”',
        abilityDesc: 'Bezlitosna zwrotka trafia w najcenniejszy wrogi oddział i zabiera mu {pct}% życia.',
        spr: { k: 'h', build: 'woman', hair: 'pink', hairStyle: 'mohawk', hat: 'beanie', hatC: 'fuchsia', top: 'purple', cloth: 'hoodie', legs: 'dgray', item: 'mega', cape: 'fuchsia', shoes: 'white' },
      },
    ],
    units: [
      U('aktyw', 'Aktywistka z Transparentem', 1, { sp: { unlimRetal: 1 }, desc: 'Nie odpuszcza: oddaje każdy cios.', spr: { k: 'h', build: 'woman', hairStyle: 'mohawk', hair: 'purple', hairC: 'pink', top: 'black', cloth: 'hoodie', legs: 'navy', item: 'sign', itemC: 'fuchsia' } }),
      U('korekt', 'Korektorka Feminatywów', 2, { r: 1, sp: { weaken: 1, noMelee: 1 }, desc: 'Czerwony długopis: poprawia błędy i osłabia wroga.', spr: { k: 'h', build: 'woman', hairStyle: 'bun', hair: 'dbrown', glasses: 'round', top: 'salmon', cloth: 'sweater', dress: 'purple', legs: 'slate', item: 'pen' } }),
      U('rower', 'Rowerzystka Masy Krytycznej', 3, { f: 1, sp: { charge: 1 }, desc: 'Czerwone światło to tylko sugestia.', spr: { k: 'h', build: 'woman', hat: 'bike', hatC: 'green', hairStyle: 'pony', hair: 'red', top: 'fuchsia', legs: 'black', mount: 'bike', mountC: 'cyan' } }),
      U('bebny', 'Bębniarka Batucady', 4, { sp: { stun: 1 }, desc: 'Rytm ogłusza — cel może stracić turę.', spr: { k: 'h', build: 'woman', hairStyle: 'curly', hair: 'red', top: 'purple', legs: 'black', item: 'drum', itemC: 'amber' } }),
      U('cargo', 'Cargo-Bike Kolektywu', 5, { f: 1, dmg: 0.6, sp: { double: 1 }, desc: 'Dwa kursy naraz: atakuje dwa razy.', spr: { k: 'h', build: 'woman', hat: 'beanie', hatC: 'green', hairStyle: 'long', hair: 'amber', top: 'fuchsia', legs: 'black', mount: 'cargo', mountC: 'green2' } }),
      U('platforma', 'Platforma Protestu', 6, { r: 1, dmg: 0.6, sp: { shoot2: 1 }, desc: 'Dwa głośniki po 5 kW — dwa strzały.', spr: { k: 'v', kind: 'stage', c: 'fuchsia', c2: 'purple' } }),
    ],
  },
  {
    id: 'folia', name: 'Foliarze', short: 'FOLIA', color: P.cyan, dark: P.blue, symbol: '📡',
    capital: 'Foliowo', town: 'dome', wall: 'foil',
    desc: 'Foliowo nie ma zasięgu i jest z tego dumne. Leczą się olejkami, a fejki — oraz pociski — odbijają się od folii aluminiowej. Podobno. Tak mówił jeden pan na filmiku.',
    trait: 'Olejki: oddziały regenerują {regen}% życia na turę.',
    mods: { regen: 0.03, cost: 1.01 },
    leaders: [
      {
        name: 'Doktor z YouTube', ability: 'badania', abilityName: 'Własne Badania', quote: '„Zrób własne badania!”',
        abilityDesc: 'Przez 2 rundy wrogie pociski nie trafiają — „bo nie istnieją”.',
        spr: { k: 'h', hat: 'foil', hair: 'dbrown', glasses: 'round', top: 'white', coat: 1, legs: 'slate', item: 'phone', cape: 'cyan' },
      },
      {
        name: 'Szaman Fal Skalarnych', ability: 'grzmot', abilityName: 'Fala Skalarna', quote: '„Nauka tego nie wyjaśni. Ja też nie.”',
        abilityDesc: 'Niewidzialna fala uderza w najcenniejszy wrogi oddział i zabiera mu {pct}% życia.',
        spr: { k: 'h', build: 'old', hat: 'foil', hair: 'white', hairStyle: 'long', beard: 'full', top: 'purple', coat: 1, legs: 'dgray', item: 'dowse', cape: 'cyan' },
      },
      {
        name: 'Bioenergoterapeutka', ability: 'mobilizacja', abilityName: 'Seans Zbiorowy', quote: '„Czuję waszą aurę. Jest za mała. Zaraz urośnie.”',
        abilityDesc: 'Na seans przychodzą nowi wyznawcy: każdy oddział rośnie o {pct}% (posiłki odchodzą po bitwie).',
        spr: { k: 'h', build: 'woman', hairStyle: 'curly', hair: 'red', hat: 'headband', hatC: 'cyan', top: 'green2', coat: 1, dress: 'dgreen', legs: 'dgreen', item: 'oil', cape: 'green' },
      },
      {
        name: 'Znachor z Wahadełkiem', ability: 'siostrzenstwo', abilityName: 'Uzdrawianie Wahadełkiem', quote: '„Wahadełko mówi, że jesteś zdrowy. Wahadełko się nie myli.”',
        abilityDesc: 'Wahadełko kręci się nad rannymi: armia odzyskuje {pct}% życia.',
        spr: { k: 'h', build: 'old', hair: 'white', hairStyle: 'bald', beard: 'full', top: 'green2', coat: 1, legs: 'dgreen', item: 'dowse', cape: 'cyan' },
      },
      {
        name: 'Wujek z Telegrama', ability: 'klatwa', abilityName: 'Fejk Dnia', quote: '„Przekaż dalej, zanim usuną!”',
        abilityDesc: 'Fejk krąży wśród wrogów: wszystkie wrogie oddziały tracą {att} ataku na {rounds} rundy.',
        spr: { k: 'h', build: 'fat', hat: 'cap', hatC: 'dgreen', hair: 'gray', beard: 'stub', top: 'dgreen', cloth: 'hoodie', legs: 'slate', item: 'phone', cape: 'cyan' },
      },
      {
        name: 'Kierowca Kampera Prawdy', ability: 'przyspieszenie', abilityName: 'Ucieczka przed 5G', quote: '„Gazu! Nadajnik nas namierzył!”',
        abilityDesc: 'Wszyscy uciekają przed zasięgiem: +{spd} szybkości i +{att} ataku do końca walki.',
        spr: { k: 'h', hat: 'foil', hair: 'dbrown', beard: 'must', glasses: 'sun', top: 'white', legs: 'slate', mount: 'moto', mountC: 'cyan', cape: 'cyan' },
      },
      {
        name: 'Kapitan Antyszczepionkowy', ability: 'okopy', abilityName: 'Bunkier pod Działką', quote: '„Mam zapasy na trzy apokalipsy i jedną inflację.”',
        abilityDesc: 'Wszyscy chowają się w bunkrze: +{def} obrony na {rounds} rundy.',
        spr: { k: 'h', build: 'big', hat: 'foil', hatC: 'lgray', beard: 'full', hair: 'dbrown', top: 'dgreen', vest: 1, cloth: 'uniform', legs: 'dgreen', item: 'shovel', cape: 'green' },
      },
      {
        name: 'Prezenterka z Radia Prawdy', ability: 'oredzie', abilityName: 'Audycja o Trzeciej w Nocy', quote: '„Słuchacze dzwonią, a ja wiem lepiej.”',
        abilityDesc: 'Monolog na falach długich odpycha wrogie oddziały pod ścianę.',
        spr: { k: 'h', build: 'woman', hair: 'purple', hairStyle: 'curly', hat: 'foil', hatC: 'lgray', top: 'green2', cloth: 'sweater', legs: 'dgreen', item: 'phone', cape: 'cyan' },
      },
    ],
    units: [
      U('folia', 'Pan w Czapce z Folii', 1, { sp: { immune: 1 }, desc: 'Folia blokuje 5G i umiejętności przywódców.', spr: { k: 'h', hat: 'foil', hair: 'dbrown', beard: 'stub', top: 'dgray', cloth: 'sweater', legs: 'navy', stride: 1 } }),
      U('zielarka', 'Zielarka z Olejkami', 2, { r: 1, sp: { regen: 1 }, desc: 'Olejek z czarnuszki: rzuca nim i sama się leczy.', spr: { k: 'h', build: 'woman', hairStyle: 'long', hair: 'green2', hat: 'headband', hatC: 'yellow', top: 'green', coat: 1, dress: 'dgreen', legs: 'dgreen', item: 'oil' } }),
      U('rozdzka', 'Różdżkarz', 3, { d: 1, sp: { pierce: 1 }, desc: 'Wyczuwa żyły wodne i słabe punkty obrony.', spr: { k: 'h', build: 'old', hair: 'white', hairStyle: 'long', beard: 'full', top: 'dbrown', coat: 1, legs: 'ddbrown', item: 'dowse' } }),
      U('chemtrail', 'Łowca Chemtrails', 4, { dmg: 0.6, sp: { double: 1 }, desc: 'Najpierw lornetka, potem dwa ciosy siatką.', spr: { k: 'h', hat: 'cap', hatC: 'dgreen', top: 'green2', cloth: 'uniform', legs: 'dgreen', item: 'binoc' } }),
      U('kamper', 'Kamper z Anteną', 5, { t: 1, sp: { drain: 1 }, desc: 'Antena zasysa energię wroga.', spr: { k: 'v', kind: 'camper', c: 'white', c2: 'cyan', extra: 'antenna' } }),
      U('wieza', 'Wieża Anty-5G', 6, { r: 1, t: 1, sp: { splash: 1, immune: 1 }, desc: 'Anty-fale trafiają obszar. Odporna na „propagandę”.', spr: { k: 't' } }),
    ],
  },
  {
    id: 'janusz', name: 'Januszex', short: 'JANUSZ', color: P.green, dark: P.green2, symbol: '💰',
    capital: 'Pawilon Handlowy', town: 'pavilion', wall: 'sheet',
    desc: 'Pawilon Handlowy: faktura bez VAT-u, umowa bez umowy, a BHP to skrót od „Bierz Hajs, Pracuj”. Atakują jak promocja w czwartek o szóstej rano.',
    trait: 'Wyzysk: +{dmg}% obrażeń wszystkich jednostek.',
    mods: { dmg: 1.27 },
    leaders: [
      {
        name: 'Prezes Janusz', ability: 'premia', abilityName: 'Premia Uznaniowa', quote: '„Jak się nie podoba, to na twoje miejsce jest dziesięciu!”',
        abilityDesc: 'Przez 2 rundy wszystkie oddziały zadają dużo więcej obrażeń.',
        spr: { k: 'h', build: 'fat', hair: 'dbrown', beard: 'must', top: 'white', legs: 'slate', socks: 1, shoes: 'brown', item: 'cash', cape: 'green' },
      },
      {
        name: 'Szwagier z Komisu', ability: 'przyspieszenie', abilityName: 'Turbo z Allegro', quote: '„Bezwypadkowy, tylko lakier inny.”',
        abilityDesc: 'Wszyscy dostają chip-tuning: +{spd} szybkości i +{att} ataku dla wszystkich do końca walki.',
        spr: { k: 'h', build: 'fat', hair: 'black', hairStyle: 'comb', beard: 'must', glasses: 'sun', top: 'dblue', cloth: 'track', legs: 'dblue', shoes: 'white', item: 'phone', cape: 'green2' },
      },
      {
        name: 'Grażyna z Kadr', ability: 'klatwa', abilityName: 'Upomnienie na Piśmie', quote: '„Pan podpisze tutaj, tutaj i tu, gdzie jest napisane, że pan się zgadza.”',
        abilityDesc: 'Wrogowie dostają upomnienie z wpisem do akt: wszystkie wrogie oddziały tracą {att} ataku na {rounds} rundy.',
        spr: { k: 'h', build: 'woman', hairStyle: 'curly', hair: 'rust', glasses: 'round', top: 'purple', dress: 'black', legs: 'black', item: 'clip', cape: 'green' },
      },
      {
        name: 'Kierownik Ochrony', ability: 'okopy', abilityName: 'Monitoring 24h', quote: '„Kamera wszystko nagrywa. Kamera nie działa, ale wy o tym nie wiecie.”',
        abilityDesc: 'Wszyscy pod okiem kamer: +{def} obrony na {rounds} rundy.',
        spr: { k: 'h', build: 'big', hairStyle: 'bald', hair: 'black', glasses: 'sun', top: 'black', badge: 'yellow', legs: 'black', item: 'phone', cape: 'green2' },
      },
      {
        name: 'Handlarz z Allegro', ability: 'fundusze', abilityName: 'Zwrot VAT', quote: '„Faktura na firmę, zwrot na prywatne.”',
        abilityDesc: 'Zwrot podatku: armia odzyskuje {pct}% życia, a do skarbca wpada {gold} zł.',
        spr: { k: 'h', build: 'thin', hair: 'dbrown', hairStyle: 'comb', top: 'orange', cloth: 'track', legs: 'dblue', shoes: 'white', item: 'cash', cape: 'green' },
      },
      {
        name: 'Szef Zmiany na Nocce', ability: 'mobilizacja', abilityName: 'Nadgodziny', quote: '„Kto zostaje po godzinach, dostaje kawę. Rozpuszczalną.”',
        abilityDesc: 'Nocna zmiana dołącza: każdy oddział rośnie o {pct}% (posiłki odchodzą po bitwie).',
        spr: { k: 'h', build: 'fat', hat: 'cap', hatC: 'orange', beard: 'must', hair: 'black', top: 'slate', vest: 1, legs: 'navy', item: 'shovel', cape: 'green' },
      },
      {
        name: 'Pani z Okienka', ability: 'gaszenie', abilityName: 'Brak Pieczątki', quote: '„Nie ten formularz. I nie ta kolejka.”',
        abilityDesc: 'Odsyła wszystkich z kwitkiem: wszystkie wrogie oddziały tracą {pct}% życia.',
        spr: { k: 'h', build: 'fat', hair: 'amber', hairStyle: 'curly', glasses: 'round', top: 'salmon', cloth: 'sweater', legs: 'dgray', item: 'clip', cape: 'orange' },
      },
      {
        name: 'Wujek z Grilla', ability: 'grzmot', abilityName: 'Karkówka z Rusztu', quote: '„Kto nie je, ten nie walczy. Kto je, ten też nie, bo leży.”',
        abilityDesc: 'Płonąca karkówka ląduje na najcenniejszym wrogim oddziale i zabiera mu {pct}% życia.',
        spr: { k: 'h', build: 'fat', hair: 'dbrown', hairStyle: 'bald', beard: 'must', top: 'white', cloth: 'sweater', legs: 'navy', item: 'sausage', cape: 'red', socks: 1 },
      },
    ],
    units: [
      U('smieciowka', 'Pracownik na Śmieciówce', 1, { dmg: 0.6, sp: { double: 1 }, desc: 'Nadgodziny: atakuje dwa razy.', spr: { k: 'h', build: 'thin', hat: 'cap', hatC: 'orange', top: 'slate', vest: 1, legs: 'navy', item: 'shovel' } }),
      U('ksiegowa', 'Księgowa od Optymalizacji', 2, { r: 1, sp: { loot: 1 }, desc: 'Każde trafienie to oszczędność podatkowa.', spr: { k: 'h', build: 'woman', hairStyle: 'bun', hair: 'rust', glasses: 'round', top: 'purple', dress: 'black', legs: 'black', item: 'calc' } }),
      U('bazar', 'Handlarz z Bazaru', 3, { sp: { pierce: 1 }, desc: 'Wciśnie towar przez każdą obronę.', spr: { k: 'h', build: 'fat', hair: 'black', beard: 'must', top: 'dblue', cloth: 'track', legs: 'dblue', shoes: 'white', item: 'bag', itemC: 'black' } }),
      U('ochroniarz', 'Ochroniarz z Marketu', 4, { t: 1, sp: { stun: 1 }, desc: 'Zatrzymanie obywatelskie: cel może stracić turę.', spr: { k: 'h', build: 'big', hair: 'black', hairStyle: 'bald', glasses: 'sun', top: 'black', badge: 'yellow', legs: 'black' } }),
      U('passat', 'Passat 1.9 TDI', 5, { f: 1, sp: { charge: 1 }, desc: 'Niemiec płakał, jak sprzedawał. Rozbieg boli.', spr: { k: 'v', kind: 'car', c: 'gray', c2: 'slate', extra: 'smoke' } }),
      U('bus', 'Bus z Niemiec', 6, { t: 1, sp: { line: 1 }, desc: 'Rozjeżdża dwa oddziały w linii.', spr: { k: 'v', kind: 'bus', c: 'white', c2: 'green2' } }),
    ],
  },
];

// Opisy zdolności jednostek
export const SPEC = {
  big: 'duży: zajmuje 2 pola',
  unlimRetal: 'oddaje każdy cios', noRetal: 'wróg nie oddaje', fly: 'lata nad przeszkodami', double: 'atakuje dwa razy', shoot2: 'strzela dwa razy',
  line: 'trafia też oddział za celem', sweep: 'bije wszystkich wokół', splash: 'strzał obszarowy', stun: '25% szans, że cel straci turę',
  drain: 'wysysa życie', regen: 'leczy się co turę', charge: 'rozbieg: +6% obrażeń za pole', weaken: 'obniża atak celu o 3',
  pierce: 'ignoruje połowę obrony', loot: 'zarabia złoto na obrażeniach', immune: 'odporny na umiejętności przywódców', siege: 'burzy mury', noMelee: 'bez kary wręcz',
};
// opis umiejętności przywódcy z liczbami (parametry: ABIL + nadpisania leader.p)
export function abilityText(L) {
  const P = { ...ABIL[L.ability], ...L.p };
  return L.abilityDesc.replace(/\{(\w+)\}/g, (_, k) => k === 'pct' ? Math.round(P.pct * 100) : String(Math.round(P[k] * 10) / 10).replace('.', ',')); // ułamki z balansu: jedno miejsce po przecinku
}
export const specText = u => Object.keys(u.sp).map(k => SPEC[k]).filter(Boolean).join(', ');

// Neutralni: nie da się nimi grać, pilnują skarbów, krążą po mapie i dają się wynająć w Agencji Pracy Tymczasowej
export const NEUTRAL = {
  id: 'neutral', name: 'Niezrzeszeni', short: 'NIEZRZ.', color: P.lgray, dark: P.gray, symbol: '?', town: 'prl', wall: 'slab', mods: {},
  units: [
    U('golebie', 'Gołębie Miejskie', 1, { f: 1, hp: 0.8, sp: { fly: 1 }, desc: 'Nadlatują znikąd i brudzą wszystko.', spr: { k: 'a', kind: 'pigeons' } }),
    U('dzik', 'Dzik z Osiedla', 2, { hp: 1.2, sp: { charge: 1 }, desc: 'Przyszedł po resztki z kontenera. Został na dłużej.', spr: { k: 'a', kind: 'boar' } }),
    U('kanar', 'Kanar w Tramwaju', 2, { sp: { stun: 1 }, desc: '„Bileciki do kontroli!” — cel zamiera w bezruchu.', spr: { k: 'h', hat: 'cap', hatC: 'navy', top: 'navy', cloth: 'uniform', badge: 'amber', legs: 'navy', item: 'clip', beard: 'must' } }),
    U('bobr', 'Bóbr Budowlaniec', 3, { t: 1, sp: { pierce: 1 }, desc: 'Przegryzie każdą tamę, płot i obronę.', spr: { k: 'a', kind: 'beaver' } }),
    U('kibol', 'Kibol z Racą', 3, { a: 2, dmg: 0.6, sp: { double: 1 }, desc: 'Raca w jednej ręce, szalik w drugiej. Bije dwa razy.', spr: { k: 'h', build: 'big', hairStyle: 'bald', hair: 'black', top: 'black', cloth: 'hoodie', scarf: 'red', legs: 'slate', item: 'flare' } }),
    U('influ', 'Influencer z Ringlightem', 4, { r: 1, sp: { stun: 1 }, desc: 'Oślepia lampą pierścieniową. #wspolpraca', spr: { k: 'h', build: 'thin', hairStyle: 'mohawk', hair: 'amber', hairC: 'amber', glasses: 'sun', top: 'white', cloth: 'hoodie', legs: 'black', shoes: 'white', item: 'ring' } }),
    U('komornik', 'Komornik', 5, { a: 2, sp: { loot: 1, drain: 1 }, desc: 'Zajmuje wszystko, łącznie z punktami życia.', spr: { k: 'h', build: 'fat', hair: 'gray', hairStyle: 'comb', glasses: 'round', top: 'dgray', cloth: 'suit', tie: 'black', legs: 'dgray', item: 'clip' } }),
    U('deweloper', 'Deweloper z Koparką', 6, { t: 1, sp: { sweep: 1, siege: 1 }, desc: 'Zburzy wszystko, co stoi na drodze apartamentowca.', spr: { k: 'v', kind: 'digger', c: 'amber', c2: 'black' } }),
  ],
};
// parametry umiejętności poszczególnych przywódców (nadpisują ABIL) — strojone testem balansu na heksach
const LEADER_P = {
  kod: [{ n: 3 }, { def: 2.3 }, { pct: 0.064 }, { att: 6 }, { pct: 0.061 }, { pct: 0.049 }, { att: 0.4 }, { pct: 0.293 }],
  euro: [{ pct: 0.043 }, { att: 3 }, { att: 0.2 }, { def: 3.3 }, { pct: 0.042 }, { pct: 0.293 }, { pct: 0.068 }, { pct: 0.042 }],
  front: [{ pct: 0.111 }, { pct: 0.482 }, { pct: 0.117 }, { def: 6.1 }, { pct: 0.25 }, { att: 6.1 }, { att: 3.2 }, { pct: 0.132 }],
  pis: [{ pct: 0.05 }, { pct: 0.011 }, { att: 1.4 }, { def: 1.4 }, { att: 4.3 }, { pct: 0.166 }, { pct: 0.043 }, { pct: 0.042 }],
  fem: [{ pct: 0.333 }, { def: 19.5 }, { pct: 0.186 }, { att: 4.9 }, { att: 24.2 }, { pct: 0.35 }, { pct: 0.232 }, { pct: 0.834 }],
  folia: [{ rounds: 3 }, { pct: 0.25 }, { pct: 0.033 }, { pct: 0.08 }, { att: 5 }, { att: 1.6 }, { def: 2.7 }, { pct: 0.109 }],
  janusz: [{ mul: 1.24 }, { att: 5.7 }, { att: 7.3 }, { def: 6.1 }, { pct: 0.2 }, { pct: 0.098 }, { pct: 0.135 }, { pct: 0.595 }],
};
for (const f of FACTIONS) f.leaders.forEach((L, i) => { if (LEADER_P[f.id][i]) L.p = LEADER_P[f.id][i]; });
for (const f of FACTIONS) f.leader = f.leaders[0]; // główny przywódca (opis frakcji, mapa domyślna)
export const FMAP = Object.fromEntries([...FACTIONS, NEUTRAL].map(f => [f.id, f]));
export const UNITS = {};
for (const f of [...FACTIONS, NEUTRAL]) for (const u of f.units) { u.fid = f.id; UNITS[u.id] = u; }
// Ulepszenia (jak w Heroes): każda jednostka frakcji ma wersję „2.0” — lepsze statystyki, wyższa cena
export const UPG = {};
for (const f of FACTIONS) for (const u of f.units) {
  const v = { ...u, id: u.id + '_p', name: u.name + ' 2.0', base: u.id, upg: true, att: u.att + Math.max(1, Math.round(u.att * 0.15)), def: u.def + Math.max(1, Math.round(u.def * 0.15)),
    hp: Math.round(u.hp * 1.2), min: Math.max(u.min, Math.round(u.min * 1.15)), max: Math.max(u.max + 1, Math.round(u.max * 1.15)), spd: u.spd + 1, cost: Math.round(u.cost * 1.3 / 5) * 5,
    shots: u.shots ? u.shots + 4 : 0, desc: u.desc + ' Wersja 2.0: więcej wszystkiego, łącznie z fakturą.' };
  UNITS[v.id] = v; UPG[u.id] = v.id;
}

// Koszt jednostki z mnożnikiem frakcji (strojony testem balansu)
export function unitCost(u) { return Math.round(u.cost * (FMAP[u.fid].mods.cost || 1) / 5) * 5; }

export function traitText(f) {
  const m = f.mods;
  return f.trait
    .replace('{def}', m.def).replace('{hp}', Math.round(((m.hp || 1) - 1) * 100)).replace('{spd}', m.spd)
    .replace('{income}', Math.round(((m.income || 1) - 1) * 100)).replace('{dmg}', Math.round(((m.dmg || 1) - 1) * 100))
    .replace('{ranged}', Math.round((1 - (m.rangedTaken || 1)) * 100)).replace('{regen}', Math.round((m.regen || 0) * 100));
}

// Ekonomia mapy
export const ECON = { townIncome: 1000, heroCost: 2000, startGold: 3000, startRes: { beton: 15, paliwo: 5, lajki: 5 }, townRes: { beton: 1 } };
// Surowce poza złotem: zdobywane z kopalń i stosów na mapie, potrzebne do budowy i jednostek 6. poziomu
export const RES = [
  { id: 'beton', name: 'Beton', icon: '🧱', value: 100 },
  { id: 'paliwo', name: 'Paliwo', icon: '⛽', value: 250 },
  { id: 'lajki', name: 'Lajki', icon: '👍', value: 300 },
];
export const RESN = Object.fromEntries(RES.map(r => [r.id, r]));
export const resText = c => Object.entries(c || {}).filter(([, n]) => n).map(([k, n]) => `${n}${RESN[k].icon}`).join(' ');
// jednostki 6. poziomu kosztują też surowiec: pojazdy paliwo, reszta lajki
export const unitRes = u => u.tier === 6 ? { [u.spr.k === 'v' ? 'paliwo' : 'lajki']: 1 } : {};
// Budynki miasta (jak w Heroes): wymagania, dochód, przyrost. d1..d6 = siedliska jednostek.
export const BUILDINGS = [
  { id: 'd1', tier: 1, cost: 300, req: [] },
  { id: 'd2', tier: 2, cost: 800, req: ['d1'], res: { beton: 5 } },
  { id: 'd3', tier: 3, cost: 1600, req: ['d2'], res: { beton: 8 } },
  { id: 'd4', tier: 4, cost: 3000, req: ['d3'], res: { beton: 10, paliwo: 3 } },
  { id: 'd5', tier: 5, cost: 5000, req: ['d4', 'hall2'], res: { beton: 12, paliwo: 5 } },
  { id: 'd6', tier: 6, cost: 8000, req: ['d5', 'hall3'], res: { beton: 15, lajki: 8 } },
  { id: 'u1', slot: 'd1', upgOf: 'd1', cost: 600, res: { beton: 3 }, req: ['d1'], name: 'Modernizacja', desc: 'Siedlisko w wersji 2.0: można werbować i ulepszać jednostki 2.0.' },
  { id: 'u2', slot: 'd2', upgOf: 'd2', cost: 1200, res: { beton: 5 }, req: ['d2'], name: 'Modernizacja', desc: 'Siedlisko w wersji 2.0: można werbować i ulepszać jednostki 2.0.' },
  { id: 'u3', slot: 'd3', upgOf: 'd3', cost: 2200, res: { beton: 8 }, req: ['d3', 'hall2'], name: 'Modernizacja', desc: 'Siedlisko w wersji 2.0: można werbować i ulepszać jednostki 2.0.' },
  { id: 'u4', slot: 'd4', upgOf: 'd4', cost: 3500, res: { beton: 10, paliwo: 2 }, req: ['d4', 'hall2'], name: 'Modernizacja', desc: 'Siedlisko w wersji 2.0: można werbować i ulepszać jednostki 2.0.' },
  { id: 'u5', slot: 'd5', upgOf: 'd5', cost: 5500, res: { beton: 12, paliwo: 4 }, req: ['d5', 'hall3'], name: 'Modernizacja', desc: 'Siedlisko w wersji 2.0: można werbować i ulepszać jednostki 2.0.' },
  { id: 'u6', slot: 'd6', upgOf: 'd6', cost: 9000, res: { beton: 15, lajki: 6 }, req: ['d6', 'hall3'], name: 'Modernizacja', desc: 'Siedlisko w wersji 2.0: można werbować i ulepszać jednostki 2.0.' },
  { id: 'hall2', res: { beton: 5 }, name: 'Urząd Gminy', cost: 2500, req: ['tavern'], income: 500, desc: 'Ratusz dostaje dobudówkę i +500 zł dziennie. Kolejka do okienka gratis.' },
  { id: 'hall3', res: { beton: 10, lajki: 5 }, name: 'Urząd Marszałkowski', cost: 5000, req: ['hall2', 'bank'], income: 1000, desc: 'Jeszcze więcej biurek: +1000 zł dziennie. Wymagany do siedliska 6. poziomu.' },
  { id: 'tavern', name: 'Bar Mleczny', cost: 500, req: [], desc: 'Tu najmuje się bohaterów i słucha plotek.' },
  { id: 'bank', res: { beton: 5 }, name: 'Kantor u Szwagra', cost: 2500, req: ['hall2'], income: 500, desc: '+500 zł dziennie. Kurs „po znajomości”.' },
  { id: 'horde', res: { lajki: 3 }, name: 'Biuro Werbunku', cost: 1500, req: ['d2'], desc: 'Plakaty, ulotki i darmowa kiełbasa: +50% przyrostu jednostek 1. i 2. poziomu.' },
  { id: 'walls', res: { beton: 15 }, name: 'Mury Obronne', cost: 3000, req: ['d2'], desc: 'Oblegający najpierw muszą rozwalić mur. Konserwator zabytków już protestuje.' },
  { id: 'walls2', res: { beton: 10, paliwo: 5 }, name: 'Fosa i Baszty Narożne', cost: 4000, req: ['walls', 'hall2'], desc: 'Przed murem fosa po remoncie kanalizacji: oblegający muszą się w niej zatrzymać i dostają obrażenia. Dwie dodatkowe baszty strzelają co rundę.' },
  { id: 'guild1', slot: 'guild', res: { beton: 5, lajki: 2 }, name: 'Sztab Wyborczy', cost: 2000, req: ['tavern'], desc: 'Gildia magów po polsku: uczy bohaterów czarów 1. poziomu (chwytów PR) i odnawia im manę.' },
  { id: 'guild2', slot: 'guild', res: { beton: 8, lajki: 5 }, name: 'Agencja PR', cost: 3000, req: ['guild1', 'hall2'], desc: 'Czary 2. poziomu. Spin doktorzy pracują na zmiany.' },
  { id: 'guild3', slot: 'guild', res: { beton: 10, lajki: 10 }, name: 'Centrum Dezinformacji', cost: 5000, req: ['guild2', 'hall3'], desc: 'Czary 3. poziomu. Tu powstają fakty.' },
  { id: 'smith', res: { beton: 3 }, name: 'Warsztat Samochodowy', cost: 1000, req: ['tavern'], desc: 'Machiny wojenne dla bohatera: Wyrzutnia Jajek, Namiot Medyczny, Furgonetka z Ulotkami.' },
  { id: 'market', res: { beton: 5 }, name: 'Bazar pod Ratuszem', cost: 1500, req: ['tavern'], desc: 'Handel surowcami: sprzedaj nadmiar, dokup braki. Kurs ustala szwagier.' },
];
// Czary (jak w Heroes: gildia uczy, bohater płaci maną, moc zależy od poziomu i artefaktów)
// target: enemy / ally / none; wartości liczone w silniku bitwy (battle.js → castSpell)
export const SPELLS = [
  { id: 'fejk', level: 1, cost: 5, target: 'enemy', name: 'Fejk News', desc: 'Rani wrogi oddział: 15 + 10 × moc obrażeń.' },
  { id: 'kompromat', level: 1, cost: 5, target: 'enemy', name: 'Kompromat', desc: 'Wrogi oddział traci 4 ataku do końca bitwy.' },
  { id: 'immunitet', level: 1, cost: 5, target: 'ally', name: 'Immunitet', desc: 'Twój oddział: +4 + moc obrony do końca bitwy.' },
  { id: 'spin', level: 2, cost: 8, target: 'ally', name: 'Spin Doktor', desc: 'Twój oddział: +3 szybkości do końca bitwy.' },
  { id: 'kontrola', level: 2, cost: 8, target: 'enemy', name: 'Kontrola Skarbowa', desc: 'Wrogi oddział: −3 szybkości (min. 1) do końca bitwy.' },
  { id: 'odnowa', level: 2, cost: 8, target: 'ally', name: 'Turnus w Sanatorium', desc: 'Leczy i wskrzesza: 30 + 15 × moc punktów życia.' },
  { id: 'blogo', level: 2, cost: 7, target: 'ally', name: 'Błogosławieństwo Prezesa', desc: 'Twój oddział zawsze zadaje maksymalne obrażenia.' },
  { id: 'hejt', level: 3, cost: 12, target: 'enemy', name: 'Fala Hejtu', desc: 'Rani cel i wszystkich wrogów obok: 20 + 12 × moc.' },
  { id: 'afera', level: 3, cost: 16, target: 'none', name: 'Afera Taśmowa', desc: 'Rani wszystkie wrogie oddziały: 10 + 6 × moc.' },
  { id: 'dezinfo', level: 1, cost: 5, target: 'any', name: 'Dementi', desc: 'Zdejmuje efekty: z wroga premie (obrona, tarcza, błogosławieństwo), z twojego oddziału kary (osłabienie, ogłuszenie).' },
  { id: 'tarcza', level: 2, cost: 8, target: 'ally', name: 'Tarcza Medialna', desc: 'Twój oddział: −30% obrażeń wręcz (+3% za moc, max 50%).' },
  { id: 'oslep', level: 2, cost: 9, target: 'enemy', name: 'Oślepienie Fleszem', desc: 'Wrogi oddział traci następną turę (przy mocy 5+ dwie).' },
  { id: 'remont', level: 3, cost: 12, target: 'none', name: 'Remont Drogowy', desc: 'Tylko przy oblężeniu: ekipa rozkopuje dwa odcinki muru (40% + 5% × moc ich wytrzymałości).' },
  { id: 'golebie', level: 3, cost: 14, target: 'none', name: 'Stado Gołębi z Rynku', desc: 'Przywołuje gołębie (8 + 4 × moc) do walki po twojej stronie. Po bitwie odlatują.' },
  // czary przygody (na mapie): każdy Sztab uczy ich z poziomem budynku
  { id: 'wizja', level: 1, cost: 6, adv: true, name: 'Wizja Lokalna', desc: 'Odkrywa mapę w promieniu 12 pól wokół bohatera.' },
  { id: 'marsz', level: 2, cost: 8, adv: true, name: 'Kawa z Termosu', desc: '+6 punktów ruchu na dziś.' },
  { id: 'portal', level: 3, cost: 15, adv: true, name: 'Portal do Ratusza', desc: 'Przenosi bohatera do najbliższego własnego miasta, w którym nie stoi inny bohater.' },
];
export const SPELLN = Object.fromEntries(SPELLS.map(s => [s.id, s]));
// Artefakty: premie na stałe dla bohatera, który je podniesie
export const ARTS = [
  { id: 'teczka', name: 'Teczka TW', att: 2 }, { id: 'kamizelka', name: 'Kamizelka Odblaskowa', def: 2 },
  { id: 'adidasy', name: 'Adidasy z Bazaru', mp: 3 }, { id: 'kielbasa', name: 'Kiełbasa Wyborcza', morale: 1 },
  { id: 'podkowa', name: 'Podkowa z Passata', luck: 1 }, { id: 'legitymacja', name: 'Legitymacja Partyjna', att: 3 },
  { id: 'immunitet', name: 'Immunitet Poselski', def: 4 }, { id: 'teleprompter', name: 'Teleprompter', power: 2 },
  { id: 'termos', name: 'Termos z Rosołem', mana: 15 }, { id: 'turbo', name: 'Turbo z Allegro', spd: 1 },
  { id: 'krawat', name: 'Krawat od Prezesa', att: 1, def: 1, morale: 1 }, { id: 'mikrofon', name: 'Złoty Mikrofon', power: 3 },
  { id: 'order', name: 'Order Uśmiechu', morale: 2 }, { id: 'zdrapka', name: 'Szczęśliwa Zdrapka', luck: 2 },
];
const ART_TXT = { att: 'atak', def: 'obrona', mp: 'ruch', morale: 'morale', luck: 'szczęście', power: 'moc czarów', mana: 'mana', spd: 'szybkość armii' };
// graal (jak w Heroes): ukryty skarb, mapę odsłaniają obeliski
export const GRAAL = { id: 'graal', name: 'Złoty Kontrakt Rządowy', att: 4, def: 4, power: 3, morale: 2, luck: 2, mana: 20 };
export const artById = id => ARTS.find(a => a.id === id) || (id === GRAAL.id ? GRAAL : null);
// poziomy trudności: start gracza i dochód komputera; od którego dnia AI atakuje stolice
export const DIFF = {
  latwy: { name: 'Łatwy', start: 1.6, ai: 0.8, rush: 15 }, normalny: { name: 'Normalny', start: 1, ai: 1, rush: 11 },
  trudny: { name: 'Trudny', start: 0.7, ai: 1.25, rush: 8 }, ekspert: { name: 'Ekspert', start: 0.5, ai: 1.5, rush: 6 },
};
export const artText = a => Object.keys(ART_TXT).filter(k => a[k]).map(k => `+${a[k]} ${ART_TXT[k]}`).join(', ');
// Umiejętności drugorzędne (jak w Heroes): 3 poziomy, najwyżej 8 na bohatera
export const SKILL_LV = ['', 'podstawowa', 'zaawansowana', 'ekspercka'];
export const SKILLS = [
  { id: 'lucz', name: 'Łucznictwo', txt: l => `+${10 * l}% obrażeń strzeleckich armii` },
  { id: 'ofens', name: 'Ofensywa', txt: l => `+${10 * l}% obrażeń wręcz armii` },
  { id: 'zbroja', name: 'Zbroja', txt: l => `−${5 * l}% obrażeń otrzymywanych przez armię` },
  { id: 'logi', name: 'Logistyka', txt: l => `+${10 * l}% punktów ruchu` },
  { id: 'sciezki', name: 'Znajomość Skrótów', txt: l => `teren spowalnia o ${25 * l}% mniej` },
  { id: 'zwiad', name: 'Zwiad', txt: l => `+${2 * l} pola widoczności` },
  { id: 'przyw', name: 'Przywództwo', txt: l => `+${l} morale` },
  { id: 'fart', name: 'Fart', txt: l => `+${l} szczęścia` },
  { id: 'madrosc', name: 'Mądrość', txt: l => `+${l} mocy czarów` },
  { id: 'mistyka', name: 'Mistycyzm', txt: l => `+${2 * l} many dziennie` },
  { id: 'gosp', name: 'Gospodarka', txt: l => `+${[0, 100, 250, 500][l]} zł dziennie` },
  { id: 'dyplo', name: 'Dyplomacja', txt: l => `bandy chętniej się przyłączają, taniej o ${20 * l}%` },
  { id: 'balist', name: 'Balistyka', txt: l => `koparka oblężnicza ${[1, 1.5, 2, 2.5][l]}× silniejsza` },
  { id: 'taktyka', name: 'Taktyka', txt: l => `przed bitwą rozstawiasz oddziały w ${l + 1} pierwszych kolumnach (gdy rywal ma słabszą taktykę)` },
  { id: 'pomoc', name: 'Pierwsza Pomoc', txt: l => `namiot medyczny leczy ${25 * (1 + l)} pkt życia` },
];
export const SKILLN = Object.fromEntries(SKILLS.map(k => [k.id, k]));
// machiny wojenne z Warsztatu: działają same co rundę
export const MACHINES = {
  wyrzutnia: { name: 'Wyrzutnia Jajek', cost: 2500, desc: 'Co rundę strzela w najcenniejszy wrogi oddział (siła rośnie z atakiem bohatera).' },
  namiot: { name: 'Namiot Medyczny', cost: 750, desc: 'Co rundę leczy najbardziej poturbowany oddział.' },
  furgonetka: { name: 'Furgonetka z Ulotkami', cost: 1000, desc: 'Strzelcy w armii mają nieograniczoną amunicję.' },
};
// rozmiar mapy i warunki zwycięstwa
export const SIZES = { mala: { name: 'Mała', w: 36, h: 28 }, srednia: { name: 'Średnia', w: 46, h: 36 }, duza: { name: 'Duża', w: 60, h: 46 } };
export const GOALS = { podboj: { name: 'Podbój', desc: 'Zdobądź stolice wszystkich rywali.' }, graal: { name: 'Złoty Kontrakt', desc: 'Znajdź Złoty Kontrakt Rządowy (obeliski + kopanie) albo podbij wszystkich.' }, bogactwo: { name: 'Bogactwo', desc: 'Zgromadź 50 000 zł w skarbcu albo podbij wszystkich.' },
  miasta: { name: 'Większość', desc: 'Zdobądź większość miast w kraju.', camp: true }, przetrwaj: { name: 'Przetrwanie', desc: 'Utrzymaj się przy władzy do końca terminu.', camp: true } }; // camp: tylko w kampanii
export const goalDesc = (g, m = {}) => g === 'przetrwaj' ? `Utrzymaj się przez ${m.days} dni: nie strać wszystkich miast i bohaterów. Możesz też podbić wszystkich.` : (g === 'miasta' ? `Miej ${m.towns} miast na koniec dnia (swoje też się liczą) albo podbij wszystkich.` : g === 'bogactwo' && m.gold ? `Zgromadź ${m.gold} zł w skarbcu albo podbij wszystkich.` : GOALS[g].desc) + (m.days ? ` Termin: ${m.days} dni, potem przegrywasz.` : '');
// Kampania: misje po kolei, stałe mapy (seed), fabuła przed i po
// tune: trudność zmierzona grą komputera za gracza (odsetek wygranych od 100% w pierwszej misji do ok. 60–80% w dużych)
export const CAMPAIGN = [
  { name: 'Pierwszy Wiec', fid: 'kod', size: 'mala', opponents: 1, difficulty: 'latwy', goal: 'podboj', seed: 1101, tune: { ai: 0.55, army: 1.8, rush: 25 },
    story: 'Mała gmina, jeden rywal i megafon pożyczony od sąsiada. Komitet musi pokazać, że umie coś więcej niż stać z transparentem. Zdobądź stolicę konkurencji, zanim lokalna gazeta napisze, że was nie ma.',
    outro: 'Gmina zdobyta. Wójt obiecuje, że „przemyśli swoje stanowisko”. Media piszą o „nowej sile”, choć na wiecu było czternaście osób.' },
  { name: 'Interes Życia', fid: 'janusz', size: 'srednia', opponents: 2, difficulty: 'normalny', goal: 'bogactwo', gold: 50000, days: 42, seed: 2202,
    story: 'Prezes Janusz dostał cynk: kto w sześć tygodni zbierze 50 000 zł, ten kupi powiat razem z radą. Na jeziorach podobno leżą paczki bez nadawcy, a na wyspach kopalnie bez właściciela.',
    outro: 'Kasa jest, faktury się zgadzają (prawie). Powiat przechodzi na leasing, a rada dostaje firmowe polary.' },
  { name: 'Prawda Jest pod Ziemią', fid: 'folia', size: 'srednia', opponents: 2, difficulty: 'normalny', goal: 'graal', days: 84, seed: 3303, tune: { start: 1.3, ai: 0.85, army: 1.5, rush: 16 },
    story: 'Wahadełko wskazało: gdzieś w tej krainie zakopano Złoty Kontrakt Rządowy. Obejdź obeliski, złóż mapę i wykop teczkę, zanim zrobią to „oni”. Masz dwanaście tygodni.',
    outro: 'Teczka wykopana. W środku: kontrakt na wszystko i instrukcja obsługi 5G po chińsku. Foliarze ogłaszają, że „od początku mieli rację”.' },
  { name: 'Wielka Koalicja', fid: 'euro', size: 'duza', opponents: 3, difficulty: 'trudny', goal: 'podboj', seed: 4409, tune: { start: 1.5, ai: 0.75, army: 2.5, rush: 18 },
    story: 'Wybory totalne: trzech rywali, wielki kraj i dotacje, które trzeba rozdać szybciej, niż przyjdzie audyt. Zdobądź wszystkie stolice. Bruksela patrzy.',
    outro: 'Kraj zjednoczony pod jedną flagą z gwiazdkami. Pierwsza decyzja nowej władzy: norma krzywizny ogórka dla całej mapy. W remizach już szepczą, że tak tego nie zostawią.' },
  { name: 'Oblężona Remiza', fid: 'front', size: 'mala', opponents: 2, difficulty: 'normalny', goal: 'przetrwaj', days: 35, seed: 5507, tune: { start: 1.5, ai: 2.2, army: 0.6, rush: 10 },
    story: 'Dwie partie naraz uznały, że remiza stoi na „ich” terenie. Wójt obiecał odsiecz za pięć tygodni, bo ma urlop. Zamknij bramę, postaw mury i wytrzymaj, aż wróci z Chorwacji.',
    outro: 'Wójt wrócił opalony i pogratulował sam sobie. Remiza stoi, gaśnice puste, honor pełny.' },
  { name: 'Większość Kwalifikowana', fid: 'fem', size: 'srednia', opponents: 2, difficulty: 'trudny', goal: 'miasta', towns: 5, days: 70, seed: 6606,
    story: 'Referendum rozstrzygnie liczba ratuszy z odpowiednim transparentem. Potrzeba pięciu. Miasteczka neutralne czekają, aż ktoś w końcu zapyta je o zdanie.',
    outro: 'Pięć ratuszy, jedna uchwała i batucada pod każdym oknem. Protokół napisano wyłącznie feminatywami.' },
  { name: 'Ostatnia Kadencja', fid: 'pis', size: 'duza', opponents: 3, difficulty: 'trudny', goal: 'podboj', seed: 7704, tune: { start: 1.2, ai: 0.85, army: 2, rush: 16 },
    story: 'Wszyscy się zjednoczyli, żeby się pokłócić. Trzech rywali, jeden fotel i karczma, która nie zamyka się przed świtem. Po tej kampanii nie będzie już żadnej (do następnej).',
    outro: 'Kraj przejęty, tablice wymienione, fotel wygodny. Za oknem już ktoś zbiera podpisy pod referendum. Koniec kampanii!' },
];
// Bazar: ceny w złocie (sprzedaż / kupno)
export const MARKET = { beton: [50, 200], paliwo: [120, 500], lajki: [150, 600] };

// Nazwy siedlisk każdej frakcji (poziomy 1–6)
export const DWELL = {
  kod: ['Komisariat Dzielnicowy', 'Archiwum z Teczkami', 'Garaż ORMO', 'Klub Ortalionu', 'Parking Nysek', 'Baza Armatek Wodnych'],
  euro: ['Kawiarnia z Avocado', 'Sieciówka Latte', 'Coworking z Hulajnogami', 'Biuro Lobbingu', 'Gospodarstwo z Dopłatą', 'Agencja Płatnicza'],
  front: ['Remiza Ochotnicza', 'Magazyn Piany', 'Studio Krzyku', 'Stajnia Husarii', 'Arsenał Pianowy', 'Garaż Wozów Prawdy'],
  pis: ['Klub Seniora', 'Punkt Ulotkowy', 'Biuro Radnego', 'Rządowy Garaż', 'Rada Nadzorcza', 'Studio TV Rzepublika'],
  fem: ['Kolektyw Transparentów', 'Redakcja Feminatywów', 'Rowerownia', 'Szkoła Batucady', 'Spółdzielnia Cargo', 'Scena Protestu'],
  folia: ['Klub Folii Aluminiowej', 'Zielarnia', 'Pracownia Różdżkarska', 'Obserwatorium Chemtrails', 'Kemping Prawdy', 'Maszt Anty-5G'],
  janusz: ['Agencja Śmieciówek', 'Biuro Rachunkowe', 'Bazar pod Chmurką', 'Firma Ochroniarska', 'Komis Passatów', 'Spedycja z Niemiec'],
};
const TAVERN = { kod: 'Bar Mleczny „Pod Teczką”', euro: 'Bistro Wegańskie', front: 'Bufet w Remizie', pis: 'Karczma Swojska', fem: 'Kooperatywa Kawowa', folia: 'Herbaciarnia Ziołowa', janusz: 'Kebab u Szwagra' };
export function buildingName(f, b) { return b.upgOf ? DWELL[f.id][+b.upgOf[1] - 1] + ' 2.0' : b.tier ? DWELL[f.id][b.tier - 1] : b.id === 'tavern' ? TAVERN[f.id] || b.name : b.name; }
export function buildingDesc(f, b) { return b.upgOf ? `Modernizacja: ${f.units[+b.upgOf[1] - 1].name} 2.0 — lepsze statystyki. Werbunek i ulepszanie w tym siedlisku.` : b.tier ? `Siedlisko: ${f.units[b.tier - 1].name}. Co tydzień +${f.units[b.tier - 1].growth} rekrutów.` : b.desc; }
export const AGENCY = 'Agencja Pracy Tymczasowej';
export const MINES = [
  { id: 'kiosk', name: 'Kiosk Rucho', income: 200 },
  { id: 'betoniarnia', name: 'Betoniarnia „Szwagier i Syn”', res: 'beton', amount: 2 },
  { id: 'zappka', name: 'Żappka 24h', income: 350 },
  { id: 'orlent', name: 'Stacja Orlent', res: 'paliwo', amount: 1 },
  { id: 'trolle', name: 'Farma Trolli', res: 'lajki', amount: 1 },
];
export const mineText = m => m.res ? `+${m.amount}${RESN[m.res].icon} dziennie` : `+${m.income} zł dziennie`;
// obiekty do odwiedzenia (jak w Heroes): premie dla bohatera lub skarbca
export const SITES = {
  silownia: { name: 'Siłownia pod Chmurką', desc: '+1 atak na stałe (raz na bohatera).' },
  kurs: { name: 'Kurs BHP w Remizie', desc: '+1 obrona na stałe (raz na bohatera).' },
  rowery: { name: 'Stacja Rowerów Miejskich', desc: '+6 punktów ruchu (raz dziennie).' },
  dotacje: { name: 'Urząd Dotacji', desc: 'Co tydzień 800 zł i 3 🧱 dla pierwszego, kto przyjdzie.' },
  sondaz: { name: 'Ośrodek Sondaży', desc: '+800 doświadczenia (raz na bohatera).' },
  bank: { name: 'Skarbiec Partii', desc: 'Silnie strzeżony. W środku złoto, surowce, czasem artefakt.' },
  metro: { name: 'Stacja Metra', desc: 'Przenosi do bliźniaczej stacji gdzie indziej na mapie. Bilet ulgowy.' },
  quest: { name: 'Biuro Poselskie', desc: 'Poseł ma prośbę. Spełnij ją, a sowicie się odwdzięczy (z publicznych pieniędzy).' },
  areszt: { name: 'Areszt Śledczy', desc: 'Siedzi tu polityk „w trakcie wyjaśnień”. Uwolnij go, a dołączy do ciebie.' },
  obelisk: { name: 'Słup z Mapą Skarbu', desc: 'Odsłania kawałek mapy, na której zakopano Złoty Kontrakt Rządowy.' },
  mlyn: { name: 'Wiatrak z Dopłat', desc: 'Co tydzień kilka sztuk surowca dla pierwszego, kto przyjdzie.' },
  coach: { name: 'Szkolenie z Coachingu', desc: 'Trener motywacyjny uczy jednej umiejętności (raz na bohatera).' },
  kapliczka: { name: 'Kapliczka Przydrożna', desc: 'Uczy jednego czaru (raz na bohatera).' },
  drzewo: { name: 'Drzewo Wiedzy z Wikipedii', desc: '+1 poziom doświadczenia (raz na bohatera).' },
  ring: { name: 'Ring Gali Freak-Fightów', desc: '+2 atak albo +2 obrona, do wyboru (raz na bohatera).' },
  fontanna: { name: 'Fontanna Życzeń', desc: '+1 szczęścia do najbliższej bitwy.' },
  grill: { name: 'Grill u Sołtysa', desc: '+1 morale do najbliższej bitwy.' },
  stocznia: { name: 'Stocznia w Likwidacji', desc: 'Łódź za 1000 zł i 5 🧱: bohater wsiada od razu. Łodzią dopłyniesz na wyspy, zejście na ląd kończy ruch.' },
};

// tygodnie mają efekty (jak „Tydzień Gryfa” w Heroes, tylko głupsze)
export const WEEKS = [
  { id: 'kielbasa', name: 'Tydzień Kiełbasy Wyborczej', desc: 'Darmowa kiełbasa przyciąga tłumy: +50% przyrostu jednostek 1. poziomu.' },
  { id: 'ustawa', name: 'Tydzień Ustawy Pisanej Nocą', desc: 'Pozwolenia na budowę bez kolejki: budynki tańsze o 25% (złoto).' },
  { id: 'tasmy', name: 'Tydzień Afery Taśmowej', desc: 'Wyciekły nagrania z restauracji: każdy traci 10% złota na prawników.' },
  { id: 'paliwo', name: 'Tydzień Promocji na Paliwo', desc: 'Promocja na Orlencie: każdy dostaje 4 ⛽.' },
  { id: 'debata', name: 'Tydzień Debaty bez Debaty', desc: 'Nikt nie przyszedł, więc bandy na mapie rosną o 25%.' },
  { id: 'paski', name: 'Tydzień Pasków Informacyjnych', desc: 'Paski grozy się klikają: każdy dostaje 4 👍.' },
  { id: 'konferencja', name: 'Tydzień Konferencji bez Pytań', desc: 'Nikt nie zadaje pytań, więc wszyscy szybciej chodzą: +3 ruchu bohaterów.' },
  { id: 'podatek', name: 'Tydzień Nowego Podatku', desc: 'Nowa danina „solidarnościowa”: dochód złota −20% przez tydzień.' },
  { id: 'beton', name: 'Tydzień Betonowania Rynków', desc: 'Wycięto drzewa i wylano beton: każdy dostaje 8 🧱.' },
  { id: 'strajk', name: 'Tydzień Strajku Włoskiego', desc: 'Wszystko zgodnie z przepisami, czyli wolniej: −2 ruchu bohaterów.' },
  { id: 'dotacja', name: 'Tydzień Zaliczki z Unii', desc: 'Przelew przyszedł, rozliczenie za pięć lat: każdy dostaje 1500 zł.' },
  { id: 'grzyby', name: 'Tydzień Grzybobrania', desc: 'Bandy poszły do lasu i nie wszyscy wrócili: są mniejsze o 20%.' },
  { id: 'nabor', name: 'Tydzień Naboru bez Konkursu', desc: 'Stanowiska dla najlepszych szwagrów: +50% przyrostu jednostek 5. i 6. poziomu.' },
  { id: 'sondaz', name: 'Tydzień Sondaży Telefonicznych', desc: 'Dzwonią w porze obiadu, ale każdy bohater czegoś się uczy: +400 doświadczenia.' },
];
// Dylematy tygodnia: czwartego dnia tygodnia ktoś dzwoni. Skutki: gold, res, xp i ruch najlepszego bohatera, morale/szczęście do bitwy, recruits: rekruci 1. poziomu
export const DILEMMAS = [
  { id: 'lobbysta', name: 'Telefon od lobbysty', text: '„Mamy ustawę, wystarczy podpisać. Koperta leży pod wycieraczką”.', opts: [{ txt: 'Podpisuję (+1200 zł, −1 morale)', gold: 1200, morale: -1, out: 'Ustawa przeszła. Wycieraczka też.' }, { txt: 'Nagrywam rozmowę (+500 doświadczenia)', xp: 500, out: 'Nagranie ma sto tysięcy wyświetleń. Lobbysta ma nowy numer.' }] },
  { id: 'rolnicy', name: 'Ciągniki na rondzie', text: 'Rolnicy zablokowali rondo i dowieźli obornik. Chcą rozmawiać.', opts: [{ txt: 'Dopłata (−800 zł, +12 rekrutów)', gold: -800, recruits: 12, out: 'Blokada rozjechana. Część kierowców została na etacie.' }, { txt: 'Objazd przez las (−4 ruchu)', mp: -4, out: 'GPS poprowadził przez cmentarz i dwa podwórka.' }] },
  { id: 'telewizja', name: 'Zaproszenie do studia', text: 'Stacja zaprasza na debatę. Prowadzący już ma nagłówek.', opts: [{ txt: 'Idę (+700 doświadczenia, −1 szczęścia)', xp: 700, luck: -1, out: 'Wypadło nieźle, tylko mikrofon był włączony także po programie.' }, { txt: 'Wysyłam rzecznika (+3 👍)', res: { lajki: 3 }, out: 'Rzecznik mówił godzinę i nie powiedział nic. Sukces.' }] },
  { id: 'cement', name: 'Nadwyżka na budowie', text: 'Szwagier pyta, czy nie wziąć „paru worków, bo i tak się zmarnuje”.', opts: [{ txt: 'Bierzemy (+7 🧱, −1 morale)', res: { beton: 7 }, morale: -1, out: 'Budowa opóźniona o rok. Taras szwagra gotowy.' }, { txt: 'Sprzedaję na boku (+900 zł, −1 szczęścia)', gold: 900, luck: -1, out: 'Kupił je inspektor nadzoru.' }] },
  { id: 'wolontariusze', name: 'Autokar wolontariuszy', text: 'Pod sztabem stoi autokar ludzi, którzy „przyszli za ideą i zupą”.', opts: [{ txt: 'Zupa dla wszystkich (−500 zł, +15 rekrutów)', gold: -500, recruits: 15, out: 'Idea wystygła, zupa była gorąca.' }, { txt: 'Selfie i do widzenia (+2 👍)', res: { lajki: 2 }, out: 'Autokar odjechał do konkurencji, ale zdjęcie wyszło.' }] },
  { id: 'coach', name: 'Trener motywacyjny', text: '„Zamień porażkę w trampolinę! Pierwsza sesja gratis, druga za dziewięćset”.', opts: [{ txt: 'Druga sesja (−900 zł, +1 morale i szczęście)', gold: -900, morale: 1, luck: 1, out: 'Ekipa krzyczy „MOC!”. Sąsiedzi krzyczą co innego.' }, { txt: 'Dziękuję, wolę biegać (+4 ruchu)', mp: 4, out: 'Bohater uciekał przed trenerem dwa kilometry.' }] },
  { id: 'cpn', name: 'Cysterna bez papierów', text: 'Na bocznicy stoi cysterna. Kierowca mówi, że „ona tu zawsze stała”.', opts: [{ txt: 'Tankujemy (+3 ⛽, −1 szczęścia)', res: { paliwo: 3 }, luck: -1, out: 'Paliwo pachnie rzepakiem, ale jedzie.' }, { txt: 'Zgłaszam (nagroda 600 zł)', gold: 600, out: 'Nagroda wypłacona po potrąceniu opłaty za zgłoszenie.' }] },
];

export const MSG = {
  mine: ['{who} przejmuje {what}. Nowy właściciel obiecuje niższe ceny (nie obiecuje).', '{who} zajmuje {what}. Kasa fiskalna nagle „się zepsuła”.', '{what} zmienia szyld. {who} wiesza nowy baner promocyjny.'],
  wall: ['Mur runął! Deweloper już zaciera ręce.', 'Wyłom w murze! Ktoś już stawia tam paczkomat.', 'Mur leży. Konserwator zabytków mdleje.'],
  town: ['{who} zdobywa {what}! Nowa władza zmienia nazwy ulic.', '{who} zajmuje {what}. Pierwsza decyzja: podwyżka parkingów.', '{what} ma nowego gospodarza: {who}. Stare tablice pójdą na złom.'],
  gold: ['Znaleziono {n} zł w kopercie. Nikt się nie przyzna.', 'Skarbonka z napisem „na kampanię”: {n} zł.', 'Dotacja „na rozwój”: {n} zł. Rozwój czego? Nieważne.'],
  win: ['Sondaże oszalały.', 'Wygrana! Media publiczne już piszą, że to sukces rządu.', 'Wróg rozbity. Konferencja prasowa bez pytań o 18:00.'],
  lose: ['Porażka. Oficjalnie: „przegrupowanie strategiczne”.', 'Klęska. Rzecznik twierdzi, że to fejk.', 'Przegrana. Winni są poprzednicy.'],
  kill: ['{u}: oddział rozwiązany. Ogłoszono konkurs na nowy.', '{u} znika ze sceny politycznej.', '{u} odchodzi „na własną prośbę”.'],
};
export function pick(arr, r = Math.random) { return arr[Math.floor(r() * arr.length)]; }
export function fmt(s, o) { return s.replace(/\{(\w+)\}/g, (_, k) => o[k] ?? ''); }

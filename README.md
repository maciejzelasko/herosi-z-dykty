# Herosi z Dykty

Satyryczna przeglądarkowa strategia w duchu klasycznych *Heroes of Might and Magic* (2/3). Siedem frakcji, zero powagi.

## Uruchomienie

```bash
docker compose up -d --build
```

Gra działa pod http://localhost:8081. Bez Dockera wystarczy dowolny serwer statyczny w katalogu projektu, np. `python3 -m http.server`.

Test balansu frakcji (AI kontra AI):

```bash
node js/balance.js 144
```

Testy mapy i komputerowego rywala:

```bash
npm test
```

## Klawisze

Mapa: spacja lub E (koniec dnia), H (następny bohater), M (marsz po wyznaczonej trasie), T (miasto), K (królestwo), S (szybki zapis), strzałki (kamera), kółko myszy albo szczypanie (powiększenie). Bitwa: spacja lub D (obrona), W (czekaj), C (czary), A (auto), Esc (anuluj czar). Wszędzie: X (tempo ×1/×2/×4), Enter (zatwierdź okno), Esc (zamknij okno).

## Co jest w grze

- 7 frakcji, każda z 6 jednostkami (plus wersje 2.0) i 8 przywódcami z własnymi umiejętnościami
- Przegląd królestwa z zakładkami: bohaterowie (cechy, sloty armii, umiejętności, artefakty), miasta (garnizon, rekruci do kupienia), skarbiec (dochód, kopalnie)
- Jeziora z wyspami: Stocznia w Likwidacji sprzedaje łódź, łodzią pływa się po wodzie i wyławia dryfujące paczki; zejście na ląd kończy ruch, łódź zostaje przy brzegu; AI też kupuje łodzie i pływa po wyspy. Na jeziorach czekają piraci i strzeżone paczki: bitwa toczy się na pokładach, bez machin wojennych. Piratów i bohaterów w łodziach można zaatakować z brzegu (abordaż), a z łodzi można zrobić desant na bandę lub bohatera przy brzegu (bitwa na pokładach; po wygranej z bandą bohater schodzi na ląd, łódź zostaje). Część miast neutralnych to porty z jeziorem pod bramą (mapy kampanii bez zmian); miasto z bramą nad wodą można odwiedzić albo oblegać prosto z łodzi (desant kończy ruch, łódź zostaje przy nabrzeżu). Łódź pokonanego zostaje na wodzie
- Kampania: siedem misji, każda inną frakcją, na stałych mapach z fabułą, własnymi celami (podbój, 50 000 zł w 42 dni, większość miast, przetrwanie oblężenia) i terminami; w pierwszej prowadzi samouczek (`js/tutorial.js`); ukończona misja odblokowuje następną, a najbardziej doświadczony bohater przechodzi dalej jako weteran (poziom, umiejętności, czary, artefakty)
- Tawerna (do 3 bohaterów), areszt z więźniami do uwolnienia, zdobywanie miast, panel boczny z bohaterami i miastami
- Edytor map: malowanie terenu (trawa, droga, piasek, woda, las, góry), stawianie obiektów ze strażą, przenoszenie miast i bohaterów, nowe miasta neutralne, zmiana właściciela miasta, zapis własnej mapy i gra na niej; ostrzega, gdy miasta są odcięte
- mapa przygody z mgłą wojny, kopalniami, surowcami, artefaktami, obeliskami i Złotym Kontraktem
- obiekty do odwiedzenia jak w Heroes: wiatrak (surowce co tydzień), szkolenie z coachingu (umiejętność), kapliczka (czar), drzewo wiedzy (poziom), ring (atak lub obrona), fontanna i grill (szczęście i morale do bitwy)
- wymiana artefaktów przy spotkaniu bohaterów, zwalnianie bohaterów, sondaż przy barze w tawernie (ranking partii)
- miasta z budową, siedliskami, Sztabem Wyborczym (czary), bazarem i warsztatem
- bitwy na heksach z animacjami (kołysanie przy chodzie, zamach i cios, odrzut przy strzale, przewracanie się poległych, oddech w spoczynku): czary, morale, szczęście, machiny wojenne, umiejętność Taktyka (rozstawianie przed bitwą)
- duże jednostki (wszystkie pojazdy) zajmują 2 heksy, jak w Heroes 3
- oblężenia: mury, brama, koparka, baszty (z Fosą i Basztami Narożnymi trzy), fosa zatrzymująca oblegających, czar Remont Drogowy
- poziomy trudności, rozmiary map, warunki zwycięstwa, zapis gry, dźwięk i muzyka
- komputerowy rywal broni zagrożonych miast, ucieka przed silniejszym bohaterem, zbiera wojsko u głównego bohatera, a na dużej mapie wystawia trzech
- mapy układane jak plansze strategii z lat 90.: dziewięć krain rozdzielonych górami i lasem, drogi między miastami, przejścia pod strażą, budynki przy drogach (nigdy na nich) i dojście do każdego miejsca
- bohater pamięta cel: trasa na kilka dni wraca każdego ranka, wystarczy „Idź”
- krainy mają różne podłoża (łąka, pustynia, śnieg, step); wyspy mają co najmniej 3×3 pola i wolny brzeg dokoła nagrody, a puste ślepe zaułki zarastają
- obwódki na mapie: żółta = do zabrania, biała = budynek, kolor gracza = zajęte, ciemna = straż; klawisz N albo 🏷️ podpisuje wszystkie obiekty
- miasto: klik w jego budynek na mapie otwiera widok miasta; Zamek przy bramie kupuje wszystkie jednostki (suwak albo „Kup wszystko”), Ratusz buduje
- ekrany mają adresy (`#/menu`, `#/kampania/2`, `#/mapa`, `#/miasto/3/zamek`, `js/router.js`): Wstecz zamyka okno, miasto, a na końcu grę; odświeżenie strony wraca do gry z tej karty, w bitwie do chwili tuż przed nią
- gra na zmianę dla 2–4 osób przy jednym komputerze: osobna mgła, zasłona między turami, wiadomości z tur innych, wspólnie rozgrywane bitwy
- zapisy: trzy miejsca, autozapis z początku dnia i plik do przeniesienia gry na inne urządzenie; odświeżenie w bitwie wraca do chwili tuż przed nią
- wydarzenia tygodnia i dylematy: czwartego dnia tygodnia ktoś dzwoni z propozycją (`DILEMMAS` w `js/data.js`)
- bandy stają do bitwy w 2–4 oddziałach; w bitwie kursor na wrogu pokazuje jego zasięg, pole twojego ciosu, straty i odwet, a na telefonie robi to pierwsze stuknięcie (drugie atakuje)
- na mapie kursor podaje ocenę zagrożenia dla wybranego bohatera, skrzynia daje wybór: złoto albo doświadczenie, a koniec dnia przypomina o bohaterze, który się nie ruszył
- Ratusz pokazuje najpierw to, co można dziś zbudować, i ile czego brakuje; z Bazarem brakujące surowce dokupuje się jednym przyciskiem, komputerowy rywal też tak robi
- przed bitwą sondaż szans (do 15 próbnych rozgrywek), a po szybkiej bitwie z komputerem można ją rozegrać od nowa ręcznie
- koniec gry: wykres siły wojsk dzień po dniu, punkty z tytułem i Galeria sław (`js/ending.js`, `js/score.js`)

Kod: `js/main.js` (mapa, bitwa, menu), `js/town.js` (miasto), `js/editor.js` (edytor), `js/map.js` (reguły mapy i komputerowy rywal), `js/battle.js` (reguły bitwy). Testy uruchamiają się na GitHubie po każdym wypchnięciu.

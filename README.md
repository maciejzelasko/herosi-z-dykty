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

## Co jest w grze

- 7 frakcji, każda z 6 jednostkami (plus wersje 2.0) i 6 przywódcami z własnymi umiejętnościami
- mapa przygody z mgłą wojny, kopalniami, surowcami, artefaktami, obeliskami i Złotym Kontraktem
- miasta z budową, siedliskami, Sztabem Wyborczym (czary), bazarem i warsztatem
- bitwy na heksach: czary, morale, szczęście, machiny wojenne, oblężenia
- poziomy trudności, rozmiary map, warunki zwycięstwa, zapis gry, dźwięk i muzyka

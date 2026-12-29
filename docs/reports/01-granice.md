# 01 · Granice kompilacji

28 grudnia 2026 · PB-001–004 · `d805ebe`, `7c5072e`, `2f5f629`, `eea1283`

## Prace i problemy

Samo sprawdzenie nazw zmienionych plików nie wykrywa dodatkowej linii
w dozwolonym pliku. Dodano kontrolę zawartości w drugim indeksie Git,
weryfikację dokumentacji, Dockerfile, Compose, manifestu i czystości
submodułu. Wykrywane są również ścieżki ignorowane. Zmiany dotyczą
wyłącznie kopii jednorazowej. Kontrola wejść frontendu odrzuca m.in.
JWT z rolą `service_role`.

## Dowody i stan

- `node --test tests/manifest.test.mjs tests/public-config.test.mjs tests/sources.test.mjs tests/guard.test.mjs`
  sprawdza zamknięty wykaz, niedozwolone podmiany i stosowanie zmian.
- Osiem SHA porównano z `git ls-remote`. W klonie testowym cofnięto
  wskaźnik Patron i jeden MCP. Synchronizacja zmieniła wyłącznie gitlink
  i `sources.lock.json`. Kolejne uruchomienie nie zmieniło drzewa.
- `git -C patron status --short --ignored` dał pusty wynik.
  Upstream był na `85165264719ec9ba2d8bba3246323671fa19810b`.

Dalszy krok obejmował weryfikację dopuszczonych zachowań w runtime
i potwierdzenie, że zmiany w instrukcjach zatrzymują kolejne wydania.

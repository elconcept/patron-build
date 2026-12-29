# 03 · Budowa i testy obrazów

28 grudnia 2026 · PB-008–011 · `1d2faac`, `836aba7`, `f87f5d7`, `2c16b49`

## Próba na czystym upstreamie i rozwiązania

1. Na `8516526` instalacja `better-sqlite3` nie znalazła binariów dla
   Node 20.20.2 ani Pythona do kompilacji. `eu-compliance` używa
   `node:sqlite` z Node 22.5+. Po zgodzie oba etapy backendu używają
   `node:22-bookworm-slim`. Oba `npm ci` przeszły bez dodatkowego toolchainu.
2. Czysty frontend zgłosił TS2307 w wierszu 17 testu
   [z commita 4588598](https://github.com/matematicsolutions/patron/commit/458859855c920c77e00f46ca637ea1cecd959f65).
   Plik istnieje w Git, ale Compose udostępnia tylko katalog `frontend/`.
   Potwierdzenie błędu spełniło warunek zgody. Skopiowano niezmieniony
   `backend/src/lib/builtinWorkflows.ts` do tymczasowego kontekstu i etapu
   builder. Pozostały Node 20, oryginalny test i TypeScript.
3. Liczby MCP w starszych opisach różnią się od aktualnego bundlera.
   Jego `--check` odrzucił niepełny zestaw, a potem przyjął komplet siedmiu.
   `eu-compliance` zawiera pobrany korpus i bazę przechodzącą SQLite quick_check.

## Dowody i ograniczenia

`bash tools/build.sh` z publicznymi wartościami testowymi zbudował oba
obrazy. `bash tools/smoke.sh` sprawdził UID 1100, HTTP, CSP, trzy warianty
katalogu, uwierzytelnienie i operacje S3 na loopbacku bez sieci zewnętrznej.
Plik wejściowy z buildera nie trafił do obrazu końcowego. Siedem MCP
wystartowało, sześć udostępniło 22 narzędzia. `eu-sparql` pozostał
w `human_review` z powodu pola `license` w opisie `search_gdprhub`.
Decyzja należy do operatora.

Wyniki `npm audit` dla MCP obejmowały krytyczne ostrzeżenia dotyczące
`cross-spawn` i w EUREKA również `proxy-addr`. Platformą jest Linux amd64,
konektory używają stdio. Pełnej oceny ryzyka zależności nie wykonano.
Frontend zgłaszał ostrzeżenia `EBADENGINE` na Node 20. Nie zmieniano wersji
zależności ani reguł bramy. Do wykonania pozostała weryfikacja publikacji.
Nie używano realnych kluczy operatora, Supabase ani MinIO.

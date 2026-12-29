# 43 · Zakres sumy receptury

29 grudnia 2026 · PB-059 · [stan wejściowy](https://github.com/elconcept/patron-build/commit/bb8b86d33e16c5a0b30152ab800be80c794315e7)

Testy przygotowane przez subagenta openrouter/free ujawniły trzy błędy.
Suma pomijała runtime, obie komendy przed wykonaniem kodu miały
niepełną listę, a push zmian Compose i runtime nie wyzwalał przebiegu.
Potwierdziłem je niezależnie. Rozszerzyłem [kontrolę](../../tools/guard.mjs),
[workflow](../../.github/workflows/patron.yml), przypisania właściciela
i [instrukcję audytu](../publishing.md).

Po zmianie przeszło 10/10 testów kontroli i workflow. W kopii Git osobno
zmieniłem wejścia runtime, w tym pliki bazy oraz bramy, Compose, skrypty
budowy i rejestr zgód. Każda zmiana wpłynęła na sumę. Zmiana gitlinka,
ośmiu SHA i manifestu wydania nie zmieniła sumy. Wynik komendy Git
z workflow oraz `node tools/guard.mjs --recipe` był zgodny. Lokalny
`npm run verify` przeszedł 126 testów, w tym 11 kontroli wyników MCP
z równoległego PB-063, i HARDGATE.

Wartość w GitHub Actions pozostała bez zmian. Model z dostępem
administracyjnym może technicznie zmieniać ustawienia repozytorium.
CODEOWNERS nie wymusza oddzielenia ról. Końcowa receptura wymaga
niezależnego przeglądu i decyzji właściciela. Trwa przygotowanie
odbioru obu digestów przed promocją.

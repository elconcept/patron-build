# 36 · Trzy etapy redakcji pisma

29 grudnia 2026 · PB-055 · [poprzedni etap](https://github.com/elconcept/patron-build/commit/0059641c0e3a315601c640ad9882c93306f2bae5)

Rozdzielono PB-041 na mniejsze karty w [planie](../../backlog/docs/Plan-Compose-i-E2E.md).
Zadanie przygotowania [próby redakcji](../../tests/e2e/skills.mjs)
przekazano subagentowi z openrouter/free. Przy przeglądzie wzmocniono
kontrolę nowego wpisu audytu, kompletności listy, zachowania kwoty oraz
zgodności ostatniego etapu z odpowiedzią końcową.

W lokalnym Compose porównano katalog uruchomionego obrazu z GET /skills.
Do POST /draft/refine przekazano krótkie wezwanie do zapłaty, identyfikator
sprawy oraz model openrouter/openrouter/free. Recenzent, adwokat
i pisz-po-ludzku zwrócili kolejno trzy niepuste teksty z kwotą 4287 zł.
Końcowa treść była zmieniona. Po żądaniu powstał dokładnie jeden nowy
wpis defense.pipeline.run zgodny z operatorem, modelem, kolejnością
i długościami tekstów. Nie pominięto żadnej umiejętności.

Pierwsza próba zwróciła HTTP 500. Zachowane dane nie pozwalają rozstrzygnąć
przyczyny. Podczas dalszych prób wystąpił też HTTP 200 z pustym wynikiem
recenzenta. Kod Patrona w tej sytuacji przenosi poprzedni tekst do kolejnej
fazy. Test zatrzymał się na pustym wyniku. Skrócono syntetyczny przykład
i sprecyzowano oczekiwany format. Nie zmieniano kodu Patrona ani zasad
wyboru modeli. Czas i treść odpowiedzi routera nie są stałe.

Przeszło 114 testów npm run verify oraz HARDGATE. Kolejne karty obejmują
tabele, przepływy asystenta i sprawdzenie źródeł orzecznictwa. Odbiór
całej pary z Hub pozostaje otwarty.

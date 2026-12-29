# 23 · Akceptacja eu-sparql i Repertorium

29 grudnia 2026 · PB-034 · [stan wejściowy](https://github.com/elconcept/patron-build/commit/c7781ffb8423e2d936250a9650c825bb69a6d5ee)

## Obserwacja i rozwiązanie

W odizolowanym backendzie Patron uruchomiono natywną aktywację
Repertorium PL. Skan po wznowieniu procesu potwierdził dwie decyzje
human_review. eu-sparql zgłasza license w opisie search_gdprhub.
Pierwsza wersja testów DeepSeek zakładała dla Repertorium tylko
ostrzeżenie o serwerze spoza listy. Skan wykazał dodatkowo sześć
opisów narzędzi z nazwami pól spoza schematów wejścia.

[Konfigurator](../../runtime/connectors.mjs) sprawdza zamknięty zestaw
obu definicji, pochodzeń i ostrzeżeń przed pierwszym zapisem. Rozpoznaje
jedynie informację o pierwszym skanie i te konkretne rozbieżności.
Wykorzystuje istniejące API operatora, odczyt stanu po restarcie i
audyt Patron. Nie wystawia klucza instalacji. Wbudowana lista czatu
Repertorium nadal obejmuje cztery operacje odczytu.

## Dowody i kolejne próby

Porównano kształt odpowiedzi z obrazu i skróty w kolejnych skanach.
Uzupełniono testy o zmianę samego pola ostrzeżenia przy identycznej
nazwie narzędzia. Początkowo oba serwery przechodziły błędnie, po
zawężeniu następuje odmowa. Lokalnie node --test tests/connectors.test.mjs
zaliczył 7 prób, w tym brak zapisu przy błędzie drugiego skanu.
Dwuetapowe API i restart sprawdzono tu na atrapach. PB-035 obejmuje
właściwy zapis w audycie i na wolumenie, a PB-040 użycie narzędzi.
Bez publikacji lub zmian hosta.

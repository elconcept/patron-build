# 51 · Kontrola kompletu odpowiedzi MCP

29 grudnia 2026 · PB-064 · [stan wejściowy](https://github.com/elconcept/patron-build/commit/954d8b35e3089a392f65a052bd34fb662adeeda2)

[Próba w backendzie](../../tests/e2e/reads.cjs) sprawdza każdą z siedmiu
usług z katalogu oraz `repertorium__search_law`. Zapytanie o sygnaturę
I CSK 1049/14 wymaga w odpowiedzi także daty 2016-01-22 i oznaczenia
sądu lub dokumentu. Te fakty potwierdziłem w [API SAOS](https://www.saos.org.pl/api/judgments/244282).
Kształt odpowiedzi Repertorium wymaga jeszcze próby z aktywną instalacją.

Subagent openrouter/free przygotował testy [kontroli wyniku](../../tests/e2e/mcp.mjs).
Zwykły parser JSON mógłby zaakceptować powtórzenie pola. Odbiorca porównuje
cały wiersz z oczekiwaną postacią ośmiu nazw i wartości logicznych.
Na zewnątrz przekazuje wyłącznie nazwy znanych operacji i wynik. Błąd
protokołu lub dowolna wartość inna niż prawda zatrzymuje odbiór.

Przeszły 22 testy odczytów i kompletności. Prawdziwy backend lokalny
oddał siedem sukcesów i brak aktywnego Repertorium. Kontrola odrzuciła
ten wynik, zgodnie z oczekiwaniem. Nie ponowiono rejestracji. PB-040
pozostaje otwarte do pozytywnej próby wszystkich ośmiu usług.

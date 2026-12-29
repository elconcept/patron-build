# 41 · Wbudowane szablony tabel

29 grudnia 2026 · PB-058 · [stan wyjściowy](https://github.com/elconcept/patron-build/commit/d5db8f857df2f06d6948964c2e496723df6de62b)

Subagent openrouter/free przygotował [próbę szablonów](../../tests/e2e/templates.mjs).
Zastąpiłem przepisywaną listę kolumn odczytem definicji jako danych
z submodułu. Zostawiłem zamknięty wykaz 11 identyfikatorów. Odrzucono
cztery uszkodzone katalogi. Porównanie całych obiektów obejmuje kolejność,
format, tagi i pełne instrukcje. Playwright sprawdził również pozycje własne.

Po kilku seriach prób na jednym stosie końcowy formularz zwrócił HTTP 429.
Przy każdym otwarciu lista dokumentów wywołuje dodatkowy odczyt dla każdej
sprawy. [Test przeglądarkowy](../../tests/e2e/web.mjs) sprawdza zapas
żądań przez lokalną bramę przed otwarciem formularza. Czeka najwyżej raz
na serwerowy RateLimit-Reset. Nie odtwarza POST. W siedmiu próbach
granicznych sprawdziłem odnowienie, brak sesji i błędne nagłówki.

Lokalny przebieg na istniejącym stosie po dziesiątym szablonie odczekał
wskazane 788 sekund z sekundą zapasu. Potwierdzono wszystkie 11 zapisów
HTTP 201 i 166 kolumn w UI i API, później utworzenie sprawy i odczyt po
odświeżeniu. Weryfikacja etapu obejmowała 114 testów `npm run verify`
i HARDGATE. Generowanie treści komórek potwierdza [PB-056](37-tabele.md).
Odbiór wersji HTTPS i pary na Hub pozostaje do wykonania.

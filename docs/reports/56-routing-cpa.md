# 56 · Routing w CPA i faktyczne modele

30 grudnia 2026 · PB-073, PB-074 · [stan wejściowy](https://github.com/elconcept/patron-build/commit/d606d38a5a56027704f0175385b906a51a805962)

W odrębnej instancji CPA 8.1.40 z biblioteką Model Router 0.8.3 i lokalnymi
dostawcami przeszło 13 prób kolejności żądań i 8 kombinacji protokołu ze
strumieniem i bez. HTTP 429 kierował żądanie do kolejnego przydziału,
a następnie modelu i rezerwy. Błędy 400 i 422 zatrzymywały żądanie,
przerwanie po pierwszym fragmencie nie wywoływało drugiego dostawcy.
Dodatkowe rundy powtarzały ostatniego dostawcę po 503. Ustawiłem zero
dodatkowych rund i pozostawiłem wszystkie dostępne konta pierwszej rundy.

Zapisałem [profile i trasy](../models.md) przez EZCPA z kontrolą wersji
konfiguracji. Zastąpiłem konkurujące decyzje wtyczek jednym routerem
priorytetowym, rotacją wśród równych przydziałów i zachowaniem sesji.
Zachowałem dotychczasowe aliasy automatyczne oraz źródła darmowe.
Usunąłem konflikt reguł domyślnych z jawnym poziomem rozumowania.
W izolowanej próbie Neon dostawał HIGH mimo XHIGH i LOW. Po zmianie
wszystkie trzy przypadki, w tym brak wyboru, mają oczekiwane wartości.
Również jawne HIGH dla GLM pozostaje bez zmian przy domyślnym medium.

Wszystkie cztery profile agentów zaliczyły test wywołania funkcji i odczytu
wyniku w drugiej turze. Oba projekty Vertex obsłużyły po cztery udane żądania.
Helium w AI Studio zwrócił 503, przełączenie na Hydrogen powiodło się.
Potwierdziłem też rzeczywiste narzędzia przez Copilot Fusion. Druga
pozycja Copilota zwróciła 503 i nie weszła do konfiguracji.

| Trasa | Fizyczna odpowiedź w lokalnej próbie na syntetycznej klauzuli |
|---|---|
| Astra | Codex Astra 6.3 MAX |
| Opus | Antigravity Opus 5.5 High przy niedostępności źródła 5.6 |
| Gemini | Vertex Neon XHIGH po korekcie reguły |
| Grok | Grok 4.7 XHIGH |
| DeepSeek, GLM | Nemotron 3 Ultra 550B Free |

Dla dwóch ostatnich tras pierwsza próba wyczerpała pule. Coarena zgłosiła 503,
wybrane modele bezpłatne 429, dwie wtyczki przekazały limit jako 502.
Cztery dalsze rezerwy przeszły próbę narzędzia w dwóch turach. Po dodaniu
ich na końcu listy obie trasy poprawnie odpowiedziały przez Nemotron.
To nie potwierdza dostępności pierwotnego modelu.

Odczyt po zapisie potwierdził wszystkie trasy, zachowanie wcześniejszych
kluczy i działanie katalogów. Sprawdziłem sumy prywatnych kopii ustawień.
Do cofnięcia służy kopia sprzed routingu na hoście. Dalej PB-075 oraz
PB-046–047 obejmą klienty, wydzielony klucz, selektor i pełne ścieżki
przełączeń. Test dotyczy lokalnej usługi CPA. Bez publikacji, wdrożenia
i połączenia z runnerem.

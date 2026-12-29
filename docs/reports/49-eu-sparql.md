# 49 · Akceptacja eu-sparql i siedem odpowiedzi MCP

29 grudnia 2026 · PB-066 · [punkt wyjścia](https://github.com/elconcept/patron-build/commit/612a77894d28bb7905b250c574993334a346e031)

W lokalnym Compose porównałem skan `human_review` z zatwierdzonymi
wartościami w [konfiguratorze](../../runtime/connectors.mjs). Sama lista
konektorów nie wystarczała. Dla eu-sparql w Ring 1 może pomijać pole
`gateway` nawet przy brakującej decyzji. API Operatora pokazało
`missing`, a audyt początkowo nie zawierał decyzji. Po sprawdzeniu
skrótu, pochodzenia i ostrzeżenia search_gdprhub wysłałem jedną akceptację.
Błąd połączenia po restarcie i poprawkę opisuje [raport 48](48-polaczenia-konfiguratora.md).

Po kolejnych restartach plik decyzji zachował skrót. Skan wskazał
`approved`. [Kontrola](../../tests/e2e/bootstrap.mjs) potwierdziła jedną
decyzję z właściwym operatorem, skanem, pochodzeniem i rodzajem czynności.
Odrzuciła brak wiersza, duplikat, nieudany zapis, inne źródło, zmianę
pochodzenia, inny skrót oraz innego aktora.

`eu-sparql__search_by_celex` potwierdził [rozporządzenie 2016/679](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32016R0679),
datę 2016-04-27 i typ REG. W jednej próbie przez `runMcpTool` przeszło
siedem z siedmiu odczytów, w tym [sześć z raportu 47](47-szesc-odczytow.md).
Przeszły też 24 testy odczytów i decyzji. Zachowano regułę weryfikacji
obu serwerów przed zapisem w pełnym konfiguratorze. Nadal trzeba potwierdzić
aktywację i odczyt Repertorium oraz wykonać odbiór pary z Hub.

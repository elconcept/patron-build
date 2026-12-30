# 55 · Katalog roboczy i weryfikacja etapów

30 grudnia 2026 · PB-076, PB-077 · [stan wejściowy](https://github.com/elconcept/patron-build/commit/e6faf3b7bf40bfda23cd2e8b8d3e3aa16a82d486)

Mały dysk systemowy przechowywał również źródła i pamięć podręczną budów.
Przeniosłem repozytorium z historią, submodułem, zmianami w toku i plikami
prywatnymi na udział roboczy. Ustawiłem go jako katalog domyślny projektów
w T3 Code, bez dodatkowego poziomu dla właściciela. Zachowałem identyfikator
projektu oraz dowiązanie ze starej ścieżki dla aktywnych procesów.

Przed usunięciem duplikatu porównałem zawartość obu katalogów z sumami plików,
HEAD, indeks, diff oraz status. Kontrola Git w obu repozytoriach przeszła.
W trzech prywatnych konfiguracjach zaktualizowałem lokalizację wejść.
Ponowny odczyt projektu i ustawień T3 potwierdził zmianę, prawa katalogu
i plików wynoszą odpowiednio 0700 i 0600. 11 usług testowych zgłasza
zdrowie. Oba testy warsztatu przeszły. Po usunięciu kopii i oczyszczeniu
cache budów i pakietów przybyło około 10 GiB na dysku systemowym.
Wolumeny danych i używane obrazy pozostały na miejscu.

[Plan](../../backlog/docs/Plan-Compose-i-E2E.md) oddziela źródła od
przyszłego stosu w Portainerze. Potwierdziłem dostęp do docelowego
środowiska przez MCP odczytem listy środowisk. Nie zmieniałem stosów.
Na polecenie właściciela testy kart obejmują konkretną zmianę i odmowę,
regresja przypada na zamknięcie kamienia, a pełny odbiór na pobraną
parę obrazów. Zaktualizowałem procedury i rejestr zgód. Usunąłem
zalecenie korzystania z niedostępnego przydziału wykonawcy.

To etap lokalny. Nie nastąpiła publikacja ani wdrożenie. Pozostają
konfiguracja i próby CPA, weryfikacja receptury oraz odbiór obrazów.
Połączenie z Actions przez Tailscale nadal zależy od wyniku PB-043.

# 16 · Plan uruchomienia i testów

29 grudnia 2026 · PB-027 · [stan wejściowy](https://github.com/elconcept/patron-build/commit/25db4488131da7057e86eb9b6e046b3b7513f7be)

## Praca i wyniki

Polecenie dostępne w projekcie przez npm było niedostępne w czystej
powłoce poza repozytorium. Zainstalowano systemowe Backlog.md 2.1.1.
Wersja z katalogu tymczasowego z minimalną zmienną PATH oraz wersja
projektowa są identyczne. CLI utworzyło [plan](../../backlog/docs/Plan-Compose-i-E2E.md),
cztery kamienie milowe i 21 kart PB-027–047. Polecenie
`backlog task flow --plain` pokazuje zależności.

Uproszczono README oraz sprawdzono dokumentację, odnośniki lokalne,
listę plików i katalogi ignorowane. Zlecenie dokumentacyjne wykonał
model DeepSeek V4.1 Flash Free. Po kontroli różnic koordynator skrócił
instrukcję i zachował informacje potrzebne do weryfikacji publikacji.
`git worktree list` pokazało jeden katalog roboczy,
`git ls-remote --heads origin` jedną gałąź main. Submoduł jest czysty,
a jego SHA 8516526 odpowiada main Patron.

Dopisano do [rejestru](../../UPSTREAM-EXCEPTIONS.md) zakres poprawki
źródłowego SQL oraz decyzji dla eu-sparql i Repertorium. Przed zastosowaniem
każdej zmiany wymagany jest test zakresu. Lokalnie `npm run verify` dało
67/67 przy czterech dotychczas zaimplementowanych zmianach obrazu.

## Stan i następne kroki

Sprawdzenie dostępu OpenRouter zwróciło HTTP 200. W repozytorium GitHub
ustawiono sekret E2E_OPENROUTER_API_KEY. Katalog dostawcy potwierdził zerowe
stawki wejścia i wyjścia dla openrouter/free. Klucz sam nie wymusza
bezpłatnych żądań. PB-038 ma wymusić tę granicę przed inferencją.

Wpisy w rejestrze zmieniają sumę chronionych plików. Publikacja wymaga
niezależnego sprawdzenia nowej receptury. Obowiązuje [wydana para](14-wydanie-chmurowe.md).
Następne prace obejmują sondę w obrazie, inwentarz funkcji, poprawkę SQL
oraz prywatną konfigurację. Etap nie obejmował uruchomienia środowiska
docelowego ani odbioru E2E.

# 06 · Manifest wydania i wznawianie publikacji

29 grudnia 2026 · PB-018 · Punkt odniesienia `875a3cb`

## Próba blokady i wnioski

[Przebieg 52417011677](https://github.com/elconcept/patron-build/actions/runs/52417011677)
sprawdził rozbieżność sumy po zmianie testu nagłówków i instrukcji
raportowania. GitHub zatrzymał `sync` przed wykonaniem skryptów repozytorium.
Pozostałe zadania pominięto. Nie zapisano obrazów.

Testy odtworzyły uznawanie samych zgodnych tagów za dowód wydania.
Po zmianie tylko zgodność manifestu, receptury, ośmiu SHA, wersji i obu
aliasów pozwala pominąć budowę. Brak manifestu po przerwanym zapisie wymaga
ponownego testu pary z rejestru. Usunięcie lub podmiana odnotowanej wersji
blokuje zapis. Alias można odtworzyć po testach.

## Zmiany i dowody

- [Workflow](../../.github/workflows/patron.yml) oddziela zapis manifestu
  od budowy i sekretów. `record` sprawdza aktualny commit i dopuszcza
  do commita wyłącznie `release.json`. Nie wykonuje się wdrożenia.
  W logach dodano pomiar wolnego miejsca, a po Compose usuwana jest
  jednorazowa kopia źródeł. Nie ma globalnego czyszczenia Dockera.
- `npm run verify` wykonało 66 testów bez błędu. W osobnym klonie odtworzono
  zapis z testowymi digestami, odczyt, odrzucenie podmiany, zmianę tagu
  i wybór odwołań do obrazów według instrukcji. Sprawdzono rzeczywisty
  gitlink w trybie 160000. Jego przesunięcie, blokada SHA i manifest
  nie zmieniają sumy. Zmiana rejestru, łatki lub skryptu zmienia sumę.
- Niezależny statyczny przegląd DeepSeek free potwierdził granice zmian.
  Dodatkowa kontrola głównej ścieżki strumieniowej otrzymała kartę PB-019.
- Przeszły actionlint, ShellCheck oraz standardowy `zizmor --offline`.
  Tryb auditorski wskazuje cztery użycia sekretów repozytorium poza
  dedykowanym GitHub Environment. Zmiana zakresu istniejących sekretów
  wymaga ich ponownego wprowadzenia przez właściciela. Nie przenoszono ich.

## Stan na koniec etapu

Przegląd dotyczył samego procesu budowania. `changes/`, `policy/`, submoduł
i rejestr zgód bez zmian względem `2c7a3db`. Zewnętrzna suma wciąż wskazuje
poprzedni stan. Publikacja pozostaje zablokowana do kontroli końcowej.
Żaden manifest testowy nie został dodany do repozytorium.
Następne kroki to PB-019, rzeczywiste wydanie PB-015 i dowód pominięcia
budowy przy identycznych wejściach.

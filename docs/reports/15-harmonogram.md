# 15 · Automatyczna synchronizacja i sprawdzenie pary w Docker Hub

29 grudnia 2026 · PB-023 · [Przebieg 52481698636](https://github.com/elconcept/patron-build/actions/runs/52481698636/attempts/1)

**GitHub uruchomił workflow z harmonogramu.** Pierwsza próba na
[main w 207384b](https://github.com/elconcept/patron-build/commit/207384b767ac2762ad195ae9ba44dd6f306ced4c)
trwała od 08:27:36 do 08:28:15 UTC. GitHub zwrócił `event=schedule`
i wynik `success`. Źródła i obrazy były aktualne. Nie powstał nowy
commit synchronizacji ani nowe wydanie.

## Sprawdzone dowody

1. [Synchronizacja](https://github.com/elconcept/patron-build/actions/runs/52481698636/job/162357601596)
   pobrała Patron `85165264719ec9ba2d8bba3246323671fa19810b` i odczytała
   siedem rewizji MCP. Wszystkie osiem SHA z logu zgadzało się z
   [plikiem źródeł](https://github.com/elconcept/patron-build/blob/207384b767ac2762ad195ae9ba44dd6f306ced4c/sources.lock.json).
   Krok zapisu wskaźników w Git został pominięty.
2. [Kontrola rejestru](https://github.com/elconcept/patron-build/actions/runs/52481698636/job/162357691047)
   sprawdziła zakres czterech wyjątków, wejścia wydania, obie wersje i oba
   aliasy. O 08:28:11 UTC wynik `Verified unchanged` potwierdził parę
   `sha-480683f4437822e9d986ad88`. Oba digesty były identyczne z
   [manifestem wydania](https://github.com/elconcept/patron-build/blob/44924bece0a1a920181722d625b86aae61afc1c5/release.json).

   | Obraz | Digest potwierdzony przez harmonogram |
   |---|---|
   | Backend | `sha256:dda4d93373984afd6454e31e6a867edb7c14e3865b4defbfccca803b043ae3be` |
   | Frontend | `sha256:9204592c7c129773af52f54f8ebbb242c8927e8468051233a5e17f94fc5a8b4a` |

3. GitHub pominął zadania testów kompilacji, budowy i zapisu manifestu.
   Testy wspólnie pobranych obrazów wykonano przy [publikacji](14-wydanie-chmurowe.md).
   Harmonogram sprawdził zgodność z tą publikacją.
4. Lokalnie porównano gitlink, wejścia chronione od commita budowy,
   sumę według obu metod z [instrukcji wydawania](../publishing.md),
   zmienną GitHub i manifest. Wynik to
   `98decc5af5de1872692e5ec56c31f987dee30095347a6ff60c4032503c7b87bb`.
   Odczyt bieżących gałęzi przez `resolveSources()` potwierdził osiem SHA.
   `npm run verify` zakończyło się wynikiem 67/67 i pozytywną kontrolą HARDGATE.

## Częstotliwość i dalsza obsługa

[Workflow](../../.github/workflows/patron.yml) zawiera `23 * * * *` i jest
aktywny na domyślnej gałęzi. Od rejestracji workflow o 00:27 UTC do kontroli
o 11:24 UTC historia pokazywała jedno uruchomienie z harmonogramu.
Ręczne powtórzenie z raportu 14 nie było dowodem działania harmonogramu.
[GitHub opisuje możliwe opóźnienia i pominięcia](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule).
Z samej historii nie da się ustalić przyczyny brakujących uruchomień
ani zagwarantować godzinnej świeżości.

Przy audycie sprawdź czas ostatniego zdarzenia `schedule` i porównaj
osiem SHA z bieżącymi gałęziami. Gdy źródła się zmienią, workflow
ponownie sprawdzi instrukcje i zakres zgód przed budową. Rozbieżność
wymaga przeglądu zgodnie z [rejestrem](../../UPSTREAM-EXCEPTIONS.md).
W tym etapie nie wywoływano ręcznie publikacji ani nie zmieniano workflow,
ustawień GitHub, obrazów czy usług. Pozostają ograniczenia uruchomienia
opisane w [instrukcji runtime](../runtime.md).

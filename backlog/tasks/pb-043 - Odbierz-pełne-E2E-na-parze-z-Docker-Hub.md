---
id: PB-043
title: Odbierz pełne E2E na parze z Docker Hub
status: To Do
assignee: []
created_date: '2026-12-29T15:05:13Z'
updated_date: '2027-01-01T08:09:42Z'
field_updated_at:
  content: '2027-01-01T08:09:42.675Z'
labels: []
milestone: m-6
dependencies:
  - PB-039
  - PB-040
  - PB-041
  - PB-042
  - PB-035
  - PB-061
  - PB-062
  - PB-069
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-002
ordinal: 43000
workflow_history:
  - at: '2026-12-29T15:05:13Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
tests/e2e/run.mjs, .github/workflows/patron.yml, tools/{guard,receipt}.mjs, tools/publish.sh, tests/{receipt,publish,workflow}.test.mjs, docs/publishing.md, docs/runtime.md, docs/reports. Wymagaj kompletnego odbioru E2E po digestach w Actions na zatwierdzonym main i danych syntetycznych. Sprawdź wydanie oraz bezpieczne ponowienie.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 GitHub Actions pobiera oba obrazy po digestach. Wszystkie sprawdzenia kończą się sukcesem.
- [ ] #2 Brak wyników, niezgodność, pominięcie i błędy odrzucają odbiór. PR nie czyta sekretów.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 Sprawdź wyniki, odnośnik do przebiegu, digesty oraz sprzątanie.
<!-- DOD:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
2027-01-01 (decyzja właściciela PB2, 05:31 CET): jeden pełny odbiór E2E w przeglądarce (wszystkie funkcje, MCP, skille, z ukierunkowanym sprawdzeniem ponownego startu/trwałości) wystarczy — bez powtarzania drugiego pełnego cyklu repeat-from-zero.

2027-01-01. Przebieg 53098159853 potwierdził uruchomienie opublikowanych obrazów i działanie kont, po czym etap bootstrap zgłosił błąd. Publikacja 53101339134 jest odrębnym wynikiem. Start z jednego YAML od zera na świeżym runnerze jest realizowany w PB-079.

2027-01-01. Start pełnego stosu z YAML, sesja, sprawa, PDF i restart zaliczone w PB-079 (run 53110538532). Nie wykonano wszystkich scenariuszy PB-043 ani akceptacji zewnętrznej usługi Repertorium. Nie zalicza to testu pobierania z PB-080.
<!-- SECTION:NOTES:END -->

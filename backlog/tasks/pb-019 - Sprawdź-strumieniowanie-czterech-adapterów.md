---
id: PB-019
title: Sprawdź strumieniowanie czterech adapterów
status: In Progress
assignee:
  - '@coordinator'
created_date: '2026-12-29T00:44:05Z'
labels: []
milestone: m-2
dependencies:
  - PB-017
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-001
ordinal: 19000
workflow_history:
  - at: '2026-12-29T00:44:05Z'
    status: In Progress
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Tylko testy gotowego obrazu w tests/image/providers.cjs i raport etapu. Przetestuj żądania czatu w trybie strumieniowym na syntetycznej odpowiedzi SSE. Bez zmian w Patronie, publikacji i połączeń z usługami.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Każdy z czterech adapterów trafia na swoją ścieżkę z właściwym kluczem i zwraca oczekiwaną treść.
- [ ] #2 Brak klucza i niepoprawna baza w trybie strumieniowym nie dodają żądań.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 Powtórzony test gotowego obrazu i kontrola negatywna dla zmienionego nagłówka.
<!-- DOD:END -->

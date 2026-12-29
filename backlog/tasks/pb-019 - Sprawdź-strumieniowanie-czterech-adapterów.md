---
id: PB-019
title: Sprawdź strumieniowanie czterech adapterów
status: Done
assignee:
  - '@coordinator'
created_date: '2026-12-29T00:44:05Z'
updated_date: '2026-12-29T00:49:59Z'
field_updated_at:
  status: '2026-12-29T00:49:59.502Z'
  content: '2026-12-29T00:49:59.502Z'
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
  - at: '2026-12-29T00:49:59Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Tylko testy gotowego obrazu w tests/image/providers.cjs i raport etapu. Przetestuj żądania czatu w trybie strumieniowym na syntetycznej odpowiedzi SSE. Bez zmian w Patronie, publikacji i połączeń z usługami.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Każdy z czterech adapterów trafia na swoją ścieżkę z właściwym kluczem i zwraca oczekiwaną treść.
- [x] #2 Brak klucza i niepoprawna baza w trybie strumieniowym nie dodają żądań.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 Powtórzony test gotowego obrazu i kontrola negatywna dla zmienionego nagłówka.
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Na obrazie przeszło 9 żądań, w tym 4 strumieniowe z dokładną ścieżką i kluczem. W kontrolnej próbie zamiana nagłówka OpenAI na klucz OpenRouter zatrzymała test. Błędne bazy i brak klucza nie dodały żądań. Raport 07 w docs/reports.
<!-- SECTION:FINAL_SUMMARY:END -->

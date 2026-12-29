---
id: PB-058
title: Potwierdź dostępność i użycie szablonów tabel
status: Done
assignee:
  - '@coordinator'
created_date: '2026-12-29T20:45:42Z'
updated_date: '2026-12-29T22:10:40Z'
field_updated_at:
  status: '2026-12-29T22:10:40.071Z'
  assignee: '2026-12-29T20:50:43.394Z'
  content: '2026-12-29T22:10:40.071Z'
labels: []
milestone: m-6
dependencies:
  - PB-036
  - PB-038
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-002
ordinal: 58000
workflow_history:
  - at: '2026-12-29T20:45:42Z'
    status: To Do
  - at: '2026-12-29T20:50:43Z'
    from: To Do
    status: In Progress
  - at: '2026-12-29T22:10:40Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
tests/e2e/templates.mjs, tests/e2e/web.mjs i docs/reports. Sprawdź każdy szablon tabel w UI i utworzenie tabeli z jego definicją. Wykorzystaj ten sam odizolowany kontekst i token sesji z formularza logowania.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Jedenaście szablonów ma prawidłowe kolumny oraz potwierdzoną zgodność z wdrożonym interfejsem testowym.
- [x] #2 Każdy szablon pozwala utworzyć tabelę i odczytać definicję kolumn.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 Wykryj brakujący lub dodatkowy szablon. Pełne generowanie komórek sprawdza PB-056.
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Chromium utworzył i ponownie odczytał 11 tabel zgodnych ze wszystkimi 166 kolumnami źródłowymi. Po odnowieniu limitu sprawdzono też formularz sprawy. Odrzucono cztery uszkodzone katalogi. Raport 41.
<!-- SECTION:FINAL_SUMMARY:END -->

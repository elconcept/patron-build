---
id: PB-058
title: Potwierdź dostępność i użycie szablonów tabel
status: To Do
assignee: []
created_date: '2026-12-29T20:45:42Z'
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
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
tests/e2e/templates.mjs i docs/reports. Sprawdź każdy szablon tabel w UI i utworzenie tabeli z jego definicją.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Jedenaście szablonów ma prawidłowe kolumny oraz potwierdzoną zgodność z wdrożonym interfejsem testowym.
- [ ] #2 Każdy szablon pozwala utworzyć tabelę i odczytać definicję kolumn.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 Wykryj brakujący lub dodatkowy szablon. Pełne generowanie komórek sprawdza PB-056.
<!-- DOD:END -->

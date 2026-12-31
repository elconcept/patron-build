---
id: PB-061
title: Oddziel wysyłkę wersji od promocji po E2E
status: In Progress
assignee:
  - '@coordinator'
created_date: '2026-12-29T22:00:27Z'
updated_date: '2026-12-29T22:35:42Z'
field_updated_at:
  content: '2026-12-29T22:00:28.319Z'
  status: '2026-12-29T22:35:42.440Z'
  assignee: '2026-12-29T22:35:42.446Z'
labels: []
milestone: m-6
dependencies:
  - PB-059
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-002
ordinal: 61000
workflow_history:
  - at: '2026-12-29T22:00:27Z'
    status: To Do
  - at: '2026-12-29T22:35:42Z'
    from: To Do
    status: In Progress
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
tools/publish.sh, tests/publish.test.mjs, .github/workflows/patron.yml, tests/workflow.test.mjs, docs/publishing.md i docs/reports. Zablokuj przesunięcie latest bez potwierdzenia dokładnej pary z Hub.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Po wznowieniu pojedynczy istniejący tag pozostaje nienaruszony. Obie wersje są pobierane i testowane po digestach.
- [ ] #2 Promocja wymaga obu zgodnych digestów i dowodu E2E, aktualnych źródeł i main. Przy zmianie wejść lub awarii brak potwierdzonego wydania.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 Testy przerwanej wysyłki i podmienionej pary. Uprawnienia publikacji oddzielone od prób funkcjonalnych.
<!-- DOD:END -->

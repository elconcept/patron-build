---
id: PB-043
title: Odbierz pełne E2E na parze z Docker Hub
status: To Do
assignee: []
created_date: '2026-12-29T15:05:13Z'
updated_date: '2026-12-29T19:08:24Z'
field_updated_at:
  content: '2026-12-29T19:08:24.756Z'
labels: []
milestone: m-6
dependencies:
  - PB-039
  - PB-040
  - PB-041
  - PB-042
  - PB-035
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
tests/e2e/run.mjs, .github/workflows, tools/guard.mjs, tests/workflow.test.mjs, docs/publishing.md, docs/reports. Tylko zatwierdzony main i syntetyczne dane.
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

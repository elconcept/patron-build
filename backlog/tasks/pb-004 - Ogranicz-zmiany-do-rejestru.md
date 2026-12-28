---
id: PB-004
title: Ogranicz zmiany do rejestru
status: In Progress
assignee:
  - '@coordinator'
created_date: '2026-12-28T21:59:35Z'
updated_date: '2026-12-28T22:15:08Z'
field_updated_at:
  content: '2026-12-28T22:01:54.758Z'
  status: '2026-12-28T22:15:08.760Z'
  assignee: '2026-12-28T22:15:08.760Z'
labels: []
milestone: m-0
dependencies:
  - PB-003
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-001
priority: high
ordinal: 4000
workflow_history:
  - at: '2026-12-28T21:59:36Z'
    status: To Do
  - at: '2026-12-28T22:15:08Z'
    from: To Do
    status: In Progress
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
tools/guard.mjs, policy/ i tests/guard.test.mjs. Skompletuj kopię z Git, sprawdź integralność instrukcji i dokładny zakres zmian. Oblicz niezależny od aktualizacji źródeł skrót receptury do porównania w Actions.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Niekompletny zakres, zmieniona instrukcja albo dodatkowa łatka zatrzymują pracę.
- [ ] #2 Oryginalny submoduł pozostaje czysty.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 node --test tests/guard.test.mjs oraz git -C patron status --short
<!-- DOD:END -->

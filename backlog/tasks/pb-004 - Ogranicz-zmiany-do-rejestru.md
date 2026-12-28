---
id: PB-004
title: Ogranicz zmiany do rejestru
status: Done
assignee:
  - '@coordinator'
created_date: '2026-12-28T21:59:35Z'
updated_date: '2026-12-28T22:51:01Z'
field_updated_at:
  status: '2026-12-28T22:51:01.609Z'
  assignee: '2026-12-28T22:15:08.760Z'
  content: '2026-12-28T22:51:01.610Z'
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
  - at: '2026-12-28T22:51:01Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
tools/guard.mjs, policy/ i tests/guard.test.mjs. Skompletuj kopię z Git, sprawdź integralność instrukcji i dokładny zakres zmian. Oblicz niezależny od aktualizacji źródeł skrót receptury do porównania w Actions.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Niekompletny zakres, zmieniona instrukcja albo dodatkowa łatka zatrzymują pracę.
- [x] #2 Oryginalny submoduł pozostaje czysty.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 node --test tests/guard.test.mjs oraz git -C patron status --short
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
tools/guard.mjs weryfikuje sumy instrukcji, zakres 4 zgód, drugi indeks, czysty gitlink i identyczną kopię. Testy blokad oraz niezależnej sumy przeszły. Po npm run verify git -C patron status --short jest pusty.
<!-- SECTION:FINAL_SUMMARY:END -->

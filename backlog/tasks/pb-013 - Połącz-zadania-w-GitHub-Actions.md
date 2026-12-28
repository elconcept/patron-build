---
id: PB-013
title: Połącz zadania w GitHub Actions
status: Done
assignee:
  - '@coordinator'
created_date: '2026-12-28T21:59:37Z'
updated_date: '2026-12-28T23:34:12Z'
field_updated_at:
  status: '2026-12-28T23:34:12.803Z'
  assignee: '2026-12-28T23:02:50.713Z'
  content: '2026-12-28T23:34:12.803Z'
labels: []
milestone: m-3
dependencies:
  - PB-003
  - PB-004
  - PB-009
  - PB-012
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-001
priority: high
ordinal: 13000
workflow_history:
  - at: '2026-12-28T21:59:37Z'
    status: To Do
  - at: '2026-12-28T23:02:50Z'
    from: To Do
    status: In Progress
  - at: '2026-12-28T23:34:12Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
.github/workflows/ i testy. Ogranicz uprawnienia, przypnij akcje, dodaj harmonogram i kontrolę niezależnej sumy. PR bez publikacji. Kontroluj wyścig ze zmianą main.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Harmonogram aktualizuje źródła i rozpoznaje brak zmian.
- [x] #2 Blokada przy różnicy receptury, błędzie testów albo zmianie main.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 actionlint oraz testy kontraktu CI
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Harmonogram o 23. minucie godziny, osobne kroki synchronizacji, porównania prywatnego rejestru, testów i publikacji z main. Testy odmowy, zgodności sumy i tagowania przeszły. actionlint 1.7.12, ShellCheck oraz zizmor offline bez błędów.
<!-- SECTION:FINAL_SUMMARY:END -->

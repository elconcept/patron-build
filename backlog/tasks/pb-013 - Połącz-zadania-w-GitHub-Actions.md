---
id: PB-013
title: Połącz zadania w GitHub Actions
status: To Do
assignee: []
created_date: '2026-12-28T21:59:37Z'
updated_date: '2026-12-28T22:01:54Z'
field_updated_at:
  content: '2026-12-28T22:01:54.881Z'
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
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
.github/workflows/ i testy. Ogranicz uprawnienia, przypnij akcje, dodaj harmonogram i kontrolę niezależnej sumy. PR bez publikacji. Kontroluj wyścig ze zmianą main.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Harmonogram aktualizuje źródła i rozpoznaje brak zmian.
- [ ] #2 Blokada przy różnicy receptury, błędzie testów albo zmianie main.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 actionlint oraz testy kontraktu CI
<!-- DOD:END -->

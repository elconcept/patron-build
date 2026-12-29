---
id: PB-018
title: Powiąż oba digesty z potwierdzeniem wydania
status: In Progress
assignee:
  - '@coordinator'
created_date: '2026-12-29T00:07:04Z'
labels: []
milestone: m-3
dependencies:
  - PB-014
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-001
ordinal: 18000
workflow_history:
  - at: '2026-12-29T00:07:04Z'
    status: In Progress
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Workflow, tools/receipt.mjs, tests/ i dokumentacja. Zapisz wspólny manifest po kontroli digestów i stanu źródeł. Rozdziel zapis od budowy, wykorzystaj manifest przy rozpoznaniu braku zmian.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Błędny digest lub rozjazd źródeł nie uprawniają do pominięcia.
- [ ] #2 Dwa digesty, osiem SHA, receptura i URL przebiegu są razem. Brak danych prywatnych.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 Testy warunków odmowy, actionlint, ShellCheck i npm run verify.
<!-- DOD:END -->

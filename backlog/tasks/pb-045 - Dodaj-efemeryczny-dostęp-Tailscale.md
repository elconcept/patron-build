---
id: PB-045
title: Dodaj efemeryczny dostęp Tailscale
status: To Do
assignee: []
created_date: '2026-12-29T15:05:14Z'
labels: []
milestone: m-7
dependencies:
  - PB-043
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-002
ordinal: 45000
workflow_history:
  - at: '2026-12-29T15:05:14Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
.github/workflows, tests/workflow.test.mjs, docs/runtime.md, docs/reports. Tylko po pełnym sukcesie E2E.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Jednorazowa tożsamość ma dostęp tylko do uzgodnionego celu na hoście.
- [ ] #2 Brak dostępu z PR, przed zaliczeniem albo po zakończeniu zadania.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 Udowodnij połączenie, ograniczenia i wyrejestrowanie.
<!-- DOD:END -->

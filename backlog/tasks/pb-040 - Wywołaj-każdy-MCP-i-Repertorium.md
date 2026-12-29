---
id: PB-040
title: Wywołaj każdy MCP i Repertorium
status: To Do
assignee: []
created_date: '2026-12-29T15:05:13Z'
updated_date: '2026-12-29T23:29:44Z'
field_updated_at:
  content: '2026-12-29T23:29:44.279Z'
labels: []
milestone: m-6
dependencies:
  - PB-035
  - PB-038
  - PB-063
  - PB-064
  - PB-066
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-002
ordinal: 40000
workflow_history:
  - at: '2026-12-29T15:05:13Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
tests/e2e/mcp.mjs, tests/e2e/reads.cjs, tests/reads.test.mjs, docs/reports. Sprawdź operacje tylko do odczytu na danych publicznych ośmiu rzeczywistych konektorów.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Każdy z siedmiu serwerów i Repertorium zwraca sensowną odpowiedź.
- [ ] #2 Próba nie przechodzi przy błędzie lub brakującym wyniku.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 Zapisz nazwę operacji i potwierdzone wyniki bez sekretów.
<!-- DOD:END -->

---
id: PB-040
title: Wywołaj każdy MCP i Repertorium
status: Done
assignee: []
created_date: '2026-12-29T15:05:13Z'
updated_date: '2027-01-01T15:52:29Z'
field_updated_at:
  content: '2027-01-01T15:52:29.240Z'
  status: '2027-01-01T15:52:29.239Z'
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
  - at: '2027-01-01T15:52:29Z'
    from: To Do
    status: Done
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

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
2027-01-01: zablokowane przez dryf hashu definicji usługi Repertorium ujawniony w próbie PB-035 (e35976ab... -> ddd01130..., origin i 8 findings bez zmian). Wymaga zgody właściciela na aktualizację pinu w runtime/connectors.mjs zanim uruchomimy próbę 8/8 MCP.

Uporzadkowane (2027-01-01): zakres potwierdzony w pelnym 9/9 E2E i promocji :latest (run 53157515569, PB-082..PB-084).
<!-- SECTION:NOTES:END -->

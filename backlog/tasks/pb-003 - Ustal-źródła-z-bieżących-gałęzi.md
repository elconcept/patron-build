---
id: PB-003
title: Ustal źródła z bieżących gałęzi
status: Done
assignee:
  - '@coordinator'
created_date: '2026-12-28T21:59:35Z'
updated_date: '2026-12-28T22:15:08Z'
field_updated_at:
  status: '2026-12-28T22:15:08.153Z'
  assignee: '2026-12-28T22:09:26.373Z'
  content: '2026-12-28T22:15:08.153Z'
labels: []
milestone: m-0
dependencies: []
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-001
priority: high
ordinal: 3000
workflow_history:
  - at: '2026-12-28T21:59:35Z'
    status: To Do
  - at: '2026-12-28T22:09:26Z'
    from: To Do
    status: In Progress
  - at: '2026-12-28T22:15:08Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
tools/sources.mjs i tests/sources.test.mjs. Odczytaj Patron z refs/heads/main i siedem MCP z HEAD w domenie github.com/matematicsolutions. Zapisz wskaźnik patron i sources.lock.json. Nie wykonuj pobranego kodu.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Gitlink równa się SHA Patron, kompletne identyfikatory MCP są deterministyczne.
- [x] #2 Uszkodzona odpowiedź lub brudny submoduł zatrzymuje zmianę.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 node --test tests/sources.test.mjs i porównanie git ls-remote
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Porównano SHA 8 źródeł z git ls-remote. 3/3 testów i identyczny zapis przy ponownym odczycie.
<!-- SECTION:FINAL_SUMMARY:END -->

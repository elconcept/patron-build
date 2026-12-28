---
id: PB-003
title: Ustal źródła z bieżących gałęzi
status: In Progress
assignee:
  - '@coordinator'
created_date: '2026-12-28T21:59:35Z'
updated_date: '2026-12-28T22:09:26Z'
field_updated_at:
  content: '2026-12-28T22:01:54.744Z'
  status: '2026-12-28T22:09:26.373Z'
  assignee: '2026-12-28T22:09:26.373Z'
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
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
tools/sources.mjs i tests/sources.test.mjs. Odczytaj Patron z refs/heads/main i siedem MCP z HEAD w domenie github.com/matematicsolutions. Zapisz wskaźnik patron i sources.lock.json. Nie wykonuj pobranego kodu.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Gitlink równa się SHA Patron, kompletne identyfikatory MCP są deterministyczne.
- [ ] #2 Uszkodzona odpowiedź lub brudny submoduł zatrzymuje zmianę.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 node --test tests/sources.test.mjs i porównanie git ls-remote
<!-- DOD:END -->

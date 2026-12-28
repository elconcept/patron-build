---
id: PB-009
title: Zbuduj i zbundluj siedem MCP
status: In Progress
assignee:
  - '@coordinator'
created_date: '2026-12-28T21:59:36Z'
updated_date: '2026-12-28T22:15:08Z'
field_updated_at:
  content: '2026-12-28T22:01:54.830Z'
  status: '2026-12-28T22:15:08.842Z'
  assignee: '2026-12-28T22:15:08.842Z'
labels: []
milestone: m-2
dependencies:
  - PB-001
  - PB-003
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-001
priority: medium
ordinal: 9000
workflow_history:
  - at: '2026-12-28T21:59:36Z'
    status: To Do
  - at: '2026-12-28T22:15:08Z'
    from: To Do
    status: In Progress
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
tools/bundle.sh. Pobierz przypięte repozytoria, wykonaj npm install i npm run build, fetch-corpus dla EU i obie fazy bundle-mcp.cjs. Nie przekazuj tokenów.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Siedem działających wejść, niepusty korpus i prawidłowy manifest.
- [ ] #2 Niekompletne źródło zatrzymuje bundlowanie.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 Test bundlera --check i weryfikacja wszystkich siedmiu ścieżek w obrazie
<!-- DOD:END -->

---
id: PB-009
title: Zbuduj i zbundluj siedem MCP
status: Done
assignee:
  - '@coordinator'
created_date: '2026-12-28T21:59:36Z'
updated_date: '2026-12-28T23:02:50Z'
field_updated_at:
  status: '2026-12-28T23:02:50.205Z'
  assignee: '2026-12-28T22:15:08.842Z'
  content: '2026-12-28T23:02:50.206Z'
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
  - at: '2026-12-28T23:02:50Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
tools/bundle.sh. Pobierz przypięte repozytoria, wykonaj npm install i npm run build, fetch-corpus dla EU i obie fazy bundle-mcp.cjs. Nie przekazuj tokenów.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Siedem działających wejść, niepusty korpus i prawidłowy manifest.
- [x] #2 Niekompletne źródło zatrzymuje bundlowanie.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 Test bundlera --check i weryfikacja wszystkich siedmiu ścieżek w obrazie
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Weryfikacja --check odrzuciła brakujące repozytoria, prawidłowy zestaw siedmiu SHA przeszedł obie fazy w izolacji. Obraz z Compose ma 7 wejść. SQLite quick_check i uruchomienie MCP przeszły, 22 narzędzia z 6 serwerów, eu-sparql zatrzymany przez bramę human_review bez nadawania zgód.
<!-- SECTION:FINAL_SUMMARY:END -->

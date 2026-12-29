---
id: PB-029
title: Ustal katalog funkcji serwerowych
status: Done
assignee:
  - '@coordinator'
created_date: '2026-12-29T15:05:10Z'
updated_date: '2026-12-29T15:26:07Z'
field_updated_at:
  status: '2026-12-29T15:26:07.618Z'
  assignee: '2026-12-29T15:07:55.405Z'
  content: '2026-12-29T15:26:07.618Z'
labels: []
milestone: m-4
dependencies:
  - PB-027
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-002
ordinal: 29000
workflow_history:
  - at: '2026-12-29T15:05:10Z'
    status: To Do
  - at: '2026-12-29T15:07:55Z'
    from: To Do
    status: In Progress
  - at: '2026-12-29T15:26:07Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
runtime/inventory.mjs, docs/reports. Rozpoznaj narzędzia, skille i Repertorium na SHA wydania.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Ustalono pełną listę siedmiu MCP i źródło listy skilli oraz wymagane role.
- [x] #2 Wykrycie zmiany lub pustej listy blokuje wynik.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 Uruchom inwentaryzację na źródłach i w obrazie, porównaj oba wyniki.
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Zgodność modułów obrazu i źródeł dla trzech skilli, czterech przepływów, siedmiu MCP i czterech metod Repertorium. 12 odmów. Raport 18.
<!-- SECTION:FINAL_SUMMARY:END -->

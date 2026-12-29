---
id: PB-064
title: Sprawdź kompletność ośmiu odpowiedzi MCP
status: Done
assignee:
  - '@coordinator'
created_date: '2026-12-29T23:29:42Z'
updated_date: '2026-12-29T23:50:49Z'
field_updated_at:
  status: '2026-12-29T23:50:49.155Z'
  assignee: '2026-12-29T23:42:48.832Z'
  content: '2026-12-29T23:50:49.155Z'
labels: []
milestone: m-6
dependencies:
  - PB-034
  - PB-029
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-002
ordinal: 64000
workflow_history:
  - at: '2026-12-29T23:29:42Z'
    status: To Do
  - at: '2026-12-29T23:42:48Z'
    from: To Do
    status: In Progress
  - at: '2026-12-29T23:50:49Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
tests/e2e/{mcp.mjs,reads.cjs}, tests/{mcp,reads}.test.mjs, docs/reports. Wymagaj ośmiu konkretnych operacji na publicznych danych. Weryfikuj wyniki w backendzie, przekazuj tylko nazwy i stan.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Każda z ośmiu odpowiedzi wymaga merytorycznego potwierdzenia właściwej operacji.
- [x] #2 Puste, fałszywe, brakujące, obce i zduplikowane wyniki nie spełniają warunku.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 Próby dodatnie i ujemne kontraktu. Pełny odbiór usług na żywo następuje w PB-040.
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
22 testy kontraktu oraz odrzucony rzeczywisty wynik 7/8 bez ponowienia rejestracji. Pełny odbiór w PB-040. Raport 51.
<!-- SECTION:FINAL_SUMMARY:END -->

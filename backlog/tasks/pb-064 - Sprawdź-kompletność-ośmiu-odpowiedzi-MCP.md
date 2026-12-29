---
id: PB-064
title: Sprawdź kompletność ośmiu odpowiedzi MCP
status: To Do
assignee: []
created_date: '2026-12-29T23:29:42Z'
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
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
tests/e2e/{mcp.mjs,reads.cjs}, tests/{mcp,reads}.test.mjs, docs/reports. Wymagaj ośmiu konkretnych operacji na publicznych danych. Weryfikuj wyniki w backendzie, przekazuj tylko nazwy i stan.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Każda z ośmiu odpowiedzi wymaga merytorycznego potwierdzenia właściwej operacji.
- [ ] #2 Puste, fałszywe, brakujące, obce i zduplikowane wyniki nie spełniają warunku.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 Próby dodatnie i ujemne kontraktu. Pełny odbiór usług na żywo następuje w PB-040.
<!-- DOD:END -->

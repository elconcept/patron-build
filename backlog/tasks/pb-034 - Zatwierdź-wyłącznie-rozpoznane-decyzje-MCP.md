---
id: PB-034
title: Zatwierdź wyłącznie rozpoznane decyzje MCP
status: To Do
assignee: []
created_date: '2026-12-29T15:05:11Z'
labels: []
milestone: m-5
dependencies:
  - PB-029
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-002
ordinal: 34000
workflow_history:
  - at: '2026-12-29T15:05:11Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
runtime/connectors.mjs, tests/connectors.test.mjs, docs/runtime.md, docs/reports. EU-SPARQL i REPERTORIUM przez wbudowane API.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Akceptacja wiąże hash i źródło z dwoma rozpoznanymi serwerami.
- [ ] #2 Denied, podmiana, brak skanu i każdy inny serwer pozostają zablokowane.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 Uruchom node --test tests/connectors.test.mjs oraz sprawdź kształt odpowiedzi z obrazu.
<!-- DOD:END -->

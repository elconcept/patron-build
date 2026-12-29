---
id: PB-034
title: Zatwierdź wyłącznie rozpoznane decyzje MCP
status: Done
assignee:
  - '@coordinator'
created_date: '2026-12-29T15:05:11Z'
updated_date: '2026-12-29T16:53:15Z'
field_updated_at:
  status: '2026-12-29T16:53:15.432Z'
  assignee: '2026-12-29T15:31:26.601Z'
  content: '2026-12-29T16:53:15.432Z'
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
  - at: '2026-12-29T15:31:26Z'
    from: To Do
    status: In Progress
  - at: '2026-12-29T16:53:15Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
runtime/connectors.mjs, tests/connectors.test.mjs, docs/runtime.md, docs/reports. EU-SPARQL i REPERTORIUM przez wbudowane API.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Akceptacja wiąże hash i źródło z dwoma rozpoznanymi serwerami.
- [x] #2 Denied, podmiana, brak skanu i każdy inny serwer pozostają zablokowane.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 Uruchom node --test tests/connectors.test.mjs oraz sprawdź kształt odpowiedzi z obrazu.
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Siedem testów i porównanie odpowiedzi skanera z obrazu na dwóch definicjach. Trwałość przez API w PB-035. Raport 23.
<!-- SECTION:FINAL_SUMMARY:END -->

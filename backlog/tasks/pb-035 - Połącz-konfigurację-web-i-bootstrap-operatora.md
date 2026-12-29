---
id: PB-035
title: Połącz konfigurację web i bootstrap operatora
status: To Do
assignee: []
created_date: '2026-12-29T15:05:12Z'
labels: []
milestone: m-5
dependencies:
  - PB-033
  - PB-034
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-002
ordinal: 35000
workflow_history:
  - at: '2026-12-29T15:05:12Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
runtime/up.mjs, runtime/gateway, compose.yaml, docs/runtime.md, tests/e2e/bootstrap.mjs, docs/reports.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Jedno polecenie uruchamia kompletny dev, potwierdza wbudowane parametry Next i obie zgody chmury.
- [ ] #2 Po restarcie siedem konektorów i Repertorium działa, decyzje i hasła są trwałe.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 Wykonaj dwa starty, kontrolę sesji i aktywnych konektorów.
<!-- DOD:END -->

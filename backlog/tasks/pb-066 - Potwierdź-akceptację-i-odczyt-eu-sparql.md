---
id: PB-066
title: Potwierdź akceptację i odczyt eu-sparql
status: Done
assignee:
  - '@coordinator'
created_date: '2026-12-29T23:29:43Z'
updated_date: '2026-12-29T23:42:30Z'
field_updated_at:
  status: '2026-12-29T23:42:30.002Z'
  assignee: '2026-12-29T23:30:42.360Z'
  content: '2026-12-29T23:42:30.002Z'
labels: []
milestone: m-6
dependencies:
  - PB-034
  - PB-054
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-002
ordinal: 66000
workflow_history:
  - at: '2026-12-29T23:29:43Z'
    status: To Do
  - at: '2026-12-29T23:30:42Z'
    from: To Do
    status: In Progress
  - at: '2026-12-29T23:42:30Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
tests/e2e/bootstrap.mjs, tests/e2e/reads.cjs, tests/reads.test.mjs, docs/reports. Sprawdź decyzję human_review dla zatwierdzonego eu-sparql przez API Operatora i rzeczywistą odpowiedź. Bez innego klucza Repertorium.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Sprawdzony hash, źródło i ostrzeżenia, jedno potwierdzenie w audycie, ponowna kontrola po restarcie.
- [x] #2 Publiczny odczyt przez Patron potwierdza treść z właściwego źródła.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 Zapisz wynik odczytu i potwierdzenie trwałości bez adresów z kluczem.
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Odczyt EUR-Lex potwierdza CELEX, typ REG i datę, razem 7/7 MCP. Po restartach jedna zgodna decyzja, 7 kontroli ujemnych audytu, 24 testy odczytów i decyzji. Raport 49.
<!-- SECTION:FINAL_SUMMARY:END -->

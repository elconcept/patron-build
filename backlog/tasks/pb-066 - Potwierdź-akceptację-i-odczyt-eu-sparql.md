---
id: PB-066
title: Potwierdź akceptację i odczyt eu-sparql
status: To Do
assignee: []
created_date: '2026-12-29T23:29:43Z'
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
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
tests/e2e/bootstrap.mjs, tests/e2e/reads.cjs, tests/reads.test.mjs, docs/reports. Sprawdź decyzję human_review dla zatwierdzonego eu-sparql przez API Operatora i rzeczywistą odpowiedź. Bez innego klucza Repertorium.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Sprawdzony hash, źródło i ostrzeżenia, jedno potwierdzenie w audycie, ponowna kontrola po restarcie.
- [ ] #2 Publiczny odczyt przez Patron potwierdza treść z właściwego źródła.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 Zapisz wynik odczytu i potwierdzenie trwałości bez adresów z kluczem.
<!-- DOD:END -->

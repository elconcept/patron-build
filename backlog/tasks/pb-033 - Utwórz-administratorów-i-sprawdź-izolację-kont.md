---
id: PB-033
title: Utwórz administratorów i sprawdź izolację kont
status: To Do
assignee: []
created_date: '2026-12-29T15:05:11Z'
labels: []
milestone: m-5
dependencies:
  - PB-032
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-002
ordinal: 33000
workflow_history:
  - at: '2026-12-29T15:05:11Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
runtime/accounts.mjs, compose.yaml, tests/e2e/accounts.mjs, docs/reports. Konta panelu Supabase i Operatora Patron.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Oba konta działają po starcie bez interakcji. Patron rozpoznaje uprawnienia Operatora.
- [ ] #2 Użytkownik B nie może czytać profilu ani spraw A. 401 bez sesji, 403 bez uprawnień, profil 200.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 Przetestuj logowanie, cztery wpisy kluczy syntetycznych, ograniczenia i ponowny start.
<!-- DOD:END -->

---
id: PB-070
title: Zamknij połączenia konfiguratora przed restartem
status: Done
assignee:
  - '@coordinator'
created_date: '2026-12-29T23:37:18Z'
updated_date: '2026-12-29T23:39:53Z'
field_updated_at:
  status: '2026-12-29T23:39:53.935Z'
  assignee: '2026-12-29T23:37:46.205Z'
  content: '2026-12-29T23:39:53.935Z'
labels: []
milestone: m-5
dependencies:
  - PB-054
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-002
ordinal: 70000
workflow_history:
  - at: '2026-12-29T23:37:18Z'
    status: To Do
  - at: '2026-12-29T23:37:46Z'
    from: To Do
    status: In Progress
  - at: '2026-12-29T23:39:53Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
runtime/accounts.mjs, tests/accounts.test.mjs, docs/reports. Odtworzono UND_ERR_SOCKET po blokującym restarcie usług. Ogranicz zmianę do połączeń lokalnego klienta konfiguratora. Nie zmieniaj Patrona, liczby i treści zapisów.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Pierwsze odczyty API w jednym procesie po restarcie przechodzą bez powtórzeń.
- [x] #2 Zapisy są jednokrotne. Nie zmieniaj zachowania 429 ani automatycznie nie ponawiaj rejestracji.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 Próba HTTP z lokalnym serwerem i dwie kontrole z restartem w Compose, bez wydawania nowego klucza.
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
8 testów, dwa restarty i dwa udane pierwsze odczyty bez powtarzania zapisu. Zachowane HTTP 429 i Retry-After. Raport 48.
<!-- SECTION:FINAL_SUMMARY:END -->

---
id: PB-012
title: Przygotuj publikację prywatnej pary
status: Done
assignee:
  - '@deepseek-free'
created_date: '2026-12-28T21:59:37Z'
updated_date: '2026-12-28T22:25:50Z'
field_updated_at:
  status: '2026-12-28T22:25:50.500Z'
  assignee: '2026-12-28T22:20:14.488Z'
  content: '2026-12-28T22:25:50.500Z'
labels: []
milestone: m-3
dependencies: []
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-001
priority: medium
ordinal: 12000
workflow_history:
  - at: '2026-12-28T21:59:37Z'
    status: To Do
  - at: '2026-12-28T22:20:14Z'
    from: To Do
    status: In Progress
  - at: '2026-12-28T22:25:50Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
tools/publish.sh i testy. Tylko prywatne repozytorium patron, niezmienne tagi z rewizją, następnie oba aliasy latest. Logowanie przez stdin. Potwierdź oba digesty.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Brak jednego obrazu lub publiczne repozytorium zatrzymuje push.
- [x] #2 Awaria drugiego tagu wersji nie zmienia latest.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 Test suchej publikacji z odmową i awarią drugiego push
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Porównano kontrakt auth/token Docker Hub. Skorygowano access_token i potwierdzono go testem. Ponowiono 6 scenariuszy ze stubami, w tym brak promocji przy awarii drugiego push.
<!-- SECTION:FINAL_SUMMARY:END -->

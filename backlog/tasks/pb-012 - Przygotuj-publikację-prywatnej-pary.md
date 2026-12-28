---
id: PB-012
title: Przygotuj publikację prywatnej pary
status: In Progress
assignee:
  - '@deepseek-free'
created_date: '2026-12-28T21:59:37Z'
updated_date: '2026-12-28T22:20:14Z'
field_updated_at:
  content: '2026-12-28T22:01:54.870Z'
  status: '2026-12-28T22:20:14.488Z'
  assignee: '2026-12-28T22:20:14.488Z'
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
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
tools/publish.sh i testy. Tylko prywatne repozytorium patron, niezmienne tagi z rewizją, następnie oba aliasy latest. Logowanie przez stdin. Potwierdź oba digesty.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Brak jednego obrazu lub publiczne repozytorium zatrzymuje push.
- [ ] #2 Awaria drugiego tagu wersji nie zmienia latest.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 Test suchej publikacji z odmową i awarią drugiego push
<!-- DOD:END -->

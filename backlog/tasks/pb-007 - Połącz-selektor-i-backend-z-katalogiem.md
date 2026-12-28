---
id: PB-007
title: Połącz selektor i backend z katalogiem
status: In Progress
assignee:
  - '@coordinator'
created_date: '2026-12-28T21:59:36Z'
updated_date: '2026-12-28T22:15:08Z'
field_updated_at:
  content: '2026-12-28T22:01:54.802Z'
  status: '2026-12-28T22:15:08.802Z'
  assignee: '2026-12-28T22:15:08.802Z'
labels: []
milestone: m-1
dependencies:
  - PB-006
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-001
priority: medium
ordinal: 7000
workflow_history:
  - at: '2026-12-28T21:59:36Z'
    status: To Do
  - at: '2026-12-28T22:15:08Z'
    from: To Do
    status: In Progress
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
changes/models.patch i tests/models.test.mjs. Wczytaj tę samą konfigurację przy uruchomieniu kontenerów. W Next przekaż wyłącznie zweryfikowany katalog. Nie modyfikuj zasad routingu, kluczy lub egress.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Dodatkowy poprawny model dociera bez zmiany ID do odpowiedniego dostawcy.
- [ ] #2 Bez konfiguracji działają oryginalne aliasy i wartości domyślne.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 node --test tests/models.test.mjs oraz testy luster upstreamu
<!-- DOD:END -->

---
id: PB-007
title: Połącz selektor i backend z katalogiem
status: Done
assignee:
  - '@coordinator'
created_date: '2026-12-28T21:59:36Z'
updated_date: '2026-12-28T22:47:11Z'
field_updated_at:
  status: '2026-12-28T22:47:11.673Z'
  assignee: '2026-12-28T22:15:08.802Z'
  content: '2026-12-28T22:47:11.673Z'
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
  - at: '2026-12-28T22:47:11Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
changes/models.patch i tests/models.test.mjs. Wczytaj tę samą konfigurację przy uruchomieniu kontenerów. W Next przekaż wyłącznie zweryfikowany katalog. Nie modyfikuj zasad routingu, kluczy lub egress.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Dodatkowy poprawny model dociera bez zmiany ID do odpowiedniego dostawcy.
- [x] #2 Bez konfiguracji działają oryginalne aliasy i wartości domyślne.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 node --test tests/models.test.mjs oraz testy luster upstreamu
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Katalog z uwierzytelnionego GET /user/profile. node --test tests/models.test.mjs 3/3. TypeScript OK. Vitest Patron na kopii 8516526 z poprawkami URL i MODELS wykonał 2375 testów backendu i 301 frontendu bez błędów, w tym oba lustra. Zachowano pierwotny model domyślny i rozpoznawanie zapisanego wyboru.
<!-- SECTION:FINAL_SUMMARY:END -->

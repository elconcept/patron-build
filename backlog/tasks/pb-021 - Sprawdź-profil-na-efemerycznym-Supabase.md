---
id: PB-021
title: Sprawdź profil na efemerycznym Supabase
status: To Do
assignee:
  - '@coordinator'
created_date: '2026-12-29T01:04:40Z'
labels: []
milestone: m-2
dependencies:
  - PB-010
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-001
ordinal: 21000
workflow_history:
  - at: '2026-12-29T01:04:40Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Test w lokalnej izolowanej sieci Docker. Zbadaj rzeczywisty Auth i PostgREST na pustej bazie z niezmienionym schematem. W repo wyłącznie dokumentacja i raport. Bez udziału docelowej infrastruktury lub prywatnych danych.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Odmowa dla zapytania bez sesji i odczyt profilu konta syntetycznego.
- [ ] #2 Zgodny katalog i domyślny model czatu, faktyczny model tabeli z profilu, rozdzielenie dwóch kont.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 Wynik testu lub precyzyjnie udokumentowana blokada upstreamu. Usunięcie danych po próbie.
<!-- DOD:END -->

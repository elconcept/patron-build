---
id: PB-021
title: Sprawdź profil na efemerycznym Supabase
status: Done
assignee:
  - '@coordinator'
created_date: '2026-12-29T01:04:40Z'
updated_date: '2026-12-29T01:50:05Z'
field_updated_at:
  status: '2026-12-29T01:50:05.380Z'
  content: '2026-12-29T01:50:05.381Z'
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
  - at: '2026-12-29T01:11:27Z'
    from: To Do
    status: In Progress
  - at: '2026-12-29T01:50:05Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Test w lokalnej izolowanej sieci Docker. Zbadaj rzeczywisty Auth i PostgREST na pustej bazie z niezmienionym schematem. W repo wyłącznie dokumentacja i raport. Bez udziału docelowej infrastruktury lub prywatnych danych.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Odmowa dla zapytania bez sesji i odczyt profilu konta syntetycznego.
- [x] #2 Zgodny katalog i domyślny model czatu, faktyczny model tabeli z profilu, rozdzielenie dwóch kont.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 Wynik testu lub precyzyjnie udokumentowana blokada upstreamu. Usunięcie danych po próbie.
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Diagnostyka zakończona z blokadami świeżej instalacji. W obu wariantach Auth działał, bez sesji HTTP 401, bezpośredni odczyt profili HTTP 403. W wariancie porównawczym backend zwrócił 200 i poprawny katalog, domyślny czat i model tabel. Potwierdzono izolację dwóch profili. Bieżące ustawienia Supabase dały 500 przez brak praw service_role. W obu bazach brak mutation_approvals. SQL odrzuca osobisty klucz OpenRouter. Powtórzono próby i usunięto środowiska. Dowody i ograniczenia w docs/reports/10-supabase.md.
<!-- SECTION:FINAL_SUMMARY:END -->

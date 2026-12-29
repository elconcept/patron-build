---
id: PB-017
title: Zweryfikuj rozdzielenie kluczy w adapterach
status: Done
assignee:
  - '@coordinator'
created_date: '2026-12-29T00:07:04Z'
updated_date: '2026-12-29T00:24:28Z'
field_updated_at:
  status: '2026-12-29T00:24:28.720Z'
  content: '2026-12-29T00:24:28.721Z'
labels: []
milestone: m-2
dependencies:
  - PB-010
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-001
ordinal: 17000
workflow_history:
  - at: '2026-12-29T00:07:04Z'
    status: In Progress
  - at: '2026-12-29T00:24:28Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Tylko testy kontenerowe i docs/runtime.md. Zweryfikuj nagłówki per dostawca, credits, błędne dane i brak konfiguracji. Bez zmian upstreamu.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Każda ścieżka dostaje tylko swój syntetyczny klucz.
- [x] #2 Nieprawidłowy URL i brak klucza nie generują ruchu.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 Powtórzenie testu na finalnym obrazie bez sieci.
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Na obrazie backendu w sieci none potwierdzono 5 żądań i nagłówki 4 różnych kluczy, również dla /credits. Brak klucza, błędna baza i nieznany model nie wywołały kolejnego żądania. Dwie błędne zmienne modeli blokują inicjalizację. Pełny test pary i npm run verify 59/59 bez błędów. Szczegóły w docs/reports/05-adaptery.md.
<!-- SECTION:FINAL_SUMMARY:END -->

---
id: PB-056
title: Zweryfikuj tabele na dwóch umowach i skanie
status: Done
assignee:
  - '@coordinator'
created_date: '2026-12-29T20:45:42Z'
updated_date: '2026-12-29T21:16:03Z'
field_updated_at:
  status: '2026-12-29T21:16:03.510Z'
  assignee: '2026-12-29T20:50:43.023Z'
  content: '2026-12-29T21:16:03.510Z'
labels: []
milestone: m-6
dependencies:
  - PB-037
  - PB-039
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-002
ordinal: 56000
workflow_history:
  - at: '2026-12-29T20:45:42Z'
    status: To Do
  - at: '2026-12-29T20:50:43Z'
    from: To Do
    status: In Progress
  - at: '2026-12-29T21:16:03Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
tests/e2e/tables.mjs i docs/reports. Odtwórz scenariusz smoke:surfaces na Supabase z odczytem dodatkowego skanu przez tabelę.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Dwie umowy DOCX zostały przesłane i zindeksowane, wszystkie osiem komórek jest gotowych i obie powierzchnie lokali są poprawne.
- [x] #2 Tabela na skanie wskazuje kwotę i cytat, a utworzony własny workflow istnieje na liście.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 Sprawdź SSE, ponowny odczyt komórek, audyt i brak pominięć.
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Pełne powtórzenie zwróciło 8/8 poprawnych wartości umów, 8 zweryfikowanych cytatów i osobny cytat ze skanu. Kontrola odrzuca puste komórki, błędy SSE i 8 przypadków Not Found. Raport 37.
<!-- SECTION:FINAL_SUMMARY:END -->

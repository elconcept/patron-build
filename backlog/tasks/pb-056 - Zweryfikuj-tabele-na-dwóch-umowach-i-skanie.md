---
id: PB-056
title: Zweryfikuj tabele na dwóch umowach i skanie
status: To Do
assignee: []
created_date: '2026-12-29T20:45:42Z'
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
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
tests/e2e/tables.mjs i docs/reports. Odtwórz scenariusz smoke:surfaces na Supabase z odczytem dodatkowego skanu przez tabelę.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Dwie umowy DOCX zostały przesłane i zindeksowane, wszystkie osiem komórek jest gotowych i obie powierzchnie lokali są poprawne.
- [ ] #2 Tabela na skanie wskazuje kwotę i cytat, a utworzony własny workflow istnieje na liście.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 Sprawdź SSE, ponowny odczyt komórek, audyt i brak pominięć.
<!-- DOD:END -->

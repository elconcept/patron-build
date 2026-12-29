---
id: PB-057
title: Uruchom cztery wbudowane przepływy asystenta
status: Done
assignee:
  - '@coordinator'
created_date: '2026-12-29T20:45:42Z'
updated_date: '2026-12-29T21:27:59Z'
field_updated_at:
  status: '2026-12-29T21:27:59.324Z'
  assignee: '2026-12-29T20:50:42.829Z'
  content: '2026-12-29T21:27:59.324Z'
labels: []
milestone: m-6
dependencies:
  - PB-039
  - PB-029
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-002
ordinal: 57000
workflow_history:
  - at: '2026-12-29T20:45:42Z'
    status: To Do
  - at: '2026-12-29T20:50:42Z'
    from: To Do
    status: In Progress
  - at: '2026-12-29T21:27:59Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
tests/e2e/workflows.mjs i docs/reports. Powiąż użycie każdej instrukcji z właściwym ID i sprawdź wynik narzędzia asystenta.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Zestaw wykonanych identyfikatorów przepływów odpowiada katalogowi obrazu.
- [x] #2 Próba nie zalicza samego listowania, nieznanego ID ani brakującej instrukcji.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 Potwierdź działanie natywnego narzędzia i odczyt każdej instrukcji na zakończonym wywołaniu.
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Cztery pełne instrukcje w narzędziu, cztery wywołania w żywym czacie, zgodne zdarzenia, historia i audyt. Kontrola listy i nieznanego ID. Raport 38.
<!-- SECTION:FINAL_SUMMARY:END -->

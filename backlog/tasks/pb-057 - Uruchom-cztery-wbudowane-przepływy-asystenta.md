---
id: PB-057
title: Uruchom cztery wbudowane przepływy asystenta
status: To Do
assignee: []
created_date: '2026-12-29T20:45:42Z'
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
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
tests/e2e/workflows.mjs i docs/reports. Powiąż użycie każdej instrukcji z właściwym ID i sprawdź wynik narzędzia asystenta.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Zestaw wykonanych identyfikatorów przepływów odpowiada katalogowi obrazu.
- [ ] #2 Próba nie zalicza samego listowania, nieznanego ID ani brakującej instrukcji.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 Potwierdź działanie natywnego narzędzia i odczyt każdej instrukcji na zakończonym wywołaniu.
<!-- DOD:END -->

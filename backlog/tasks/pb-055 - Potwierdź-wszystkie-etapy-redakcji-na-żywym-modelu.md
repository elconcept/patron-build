---
id: PB-055
title: Potwierdź wszystkie etapy redakcji na żywym modelu
status: Done
assignee:
  - '@coordinator'
created_date: '2026-12-29T20:45:42Z'
updated_date: '2026-12-29T20:50:12Z'
field_updated_at:
  status: '2026-12-29T20:50:12.641Z'
  content: '2026-12-29T20:50:12.642Z'
labels: []
milestone: m-6
dependencies:
  - PB-039
  - PB-029
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-002
ordinal: 55000
workflow_history:
  - at: '2026-12-29T20:45:42Z'
    status: In Progress
  - at: '2026-12-29T20:50:12Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
tests/e2e/skills.mjs, plan, karty Backlog.md i docs/reports. Wydziel część PB-041 o redakcji pisma. Użyj wbudowanego profilu openrouter/free.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Każdy z trzech skilli daje własną niepustą odpowiedź i zachowuje kwotę.
- [x] #2 Katalog odpowiada kodowi, a wywołanie tworzy własny wpis audytu z trzema etapami.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 Odrzuć pustą odpowiedź pośrednią nawet przy HTTP 200 i poprawnym tekście końcowym.
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Po negatywnym wyniku z pustym recenzentem potwierdzono wszystkie trzy etapy, zachowanie kwoty, zgodność z GET /skills i nowy wpis defense.pipeline.run. Raport 36.
<!-- SECTION:FINAL_SUMMARY:END -->

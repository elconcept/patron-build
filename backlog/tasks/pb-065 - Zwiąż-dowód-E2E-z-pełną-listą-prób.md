---
id: PB-065
title: Zwiąż dowód E2E z pełną listą prób
status: Done
assignee:
  - '@coordinator'
created_date: '2026-12-29T23:29:43Z'
updated_date: '2026-12-29T23:45:44Z'
field_updated_at:
  status: '2026-12-29T23:45:44.679Z'
  assignee: '2026-12-29T23:30:41.920Z'
  content: '2026-12-29T23:45:44.679Z'
labels: []
milestone: m-6
dependencies:
  - PB-041
  - PB-060
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-002
ordinal: 65000
workflow_history:
  - at: '2026-12-29T23:29:43Z'
    status: To Do
  - at: '2026-12-29T23:30:41Z'
    from: To Do
    status: In Progress
  - at: '2026-12-29T23:45:44Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
tests/e2e/steps.mjs, tests/steps.test.mjs, docs/reports. Zdefiniuj kolejność testów oraz sumę wiążącą wynik z wersją, oboma digestami, main i próbą Actions.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Dowód powstaje wyłącznie po komplecie udanych prób włącznie ze sprzątaniem.
- [x] #2 Brak, powtórzenie, zmiana kolejności, błąd lub nieprawidłowa tożsamość wstrzymuje potwierdzenie.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 Uruchom testy pozytywne i ujemne bez dostępu do sekretów i usług.
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
10 testów z kontrolą brakujących, zmienionych oraz dziedziczonych pól i kolejności 19 kroków. Niezależne SHA-256 w Bash zgodne. Raport 50.
<!-- SECTION:FINAL_SUMMARY:END -->

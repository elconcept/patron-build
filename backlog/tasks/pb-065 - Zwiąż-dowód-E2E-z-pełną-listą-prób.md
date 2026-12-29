---
id: PB-065
title: Zwiąż dowód E2E z pełną listą prób
status: To Do
assignee: []
created_date: '2026-12-29T23:29:43Z'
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
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
tests/e2e/steps.mjs, tests/steps.test.mjs, docs/reports. Zdefiniuj kolejność testów oraz sumę wiążącą wynik z wersją, oboma digestami, main i próbą Actions.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Dowód powstaje wyłącznie po komplecie udanych prób włącznie ze sprzątaniem.
- [ ] #2 Brak, powtórzenie, zmiana kolejności, błąd lub nieprawidłowa tożsamość wstrzymuje potwierdzenie.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 Uruchom testy pozytywne i ujemne bez dostępu do sekretów i usług.
<!-- DOD:END -->

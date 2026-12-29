---
id: PB-036
title: Sprawdź sesję web i utworzenie sprawy
status: To Do
assignee: []
created_date: '2026-12-29T15:05:12Z'
labels: []
milestone: m-6
dependencies:
  - PB-035
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-002
ordinal: 36000
workflow_history:
  - at: '2026-12-29T15:05:12Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
tests/e2e/web.*, tests/e2e/cases.mjs, docs/reports. Przeglądarka na syntetycznych kontach.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 UI loguje Operatora, zapisuje i ponownie odczytuje sprawę.
- [ ] #2 Konto bez dostępu nie widzi sprawy.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 Test z przeglądarką i sprawdzenie API oraz izolacji.
<!-- DOD:END -->

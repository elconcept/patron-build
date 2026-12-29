---
id: PB-036
title: Sprawdź sesję web i utworzenie sprawy
status: Done
assignee:
  - '@coordinator'
created_date: '2026-12-29T15:05:12Z'
updated_date: '2026-12-29T19:33:41Z'
field_updated_at:
  status: '2026-12-29T19:33:41.000Z'
  assignee: '2026-12-29T19:17:09.775Z'
  content: '2026-12-29T19:33:41.000Z'
labels: []
milestone: m-6
dependencies:
  - PB-054
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-002
ordinal: 36000
workflow_history:
  - at: '2026-12-29T15:05:12Z'
    status: To Do
  - at: '2026-12-29T19:17:09Z'
    from: To Do
    status: In Progress
  - at: '2026-12-29T19:33:41Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
tests/e2e/web.*, tests/e2e/cases.mjs, package.json, package-lock.json i docs/reports. Przeglądarka z syntetycznym kontem. Przypnij zależność do automatycznych prób web.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 UI loguje Operatora, zapisuje i ponownie odczytuje sprawę.
- [x] #2 Stan sprawy w UI zgadza się z odpowiedzią API.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 Zweryfikuj sesję w przeglądarce i API na syntetycznej sprawie.
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Trzy kolejne logowania Chromium i nowe sprawy przez UI. Zgodność z listą, szczegółami i widokiem po odświeżeniu. 114 testów projektu przeszło.
<!-- SECTION:FINAL_SUMMARY:END -->

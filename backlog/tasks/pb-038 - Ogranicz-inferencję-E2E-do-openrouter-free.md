---
id: PB-038
title: Ogranicz inferencję E2E do openrouter/free
status: Done
assignee:
  - '@coordinator'
created_date: '2026-12-29T15:05:12Z'
updated_date: '2026-12-29T16:00:53Z'
field_updated_at:
  status: '2026-12-29T16:00:53.402Z'
  assignee: '2026-12-29T15:31:26.195Z'
  content: '2026-12-29T16:00:53.402Z'
labels: []
milestone: m-6
dependencies:
  - PB-027
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-002
ordinal: 38000
workflow_history:
  - at: '2026-12-29T15:05:12Z'
    status: To Do
  - at: '2026-12-29T15:31:26Z'
    from: To Do
    status: In Progress
  - at: '2026-12-29T16:00:53Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
runtime/free-router.mjs, tests/free-router.test.mjs, docs/reports. Klucz wyłącznie w bramie testowej.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 W testach wszystkie żądania czatu i tytułów trafiają do openrouter/free.
- [x] #2 Sekret dostawcy nie trafia do logów ani pod adresy podane w żądaniu.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 Testy negatywne i rzeczywista odpowiedź na syntetyczne pytanie przez bezpłatny router.
<!-- DOD:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Użytkownik zakończył weryfikację kosztów. Dalszy zakres dotyczy funkcji aplikacji.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Lokalne testy 8/8. Rzeczywiste zapytanie do openrouter/free przez bramę E2E, poprawna odpowiedź i HTTP 200. Raport 19.
<!-- SECTION:FINAL_SUMMARY:END -->

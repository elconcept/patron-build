---
id: PB-033
title: Utwórz administratorów i sprawdź izolację kont
status: Done
assignee:
  - '@coordinator'
created_date: '2026-12-29T15:05:11Z'
updated_date: '2026-12-29T18:52:59Z'
field_updated_at:
  status: '2026-12-29T18:52:59.915Z'
  assignee: '2026-12-29T18:40:06.227Z'
  content: '2026-12-29T18:52:59.915Z'
labels: []
milestone: m-5
dependencies:
  - PB-032
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-002
ordinal: 33000
workflow_history:
  - at: '2026-12-29T15:05:11Z'
    status: To Do
  - at: '2026-12-29T18:40:06Z'
    from: To Do
    status: In Progress
  - at: '2026-12-29T18:52:59Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
runtime/accounts.mjs, compose.yaml, tests/e2e/accounts.mjs, docs/reports. Konta panelu Supabase i Operatora Patron.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Oba konta działają po starcie bez interakcji. Patron rozpoznaje uprawnienia Operatora.
- [x] #2 Profil zwraca 200, bez sesji 401. Sprawdź odmowę bezpośredniego odczytu profili i skilli rolą klienta.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 Przetestuj logowanie, cztery wpisy kluczy syntetycznych, ograniczenia i ponowny start.
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Panel Studio, tworzenie i trwała sesja operatora po ponownym starcie. Dwa konta, uprawnienia, cztery klucze i odrzucenie piątego. Zaliczone 114 testów.
<!-- SECTION:FINAL_SUMMARY:END -->

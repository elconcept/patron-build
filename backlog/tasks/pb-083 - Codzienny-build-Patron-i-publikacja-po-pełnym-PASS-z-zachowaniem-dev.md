---
id: PB-083
title: Codzienny build Patron i publikacja po pełnym PASS z zachowaniem dev
status: In Progress
assignee: []
created_date: '2027-01-01T09:02:57Z'
updated_date: '2027-01-01T12:56:39Z'
field_updated_at:
  content: '2027-01-01T12:56:39.483Z'
labels: []
milestone: m-6
dependencies: []
priority: high
ordinal: 83000
workflow_history:
  - at: '2027-01-01T09:02:57Z'
    status: In Progress
  - at: '2027-01-01T12:56:39Z'
    checked: {ac: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
GitHub Actions codziennie sprawdza aktualny commit Patrona, buduje nową wersję i uruchamia wszystkie wdrożone automaty. W czasie rozbudowy zachować publikację dev. Pełny PASS jest warunkiem wydania sprawdzonego zestawu w Docker Hub.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Codzienna kontrola upstream, build po zmianie, ręczne uruchomienie na żądanie.
- [ ] #2 Testy nie wstrzymują budowy i dostępności dev. Wydanie po pełnym PASS dotyczy dokładnie zbudowanego zestawu.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Odseparować wydanie od dev i przygotować jawne wyniki równoległych prób.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
2027-01-01: Codzienny cron 23 3 * * * UTC, build po zmianie, nieblokująca publikacja :dev i bramka promote po pełnym PASS wdrożone w patron.yml (run 53133829388 potwierdził dev bez blokady). AC #2 (realna promocja :latest po pełnym 9/9 PASS) oczekuje na zielony przebieg 9/9.
<!-- SECTION:NOTES:END -->

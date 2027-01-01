---
id: PB-083
title: Codzienny build Patron i publikacja po pełnym PASS z zachowaniem dev
status: In Progress
assignee: []
created_date: '2027-01-01T09:02:57Z'
labels: []
milestone: m-6
dependencies: []
priority: high
ordinal: 83000
workflow_history:
  - at: '2027-01-01T09:02:57Z'
    status: In Progress
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
GitHub Actions codziennie sprawdza aktualny commit Patrona, buduje nową wersję i uruchamia wszystkie wdrożone automaty. W czasie rozbudowy zachować publikację dev. Pełny PASS jest warunkiem wydania sprawdzonego zestawu w Docker Hub.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Codzienna kontrola upstream, build po zmianie, ręczne uruchomienie na żądanie.
- [ ] #2 Testy nie wstrzymują budowy i dostępności dev. Wydanie po pełnym PASS dotyczy dokładnie zbudowanego zestawu.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Odseparować wydanie od dev i przygotować jawne wyniki równoległych prób.
<!-- SECTION:PLAN:END -->

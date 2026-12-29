---
id: PB-015
title: Potwierdź wydanie dev w rejestrze
status: Done
assignee:
  - '@coordinator'
created_date: '2026-12-28T21:59:37Z'
updated_date: '2026-12-29T01:04:40Z'
field_updated_at:
  status: '2026-12-29T01:04:40.005Z'
  assignee: '2026-12-29T00:01:18.437Z'
  content: '2026-12-29T01:04:40.005Z'
labels: []
milestone: m-3
dependencies:
  - PB-014
  - PB-017
  - PB-018
  - PB-019
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-001
priority: high
ordinal: 15000
workflow_history:
  - at: '2026-12-28T21:59:37Z'
    status: To Do
  - at: '2026-12-29T00:01:18Z'
    from: To Do
    status: In Progress
  - at: '2026-12-29T00:07:04Z'
    from: In Progress
    status: To Do
  - at: '2026-12-29T00:49:59Z'
    from: To Do
    status: In Progress
  - at: '2026-12-29T01:04:40Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Koordynator. Wyślij main, sprawdź Actions od rozwiązania źródeł do publikacji. Porównaj digesty wersji i latest w Docker Hub. Nie uruchamiaj produkcji.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 GitHub wskazuje wyłącznie main i zielony przebieg dla pary.
- [x] #2 Oba repo digesty potwierdzone i następny przebieg pomija identyczne wejścia.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 Odnośnik do udanego przebiegu, dwa digesty i dowód pominięcia
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Publikacja https://github.com/elconcept/patron-build/actions/runs/52420233639 potwierdziła backend sha256:3dff92a32bda74139bb8e50b31a4c2a40e7cabca95e46c4b307fa4d2e5491df8 i frontend sha256:2f51253ad93d0b13f5ca81637937ef069940a6dcd0050bf9e3028fa79c78e04d. Bot zapisał release.json w 607cd36. https://github.com/elconcept/patron-build/actions/runs/52421735153 potwierdził tę samą parę i aliasy, pomijając trzy zadania. Na GitHubie tylko main. Bez wdrożenia. Raport 08.
<!-- SECTION:FINAL_SUMMARY:END -->

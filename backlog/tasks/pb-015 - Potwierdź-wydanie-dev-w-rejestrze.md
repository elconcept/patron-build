---
id: PB-015
title: Potwierdź wydanie dev w rejestrze
status: In Progress
assignee:
  - '@coordinator'
created_date: '2026-12-28T21:59:37Z'
updated_date: '2026-12-29T00:01:18Z'
field_updated_at:
  content: '2026-12-28T22:01:54.905Z'
  status: '2026-12-29T00:01:18.437Z'
  assignee: '2026-12-29T00:01:18.437Z'
labels: []
milestone: m-3
dependencies:
  - PB-014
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
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Koordynator. Wyślij main, sprawdź Actions od rozwiązania źródeł do publikacji. Porównaj digesty wersji i latest w Docker Hub. Nie uruchamiaj produkcji.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 GitHub wskazuje wyłącznie main i zielony przebieg dla pary.
- [ ] #2 Oba repo digesty potwierdzone i następny przebieg pomija identyczne wejścia.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 Odnośnik do udanego przebiegu, dwa digesty i dowód pominięcia
<!-- DOD:END -->

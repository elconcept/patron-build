---
id: PB-015
title: Potwierdź wydanie dev w rejestrze
status: In Progress
assignee:
  - '@coordinator'
created_date: '2026-12-28T21:59:37Z'
updated_date: '2026-12-29T00:49:59Z'
field_updated_at:
  status: '2026-12-29T00:49:59.672Z'
  assignee: '2026-12-29T00:01:18.437Z'
  content: '2026-12-29T00:44:05.616Z'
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

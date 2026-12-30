---
id: PB-073
title: Sprawdź routing i konflikty pluginów CPA na kontrolowanych limitach
status: To Do
assignee: []
created_date: '2026-12-30T01:12:58Z'
labels: []
milestone: m-8
dependencies:
  - PB-072
documentation:
  - doc-002
priority: high
ordinal: 73000
workflow_history:
  - at: '2026-12-30T01:12:59Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Izolowana instancja tej samej wersji CPA, prywatne testy, docs/models.md, docs/reports. Ścieżki czatu i narzędzi, bez kluczy produkcyjnych.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 429 przełącza kolejno przydziały i modele. Błąd wejścia nie zmienia celu.
- [ ] #2 Po rozpoczęciu strumienia nie ma ponowienia. Źródła free tier są rozróżniane.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 Zarejestruj kolejność rzeczywistych żądań w lokalnej próbie.
<!-- DOD:END -->

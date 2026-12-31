---
id: PB-046
title: Przydziel oddzielny klucz i pule CPA
status: In Progress
assignee:
  - '@coordinator'
created_date: '2026-12-29T15:05:14Z'
updated_date: '2026-12-30T04:06:01Z'
field_updated_at:
  content: '2026-12-30T01:13:00.004Z'
  status: '2026-12-30T04:06:01.408Z'
  assignee: '2026-12-30T04:06:01.408Z'
labels: []
milestone: m-8
dependencies:
  - PB-044
  - PB-074
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-002
priority: high
ordinal: 46000
workflow_history:
  - at: '2026-12-29T15:05:14Z'
    status: To Do
  - at: '2026-12-30T04:06:01Z'
    from: To Do
    status: In Progress
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Prywatna konfiguracja klienta CPA i .env, docs/models.md, docs/reports. Bez zmian kont innych klientów.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Trzy stałe aliasy i wybrane dodatkowe modele są widoczne w Patronie.
- [ ] #2 Wyczerpanie wszystkich kont bieżącego poziomu kieruje do kolejnego poziomu i na końcu do free tier.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 Sprawdź izolację oraz rzeczywiste możliwości lokalnej wersji CPA.
<!-- DOD:END -->

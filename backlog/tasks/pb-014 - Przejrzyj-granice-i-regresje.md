---
id: PB-014
title: Przejrzyj granice i regresje
status: To Do
assignee: []
created_date: '2026-12-28T21:59:37Z'
updated_date: '2026-12-28T23:16:18Z'
field_updated_at:
  content: '2026-12-28T23:16:18.093Z'
labels: []
milestone: m-3
dependencies:
  - PB-010
  - PB-011
  - PB-013
  - PB-016
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-001
priority: high
ordinal: 14000
workflow_history:
  - at: '2026-12-28T21:59:37Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Tylko odczyt. Porównaj wszystkie hunki z rejestrem, sprawdź zakres sekretów, odmowę po drift i ryzyko naruszenia zachowania przy braku env.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Raport zawiera dowód dla każdego wyjątku i listę braków.
- [ ] #2 Koordynator odtworzył znalezione błędy albo udokumentował odrzucenie.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 npm run verify i niezależny przegląd różnic
<!-- DOD:END -->

---
id: PB-059
title: Obejmij Compose i runtime sumą receptury
status: In Progress
assignee:
  - '@coordinator'
created_date: '2026-12-29T22:00:27Z'
updated_date: '2026-12-29T22:00:43Z'
field_updated_at:
  status: '2026-12-29T22:00:43.584Z'
  assignee: '2026-12-29T22:00:43.584Z'
labels: []
milestone: m-6
dependencies:
  - PB-032
  - PB-054
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-002
ordinal: 59000
workflow_history:
  - at: '2026-12-29T22:00:27Z'
    status: To Do
  - at: '2026-12-29T22:00:43Z'
    from: To Do
    status: In Progress
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
tools/guard.mjs, tests/{guard,workflow}.test.mjs, .github/workflows/patron.yml, .github/CODEOWNERS, docs/publishing.md i docs/reports. Wyrównaj zakres zatwierdzanych wejść wersji z faktycznym kodem uruchomienia.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Oba sprawdzenia Actions, polecenie Node i CODEOWNERS obejmują runtime i compose.yaml. Push zmienionych wejść uruchamia weryfikację.
- [ ] #2 Zmiana wejścia lub zgód zmienia sumę. Zmiana gitlinka i sources.lock.json pozostaje niezależna.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 Test zmiany w kopii Git, npm run verify i dwie metody obliczenia tej samej sumy. Bez zmiany zmiennej właściciela.
<!-- DOD:END -->

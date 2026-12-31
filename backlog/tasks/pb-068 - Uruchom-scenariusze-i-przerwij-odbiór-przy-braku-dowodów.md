---
id: PB-068
title: Uruchom scenariusze i przerwij odbiór przy braku dowodów
status: In Progress
assignee:
  - '@coordinator'
created_date: '2026-12-29T23:29:43Z'
updated_date: '2026-12-30T00:19:50Z'
field_updated_at:
  status: '2026-12-30T00:19:50.163Z'
  assignee: '2026-12-30T00:19:50.163Z'
labels: []
milestone: m-6
dependencies:
  - PB-064
  - PB-065
  - PB-067
  - PB-039
  - PB-041
  - PB-042
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-002
ordinal: 68000
workflow_history:
  - at: '2026-12-29T23:29:43Z'
    status: To Do
  - at: '2026-12-30T00:19:50Z'
    from: To Do
    status: In Progress
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
tests/e2e/{run,steps,bootstrap,instance}.mjs, tests/{steps,run,instance}.test.mjs, docs/runtime.md, docs/reports. Połącz scenariusze, potwierdź trwałość po restarcie. Wadliwy krok nie może zwrócić sukcesu.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Każda kontrola włącznie z działającymi obrazami, dwoma startami i ośmioma odpowiedziami jest wymagana.
- [ ] #2 Po błędzie sprzątanie działa bez emisji danych prywatnych. Dodatkowe próby nie ukrywają awarii.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 Sprawdź kolejność, wymagane zależności, brak wydania po błędzie i zachowanie przy przerwaniu. Odbiór pozytywny w PB-062 i PB-043.
<!-- DOD:END -->

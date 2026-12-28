---
id: PB-008
title: Odtwórz niezbędne kroki Dockerfile
status: To Do
assignee: []
created_date: '2026-12-28T21:59:36Z'
updated_date: '2026-12-28T22:01:54Z'
field_updated_at:
  content: '2026-12-28T22:01:54.814Z'
labels: []
milestone: m-2
dependencies: []
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-001
priority: high
ordinal: 8000
workflow_history:
  - at: '2026-12-28T21:59:36Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
changes/ i tests/docker.test.mjs. Odtwórz błąd oryginału, zastosuj wyłącznie zatwierdzone wyjątki pakowania i sprawdź minimalny diff. Dla każdej brakującej zgody otwórz pytanie i zatrzymaj ten krok.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Backend Node 22 z zachowaniem obu npm ci, bez zbędnych narzędzi.
- [ ] #2 Frontend przechodzi TypeScript bez wyłączenia testów i bez niezatwierdzonych zmian.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 node --test tests/docker.test.mjs oraz dwa udane buildy Compose
<!-- DOD:END -->

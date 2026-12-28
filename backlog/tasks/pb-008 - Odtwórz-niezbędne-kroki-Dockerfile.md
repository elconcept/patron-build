---
id: PB-008
title: Odtwórz niezbędne kroki Dockerfile
status: Done
assignee:
  - '@coordinator'
created_date: '2026-12-28T21:59:36Z'
updated_date: '2026-12-28T22:20:14Z'
field_updated_at:
  status: '2026-12-28T22:20:14.269Z'
  assignee: '2026-12-28T22:06:19.091Z'
  content: '2026-12-28T22:20:14.270Z'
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
  - at: '2026-12-28T22:06:19Z'
    from: To Do
    status: In Progress
  - at: '2026-12-28T22:20:14Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
changes/ i tests/docker.test.mjs. Odtwórz błąd oryginału, zastosuj wyłącznie zatwierdzone wyjątki pakowania i sprawdź minimalny diff. Dla każdej brakującej zgody otwórz pytanie i zatrzymaj ten krok.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Backend Node 22 z zachowaniem obu npm ci, bez zbędnych narzędzi.
- [x] #2 Frontend przechodzi TypeScript bez wyłączenia testów i bez niezatwierdzonych zmian.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 node --test tests/docker.test.mjs oraz dwa udane buildy Compose
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Czysty 8516526 odtworzył brak binariów Node 20 i TS2307. Po zgodach oba obrazy zbudowane. Starczył Node 22.24.0, frontend na 20.20.2. Brak pliku z buildera w runtime.
<!-- SECTION:FINAL_SUMMARY:END -->

## Questions & answers

<!-- SECTION:QUESTIONS:BEGIN -->
### Q1

Asked 2026-12-28T22:06:19Z

> Czy dopuścić skopiowanie builtinWorkflows.ts do buildera po ustaleniu przyczyny TS2307?

Answered 2026-12-28T22:06:19Z

> Właściciel 2026-12-28 dopuścił po potwierdzeniu błędu upstream. Potwierdzono na czystym main 8516526, test z 4588598 poza kontekstem frontend, Dockerfile z 4cf6641.
<!-- SECTION:QUESTIONS:END -->

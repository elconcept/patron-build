---
id: PB-038
title: Ogranicz inferencję E2E do openrouter/free
status: To Do
assignee: []
created_date: '2026-12-29T15:05:12Z'
labels: []
milestone: m-6
dependencies:
  - PB-027
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-002
ordinal: 38000
workflow_history:
  - at: '2026-12-29T15:05:12Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
runtime/free-router.mjs, tests/free-router.test.mjs, docs/reports. Klucz wyłącznie w bramie testowej.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Każde żądanie wysyłane do dostawcy ma model openrouter/free i bezpłatną stawkę.
- [ ] #2 Obcy host, płatne dodatki, przekierowanie i brak klucza nie mogą ujawnić klucza lub wywołać płatnego modelu.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 Testy negatywne i rzeczywista odpowiedź na syntetyczne pytanie przez bezpłatny router.
<!-- DOD:END -->

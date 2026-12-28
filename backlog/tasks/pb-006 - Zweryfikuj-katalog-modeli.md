---
id: PB-006
title: Zweryfikuj katalog modeli
status: To Do
assignee: []
created_date: '2026-12-28T21:59:36Z'
updated_date: '2026-12-28T22:01:54Z'
field_updated_at:
  content: '2026-12-28T22:01:54.790Z'
labels: []
milestone: m-1
dependencies: []
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-001
priority: medium
ordinal: 6000
workflow_history:
  - at: '2026-12-28T21:59:36Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
changes/catalog.ts i tests/catalog.test.mjs. Wspólny czysty parser PATRON_MODELS dla obu obrazów. Lista CSV identyfikatorów upstream. Zachowaj prefiksy claude-, gemini-, gpt-, openrouter/ i ollama/. Bez kluczy i URL.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Brak listy pozostawia oryginalne modele. Poprawna zachowuje kolejność i rozróżnia pięć grup.
- [ ] #2 Odrzuć duplikaty, pusty element, kod HTML oraz nierozpoznane identyfikatory.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 node --test tests/catalog.test.mjs
<!-- DOD:END -->

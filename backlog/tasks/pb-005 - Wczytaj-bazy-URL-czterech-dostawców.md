---
id: PB-005
title: Wczytaj bazy URL czterech dostawców
status: In Progress
assignee:
  - '@deepseek-free'
created_date: '2026-12-28T21:59:36Z'
updated_date: '2026-12-28T22:15:08Z'
field_updated_at:
  content: '2026-12-28T22:01:54.773Z'
  status: '2026-12-28T22:15:08.549Z'
  assignee: '2026-12-28T22:15:08.549Z'
labels: []
milestone: m-1
dependencies: []
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-001
priority: medium
ordinal: 5000
workflow_history:
  - at: '2026-12-28T21:59:36Z'
    status: To Do
  - at: '2026-12-28T22:15:08Z'
    from: To Do
    status: In Progress
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
changes/url.patch i tests/url.test.mjs. Użyj ANTHROPIC_BASE_URL, OPENAI_BASE_URL, GOOGLE_GEMINI_BASE_URL i OPENROUTER_BASE_URL w backend/src/lib/llm. Nie zmieniaj generowania żądań.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Zachowaj wartości domyślne i końcówki w tym /responses oraz /credits.
- [ ] #2 Odmawiaj wartościom spoza HTTP(S) i poświadczeniom w adresie.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 node --test tests/url.test.mjs
<!-- DOD:END -->

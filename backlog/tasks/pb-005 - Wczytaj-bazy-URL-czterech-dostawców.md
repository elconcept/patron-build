---
id: PB-005
title: Wczytaj bazy URL czterech dostawców
status: Done
assignee:
  - '@deepseek-free'
created_date: '2026-12-28T21:59:36Z'
updated_date: '2026-12-28T22:20:14Z'
field_updated_at:
  status: '2026-12-28T22:20:14.099Z'
  assignee: '2026-12-28T22:15:08.549Z'
  content: '2026-12-28T22:20:14.099Z'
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
  - at: '2026-12-28T22:20:14Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
changes/url.patch i tests/url.test.mjs. Użyj ANTHROPIC_BASE_URL, OPENAI_BASE_URL, GOOGLE_GEMINI_BASE_URL i OPENROUTER_BASE_URL w backend/src/lib/llm. Nie zmieniaj generowania żądań.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Zachowaj wartości domyślne i końcówki w tym /responses oraz /credits.
- [x] #2 Odmawiaj wartościom spoza HTTP(S) i poświadczeniom w adresie.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 node --test tests/url.test.mjs
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
DeepSeek free. Sprawdzono diff czterech adapterów, 6/6 testów po powtórzeniu. Bez zmian kontraktów dostawców.
<!-- SECTION:FINAL_SUMMARY:END -->

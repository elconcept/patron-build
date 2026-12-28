---
id: PB-001
title: Sprawdź manifest MCP
status: Done
assignee:
  - '@deepseek-free'
created_date: '2026-12-28T21:59:35Z'
updated_date: '2026-12-28T22:06:18Z'
field_updated_at:
  status: '2026-12-28T22:06:18.730Z'
  assignee: '2026-12-28T22:01:55.084Z'
  content: '2026-12-28T22:06:18.730Z'
labels: []
milestone: m-0
dependencies: []
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-001
priority: medium
ordinal: 1000
workflow_history:
  - at: '2026-12-28T21:59:35Z'
    status: To Do
  - at: '2026-12-28T22:01:55Z'
    from: To Do
    status: In Progress
  - at: '2026-12-28T22:06:18Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
tools/manifest.mjs i tests/manifest.test.mjs. Eksportuj validateManifest(items, names). Wymagaj jednego dokładnego wpisu stdio na nazwę, command node, enabled true i args z /app/mcp-bundled/<name>/dist/index.js. Nie czytaj sieci.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Pełny manifest działa niezależnie od kolejności.
- [x] #2 Brak, nadmiar, duplikat, inna ścieżka lub dodatkowe opcje powodują wyjątek.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 node --test tests/manifest.test.mjs
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
DeepSeek free. Przegląd dokładnych pól i ponowne node --test tests/manifest.test.mjs, 6/6.
<!-- SECTION:FINAL_SUMMARY:END -->

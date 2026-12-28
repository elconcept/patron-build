---
id: PB-002
title: Oddziel dane publiczne od sekretów
status: In Progress
assignee:
  - '@deepseek-free'
created_date: '2026-12-28T21:59:35Z'
updated_date: '2026-12-28T22:06:18Z'
field_updated_at:
  content: '2026-12-28T22:01:54.731Z'
  status: '2026-12-28T22:06:18.914Z'
  assignee: '2026-12-28T22:06:18.914Z'
labels: []
milestone: m-0
dependencies: []
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-001
priority: medium
ordinal: 2000
workflow_history:
  - at: '2026-12-28T21:59:35Z'
    status: To Do
  - at: '2026-12-28T22:06:18Z'
    from: To Do
    status: In Progress
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
tools/public-config.mjs i tests/public-config.test.mjs. Eksportuj publicConfig(env). Zwróć wyłącznie trzy wejścia NEXT_PUBLIC_* z Docker Compose. Sprawdź URL HTTP(S) bez poświadczeń, query ani fragmentu i klucz sb_publishable_ lub JWT roli anon. Błędy bez wartości.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Trzy poprawne wartości przechodzą bez zmian.
- [ ] #2 Brak, service_role i URL z hasłem są odrzucane bez wycieku.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 node --test tests/public-config.test.mjs
<!-- DOD:END -->

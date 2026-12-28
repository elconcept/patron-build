---
id: PB-002
title: Oddziel dane publiczne od sekretów
status: Done
assignee:
  - '@deepseek-free'
created_date: '2026-12-28T21:59:35Z'
updated_date: '2026-12-28T22:09:26Z'
field_updated_at:
  status: '2026-12-28T22:09:26.010Z'
  assignee: '2026-12-28T22:06:18.914Z'
  content: '2026-12-28T22:09:26.010Z'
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
  - at: '2026-12-28T22:09:26Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
tools/public-config.mjs i tests/public-config.test.mjs. Eksportuj publicConfig(env). Zwróć wyłącznie trzy wejścia NEXT_PUBLIC_* z Docker Compose. Sprawdź URL HTTP(S) bez poświadczeń, query ani fragmentu i klucz sb_publishable_ lub JWT roli anon. Błędy bez wartości.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Trzy poprawne wartości przechodzą bez zmian.
- [x] #2 Brak, service_role i URL z hasłem są odrzucane bez wycieku.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 node --test tests/public-config.test.mjs
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
DeepSeek free. Sprawdzono tylko trzy publiczne pola, odrzucenie service_role i brak wartości w błędach. 6/6 testów po ponowieniu.
<!-- SECTION:FINAL_SUMMARY:END -->

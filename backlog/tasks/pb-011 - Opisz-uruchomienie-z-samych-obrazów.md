---
id: PB-011
title: Opisz uruchomienie z samych obrazów
status: Done
assignee:
  - '@deepseek-free'
created_date: '2026-12-28T21:59:37Z'
updated_date: '2026-12-28T22:59:43Z'
field_updated_at:
  status: '2026-12-28T22:59:43.321Z'
  assignee: '2026-12-28T22:47:11.862Z'
  content: '2026-12-28T22:59:43.321Z'
labels: []
milestone: m-2
dependencies:
  - PB-005
  - PB-007
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-001
priority: medium
ordinal: 11000
workflow_history:
  - at: '2026-12-28T21:59:37Z'
    status: To Do
  - at: '2026-12-28T22:47:11Z'
    from: To Do
    status: In Progress
  - at: '2026-12-28T22:59:43Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
.env.example i docs/runtime.md. Uwzględnij obie usługi, trzy parametry publiczne, Supabase, MinIO, cztery URL-e i katalog. Bez stacka produkcyjnego.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Instrukcja pozwala zmienić listę bez przebudowy i rozróżnia build od runtime.
- [x] #2 Brak sekretów i wymogu checkoutu przy uruchamianiu obrazów.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 Porównaj z patron/.env.docker.example i docker-compose.yml
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
DeepSeek free przygotował szablon i instrukcję. Zweryfikowano nazwy w Compose i źródłach, CSV, zgodność CSP, przekazanie samego SUPABASE_SECRET_KEY do frontendu i wymagania dla wolumenu bramy.
<!-- SECTION:FINAL_SUMMARY:END -->

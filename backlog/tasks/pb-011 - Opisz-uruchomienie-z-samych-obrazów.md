---
id: PB-011
title: Opisz uruchomienie z samych obrazów
status: To Do
assignee: []
created_date: '2026-12-28T21:59:37Z'
updated_date: '2026-12-28T22:01:54Z'
field_updated_at:
  content: '2026-12-28T22:01:54.858Z'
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
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
.env.example i docs/runtime.md. Uwzględnij obie usługi, trzy parametry publiczne, Supabase, MinIO, cztery URL-e i katalog. Bez stacka produkcyjnego.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Instrukcja pozwala zmienić listę bez przebudowy i rozróżnia build od runtime.
- [ ] #2 Brak sekretów i wymogu checkoutu przy uruchamianiu obrazów.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 Porównaj z patron/.env.docker.example i docker-compose.yml
<!-- DOD:END -->

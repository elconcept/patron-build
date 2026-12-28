---
id: PB-010
title: Zweryfikuj gotową parę obrazów
status: To Do
assignee: []
created_date: '2026-12-28T21:59:37Z'
updated_date: '2026-12-28T22:01:54Z'
field_updated_at:
  content: '2026-12-28T22:01:54.846Z'
labels: []
milestone: m-2
dependencies:
  - PB-002
  - PB-004
  - PB-005
  - PB-007
  - PB-008
  - PB-009
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-001
priority: high
ordinal: 10000
workflow_history:
  - at: '2026-12-28T21:59:37Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
tools/build.sh, tools/smoke.sh i testy. Wywołaj Compose bez wdrożenia. Sprawdź użytkownika, manifest, korpus i HTTP w izolacji bez prawdziwych danych.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Obie usługi działają na obrazie w izolacji, z konfiguracją testową.
- [ ] #2 Ten sam obraz przyjmuje dwa różne katalogi, a logi nie zawierają kluczy.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 bash tools/build.sh i test obrazów z dwoma konfiguracjami
<!-- DOD:END -->

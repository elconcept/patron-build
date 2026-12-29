---
id: PB-039
title: Zweryfikuj czat oraz pytanie o akta
status: To Do
assignee: []
created_date: '2026-12-29T15:05:12Z'
updated_date: '2026-12-29T15:52:50Z'
field_updated_at:
  content: '2026-12-29T15:52:50.705Z'
labels: []
milestone: m-6
dependencies:
  - PB-037
  - PB-038
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-002
ordinal: 39000
workflow_history:
  - at: '2026-12-29T15:05:13Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
tests/e2e/chat.mjs, docs/reports. Dwa konteksty, narzędzie i postęp w SSE.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Otrzymano i zapisano odpowiedź zwykłego czatu i odpowiedź trafiającą w znacznik z akt.
- [ ] #2 Wykonano narzędzie i potwierdzono poprawne powiązanie ze źródłem.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 Sprawdź rzeczywiste zdarzenia SSE i źródło odpowiedzi na pytanie o akta.
<!-- DOD:END -->

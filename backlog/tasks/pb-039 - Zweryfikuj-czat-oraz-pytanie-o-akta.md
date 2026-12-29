---
id: PB-039
title: Zweryfikuj czat oraz pytanie o akta
status: Done
assignee:
  - '@coordinator'
created_date: '2026-12-29T15:05:12Z'
updated_date: '2026-12-29T20:20:03Z'
field_updated_at:
  status: '2026-12-29T20:20:03.871Z'
  assignee: '2026-12-29T20:10:55.266Z'
  content: '2026-12-29T20:20:03.872Z'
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
  - at: '2026-12-29T20:10:55Z'
    from: To Do
    status: In Progress
  - at: '2026-12-29T20:20:03Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
tests/e2e/chat.mjs, docs/reports. Dwa konteksty, narzędzie i postęp w SSE.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Otrzymano i zapisano odpowiedź zwykłego czatu i odpowiedź trafiającą w znacznik z akt.
- [x] #2 Wykonano narzędzie i potwierdzono poprawne powiązanie ze źródłem.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 Sprawdź rzeczywiste zdarzenia SSE i źródło odpowiedzi na pytanie o akta.
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Dwa pełne przebiegi rozmów z openrouter/free. SSE, read_document, zgodny z V1 cytat verified, obie liczby, historia oraz audyt llm_route. Raport 34.
<!-- SECTION:FINAL_SUMMARY:END -->

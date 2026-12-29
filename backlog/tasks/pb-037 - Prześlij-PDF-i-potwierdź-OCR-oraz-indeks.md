---
id: PB-037
title: Prześlij PDF i potwierdź OCR oraz indeks
status: To Do
assignee: []
created_date: '2026-12-29T15:05:12Z'
updated_date: '2026-12-29T15:52:50Z'
field_updated_at:
  content: '2026-12-29T15:52:50.200Z'
labels: []
milestone: m-6
dependencies:
  - PB-028
  - PB-036
  - PB-048
  - PB-049
  - PB-050
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-002
ordinal: 37000
workflow_history:
  - at: '2026-12-29T15:05:12Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
tests/e2e/scan.*, tests/e2e/documents.mjs, docs/reports. Syntetyczny PDF, jedna strona rastrowa.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Sprawdzono brak warstwy tekstowej, odczyt Azure i trwały niepusty wektor w PostgreSQL.
- [ ] #2 Wyszukanie parafrazy i odczyt OCR w czacie działają po restarcie backendu.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 Sprawdź wektory i źródło dopasowania, nie akceptuj samego BM25.
<!-- DOD:END -->

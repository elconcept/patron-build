---
id: PB-037
title: Prześlij PDF i potwierdź OCR oraz indeks
status: Done
assignee:
  - '@coordinator'
created_date: '2026-12-29T15:05:12Z'
updated_date: '2026-12-29T20:10:39Z'
field_updated_at:
  status: '2026-12-29T20:10:39.036Z'
  assignee: '2026-12-29T19:33:45.085Z'
  content: '2026-12-29T20:10:39.036Z'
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
  - at: '2026-12-29T19:33:45Z'
    from: To Do
    status: In Progress
  - at: '2026-12-29T20:10:39Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
tests/e2e/scan.*, tests/e2e/documents.mjs, docs/reports. Syntetyczny PDF, jedna strona rastrowa.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Sprawdzono brak warstwy tekstowej, odczyt Azure i trwały niepusty wektor w PostgreSQL.
- [x] #2 Wyszukanie parafrazy i odczyt OCR w czacie działają po restarcie backendu.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 Sprawdź wektory i źródło dopasowania, nie akceptuj samego BM25.
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Przegląd i powtórzenie pełnego uploadu. Azure potwierdzone skrótem, E5 384D w PG. Po restarcie V1 z MinIO, tekst w czacie, wektor 1, BM25 0 i kontrola dodatnia 1. Raport 33.
<!-- SECTION:FINAL_SUMMARY:END -->

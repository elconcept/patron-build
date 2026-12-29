---
id: PB-042
title: Utwórz i zmień DOCX z potwierdzeniem
status: Done
assignee:
  - '@coordinator'
created_date: '2026-12-29T15:05:13Z'
updated_date: '2026-12-29T20:48:24Z'
field_updated_at:
  status: '2026-12-29T20:48:24.914Z'
  assignee: '2026-12-29T20:09:08.665Z'
  content: '2026-12-29T20:48:24.914Z'
labels: []
milestone: m-6
dependencies:
  - PB-036
  - PB-038
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-002
ordinal: 42000
workflow_history:
  - at: '2026-12-29T15:05:13Z'
    status: To Do
  - at: '2026-12-29T20:09:08Z'
    from: To Do
    status: In Progress
  - at: '2026-12-29T20:48:24Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
tests/e2e/docx.mjs, docs/reports. Wbudowane narzędzia i akceptacja konkretnej operacji w teście.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Utworzenie i edycja pozostawiają poprawny OOXML z oczekiwaną treścią.
- [x] #2 Rozróżniono obie wersje i sprawdzono audyt.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 Pobierz pliki po operacjach i porównaj document.xml oraz wersje.
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Na osobnej sprawie przeszły generate_docx, read_document, edit_document, dwie karty i przyjęcie poprawki. Sprawdzono pobrane V1, V2, V2 po akceptacji, audyt i pięć odmów dla plików. Raport 35.
<!-- SECTION:FINAL_SUMMARY:END -->

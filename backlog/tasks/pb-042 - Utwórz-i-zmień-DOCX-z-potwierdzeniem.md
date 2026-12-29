---
id: PB-042
title: Utwórz i zmień DOCX z potwierdzeniem
status: To Do
assignee: []
created_date: '2026-12-29T15:05:13Z'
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
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
tests/e2e/docx.mjs, docs/reports. Wbudowane narzędzia i akceptacja konkretnej operacji w teście.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Utworzenie i edycja pozostawiają poprawny OOXML z oczekiwaną treścią.
- [ ] #2 Rozróżniono obie wersje i sprawdzono audyt.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 Pobierz pliki po operacjach i porównaj document.xml oraz wersje.
<!-- DOD:END -->

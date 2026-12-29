---
id: PB-049
title: Podłącz Azure Document Intelligence i zapasowy Tesseract
status: In Progress
assignee:
  - '@coordinator'
created_date: '2026-12-29T15:52:49Z'
updated_date: '2026-12-29T15:52:51Z'
field_updated_at:
  status: '2026-12-29T15:52:51.095Z'
  assignee: '2026-12-29T15:52:51.095Z'
labels: []
milestone: m-5
dependencies:
  - PB-028
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-002
ordinal: 49000
workflow_history:
  - at: '2026-12-29T15:52:49Z'
    status: To Do
  - at: '2026-12-29T15:52:51Z'
    from: To Do
    status: In Progress
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
changes/ocr.cjs, changes/docker.patch, tools/guard.mjs, tools/smoke.sh, policy, tests/{ocr,docker}.test.mjs, runtime/probe.cjs, rejestr i raporty. Natywny PATRON_OCR_CMD, bez kluczy w warstwach.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Azure odczytuje syntetyczny skan w teście. Przy braku usługi działa lokalny silnik PL i EN.
- [ ] #2 Brak kluczy w błędach i binariach. Wadliwy adres lub przekierowanie nie dostaje sekretu.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 Testy błędów, rzeczywistego dokumentu, lokalnego silnika i regresji Patron.
<!-- DOD:END -->

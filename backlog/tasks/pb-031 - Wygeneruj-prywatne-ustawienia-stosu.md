---
id: PB-031
title: Wygeneruj prywatne ustawienia stosu
status: To Do
assignee: []
created_date: '2026-12-29T15:05:11Z'
labels: []
milestone: m-5
dependencies:
  - PB-027
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-002
ordinal: 31000
workflow_history:
  - at: '2026-12-29T15:05:11Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
runtime/config.mjs, tests/config.test.mjs, .env.example, docs/reports. Dane publiczne wydania oddziel od haseł i JWT.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Generator tworzy prywatny plik 0600 i różne silne hasła, bez wypisywania ich.
- [ ] #2 Ponowienie zachowuje konfigurację. Symlink, puste lub niezgodne wartości są odrzucane.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 node --test tests/config.test.mjs oraz kontrola git check-ignore.
<!-- DOD:END -->

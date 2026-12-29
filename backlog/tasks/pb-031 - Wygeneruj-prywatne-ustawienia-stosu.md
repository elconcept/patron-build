---
id: PB-031
title: Wygeneruj prywatne ustawienia stosu
status: Done
assignee:
  - '@coordinator'
created_date: '2026-12-29T15:05:11Z'
updated_date: '2026-12-29T16:31:31Z'
field_updated_at:
  status: '2026-12-29T16:31:31.825Z'
  assignee: '2026-12-29T15:07:56.146Z'
  content: '2026-12-29T16:31:31.825Z'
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
  - at: '2026-12-29T15:07:56Z'
    from: To Do
    status: In Progress
  - at: '2026-12-29T16:31:31Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
runtime/config.mjs, tests/config.test.mjs, .env.example, docs/reports. Dane publiczne wydania oddziel od haseł i JWT.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Generator tworzy prywatny plik 0600 i różne silne hasła, bez wypisywania ich.
- [x] #2 Ponowienie zachowuje konfigurację. Symlink, puste lub niezgodne wartości są odrzucane.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 node --test tests/config.test.mjs oraz kontrola git check-ignore.
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
9 testów, pięć jednoczesnych uruchomień, git check-ignore dla obu nazw. Raport 21.
<!-- SECTION:FINAL_SUMMARY:END -->

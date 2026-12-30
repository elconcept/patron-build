---
id: PB-071
title: Zachowaj czytelność publicznych wejść bazy przy umask 077
status: Done
assignee:
  - '@coordinator'
created_date: '2026-12-30T00:08:06Z'
updated_date: '2026-12-30T00:12:23Z'
field_updated_at:
  status: '2026-12-30T00:12:23.439Z'
  assignee: '2026-12-30T00:08:07.518Z'
  content: '2026-12-30T00:12:23.439Z'
labels: []
milestone: m-5
dependencies:
  - PB-032
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-002
ordinal: 71000
workflow_history:
  - at: '2026-12-30T00:08:06Z'
    status: To Do
  - at: '2026-12-30T00:08:07Z'
    from: To Do
    status: In Progress
  - at: '2026-12-30T00:12:23Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
runtime/db/inputs.mjs, tests/compose.test.mjs, docs/reports. Odtworzono Permission denied dla 98-webhooks.sql. Utrzymaj prywatność katalogu i .env, nadaj deklarowane 0644 wyłącznie nowym zweryfikowanym publicznym plikom przed podłączeniem do kontenerów.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Przy umask 077 nowe pliki schematu i wejść Supabase mają tryb 0644. .env pozostaje 0600.
- [x] #2 Odczyt po zapisie i suma bez zmian, brak podmian dowiązań oraz plików istniejących.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 Test regresji oraz rzeczywista inicjalizacja odrębnego pustego wolumenu i kontrola znacznika przy umask 077.
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Przy umask 077 inicjalizacja z nowym wolumenem, dwie kontrole sumy schematu, pliki publiczne 0644, prywatny .env 0600. 20 testów. Raport 52.
<!-- SECTION:FINAL_SUMMARY:END -->

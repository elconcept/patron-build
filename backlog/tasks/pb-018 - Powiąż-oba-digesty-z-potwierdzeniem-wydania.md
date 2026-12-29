---
id: PB-018
title: Powiąż oba digesty z potwierdzeniem wydania
status: Done
assignee:
  - '@coordinator'
created_date: '2026-12-29T00:07:04Z'
updated_date: '2026-12-29T00:44:05Z'
field_updated_at:
  content: '2026-12-29T00:44:05.226Z'
  status: '2026-12-29T00:44:05.226Z'
labels: []
milestone: m-3
dependencies:
  - PB-014
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-001
ordinal: 18000
workflow_history:
  - at: '2026-12-29T00:07:04Z'
    status: In Progress
  - at: '2026-12-29T00:44:05Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Workflow, tools/receipt.mjs, tools/publish.sh, tools/build.sh, tests/ i dokumentacja. Zapisz wspólny manifest po kontroli digestów i stanu źródeł. Rozdziel zapis od budowy, wykorzystaj manifest przy rozpoznaniu braku zmian i odmów nadpisania odebranych wersji. Mierz miejsce i usuwaj własną kopię po budowie. Bez zmian kontekstu lub kodu Patron.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Błędny digest lub rozjazd źródeł nie uprawniają do pominięcia.
- [x] #2 Dwa digesty, osiem SHA, receptura i URL przebiegu są razem. Brak danych prywatnych.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 Testy warunków odmowy, actionlint, ShellCheck i npm run verify.
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Testy warunków odmowy, ręczna próba odczytu i zapisu w oddzielnym klonie oraz niezależny przegląd DeepSeek free potwierdziły granice pary i brak dodatkowych odstępstw. npm run verify 66/66, actionlint, ShellCheck oraz standardowy zizmor offline bez błędów. Rzeczywisty zapis po publikacji w PB-015. Raport 06 w docs/reports.
<!-- SECTION:FINAL_SUMMARY:END -->

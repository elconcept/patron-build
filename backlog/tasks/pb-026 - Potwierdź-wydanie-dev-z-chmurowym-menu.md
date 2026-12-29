---
id: PB-026
title: Potwierdź wydanie dev z chmurowym menu
status: Done
assignee:
  - '@coordinator'
created_date: '2026-12-29T03:01:12Z'
updated_date: '2026-12-29T03:47:12Z'
field_updated_at:
  status: '2026-12-29T03:47:12.180Z'
  assignee: '2026-12-29T03:31:47.167Z'
  content: '2026-12-29T03:47:12.180Z'
labels: []
milestone: m-3
dependencies:
  - PB-025
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-001
ordinal: 26000
workflow_history:
  - at: '2026-12-29T03:01:12Z'
    status: To Do
  - at: '2026-12-29T03:31:47Z'
    from: To Do
    status: In Progress
  - at: '2026-12-29T03:47:12Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Koordynator. Sprawdź zgodność z decyzją właściciela i dwoma obliczeniami sumy receptury. Użyj istniejącego workflow i manifestu. Bez zmian kodu, obrazu poza zatwierdzonym zakresem, sekretów i wdrożeń. W repo tylko karta, raport i manifest bota.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Sprawdź bieżący main Patron i siedem SHA, zweryfikuj przebieg testów i publikację obu digestów.
- [x] #2 Porównaj manifest i powtórną kontrolę tej samej wersji w rejestrze. Potwierdź pominięcie budowy przy zgodnych wejściach.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 Zapisano odnośniki do przebiegów, oba digesty, porównanie receptury, ograniczenia i poprzedni manifest do wycofania.
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Raport 14. GitHub Actions 52441616115 potwierdził testy pary pobranej z rejestru, wersje i oba aliasy. Manifest 44924be wiąże 8 SHA i sumę 98decc5a z sha-480683f4437822e9d986ad88. Ręczne powtórzenie 52443155784 potwierdziło oba digesty i pominęło budowę. Brak wdrożenia.
<!-- SECTION:FINAL_SUMMARY:END -->

---
id: PB-026
title: Potwierdź wydanie dev z chmurowym menu
status: To Do
assignee: []
created_date: '2026-12-29T03:01:12Z'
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
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Koordynator. Sprawdź zgodność z decyzją właściciela i dwoma obliczeniami sumy receptury. Użyj istniejącego workflow i manifestu. Bez zmian kodu, obrazu poza zatwierdzonym zakresem, sekretów i wdrożeń. W repo tylko karta, raport i manifest bota.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Sprawdź bieżący main Patron i siedem SHA, zweryfikuj przebieg testów i publikację obu digestów.
- [ ] #2 Porównaj manifest i powtórną kontrolę tej samej wersji w rejestrze. Potwierdź pominięcie budowy przy zgodnych wejściach.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 Zapisano odnośniki do przebiegów, oba digesty, porównanie receptury, ograniczenia i poprzedni manifest do wycofania.
<!-- DOD:END -->

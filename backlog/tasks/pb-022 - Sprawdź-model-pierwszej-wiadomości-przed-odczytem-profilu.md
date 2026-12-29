---
id: PB-022
title: Sprawdź model pierwszej wiadomości przed odczytem profilu
status: Done
assignee:
  - '@coordinator'
created_date: '2026-12-29T01:56:29Z'
updated_date: '2026-12-29T02:14:24Z'
field_updated_at:
  status: '2026-12-29T02:14:24.126Z'
  assignee: '2026-12-29T01:56:30.106Z'
  content: '2026-12-29T02:14:24.127Z'
labels: []
milestone: m-2
dependencies:
  - PB-021
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-001
ordinal: 22000
workflow_history:
  - at: '2026-12-29T01:56:29Z'
    status: To Do
  - at: '2026-12-29T01:56:30Z'
    from: To Do
    status: In Progress
  - at: '2026-12-29T02:14:24Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Diagnostyka po wykryciu błędu profilu. Test komponentu w jednorazowej kopii i niezależny przegląd. W repo wyłącznie dokumentacja i raport, bez zmiany kodu lub receptury.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Wskaż model z formularza czatu przed odpowiedzią profilu oraz po sukcesie i błędzie.
- [x] #2 Porównaj stan bez zapisanego wyboru oraz z zapisanym ID z katalogu.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 Próba bez zewnętrznego LLM, opis zakresu i ryzyka, odnotowana decyzja lub blokada dla każdego odstępstwa.
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
19 prób na React i jsdom w kontenerze bez sieci, 6 decyzji lokalnego backendu i niezależny przegląd. Przed odpowiedzią profilu wybór własnego ID może ustąpić OpenRouter w pierwszej wiadomości. Ustawienia domyślne serwera zablokowały ten kierunek dla czatu ogólnego. Po sukcesie profil przywraca wybór. Po błędzie puste klucze blokują wpisany tekst dla chmury. Gotowe pytania nie wskazują modelu. Bez zmian aplikacji. HARDGATE wymaga osobnej decyzji dla blokady formularza. Raport docs/reports/11-pierwsza-wiadomosc.md.
<!-- SECTION:FINAL_SUMMARY:END -->

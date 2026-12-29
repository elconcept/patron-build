---
id: PB-024
title: Zweryfikuj chmurową konfigurację dev bez lokalnego modelu
status: Done
assignee:
  - '@coordinator'
created_date: '2026-12-29T02:34:28Z'
updated_date: '2026-12-29T03:06:13Z'
field_updated_at:
  status: '2026-12-29T03:06:13.268Z'
  assignee: '2026-12-29T02:34:29.019Z'
  content: '2026-12-29T03:06:13.268Z'
labels: []
milestone: m-1
dependencies:
  - PB-022
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-001
ordinal: 24000
workflow_history:
  - at: '2026-12-29T02:34:28Z'
    status: To Do
  - at: '2026-12-29T02:34:29Z'
    from: To Do
    status: In Progress
  - at: '2026-12-29T03:06:13Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Próby izolowane na bieżącym obrazie bez kontaktu z dostawcami. Sprawdź natywne ustawienia chmury, profile, klasyfikację spraw i wybór między dostawcami. Dopuszczone pliki w repo to .env.example, dokumentacja, plan i raport. Bez nowych ingerencji w kod Patron ani w uprawnienia instancji.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Porównaj decyzje chmury dla czatu, zwykłej i chronionej sprawy z flagami Patron i bez nich.
- [x] #2 Odtwórz wybór chmurowego modelu przed odczytem i po odczycie profilu, sprawdź niezależność kluczy i brak wymogu Ollamy.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 Powtarzalny wynik syntetycznych prób, zakres decyzji właściciela, ograniczenia i instrukcja runtime w raporcie.
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Raport 12. Sprawdzono 80 decyzji bramy, 16 przypadków React, 10 strumieni z audytem i 8 blokad oraz niezależny model tabel. Zweryfikowano katalog CLIProxyAPI i brak salda bez rzeczywistej inferencji. Włączono dwie natywne flagi wyłącznie w szablonie. npm run verify 66/66, bez zmian receptury.
<!-- SECTION:FINAL_SUMMARY:END -->

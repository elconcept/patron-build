---
id: PB-067
title: Odizoluj obie fazy odbioru obrazów
status: To Do
assignee: []
created_date: '2026-12-29T23:29:43Z'
labels: []
milestone: m-6
dependencies:
  - PB-033
  - PB-054
  - PB-060
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-002
ordinal: 67000
workflow_history:
  - at: '2026-12-29T23:29:43Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
runtime/up.mjs, tests/e2e/instance.mjs, tests/{runtime,instance}.test.mjs, docs/runtime.md, docs/reports. Oddziel kandydatów od wydania. Wymagaj zgodnej tożsamości i wyłącznie nowego, prywatnego projektu na czas prób.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Profil bez kluczy i E2E uruchamiają dokładnie jedną parę na tych samych nowych wolumenach i pliku ustawień.
- [ ] #2 Obca konfiguracja, wolumen, wersja lub błędny digest zatrzymują działanie. Usuń tylko własne dane.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 Sprawdź testy odmowy i dwa profile z potwierdzeniem obu identyfikatorów kontenerów i usunięcia zasobów.
<!-- DOD:END -->

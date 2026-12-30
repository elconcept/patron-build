---
id: PB-067
title: Odizoluj obie fazy odbioru obrazów
status: Done
assignee:
  - '@coordinator'
created_date: '2026-12-29T23:29:43Z'
updated_date: '2026-12-30T00:19:08Z'
field_updated_at:
  status: '2026-12-30T00:19:08.480Z'
  assignee: '2026-12-29T23:50:03.641Z'
  content: '2026-12-30T00:19:08.481Z'
labels: []
milestone: m-6
dependencies:
  - PB-033
  - PB-054
  - PB-060
  - PB-071
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-002
ordinal: 67000
workflow_history:
  - at: '2026-12-29T23:29:43Z'
    status: To Do
  - at: '2026-12-29T23:50:03Z'
    from: To Do
    status: In Progress
  - at: '2026-12-30T00:19:08Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
runtime/up.mjs, tests/e2e/instance.mjs, tests/{runtime,instance}.test.mjs, docs/runtime.md, docs/reports. Oddziel kandydatów od wydania. Wymagaj zgodnej tożsamości i wyłącznie nowego, prywatnego projektu na czas prób.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Profil bez kluczy i E2E uruchamiają dokładnie jedną parę na tych samych nowych wolumenach i pliku ustawień.
- [x] #2 Obca konfiguracja, wolumen, wersja lub błędny digest zatrzymują działanie. Usuń tylko własne dane.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 Sprawdź testy odmowy i dwa profile z potwierdzeniem obu identyfikatorów kontenerów i usunięcia zasobów.
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
55 testów, dwa profile lokalne z tą samą konfiguracją, parą obrazów i wolumenami. Sprzątanie po awarii i sukcesie, przywrócono dotychczasowe usługi. Raport 53.
<!-- SECTION:FINAL_SUMMARY:END -->

---
id: PB-060
title: Sprawdź pakiet HTTPS przez lokalny serwer TLS
status: Done
assignee:
  - '@coordinator'
created_date: '2026-12-29T22:00:27Z'
updated_date: '2026-12-29T22:56:48Z'
field_updated_at:
  status: '2026-12-29T22:56:48.478Z'
  assignee: '2026-12-29T22:17:42.933Z'
  content: '2026-12-29T22:56:48.478Z'
labels: []
milestone: m-6
dependencies:
  - PB-036
  - PB-058
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-002
ordinal: 60000
workflow_history:
  - at: '2026-12-29T22:00:27Z'
    status: To Do
  - at: '2026-12-29T22:17:42Z'
    from: To Do
    status: In Progress
  - at: '2026-12-29T22:56:48Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
tests/e2e/{web,templates,origin}.mjs, tests/origin.test.mjs, docs/reports. Obsłuż adres HTTPS zapisany w paczkach Next przez lokalne połączenie z bramą testową bez wysyłania ruchu do adresu docelowego.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Chromium łączy się wyłącznie z lokalną bramą pod właściwym originem HTTP lub HTTPS, z przypiętym jednorazowym kluczem TLS.
- [x] #2 Test odrzuca zły origin i inny klucz, zamyka serwer i usuwa pliki. Zachowuje CSP i CORS.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 Uruchom rzeczywisty Chromium z próbą logowania oraz regresem izolacji sieci.
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Komplet 13 testów, Chromium HTTPS na izolowanym adresie .invalid, logowanie GoTrue, zapis i odczyt sprawy oraz odmowa innego klucza i domeny. Usunięto certyfikaty i tymczasowe obrazy. Raport 44.
<!-- SECTION:FINAL_SUMMARY:END -->

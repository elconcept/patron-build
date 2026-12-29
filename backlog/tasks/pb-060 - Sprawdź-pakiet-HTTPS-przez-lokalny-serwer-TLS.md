---
id: PB-060
title: Sprawdź pakiet HTTPS przez lokalny serwer TLS
status: To Do
assignee: []
created_date: '2026-12-29T22:00:27Z'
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
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
tests/e2e/{web,templates,origin}.mjs, tests/origin.test.mjs, docs/reports. Obsłuż adres HTTPS zapisany w paczkach Next przez lokalne połączenie z bramą testową bez wysyłania ruchu do adresu docelowego.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Chromium łączy się wyłącznie z lokalną bramą pod właściwym originem HTTP lub HTTPS, z przypiętym jednorazowym kluczem TLS.
- [ ] #2 Test odrzuca zły origin i inny klucz, zamyka serwer i usuwa pliki. Zachowuje CSP i CORS.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 Uruchom rzeczywisty Chromium z próbą logowania oraz regresem izolacji sieci.
<!-- DOD:END -->

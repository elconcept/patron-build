---
id: PB-035
title: Połącz konfigurację web i bootstrap operatora
status: In Progress
assignee:
  - '@coordinator'
created_date: '2026-12-29T15:05:12Z'
updated_date: '2026-12-29T23:37:18Z'
field_updated_at:
  status: '2026-12-29T18:53:04.525Z'
  assignee: '2026-12-29T18:53:04.525Z'
  content: '2026-12-29T23:37:18.645Z'
labels: []
milestone: m-5
dependencies:
  - PB-033
  - PB-034
  - PB-054
  - PB-070
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-002
ordinal: 35000
workflow_history:
  - at: '2026-12-29T15:05:12Z'
    status: To Do
  - at: '2026-12-29T18:53:04Z'
    from: To Do
    status: In Progress
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
runtime/up.mjs, runtime/accounts.mjs (odczyt Retry-After), runtime/gateway, compose.yaml, docs/runtime.md, tests/e2e/bootstrap.mjs, tests/compose.test.mjs, docs/reports. Wspólny start, kontrola decyzji Operatora i zgodność odstępu sond z Dockerfile.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Jedno polecenie uruchamia kompletny dev, potwierdza wbudowane parametry Next i obie zgody chmury.
- [ ] #2 Po restarcie siedem konektorów i Repertorium działa, decyzje i hasła są trwałe.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 Wykonaj dwa starty, kontrolę sesji i aktywnych konektorów.
<!-- DOD:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Repertorium zwróciło 429 issuance_address_capped. Retry-After prowadzi do 29 grudnia ok. 23:00 UTC. PB-054 weryfikuje samą warstwę WWW i przygotowanie kont. PB-035 pozostaje otwarte do aktywacji i sprawdzenia obu decyzji po restarcie.

Po kilku godzinach zaobserwowano okresowe 429 jednocześnie w obu sondach /health. Przywróć sondę obrazu backendu, ten sam interwał bramy i sprawdź stan po pełnym oknie limitera.

29 XII o 23:00 UTC Patron ponownie otrzymał 429 Repertorium z Retry-After 86385 s. Kolejna próba tej instalacji najwcześniej 30 XII o 23:00 UTC. Po 28 minutach z sondami 30 s brama i backend zdrowe, ostatnie 5 + 5 pomiarów poprawne. Raport 45.
<!-- SECTION:NOTES:END -->

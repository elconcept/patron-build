---
id: PB-035
title: Połącz konfigurację web i bootstrap operatora
status: Done
assignee:
  - '@coordinator'
created_date: '2026-12-29T15:05:12Z'
updated_date: '2027-01-01T15:52:27Z'
field_updated_at:
  status: '2027-01-01T15:52:27.383Z'
  assignee: '2026-12-29T18:53:04.525Z'
  content: '2027-01-01T15:52:27.383Z'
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
  - at: '2027-01-01T15:52:27Z'
    from: In Progress
    status: Done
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

2027-01-01 (odizolowana próba lokalna patron-v035-915faa6d): okno 429 Repertorium wygasło — POST /connectors/repertorium/chat powiodło się, jednak skan bramy MCP zatrzymał się na runtime/connectors.mjs:47 (HARDGATE). eu-sparql zgadza się co do bajtu (hash 7787f329..., origin 00bda6ad...), natomiast usługa Repertorium zwróciła zmieniony hash definicji: ddd01130acdf7aeac22e1180b90517380a3fddef464813142ab96893d0301622 (poprzednio e35976abccced9287a7a11526736912c6d5f7619eac47cc8f9c8481734547660) przy identycznym origin 4db33b1a6d83d33406d778926bc141b7bb5efbfa72578e0628a90057c043b98a, gatewayAction=human_review i tych samych 8 findings. Zgodnie z UPSTREAM-EXCEPTIONS.md (REPERTORIUM) zatrzymano przed aktualizacją pinu — wymaga zgody właściciela.

2027-01-01. Dostarczenie pojedynczego Compose i uruchomienie całego Supabase od zera śledzi PB-079. Nie zmieniono zgody dla definicji Repertorium.

2027-01-01. W pakiecie PB-079 skuteczne logowanie i trwałość po odtworzeniu kontenerów, eu-sparql zaakceptowany przez API Patrona. Skan Repertorium wymaga decyzji operatora. Nie zatwierdzono zmienionej definicji. Dowód w https://github.com/elconcept/patron-build/actions/runs/53110538532.

Uporzadkowane (2027-01-01): zakres potwierdzony w pelnym 9/9 E2E i promocji :latest (run 53157515569, PB-082..PB-084).
<!-- SECTION:NOTES:END -->

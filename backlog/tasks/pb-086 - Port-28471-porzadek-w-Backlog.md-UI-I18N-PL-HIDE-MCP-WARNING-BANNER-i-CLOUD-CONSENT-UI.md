---
id: PB-086
title: >-
  Port 28471, porzadek w Backlog.md, UI-I18N-PL, HIDE-MCP-WARNING-BANNER i
  CLOUD-CONSENT-UI
status: Done
assignee: []
created_date: '2027-01-01T15:52:43Z'
updated_date: '2027-01-01T16:46:42Z'
field_updated_at:
  status: '2027-01-01T16:46:42.475Z'
  content: '2027-01-01T16:46:42.475Z'
labels:
  - runtime
  - ui
  - i18n
  - compose
  - ci
dependencies: []
ordinal: 86000
workflow_history:
  - at: '2027-01-01T15:52:43Z'
    status: In Progress
  - at: '2027-01-01T16:46:42Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3, 4, 5]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Zmiana domyslnego portu hosta z 8080 na 28471, uporzadkowanie backlog.md, dodanie trzech chirurgicznych i latwych do wycofania skryptow etapu budowy (UI-I18N-PL, HIDE-MCP-WARNING-BANNER, CLOUD-CONSENT-UI) wraz z wpisami w UPSTREAM-EXCEPTIONS.md i weryfikacja 9/9 E2E w GitHub Actions.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Domyslny port hosta zmieniony na 28471 w compose.yaml, README.md, .env.example i E2E
- [x] #2 Backlog.md uporzadkowany (zamkniete dostarczone zadania, zarchiwizowane nieaktualne, jedyne otwarte To Do to PB-085)
- [x] #3 UI-I18N-PL: Tabular Review / Add Subfolder / Add Documents przetlumaczone na PL w buildzie i zweryfikowane w E2E
- [x] #4 HIDE-MCP-WARNING-BANNER: czerwony gorny pasek MCP ukryty w frontendzie bez ingerencji w Bramke MCP i PerimeterBar
- [x] #5 CLOUD-CONSENT-UI: checkbox Model chmurowy spójny z globalnym PATRON_ALLOW_PRIVILEGED_CLOUD=true (zaznaczony + disabled z tooltipem)
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Potwierdzone w CI: build+leak-audit 53161744080, 9/9 E2E PASS + promocja latest 53166235274 (sha-eb57d923e99d81c20e98cb06), zweryfikowano zrzuty ekranu.
<!-- SECTION:NOTES:END -->

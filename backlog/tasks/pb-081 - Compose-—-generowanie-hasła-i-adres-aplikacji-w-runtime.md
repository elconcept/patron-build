---
id: PB-081
title: Compose — generowanie hasła i adres aplikacji w runtime
status: Done
assignee: []
created_date: '2027-01-01T09:02:56Z'
updated_date: '2027-01-01T12:56:37Z'
field_updated_at:
  status: '2027-01-01T12:56:37.714Z'
  content: '2027-01-01T12:56:37.715Z'
labels: []
milestone: m-5
dependencies: []
priority: high
ordinal: 81000
workflow_history:
  - at: '2027-01-01T09:02:56Z'
    status: In Progress
  - at: '2027-01-01T12:56:37Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Decyzje właściciela 2027-01-01. Brak PATRON_ADMIN_PASSWORD generuje hasło w prywatnym .env wolumenu i nie resetuje konta. Adres Patron z wymaganej zmiennej Compose bez wartości domyślnej, w Actions z Secrets. Obraz frontendu oraz pakiet init nie zawierają domeny instalacji. Ograniczony zakres w UPSTREAM-EXCEPTIONS.md. Żadnych zmian w kodzie upstream poza tym zakresem.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Próba w Actions generuje silne hasło, potwierdza logowanie i trwałość po odtworzeniu.
- [x] #2 Zmiana adresu nie wymaga przebudowy obrazów i nie ujawnia domeny w repo ani logach. Podpisy MinIO bez zmian.
- [x] #3 README i działający pojedynczy YAML z prywatnym plikiem .env.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Przygotować odrębny pakiet dev i sprawdzić go na świeżym stosie przed podmianą działającej konfiguracji.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
2027-01-01: Potwierdzone w runie 53133439853 (setup bez domeny) oraz 53137050847 (bootstrap-auth PASS: losowe 48-znakowe hasło w /state/.env, logowanie w Chromium, przetrwanie restartu przy zmienionym env, PATRON_PUBLIC_URL bez wartości domyślnej w compose.yaml i README + .env.example).
<!-- SECTION:NOTES:END -->

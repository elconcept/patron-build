---
id: PB-081
title: Compose — generowanie hasła i adres aplikacji w runtime
status: In Progress
assignee: []
created_date: '2027-01-01T09:02:56Z'
labels: []
milestone: m-5
dependencies: []
priority: high
ordinal: 81000
workflow_history:
  - at: '2027-01-01T09:02:56Z'
    status: In Progress
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Decyzje właściciela 2027-01-01. Brak PATRON_ADMIN_PASSWORD generuje hasło w prywatnym .env wolumenu i nie resetuje konta. Adres Patron z wymaganej zmiennej Compose bez wartości domyślnej, w Actions z Secrets. Obraz frontendu oraz pakiet init nie zawierają domeny instalacji. Ograniczony zakres w UPSTREAM-EXCEPTIONS.md. Żadnych zmian w kodzie upstream poza tym zakresem.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Próba w Actions generuje silne hasło, potwierdza logowanie i trwałość po odtworzeniu.
- [ ] #2 Zmiana adresu nie wymaga przebudowy obrazów i nie ujawnia domeny w repo ani logach. Podpisy MinIO bez zmian.
- [ ] #3 README i działający pojedynczy YAML z prywatnym plikiem .env.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Przygotować odrębny pakiet dev i sprawdzić go na świeżym stosie przed podmianą działającej konfiguracji.
<!-- SECTION:PLAN:END -->

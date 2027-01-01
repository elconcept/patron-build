---
id: PB-079
title: Portainer — jeden Compose z Patronem, całym Supabase i MinIO
status: Done
assignee: []
created_date: '2027-01-01T06:56:12Z'
updated_date: '2027-01-01T15:52:35Z'
field_updated_at:
  status: '2027-01-01T15:52:35.432Z'
  content: '2027-01-01T15:52:35.432Z'
labels:
  - portainer
  - greenfield
milestone: m-5
dependencies: []
references:
  - UPSTREAM-EXCEPTIONS.md
  - https://github.com/elconcept/patron-build/actions/runs/53101339134
  - https://github.com/elconcept/patron-build/actions/runs/53102598961
  - >-
    https://github.com/supabase/supabase/blob/a999533493fb15e2699f280eb032a0816e060b5a/docker/docker-compose.yml
  - >-
    https://github.com/matematicsolutions/patron/blob/85165264719ec9ba2d8bba3246323671fa19810b/deploy/README.md
  - https://github.com/elconcept/patron-build/actions/runs/53098159853
  - https://github.com/elconcept/patron-build/actions/runs/53107890124
  - https://github.com/elconcept/patron-build/actions/runs/53109114026
  - https://github.com/elconcept/patron-build/actions/runs/53110538532
  - https://github.com/elconcept/patron-build/actions/runs/53110226349
  - >-
    https://raw.githubusercontent.com/elconcept/patron-build/cd95e8e154e8ba6590777f418c0afcb86f2c6dff/compose.yaml
  - https://github.com/elconcept/patron-build/actions/runs/53115054642
  - https://github.com/elconcept/patron-build/actions/runs/53114591247
  - >-
    https://raw.githubusercontent.com/elconcept/patron-build/9b72e96ab7f82ca02245e5be5d650c5f26e6f96b/compose.yaml
modified_files:
  - .github/workflows/minio.yml
  - runtime/portainer/
  - compose.yaml
  - compose.dev.yaml
  - runtime/up.mjs
  - tests/compose.test.mjs
  - tests/e2e/portainer.mjs
  - .github/workflows/portainer.yml
  - README.md
  - docs/runtime.md
  - docs/publishing.md
  - .github/workflows/setup.yml
  - docs/reports/58-portainer.md
  - docs/reports/README.md
  - .github/workflows/patron.yml
priority: high
ordinal: 79000
workflow_history:
  - at: '2027-01-01T06:56:13Z'
    status: In Progress
  - at: '2027-01-01T06:56:39Z'
    checked: {ac: [1]}
  - at: '2027-01-01T08:05:27Z'
    checked: {ac: [4]}
  - at: '2027-01-01T08:06:58Z'
    checked: {ac: [2]}
  - at: '2027-01-01T08:09:41Z'
    checked: {ac: [3, 5], dod: [1]}
  - at: '2027-01-01T09:02:56Z'
    from: In Progress
    status: Do odbioru Tomka
  - at: '2027-01-01T15:52:35Z'
    from: Do odbioru Tomka
    status: Done
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Wydanie dla Docker Standalone. Tomek wkleja jeden plik do Stacks → Web editor i ustawia zmienne w Portainerze. Na hoście nie istnieją baza, konta, bucket, wolumeny ani pliki projektu. Start i odbiór odbywają się na GitHub Actions. Upstream Patron 8516526, wyłącznie wyjątki z rejestru. Bez wdrożenia w homelabie.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Obrazy backendu, frontendu i MinIO są dostępne w prywatnym Docker Hub.
- [x] #2 Jedno compose.yaml uruchamia pełny domyślny stos Supabase z oficjalnego Compose, MinIO i obie usługi Patrona, bez lokalnego builda i bind mountów z repo.
- [x] #3 Pierwszy start generuje klucze, zakłada bazę i schemat, prywatny bucket i konto operatora. Ponowny start zachowuje stan.
- [x] #4 README prowadzi od pobrania YAML przez ustawienia Portainera do logowania. Opisuje wymagania i odstępstwa.
- [x] #5 Świeży runner GitHub Actions pobiera opublikowane obrazy i uruchamia z samego YAML cały stos od zera. Logowanie, sprawa, zapis i odczyt dokumentu oraz ponowny start mają dowód w CI.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 Przekazać link do jednego YAML i faktyczne wyniki Actions, bez sekretów. Praktyczny odbiór i wdrożenie w Portainerze pozostają po stronie Tomka.
<!-- DOD:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Opublikować MinIO obok gotowej pary Patrona.
2. Spakować oficjalne wejścia Supabase, zatwierdzony schemat i konfigurację pierwszego startu.
3. Połączyć usługi w jednym YAML dla Portainera i krótko opisać obsługę.
4. W GitHub Actions uruchomić identyczny YAML od zera. Sprawdzić pierwsze logowanie, trwałość danych i podać link do przebiegu.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
2027-01-01. Backend i frontend opublikowane, MinIO opublikowane. Poprzedni Compose wymagał plików z hosta i lokalnego buildu. W realizacji jest pakiet pełnego Supabase. Dotychczasowy E2E zatrzymał się na bootstrap. PB-035 i PB-040 obejmują zmianę definicji Repertorium, bez rozszerzenia zgód.

2027-01-01. Badam i pakuję pełny domyślny zestaw Supabase z rewizji a9995334. Zawiera Studio, Envoy, Auth, REST, Realtime, Storage, imgproxy, Meta, Edge Functions, PostgreSQL oraz Supavisor. Osobno Patron backend, frontend i MinIO. Poprzedni YAML w katalogu bez plików nie przechodził nawet interpolacji ANON_KEY. Obrazy i źródła Patrona pozostają bez zmian. Następny krok to próba bez istniejącej bazy na runnerze Actions.

2027-01-01. Zachowujemy adres MinIO z instrukcji Patrona i nie wprowadzamy zmian w podpisanych URL. Operację Pobierz PDF ze sprawy w przeglądarce po wdrożeniu zapisano osobno w PB-080. W Actions nadal sprawdzamy zapis przez API, odczyt dokumentu, podgląd i trwałość po restarcie.

Obraz inicjalizacji z oficjalnymi skryptami i plikami Supabase jest w rejestrze (53107890124). Jeden YAML jest na main od 6003294 i ma 18 usług, w tym 3 jednorazowe. Nie wymaga plików z hosta, budowania obrazów ani udostępniania portów hosta. Trwa próba na świeżym runnerze GitHub Actions (53109114026).

Pierwsza próba 53109114026 postawiła od zera PostgreSQL, schemat, Auth, konto, bucket, MinIO, backend, frontend i bramę. 13 z 15 stałych usług zdrowych. Supavisor wymaga limitu nofile 100000 zgodnego z obrazem, Realtime potrzebuje klucza anon w sondzie. Przygotowano poprawki. Pobieranie linków MinIO bez zmian.

README na main zaczyna się od jednego YAML, ustawień w Portainerze i logowania. Po poprawce sondy Realtime i limitu Supavisora uruchomiono ponownie wszystkie kontenery od zera w Actions. Nie zmieniano kodu aplikacji ani adresu MinIO.

GitHub Actions 53110538532, commit cd95e8e. Pełny start z samego compose.yaml na nowym runnerze powiódł się. Wszystkie 11 usług Supabase, MinIO, obie usługi Patrona i brama gotowe. Inicjalizacja, utworzenie bucketa i operatora zakończone. Trwa próba przeglądarkowa i trwałości danych.

2027-01-01. Actions 53110538532 zakończone sukcesem na cd95e8e. Na świeżej maszynie z samym YAML wszystkie 15 usług uzyskało healthy, a prepare, bucket i operator zakończyły pracę. Chromium zalogowało się przez Supabase i założyło sprawę. Zapisany przez Patrona PDF został odczytany przez podgląd z MinIO. PostgreSQL zapisał wektor o 384 wymiarach. Po odtworzeniu kontenerów zachowano sesję, sprawę i treść PDF. Widoczne 3 skille i 8 wpisów MCP. eu-sparql zaakceptowany przez API operatora. Repertorium oczekuje na decyzję operatora. Bez zmian w linkach pobrania MinIO. Próba przycisku Pobierz po wdrożeniu w PB-080. Nie wykonywano wdrożenia w homelabie.

2027-01-01. Niezależny przegląd po starcie na cd95e8e. Potwierdzono widoczność hosta w logu Actions i ponowną próbę zakładania konta po zmianie hasła. W realizacji są maskowanie adresów, dedykowane nazwy DNS bramy, jednokrotna inicjalizacja operatora i osobna wersja pakietu dla każdego przebiegu. Studio działa jako UID 0, więc nie odtworzono błędu dostępu. Sprawdzę czytelność wejść Edge Functions jako nieuprzywilejowany użytkownik. Bez zmian Patrona, MinIO i zatwierdzeń MCP.

2027-01-01. Niezależny odbiór Gemini po poprawkach, wszystkie pięć punktów zamknięte. Actions 53115054642 na 9b72e96 uruchomił 15 usług i 3 etapy inicjalizacji. Kolizja nazw na sieci tunelu i zmiana zmiennej hasła po utworzeniu konta nie zakłóciły logowania. W logach nowych przebiegów brak domeny. Praktyczne wdrożenie i PB-080 pozostają oddzielne.

Uporzadkowane (2027-01-01): zakres potwierdzony w pelnym 9/9 E2E i promocji :latest (run 53157515569, PB-082..PB-084).
<!-- SECTION:NOTES:END -->

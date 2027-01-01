---
id: PB-080
title: Po wdrożeniu sprawdź pobranie PDF ze sprawy w Patronie
status: Done
assignee: []
created_date: '2027-01-01T07:27:45Z'
updated_date: '2027-01-01T13:17:29Z'
field_updated_at:
  status: '2027-01-01T13:17:29.658Z'
  content: '2027-01-01T13:17:29.658Z'
labels:
  - portainer
  - e2e
  - minio
milestone: m-6
dependencies:
  - PB-079
references:
  - UPSTREAM-EXCEPTIONS.md
  - patron/backend/src/lib/storage.ts
  - patron/backend/src/routes/documents.ts
priority: high
ordinal: 80000
workflow_history:
  - at: '2027-01-01T07:27:45Z'
    status: To Do
  - at: '2027-01-01T12:56:36Z'
    from: To Do
    status: In Progress
  - at: '2027-01-01T13:17:29Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Decyzja właściciela z 2027-01-01. Na razie zachować upstreamowe R2_ENDPOINT_URL=http://minio:9000 oraz link zwracany przez Patrona. Bez przepisywania adresów i dodawania nowej trasy. Dopiero po praktycznym wdrożeniu przez Tomka w Portainerze wykonać próbę E2E z przeglądarki. Używać wyłącznie syntetycznego pliku i nie zapisywać podpisanego URL.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Na wdrożonym stosie otworzyć sprawę z PDF, kliknąć Pobierz i sprawdzić, czy pobrany plik otwiera się i ma zgodną zawartość. Sam podgląd ani odczyt na wewnętrznej sieci Dockera nie wystarcza.
- [x] #2 Jeśli pobranie działa, nie zmieniać konfiguracji. Gdy faktycznie zawiedzie, ustalić przyczynę, zastosować tylko uzgodnioną poprawkę i powtórzyć pobranie oraz próbę bez uprawnień.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 Odnotować wynik próby po wdrożeniu oraz decyzję o poprawce lub pozostawieniu konfiguracji. Bez linków z podpisem i danych prywatnych.
<!-- DOD:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
2027-01-01: E2E pdf-download w runie 53137050847 potwierdziło błąd pobierania PDF — GET /single-documents/:id/url zwracał http://minio:9000 (timeout 30s w Chromium). Właściciel zatwierdził odstępstwo MINIO-DOWNLOAD-PROXY z twardymi testami negatywnymi 403; wdrażane w runtime/portainer/nginx.conf i weryfikowane w kolejnym przebiegu E2E.

2027-01-01: Wdrożono MINIO-DOWNLOAD-PROXY w runtime/portainer/nginx.conf i volumes.mjs (setup-53141640236-1). Run 53141978403 e2e (pdf-download) PASS: wszystkie testy negatywne 403 (brak podpisu, podmieniony podpis, listowanie, obcy bucket, PUT, DELETE) oraz realne pobranie 15039 B PDF w Chromium przeszły bez błędów.
<!-- SECTION:NOTES:END -->

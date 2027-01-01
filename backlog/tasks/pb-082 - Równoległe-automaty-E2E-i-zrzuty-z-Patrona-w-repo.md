---
id: PB-082
title: Równoległe automaty E2E i zrzuty z Patrona w repo
status: Done
assignee: []
created_date: '2027-01-01T09:02:56Z'
updated_date: '2027-01-01T14:39:09Z'
field_updated_at:
  content: '2027-01-01T14:39:09.457Z'
  status: '2027-01-01T14:39:09.457Z'
labels: []
milestone: m-6
dependencies: []
priority: high
ordinal: 82000
workflow_history:
  - at: '2027-01-01T09:02:56Z'
    status: In Progress
  - at: '2027-01-01T12:56:38Z'
    checked: {ac: [2, 4]}
  - at: '2027-01-01T13:17:30Z'
    checked: {ac: [1]}
  - at: '2027-01-01T14:39:09Z'
    from: In Progress
    status: Done
    checked: {ac: [3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Zlecenie właściciela 2027-01-01. Wprowadzać kolejne automaty pojedynczo, uruchamiać niezależne scenariusze równolegle na GitHub Actions do 20 standardowych VM, dokumentować w repo właściwymi zrzutami na danych syntetycznych. Nie zatrzymywać dev.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Formularz logowania, tworzenie i usuwanie sprawy, upload, przeglądanie, pobieranie i usuwanie PDF, stan przeglądarki.
- [x] #2 Realne inferencje openrouter/free z kluczem Actions w czacie głównym i widoku akt, utworzenie i doskonalenie DOCX oraz skille.
- [x] #3 Rzeczywiste próby 7 zbundlowanych MCP, Azure Document Intelligence, Tesseract i E5 z indeksem i wyszukiwaniem.
- [x] #4 Zrzuty z Chromium i wyniki poszczególnych prób trafiają do repo bez haseł, danych prywatnych i surowych logów.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Rozdzielić próby z jednego punktu startu na niezależne joby. Uruchamiać równolegle na osobnych runnerach. Zestawić wyniki także w przypadku błędów.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
2027-01-01: Run 53137050847 zaliczył 7/9 równoległych VM (PASS: bootstrap-auth, case-files, chat-main, chat-case, docx-skills, ocr-azure-embed, ocr-tesseract-embed) oraz zapisał zrzuty i raport w docs/e2e/README.md. AC #1 (pdf-download) i AC #3 (mcp-tools z Repertorium i pełną diagnostyką) czekają na weryfikację po wdrożeniu STATUS-AUTH, MINIO-DOWNLOAD-PROXY i REPERTORIUM.

2027-01-01: Run 53141978403 zaliczył 8/9 równoległych VM (PASS: bootstrap-auth z paskiem perymetru i zero 401, case-files, pdf-download z 403 negatywnymi, chat-main, chat-case, docx-skills, ocr-azure-embed, ocr-tesseract-embed z fallbackiem Azure->Tesseract). W mcp-tools 7/8 żywych odczytów PASS (w tym repertorium__search_law=true), jedynie zewnętrzne CBOSA (orzeczenia.nsa.gov.pl) zerwało połączenie TLS z IP runnera Azure.

2027-01-01: Run 53151700781 zaliczył 9/9 równoległych VM (mcp-tools PASS (WARN): 6/7 bundled + repertorium__search_law=true; zewnętrzna awaria CBOSA nsa__get_judgment po 3 próbach jawnie odnotowana w sekcji Ostrzeżenia w docs/e2e/README.md). 14 zrzutów z Chromium zapisanych w repo (commit 7bb398c).
<!-- SECTION:NOTES:END -->

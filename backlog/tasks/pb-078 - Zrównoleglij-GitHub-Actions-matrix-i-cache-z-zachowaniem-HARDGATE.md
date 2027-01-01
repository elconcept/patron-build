---
id: PB-078
title: Zrównoleglij GitHub Actions (matrix i cache) z zachowaniem HARDGATE
status: Done
assignee:
  - '@coordinator'
created_date: '2027-01-01T00:33:48Z'
updated_date: '2027-01-01T15:52:34Z'
field_updated_at:
  status: '2027-01-01T15:52:34.587Z'
  assignee: '2027-01-01T01:12:49.454Z'
  content: '2027-01-01T15:52:34.587Z'
labels: []
milestone: m-6
dependencies:
  - PB-061
  - PB-068
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-002
ordinal: 78000
workflow_history:
  - at: '2027-01-01T00:33:49Z'
    status: To Do
  - at: '2027-01-01T01:12:49Z'
    from: To Do
    status: In Progress
  - at: '2027-01-01T05:25:43Z'
    from: In Progress
    status: Do odbioru Tomka
    checked: {ac: [1, 2], dod: [1]}
  - at: '2027-01-01T15:52:34Z'
    from: Do odbioru Tomka
    status: Done
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
.github/workflows/patron.yml, tools/{test-patron,bundle,build,smoke,publish}.sh, tests/{workflow,publish,bundle}.test.mjs, docs/publishing.md, docs/reports. Rozdziel verify, budowę 7 MCP i build backend/frontend na równoległy matrix (w limicie 20 VM) oraz dodaj cache npm i Buildx bez osłabiania HARDGATE, izolacji PR i promocji po E2E.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 verify działa w 6-VM strategy.matrix (repo, 4 shardy backend, frontend), budowa obrazów i MinIO w równoległej fali 3 VM (image_backend z 4-wątkowym bundle MCP, image_frontend, minio_cache) z cache Buildx/npm i uzasadnieniem w docs/publishing.md, bez zmiany receptury upstreamu ani utraty determinizmu.
- [x] #2 Każda ścieżka PR wykonuje bramkę PATRON_APPROVED_RECIPE przed kodem repo bez sekretów i bez zapisu cache, a promocja i release.json wymagają spójnej pary digestów i dowodu E2E.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 Testy jednostkowe i negatywne workflow/publish/bundle oraz niezależna recenzja modelu z innej rodziny.
<!-- DOD:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
2027-01-01: Niezależny werdykt GPT Astra 6.3 Max (Round 3): PASS (w tym testy Compose 2.38.2 + Buildx 0.39.1 pusty/odtworzony cache dla backend i frontend, actionlint PASS, 38/38 testów, 23/23 mutacji negatywnych, HARDGATE OK). Przekazano do odbioru Tomka.

Uporzadkowane (2027-01-01): zakres potwierdzony w pelnym 9/9 E2E i promocji :latest (run 53157515569, PB-082..PB-084).
<!-- SECTION:NOTES:END -->

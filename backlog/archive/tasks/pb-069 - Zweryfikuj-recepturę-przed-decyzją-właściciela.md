---
id: PB-069
title: Zweryfikuj recepturę przed decyzją właściciela
status: Do odbioru Tomka
assignee: []
created_date: '2026-12-29T23:29:43Z'
updated_date: '2027-01-01T15:52:41Z'
field_updated_at:
  status: '2027-01-01T05:28:55.396Z'
  content: '2027-01-01T15:52:41.669Z'
labels: []
milestone: m-6
dependencies:
  - PB-061
  - PB-068
  - PB-078
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-002
ordinal: 69000
workflow_history:
  - at: '2026-12-29T23:29:44Z'
    status: To Do
  - at: '2027-01-01T05:28:55Z'
    from: To Do
    status: Do odbioru Tomka
    checked: {ac: [1, 2], dod: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
docs/reports, dokumentacja Backlog.md. Niezależny przegląd zakresu, izolacji sekretów i kompletności testów. Wszelkie naprawy zgłoś jako osobne zadania.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Potwierdź zgodność z rejestrem i warunki blokujące publikację. Podaj wyniki testów i ustalenia przeglądu.
- [x] #2 Wylicz sumę na dokładnym commicie dwiema metodami, porównaj upstream i przedłóż wynik właścicielowi.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 W raporcie umieść odnośnik, skrót i wyniki. Decyzja o zatwierdzeniu należy wyłącznie do właściciela.
<!-- DOD:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
2027-01-01 checkpoint: PB-068 zamknięte jako Done (niezależny PASS GPT Astra 6.3 Max Round 4, 70/70 testów + HARDGATE OK). Trwa implementacja PB-061 + PB-078 (F2 równoległy CI). Po niezależnej recenzji PB-061/PB-078 wyliczymy finalną sumę receptury (dwiema metodami) oraz przygotujemy dla Toma jeden zbiorczy pakiet decyzyjny: (1) zatwierdzenie finalnej receptury w PATRON_APPROVED_RECIPE, (2) decyzja ws. aktualizacji pinu definicji Repertorium (e35976ab... -> ddd01130..., identyczny origin i 8 findings).

2027-01-01 (PB-069): Wyliczono sumę receptury dwiema niezależnymi metodami na commicie 81971f25b5f880c5addce649a1ba902d3b5ce4ea (upstream patron 85165264719ec9ba2d8bba3246323671fa19810b + 7 MCP zgodne z live):
- node tools/guard.mjs --recipe: 3eaabb156c59430a4566e7188d199f4e82641cdd2f670886db60bf220b59c904
- git ls-tree -rz HEAD -- ... | sha256sum: 3eaabb156c59430a4566e7188d199f4e82641cdd2f670886db60bf220b59c904
HARDGATE OK, UPSTREAM-EXCEPTIONS.md i policy/contract.json bez zmian. Czeka na decyzję właściciela o aktualizacji PATRON_APPROVED_RECIPE (oraz osobną decyzję ws. dryfu hashu Repertorium e35976ab... -> ddd01130...).

Zarchiwizowane (2027-01-01): nieaktualny wariant (Tailscale/CPA/przed-MVP); zastapione przez Portainer/VLAN + GitHub Actions 9-VM E2E.
<!-- SECTION:NOTES:END -->

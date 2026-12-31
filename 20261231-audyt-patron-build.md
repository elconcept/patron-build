# Audyt patron-build — 2026-12-31

Zakres: projekt `/volume1/workspace/patron-build` (repo publiczne
`elconcept/patron-build`, HEAD `ee904d6` z 2026-12-30, submoduł upstream
`patron` @ `8516526`). Audyt READ-ONLY; jedyny zapis to ten plik.
Idea oceniana: gotowy do wdrożenia obraz Patrona z upstreamu, bieżąca
aktualizacja, proste wdrożenie w Portainerze na Synology, modyfikacje
tylko w obrębie zatwierdzonej listy, maksymalne wykorzystanie GitHub
Actions publicznego repo (do 20 VM równolegle).

## Werdykt

Projekt realizuje budowę i publikację obrazu oraz mechaniczne pilnowanie
zatwierdzonej listy modyfikacji na wysokim poziomie, ale **nie realizuje
dwóch założeń idei**: (1) równoległości GitHub Actions — pipeline jest
celowo sekwencyjny, maks. 1 runner naraz, potencjał 20 VM niewykorzystany;
(2) prostego wdrożenia w Portainerze — obecny compose to stos
dev/odbiorowy wymagający launchera Node, nie samowystarczalny stack.
Dodatkowo opublikowana para obrazów (`release.json`, 2026-12-29) nie
odpowiada bieżącej recepturze HEAD, a drzewo robocze jest brudne
(9 plików zmodyfikowanych + 2 nieśledzone), więc dziś nie ma promowanej
pary dla aktualnego kodu.

## 1. Stan wdrożenia

- Zero kontenerów Patrona na Rivendell/Synology; wdrożenia produkcyjnego
  nie ma i `AGENTS.md` wprost go zakazuje (dev, pusta baza, dane
  syntetyczne, flagi chmury poza UE włączone także dla spraw objętych
  tajemnicą).
- `compose.yaml`: 12 usług (11 domyślnie) — Supabase (db, auth, rest,
  meta, studio, api-gw), web-gw nginx, MinIO + bootstrap bucketu,
  backend, frontend, free-router tylko w profilu e2e. 8 obrazów
  przypiętych digestem, para Patron po digeście, MinIO budowane lokalnie
  (`pull_policy: never`). Porty tylko loopback (3100, 3101, 8800).
  21 zmiennych wymaganych, 11 healthchecków, 9 usług czeka na
  `service_healthy`.
- Braki produkcyjne: brak `restart: unless-stopped`, limitów CPU/RAM,
  rotacji logów, labeli auto-aktualizacji, migracji bazy (nowy schemat
  na istniejącym wolumenie odrzucany markerem SHA), backupu/restore,
  rotacji sekretów. Wolumeny nazwane poza udziałem — Hyper Backup ich
  nie obejmie.
- Portainer: stack nie jest samowystarczalny. Wymaga launchera
  `node runtime/up.mjs` (generowanie skorelowanych sekretów i JWT,
  materializacja 9 wejść z weryfikacją SHA-256, budowa MinIO ze źródeł,
  zakładanie kont, auto-akceptacja konektorów), submodułu, bindów
  względnych i 21 zmiennych. `NEXT_PUBLIC_*` wbudowane w bundle przy
  budowie — zmiana domeny to przebudowa frontendu. Ścieżka na Synology
  to klon na wolumenie + launcher z SSH/Task Schedulera + reverse proxy
  DSM, albo osobny zatwierdzony compose produkcyjny.
- Launcher jest nieinteraktywny przy podanych z góry zmiennych i
  `docker login`; pierwszy start wymaga sieci (pull, wejścia Supabase,
  build MinIO, klucz Repertorium).

## 2. GitHub Actions i publikacja

- Repo publiczne, 352 commity, 0 releases/tags. Jeden workflow
  `patron.yml` (417 linii), 7 jobów w sekwencyjnym łańcuchu `needs`
  (sync → inspect → verify → images → e2e → promote → record), suma
  timeoutów 225 min. **Brak matrix/max-parallel (0 wystąpień)**,
  concurrency serializuje przebiegi; backend i frontend budują się w
  jednym jobie. Darmowe minuty tak, równoległość 20 VM — nie.
- Aktualizacja upstreamu co godzinę (cron `:23` UTC): sync czyta
  `matematicsolutions/patron` main i HEAD 7 repo MCP, commituje gitlink
  + `sources.lock.json`. Bramka HARDGATE: SHA-256 receptury musi
  równać się zmiennej `PATRON_APPROVED_RECIPE`.
- Publikacja: prywatny Docker Hub (nie GHCR), jedno repo, tagi
  `backend-sha-<24hex>`/`frontend-sha-<24hex>` + aliasy latest, tylko
  linux/amd64. Dwufazowo: stage brakujących tagów → E2E na dokładnej
  parze digestów → promote aliasów → record `release.json` z dowodem
  E2E. Brak transakcji na dwa tagi (udokumentowane).
- `release.json`: tag `sha-480683f4…`, run 52441616115 — dowód co
  najmniej jednej udanej publikacji z E2E, ale starszy o ~dobę niż HEAD;
  recipe HEAD `8cc86e85…` ≠ recipe wydania `98decc5a…`, więc launcher
  w trybie release odmówi startu do czasu nowej promocji.
- Testy: verify = 28 plików unit + guard + testy upstreamu; E2E
  (19 kroków, 100 min) tylko na main przy `PUBLISH_IMAGES=true`, nie
  na PR. **Repeat-from-zero w CI brak** — jest idempotentne wznawianie,
  nie dwa pełne cykle. Brak cache npm/warstw Dockera.

## 3. Zatwierdzona lista modyfikacji

- Rejestr `UPSTREAM-EXCEPTIONS.md`: 11 wpisów z datą zgody, zakresem
  i granicą (URL, MODELS, NODE, WORKFLOWS, SCHEMA, EU-SPARQL,
  REPERTORIUM, SKILLS, EMBED, OCR, PG-INDEX). 9 kodowych egzekwuje
  `policy/contract.json` (hashe 8 plików `changes/` + 18 plików
  instrukcji upstreamu); guard przelicza bloby z czystego commita —
  w dniu audytu HARDGATE OK. EU-SPARQL/REPERTORIUM realizuje runtime
  (auto-akceptacja human_review tylko dla przypiętych hashów).
- `changes/`: 5 patchy + 3 overlaye, 23 pliki upstream (17 modyfikacji,
  6 nowych) — mapowanie mieści się w granicach rejestru. Uwagi
  graniczne: menu modeli tabel korzysta z katalogu runtime (potwierdzić
  zakres „selektora"); `installed_skills` bez RLS (granty tylko
  service_role, default privileges do zweryfikowania na żywej bazie).
- Contract jest samoodnoszący (patch + hash razem przejdą guard);
  ochroną jest recipe + CODEOWNERS na ścieżkach publikacji + promocja
  po E2E.

## 4. Skille i pluginy wybrane przez model

- 19 skilli w `.agents/skills/`: 2 własne śledzone w Git
  (`patron-gate` — audyt zmiany względem listy zgód; `patron-task` —
  jedna karta Backlog.md) i 17 zewnętrznych symlinkowanych z `.work/`
  po `npm run setup`: wszystkie 15 skilli `obra/superpowers` v7.1.0
  (pin SHA) + 2 z 11 `docker/skills` (`docker-build-strategies`,
  `docker-compose-patterns`). 0 zerwanych symlinków, checkouty na
  przypiętych SHA. Słabość: świeży klon nie ma 17 skilli do setupu,
  a test tego nie wykrywa; README o setupie nie wspomina.
- **Żaden plugin nie jest zainstalowany ani włączony** (brak
  settings/mcp/opencode/codex config, manifestów pluginów) — świadoma
  decyzja udokumentowana w `docs/workspace.md`. Jedyny hook:
  `.githooks/pre-commit`. Agenci: rola `patron-review` read-only w
  4 wariantach klientów (Codex, Claude Code, Antigravity, OpenCode);
  ograniczenia twarde tylko w OpenCode, w Codex/Antigravity promptowe.
  MCP i wtyczka CPA Model Router konfigurowane na hoście, bez pinu
  w repo.

## 5. Dokumentacja

- Kompletna i dowodowa: README (34 linie, PL), AGENTS.md (58 linii,
  HARDGATE + reguły pracy), CLAUDE.md jako import, `docs/` 63 pliki
  (runtime, publishing, workspace, models) + 58 raportów etapów
  00–57 bez luk, backlog 77 kart PB-001…077 (67 Done, 4 In Progress,
  6 To Do) i 9 kamieni. 227/227 linków względnych działa.
- Braki: brak LICENSE własnego kodu, CONTRIBUTING/SECURITY/CHANGELOG;
  kamienie milowe bez dat i kryteriów; `policy/` bez README; rozjazd
  rejestr (11) ↔ policy (9) niewyjaśniony; ID modeli pod trzema
  nazwami bez tabeli mapowania; raport 00 stale (wykonawca DeepSeek)
  bez oznaczenia superseded; obowiązkowa lektura HARDGATE ~130 kB
  instrukcji upstreamu przy każdym zadaniu, bez streszczenia.

## 6. Rekomendacje (kolejność)

1. Domknąć bieżącą pracę (drzewo brudne), doprowadzić do nowej
   promowanej pary zgodnej z recepturą HEAD i potwierdzić w Actions,
   że schedule i `PUBLISH_IMAGES=true` faktycznie działają.
2. Decyzja wdrożeniowa: osobny zatwierdzony profil produkcyjny
   (flagi chmury, restart policy, limity, logi, backup, migracje,
   reverse proxy) albo świadome pozostanie przy dev/odbiorze.
   Portainer sam z siebie tego stacka nie udźwignie.
3. Jeśli równoległość Actions ma być wykorzystana: rozdzielić
   verify/images (backend/frontend, testy upstreamu) na matrix;
   dodać cache. Inaczej zapisać w dokumentacji, że sekwencyjność
   jest świadomym wyborem.
4. Dodać repeat-from-zero (dwa pełne cykle na opublikowanej parze)
   do CI albo odnotować rezygnację.
5. Test obecności/wersji 17 skilli zewnętrznych po setupie; wpis
   o setupie w README; wyjaśnić rejestr 11 ↔ policy 9; tabela
   mapowania ID modeli; LICENSE.

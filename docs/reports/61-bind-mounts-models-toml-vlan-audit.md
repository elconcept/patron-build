# 61 · Bezpośredni port VLAN, bind mounty w `PATRON_DATA_DIR`, `models.toml`, bezsekretowe obrazy i audyt Docker Hub

- Data (UTC): 2027-01-01
- Zadania: `PB-084` (Done), `PB-085` (To Do — decyzja o repozytorium publicznym Docker Hub)
- Commity: `d4dbc36`, `e94e8ff`, `6d1cfda`, `6e599c2`, `428002d`, automatyczna promocja `compose.yaml` + `README.md` z przebiegu `53157515569`
- Przebiegi GitHub Actions:
  - Obraz `setup` (bezsekretowy, `/data`, `models.default.toml`, audyt wycieków, test zachowania `models.toml`, `nginx -t`): [53155916850](https://github.com/elconcept/patron-build/actions/runs/53155916850) — **PASS** (`concept5400/patron:setup-53155916850-1`)
  - Budowa bezsekretowych obrazów `backend` + `frontend` i audyt wycieków: [53156299415](https://github.com/elconcept/patron-build/actions/runs/53156299415) — **build + audyt PASS** (`sha-481f15d07a920cc222a7403d`)
  - Pełny 9-VM równoległy odbiór E2E + zapis zrzutów + promocja `:latest`: [53157515569](https://github.com/elconcept/patron-build/actions/runs/53157515569) — **9/9 PASS + promocja PASS**
  - Audyt tagów repozytorium Docker Hub `concept5400/patron` (`dry-run`): [53159256492](https://github.com/elconcept/patron-build/actions/runs/53159256492) — **PASS (wykryto blokadę bezpieczeństwa!)**

## Opublikowana para obrazów (`:latest`, bezsekretowa)

- Tag wydania: `sha-481f15d07a920cc222a7403d`
- `concept5400/patron:backend-latest`: `sha256:2d4c66ebb2022b6d55083dc0523d2b42038d2e6b03ac536f3a56322a79186fcf`
- `concept5400/patron:frontend-latest`: `sha256:2cf35ed7bbb0eafa6b0bcc5bb51bdcdfff3c5a95424a8856e3cc365523ad136a`
- `concept5400/patron:setup-53155916850-1`: `sha256:d04505d2eb55...`

## Zakres zmian (`PB-084`)

1. **Bezpośredni port hosta na zaufanym VLAN-ie / subnecie**:
   - Usunięto wymóg zewnętrznej sieci `cf_edge_apps`.
   - `patron-web` publikuje `${PATRON_BIND_ADDR:-0.0.0.0}:${PATRON_PORT:-8080}:8080` bezpośrednio na hoście.
   - `runtime/portainer/nginx.conf` ustawia `X-Forwarded-Proto` dynamicznie przez `map` z fallbackiem na schemat `PATRON_PUBLIC_URL` (`http` lub `https`).
2. **Bind mounty pod jednym katalogiem bazowym `${PATRON_DATA_DIR}`**:
   - Zastąpiono wszystkie 25 named volumes w `compose.yaml` bind mountami pod `${PATRON_DATA_DIR:?Set PATRON_DATA_DIR (e.g. /srv/patron)}`.
   - `prepare.sh` tworzy katalogi `install/` (`0700`), `patron/` (`1100:1100 0750`), `minio/` (`1000:1000 0700`), `supabase/{db-data,db-config,storage,snippets,functions,deno-cache}` oraz `runtime/*` (`0755`).
   - Rozwiązany problem z `supabase/db-config`: w pierwszym przebiegu (`53156299415`) pusty bind mount na `/etc/postgresql-custom` maskował pliki konfiguracyjne z obrazu `supabase/postgres`. Przeniesiono mount na `/opt/patron-pg-custom`, a entrypoint `db` przy pierwszym starcie kopiuje domyślne pliki obrazu (bez nadpisywania istniejących przy kolejnych uruchomieniach) i tworzy symlink `/etc/postgresql-custom -> /opt/patron-pg-custom`.
3. **Obsługa katalogu modeli w `${PATRON_DATA_DIR}/models.toml`**:
   - `setup.yml` generuje `models.default.toml` bezpośrednio z upstreamowego `ModelToggle.tsx` (12 modeli + `default_chat_model`).
   - `prepare.sh` tworzy `${PATRON_DATA_DIR}/models.toml` **tylko jeśli plik nie istnieje** (właściciel dopasowany do właściciela `${PATRON_DATA_DIR}`), nigdy go nie nadpisuje przy restarcie ani przebudowie i dowiązuje do `/data/runtime/backend/models.toml`.
   - `changes/catalog.ts` (`parseModelsToml`) oraz `changes/models.patch` (`PATRON_MODELS_FILE=/run/patron/models.toml`) obsługują dodawanie, usuwanie, komentowanie (`#`), odkomentowywanie i dynamiczne przeładowanie zmian; jawne zmienne `PATRON_MODELS` / `PATRON_DEFAULT_MODEL` zachowują pierwszeństwo.
   - Zaktualizowano `UPSTREAM-EXCEPTIONS.md` (`MODELS`, `PUBLIC-URL`) i `policy/contract.json`.
4. **Nowy `README.md` i `.env.example`**:
   - `README.md` otwiera gotowy do skopiowania pełny szablon `compose.yaml` (identyczny bajt po bajcie z plikiem `compose.yaml`, automatycznie aktualizowany przy promocji `:latest`).
   - Krok po kroku opisano trzy grupy flag: **wymagane**, **zalecane (stos ruszy bez nich)** oraz **opcjonalne** (w tym pełny opis `ocr.cjs`, pierwszeństwo kluczy `.env` nad GUI oraz edycję `models.toml`).
5. **Usunięcie sekretów z budowy obrazów + audyt wycieków**:
   - Usunięto zaszyty `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY` z budowy `frontend` i `setup`.
   - Każda instalacja generuje własny klucz `sb_publishable_*` skryptem Supabase `add-new-auth-keys.sh`, a `changes/public-origin.cjs` materializuje przy starcie `frontend` zarówno `PATRON_PUBLIC_URL`, jak i `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY`.
   - Oba obrazy (`backend`, `frontend`) i `setup` przeszły automatyczny audyt wycieków w CI (zero `.env`, zero domeny instalacji, zero kluczy Supabase/OpenRouter/Azure).

## Dowody testów

- Testy lokalne (54/54 PASS): `node tools/guard.mjs`, `tests/catalog.test.mjs`, `tests/models.test.mjs` (z testami `PATRON_MODELS_FILE`), `tests/public-origin.test.mjs`, `tests/guard.test.mjs`, `tests/reads.test.mjs`, `tests/e2e/engines.test.mjs` oraz parzystość YAML `compose.yaml` ↔ `README.md`.
- Testy CI (9/9 PASS — [przebieg 53157515569](https://github.com/elconcept/patron-build/actions/runs/53157515569), zrzuty w [docs/e2e/README.md](../e2e/README.md)):
  - `bootstrap-auth` potwierdził: bind mounty w `PATRON_DATA_DIR`, bezpośredni port hosta (`127.0.0.1:18080`), losowe hasło w `install/.env`, per-instalacja klucz `sb_publishable_*`, auto-utworzenie `models.toml` (12 modeli), edycję pliku (zakomentowanie `gpt-5.4-mini`, dodanie `openrouter/openrouter/free`, zmiana `default_chat_model`), przetrwanie edycji i aktywację w `/backend/user/profile` po pełnym `docker compose down && up -d`, brak błędów 401.
  - Pozostałe 8 scenariuszy (`case-files`, `pdf-download`, `chat-main`, `chat-case`, `docx-skills`, `ocr-azure-embed`, `ocr-tesseract-embed`, `mcp-tools` z 1 zewnętrznym ostrzeżeniem awarii CBOSA/NSA) — PASS.

## Wynik audytu bezpieczeństwa Docker Hub (`PB-085` — wstrzymano zmianę widoczności)

Przebieg audytowy [53159256492](https://github.com/elconcept/patron-build/actions/runs/53159256492) ujawnił, że prywatne repozytorium **`concept5400/patron`** zawiera łącznie **183 tagi**:
- **9 czystych, bezsekretowych tagów Patrona** z dzisiejszego wydania (`backend-sha-481f15d07a920cc222a7403d`, `backend-dev`, `backend-latest`, `frontend-sha-481f15d07a920cc222a7403d`, `frontend-dev`, `frontend-latest`, `setup-53155916850-1`, `setup-dev`, `minio-2025-10-15`),
- **stare tagi Patrona** (`frontend-sha-*`, `backend-sha-*`, `setup-*`, `operator-sha-*`) z wcześniej zaszytą domeną instalacji i/lub kluczem Supabase,
- **ponad 100 niezwiązanych prywatnych obrazów homelabu** (m.in. `homelab-mcp-synology-*`, `homelab-ups-pod-web-*`, `homelab-mcp-*`, `homelab-mcp-cite-*`, `homelab-lex-mcp-explorer-*`, `homelab-mcp-prawo-*`, `homelab-mcp-ms-*`, `homelab-mcp-uodo-*`).

**Decyzja:** widoczności `concept5400/patron` **nie zmieniono** na publiczną i żadnego tagu nie usunięto. Uprawnione, bezpieczne warianty do wyboru przez właściciela (`PB-085`):
1. **(Zalecane)** Pozostawić `concept5400/patron` jako **prywatne** (ochrona wszystkich obrazów `homelab-*`), a czyste obrazy Patrona publikować w nowym **publicznym** repozytorium (`concept5400/patron-server` na Docker Hub lub `ghcr.io/elconcept/patron` na GitHub Container Registry — bez limitów pobrań).
2. Albo po wyraźnym potwierdzeniu właściciela usunąć wszystkie 174 starsze/`homelab-*` tagi z `concept5400/patron` i dopiero wtedy przełączyć repozytorium na publiczne.

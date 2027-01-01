# Etap 63 · Publiczne `concept5400/patron-server`, rejestracja `/signup` bez SMTP i E2E na Gemini AI Studio

- Data (UTC): 2027-01-01
- Zadania: `PB-085` (zamknięte — tablica Backlog.md w pełni domknięta: 82/82 `Done`, 0 `To Do`)
- Submoduł `patron`: `85165264719ec9ba2d8bba3246323671fa19810b` (bez modyfikacji kodu w submodułowej kopii)
- Commity: `22e8442`, `4921219`, `c6f38d4`, `945eb05`, `cef7fba`

## Zakres zrealizowanych prac

1. **Publiczne repozytorium Docker Hub `concept5400/patron-server` (`PB-085`, wariant 1A):**
   - Zachowano dotychczasowe repozytorium `concept5400/patron` jako **PRYWATNE** (HTTP 404 bez logowania), pozostawiając nietknięte ponad 100 prywatnych obrazów homelabu (`homelab-*`).
   - Utworzono nowe publiczne repozytorium [`concept5400/patron-server`](https://hub.docker.com/r/concept5400/patron-server) i skopiowano zweryfikowane, bezsekretowe obrazy w przebiegu [53169228727](https://github.com/elconcept/patron-build/actions/runs/53169228727):
     - `minio-2025-10-15` (`sha256:af3ff6ba4ff65484901106b3610d55dc31b76ecf305b42c16b1d008af3ee533c`)
     - `backend-sha-eb57d923e99d81c20e98cb06` / `backend-dev` / `backend-latest` (`sha256:62b2e64c872e1c093c9b83ef5eaa0192972376a9990808642f992dcb5f6b3489`)
     - `frontend-sha-eb57d923e99d81c20e98cb06` / `frontend-dev` / `frontend-latest` (`sha256:dbd5f3380f790b6102d3fdcab45d42cde4047485a72a396dcb3eabf38bee1ec1`)
   - Przełączono wszystkie workflowy (`.github/workflows/patron.yml`, `setup.yml`, `minio.yml`, `e2e.yml`), `compose.yaml` oraz `README.md` na `concept5400/patron-server` (pobranie bez `docker login`).
   - W `e2e.yml` dodano anonimową kontrolę `docker logout && docker buildx imagetools inspect` dla wszystkich czterech obrazów (`prepare`, `minio`, `backend`, `frontend`).
2. **Domyślna rejestracja `/signup` z auto-potwierdzeniem (bez SMTP):**
   - Na polecenie właściciela (wejście przez Cloudflare Tunnel chronione Cloudflare Zero Trust) zaktualizowano `runtime/portainer/prepare.sh`, `compose.yaml`, `README.md` i `.env.example` do domyślnych `PATRON_DISABLE_SIGNUP=false` i `PATRON_EMAIL_AUTOCONFIRM=true` (z możliwością nadpisania w `.env` / Portainerze).
   - Opublikowano zaktualizowany obraz setup `concept5400/patron-server:setup-53170057599-1` (`setup-dev`) w przebiegu [53170057599](https://github.com/elconcept/patron-build/actions/runs/53170057599) (po naprawieniu ekstrakcji obrazu `nginx` w `setup.yml` dla interpolowanego `PATRON_DATA_DIR`).
   - Dodano test żywego `POST /auth/v1/signup` w scenariuszu `bootstrap-auth` (`tests/e2e/ci-runner.mjs`) potwierdzający HTTP 200 i natychmiastowy `access_token` bez serwera SMTP.
3. **Przełączenie inferencji E2E z `openrouter/free` na Google AI Studio (`GEMINI_API_KEY`):**
   - W `.github/workflows/e2e.yml`, `tests/e2e/chat.mjs`, `tests/e2e/ui-chat.mjs`, `tests/e2e/skills.mjs` i `tests/e2e/ci-runner.mjs` ustawiono preferowany model E2E `gemini-3.1-flash-lite-preview` przez natywny sekret `GEMINI_API_KEY` (z zachowaniem fallbacku na `E2E_OPENROUTER_API_KEY` i audytu `provider='google'`).
   - Dodano `GEMINI_API_KEY` do kontroli wycieków obrazów publicznych w `.github/workflows/patron.yml`.
   - Dodano wypisywanie `detail` przy błędzie `POST /draft/refine` w `tests/e2e/skills.mjs` oraz retry z backoffem 20s na chwilowe limity RPM/503.

## Problemy i rozwiązania

- `setup.yml` (run [53169764478](https://github.com/elconcept/patron-build/actions/runs/53169764478)): `docker compose config --no-interpolate` odrzucało dwukropek w `${PATRON_DATA_DIR:?...}:/run/patron:ro`. Rozwiązano w `4921219` przez interpolację z syntetycznymi zmiennymi testowymi → run [53170057599](https://github.com/elconcept/patron-build/actions/runs/53170057599) **PASS**.
- `openrouter/free` w runie [53170382418](https://github.com/elconcept/patron-build/actions/runs/53170382418) przerwało strumień w `docx-skills` (8/9 PASS). Przełączenie E2E na `GEMINI_API_KEY` (`gemini-3.1-flash-lite-preview`) i dodanie backoffu 20s w `cef7fba` dało stabilne **9/9 PASS** (czas `docx-skills`: 20s, `chat-main`: 12s, `chat-case`: 20s).

## Dowody testów i potwierdzona publikacja

- **Testy lokalne:** `node --check` na zmodyfikowanych skryptach E2E, `node tools/guard.mjs` (`HARDGATE OK`), parsowanie YAML i bajtowa zgodność szablonu `compose.yaml` w `README.md`.
- **Publikacja i audyt publicznego repo (CI):** [run 53169228727](https://github.com/elconcept/patron-build/actions/runs/53169228727) (`PASS` — `concept5400/patron-server` HTTP 200 publiczne, `concept5400/patron` HTTP 404 prywatne).
- **Publikacja setup (CI):** [run 53170057599](https://github.com/elconcept/patron-build/actions/runs/53170057599) (`PASS` — `concept5400/patron-server:setup-53170057599-1`).
- **Pełne 9-VM E2E + promocja `:latest` (CI):** [run 53184144891](https://github.com/elconcept/patron-build/actions/runs/53184144891) (**9/9 PASS**, `Save E2E screenshots and report to repo` ✓, `promote` ✓):
  - `bootstrap-auth` (72s), `case-files` (12s), `pdf-download` (6s), `chat-main` (12s), `chat-case` (20s), `docx-skills` (20s), `ocr-azure-embed` (37s), `ocr-tesseract-embed` (22s), `mcp-tools` (32s, 6/7 bundled + Repertorium OK, 1 zewnętrzne WARN CBOSA/NSA).
  - Zrzuty i tabela wyników: [docs/e2e/README.md](../e2e/README.md).

## Stan projektu i kolejne kroki

- Wszystkie zadania w Backlog.md są zamknięte (`Done`), a `compose.yaml` i `README.md` wskazują wyłącznie publiczne, zweryfikowane obrazy z `concept5400/patron-server`.
- Kolejny opcjonalny krok po potwierdzeniu protokołu i zgody właściciela: dodanie opcjonalnej konfiguracji wychodzącego proxy/Tor (`OUTBOUND-PROXY`) dla backendu i konektorów MCP w środowisku za CGNAT.

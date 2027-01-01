# 59 · Konfiguracja runtime, STATUS-AUTH, MINIO-DOWNLOAD-PROXY, Repertorium i 9-VM E2E

- **Data (UTC):** 2027-01-01
- **Zadania:** PB-080, PB-081, PB-082, PB-083
- **Obrazy (`dev`):**
  - Tag wydania: `sha-cd534c7741ea1be02aa83ac7` ([release.json](../../release.json))
  - `concept5400/patron:backend-dev` (`sha256:08ea8d6ad15d7a0c93db2b2237c7d7c14cc8c63cfabc050e6eb6a2bfbd422114`)
  - `concept5400/patron:frontend-dev` (`sha256:f69225b660ff83fc0ecfeb4c8a036856c5380c7f5a71353bcf3bb6ec9c8aaf65`)
  - `concept5400/patron:setup-53141640236-1` ([przebieg setup 53141640236](https://github.com/elconcept/patron-build/actions/runs/53141640236))
- **Przebieg główny (build + dev + 9-VM E2E):** [53141978403](https://github.com/elconcept/patron-build/actions/runs/53141978403)
- **Zrzuty z Chromium i pełna tabela E2E:** [docs/e2e/README.md](../e2e/README.md)

## Wykonane zmiany (w granicach `UPSTREAM-EXCEPTIONS.md`)

1. **`PUBLIC-URL` i losowe hasło `.env` (PB-081):**
   - Usunięto zaszytą domenę z obrazu setup i frontendu (`public-origin.cjs` + `PATRON_PUBLIC_URL` bez wartości domyślnej w `compose.yaml`, przekazywane w Actions z GitHub Secrets).
   - Przy braku `PATRON_ADMIN_PASSWORD` kontener `prepare` losuje 48-znakowe hasło i zapisuje je w `/state/.env` wolumenu `install`, bez resetowania istniejącego konta po restarcie.
2. **`STATUS-AUTH` (zgoda 2027-01-01):**
   - Minimalna poprawka [changes/status-auth.patch](../../changes/status-auth.patch) w trzech hookach frontendu (`useEgressConfig`, `useMcpSecurityStatus`, `usePackUpdates`) wysyłająca `Authorization: Bearer <token>` wyłącznie na ten sam origin `/backend` oraz subskrybująca zmianę sesji Supabase.
   - Zniknęły wszystkie błędy `401`, a pasek dolny wyświetla rzeczywistą postawę egress oraz `BRAMKA MCP aktywna`.
3. **`MINIO-DOWNLOAD-PROXY` (zgoda 2027-01-01, PB-080):**
   - W [runtime/portainer/nginx.conf](../../runtime/portainer/nginx.conf) i [runtime/portainer/volumes.mjs](../../runtime/portainer/volumes.mjs) przepisano wyłącznie dokładny prefiks `"url":"http://minio:9000/patron/` w odpowiedzi `GET /backend/single-documents/<uuid>/url` na `${PATRON_PUBLIC_URL}/s3/patron/`.
   - Trasa `/s3/patron/<klucz>` przepuszcza wyłącznie podpisane SigV4 żądania `GET`/`HEAD` z `Host: minio:9000`. Żądania bez podpisu, z podmienionym podpisem, próby listowania (`/s3`, `/s3/`, `/s3/patron/`, `?list-type=2`), obce buckety oraz `PUT`/`DELETE` zwracają `403`.
4. **`REPERTORIUM` (zgoda 2027-01-01):**
   - Oficjalne Repertorium (`https://repertorium.matematicsolutions.com/mcp/`) jest domyślnie włączone i akceptowane bez ręcznej decyzji po zmianie definicji narzędzi (`runtime/connectors.mjs` + [changes/repertorium.patch](../../changes/repertorium.patch)), przy zachowaniu skanera, audytu i blokady `denied`/obcych URL-i.
5. **Konfiguracja `.env.example`, OCR i testy:**
   - Wypełniono [`.env.example`](../../.env.example) pełną domyślną listą 12 modeli upstreamu, domyślnym modelem czatu, domyślnymi base URL-ami providerów i flagami upstreamu; sekrety/klucze pozostały puste z opisem pierwszeństwa `.env` nad GUI (`user_api_keys`).
   - Udokumentowano logikę `changes/ocr.cjs` i potwierdzono wszystkie 3 ścieżki OCR (Azure bez fallbacku, Tesseract bez kluczy, fallback Azure→Tesseract przy niedostępnym Azure).
   - W [e2e.yml](../../.github/workflows/e2e.yml) wdrożono efemeryczny plik `.env` na runnerze per scenariusz, anonimowe buforowanie obrazów publicznych (`actions/cache`) i pełną, nieuciętą diagnostykę błędów w [docs/e2e/README.md](../e2e/README.md).

## Dowody testów

- **Lokalne testy jednostkowe i guard:** `node --test tests/connectors.test.mjs tests/ocr.test.mjs tests/guard.test.mjs tests/e2e/engines.test.mjs` — **32/32 PASS**; `node tools/guard.mjs` — **HARDGATE OK**.
- **CI setup (`53141640236`):** budowa, test `prepare.sh`, sprawdzenie `/state/.env` i walidacja `nginx -t` na obrazie `patron-web` — **PASS**.
- **CI build + dev + 9-VM E2E (`53141978403`):**
  - `build (backend)`, `build (frontend)`, `dev` (`:backend-dev`, `:frontend-dev`, `release.json`) — **PASS**.
  - **E2E 8/9 PASS:** `bootstrap-auth`, `case-files`, `pdf-download`, `chat-main`, `chat-case`, `docx-skills`, `ocr-azure-embed`, `ocr-tesseract-embed` — wszystkie **PASS** z 14 zrzutami z Chromium zapisanymi w `docs/e2e/screenshots/`.
  - **E2E 1/9 FAIL (`mcp-tools`):** **7/8 żywych odczytów PASS** (`saos`, `isap`, `krs`, `eu-compliance`, `eureka`, `eu-sparql` oraz **`repertorium__search_law: true`**). Jedyny błąd to zewnętrzne zerwanie TLS przez CBOSA (`orzeczenia.nsa.gov.pl`) z IP runnera GitHub/Azure:
    `nsa__get_judgment -> external_isError: [upstream_error] Blad komunikacji z CBOSA (orzeczenia.nsa.gov.pl): Client network socket disconnected before secure TLS connection was established. Sprobuj ponownie za chwile.`
  - `promote` (`:backend-latest` / `:frontend-latest`) pozostał celowo pominięty zgodnie z zasadą promocji wyłącznie po 9/9 PASS.

## Kolejne kroki

- Ponowić lub zweryfikować stabilność zewnętrznego CBOSA (`orzeczenia.nsa.gov.pl`) z runnerów GitHub Actions (np. ponowienie pojedynczego zapytania w `reads.cjs` przy zerwanym gnieździe TLS lub obsługa przejściowych błędów sieciowych CBOSA), aby uzyskać pełne 9/9 PASS i automatyczną promocję `:latest`.

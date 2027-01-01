# Patron — gotowy Docker Compose (Portainer / Docker Standalone)

[**Pobierz surowy `compose.yaml`**](https://raw.githubusercontent.com/elconcept/patron-build/main/compose.yaml) · [Wzór `.env.example`](.env.example) · [Publiczne obrazy Docker Hub (`concept5400/patron-server`)](https://hub.docker.com/r/concept5400/patron-server) · [Wyniki E2E i zrzuty z Chromium](docs/e2e/README.md)

Jeden plik `compose.yaml` uruchamia pełny serwerowy stos [Patrona](https://github.com/matematicsolutions/patron):
- **Patron backend + frontend** (z 7 zbundlowanymi serwerami MCP, korpusem UE, embedderem `multilingual-e5-small`, lokalnym OCR Tesseract PL/EN + opcjonalnym Azure Document Intelligence oraz domyślnie włączonym Repertorium),
- **pełny oficjalny stos Supabase** (11 usług: PostgreSQL 17 + pgvector, Auth, PostgREST, Realtime, Storage, imgproxy, Edge Functions, Supavisor, postgres-meta, Studio, brama Envoy),
- **MinIO** (prywatny bucket `patron`) oraz bramę WWW **`patron-web`** wystawiającą port bezpośrednio na hoście / w zaufanym VLAN-ie.

Cała trwałość stosu (baza, pliki MinIO, Supabase, konfiguracja konektorów i edytowalny plik `models.toml`) zapisuje się przez **bind mounty w jednym bazowym katalogu na hoście (`PATRON_DATA_DIR`)** — bez named volumes i bez klonowania repozytorium. Obrazy `concept5400/patron-server` są **publiczne** (nie wymagają logowania do Docker Hub). Wymagania sprzętowe upstreamu: Linux `amd64`, ok. **11 GB RAM**.

---

## Szablon `compose.yaml` (wklej do Portainera lub zapisz jako `compose.yaml`)

```yaml
# Patron · Portainer / Docker Standalone · Linux amd64
# Wymagane zmienne (bez nich stos nie wystartuje):
#   - PATRON_PUBLIC_URL  (np. https://patron.example.com lub http://192.168.10.20:28471)
#   - PATRON_DATA_DIR    (bazowy katalog na hoście dla wszystkich bind mountów i models.toml, np. /srv/patron)
# Brama patron-web publikuje port bezpośrednio na hoście (${PATRON_BIND_ADDR:-0.0.0.0}:${PATRON_PORT:-28471}:8080).
x-setup: &setup ${PATRON_SETUP_IMAGE:-concept5400/patron-server:setup-53170057599-1}
x-backend: &backend ${PATRON_BACKEND_IMAGE:-concept5400/patron-server:backend-sha-eb57d923e99d81c20e98cb06}
x-frontend: &frontend ${PATRON_FRONTEND_IMAGE:-concept5400/patron-server:frontend-sha-eb57d923e99d81c20e98cb06}
x-ready: &ready
  interval: 5s
  timeout: 5s
  retries: 24
  start_period: 20s
x-prepared: &prepared
  prepare: {condition: service_completed_successfully}
x-database: &database
  db: {condition: service_healthy}
x-patron: &patron
  PATRON_HOST: 0.0.0.0
  PORT: "3001"
  PATRON_DB_BACKEND: supabase
  SUPABASE_URL: http://api-gw:8000
  PATRON_STORAGE: r2
  R2_ENDPOINT_URL: http://minio:9000
  R2_BUCKET_NAME: patron
  PATRON_MODELS_FILE: /run/patron/models.toml
  PATRON_ADMIN_EMAILS: ${PATRON_ADMIN_EMAIL:-admin@patron.local}
  ALLOW_US_PROVIDERS: ${ALLOW_US_PROVIDERS:-true}
  PATRON_ALLOW_PRIVILEGED_CLOUD: ${PATRON_ALLOW_PRIVILEGED_CLOUD:-true}

services:
  prepare:
    image: *setup
    restart: "no"
    network_mode: none
    tmpfs: [/tmp]
    environment:
      PATRON_PUBLIC_URL: ${PATRON_PUBLIC_URL:?Set PATRON_PUBLIC_URL (e.g. https://patron.example.com)}
      PATRON_ADMIN_EMAIL: ${PATRON_ADMIN_EMAIL:-admin@patron.local}
      PATRON_ADMIN_PASSWORD: ${PATRON_ADMIN_PASSWORD:-}
      PATRON_DISABLE_SIGNUP: ${PATRON_DISABLE_SIGNUP:-false}
      PATRON_EMAIL_AUTOCONFIRM: ${PATRON_EMAIL_AUTOCONFIRM:-true}
    volumes:
      - ${PATRON_DATA_DIR:?Set PATRON_DATA_DIR (e.g. /srv/patron)}:/data

  db:
    image: supabase/postgres:17.6.1.136
    restart: unless-stopped
    depends_on: *prepared
    volumes:
      - ${PATRON_DATA_DIR:?Set PATRON_DATA_DIR (e.g. /srv/patron)}/supabase/db-data:/var/lib/postgresql/data
      - ${PATRON_DATA_DIR:?Set PATRON_DATA_DIR (e.g. /srv/patron)}/supabase/db-config:/opt/patron-pg-custom
      - ${PATRON_DATA_DIR:?Set PATRON_DATA_DIR (e.g. /srv/patron)}/runtime/db:/opt/patron:ro
    entrypoint: [/bin/sh, -ec]
    command:
      - |
        . /opt/patron/env
        if [ ! -L /etc/postgresql-custom ]; then
          if [ -z "$$(ls -A /opt/patron-pg-custom 2>/dev/null)" ]; then
            cp -a /etc/postgresql-custom/. /opt/patron-pg-custom/
          fi
          chown -R postgres:postgres /opt/patron-pg-custom
          rm -rf /etc/postgresql-custom
          ln -s /opt/patron-pg-custom /etc/postgresql-custom
        fi
        if [ ! -e "$$PGDATA/PG_VERSION" ]; then
          cd /docker-entrypoint-initdb.d
          cp /opt/patron/webhooks.sql init-scripts/98-webhooks.sql
          cp /opt/patron/jwt.sql init-scripts/99-jwt.sql
          cp /opt/patron/roles.sql init-scripts/99-roles.sql
          cp /opt/patron/_supabase.sql migrations/97-_supabase.sql
          for name in realtime logs pooler privileges; do
            cp "/opt/patron/$$name.sql" "migrations/99-$$name.sql"
          done
          cp /opt/patron/initialize.sh z-patron.sh
          chmod 755 z-patron.sh
          cd /
        fi
        exec docker-entrypoint.sh postgres -c config_file=/etc/postgresql/postgresql.conf -c log_min_messages=fatal
    healthcheck:
      <<: *ready
      test: [CMD-SHELL, 'pg_isready -U postgres -h 127.0.0.1 && test -s "$$PGDATA/.patron-schema"']

  auth:
    image: supabase/gotrue:v2.200.0
    restart: unless-stopped
    depends_on: *database
    volumes:
      - ${PATRON_DATA_DIR:?Set PATRON_DATA_DIR (e.g. /srv/patron)}/runtime/auth:/run/patron:ro
    entrypoint: [/bin/sh, -ec]
    command: ['. /run/patron/env; exec auth']
    healthcheck:
      <<: *ready
      test: [CMD, wget, -q, --spider, 'http://127.0.0.1:9999/health']

  rest:
    image: postgrest/postgrest:v14.18
    restart: unless-stopped
    depends_on: *database
    volumes:
      - ${PATRON_DATA_DIR:?Set PATRON_DATA_DIR (e.g. /srv/patron)}/runtime/rest:/run/patron:ro
    command: [postgrest, /run/patron/postgrest.conf]
    healthcheck:
      <<: *ready
      test: [CMD, postgrest, --ready, /run/patron/postgrest.conf]

  realtime:
    image: supabase/realtime:v2.190.20
    restart: unless-stopped
    hostname: realtime-dev.supabase-realtime
    networks:
      default:
        aliases: [realtime-dev.supabase-realtime]
    depends_on: *database
    volumes:
      - ${PATRON_DATA_DIR:?Set PATRON_DATA_DIR (e.g. /srv/patron)}/runtime/realtime:/run/patron:ro
    entrypoint: [/bin/sh, -ec]
    command: ['. /run/patron/env; exec /bin/sh /run/patron/docker-entrypoint.sh /app/bin/server']
    healthcheck:
      <<: *ready
      interval: 15s
      test: [CMD-SHELL, '. /run/patron/env; curl -fsSL --head -o /dev/null -H "Authorization: Bearer $$ANON_KEY" http://localhost:4000/api/tenants/realtime-dev/health']

  imgproxy:
    image: ghcr.io/imgproxy/imgproxy:v4.0.25
    restart: unless-stopped
    depends_on: *prepared
    volumes:
      - ${PATRON_DATA_DIR:?Set PATRON_DATA_DIR (e.g. /srv/patron)}/supabase/storage:/var/lib/storage
    environment:
      IMGPROXY_BIND: ":5001"
      IMGPROXY_LOCAL_FILESYSTEM_ROOT: /
      IMGPROXY_USE_ETAG: "false"
      IMGPROXY_AUTO_WEBP: "true"
      IMGPROXY_JPEG_PROGRESSIVE: "true"
      IMGPROXY_FORMAT_QUALITY: jpeg=80,avif=62,webp=80
      IMGPROXY_MAX_SRC_RESOLUTION: "16.8"
      IMGPROXY_MAX_SRC_FILE_SIZE: "52428800"
      IMGPROXY_MAX_ANIMATION_FRAMES: "150"
    healthcheck:
      <<: *ready
      test: [CMD, imgproxy, health]

  storage:
    image: supabase/storage-api:v1.112.8
    restart: unless-stopped
    depends_on:
      <<: *database
      imgproxy: {condition: service_healthy}
    volumes:
      - ${PATRON_DATA_DIR:?Set PATRON_DATA_DIR (e.g. /srv/patron)}/runtime/storage:/run/patron:ro
      - ${PATRON_DATA_DIR:?Set PATRON_DATA_DIR (e.g. /srv/patron)}/supabase/storage:/var/lib/storage
    entrypoint: [/bin/sh, -ec]
    command: ['. /run/patron/env; exec docker-entrypoint.sh node dist/start/server.js']
    healthcheck:
      <<: *ready
      test: [CMD, wget, -q, --spider, 'http://storage:5000/status']

  meta:
    image: supabase/postgres-meta:v1.1.1
    restart: unless-stopped
    init: true
    depends_on: *database
    volumes:
      - ${PATRON_DATA_DIR:?Set PATRON_DATA_DIR (e.g. /srv/patron)}/runtime/meta:/run/patron:ro
    entrypoint: [/bin/sh, -ec]
    command: ['. /run/patron/env; exec docker-entrypoint.sh node dist/server/server.js']
    healthcheck:
      <<: *ready
      test: [CMD, node, -e, "fetch('http://127.0.0.1:8080/health').then(r=>process.exit(r.ok?0:1))"]

  functions:
    image: supabase/edge-runtime:v1.82.0
    restart: unless-stopped
    mem_limit: 2g
    depends_on: *prepared
    volumes:
      - ${PATRON_DATA_DIR:?Set PATRON_DATA_DIR (e.g. /srv/patron)}/runtime/functions:/run/patron:ro
      - ${PATRON_DATA_DIR:?Set PATRON_DATA_DIR (e.g. /srv/patron)}/supabase/functions:/home/deno/functions
      - ${PATRON_DATA_DIR:?Set PATRON_DATA_DIR (e.g. /srv/patron)}/supabase/deno-cache:/root/.cache/deno
    entrypoint: [/bin/sh, -ec]
    command:
      - |
        . /run/patron/env
        exec edge-runtime start --user-worker-request-idle-timeout 150000 \
          --event-worker /home/deno/functions/main/events --main-service /home/deno/functions/main
    healthcheck:
      <<: *ready
      test: [CMD-SHELL, "timeout 1 bash -c '</dev/tcp/127.0.0.1/9000'"]

  supavisor:
    image: supabase/supavisor:2.10.6
    ulimits:
      nofile: {soft: 100000, hard: 100000}
    restart: unless-stopped
    depends_on: *database
    volumes:
      - ${PATRON_DATA_DIR:?Set PATRON_DATA_DIR (e.g. /srv/patron)}/runtime/supavisor:/run/patron:ro
    command:
      - /bin/sh
      - -ec
      - |
        . /run/patron/env
        /app/bin/migrate
        /app/bin/supavisor eval "$$(cat /run/patron/pooler.exs)"
        exec /app/bin/server
    healthcheck:
      <<: *ready
      start_period: 40s
      test: [CMD, curl, -fsSL, --head, -o, /dev/null, 'http://127.0.0.1:4000/api/health']

  studio:
    image: supabase/studio:2026.12.21-sha-0ceff90
    restart: unless-stopped
    init: true
    depends_on:
      meta: {condition: service_healthy}
    volumes:
      - ${PATRON_DATA_DIR:?Set PATRON_DATA_DIR (e.g. /srv/patron)}/runtime/studio:/run/patron:ro
      - ${PATRON_DATA_DIR:?Set PATRON_DATA_DIR (e.g. /srv/patron)}/supabase/snippets:/app/snippets
      - ${PATRON_DATA_DIR:?Set PATRON_DATA_DIR (e.g. /srv/patron)}/supabase/functions:/app/edge-functions:ro
    entrypoint: [/bin/sh, -ec]
    command: ['. /run/patron/env; exec docker-entrypoint.sh node apps/studio/server.js']
    healthcheck:
      <<: *ready
      test: [CMD, node, -e, "fetch('http://127.0.0.1:3000/api/platform/profile').then(r=>process.exit(r.ok?0:1))"]

  api-gw:
    image: envoyproxy/envoy:v1.39.6
    restart: unless-stopped
    depends_on:
      auth: {condition: service_healthy}
      rest: {condition: service_healthy}
    networks:
      default:
        aliases: [envoy, kong, patron-internal-supabase]
    dns_opt: ["ndots:1"]
    dns_search: .
    volumes:
      - ${PATRON_DATA_DIR:?Set PATRON_DATA_DIR (e.g. /srv/patron)}/runtime/api-gw:/run/patron:ro
    entrypoint: [/bin/sh, -ec]
    command:
      - |
        . /run/patron/env
        cp /run/patron/*.yaml /etc/envoy/
        exec /bin/sh /run/patron/docker-entrypoint.sh --concurrency 2
    healthcheck:
      <<: *ready
      test: [CMD-SHELL, "timeout 1 bash -c '</dev/tcp/127.0.0.1/8000'"]

  minio:
    image: concept5400/patron-server:minio-2025-10-15
    restart: unless-stopped
    networks:
      default:
        aliases: [patron-internal-minio]
    depends_on: *prepared
    volumes:
      - ${PATRON_DATA_DIR:?Set PATRON_DATA_DIR (e.g. /srv/patron)}/runtime/minio:/run/patron:ro
      - ${PATRON_DATA_DIR:?Set PATRON_DATA_DIR (e.g. /srv/patron)}/minio:/data
    entrypoint: [/bin/sh, -ec]
    command: ['. /run/patron/env; exec minio server /data --console-address ":9001"']
    healthcheck:
      <<: *ready
      test: [CMD, node, -e, "fetch('http://127.0.0.1:9000/minio/health/ready').then(r=>process.exit(r.ok?0:1))"]

  bucket:
    image: *setup
    restart: "no"
    depends_on:
      minio: {condition: service_healthy}
    volumes:
      - ${PATRON_DATA_DIR:?Set PATRON_DATA_DIR (e.g. /srv/patron)}/runtime/minio:/run/patron:ro
    tmpfs: [/root/.mc]
    entrypoint: [/bin/sh, -ec]
    command:
      - |
        . /run/patron/env
        mc alias set local http://minio:9000 "$$MINIO_ROOT_USER" "$$MINIO_ROOT_PASSWORD" >/dev/null
        mc mb --ignore-existing local/patron

  operator:
    image: *backend
    init: true
    restart: "no"
    depends_on:
      api-gw: {condition: service_healthy}
      bucket: {condition: service_completed_successfully}
    environment:
      <<: *patron
      PATRON_ADMIN_PASSWORD: ${PATRON_ADMIN_PASSWORD:-}
    volumes:
      - ${PATRON_DATA_DIR:?Set PATRON_DATA_DIR (e.g. /srv/patron)}/runtime/backend:/run/patron:ro
      - ${PATRON_DATA_DIR:?Set PATRON_DATA_DIR (e.g. /srv/patron)}/runtime/account:/run/account:ro
      - ${PATRON_DATA_DIR:?Set PATRON_DATA_DIR (e.g. /srv/patron)}/patron:/home/patron
    tmpfs: [/tmp]
    entrypoint: [/bin/sh, /run/account/configure.sh]
    healthcheck: {disable: true}

  backend:
    image: *backend
    init: true
    restart: unless-stopped
    networks:
      default:
        aliases: [patron-internal-backend]
    depends_on:
      operator: {condition: service_completed_successfully}
    volumes:
      - ${PATRON_DATA_DIR:?Set PATRON_DATA_DIR (e.g. /srv/patron)}/runtime/backend:/run/patron:ro
      - ${PATRON_DATA_DIR:?Set PATRON_DATA_DIR (e.g. /srv/patron)}/patron:/home/patron
    extra_hosts: ['host.docker.internal:host-gateway']
    entrypoint: [/bin/sh, -ec]
    command: ['. /run/patron/env; exec docker-entrypoint.sh node dist/index.js']
    environment:
      <<: *patron
      AZURE_DOCUMENT_ENDPOINT: ${AZURE_DOCUMENT_ENDPOINT:-}
      AZURE_DOCUMENT_KEY: ${AZURE_DOCUMENT_KEY:-}
      ANTHROPIC_BASE_URL: ${ANTHROPIC_BASE_URL:-}
      OPENAI_BASE_URL: ${OPENAI_BASE_URL:-}
      GOOGLE_GEMINI_BASE_URL: ${GOOGLE_GEMINI_BASE_URL:-}
      OPENROUTER_BASE_URL: ${OPENROUTER_BASE_URL:-}
      ANTHROPIC_API_KEY: ${ANTHROPIC_API_KEY:-}
      OPENAI_API_KEY: ${OPENAI_API_KEY:-}
      GEMINI_API_KEY: ${GEMINI_API_KEY:-}
      OPENROUTER_API_KEY: ${OPENROUTER_API_KEY:-}
      PATRON_MODELS: ${PATRON_MODELS:-}
      PATRON_DEFAULT_MODEL: ${PATRON_DEFAULT_MODEL:-}

  frontend:
    image: *frontend
    restart: unless-stopped
    networks:
      default:
        aliases: [patron-internal-frontend]
    depends_on:
      backend: {condition: service_healthy}
    volumes:
      - ${PATRON_DATA_DIR:?Set PATRON_DATA_DIR (e.g. /srv/patron)}/runtime/frontend:/run/patron:ro
    entrypoint: [/bin/sh, -ec]
    command: ['. /run/patron/env; node public-origin.cjs && exec docker-entrypoint.sh node server.js']
    environment:
      NODE_ENV: production
      PORT: "3000"

  patron-web:
    image: nginx:stable-alpine@sha256:83cc137be6094da4a311e2882a048eb15d463ff06250f4c05dd611d27468bdce
    restart: unless-stopped
    depends_on:
      frontend: {condition: service_healthy}
      api-gw: {condition: service_healthy}
    ports:
      - "${PATRON_BIND_ADDR:-0.0.0.0}:${PATRON_PORT:-28471}:8080"
    user: nginx
    read_only: true
    cap_drop: [ALL]
    tmpfs: [/tmp]
    volumes:
      - ${PATRON_DATA_DIR:?Set PATRON_DATA_DIR (e.g. /srv/patron)}/runtime/web:/run/patron:ro
    entrypoint: [nginx, -c, /run/patron/nginx.conf, -g, 'daemon off;']
    healthcheck:
      <<: *ready
      interval: 30s
      test: [CMD, wget, -q, -O, /dev/null, 'http://127.0.0.1:8080/backend/health']
```

---

## Konfiguracja flag krok po kroku

Zmienne wpisujesz w Portainerze w sekcji **Environment variables** (albo w pliku `.env` obok `compose.yaml`). Pełny wzór z komentarzami znajdziesz w [`.env.example`](.env.example).

### Krok 1 — Flagi WYMAGANE (bez nich stos NIE wystartuje)

| Zmienna | Co wpisać | Przykład |
|---|---|---|
| **`PATRON_PUBLIC_URL`** | Dokładny adres (origin), pod którym będziesz otwierać Patrona w przeglądarce — **bez ukośnika na końcu**. Nie ma wartości domyślnej. | `https://patron.example.com` (przez Cloudflare Tunnel / reverse proxy) albo `http://192.168.10.20:28471` (bezpośrednio w zaufanym VLAN-ie) |
| **`PATRON_DATA_DIR`** | Ścieżka bezwzględna do **jednego bazowego katalogu na hoście**, w którym stos automatycznie utworzy bind mounty całej trwałości (PostgreSQL/Supabase, MinIO, Patron, klucze instalacji i `models.toml`). | `/srv/patron` (katalog musi istnieć na hoście przed startem: `mkdir -p /srv/patron`) |

> Zmiana `PATRON_PUBLIC_URL` nie wymaga przebudowy obrazów — adres oraz klucz publikacyjny Supabase każdej instalacji są wstrzykiwane przy starcie kontenera `frontend`.

### Krok 2 — Flagi ZALECANE (warto wypełnić, ale stos ruszy bez nich)

Stos wystartuje w pełni sprawny z wartościami domyślnymi, jednak w docelowym homelabie warto ustawić te parametry świadomie:

| Zmienna | Domyślna wartość | Opis |
|---|---|---|
| `PATRON_ADMIN_EMAIL` | `admin@patron.local` | Login (email) pierwszego konta operatora. |
| `PATRON_ADMIN_PASSWORD` | *(puste — auto-generowane)* | Własne hasło operatora. Jeśli pozostanie puste, przy pierwszym starcie stos wygeneruje losowe 48-znakowe hasło i zapisze je w `${PATRON_DATA_DIR}/install/.env`. Późniejsza zmiana zmiennej w Portainerze **nie resetuje** istniejącego hasła. |
| `PATRON_BIND_ADDR` | `0.0.0.0` | Adres interfejsu hosta, na którym `patron-web` wystawia port. Domyślnie `0.0.0.0` (dostępny w zaufanym VLAN-ie / subnecie). Możesz zawęzić np. do IP konkretnego VLAN-u (`192.168.10.20`) lub `127.0.0.1` (tylko lokalny tunel/proxy). |
| `PATRON_PORT` | `28471` | Port TCP na hoście mapowany na bramę `patron-web:8080` (celowo wysoki, zazwyczaj wolny zamiast często zajętego `8080`). W Cloudflare Tunnel lub reverse proxy kierujesz ruch na `http://<IP-hosta>:${PATRON_PORT}`. |
| `ALLOW_US_PROVIDERS` | `true` | Zgoda na dostawców LLM spoza EOG (OpenRouter, OpenAI, Anthropic, Google). Ustaw `false`, jeśli chcesz wymusić tryb lokalny (Ollama). |
| `PATRON_ALLOW_PRIVILEGED_CLOUD` | `true` | Zgoda na modele chmurowe w sprawach oznaczonych tajemnicą zawodową. Ustaw `false`, aby blokować chmurę w takich sprawach. |
| `OPENROUTER_API_KEY`<br>`ANTHROPIC_API_KEY`<br>`GEMINI_API_KEY`<br>`OPENAI_API_KEY` | *(puste)* | Klucze API dostawców LLM. **Zasada pierwszeństwa:** klucz ustawiony w Compose/`.env` ma pierwszeństwo nad GUI dla całej instalacji; jeśli pole jest puste, każdy użytkownik wpisuje własny klucz w GUI Patrona (**Ustawienia → Modele i klucze API** — zapis szyfrowany w tabeli `user_api_keys`). |

### Krok 3 — Flagi OPCJONALNE (stos działa w pełni bez nich)

| Zmienna | Domyślna wartość | Opis |
|---|---|---|
| `AZURE_DOCUMENT_ENDPOINT`<br>`AZURE_DOCUMENT_KEY` | *(puste)* | Opcjonalny OCR w chmurze **Azure Document Intelligence** (`prebuilt-read`, `api-version=2024-11-30`). Endpoint musi pasować do `https://<zasób>.cognitiveservices.azure.com`. Bez tych zmiennych działa wbudowany lokalny **Tesseract (`pol+eng`)**. |
| `ANTHROPIC_BASE_URL`<br>`GOOGLE_GEMINI_BASE_URL`<br>`OPENAI_BASE_URL`<br>`OPENROUTER_BASE_URL` | *(domyślne URL-e upstreamu)* | Własne adresy bazowe API dostawców (np. do skierowania ruchu przez lokalne proxy / CLIProxyAPI na `http://host.docker.internal:8317`). |
| `PATRON_MODELS`<br>`PATRON_DEFAULT_MODEL` | *(puste — używa `models.toml`)* | Awaryjne nadpisanie listy modeli (CSV) i domyślnego modelu czatu z poziomu env. Gdy są ustawione, mają pierwszeństwo nad `${PATRON_DATA_DIR}/models.toml`. Na co dzień edytuj `models.toml`. |
| `PATRON_DISABLE_SIGNUP`<br>`PATRON_EMAIL_AUTOCONFIRM` | `false`<br>`true` | Sterowanie rejestracją nowych użytkowników w ekranie `/signup`. Domyślnie rejestracja jest włączona z automatycznym potwierdzeniem konta (bez wymogu serwera SMTP — zakładając dostęp chroniony przez Cloudflare Zero Trust lub zaufany VLAN). Ustaw `PATRON_DISABLE_SIGNUP=true`, aby zablokować zakładanie nowych kont. |
| `PATRON_SETUP_IMAGE`<br>`PATRON_BACKEND_IMAGE`<br>`PATRON_FRONTEND_IMAGE` | *(zweryfikowane wydanie `:latest`)* | Nadpisanie konkretnych tagów obrazów, np. `concept5400/patron-server:backend-dev` i `concept5400/patron-server:frontend-dev`. |

#### Logika silnika OCR (`changes/ocr.cjs`)
1. Pliki PDF posiadające warstwę tekstową nie są kierowane do OCR.
2. Dla skanów (obrazów PDF bez tekstu), jeśli ustawiono `AZURE_DOCUMENT_ENDPOINT` (`https://*.cognitiveservices.azure.com`) oraz `AZURE_DOCUMENT_KEY`, backend wysyła zrasteryzowane strony do **Azure Document Intelligence (`prebuilt-read`)**.
3. Przy braku credentials, błędzie sieci / braku Internetu, odpowiedzi innej niż HTTP `202`, błędzie pollingu albo pustym wyniku — backend automatycznie przechodzi na lokalny **Tesseract (`pol+eng`)** wbudowany w obraz.

---

## Krok 4 — Uruchomienie i pierwsze logowanie

### Wariant A: Portainer
1. Na hoście utwórz bazowy katalog danych: `mkdir -p /srv/patron`.
2. W Portainerze przejdź do **Stacks → Add stack → Web editor**, wpisz nazwę `patron` i wklej powyższy `compose.yaml`.
3. W **Environment variables** dodaj co najmniej `PATRON_PUBLIC_URL` i `PATRON_DATA_DIR=/srv/patron` (oraz wybrane flagi z Kroku 2–3).
4. Kliknij **Deploy the stack** i poczekaj aż `patron-web` przejdzie w stan `healthy` (`prepare`, `bucket` i `operator` kończą pracę z kodem `0`).
5. Jeśli nie podałeś `PATRON_ADMIN_PASSWORD`, odczytaj wygenerowane hasło z hosta:
   ```sh
   sudo cat /srv/patron/install/.env
   ```
6. Otwórz `${PATRON_PUBLIC_URL}/login` (lub w VLAN-ie `http://<IP-hosta>:28471/login`) i zaloguj się.

### Wariant B: Docker Compose z terminala
```sh
mkdir -p /srv/patron
curl -fsSLO https://raw.githubusercontent.com/elconcept/patron-build/main/compose.yaml
curl -fsSL https://raw.githubusercontent.com/elconcept/patron-build/main/.env.example -o .env
# Uzupełnij w .env co najmniej PATRON_PUBLIC_URL oraz PATRON_DATA_DIR=/srv/patron
docker compose up -d --wait
```

---

## Zarządzanie modelami (`${PATRON_DATA_DIR}/models.toml`)

Przy pierwszym starcie kontener `prepare` automatycznie tworzy plik **`${PATRON_DATA_DIR}/models.toml`** wypełniony kompletną domyślną listą 12 modeli z upstreamu oraz `default_chat_model`.

- Możesz **dodawać, usuwać, komentować (`#`) i odkomentowywać** modele w tym pliku.
- **Restart ani przebudowa/redeploy kontenerów NIGDY nie nadpisze istniejącego `models.toml`.**
- Aby przywrócić domyślną listę z upstreamu, usuń `${PATRON_DATA_DIR}/models.toml` i uruchom stos ponownie.
- Zmiany w `models.toml` są odczytywane dynamicznie przez backend (`PATRON_MODELS_FILE=/run/patron/models.toml`) oraz po restarcie stosu.

Przykład edycji `${PATRON_DATA_DIR}/models.toml`:

```toml
default_chat_model = "openrouter/anthropic/claude-sonnet-5.5"

models = [
  # Lokalny (Ollama — zero egress)
  "ollama/SpeakLeash/bielik-11b-v2.3-instruct:Q4_K_M",

  # OpenRouter (jeden klucz OPENROUTER_API_KEY)
  "openrouter/anthropic/claude-opus-5.5",
  "openrouter/anthropic/claude-sonnet-5.5",
  "openrouter/google/gemini-3-flash-preview",
  "openrouter/openrouter/free",
  # "openrouter/qwen/qwen3.6-flash",        # zakomentowany = ukryty w pickerze

  # Modele z własnym kluczem dostawcy
  "claude-opus-5-5",
  "claude-sonnet-5-5",
  "gemini-3.1-pro-preview",
  "gemini-3-flash-preview",
  "gpt-5.5",
  # "gpt-5.4-mini",
]
```

---

## Struktura katalogu `${PATRON_DATA_DIR}` i kopia zapasowa

Cała trwałość stosu mieści się w jednym katalogu na hoście:

```text
${PATRON_DATA_DIR}/
├── models.toml          # Edytowalna lista modeli (auto-tworzona raz, nigdy nie nadpisywana)
├── install/             # Klucze instalacji (install.env, .env z hasłem, chmod 0700) — ZACHOWAJ W BACKUPIE!
├── supabase/
│   ├── db-data/         # Dane PostgreSQL 17 + pgvector
│   ├── db-config/       # Dodatkowa konfiguracja PostgreSQL
│   ├── storage/         # Supabase Storage
│   ├── functions/       # Edge Functions
│   ├── snippets/        # Studio snippets
│   └── deno-cache/      # Cache Deno
├── minio/               # Pliki spraw i karty akt (bucket patron, prywatny)
├── patron/              # Stan konektorów MCP i dane runtime Patrona (/home/patron)
└── runtime/             # Pliki startowe poszczególnych usług (odtwarzane przy starcie z install/)
```

**Kopia zapasowa:** zabezpieczaj cały katalog `${PATRON_DATA_DIR}` (kluczowe są `install/`, `supabase/db-data/`, `minio/`, `patron/` oraz `models.toml`). Bez `install/install.env` nie uruchomisz istniejącej bazy PostgreSQL.

---

## Bezpieczeństwo, pobieranie PDF i automatyczne wydania CI

- **Brak sekretów w obrazach:** budowane obrazy `backend`, `frontend` i `setup` nie zawierają pliku `.env`, adresu instalacji ani żadnych kluczy API/Supabase — każdy obraz przechodzi automatyczny audyt wycieków przed publikacją na Docker Hub, a każda instalacja generuje własny zestaw kluczy Supabase i MinIO przy pierwszym uruchomieniu.
- **Pobieranie dokumentów (`MINIO-DOWNLOAD-PROXY`):** `patron-web` przepisuje wyłącznie dokładny prefiks podpisanego linku pobrania (`http://minio:9000/patron/`) na `${PATRON_PUBLIC_URL}/s3/patron/` i przepuszcza wyłącznie podpisane żądania `GET`/`HEAD` (SigV4) z nagłówkiem `Host: minio:9000`. Bucket pozostaje prywatny; brak podpisu, błędny podpis, listowanie bucketu, zapis i usuwanie zwracają `403`.
- **Codzienne buildy i równoległe E2E (GitHub Actions):** codziennie o `03:23 UTC` workflow [Patron images](.github/workflows/patron.yml) sprawdza nowe commity w `matematicsolutions/patron` oraz 7 konektorach MCP, buduje obrazy równolegle i publikuje tagi `:backend-dev` / `:frontend-dev`. Następnie równolegle na 9 maszynach VM ([e2e.yml](.github/workflows/e2e.yml)) uruchamiany jest pełny zestaw testów E2E z efemerycznym `.env` z GitHub Secrets i zapisem zrzutów ekranu do [docs/e2e/README.md](docs/e2e/README.md). Dopiero po pełnym **PASS (9/9)** para obrazów jest promowana na `:backend-latest` / `:frontend-latest` i wpisywana jako domyślna w `compose.yaml`.
- **Zamknięty rejestr odstępstw od upstreamu:** [UPSTREAM-EXCEPTIONS.md](UPSTREAM-EXCEPTIONS.md).

[Budowa i publikacja](docs/publishing.md) · [Wersje obrazów](release.json) · [Osobne środowisko deweloperskie](docs/runtime.md)

Patron jest dziełem MateMatic Solutions na licencji [AGPL-3.0-only](https://github.com/matematicsolutions/patron/blob/main/LICENSE).
Zobacz [NOTICE](https://github.com/matematicsolutions/patron/blob/main/NOTICE), [źródła Patrona](patron) i [poprawki](changes/).

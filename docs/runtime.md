# Uruchomienie Patrona z Docker Hub

Potrzebujesz dostępu do prywatnego repozytorium obrazów, istniejącego
Supabase z Auth i schematem odpowiednim dla wersji Patron oraz zewnętrznego
MinIO z gotowym bucketem. Użyj hosta Linux amd64 z Dockerem. Nie trzeba
klonować kodu. Budowa nie instaluje usług, nie migruje bazy i nie łączy się
z danymi użytkowników.

## Pobieranie pary

Pobierz jeden [manifest wydania](../release.json). Sprawdź podany w nim
przebieg Actions i oba digesty w podsumowaniu. Poniższe polecenia wymagają
Bash, curl, jq i konta z prawem pobierania obrazów. Zastąp przykładową nazwę
właściciela repozytorium i wykonaj je w prywatnym katalogu.

```bash
set -euo pipefail
NAMESPACE=twoj-namespace
curl -fsSL https://raw.githubusercontent.com/elconcept/patron-build/main/release.json -o release.json
jq -e '.run, .build_commit, .tag, .backend_digest, .frontend_digest' release.json
BACKEND_IMAGE="$NAMESPACE/patron@$(jq -er '.backend_digest | select(test("^sha256:[0-9a-f]{64}$"))' release.json)"
FRONTEND_IMAGE="$NAMESPACE/patron@$(jq -er '.frontend_digest | select(test("^sha256:[0-9a-f]{64}$"))' release.json)"
[[ "$BACKEND_IMAGE" != "$FRONTEND_IMAGE" ]]
docker login docker.io
docker pull "$BACKEND_IMAGE"
docker pull "$FRONTEND_IMAGE"
docker image inspect --format '{{json .RepoDigests}}' "$BACKEND_IMAGE" "$FRONTEND_IMAGE"
```

Tagi `backend-latest` i `frontend-latest` są ruchome. Rejestr
aktualizuje je kolejno. Do wycofania użyj obu digestów poprzedniej pary
z [historii manifestu](https://github.com/elconcept/patron-build/commits/main/release.json)
i zgodnej konfiguracji. Oddzielnie sprawdź zgodność schematu.

## Konfiguracja

Skopiuj treść [szablonu](../.env.example) do prywatnego pliku `.env`,
ustaw `chmod 600 .env` i wypełnij wartości. Stosuj po jednym wpisie
`NAZWA=wartość` w wierszu, bez cudzysłowów i interpolacji powłoki.
Zachowaj stały sekret szyfrowania kluczy użytkownika. Jego wymiana bez
migracji uniemożliwi odczyt wcześniej zaszyfrowanych danych.

- Backend wymaga `PATRON_DB_BACKEND=supabase`, `PATRON_HOST=0.0.0.0`
  i adresu `SUPABASE_URL` dostępnego z kontenera. Ustaw `FRONTEND_URL`
  na rzeczywisty origin interfejsu dla CORS. Domyślne ustawienia samego
  obrazu backendu odpowiadają trybowi desktopowemu.
- Dla MinIO ustaw `PATRON_STORAGE=r2` i wszystkie cztery `R2_*`.
  Patron używa API S3 w trybie path-style. Ten sam `R2_ENDPOINT_URL`
  trafia do podpisanych linków, więc musi być osiągalny również z przeglądarki.
- Next wbudowuje `NEXT_PUBLIC_API_BASE_URL`, `NEXT_PUBLIC_SUPABASE_URL`
  oraz `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY` przy budowie.
  Zmiana wymaga nowego obrazu frontendu. CSP ma
  `connect-src 'self' <origin API>`. Wystaw publiczny Supabase pod originem
  frontendu lub API. Przy bazie API ze ścieżką, np. `https://services.example.org/patron`,
  skieruj ten prefiks do backendu i usuń go przy przekazywaniu żądań.
  Publiczna baza API nie powinna kończyć się ukośnikiem.
- Zgodnie z [Compose Patron](../patron/docker-compose.yml) proces serwerowy
  frontendu otrzymuje w runtime jedynie `SUPABASE_SECRET_KEY` spośród
  sekretów. Nigdy nie używaj klucza service role w `NEXT_PUBLIC_*`.

## Start i sprawdzenie

Przykład dla powłoki Bash i reverse proxy na tym samym hoście wiąże porty
wyłącznie z loopbackiem. Uzupełnij `.env` przed startem. Nazwany wolumen
przechowuje stan bramy MCP poza kontenerem, z prawem zapisu dla UID 1100.

```bash
docker run -d --name patron-backend --restart unless-stopped \
  -p 127.0.0.1:3001:3001 --env-file .env \
  --mount type=volume,source=patron-home,target=/home/patron "$BACKEND_IMAGE"
docker run -d --name patron-frontend --restart unless-stopped \
  -p 127.0.0.1:3000:3000 --env-file <(grep '^SUPABASE_SECRET_KEY=' .env) "$FRONTEND_IMAGE"
docker inspect --format '{{.Name}} {{.State.Health.Status}}' patron-backend patron-frontend
curl --fail http://127.0.0.1:3001/health
```

Po starcie sprawdź logowanie przez Supabase, odczyt własnego profilu,
zapis i odczyt dokumentu testowego w MinIO oraz widoczność modeli.
Sam status HTTP nie weryfikuje zewnętrznych usług. Nie publikuj pliku
`.env`, wyników pełnego `docker inspect` ani podpisanych linków.

## Zmiana modeli bez przebudowy

Edytuj `.env`. Zatrzymaj i odtwórz backend z tym samym obrazem i wolumenem,
np. `docker stop patron-backend && docker rm patron-backend`, po czym powtórz
powyższe polecenie startu backendu. Sam restart nie odczytuje pliku ponownie.
Po odświeżeniu strony zalogowany klient pobiera identyfikatory przez
`GET /user/profile`. Przy zmianie sekretu Supabase odtwórz obie usługi.

`PATRON_MODELS` to rozdzielone przecinkami ID z prefiksami `claude-`,
`gemini-`, `gpt-`, `openrouter/vendor/model` lub `ollama/[namespace/]model[:tag]`.
Przykład znajduje się w szablonie. Sprawdź dostępność modeli u dostawcy.
Duplikaty, puste elementy lub nierozpoznane ID blokują start. Brak lub
pusta lista przywraca katalog upstreamu.

`PATRON_DEFAULT_MODEL` ustala domyślny model **czatu**. Podaj jedno poprawne
ID. Działa też bez listy. Gdy na liście brakuje wybranego modelu, dołącza
on do menu. Brak lub puste ustawienie zachowuje
`openrouter/google/gemini-3-flash-preview`, niezależnie od kolejności CSV.
Ważny zapisany wybór użytkownika ma pierwszeństwo. Wbudowany model lokalny
pozostaje dostępny.

Katalog steruje menu. Zachowano oryginalne ID, aliasy, reguły dostępu
i cennik. Katalog nie ogranicza uprawnień API. Przed usunięciem własnego
ID zmień zapisane wybory. Jeśli Patron przestanie rozpoznawać zapisane ID,
może użyć modelu domyślnego, także od innego dostawcy.

Na `8516526` wartości domyślne dla tytułów i tabel to nadal
`openrouter/google/gemini-3-flash-preview`. Dotyczy to także instalacji
z lokalnym czatem i listą bez OpenRouter. Do użycia tych wartości potrzeba
klucza OpenRouter i dostępu do tego modelu. Sam lokalny wybór czatu nie
gwarantuje lokalności zadań pomocniczych.

Zachowano [reguły wyboru Patrona](../patron/backend/src/lib/userSettings.ts).
Zapisany model tabel z profilu ma pierwszeństwo, o ile Patron go rozpoznaje.
Przy generowaniu tytułów kod kolejno sprawdza **klucze użytkownika**.
Przy kluczu Gemini wybiera domyślny model przez OpenRouter,
w następnej kolejności przy kluczu OpenAI wybiera `gpt-5.4-nano`,
a przy kluczu Claude wybiera `claude-haiku-5-5`. Gdy tych kluczy nie ma,
wraca do domyślnego modelu tytułów. `PATRON_DEFAULT_MODEL` nie zmienia
żadnej z tych reguł.

Przy własnym proxy pozostaw prefiksy w obu zmiennych modeli. Patron dobiera
adapter i klucz na podstawie ID. Do Anthropic i OpenAI trafia pełne ID,
np. `claude-example` lub `gpt-example`. Gemini dostaje `gemini-example`
w ścieżce. Dla `openrouter/vendor/model` adapter wysyła `vendor/model`.
Zmiana bazy URL nie tłumaczy protokołu, formatu autoryzacji ani aliasów
proxy. Zapewnij obsługę odpowiedniego interfejsu po stronie bramy.

| Zmienna backendu | Przykład bazy | Ścieżka dodawana przez adapter lub SDK |
|---|---|---|
| `ANTHROPIC_BASE_URL` | `https://gateway.example.org/anthropic` | `/v1/messages` |
| `GOOGLE_GEMINI_BASE_URL` | `https://gateway.example.org/google` | `/v1beta/models/…` |
| `OPENAI_BASE_URL` | `https://gateway.example.org/openai/v1` | `/responses` |
| `OPENROUTER_BASE_URL` | `https://gateway.example.org/router/api/v1` | `/chat/completions`, `/credits` |

Wskazuj tylko zaufane cele HTTP(S) bez poświadczeń, parametrów i fragmentu.
Końcowe ukośniki są usuwane. Pominięcie zmiennych zachowuje adresy upstreamu.
Do wskazanej usługi trafią żądania i klucze dostawcy. Operator odpowiada za
zgodność adresu z regułami przetwarzania danych.

## Decyzja operatora dla MCP

Na wersji `8516526` wszystkie siedem serwerów startuje. Brama Patron blokuje
`eu-sparql` jako `human_review`, ponieważ opis `search_gdprhub` wspomina
`license` poza schematem wejścia. Pozostałe sześć zarejestrowało 22 narzędzia.
Operator może zbadać definicję i zdecydować w panelu „Konektory prawa”.
Budowa nie nadaje zgód ani nie wyłącza skanera. Decyzja `denied` blokuje
publikację. Po świadomej akceptacji operatora Patron zapisuje
`gatewayApproval` w `/home/patron/.patron/mcp-servers.operator.json`.
Zmiana definicji lub pochodzenia konektora może wymagać ponownego
przeglądu. Plik `/home/patron/.patron/mcp-drift-baseline.json` służy
wykrywaniu zmian. Zachowaj oba pliki na wolumenie `patron-home`.

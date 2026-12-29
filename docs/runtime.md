# Uruchomienie Patrona z Docker Hub

Potrzebujesz dostępu do prywatnego repozytorium obrazów, istniejącego
Supabase z Auth i schematem odpowiednim dla wersji Patron oraz zewnętrznego
MinIO z gotowym bucketem. Użyj hosta Linux amd64 z Dockerem. Nie trzeba
klonować kodu. Budowa nie instaluje usług, nie migruje bazy i nie łączy się
z danymi użytkowników.

## Kontrola Supabase

**Wstrzymaj uruchomienie na pustej bazie z samym `schema.sql` wersji
`8516526`.** Oryginalny skrypt odwołuje się do `public.chats` przed jej
utworzeniem. Zwykłe `psql -f` może zakończyć się kodem 0 i pozostawić
niekompletną bazę bez tabeli zatwierdzeń `mutation_approvals`. Dodatkowo
testowana konfiguracja Supabase z grudnia 2026 dla własnego serwera
nie przyznaje automatycznie roli serwera praw do nowych tabel.
Logowanie może działać przy błędzie
HTTP 500 na `GET /user/profile`. Szczegóły zawiera
[raport z próby na PostgreSQL 17](reports/10-supabase.md).

Na **istniejącej** instalacji operator może wykonać poniższe zapytania
odczytujące wyłącznie metadane. Nie wykonuj ponownie skryptu dla pustej
bazy na istniejących danych.

```sql
begin read only;
select t.name, to_regclass(t.name) is not null as present,
       has_table_privilege('service_role', to_regclass(t.name), 'select') as backend_read,
       has_table_privilege('service_role', to_regclass(t.name), 'insert') as backend_insert,
       has_table_privilege('service_role', to_regclass(t.name), 'update') as backend_update,
       has_table_privilege('anon', to_regclass(t.name), 'select') as anonymous_read,
       has_table_privilege('authenticated', to_regclass(t.name), 'select') as browser_read
from (values ('public.user_profiles'), ('public.user_api_keys'),
             ('public.chats'), ('public.mutation_approvals')) as t(name);
select pg_get_constraintdef(oid) as provider_constraint
from pg_constraint
where conrelid = to_regclass('public.user_api_keys') and contype = 'c';
rollback;
```

Oczekuj czterech wierszy z `present = true`. Wartość `false` oznacza
brak tabeli, a puste pola uprawnień przy niej nie potwierdzają dostępu.
Sprawdź, czy rola serwera ma prawa potrzebne do odczytu, dodawania
i zmiany danych. Role przeglądarki nie powinny mieć bezpośredniego
odczytu tych tabel. W drugim wyniku sprawdź, czy ograniczenie dostawców
dopuszcza `openrouter`, jeśli użytkownicy mają zapisywać własne klucze.
Rozbieżności wymagają przeglądu przed startem. Kontrola metadanych nie
potwierdza zgodności całego schematu ani polityk RLS. Wydanie obrazu nie
wprowadza poprawek do bazy ani nie nadaje uprawnień.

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

## CLIProxyAPI na hoście Dockera

**Profil dev dopuszcza chmurę dla wszystkich spraw, także objętych
tajemnicą.** Używaj danych testowych. CLIProxyAPI na tym samym hoście
może przekazać treść zewnętrznemu dostawcy. Adres proxy nie zmienia
[klasyfikacji wyjścia](https://github.com/matematicsolutions/patron/blob/85165264719ec9ba2d8bba3246323671fa19810b/backend/src/lib/routing/egress.ts).
Szablon używa dwóch wbudowanych ustawień Patrona.

- `ALLOW_US_PROVIDERS=true` dopuszcza cztery chmury sklasyfikowane
  jako `us-with-dpa` w czacie ogólnym i w zwykłych sprawach.
- `PATRON_ALLOW_PRIVILEGED_CLOUD=true` dopuszcza chmurę dla **każdej**
  sprawy oznaczonej `attorney_client_privileged`. To domyślna klasyfikacja
  nowych spraw. Wyłączenie indywidualnej zgody przy tej fladze nie blokuje
  transferu. W [regule dla 8516526](https://github.com/matematicsolutions/patron/blob/85165264719ec9ba2d8bba3246323671fa19810b/backend/src/lib/routing/decideRoute.ts)
  zgoda globalna lub indywidualna dla takiej sprawy wystarcza nawet przy
  wyłączonym `ALLOW_US_PROVIDERS`. Dotyczy to głównej bramy czatu.

Bez flag serwer domyślnie wyłącza obie zgody globalne. Osobno sprawdź zgody
poszczególnych spraw. Po zalogowaniu odczytaj `GET /api/config/egress`.
W przykładzie pola `us_providers.allowed` i `privileged_cloud.allowed`
powinny być prawdziwe. `local_model_configured` wskazuje wyłącznie obecność
`PATRON_LOCAL_MODEL`. Ten profil nie wymaga serwera Ollama ani wag modelu.
Budowanie i publikacja nie ustawiają tych zgód w obrazach.

1. Na Linuksie dodaj wpis `host.docker.internal:host-gateway` jak w poleceniu
   poniżej. W kontenerze `localhost` wskazuje sam kontener. Sprawdź dostęp
   z sieci backendu do portu klienta 8317. Ogranicz go do zaufanych klientów.
   Nie wystawiaj interfejsu zarządzania. Przykład używa HTTP na tym samym
   hoście. Dla połączeń przez inną sieć zastosuj zaufany endpoint HTTPS.
2. W prywatnym pliku wypełnij `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`,
   `OPENAI_API_KEY` i `OPENROUTER_API_KEY` kluczami **klienta CLIProxyAPI**.
   Ten sam token może obsługiwać kilka interfejsów, jeśli proxy tak skonfigurowano.
   Nie przekazuj klucza panelu ani kluczy chmur. Puste pole operatora
   pozwala Patronowi użyć zapisanego klucza użytkownika i wysłać go na
   skonfigurowany adres. Przed zmianą celu sprawdź źródło każdego klucza.
3. Porównaj `PATRON_MODELS` z katalogiem proxy. `GET /v1/models` korzysta
   z `Authorization: Bearer …` albo `x-api-key`, a `GET /v1beta/models`
   z `x-goog-api-key`. W przypadku OpenRouter usuń przy porównaniu pierwszy
   prefiks `openrouter/`. Obecność ID w katalogu nie potwierdza dostępności
   inferencji. Sprawdź osobno [modele pomocnicze](#tabele-tytuły-i-klucze).

## Start i sprawdzenie

Przykład dla powłoki Bash i reverse proxy na tym samym hoście wiąże porty
wyłącznie z loopbackiem. Uzupełnij `.env` przed startem. Nazwany wolumen
przechowuje stan bramy MCP poza kontenerem, z prawem zapisu dla UID 1100.

```bash
docker run -d --name patron-backend --restart unless-stopped \
  -p 127.0.0.1:3001:3001 --env-file .env \
  --add-host host.docker.internal:host-gateway \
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
pusta lista przywraca katalog upstreamu z Bielikiem. Po poprawnym odczycie
profilu lista złożona wyłącznie z modeli chmurowych nie dostaje automatycznej
pozycji Bielika w menu czatu. Do tego czasu może być widoczny
katalog wbudowany. Lista z wpisem `ollama/…` zachowuje grupę lokalną.

`PATRON_DEFAULT_MODEL` ustala domyślny model **czatu**. Podaj jedno poprawne
ID. Działa też bez listy. Gdy na liście brakuje wybranego modelu, dołącza
on do menu. Brak lub puste ustawienie zachowuje
`openrouter/google/gemini-3-flash-preview`, niezależnie od kolejności CSV.
Ważny zapisany wybór użytkownika ma pierwszeństwo. Jawnie ustawiony
domyślny model lokalny pozostanie w menu. Wcześniej zapisany Bielik może
pozostać wybrany nawet po ukryciu go na liście. Na hoście bez Ollamy
wybierz wtedy dostępny model chmurowy. Ukrycie opcji nie uruchamia
automatycznej zmiany dostawcy.

### Pierwsza wiadomość

**Zaczekaj na poprawną odpowiedź `GET /user/profile` i sprawdź wybrany model
przed wysłaniem tekstu.** W [sprawdzonym wydaniu](reports/11-pierwsza-wiadomosc.md)
przy wolnym odczycie profilu formularz może wpisać do pierwszej wiadomości
ID OpenRouter z upstreamu. Dotyczy to też własnych ID GPT, Claude lub Ollama,
które frontend rozpoznaje dopiero po wczytaniu katalogu. W szablonie
wybraliśmy domyślny model zgodny z upstreamem. To ogranicza różnicę przy
braku zapisanego wyboru. Po błędzie profilu interfejs może mylnie wskazać
brak klucza. Najpierw sprawdź profil.

Gotowe pytania na ekranie początkowym pomijają pole `model`. Backend stosuje
wtedy domyślny model czatu, nawet gdy w selektorze widnieje inny zapisany
wybór. Wymóg lokalności sprawdź osobno dla każdego rodzaju operacji.

Katalog steruje menu. Zachowano oryginalne ID, aliasy, reguły dostępu
i cennik. Katalog nie ogranicza uprawnień API. Przed usunięciem własnego
ID zmień zapisane wybory. Jeśli Patron przestanie rozpoznawać zapisane ID,
może użyć modelu domyślnego, także od innego dostawcy.

### Tabele, tytuły i klucze

`PATRON_DEFAULT_MODEL` nie zmienia [reguł dla zadań pomocniczych](https://github.com/matematicsolutions/patron/blob/85165264719ec9ba2d8bba3246323671fa19810b/backend/src/lib/userSettings.ts).
Sam lokalny wybór czatu nie gwarantuje lokalności tych zadań.

- **Tabele.** Dla nowego profilu [schemat PostgreSQL](https://github.com/matematicsolutions/patron/blob/85165264719ec9ba2d8bba3246323671fa19810b/backend/schema.sql#L21)
  zapisuje `gemini-3-flash-preview`, czyli bezpośrednie Gemini. Rozpoznawany
  zapis w profilu ma pierwszeństwo. Przy jego braku lub nieznanym modelu
  kod używa `openrouter/google/gemini-3-flash-preview`. Porównaj dokładne
  ID z katalogiem proxy. Jeśli brakuje `gemini-3-flash-preview`, w ustawieniach
  konta wybierz dla tabel dostępny model i potwierdź zapis w profilu.
  Menu tabel w tej wersji pokazuje grupy Anthropic, Google i OpenAI.
  `gemini-3-flash` oraz `openrouter/google/gemini-3-flash-preview` to inne ID.
- **Tytuły.** Gdy [obsługa tytułu czatu](https://github.com/matematicsolutions/patron/blob/85165264719ec9ba2d8bba3246323671fa19810b/backend/src/routes/chat.ts#L406-L447)
  rozpozna rozmowę Ollama albo brama zablokuje wyjście, tytuł powstaje
  z pierwszych 60 znaków wiadomości. W schemacie `8516526` brakuje
  `chat_messages.model`, więc bez ID w żądaniu nie można polegać na
  rozpoznaniu Ollama z historii. Przy wyborze modelu pomocniczego
  obecność klucza Gemini powoduje wybór
  `openrouter/google/gemini-3-flash-preview`, wymagającego klucza OpenRouter.
  Bez klucza Gemini kod sprawdza kolejno OpenAI (`gpt-5.4-nano`) i Claude
  (`claude-haiku-5-5`). Bez tych trzech kluczy wraca do modelu OpenRouter.
- **Klucze.** Dla danego dostawcy wartość z env operatora ma pierwszeństwo
  przed kluczem użytkownika. Przy ustawionym `OPENROUTER_API_KEY` próba
  zmiany go w interfejsie daje HTTP 409. Bez niego zapis osobistego
  klucza OpenRouter do bazy z oryginalnym ograniczeniem `user_api_keys`
  zwraca HTTP 500, ponieważ lista dozwolonych dostawców w SQL pomija
  `openrouter`. Konfiguracja adresu proxy nie zmienia tego ograniczenia.

### Adresy czterech adapterów

Przy własnym proxy pozostaw prefiksy w obu zmiennych modeli. Patron dobiera
adapter i klucz na podstawie ID. Do Anthropic i OpenAI trafia pełne ID,
np. `claude-example` lub `gpt-example`. Gemini dostaje `gemini-example`
w ścieżce. Dla `openrouter/vendor/model` adapter wysyła `vendor/model`.
Zmiana bazy URL nie tłumaczy protokołu, formatu autoryzacji ani aliasów
proxy. Zapewnij obsługę odpowiedniego interfejsu po stronie bramy.

| Zmienna backendu | Przykład bazy | Ścieżka dodawana przez adapter lub SDK |
|---|---|---|
| `ANTHROPIC_BASE_URL` | `http://host.docker.internal:8317` | `/v1/messages` |
| `GOOGLE_GEMINI_BASE_URL` | `http://host.docker.internal:8317` | `/v1beta/models/…:generateContent` lub `:streamGenerateContent` |
| `OPENAI_BASE_URL` | `http://host.docker.internal:8317/v1` | `/responses` |
| `OPENROUTER_BASE_URL` | `http://host.docker.internal:8317/v1` | `/chat/completions`, `/credits` |

W [sprawdzonej konfiguracji CLIProxyAPI](reports/12-chmura.md) żądanie
`GET /v1/credits` zwróciło 404. Patron zwraca wtedy brak danych o saldzie.
Czat używa osobnej ścieżki. Nie kieruj klucza klienta proxy do zewnętrznej
usługi, żeby odczytać saldo.

Wskazuj tylko zaufane cele HTTP(S) bez poświadczeń, parametrów i fragmentu.
Końcowe ukośniki są usuwane. Pominięcie zmiennych zachowuje adresy upstreamu.
Do wskazanej usługi trafią żądania i klucze dostawcy. Operator odpowiada za
zgodność adresu z regułami przetwarzania danych.

## Obsługa decyzji operatora dla MCP

Na 8516526 sześć serwerów rejestruje 22 narzędzia bez udziału operatora.
W samodzielnym Compose [konfigurator](../runtime/connectors.mjs) włącza
Repertorium w czacie przez API edycji PL. Patron pobiera klucz instalacji.
Przy ponownym starcie aktywne ustawienie pozostaje bez zmian. Do czatu
wchodzą wyłącznie search_law, get_document, get_citations i trace_history.

Po skanie oba konektory wymagają human_review. eu-sparql zgłasza pole
license w opisie search_gdprhub. Repertorium pochodzi spoza wbudowanej
listy i ma sześć opisów narzędzi z polami spoza schematów wejścia.
Konfigurator porównuje oba skróty definicji, źródła i rozpoznane
ostrzeżenia przed zatwierdzeniem przez API operatora. Brak skanu,
decyzja denied lub zmiana definicji zatrzymuje start. Sprawdź aktualne
definicje i uzyskaj zgodę właściciela na nowy zakres.

Patron zapisuje decyzję w audycie, a następnie gatewayApproval w pliku
`/home/patron/.patron/mcp-servers.operator.json`. Ten plik zawiera też
adres z kluczem instalacji. Chroń wolumen patron-home razem z zapisanym
tam mcp-drift-baseline.json. Akceptacja wchodzi w życie po restarcie
backendu i podlega ponownemu sprawdzeniu. Budowa obrazu i próby bez
sieci nie zapisują takich decyzji.

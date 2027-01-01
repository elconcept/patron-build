# Budowanie i publikacja

## Ustawienia GitHub Actions

W `Settings → Secrets and variables → Actions` ustaw wartości poniżej.
Włącz Actions. Dwa zadania używają `GITHUB_TOKEN` z prawem zapisu na
`main`. Zadanie `sync` zapisuje gitlink i plik SHA, a `record` zapisuje
wyłącznie `release.json`. Oba wykonują push bez wymuszania i działają bez
sekretów Docker Hub. Prywatne źródła i dodatkowy PAT nie są potrzebne.

| Nazwa | Typ | Przeznaczenie |
|---|---|---|
| `DOCKERHUB_USERNAME` | Variable | Właściciel istniejącego, prywatnego repozytorium `patron` |
| `DOCKERHUB_TOKEN` | Secret | Token Docker Hub z prawem odczytu i zapisu obrazów, bez usuwania |
| `DOCKERHUB_READ_TOKEN` | Secret | Opcjonalny token Docker Hub tylko do odczytu (pull) dla zadań `inspect` i `e2e`; przy braku używany jest `DOCKERHUB_TOKEN` wyłącznie do uzyskania krótkotrwałego grantu pull |
| `PUBLISH_IMAGES` | Variable | Dokładnie `true` włącza weryfikację rejestru, wysyłanie i E2E. Pozostałe wartości oznaczają budowę testową |
| `NEXT_PUBLIC_API_BASE_URL` | Variable | Publiczny adres API Patron dla przeglądarki; musi współdzielić origin z `NEXT_PUBLIC_SUPABASE_URL` i kończyć się prefiksem `/backend` (wymagane przez `tests/e2e/origin.mjs`) |
| `NEXT_PUBLIC_SUPABASE_URL` | Variable | Publiczny adres Supabase osiągalny przy CSP frontendu (ten sam origin co `NEXT_PUBLIC_API_BASE_URL` bez `/backend`) |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY` | Secret | Klucz publikowalny `sb_publishable_…` lub dawny JWT z rolą `anon`, jawny w aplikacji klienta |
| `PATRON_APPROVED_RECIPE` | Variable | SHA-256 sprawdzonej wersji receptury poza repozytorium |
| `AZURE_DOCUMENT_ENDPOINT` | Secret | Endpoint Azure Document Intelligence używany wyłącznie przez krok E2E |
| `AZURE_DOCUMENT_KEY` | Secret | Klucz Azure Document Intelligence używany wyłącznie przez krok E2E |
| `E2E_OPENROUTER_API_KEY` | Secret | Klucz OpenRouter używany wyłącznie przez kontener `free-router` w kroku E2E |

Nigdy nie przekazuj do CI klucza service role, danych MinIO, kluczy
dostawców kancelarii, prywatnego `.env` ani danych użytkowników. Trzy wartości
`NEXT_PUBLIC_*` są informacją publiczną, nawet jeśli GitHub maskuje klucz
w logach. Walidator odrzuca m.in. JWT z rolą `service_role`. Sprawdza
format i rolę, nie weryfikuje podpisu. Po zmianie wartości w ustawieniach
uruchom **Actions → Patron images → Run workflow → main** albo poczekaj
na harmonogram.

## Przebieg

Workflow korzysta ze standardowych bezpłatnych runnerów publicznego repozytorium
(plan Free: do 20 równoległych VM). W szczycie uruchamia 6 równoległych VM
w fazie `verify` i 3 równoległe VM w fali budowania, pozostawiając zapas dla
innych przebiegów konta.

1. **sync** (1 VM, `main`, `contents: write`) sprawdza poza skryptami projektu
   sumę chronionych plików (`PATRON_APPROVED_RECIPE`) oraz aktualność `main`.
   Czyta `refs/heads/main` Patron i `HEAD` każdego repozytorium MCP. Tylko przy
   zmianie zapisuje nowy gitlink `patron` i [plik SHA](../sources.lock.json).
   Push bez wymuszania. Następne zadania pobierają dokładnie zapisany commit,
   także gdy blokada budowy wymaga później analizy nowej instrukcji.
2. **inspect** (1 VM, `needs: sync`, `contents: read`) porównuje kontrakt
   i odtwarza zmiany w kopii. Wersja pary zawiera pierwsze 24 znaki SHA-256
   z ośmiu SHA, receptury i publicznych ustawień frontendu. Przy włączonej
   publikacji sprawdza prywatność repozytorium (krótkotrwały grant pull) oraz
   zgodność digestów obu wersji z oboma aliasami i [manifestem](../release.json).
   Tylko przy pełnej zgodności kończy przebieg po tym kroku. Błąd dostępu lub
   rozbieżność utrwalonych digestów wersji zatrzymuje przebieg.
3. **verify** (6 równoległych VM w `strategy.matrix`, `max-parallel: 6`,
   `fail-fast: false`, bez sekretów i bez `contents: write`) uruchamia na
   osobnych runnerach: testy repozytorium i HARDGATE (`repo`), cztery shardy
   testów backendu Patron (`patron-backend-1..4`, Vitest `--shard=1/4..4/4`
   z `tsc --noEmit`) oraz testy frontendu z ESLint i testem integracyjnym
   katalogu (`patron-frontend`). PR uruchamia wyłącznie to zadanie. Każdy shard
   sprawdza `PATRON_APPROVED_RECIPE` przed pobraniem submodułu, odczytem cache
   i uruchomieniem jakiegokolwiek kodu repozytorium. Zapis cache npm następuje
   wyłącznie na `main` (nigdy w PR). Testy Patron działają w kontenerach
   z `--network none`, a bramka zera testów blokuje puste uruchomienia.
4. **Równoległa fala budowy** (3 równoległe VM po `verify`, wyłącznie na `main`
   przy `current != 'true'`):
   - **image_backend** pobiera siedem źródeł MCP według SHA i buduje je
     równolegle w kontenerach (`PATRON_MCP_JOBS=4`) z opcjonalnym cache npm,
     weryfikuje [bundler Patron](../patron/scripts/bundle-mcp.cjs), manifest
     i korpus UE, buduje cel `backend` z oryginalnego Compose (z opcjonalnym
     lokalnym cache warstw Buildx zapisywanym przed logowaniem do rejestru)
     i wykonuje bez sieci testy `tools/smoke.sh --backend`. Następnie ponownie
     sprawdza aktualność `main` i źródeł, a przy `PUBLISH_IMAGES=true` wysyła
     wyłącznie brakujący tag `backend-sha-…` (`tools/publish.sh --stage-backend`),
     porównując digest zwrócony przez `docker push` z kolejnym odczytem z rejestru.
     Zadanie nie otrzymuje zmiennych `NEXT_PUBLIC_*`.
   - **image_frontend** sprawdza zgodność `tools/edition.mjs` z `IMAGE_TAG`,
     buduje cel `frontend` z oryginalnego Compose (z lokalnym cache Buildx
     zapisywanym przed logowaniem do rejestru), wykonuje `tools/smoke.sh --frontend`
     (UID 1100, brak sekretów i zbędnych plików, HTTP 200 i nagłówek CSP),
     sprawdza świeżość `main` i źródeł, a przy `PUBLISH_IMAGES=true` wysyła
     wyłącznie brakujący tag `frontend-sha-…` (`--stage-frontend`).
   - **minio_cache** (bez żadnych sekretów, przy `PUBLISH_IMAGES=true`)
     wypełnia cache warstw Buildx dla przypiętego [obrazu MinIO](../runtime/storage/Dockerfile),
     dzięki czemu zadanie `e2e` nie kompiluje Go od zera przy każdym przebiegu.
   Rozdzielenie `image_backend` i `image_frontend` na dwa osobne równoległe
   zadania zamiast jednej macierzy eliminuje nadpisywanie `outputs` macierzy w
   GitHub Actions oraz utrzymuje ścisłą separację wejść (`NEXT_PUBLIC_*` trafia
   wyłącznie do `image_frontend`, a cache MCP wyłącznie do `image_backend`).
5. **e2e** (1 VM, `main`, `PUBLISH_IMAGES=true`, `timeout-minutes: 100`)
   odtwarza obraz MinIO z cache Buildx, weryfikuje aktualność `main` i pobiera
   dokładną parę kandydatów z rejestru po digestach (`tools/publish.sh --pull`
   z krótkotrwałym, ważnym czasowo grantem `pull`), uruchamia pełne sparowane
   `tools/smoke.sh` na obu obrazach bez poświadczeń i sieci, instaluje przypięte
   `playwright-core` z `--ignore-scripts` oraz wykonuje 19-krokowy
   [runner E2E](../tests/e2e/run.mjs) na jednej odizolowanej parze z dwoma
   profilami. Krok `run.mjs` nie otrzymuje tokenów Docker Hub ani `GITHUB_TOKEN`;
   dopiero komplet 19 kroków generuje `e2e_proof` powiązany z tagiem, oboma
   digestami, commitem `main`, `GITHUB_RUN_ID` i `GITHUB_RUN_ATTEMPT`.
   E2E celowo pozostaje na jednej VM: karty PB-062 i PB-065 wymagają jednego
   ciągłego zestawu wolumenów, sesji, restartów i sprzątania na dokładnej parze
   obrazów, a rozbicie na wiele VM mnożyłoby rejestracje klucza Repertorium
   (limit 429 z `Retry-After` do 86 385 s).
6. **promote** (1 VM, `needs: [sync, inspect, image_backend, image_frontend, e2e]`)
   ponownie sprawdza niezmieniony `main`, recepturę i aktualność żywych źródeł
   PRZED logowaniem do Docker Hub, weryfikuje `e2e_proof` dla bieżącej próby
   (`GITHUB_RUN_ATTEMPT`), przesuwa aliasy `backend-latest` i `frontend-latest`
   na dokładnie odebrane digesty i porównuje tagi wersji z aliasami.
   Ponowienie samego zadania `promote` lub `record` zwiększa `GITHUB_RUN_ATTEMPT`,
   więc stary dowód zostaje odrzucony — wymagany jest pełny przebieg z `e2e`.
   Nie ma transakcji obejmującej dwa aliasy; po awarii sprawdź oba tagi i ponów
   cały workflow.
7. **record** (1 VM, `needs: [sync, inspect, e2e, promote]`, `contents: write`)
   ponownie sprawdza aktualność `main`, **aktualność żywych źródeł**
   (`resolveSources()`) oraz `e2e_proof`, zapisuje w Git wyłącznie
   [manifest wydania](../release.json) (tag, oba digesty, osiem SHA, receptura,
   commit i adres próby Actions), wykonuje fast-forward push na `main` i dopiero
   po udanym push zapisuje podsumowanie `Published` w `$GITHUB_STEP_SUMMARY`.
   Manifest nie zawiera adresów usług, nazwy konta, kluczy ani parametrów Next
   i nie wyzwala kolejnej budowy.

Do audytu porównaj oba digesty ze wskazanym podsumowaniem Actions. W drzewie
`build_commit` porównaj `sources.lock.json` z polem `sources` i uruchom
`node tools/guard.mjs --recipe`. Ostatnia potwierdzona para pozostaje
w manifeście, nawet gdy synchronizacja źródeł już zapisała nowszy gitlink.
Zapis Git wymaga zaufania do osób z prawem modyfikacji gałęzi.

| Stan rejestru i manifestu | Następny przebieg |
|---|---|
| Nowa wersja lub brak potwierdzenia po przerwaniu publikacji | Równoległa budowa i testy. Do rejestru trafiają tylko brakujące tagi wersji, bez nadpisywania istniejącego tagu. Obie wersje są pobierane po digestach i przechodzą pełne E2E przed promocją. |
| Zgodne wersje i manifest, uszkodzony alias | Powtórzenie kontroli pary, pełne E2E i odtworzenie aliasów po potwierdzeniu dowodu. |
| Brak lub podmiana odnotowanej albo świeżo wysłanej wersji | Natychmiastowa odmowa zapisu i promocji: każdy poprawnie wysłany tag wersji zapisuje zaufany skrót w cache `main` (`staged-digest-v1-<tag>-<service>`), a ponowienie z `REQUIRE_EXPECTED_EXISTING=1` odrzuca każdy nieutrwalony lub podmieniony tag na Docker Hub. Zalecane jest również włączenie niemutowalnych tagów wersji (`backend-sha-*`, `frontend-sha-*`) po stronie Docker Hub przy zachowaniu ruchomych aliasów `*-latest`. |
| Potwierdzona zgodna para wraz z aliasami | `Verified unchanged` w Actions. Pominięcie zadań `verify`, budowy, `e2e`, `promote` i `record`. |

Testy i budowa korzystają z oddzielnych runnerów. W logach sprawdź
`df -h` przed testami oraz przed budową i po jej zakończeniu.
Po Compose usuwana jest tylko jednorazowa kopia robocza.

GitHub wywołuje harmonogram o 23. minucie każdej godziny UTC. Przebieg może
się opóźnić. GitHub [wyłącza harmonogram po 60 dniach bez aktywności](https://docs.github.com/en/actions/managing-workflow-runs-and-deployments/managing-workflow-runs/disabling-and-enabling-a-workflow)
w publicznym repozytorium. W razie potrzeby włącz go ponownie w Actions.

## Zasady przy zmianie upstreamu

- Dokumentacja, której używa ten projekt, to [instrukcje Patron](../patron/AGENTS.md),
  [konstytucja](../patron/governance/CONSTITUTION.md), [opis](../patron/README.md),
  [runbook](../patron/deploy/README.md) i pliki Docker danego SHA.
- [Kontrakt](../policy/contract.json) przypina Dockerfile, konteksty
  wykluczeń, Compose, bundler, wzór env, import testu, konfigurację TS,
  wskazane sekcje instrukcji, poprawki oraz zamknięty wykaz ścieżek.
  [Kontrola](../tools/guard.mjs) porównuje wynik aplikacji poprawek z drugim
  indeksem Git. Każdy dodatkowy plik, także ignorowany, zatrzymuje etap
  przygotowania. Po weryfikacji dochodzą wyłącznie wyniki bundlera i pusty
  plik env wymagany przez Compose.
- Po zatrzymaniu przejrzyj rzeczywisty diff Patron, tekst instrukcji i
  [rejestr](../UPSTREAM-EXCEPTIONS.md). Nowe odstępstwo lub szerszy
  zakres zawsze wymaga wcześniejszej decyzji użytkownika. Przy usunięciu
  przyczyny przez upstream wycofaj zbędną transformację po weryfikacji.
  Nie nadpisuj sum automatycznie.
- Po niezależnym przeglądzie porównaj `node tools/guard.mjs --recipe`
  dla docelowego commita z wynikiem poniższego polecenia. Właściciel
  utrzymuje zatwierdzoną wartość w `PATRON_APPROVED_RECIPE`. Nie należy
  dawać modelom uprawnień do zmiany zmiennych i reguł repozytorium.
  Przeliczenie sumy nie jest zgodą na odstępstwo.

```bash
git ls-tree -rz HEAD -- .github/workflows .gitmodules tools tests runtime compose.yaml changes policy UPSTREAM-EXCEPTIONS.md AGENTS.md package.json package-lock.json .gitattributes | sha256sum
```

Suma obejmuje też uruchomienie usług z `compose.yaml`, wszystkie skrypty
`runtime/`, testy i rejestr zgód. Zmiana któregokolwiek z tych plików
wymaga ponownego przeglądu przed uruchomieniem kodu.
Wskaźnik submodułu, plik ośmiu SHA i manifest wydania zmieniają się
automatycznie poza tą sumą. Kontrola chroni przed niezamierzonymi edycjami. Nie zastępuje
kontroli dostępu do GitHub. Administrator i osoba mogąca dowolnie zmieniać
workflow lub sekrety mają techniczną możliwość obejścia kontroli.
`CODEOWNERS` samodzielnie nie wymusza recenzji. Przy dalszym rozwoju
ograniczaj prawo zapisu do zaufanych osób i chroń pliki workflow.

## Odtworzenie lokalne

W czystym klonie na Linuksie lub WSL z Bash, Git, GNU patch, Node 22.13+,
npm, jq i lokalnym Dockerem z Compose i Buildx wykonaj poniższe polecenia.
[Konfiguracja agentów](workspace.md) jest opcjonalna do samej budowy.
Zapewnij wolne miejsce na zależności, warstwy Dockera i kopie robocze.
Przy małym `/tmp` ustaw `TMPDIR` na własny katalog na dysku.

```bash
git submodule update --init --checkout patron
npm run verify
bash tools/test-patron.sh
NEXT_PUBLIC_API_BASE_URL=http://localhost:3001 \
NEXT_PUBLIC_SUPABASE_URL=http://localhost:8000 \
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY=sb_publishable_smoke_test \
  bash tools/build.sh
```

Przykład zawiera wyłącznie dane syntetyczne. Budowa aktualizuje lokalne
tagi `patron-backend:latest` i `patron-frontend:latest`. Nie wysyła ich
do rejestru. Sam test gotowych obrazów uruchomisz przez `bash tools/smoke.sh`
(lub osobno `--backend` / `--frontend`). Aby zbadać drzewo zmian, wykonaj
`node tools/guard.mjs /ścieżka/do/nowej-kopii` i sprawdź `git diff --cached`
w kopii. Bez argumentów kopia jest usuwana po sprawdzeniu. Polecenie
`node tools/sources.mjs --update` celowo aktualizuje submoduł i indeks
projektu. Do odczytu stanu pomiń `--update`.

Przypięte są rewizje Git. Upstream używa ruchomych obrazów bazowych,
`npm install` dla MCP oraz korpusu pobieranego z bieżącego HEAD zewnętrznego
repozytorium. Samo odtworzenie budowy z tych samych SHA nie gwarantuje
identycznych bajtów. Wersję identyfikuje ostatecznie digest Docker Hub.
Zmiana samych zewnętrznych warstw lub korpusu nie wyzwala nowej pary.

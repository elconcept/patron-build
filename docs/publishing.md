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
| `PUBLISH_IMAGES` | Variable | Dokładnie `true` włącza weryfikację rejestru i wysyłanie. Pozostałe wartości oznaczają budowę testową |
| `NEXT_PUBLIC_API_BASE_URL` | Variable | Publiczny adres API Patron dla przeglądarki |
| `NEXT_PUBLIC_SUPABASE_URL` | Variable | Publiczny adres Supabase osiągalny przy CSP frontendu |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY` | Secret | Klucz publikowalny `sb_publishable_…` lub dawny JWT z rolą `anon`, jawny w aplikacji klienta |
| `PATRON_APPROVED_RECIPE` | Variable | SHA-256 sprawdzonej wersji receptury poza repozytorium |

Nigdy nie przekazuj do CI klucza service role, danych MinIO, kluczy
dostawców, prywatnego `.env` ani danych użytkowników. Trzy wartości
`NEXT_PUBLIC_*` są informacją publiczną, nawet jeśli GitHub maskuje klucz
w logach. Walidator odrzuca m.in. JWT z rolą `service_role`. Sprawdza
format i rolę, nie weryfikuje podpisu. Po zmianie wartości w ustawieniach
uruchom **Actions → Patron images → Run workflow → main** albo poczekaj
na harmonogram.

## Przebieg

1. **sync** sprawdza poza skryptami projektu sumę chronionych plików
   oraz aktualność `main`. Czyta `refs/heads/main` Patron i `HEAD` każdego
   repozytorium MCP. Tylko przy zmianie zapisuje nowy gitlink `patron`
   i [plik SHA](../sources.lock.json). Push bez wymuszania. Następne
   zadania pobierają dokładnie zapisany commit, także gdy blokada budowy
   wymaga później analizy nowej instrukcji.
2. **inspect** porównuje kontrakt i odtwarza zmiany w kopii. Wersja pary
   zawiera pierwsze 24 znaki SHA-256 z ośmiu SHA, receptury i publicznych
   ustawień frontendu. Przy włączonej publikacji sprawdza prywatność
   repozytorium oraz zgodność digestów obu wersji z oboma aliasami i
   [manifestem](../release.json). Tylko przy pełnej zgodności kończy
   przebieg po tym kroku. Błąd dostępu lub rozbieżność utrwalonych
   digestów wersji zatrzymuje przebieg.
3. **verify** wykonuje testy projektu i kontrolę zmian. Dla nowych wejść
   wykonuje TypeScript, Vitest i frontendowy ESLint na odrębnej kopii
   bez sekretów. PR uruchamia tylko to zadanie, z niezależnym sprawdzeniem
   sumy przed wykonaniem kodu repozytorium. Zmiany chronionych plików
   w PR wymagają przeglądu przed uruchomieniem testów. Testy korzystają
   z osobnych kontenerów. Po wykonaniu oryginalnego zestawu weryfikujemy
   również reakcję menu na odświeżenie profilu w React i jsdom. Puste wyniki nie przechodzą bramki Patron.
4. **images** pobiera siedem źródeł według SHA. Każdy konektor przechodzi
   `npm install` i `npm run build` w swoim kontenerze. Dla
   `eu-compliance` wykonywane jest też `npm run fetch-corpus`.
   [Bundler Patron](../patron/scripts/bundle-mcp.cjs) jest rozstrzygający
   dla listy serwerów Docker. Starsze komentarze Compose i runbooka podają
   mniejsze liczby. Obie fazy bundlera, manifest i korpus muszą przejść
   weryfikację. Compose buduje oba oryginalne cele.
5. Testy działają bez publikowania portów, z wyłączoną siecią zewnętrzną,
   na loopbacku z danymi syntetycznymi. Sprawdzają konta użytkowników
   systemowych, HTTP, CSP, profile Supabase i S3, wybór modeli, cztery
   adaptery, saldo OpenRouter, SQLite, siedem procesów MCP i decyzje bramy.
   Wymagana decyzja dla `eu-sparql` pozostaje w gestii operatora.
6. Po ponownej kontroli źródeł i gałęzi zadanie loguje się do prywatnego
   Docker Hub z tymczasową konfiguracją. Wysyła brakujące tagi wersji,
   pobiera oba obrazy według digestów, uruchamia ponownie testy na tej
   dokładnej parze bez poświadczeń i porównuje tagi z digestami.
   Po ponownym sprawdzeniu `main` przesuwa aliasy
   po kolei i porównuje digesty z wersjami. Nie ma transakcji obejmującej
   dwa tagi. Po błędzie sprawdź stan obu i ponów workflow. Nie buduj
   wdrożenia na odczytaniu dwóch ruchomych aliasów w trakcie publikacji.
7. **record** na oddzielnym runnerze sprawdza aktualność commita budowy
   i zapisuje w Git identyfikator pary, oba digesty, osiem SHA źródeł,
   sumę receptury, commit oraz odnośnik do konkretnej próby w Actions.
   Manifest nie zawiera adresów usług, nazwy konta, kluczy ani parametrów
   Next. Powstaje poza kontekstami Docker i nie wyzwala kolejnej budowy.

Do audytu porównaj oba digesty ze wskazanym podsumowaniem Actions. W drzewie
`build_commit` porównaj `sources.lock.json` z polem `sources` i uruchom
`node tools/guard.mjs --recipe`. Ostatnia potwierdzona para pozostaje
w manifeście, nawet gdy synchronizacja źródeł już zapisała nowszy gitlink.
Zapis Git wymaga zaufania do osób z prawem modyfikacji gałęzi.

| Stan rejestru i manifestu | Następny przebieg |
|---|---|
| Nowa wersja lub brak potwierdzenia po przerwaniu publikacji | Budowa i testy. Do rejestru trafiają tylko brakujące tagi wersji. Obie wersje są pobierane i testowane razem przed promocją. |
| Zgodne wersje i manifest, uszkodzony alias | Powtórzenie kontroli pary i odtworzenie aliasów po testach. |
| Brak lub podmiana odnotowanej wersji | Odmowa zapisu. Sprawdź historię rejestru i odzyskaj oryginalny digest. |
| Potwierdzona zgodna para wraz z aliasami | `Verified unchanged` w Actions. Pominięcie zadań `verify`, `images` i `record`. |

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
do rejestru. Sam test gotowych obrazów uruchomisz przez `bash tools/smoke.sh`.
Aby zbadać drzewo zmian, wykonaj `node tools/guard.mjs /ścieżka/do/nowej-kopii`
i sprawdź `git diff --cached` w kopii. Bez argumentów kopia jest usuwana
po sprawdzeniu. Polecenie `node tools/sources.mjs --update` celowo
aktualizuje submoduł i indeks projektu. Do odczytu stanu pomiń `--update`.

Przypięte są rewizje Git. Upstream używa ruchomych obrazów bazowych,
`npm install` dla MCP oraz korpusu pobieranego z bieżącego HEAD zewnętrznego
repozytorium. Samo odtworzenie budowy z tych samych SHA nie gwarantuje
identycznych bajtów. Wersję identyfikuje ostatecznie digest Docker Hub.
Zmiana samych zewnętrznych warstw lub korpusu nie wyzwala nowej pary.

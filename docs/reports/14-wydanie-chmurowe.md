# 14 · Wydanie dev z chmurową listą modeli

29 grudnia 2026 · PB-026 · Linux amd64 · `sha-480683f4437822e9d986ad88`

[Przebieg 52441616115](https://github.com/elconcept/patron-build/actions/runs/52441616115/attempts/1)
z [commita 4b91bb4](https://github.com/elconcept/patron-build/commit/4b91bb4b83860b3b39f2d24a0ea5a81d91566879)
zakończył wszystkie pięć zadań sukcesem o 03:42:00 UTC. W prywatnym
Docker Hub potwierdzono poniższą parę. Bot zapisał wyłącznie
[manifest w 44924be](https://github.com/elconcept/patron-build/blob/44924bece0a1a920181722d625b86aae61afc1c5/release.json).

| Tag wersji | Digest |
|---|---|
| `backend-sha-480683f4437822e9d986ad88` | `sha256:dda4d93373984afd6454e31e6a867edb7c14e3865b4defbfccca803b043ae3be` |
| `frontend-sha-480683f4437822e9d986ad88` | `sha256:9204592c7c129773af52f54f8ebbb242c8927e8468051233a5e17f94fc5a8b4a` |

Użyj obu digestów z jednego manifestu. Zmiana dotyczy menu w frontendzie.
Wydanie identyfikuje całą parę. Mimo zgodności źródeł backendu jego ponowna
budowa dała inny digest. Nie łącz obrazów z dwóch wydań.

## Zgoda i zewnętrzna kontrola

- Podstawą była zgoda właściciela na ukrycie automatycznie dodanego Bielika.
  [Raport 13](13-menu-chmurowe.md) opisuje testy i dwa przeglądy. Na tle
  [poprzedniego wydania](08-wydanie-dev.md) zmieniło się pięć chronionych
  plików. To wpis MODELS, łatka, jej suma i dwa testy. Zachowano wykaz
  dozwolonych plików, workflow, skrypty i poprzednie ograniczenia.
- Po commicie koordynator porównał sprawdzone drzewo z Git oraz wykonał
  oba obliczenia z [instrukcji wydawania](../publishing.md). Wartość
  `98decc5af5de1872692e5ec56c31f987dee30095347a6ff60c4032503c7b87bb`
  zgadzała się z przygotowanym drzewem. Po sprawdzeniu poprzedniej wartości,
  gałęzi i zgody wprowadzono tę konkretną sumę do `PATRON_APPROVED_RECIPE`
  z sesji administracyjnej o 03:31:24 UTC. Nie zmieniano sekretów ani uprawnień.
- Workflow sam nie aktualizuje tej zmiennej. Sesja administratora może ją
  zapisać. Gałąź `main` podczas przeglądu nie miała wymuszonej ochrony.
  Procedura i kontrola sumy nie dają technicznej separacji od administratora.

## Weryfikacja

1. Obie kontrole ośmiu bieżących SHA potwierdziły Patron `8516526` i siedem
   MCP. Sprawdzono gitlink, plik źródeł, logi pobrania konektorów i manifest.
   W publicznym płytkim klonie bez poświadczeń dwukrotna instalacja
   pozostawiła 19 umiejętności i czyste drzewo. Testy projektu dały 67/67.
2. [Testy GitHub](https://github.com/elconcept/patron-build/actions/runs/52441616115/job/162226121287)
   zakończyły 67 testów projektu, 2365 backendu, 301 frontendu i jeden
   React bez błędów. W backendzie pozostało 14 pominiętych i 5 todo.
   ESLint zgłosił 135 ostrzeżeń.
3. [Budowa i publikacja](https://github.com/elconcept/patron-build/actions/runs/52441616115/job/162228137677)
   sprawdziły HTTP, CSP, trzy konfiguracje profilu i S3, cztery adaptery
   z odrębnymi kluczami, strumienie, saldo i błędne konfiguracje.
   Wystartowało siedem MCP. Zarejestrowano 22 narzędzia. `eu-sparql`
   nadal wymaga `human_review`. Korpus UE zgłosił stan na 4 lipca 2026.
   Wolne miejsce na runnerze zmieniło się z 85 do 77 GiB.
4. O 03:41:29 UTC zakończył się wspólny test dokładnie tych dwóch obrazów
   pobranych z Docker Hub po digestach. O 03:41:37 potwierdzono oba aliasy
   i wersje. Porównano log z manifestem, który wskazuje tę próbę i commit.
5. [Powtórna kontrola](https://github.com/elconcept/patron-build/actions/runs/52443155784/job/162231027225)
   trwała w ramach ręcznego przebiegu od 03:43:24 do 03:43:53 UTC.
   `Verified unchanged` potwierdziło oba digesty. GitHub pominął testy,
   budowę i zapis wydania. Weryfikację zdarzenia `schedule` prowadzi PB-023.

## Stan i wycofanie

Nie wdrażano usług ani nie wysyłano danych do modeli. Dwie flagi chmury
i adresy proxy są w [przykładzie dev](../../.env.example). Wymagają prywatnej
konfiguracji przy uruchomieniu backendu. Publiczne parametry API i Supabase
w Actions mają zgodny origin HTTPS. Nie sprawdzano docelowej sieci.

Przed uruchomieniem przejrzyj [wymagania Supabase](10-supabase.md),
[wybór pierwszej wiadomości](11-pierwsza-wiadomosc.md) i
[ograniczenia proxy](12-chmura.md). Pozostają ostrzeżenia zależności
i alert Dependabot nr 1 odnoszący się do usuniętego pliku dawnego OCR.
W razie potrzeby przywróć oba digesty
[z poprzedniego manifestu](https://github.com/elconcept/patron-build/blob/607cd36b2690b6d6e93629ddf77b94dd68baf005/release.json)
i zgodną konfigurację. Nie wykonuj automatycznej migracji.

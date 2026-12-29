# 10 · Supabase Auth, profile i blokady świeżej instalacji

29 grudnia 2026 · PB-021 · [Patron 8516526](https://github.com/matematicsolutions/patron/commit/85165264719ec9ba2d8bba3246323671fa19810b)

**Wynik diagnostyki jest negatywny dla świeżej instalacji.** Logowanie
działało w obu wariantach. Żadna z dwóch pustych baz nie uzyskała pełnego
schematu. Potwierdzenie odczytu i separacji profili dotyczy wyłącznie
wariantu porównawczego. [Wydanie obrazów dev](08-wydanie-dev.md) pozostaje
bez zmian.

## Warunki próby

- Lokalny obraz backendu `e86f9dcae67a` z tym samym zestawem źródeł i poprawek
  co wydanie. Test pary po digestach z Docker Hub w Actions był oddzielny.
- Wersje według [Compose Supabase](https://github.com/supabase/supabase/blob/a999533493fb15e2699f280eb032a0816e060b5a/docker/docker-compose.yml).
  Użyto `supabase/postgres:17.6.1.136` (PostgreSQL 17.6),
  `supabase/gotrue:v2.200.0`, `postgrest/postgrest:v14.18`
  i `envoyproxy/envoy:v1.39.6`. Test obejmował usługi potrzebne do
  rejestracji, logowania i obsługi profili.
- Oddzielna sieć Docker `--internal` bez publikowania portów, baza w `tmpfs`,
  tymczasowe klucze i dwa konta syntetyczne. Pierwsze uruchomienie testowe
  nie zawierało inicjalizacji webhooków. Uzupełniono zestaw skryptów Supabase
  zgodnie z Compose o [oryginalny plik](https://github.com/supabase/supabase/blob/a999533493fb15e2699f280eb032a0816e060b5a/docker/volumes/db/webhooks.sql)
  pod nazwą `98-webhooks.sql` i powtórzono próby na pustych bazach.
- W obu wariantach użyto identycznych wersji obrazów oraz plików inicjalizacji
  ról, webhooków i JWT. Porównano bieżącą konfigurację uprawnień z konfiguracją
  [sprzed zmiany](https://github.com/supabase/supabase/blob/f16dcbfc69c0b6e4f90dffd91a6cad3ca92fa4a4/docker/docker-compose.yml).
  To kontrola wpływu ustawień domyślnych. Nie nadawano ręcznie uprawnień.
- W każdej próbie użyto oryginalnego `backend/schema.sql` o SHA-256
  `b17765fadcd272f5bdd885f258bbcd89eb3c7885b617d10feef5329b1f8381ec`.
  Suma zgadza się z wynikiem `git -C patron show HEAD:backend/schema.sql | sha256sum`.

## Trzy problemy do rozstrzygnięcia przed użyciem

1. **Brak tabeli zatwierdzeń.** [Klucz obcy w wierszu 213](https://github.com/matematicsolutions/patron/blob/85165264719ec9ba2d8bba3246323671fa19810b/backend/schema.sql#L213)
   odwołuje się do `public.chats` tworzonej [dopiero w wierszu 290](https://github.com/matematicsolutions/patron/blob/85165264719ec9ba2d8bba3246323671fa19810b/backend/schema.sql#L290).
   Odwołanie pochodzi z [428e652](https://github.com/matematicsolutions/patron/commit/428e652098caf8249d95eaad6e789b7eb5c8499f).
   Próba transakcyjna z `ON_ERROR_STOP=1` zatrzymała się na braku
   `public.chats`. Na nowej bazie [polecenie z instrukcji Patron](https://github.com/matematicsolutions/patron/blob/85165264719ec9ba2d8bba3246323671fa19810b/deploy/README.md#L105)
   z `psql -f` zwróciło **0 mimo czterech błędów** w wierszach 228, 231,
   234 i 237. Na końcu istniała `chats`, brakowało `mutation_approvals`
   oraz trzech indeksów. Dotyczy to obu wariantów.
2. **Brak dostępu serwera do profilu.** [Zmiana Supabase z 16 grudnia](https://github.com/supabase/supabase/commit/45229fd2d227f31fde9c4debccfdcf351ee85279)
   usuwa domyślne uprawnienia do nowych tabel również dla `service_role`.
   Skrypt Patron ich nie przyznaje. Backend po zalogowaniu zwrócił HTTP 500
   na `GET /user/profile`. PostgREST dla roli serwera zwrócił HTTP 403
   i SQLSTATE `42501` dla tabeli `user_profiles`. Próba zakończyła się błędem.
3. **Zapis własnego klucza OpenRouter.** W wariancie umożliwiającym odczyt
   profili `PUT /user/api-keys/openrouter` bez klucza operatora zwrócił HTTP 500.
   PostgreSQL potwierdził naruszenie `user_api_keys_provider_check`.
   [SQL w wierszu 54](https://github.com/matematicsolutions/patron/blob/85165264719ec9ba2d8bba3246323671fa19810b/backend/schema.sql#L54)
   dopuszcza `claude`, `gemini` i `openai`. [Backend obsługuje także OpenRouter](https://github.com/matematicsolutions/patron/blob/85165264719ec9ba2d8bba3246323671fa19810b/backend/src/lib/userApiKeys.ts#L6).
   Pozostałe trzy zapisy i odczyty przeszły. W osobnej próbie z kluczem
   operatora oba konta widziały źródło `env` bez ujawnienia jego wartości,
   backend pobrał właściwy klucz, a próba nadpisania przez API dała HTTP 409.

## Wyniki porównania

| Próba | Bieżące ustawienia | Wcześniejsze ustawienia uprawnień |
|---|---|---|
| Profil bez sesji | HTTP 401 | HTTP 401 |
| Rejestracja i logowanie hasłem | Dwie odrębne sesje | Dwie odrębne sesje |
| Odczyt profili wprost przez PostgREST rolą zalogowanego użytkownika | HTTP 403 | HTTP 403 |
| Odczyt profilu przez Patron | HTTP 500 | HTTP 200 |
| Zapis zmiany na koncie A i kontrola konta B | Zatrzymano po błędzie odczytu | Zmieniło się wyłącznie konto A |
| Kontrola kompletności schematu | Brak tabeli zatwierdzeń | Brak tabeli zatwierdzeń |

[Zapytanie diagnostyczne](../runtime.md#kontrola-supabase) wykonano
w transakcji tylko do odczytu z `ROLLBACK` w obu wariantach. Wykryło
brak tabeli, ograniczenie dostawców i różnicę praw `SELECT`, `INSERT`
i `UPDATE` roli serwera do `user_profiles`, `user_api_keys` i `chats`.
Role `anon` i `authenticated` nie miały bezpośredniego odczytu tych tabel.

### Modele na koncie testowym

W wariancie porównawczym profil zwrócił katalog
`gpt-ci,gemini-ci,claude-ci,openrouter/vendor/ci` i domyślny czat `claude-ci`
zgodnie z `PATRON_DEFAULT_MODEL`. Nowy profil miał model tabel
`gemini-3-flash-preview` z [domyślnej wartości SQL](https://github.com/matematicsolutions/patron/blob/85165264719ec9ba2d8bba3246323671fa19810b/backend/schema.sql#L21).
Zmiana modelu tabel na `gpt-ci` zachowała domyślny czat. Przy braku zapisu
lub jego nierozpoznaniu [kod](https://github.com/matematicsolutions/patron/blob/85165264719ec9ba2d8bba3246323671fa19810b/backend/src/lib/llm/models.ts#L35-L36)
przewiduje dla tabel `openrouter/google/gemini-3-flash-preview`.

Przed dodaniem kluczy wybór dla tytułów wskazywał OpenRouter.
Dodawano kolejno syntetyczne klucze Claude, OpenAI i Gemini. Odczytano
kolejno `claude-haiku-5-5`, `gpt-5.4-nano` i `openrouter/google/gemini-3-flash-preview`.
Sprawdzono wybór modeli bez wysyłania zapytań do dostawców LLM.

## Stan po próbach i następne kroki

Usunięto kontenery, dane, sesje i sieci testowe. Sprawdzenie etykiety
`pb.verify` nie wykazało pozostałych kontenerów ani sieci. Nie zmieniano
schematu Patron, receptury, rejestru wyjątków ani środowiska docelowego.
Uzupełniono ostrzeżenia w README, szablonie env i instrukcji runtime.

Kontrola końcowa potwierdziła zgodność ośmiu bieżących SHA oraz sumy
receptury z [manifestem](https://github.com/elconcept/patron-build/blob/607cd36b2690b6d6e93629ddf77b94dd68baf005/release.json).
`npm run verify` zakończyło się wynikiem 66/66. Przeszły też actionlint,
ShellCheck i standardowy `zizmor --offline`. Zastrzeżenia z [przeglądu
uprawnień](06-manifest.md) nadal obowiązują.

PB-021 zamyka diagnostykę z udokumentowanymi blokadami. Nie uruchamiać
świeżej instalacji na niekompletnym schemacie. Po zmianie upstreamu
powtórzyć próby na pustej bazie, sprawdzić kompletność tabel i indeksów,
dostęp serwera, izolację kont oraz zapis czterech kluczy. Każda lokalna
poprawka wykraczająca poza [rejestr](../../UPSTREAM-EXCEPTIONS.md)
wymaga odrębnej decyzji użytkownika.

# Patron build

[![Patron images](https://github.com/elconcept/patron-build/actions/workflows/patron.yml/badge.svg)](https://github.com/elconcept/patron-build/actions/workflows/patron.yml)

Publiczny projekt buduje dwa obrazy serwerowe Linux amd64 z bieżącego
[`main` Patrona](https://github.com/matematicsolutions/patron/tree/main).
Gotowe obrazy trafiają do prywatnego repozytorium `<namespace>/patron`
na Docker Hub. Supabase i MinIO działają osobno. Projekt nie wdraża
usług i nie zmienia bazy danych.

> **Uwaga dla wersji Patron `8516526`.** Test świeżej instalacji Supabase
> wykrył brak tabeli zatwierdzeń, brak uprawnień serwera w nowej konfiguracji
> i odrzucenie zapisu osobistego klucza OpenRouter. Przed uruchomieniem
> sprawdź [warunki po stronie bazy](docs/runtime.md#kontrola-supabase)
> oraz [wyniki dwóch prób](docs/reports/10-supabase.md).
> Przed pierwszą wiadomością poczekaj na odczyt profilu i potwierdź model.
> [Próba opóźnionego profilu](docs/reports/11-pierwsza-wiadomosc.md)
> wykazała, że formularz może wcześniej podać ID OpenRouter mimo wyboru
> własnego modelu. [Test dwóch chmur](docs/reports/12-chmura.md) potwierdził
> to także dla własnych ID GPT i Claude.

**Szablon dev zezwala na chmurę dla wszystkich spraw, również objętych
tajemnicą.** Kieruje cztery adaptery do [CLIProxyAPI na hoście
Dockera](docs/runtime.md#cliproxyapi-na-hoście-dockera). Proxy może wysyłać
dane dalej. Używaj danych testowych. Ustawienia działają dopiero po
przekazaniu prywatnego pliku do kontenera backendu.

- **Uruchomienie z samych obrazów** opisuje [instrukcja runtime](docs/runtime.md).
  Przygotuj prywatny plik `.env` według [szablonu](.env.example). Bazy
  API czterech dostawców, `PATRON_MODELS` i domyślny model czatu
  `PATRON_DEFAULT_MODEL` ustawisz bez przebudowy.
- **Budowę, sekrety, obsługę blokad i testy** opisuje
  [instrukcja wydawania](docs/publishing.md).
- **Pracę w repo** zacznij od [AGENTS.md](AGENTS.md),
  [rejestru zgód](UPSTREAM-EXCEPTIONS.md) i [konfiguracji agentów](docs/workspace.md).
  [Plan](backlog/docs/Plan-budowy-i-wydawania.md), [kamienie milowe](backlog/milestones)
  i [zadania](backlog/tasks) prowadzi Backlog.md.
- **[Raporty z etapów](docs/reports/README.md)** zawierają dowody testów,
  napotkane problemy, rozwiązania i stan prac po każdym etapie.

## Od commita do obrazu

[GitHub Actions](.github/workflows/patron.yml) co godzinę, ręcznie i po
zmianie wejść na `main` sprawdza aktualny commit [submodułu](patron) oraz
siedmiu konektorów. Zapisuje [osiem SHA](sources.lock.json) bez czekania
na wydanie Patron. Dla nowego zestawu przeprowadza testy, uruchamia
oryginalny bundler i Compose w jednorazowej kopii, sprawdza oba kontenery
i potwierdza digesty w Docker Hub. Sprawdzoną parę z identycznymi
wejściami pomija.

| Obraz | Tag wersji | Ruchomy tag |
|---|---|---|
| Backend Express i MCP | `backend-sha-<24hex>` | `backend-latest` |
| Frontend Next.js | `frontend-sha-<24hex>` | `frontend-latest` |

Wspólny identyfikator pary obejmuje źródła, recepturę i publiczne
parametry Next. Po pomyślnej publikacji [release.json](release.json)
łączy oba digesty z recepturą, ośmioma SHA i przebiegiem Actions.
Do pobrania obrazów użyj obu digestów z jednej wersji pliku.
Konektory to `saos`, `nsa`, `isap`, `krs`, `eu-sparql`, `eu-compliance`
z korpusem UE i `eureka`. Brama Patron wymaga odrębnej decyzji operatora
dla `eu-sparql` na SHA `8516526`.

**HARDGATE** obejmuje zmiany w kodzie, instrukcjach i obrazie. Dopuszczone
są wyłącznie wyjątki zapisane po zgodzie użytkownika. Zmiana chronionego
wejścia zatrzymuje publikację. Dawne eksperymenty są dostępne w historii Git
i nie stanowią instrukcji ani zgody.

## Autorstwo

Patron jest dziełem MateMatic Solutions na licencji
[AGPL-3.0-only](https://github.com/matematicsolutions/patron/blob/main/LICENSE).
Przy udostępnianiu zachowaj [NOTICE](patron/NOTICE), licencje konektorów
i atrybucję korpusu UE. Udostępnij wymagane źródła odpowiadające wydaniu
wraz z właściwym commitem tego projektu i jego poprawkami.

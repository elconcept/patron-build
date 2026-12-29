# Patron build

[![Patron images](https://github.com/elconcept/patron-build/actions/workflows/patron.yml/badge.svg)](https://github.com/elconcept/patron-build/actions/workflows/patron.yml)

[GitHub Actions](.github/workflows/patron.yml) co godzinę sprawdza
[Patron main](https://github.com/matematicsolutions/patron/tree/main) i
[siedem konektorów MCP](sources.lock.json). Po zmianie buduje i testuje
obrazy backendu i frontendu dla Linux amd64, a następnie publikuje je
w prywatnym repozytorium Docker Hub.

## Uruchomienie dev

[Instrukcja Compose](docs/runtime.md) opisuje wymagania, dostęp do prywatnych
obrazów i parametry wbudowane w Next. Po ich ustawieniu uruchom
`node runtime/up.mjs`. Skrypt sprawdza oba digesty [wydania](release.json),
tworzy prywatny `.env` i uruchamia usługi z Supabase oraz MinIO.

W wygenerowanym pliku ustaw [dostawców](.env.example), `PATRON_MODELS`
i domyślny model czatu `PATRON_DEFAULT_MODEL`. Ponów polecenie startu.
Przed pierwszą wiadomością poczekaj na załadowanie profilu i sprawdź model.

**Używaj danych syntetycznych.** Profil dev dopuszcza przetwarzanie w chmurze
poza UE, także dla spraw objętych tajemnicą.

## Praca w repozytorium

- [Budowa i publikacja](docs/publishing.md) · [Instrukcje dla agentów](AGENTS.md) · [Warsztat](docs/workspace.md)
- [HARDGATE i zatwierdzone wyjątki](UPSTREAM-EXCEPTIONS.md) · [Raporty z etapów](docs/reports/README.md)
- [Plan Compose i E2E](backlog/docs/Plan-Compose-i-E2E.md) · [Kamienie milowe](backlog/milestones) · [Zadania](backlog/tasks)

Patron jest dziełem MateMatic Solutions na licencji
[AGPL-3.0-only](https://github.com/matematicsolutions/patron/blob/main/LICENSE).
Zachowaj [NOTICE](patron/NOTICE), licencje konektorów i atrybucję korpusu UE.
Udostępnij wymagane źródła odpowiadające wydaniu wraz z poprawkami.

# Patron build

[![Patron images](https://github.com/elconcept/patron-build/actions/workflows/patron.yml/badge.svg)](https://github.com/elconcept/patron-build/actions/workflows/patron.yml)

[Patron](https://github.com/matematicsolutions/patron) w trybie serwerowym
korzysta z dwóch obrazów dla Linux amd64. Repozytorium GitHub jest publiczne.
Do pobrania obrazów potrzebujesz dostępu do prywatnego repozytorium Docker Hub.

```bash
docker login
docker pull concept5400/patron:backend-latest
docker pull concept5400/patron:frontend-latest
```

[GitHub Actions](.github/workflows/patron.yml) śledzi zmiany Patrona i
[siedmiu konektorów MCP](sources.lock.json). Bundler Patrona pakuje konektory
i korpus UE do backendu. Obie usługi budują się równolegle z Dockerfile
i Compose upstreamu. [Wydanie](release.json) wskazuje konkretną parę obrazów.

Tryb serwerowy wymaga Supabase i MinIO. Adresy API i Supabase oraz klucz
publikowalny są wbudowane w Next.js podczas budowy. Zobacz
[ustawienia Actions](docs/publishing.md), [instrukcję upstreamu](https://github.com/matematicsolutions/patron/blob/main/deploy/README.md)
i [lokalny Compose dev](docs/runtime.md).

## Odstępstwa od upstreamu

- Backend korzysta z Node 22. Podczas kompilacji frontend ma dostęp do pliku `builtinWorkflows.ts` z backendu.
- Adresy dostawców, listę modeli i domyślny model czatu można ustawić przez zmienne środowiskowe.
- Backend zawiera model `Xenova/multilingual-e5-small` i obsługuje OCR przez Azure z zapasowym Tesseractem PL/EN.
- W trybie serwerowym indeks dokumentów trafia do PostgreSQL. Compose dev przygotowuje schemat pustej bazy i konfiguruje EU SPARQL oraz Repertorium.

[Szczegóły odstępstw](UPSTREAM-EXCEPTIONS.md) · [Poprawki](changes/) · [Źródła](patron)

Patron jest dziełem MateMatic Solutions na licencji
[AGPL-3.0-only](https://github.com/matematicsolutions/patron/blob/main/LICENSE).
Zachowaj [NOTICE](https://github.com/matematicsolutions/patron/blob/main/NOTICE),
licencje konektorów i atrybucję korpusu UE.
Udostępnij wymagane źródła odpowiadające wydaniu wraz z poprawkami.

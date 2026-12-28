# Patron build

Publiczny projekt budujący parę obrazów serwerowych z bieżącego `main`
[Patrona](https://github.com/matematicsolutions/patron). Backend zawiera
konektory Node wskazane przez bundler Patron. Supabase i MinIO działają
osobno. Repozytorium służy wyłącznie do wytworzenia i weryfikacji obrazów
Docker Hub. Nie zarządza instalacją użytkownika.

**Obowiązuje [rejestr odstępstw](UPSTREAM-EXCEPTIONS.md).** Przed pracą
przeczytaj [AGENTS.md](AGENTS.md). Odtwórz zapisany stan źródeł poleceniem
`git submodule update --init --checkout patron`. Poprzednie eksperymenty
pozostają w historii Git. Nie są instrukcją wdrożenia.

Patron jest dziełem MateMatic Solutions na licencji
[AGPL-3.0-only](https://github.com/matematicsolutions/patron/blob/main/LICENSE).
Zachowaj [NOTICE](https://github.com/matematicsolutions/patron/blob/main/NOTICE),
licencje konektorów i atrybucję korpusu UE.

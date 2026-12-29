# 09 · Rzeczywisty serwer MinIO w izolacji

29 grudnia 2026 · PB-020 · Wersja źródeł z [wydania dev](08-wydanie-dev.md)

## Cel i problem

Testy publikacji używają lokalnej atrapy API S3. Dodatkowo sprawdzono
zachowanie rzeczywistego serwera i poprawność podpisanego pobierania.
Publiczne obrazy MinIO nie dały się pobrać anonimowo, a dostawca zwrócił
HTTP 410 przy próbie pobrania binariów. Oficjalny dystrybutor informuje
o archiwizacji otwartego projektu i zakończeniu aktualizacji bezpieczeństwa.
Próbę wykonano na [kodzie MinIO](https://github.com/minio/minio/commit/9e49d5e7a648f00e26f2246f4dc28e6b07f8c84a)
z wydania `RELEASE.2025-10-15T17-29-55Z`, wyłącznie w izolacji.

## Metoda

1. Czysty checkout MinIO zbudowano jako Linux amd64 narzędziami Go 1.24.13
   z `CGO_ENABLED=0 go build -mod=readonly -tags kqueue -trimpath`.
   `go mod verify` potwierdziło wszystkie moduły.
2. Uruchomiono tymczasowy serwer nasłuchujący na loopbacku w kontenerze
   z `--network none`, bez uprawnień roota i z pustym `tmpfs` na dane.
   Klucze wygenerowano na czas testu. Nie publikowano portów.
3. Uruchomiono lokalny obraz backendu `e86f9dcae67a` z tym samym
   zestawem źródeł i poprawek, współdzielący przestrzeń sieciową serwera.
   SDK utworzył nowy prywatny bucket. Operacje na dokumencie wywołano
   przez gotowy moduł `dist/lib/storage` w trybie `PATRON_STORAGE=r2`.

## Wynik

| Próba | Zaobserwowany wynik |
|---|---|
| Odczyt przed zapisem | `null` |
| Zapis, odczyt klucza ze spacjami i polskimi znakami | Treść identyczna bajt po bajcie |
| Anonimowe pobranie bez podpisu | HTTP 403 |
| Link podpisany przez Patron z nazwą pobrania | HTTP 200, poprawna treść i nagłówek `Content-Disposition` |
| Usunięcie i odczyt starego linku | Usunięcie potwierdzone, SDK zwraca `null` i link HTTP 404 |

Usunięto obiekt, bucket i kontenery. Nie zmieniono obrazu ani receptury.
Identyfikator lokalnego obrazu nie jest digestem manifestu Docker Hub.
Próba nie weryfikuje zewnętrznego DNS, TLS ani uprawnień operatora.
Przed użyciem istniejącej instalacji należy uwzględnić jej stan wsparcia
i aktualizacje bezpieczeństwa. Kolejny etap PB-021 obejmuje konta i profile.

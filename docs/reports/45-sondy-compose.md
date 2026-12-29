# 45 · Sondy Compose i limit wydawania klucza

29 grudnia 2026 · PB-035 · [stan wejściowy](https://github.com/elconcept/patron-build/commit/27a19818ede72146029cdc5d1a066d376b123136)

W lokalnym Compose obie sondy zdrowia czasem otrzymywały HTTP 429.
Odpytywanie co 5 sekund daje 360 żądań w kwadrans przy wspólnym limicie
300. [Compose](../../compose.yaml) zachowuje teraz sondę z Dockerfile
backendu, a brama odpytuje API co 30 sekund. Razem to około 60 żądań
w oknie. Nie zmieniono limitów ani obrazu.

[Test regresji](../../tests/compose.test.mjs) odrzucił wcześniejszą konfigurację.
Po zmianie przeszło 10 z 10 testów Compose. Po uruchomieniu o 22:58 UTC
ponowna kontrola o 23:26 wykazała 11 zdrowych usług, zero restartów backendu
i bramy oraz kod 0 w pięciu ostatnich próbach każdej z tych usług.
Bezpośrednie sprawdzenie przez bramę zwróciło 200 i limit 300 na 900 sekund.
Docker zachował tylko część zdarzeń. Wynik potwierdza stan po pełnym oknie,
bez gwarancji odtworzenia każdej sondy.

Osobną przyczyną 429 jest limit wydania klucza Repertorium. Przy próbie
29 grudnia o 23:00 UTC Patron otrzymał Retry-After 86385 sekund.
Zachowano wolumeny. Kolejna próba tej instalacji przypada najwcześniej
30 grudnia o 23:00 UTC. PB-035 pozostaje otwarte do potwierdzenia dwóch
startów z aktywnym Repertorium i trwałymi decyzjami. Sprawdzenie pojedynczego
eu-sparql można przeprowadzić niezależnie. Publikacja pozostaje wstrzymana.

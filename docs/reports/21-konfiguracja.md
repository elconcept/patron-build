# 21 · Generowanie ustawień prywatnych

29 grudnia 2026 · PB-031 · [stan wejściowy](https://github.com/elconcept/patron-build/commit/5d133c5da69aed9ba1c1fe173af71dd677965676)

## Działania i problemy

[Generator](../../runtime/config.mjs) tworzy przy pierwszym uruchomieniu
dane PostgreSQL, Supabase Auth i Studio, MinIO, operatora Patron,
szyfrowania kluczy, podpisów pobierania i jednorazowej bramy E2E.
Wartości publiczne frontendu pozostają wejściami budowy.
DeepSeek przygotował pierwszą wersję i testy. Podczas przeglądu znaleziono
brak klucza PG Meta i tokena bramy oraz możliwość interpolacji wpisu przez
Compose. Dodano wymagane pola, kontrolę nazw i wartości oraz sprawdzanie
roli, terminu ważności i podpisu obu JWT. Odczyt weryfikuje deskryptor
otwarty z O_NOFOLLOW. Publikacja kompletnego pliku przez dowiązanie twarde
zapobiega nadpisaniu przy równoczesnym uruchomieniu.

## Dowody i stan

Lokalnie node --test tests/config.test.mjs zaliczył 9 prób. Pięć procesów
wywołanych równolegle otrzymało wartości z tego samego pliku 0600. Nie
wypisały danych. git check-ignore potwierdził ignorowanie .env i tymczasowej
nazwy .env.new-*, a szablon .env.example jest śledzony. Zmienione wartości
przy kolejnym starcie nie nadpisują prywatnego pliku. Uszkodzona konfiguracja
powoduje odmowę startu.

Następne kroki PB-032–035 obejmują przekazanie danych odpowiednim usługom,
utworzenie kont przez API i test restartu. Na tym etapie nie uruchamiano
usług docelowych ani publikacji.

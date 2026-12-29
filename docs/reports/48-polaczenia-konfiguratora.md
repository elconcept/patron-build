# 48 · Połączenia konfiguratora przy restarcie

29 grudnia 2026 · PB-070 i PB-035 · [stan wejściowy](https://github.com/elconcept/patron-build/commit/20ffc56991f13aee23d0baa8a6f165d04959f0d4)

Po zatwierdzeniu eu-sparql i synchronicznym restarcie Compose pierwszy
GET w tym samym procesie Node kończył się `UND_ERR_SOCKET`. Błąd wystąpił
również po restarcie bez zapisu. Ponowny odczyt na nowym połączeniu
potwierdził poprawną definicję. [Test HTTP](../../tests/accounts.test.mjs)
odtworzył zachowanie klienta, który wysyłał `keep-alive`.

[Konfigurator](../../runtime/accounts.mjs) zamyka swoje połączenia lokalne
po każdej odpowiedzi. Test potwierdził jeden POST i jeden GET oraz zachowanie
kodu 429 i Retry-After. Po zmianie przeszło osiem testów klienta i decyzji MCP.
Dwukrotnie sprawdziłem na lokalnym Compose pierwszy odczyt zaraz po restarcie.
Oba przeszły. Skrót pliku ustawień Operatora był stały, a audyt zawierał
jedną decyzję dla eu-sparql. Nie wysyłałem ponownie żądania wydania klucza.

Pozostaje zweryfikować pełny start z oboma zatwierdzeniami w PB-035.
Kod Patrona oraz konfiguracja jego klienta HTTP pozostały bez zmian.

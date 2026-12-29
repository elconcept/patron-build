# 29 · Model testowy

29 grudnia 2026 · PB-053 · [stan wejściowy](https://github.com/elconcept/patron-build/commit/b5211442fe60ad0b1badd9b9847452058bba0493)

Brama wykonywała przy starcie dodatkowe żądanie katalogu cen.
Na polecenie użytkownika usunięto tę zależność. Test sprawdza,
że przed poprawnym wywołaniem czatu brama nie wysyła żadnego żądania.
Zachowano jedyny wychodzący model `openrouter/free`, mapowanie natywnego
modelu tytułów, kontrolę autoryzacji i przekazywanie wywołań narzędzi.

W teście przed poprawką dodatkowe zapytanie powodowało błąd. Po zmianie
przeszło siedem testów bramy oraz 114 testów npm run verify. Kontener
profilu E2E zwrócił 204 na sprawdzenie gotowości. Użytkownik bez praw roota
miał dostęp do klucza przez zamontowany sekret. Klucza nie było w jego
zmiennych środowiska. Nie pytano dostawcy o saldo. Nie zmieniano
aplikacji ani wydania. Próby inferencji w aplikacji pozostają w PB-039.

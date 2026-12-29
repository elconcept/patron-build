# 05 · Autoryzacja adapterów

29 grudnia 2026 · PB-017 · Patron `8516526`

## Problem, zmiana i wynik

Wszystkie cztery adaptery używały tej samej wartości testowej. Pierwsza
próba wykazała 1 różny klucz zamiast 4. Rozdzielono wartości w
[testach obrazu](../../tests/image/providers.cjs). Test sprawdza ścieżkę,
model, jeden właściwy nagłówek i brak kluczy w treści oraz adresie żądania.

| Żądanie | Wynik |
|---|---|
| Anthropic messages | `x-api-key` |
| OpenAI responses | `Authorization: Bearer` z kluczem OpenAI |
| Gemini generateContent | `x-goog-api-key` |
| OpenRouter chat i credits | `Authorization: Bearer` z kluczem OpenRouter |

`bash tools/smoke.sh` na gotowej parze z `--network none` potwierdził
dokładnie 5 żądań. Brak właściwego klucza przy dostępnych pozostałych,
niedozwolony parametr URL i nieznany identyfikator adaptera nie spowodowały
kolejnego żądania. Dwie błędne zmienne konfiguracji modeli sprawdzono
w osobnych procesach. Oba zakończyły się właściwym błędem.
`npm run verify` przeszło 59/59. Submoduł, rejestr oraz kod zmian pozostają
bez modyfikacji względem `2c7a3db`.

[Instrukcja runtime](../runtime.md) wyjaśnia prefiksy ID, niezależność
tytułów i tabel, wcześniejsze wybory użytkownika oraz pliki decyzji bramy.
Testy nie oceniają dostępności rzeczywistych usług. Następny etap PB-018
ma związać oba digesty z dowodem wydania. Publikacja PB-015 czeka na ten etap.

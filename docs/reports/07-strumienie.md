# 07 · Cztery ścieżki strumieniowe

29 grudnia 2026 · PB-019 · Punkt odniesienia `e02be99`

## Prace i problem

Recenzent PB-018 wskazał, że wcześniejsze próby dotyczyły pojedynczych
odpowiedzi. Pierwsze wywołanie `streamChatWithTools` z odpowiedzią JSON
zakończyło się brakiem zdarzeń w SDK Anthropic. Do [serwera testowego](../../tests/image/providers.cjs)
dodano odpowiedzi SSE dla czterech protokołów. Zmiana dotyczy wyłącznie
danych testowych i asercji. Przebieg [52419524604](https://github.com/elconcept/patron-build/actions/runs/52419524604)
dla PB-018 zatrzymała zgodnie z oczekiwaniem dotychczasowa zewnętrzna
suma przed wykonaniem skryptów i kontaktem z Docker Hub.

## Weryfikacja i stan

- `bash tools/smoke.sh` na gotowych obrazach bez sieci zewnętrznej
  potwierdził cztery wywołania tekstowe, cztery strumienie i jedno saldo.
  Dla każdego strumienia sprawdzono treść zdarzeń, wynik końcowy, powód
  zakończenia, ścieżkę, model i autoryzację. Brak klucza i zła baza URL
  nie dodały żądania.
- W tymczasowej kopii testu podmieniono wartość `apiKeys.openai` na
  `apiKeys.openrouter` tylko przy wywołaniu strumieniowym. Asercja wykryła
  niewłaściwy nagłówek Bearer. Po usunięciu podmiany test przeszedł.
- `npm run verify` 66/66, actionlint, ShellCheck i standardowy zizmor offline
  bez błędów. Osiem zdalnych SHA nadal zgodnych z blokadą. Submoduł czysty.
  Nie zmieniono rejestru, kontraktu ani poprawek względem `2c7a3db`.

Kolejny krok PB-015 obejmuje końcowe porównanie sumy sprawdzonej wersji,
uruchomienie Actions, porównanie digestów i ponowną kontrolę braku zmian.
Test z atrapami nie potwierdza dostępności prawdziwych modeli.

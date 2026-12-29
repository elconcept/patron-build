# 34 · Odpowiedź i źródło w historii czatu

29 grudnia 2026 · PB-039 · [próba skanu](https://github.com/elconcept/patron-build/commit/311fb8eba26e3c526c6f668dc0f3a44f5cd04636)

Dwie kolejne pary prób na lokalnym Compose potwierdziły wywołania
`openrouter/free` przez aplikację. Zwykła rozmowa poprawnie obliczyła
sumę dwóch liczb, bez narzędzi. W rozmowie przypisanej do sprawy model
odczytał przesłany PDF przez `read_document`. Zwrócił numer kontrolny
i kwotę, których nie było w pytaniu. Patron potwierdził cytat o kwocie
na stronie 1. Numer wersji, identyfikatory źródła i treść cytatu
w strumieniu SSE zgadzały się z utrwaloną adnotacją verified.

[Test obu rozmów](../../tests/e2e/chat.mjs) czeka na zamknięcie połączenia.
Sam znacznik końca strumienia może poprzedzać zapis w historii.
Sprawdzono postęp od uruchomienia narzędzia przez rozpoczęcie
i zakończenie odczytu do końca odpowiedzi. Porównano widoczną treść
z zapisanymi zdarzeniami. Osobno potwierdzono w audycie obie wiadomości,
decyzję allow, model, wynik ok, pełne zakończenie i wywołanie narzędzia.

Cztery lokalne kontrole ujemne odrzuciły zdarzenie błędu, urwanie strumienia,
podwójne zakończenie oraz dane po zakończeniu. Przeszło 114 testów
`npm run verify` i kontrola HARDGATE. Model za routerem może się zmieniać.
Brak wymaganego cytatu lub odczytu pozostaje błędem odbioru.

Do wykonania pozostały między innymi próby DOCX, pozostałych funkcji
i MCP. To wynik lokalny na Patronie 8516526. Nie potwierdza jeszcze E2E
na digestach Docker Hub ani nowej publikacji.

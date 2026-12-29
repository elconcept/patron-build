# 24 · Odczyt skanów przez Azure i Tesseract

29 grudnia 2026 · PB-049 · [stan wejściowy](https://github.com/elconcept/patron-build/commit/78bbfdd6bf79a1f469a89ab9776b512104e80c8b)

## Zmiana

Wcześniejsza sonda wykazała brak silnika OCR. [Adapter](../../changes/ocr.cjs)
korzysta z PATRON_OCR_CMD. Wysyła obrazy stron do prebuilt-read 2024-11-30
pod sprawdzony adres HTTPS. Przy braku usługi, błędzie lub pustym wyniku
korzysta z lokalnego Tesseracta pol+eng. Odmawia przekierowań i nie przekazuje
klucza do procesu zapasowego. Zamiast szczegółów odpowiedzi i nazwy pliku
zwraca jednolity błąd po niepowodzeniu obu silników. Azure otrzymuje obraz
przed pseudonimizacją treści. Wykorzystano wyłącznie dokument syntetyczny.

## Próby

- DeepSeek przygotował testy adaptera. Koordynator skorygował liczbę wywołań
  na jeden POST i dwa GET, dodał kontrolę obcych ścieżek, czasu odpytywania,
  obu błędów oraz wejścia tekstowego i PDF. Przeszło 10 testów OCR,
  2 kontrole Dockerfile i 105 testów całego lokalnego npm run verify.
- Narzędzia upstreamu uruchomione przez tools/test-patron.sh zaliczyły
  2365 testów backendu, 301 frontendu i dodatkowy test React. Upstream
  oznacza 14 pominiętych i 5 todo. Obie kontrole TypeScript przeszły.
  ESLint zgłosił 135 ostrzeżeń i zero błędów.
- tools/build.sh zbudował oba obrazy i potwierdził testy bez sieci, w tym
  Tesseract, 384 wymiary, zapis wektora i wyszukanie parafrazy.
  W lokalnym backendzie e70c38a38494 natywne extractPdfDocument,
  rasterizePdfPages, runOcr i convertToMarkdown poprawnie przetworzyły PDF
  z samym JPEG bez warstwy tekstowej. W obu trybach wynik zawierał numer
  76983 i kwotę 4287. Dodatkowa próba obrazu potwierdziła nazwę silnika
  azure w sieci i tesseract offline. Poświadczenia przekazano tylko
  kontenerowi testowemu po budowie.

## Stan

Wymagany jest jeszcze zapis OCR w indeksie serwerowym PB-050 i test
przesłania skanu przez aplikację PB-037. Nie publikowano nowej pary.

# 44 · Odbiór pakietu Next z HTTPS

29 grudnia 2026 · PB-060 · [stan wejściowy](https://github.com/elconcept/patron-build/commit/a5a8364634af4681f0eb6a30cde9e26cf9484f5c)

Next zapisuje adresy i politykę CSP podczas budowy. Aby użyć ich bez
połączenia z docelowym hostem, [próba](../../tests/e2e/origin.mjs)
uruchamia lokalny serwer TLS. Chromium ma wyłączone rozwiązywanie nazw
zewnętrznych. Proxy przyjmuje wyłącznie oczekiwany CONNECT, kończy TLS
i przesyła do portu bramy na 127.0.0.1. Klucz certyfikatu służy jednemu
przebiegowi. Pliki znikają po odczycie. CSP, CORS i kod Patrona pozostały
bez zmian.

Subagent openrouter/free przygotował testy adresów. Rozszerzyłem je o
kontrolę zmienności kluczy, odrzucenia obcej domeny oraz zamknięcia portu.
Wszystkie 13 przeszło. Chromium odrzucił obcy adres, ścieżkę Studio i próbę
bez właściwego przypięcia. W pierwszej próbie negatywnej nawigacja strony
błędu zakłóciła następną próbę. Powtórzenie w oddzielnej karcie potwierdziło
logowanie GoTrue zarówno przez TLS, jak i HTTP.

`bash tools/build.sh` z syntetycznym adresem HTTPS w domenie .invalid
zbudował lokalne obrazy 97f04d3d8ac3 i e2248133271f. Oba przeszły smoke,
w tym OCR, 384 wymiary, trafienie semantyczne i siedem MCP. Na nowym
frontendzie sprawdziłem trzy parametry Next, CSP, logowanie i formularz
sprawy z odczytem po odświeżeniu na działającym backendzie E2E.
Przywróciłem poprzedni frontend. Usunąłem tymczasową parę i rozpoznane
warstwy budowy. Wolne miejsce wróciło z 13 do 27 GiB bez globalnego prune.

`npm run verify` w roboczym drzewie przeszedł 146 testów i HARDGATE.
Podczas dalszej obserwacji wykryłem 429 obu sond kondycji. Tę kwestię
sprawdza PB-035. Testy HTTPS na parze z Hub pozostają w PB-043.

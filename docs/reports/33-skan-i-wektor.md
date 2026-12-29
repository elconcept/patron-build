# 33 · Skan w rzeczywistej sprawie

29 grudnia 2026 · PB-037 · [punkt wyjścia](https://github.com/elconcept/patron-build/commit/3df42b09486d738a783e2248427ce2e43b7338bb)
· [Patron 8516526](https://github.com/matematicsolutions/patron/commit/85165264719ec9ba2d8bba3246323671fa19810b)

## Wykonanie

Na lokalnej parze powtórzono logowanie w Chromium i utworzenie sprawy.
[Generator](../../tests/e2e/scan.cjs) tworzy w backendzie jednostronicowy
PDF z obrazem bez warstwy tekstowej. Po rasteryzacji Azure Document
Intelligence i lokalny Tesseract odczytały oba kontrolne numery.
Polskie litery i typografia pozwoliły odróżnić wyniki obu silników.
Jeżeli wyniki staną się identyczne, test zatrzyma się bez przypisania
tekstu do konkretnego silnika.

[Przesłanie](../../tests/e2e/documents.mjs) przez bramę HTTP zwróciło 201,
wersję 1, stan ready, decyzję allowed i numer raportu bezpieczeństwa.
Sprawdzono wpis input_security_scan. Indeksacja działa w kolejce,
więc test czeka na wynik zapisany przez Patron, bez ręcznego uruchamiania
indeksera. Jeden fragment strony 1 odpowiadał skrótowi znormalizowanej
treści Azure i różnił się od wyniku Tesseracta.

## Sprawdzenie po ponownym uruchomieniu

Po restarcie backendu [sonda](../../tests/e2e/scan.retrieval.cjs)
odczytała przez Supabase skończony, niezerowy wektor E5 o 384 wymiarach
i pobrała aktywną V1 z MinIO. PDF pozostał bez warstwy tekstu.
Natywny moduł czatu uzupełnił stronę o OCR wraz z ostrzeżeniem dla
cytującego i obiema liczbami. Lokalna ścieżka SQLite była niedostępna.

Sondę przygotował subagent skierowany na openrouter/free. Przy przeglądzie
zamieniłem pytanie kontrolne o losowe słowa na tę samą parafrazę, której
używa wyszukiwanie wektorowe. Wyniki to jedno trafienie wektorowe
w odpowiedni fragment i zero trafień BM25. Dodatnia kontrola BM25
znalazła numer kontrolny. Sprawdzono również model, wersję i źródło pliku.
Powtórzenie całego scenariusza z nową sprawą oraz 114 testów
`npm run verify` przeszło. Dysk ma 24 GiB wolnego miejsca.

To próba lokalna. PB-039 sprawdzi jeszcze odpowiedź LLM i powiązanie
ze źródłem w historii rozmowy. PB-043 wymaga wspólnego odbioru
obu digestów w GitHub Actions. Nie opublikowano nowej pary.

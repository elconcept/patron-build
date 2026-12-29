# 17 · Embedder i OCR w backendzie

29 grudnia 2026 · PB-028 · [Patron 8516526](https://github.com/matematicsolutions/patron/commit/85165264719ec9ba2d8bba3246323671fa19810b)

## Wynik

**W bazowym obrazie lokalnym działa kod indeksatora, brakuje wag i silnika OCR.**
Na lokalnym backendzie `e86f9dcae67a` przy `PATRON_DB_BACKEND=supabase`
wyłączono sieć i użyto prywatnego katalogu tymczasowego. To kompilacja
z tych samych źródeł backendu. Wynik dla konkretnych digestów Docker Hub
wymaga odrębnego potwierdzenia.

| Próba | Wynik |
|---|---|
| Transformers.js i model domyślny | Moduł działa, wskazuje Xenova/multilingual-e5-small |
| Wagi ONNX i próba embedOne | Brak plików ONNX i config.json, lokalne wywołanie odrzucone |
| Indeksowanie syntetycznego zdania | sqlite-vec dostępne, 1 fragment, 0 wektorów |
| Rasteryzacja | Biblioteka canvas wygenerowała PNG |
| OCR | Brak Tesseracta i konfiguracji, isOcrConfigured zwraca false |

## Przyczyna i konsekwencje

Pakowanie modelu przez stageEmbedModel dotyczy instalatora desktopowego.
Dockerfile serwera zawiera LibreOffice. Nie dostarcza OCR ani wag.
Indeksator po nieudanym wywołaniu embeddera przechodzi na BM25 i graf.
Odpowiedź HTTP na upload sama nie dowodzi powstania wektora.

W trybie serwerowym indeksator i wyszukiwanie nadal otwierają lokalną
bazę SQLite. Trzeba utrwalić katalog stanu backendu w prywatnym wolumenie.
Kod odtwarzający strony PDF, cytaty i treść do tabel odpytuje doc_chunks
przez klienta bazy aplikacji. W schema.sql dla Postgresa brak tej tabeli.
Potrzebna jest oddzielna próba odczytu po wgraniu rzeczywistego skanu.

## Powtórzenie i kolejne działania

Wskaż w IMAGE backend z [manifestu wydania](../../release.json) i uruchom
[sondę](../../runtime/probe.cjs) na pustym kontenerze.

```sh
docker run --network none --pull never --rm --init --cap-drop=ALL \
  --security-opt=no-new-privileges -e PATRON_DB_BACKEND=supabase \
  -i --entrypoint node "$IMAGE" - --require-ready <runtime/probe.cjs
```

W trybie diagnostycznym pomiń `--require-ready`. Tryb wymagający gotowości
prawidłowo odmówił na lokalnym obrazie. Wymaga rozpoznania znacznika z PNG,
384-wymiarowego wektora, zapisu i wyszukania parafrazy wśród dwóch dokumentów
bez BM25 i grafu. PB-037 obejmie pełną drogę przez PDF, API i kontrolę kont.

[Przebieg 52548646178](https://github.com/elconcept/patron-build/actions/runs/52548646178)
po [zmianie rejestru](https://github.com/elconcept/patron-build/commit/36543f545961d9a7fb6c10538d4c3ac8d1b2e189)
zatrzymał się na niezależnym porównaniu receptury. Budowa i zapis do rejestru
obrazów nie wystartowały.

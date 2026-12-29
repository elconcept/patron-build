# 22 · E5 w obrazie serwerowym

29 grudnia 2026 · PB-048 · [stan wejściowy](https://github.com/elconcept/patron-build/commit/1c4e2ce6480960fc43f9299a115aa393a9fbfe3b)

## Zmiana i diagnoza

[Dockerfile](../../changes/docker.patch) pobiera w BuildKit pięć plików
[Xenova/multilingual-e5-small](https://huggingface.co/Xenova/multilingual-e5-small/tree/761b726dd34fb83930e26aab4e9ac3899aa1fa78)
z ustalonej rewizji. Każdy ADD wymaga zgodności SHA-256. Sam plik ONNX
ma 470 268 533 bajty. Nie zajmuje miejsca w Git ani Git LFS. Obraz ustawia
PATRON_EMBED_MODELS_PATH. Algorytm Patron i domyślna blokada pobierania
modelu w runtime pozostają bez zmian.

Pierwsza próba ujawniła, że ADD --chmod=0444 zastosował tryb plików również
do katalogów. UID 1100 nie mógł ich przeszukiwać. Teraz Dockerfile tworzy
katalogi przed pobraniem, a pliki modelu pozostają tylko do odczytu.

## Wynik lokalny

- BuildKit odrzucił celowo błędną sumę config.json. Test kontraktu odrzucił
  edycję sumy model.onnx. npm run verify zakończył się pomyślnie, 94 testy
  w zestawie roboczym z testami PB-034.
- tools/build.sh z syntetycznymi adresami zbudował oba obrazy i siedem MCP.
  W backendzie o lokalnym ID 84c950e13550 użytkownik patron odczytał
  wszystkie pięć plików. Powtórzone SHA-256 się zgadzają.
- [Sonda](../../runtime/probe.cjs) bez sieci ani montowanych wag zwróciła
  384 wymiary, jeden fragment i jeden wektor. Parafraza wskazała właściwy
  dokument przy wyłączonych pozostałych metodach wyszukiwania. Pusty zakres
  zwrócił zero wyników. Sonda jest teraz częścią kontroli obrazów.

Ten pomiar dotyczy indeksu lokalnego używanego przez 8516526. Zapis
serwerowy pozostaje w PB-050. Kolejny etap PB-049 dodaje OCR. W tym
etapie nie opublikowano obrazów i nie potwierdzono nowych digestów z Hub.

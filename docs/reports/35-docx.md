# 35 · Dokument Word i śledzona zmiana

29 grudnia 2026 · PB-042 · [obsługa rozmów](https://github.com/elconcept/patron-build/commit/a3df58b8eb78ef6408128b6b279025560d8470eb)

[Próba DOCX](../../tests/e2e/docx.mjs) działa w osobnej syntetycznej
sprawie na lokalnym Compose. Czat przez openrouter/free wywołał
generate_docx. Przed akceptacją sprawdzono identyfikatory rozmowy,
Operatora, sprawy, narzędzie, tytuł i treść. Po utworzeniu pliku
nowa rozmowa odczytała go i wystawiła kartę edit_document z jedną
zamianą 4287 na 5319. Próba ponownego potwierdzenia każdej wykonanej
karty zwróciła 409. Nie wyłączono zatwierdzania Patrona.

## Dowody i ograniczenia

Pierwszy odczyt przy edycji pozostawił poprawną kartę, ale model
nie domknął bloku cytatów. Kartę sprawdzono osobno na danych testowych,
bez zaliczenia przebiegu. Kolejna próba zakończyła się max_tokens.
W nowej sprawie scenariusz przeszedł od formularza w przeglądarce
po przyjęcie poprawki. Te błędy są nadal wykrywane w teście.

- Oryginał generated ma numer 1, assistant_edit numer 2. Wersję 2
  pobrano przed akceptacją i po niej. Po akceptacji numer się nie zmienił.
  Wersja 1 zachowała wszystkie bajty. Aktywny plik odpowiadał wersji 2.
- Zweryfikowano sumy CRC w ZIP, wymagane pliki OOXML, poprawność XML,
  znaczniki usunięcia i wstawienia oraz treść akapitów trzech plików.
  Pięć lokalnych prób podmiany, powtórzenia i uszkodzenia pliku odrzucono.
- W bazie sprawdzono statusy operacji, powiązania wersji, stan accepted,
  brak dalszych zmian do zatwierdzenia oraz audyt obu narzędzi
  i osobnej decyzji document.edit_resolved.

Subagent skierowany na openrouter/free przygotował kontrolę śledzonej
zmiany. Po przeglądzie rozszerzyłem ją o oryginał, weryfikację CRC
i porównanie pełnych akapitów oraz uruchomiłem na prawdziwych plikach.
Przeszło 114 testów npm run verify i HARDGATE. Wolne miejsce to 24 GiB.
Pozostaje włączenie scenariusza do odbioru z Docker Hub. Brak nowej publikacji.

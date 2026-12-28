---
id: doc-001
title: Plan budowy i wydawania
created_date: '2026-12-28T21:59:35Z'
updated_date: '2026-12-28T23:18:27Z'
---
# Plan wydawania obrazów Patron

## Cel i ograniczenia

Co godzinę sprawdź bieżący main Patron oraz domyślne gałęzie repozytoriów
MCP. Zapamiętaj dokładne SHA. Zbuduj backend i frontend w trybie serwerowym
według dokumentacji Patron. Tylko zatwierdzone wpisy UPSTREAM-EXCEPTIONS.md
mogą zmieniać jednorazową kopię. Rejestr i AGENTS.md wiążą również recenzenta.
Użyj Superpowers do testowania i weryfikacji. Zlecenia deleguj pojedynczo
na bezpłatnych modelach. Zakaz dostępu do sekretów i push dla podagentów.

## Projekt i kryteria odbioru

Wybieramy submoduł z aktualizacją wskaźnika i jawny plik SHA konektorów.
Checkout wyłącznie w pamięci runnera utrudniałby odtworzenie pary.
Fork z długowiecznymi zmianami aplikacji zwiększa ryzyko rozjazdu.
Build wykonuje oryginalny Compose z izolowanej kopii. Domyślne ustawienia
pozostają zgodne z Patron. Błędne wejścia kończą operację przed publikacją.
Osobna kontrola chroni treść receptury poza commitem submodułu. Nie
dołączamy instalacji baz, kodu wdrożeniowego, operatora ani updatera.

## Kolejność

1. **Granice kompilacji.** PB-001–004. Sprawdź manifest, wejścia, pochodzenie
   i granice zmian. Odegraj odmowę dla dodatkowego pliku i błędnego SHA.
2. **Konfiguracja runtime.** PB-005–007 i PB-016. Sprawdź osobne ustawienie domyślnego modelu czatu oraz pierwszeństwo wyboru użytkownika. Przetestuj cztery adresy i tę samą
   listę modeli w obu komponentach, w tym brak konfiguracji oraz próbę
   błędnej klasyfikacji. Zachowaj routing, autoryzację i dostęp lokalny.
3. **Budowa i weryfikacja.** PB-008–011. Wymagaj kompletnego korpusu,
   obu obrazów i sprawdzenia gotowego produktu. Brak zgody na potrzebny
   wyjątek blokuje zależną czynność. Udokumentuj oryginalny błąd.
4. **Dystrybucja dev.** PB-012–015. Rozdziel pobranie, budowę i publikację.
   Wymagaj testu z ograniczonymi uprawnieniami dla PR, testu zmian źródeł
   oraz weryfikacji digestów na Docker Hub. Nie wdrażaj obrazów.

## Reguły wykonania

Dla każdej karty zrealizuj kolejno test negatywny, minimalną zmianę, test
pozytywny i przegląd. Zależności i statusy są w kartach Backlog.md.
Do zamknięcia wymagane jest powtórzenie testu przez koordynatora i dowód
w podsumowaniu. Oddziel błędy upstreamu od błędów narzędzi. Bez obejść.

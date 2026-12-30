---
id: doc-001
title: Plan budowy i wydawania
created_date: '2026-12-28T21:59:35Z'
updated_date: '2026-12-30T01:41:47Z'
---
# Plan wydawania obrazów Patron

## Cel i ograniczenia

Co godzinę sprawdź bieżący main Patron oraz domyślne gałęzie repozytoriów
MCP. Zapamiętaj dokładne SHA. Zbuduj backend i frontend w trybie serwerowym
według dokumentacji Patron. Tylko zatwierdzone wpisy UPSTREAM-EXCEPTIONS.md
mogą zmieniać jednorazową kopię. Rejestr i AGENTS.md wiążą również recenzenta.
Użyj Superpowers do testowania i weryfikacji. Zlecenia deleguj pojedynczo
w pulach zatwierdzonych w AGENTS.md. Podagenci nie mają dostępu do sekretów ani push.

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
3. **Budowa i weryfikacja.** PB-008–011, PB-017 i PB-019. Wymagaj kompletnego korpusu,
   obu obrazów, sprawdzenia nagłówków, strumieniowania i prób odmowy w adapterach. Brak zgody na potrzebny
   wyjątek blokuje zależną czynność. Udokumentuj oryginalny błąd.
4. **Dystrybucja dev.** PB-012–015 i PB-018. Rozdziel pobranie, budowę i publikację.
   Wymagaj testu z ograniczonymi uprawnieniami dla PR, testu zmian źródeł
   i testu dokładnej pary pobranej po digestach. Zapisz wspólny manifest wydania. Nie wdrażaj obrazów.

5. **Dodatkowe próby usług.** PB-020 i PB-021. W odizolowanych kontenerach
   przetestuj rzeczywiste MinIO oraz Auth i PostgREST z pustą testową bazą.
   Nie sięgaj do danych operatora. Zachowaj dowody i usuń środowisko prób.

6. **Kontrola po publikacji.** PB-022 i PB-023. Zbadaj pierwszą wiadomość
   przed odpowiedzią profilu, po jego błędzie i po prawidłowym odczycie.
   Potwierdź odrębnie rzeczywisty przebieg z harmonogramu na GitHub
   oraz jego zgodność z manifestem. Zapisz wyniki bez wdrażania usług.

7. **Profil chmurowy dev.** PB-024–026. Sprawdź cztery adaptery i obie
   natywne flagi chmury w próbach z danymi syntetycznymi. Przygotuj przykład
   CLIProxyAPI dla hosta Dockera. Na podstawie zgody na prezentację modeli
   usuń automatyczną pozycję Bielika wyłącznie z menu katalogu chmurowego.
   Po przeglądzie potwierdź oba obrazy i ich wspólny manifest. Nie zmieniaj
   obsługi zapisanych wyborów, wysyłania wiadomości ani polityki wyjścia.

## Reguły wykonania

Dla każdej karty zrealizuj kolejno test negatywny, minimalną zmianę, test
pozytywny i przegląd. Zależności i statusy są w kartach Backlog.md.
Koordynator sprawdza dowód i odtwarza test zmienionego elementu po delegacji.
Pełna regresja przypada na zakończenie kamienia milowego. Jeden odbiór
funkcjonalny obejmuje konkretną parę digestów pobraną z Docker Hub. Oddziel błędy upstreamu od błędów narzędzi. Bez obejść.

Po każdym etapie koordynator dodaje raport w `docs/reports/`, wykonuje commit i push.

---
id: doc-002
title: Plan Compose i E2E
created_date: '2026-12-29T14:57:51Z'
updated_date: '2026-12-29T23:30:07Z'
---
# Uruchomienie Patron z obrazów i sprawdzenie funkcji

## Cel i sposób pracy

Jedno polecenie uruchamia odizolowany zestaw usług z pary digestów w release.json.
Na hoście użytkownik przechowuje konfigurację w prywatnym .env. W CI dane
pochodzą z GitHub Secrets i generatora jednorazowych danych. Środowisko testowe
przetwarza tylko syntetyczne sprawy i dokumenty. Produkcja, serwer docelowy
i migracje istniejących baz pozostają poza zakresem.

Obowiązują AGENTS.md i UPSTREAM-EXCEPTIONS.md. Każda karta określa pliki,
kryteria i dowody. Stan wykonania wskazuje wyłącznie Backlog.md. Koordynator
wybiera gotową kartę, odtwarza błąd lub zapisuje test, zleca wyodrębnione
prace modelom free tier, kontroluje diff, powtarza test, aktualizuje kartę i
docs/reports, po czym wykonuje commit i push etapu. Stosuj Superpowers
do planowania, diagnozy, pracy z subagentami, TDD i weryfikacji. Sekrety,
decyzje o wyjątkach i zapis w Git pozostają poza zakresem subagentów.

## Kolejność i kryteria przejścia

1. **Kontrola obrazu i środowiska.** PB-027–029. Sprawdź CLI, dokumentację,
   wersje, modele, biblioteki i wykonanie OCR oraz wektory w trybie Supabase.
   Rozróżnij obecność kodu, plików modelu i rzeczywiste użycie przy odczycie.
   Potwierdź sposób rejestracji Repertorium oraz katalog narzędzi i umiejętności.
2. **Samodzielny Compose dev.** PB-030–035, PB-048–050 i PB-054. Oddziel generowanie konfiguracji,
   inicjalizację nowej bazy, kontrolę dostępu, prywatny bucket i przygotowanie
   kont od budowy obrazów. Zbadaj ponowny start bez zmiany haseł i danych.
   Wymagaj spójności trzech publicznych parametrów Next z wydaniem.
   Skrypt świeżej instalacji pochodzi ze sprawdzonej kopii źródeł. Przechowuj
   indeks serwerowy w Postgresie. Sprawdź dołączone wagi E5 offline, główny
   OCR Azure na syntetycznej stronie i zapasowy Tesseract bez sieci.
   Wprowadzaj odstępstwa wyłącznie po zgodzie na ich dokładny zakres.
   PB-054 potwierdza wspólny adres dla Auth i API, trzy parametry Next
   i konto Operatora. Pozwala rozpocząć PB-036 także podczas oczekiwania
   na wydanie klucza Repertorium. PB-035 i PB-040 pozostają obowiązkowe
   dla pełnego odbioru. PB-052 obejmuje kontrolę miejsca podczas budowy.
3. **Przebieg funkcjonalny.** PB-036–043, PB-053 i PB-055–058. Potwierdź rzeczywiste logowanie,
   zapis sprawy, odczyt skanu bez warstwy tekstowej, osadzenie i trafienie
   semantyczne. Sprawdź czat, akta, każdą umiejętność, MCP i dwa różne
   dokumenty DOCX przed edycją i po niej. Użyj modelu openrouter/free. Wymagaj dowodu działania, nie wystarcza lista narzędzi.
   Zapisz identyfikatory źródeł i digesty, wynik każdej próby i powód błędu
   bez treści żądań. Brak wyniku, blokada lub pominięcie zatrzymuje odbiór.
   PB-055 potwierdza osobny wynik każdego skilla, PB-056 wypełnienie tabeli
   na dwóch umowach i odczyt skanu, PB-057 działanie czterech przepływów
   asystenta, PB-058 wszystkie szablony tabel w przeglądarce i API.
   PB-042 porównuje pierwotny DOCX oraz rewizję przed i po akceptacji.
   PB-041 sprawdza orzecznictwo z SAOS oraz kompletność tych scenariuszy.
   PB-063 sprawdza sześć publicznych odczytów, PB-040 rozszerza je
   o oba serwery zatwierdzone przez Operatora. PB-059 obejmuje sumą
   Compose i runtime. PB-060 odtwarza origin HTTPS wewnątrz testu.
   PB-061 rozdziela wersje od promocji. PB-062 uruchamia scenariusze
   w jednym izolowanym projekcie. PB-043 potwierdza pełny przebieg
   i dowód z GitHub Actions dla dokładnej pary z Docker Hub. Brak dowodu
   zatrzymuje promocję i zapis manifestu.

   **Implementacja i odbiór** mają osobne kryteria. PB-066 potwierdza
   akceptację i odczyt eu-sparql bez ponawiania rejestracji Repertorium.
   PB-064 sprawdza osiem odpowiedzi, PB-065 wiąże komplet prób z parą
   i konkretnym uruchomieniem Actions. PB-067 kontroluje oba profile
   na tych samych obrazach i nowych wolumenach. PB-068 łączy scenariusze
   oraz weryfikuje zachowanie przy przerwaniu. PB-069 dostarcza właścicielowi
   sprawdzoną sumę do niezależnego zatwierdzenia. Przed promocją wymagaj
   rzeczywistych wyników wszystkich usług. Zewnętrzny limit, brak odpowiedzi
   ani pozytywny test samego mechanizmu nie zamykają odbiorów PB-035,
   PB-040, PB-062 lub PB-043. Przy błędach zachowaj termin Retry-After.

4. **Dostęp do modeli.** PB-044–047. Porównaj źródła benchmarków prawnych
   z rzeczywistym katalogiem i kontekstem. Dopiero po pełnym sukcesie PB-043
   włącz jednorazowy dostęp Tailscale, odrębną tożsamość klienta i reguły
   wyboru pul CPA. Udowodnij kolejność i izolację na kontrolowanym wyczerpaniu
   limitów. Zachowaj możliwość unieważnienia klucza i cofnięcia konfiguracji.

## Przypadki wymagające odmowy

- Inne SHA, niezgodna para digestów albo brak zgody na odstępstwo.
- Próba wykorzystania istniejącej bazy jako pustej, ujawnienie sekretów lub ponowna generacja poświadczeń.
- Fałszywy wynik OCR z warstwy tekstowej albo wyszukiwanie tylko po słowach.
- Zatwierdzenie innego serwera, zmienionej definicji lub jawnej odmowy skanera.
- Model inny niż openrouter/free w testach, wynik tylko z atrapy
  albo próba połączenia z hostem przed pełnym zaliczeniem zestawu.

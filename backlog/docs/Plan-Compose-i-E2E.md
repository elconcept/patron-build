---
id: doc-002
title: Plan Compose i E2E
created_date: '2026-12-29T14:57:51Z'
updated_date: '2026-12-30T02:58:17Z'
---
# Uruchomienie Patron z obrazów i sprawdzenie funkcji

## Cel i sposób pracy

Jedno polecenie uruchamia odizolowany zestaw usług z pary digestów w release.json.
Na hoście użytkownik przechowuje konfigurację w prywatnym .env. W CI dane
pochodzą z GitHub Secrets i generatora jednorazowych danych. Środowisko testowe
przetwarza tylko syntetyczne sprawy i dokumenty. Produkcja, serwer docelowy
i migracje istniejących baz pozostają poza zakresem.

PB-077 oddziela katalog roboczy od środowiska uruchomieniowego. Kod, historia,
refaktoryzacja i testy należą do obszaru roboczego. Docelowy stos w Portainerze
pobiera gotowe obrazy z Docker Hub po zatwierdzonych digestach. Ma odrębne
dane i konfigurację, bez montowania checkoutu i bez budowania na serwerze.

Obowiązują AGENTS.md i UPSTREAM-EXCEPTIONS.md. Każda karta określa pliki,
kryteria i dowody. Stan wykonania wskazuje wyłącznie Backlog.md. Koordynator
wybiera gotową kartę, odtwarza błąd lub zapisuje test, zleca wyodrębnione
prace według AGENTS.md, kontroluje diff i sprawdza zmieniony element.
Łączy powiązane karty w etap, dodaje raport, wykonuje commit i push.
Pełną regresję uruchamia na końcu kamienia milowego, a zbiorczy odbiór E2E
raz na dokładnej parze obrazów pobranych z Docker Hub przed promocją. Stosuj Superpowers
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

4. **Lokalna konfiguracja CPA, priorytet równoległy do odbioru obrazów.**
   PB-072 porównuje modele dostępne przez API i przez klienta. Potwierdź
   obsługę narzędzi w dwóch turach. PB-073 odtwarza przełączenia przy 429,
   błędach wejścia i przerwaniu strumienia na odizolowanej kopii rdzenia.
   PB-074 ustawia kolejność zatwierdzonych pul, usuwa kolizje routingu
   i sprawdza każdą trasę. PB-075 synchronizuje integracje klientów
   z zachowaniem MCP i kopii umożliwiającej cofnięcie. PB-044 wskazuje
   kryteria prawne. PB-046 i PB-047 sprawdzają osobny klucz, sześć pozycji
   w selektorze, kontrolowane limity i izolację. Ustawienia prywatne pozostają
   na hoście. Wynik lokalny nie przyznaje uprawnień runnerowi.
5. **Dostęp z Actions.** Dopiero po pełnym sukcesie PB-043 włącz dla PB-045
   jednorazowy dostęp Tailscale ograniczony do uzgodnionego celu.

## Przypadki wymagające odmowy

- Inne SHA, niezgodna para digestów albo brak zgody na odstępstwo.
- Próba wykorzystania istniejącej bazy jako pustej, ujawnienie sekretów lub ponowna generacja poświadczeń.
- Fałszywy wynik OCR z warstwy tekstowej albo wyszukiwanie tylko po słowach.
- Zatwierdzenie innego serwera, zmienionej definicji lub jawnej odmowy skanera.
- Model inny niż openrouter/free w odbiorze E2E obrazów, wynik tylko z atrapy
  albo próba połączenia z hostem przed pełnym zaliczeniem zestawu.

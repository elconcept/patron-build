# 20 · Schemat nowej bazy Supabase

29 grudnia 2026 · PB-030 · [stan wejściowy](https://github.com/elconcept/patron-build/commit/0e44f37ad4af04c7c73d91d58247b5c63ce86b0d)

## Przyczyna i zakres

Na pustym Supabase Postgres 17.6.1.136 skrypt z Patron 8516526 zatrzymał
się w linii 228 przy odwołaniu do nieutworzonej jeszcze tabeli chats.
Brakowało też praw serwera do profilu, dostawcy openrouter w CHECK oraz
tabeli czytanej przez GET /skills. [Poprawka](../../changes/schema.patch)
zmienia kod schema.sql w sprawdzonej kopii Git. Przenosi cały blok z trzema
indeksami za chats, rozszerza CHECK i dodaje niezmienioną definicję UP ze
skryptu 011 oraz jawne operacje serwera. Kontrola wejść obejmuje oba pliki.
Nie wykonano migracji istniejącej bazy.

## Weryfikacja lokalna

Na nowym wolumenie tmpfs bez sieci wykonano psql z jedną transakcją
i ON_ERROR_STOP. Powstało 21 tabel publicznych. Trigger utworzył profil.
Rola service_role zapisała cztery klucze testowe i zdarzenie audytu.
CHECK odrzucił piątego dostawcę. Obie role klienta nie mają SELECT na
installed_skills. Żadna z trzech ról API nie ma DELETE na audit_log.
Transakcję próbnych zapisów wycofano. Zgodnie z decyzją właściciela
pozostały odziedziczone prawa, w tym TRUNCATE na mutation_approvals.
Brak DELETE nie daje gwarancji ochrony przed TRUNCATE.

DeepSeek przygotował pierwszą wersję testów. Koordynator porównał
zawartość źródeł i dokładną listę operacji. Dodatkowy GRANT oraz zmiana
każdego z dwóch wejść powodują odmowę. npm run verify zakończył się
powodzeniem, 91 testów w roboczym zestawie wraz z testami PB-031 i PB-034.

## Stan

PB-032 i PB-033 podłączą inicjalizację Compose i sprawdzą profile przez API.
PB-050 uzupełni schemat o indeks serwerowy. Potwierdzenie trzech wbudowanych
skilli przez API wymaga uruchomienia stosu. Publikacja czeka na zatwierdzenie
końcowej receptury.

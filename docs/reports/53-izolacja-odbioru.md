# 53 · Dwa profile jednorazowego odbioru

30 grudnia 2026 · PB-067 · [stan wejściowy](https://github.com/elconcept/patron-build/commit/62ad057e3162ab50f9ee30ef73064c9b212e1dc6)

[Odbiór](../../tests/e2e/instance.mjs) tworzy prywatny katalog i nowy
projekt Compose z losowym sufiksem. [Launcher](../../runtime/up.mjs)
sprawdza parę obrazów. Kandydat w Actions wymaga zaufanego zdarzenia,
zgodnego SHA, zatwierdzonej receptury, ośmiu źródeł, parametrów Next
i dwóch różnych digestów. Tryb lokalny w CI jest niedostępny.
Subagent openrouter/free przygotował 20 testów tożsamości kandydata.
Dodałem odmowy obcego projektu, wolumenu i zmiany obrazu w konfiguratorze.
Łącznie przeszło 55 testów konfiguracji, izolacji, Compose oraz warunku odbioru.

Na czas próby zatrzymałem wyłącznie poprzedni syntetyczny stos,
żeby zachować te same porty. Przy pierwszym starcie napotkałem
[błąd maski plików](52-uprawnienia-wejsc.md). Sprzątanie po awarii
usunęło tylko nowy projekt. Po poprawce pełna próba dwóch profili
z maską 077 zaliczyła świeżą inicjalizację, logowanie do Studio i Patrona,
kontrole profili, czterech kluczy syntetycznych i ACL. Druga faza potwierdziła
trzy parametry Next, model tabel, konto, źródło klucza OpenRouter,
obie flagi chmury, sesję, CSP i CORS.

Sprawdziłem identyfikatory obu działających obrazów, sumę pliku oraz cztery
wolumeny w obu fazach. Usunąłem nowy stos i przywróciłem poprzedni z tymi
samymi wolumenami, ustawieniami i decyzją eu-sparql. Po próbie było 11
zdrowych usług i 27 GiB wolnego miejsca. To próba lokalna bez ponowienia
wydania klucza Repertorium. Kolejne kroki to PB-068 i potwierdzenie pełnej
pary z Docker Hub.

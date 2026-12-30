# 54 · Weryfikacja wykonawców CPA

30 grudnia 2026 · PB-072 · [stan wejściowy](https://github.com/elconcept/patron-build/commit/afd437e88a7e404d89342fc987c2483f5951c201)

Na polecenie właściciela rozdzieliłem wybór wykonawcy od modelu odbioru
aplikacji. Zaktualizowałem [zasady](../../AGENTS.md), cztery role przeglądu,
procedurę zadania i [plan](../../backlog/docs/Plan-Compose-i-E2E.md).
Kamień m-8 dotyczy lokalnej pracy z CPA. Dostęp z Actions przez Tailscale
pozostaje zależny od PB-043. Zmiana AGENTS.md wymaga ponownego
uwzględnienia pliku w sumie receptury. Rejestr wyjątków pozostaje bez zmian.

Porównałem zapisany katalog OpenCode z działającym API i listą rejestracji
modeli w CPA. Katalog klienta był nieaktualny. W prywatnym katalogu
z ograniczonym dostępem sprawdziłem odtworzenie bajtów siedmiu plików
według SHA-256. Dane dostępowe i ustawienia hosta pozostają poza Git.

W próbie dwóch tur model miał wywołać wskazaną funkcję z jednym poprawnym
argumentem i zwrócić dokładnie kod otrzymany z funkcji. Hydrogen, Helium High,
Gemini 3.8 Flash i Grok 4.6 przeszły próbę. Devin SWE wywołał funkcję,
lecz odpowiedź nie spełniła warunku. Jedna trasa GLM zakończyła się HTTP 503.
To wyniki lokalne dla jednej próby, bez oceny całej rodziny modeli.

Próba delegacji przez OpenCode do Helium została zatrzymana przez filtr
Antigravity. Gemini 4 Hydrogen wykonał niezależny przegląd kryteriów.
W metrykach CPA potwierdziłem wykonanie przez Vertex. Do kolejnych prób
włączam kontrolę fizycznego modelu, wyniku narzędzia po przełączeniu
i ograniczeń danego klienta. Lokalnie `npm run verify` zaliczyło 215 testów
w bieżącym drzewie wraz z pracami nad PB-061 i PB-068 oraz HARDGATE.

PB-073 sprawdzi kolejność żądań w izolacji. PB-074 i PB-075 obejmą aktywne
ustawienia oraz synchronizację w klientach. Brak nowej publikacji i wdrożenia.

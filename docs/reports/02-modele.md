# 02 · Konfiguracja modeli

28 grudnia 2026 · PB-005–007, PB-016 · `1d2faac`, `2f5f629`, `a2fad56`, `5140f1c`

## Prace i problemy

Wybór pierwszego wpisu CSV mógł niejawnie przełączyć dostawcę czatu.
Po osobnej zgodzie dodano `PATRON_DEFAULT_MODEL`. Zachowano pierwszeństwo
ważnego wyboru użytkownika i niezależne domyślne modele tytułów i tabel.
Backend odczytuje cztery bazy z env, a uwierzytelniony profil przekazuje
frontendowi wyłącznie dane katalogu i model domyślny. Zmiana env wymaga
odtworzenia kontenera backendu. Używa się tego samego obrazu.

## Dowody i stan

`node --test tests/url.test.mjs tests/catalog.test.mjs tests/models.test.mjs`
obejmuje walidację, przypisania dostawców, brak konfiguracji i zgodność
modeli. Po zmianie domyślnego modelu lokalny Vitest z Pythonem wykonał
2375 testów backendu i 301 frontendu bez błędu. Backend pominął 4 testy
i miał 5 oznaczonych jako todo. Dodatkowy test React sprawdził odświeżenie
profilu i zapisany wybór.

Weryfikacja obejmowała dane syntetyczne. Dostępność modelu u operatora
i zgodność konkretnego proxy wymagają sprawdzenia w środowisku użytkowym.
Dalszym krokiem był test gotowej pary i żądań SDK.

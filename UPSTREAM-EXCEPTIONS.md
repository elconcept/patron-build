# Rejestr zatwierdzonych odstępstw

Lista zamknięta. Zakres obowiązuje w jednorazowej kopii używanej do
budowania obrazu. Każdy nowy cel, szersza ingerencja albo inny sposób
obchodzenia instrukcji wymaga odrębnej, jawnej zgody właściciela.
Instrukcje postępowania są w [AGENTS.md](AGENTS.md).

| ID | Zgoda użytkownika (UTC) | Co wolno | Granica |
|---|---|---|---|
| URL | 2026-12-28, zlecenie projektu | Odczytać w runtime z env bazy Anthropic, OpenAI, Gemini i OpenRouter, w tym wspólną bazę czatu i kredytów OpenRouter. | Wyłącznie baza URL. Zachowaj SDK, ścieżki, klucze, protokoły, obsługę narzędzi i upstreamowe wartości przy braku ustawień. |
| MODELS | 2026-12-28, zlecenie projektu i późniejsza zgoda na osobne PATRON_DEFAULT_MODEL dla czatu. 2026-12-29, zgoda na ukrycie automatycznie dodanego Bielika | Odczytać listę modeli z env w runtime i spójnie udostępnić ją selektorowi i backendowi. Wyłącznie dla czatu wolno ustawić osobny domyślny model przez PATRON_DEFAULT_MODEL. Bez automatycznego wyboru pierwszej pozycji i bez zmiany domyślnych modeli tytułów lub tabel. W ModelToggle.tsx przy liście wyłącznie chmurowej ukryj automatyczną pozycję Bielika wraz z pustą grupą. | Zachowaj klasyfikację dostawców, politykę egress, autoryzację, aliasy, obsługę Ollama, zasady wyboru modeli i cennik. Zgoda z 29 grudnia dotyczy tylko prezentacji. Zachowaj zapisane wybory, jawny model domyślny i listy mieszane. Bez konfiguracji obowiązuje upstream. |
| NODE | 2026-12-28, odpowiedź na błąd npm ci przy 8516526 | W dwóch etapach backendu zastąpić node:20-bookworm-slim przez node:22-bookworm-slim. Użytkownik dopuścił python3, make i g++ wyłącznie na czas instalacji, jeżeli okażą się konieczne. | Tylko backend. Sam Node 22 wystarczył dla obu npm ci, więc narzędzia nie są dodawane. Bez zmiany zależności ani lockfile. |
| WORKFLOWS | 2026-12-28, zgoda po potwierdzeniu błędu upstreamu | Wyłącznie dla importu w teście parytetu skopiować niezmieniony backend/src/lib/builtinWorkflows.ts do tymczasowego kontekstu i pod /backend/src/lib/builtinWorkflows.ts w etapie builder frontendu. | Potwierdzono TS2307 na czystym main 8516526. Test z 4588598 czyta poza kontekstem frontend/. Bez zmiany testów, tsconfig, Node 20 lub plików obrazu końcowego. |

Zgoda dotyczy celu i granic wpisu. Nie wolno samodzielnie rozszerzać
wpisów na poprawki błędów aplikacji. Jeśli upstream przejmie rozwiązanie,
zatrzymaj kolidującą transformację i zweryfikuj usunięcie zbędnego wyjątku.
Wycofanie zmiany polega na powrocie do ostatniej sprawdzonej pary digestów,
a następnie wycofaniu implementacji i wpisu w jednej recenzowanej zmianie.

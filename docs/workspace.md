# Warsztat agentów

## Przygotowanie

W Linuksie lub WSL z Git, Node 22.13+ i npm wykonaj z katalogu projektu
`git submodule update --init --checkout patron`, `npm ci --ignore-scripts`,
`npm run setup`, a potem `npm test`. Setup pobiera z GitHub dwie ustalone
rewizje, sprawdza ich HEAD i czystość, udostępnia skille w tym checkoutcie
i ustawia lokalny hook Git, o ile nie koliduje z wcześniejszym. Nie zmienia
konfiguracji domowej ani kodu Patron. Uruchom następną sesję agenta, aby
przeładować katalog. Instalacja nie jest potrzebna do uruchomienia obrazów.

| Klient | Punkt wejścia | Umiejętności | Rola przeglądowa |
|---|---|---|---|
| Codex | AGENTS.md | .agents/skills | .codex/agents/patron-review.toml |
| Claude Code | CLAUDE.md importuje AGENTS.md | .claude/skills | .claude/agents/patron-review.md |
| Antigravity | AGENTS.md | .agents/skills | .agents/agents/patron-review.md |
| OpenCode | AGENTS.md | .opencode/skills | .opencode/agents/patron-review.md |

Katalogi Claude i OpenCode wskazują na wspólne pliki. Własne procedury
`patron-task` i `patron-gate` działają również bez instalowania pakietów.
OpenCode udostępnia polecenie `/patron-task PB-001`. Rola opisuje zadanie
recenzenta. To klient egzekwuje uprawnienia. Przed delegowaniem potwierdź
model oraz dozwoloną pulę z AGENTS.md. Ogranicz widok do publicznych plików
zadania. Potwierdź, że wybrany klient wywołuje narzędzie z właściwymi
argumentami i zwraca dokładny wynik po jego otrzymaniu. Sprawdź również
fizyczny model w statystykach CPA i powtórz próbę po zmianie trasy.
OpenCode dziedziczy model klienta. Wybierz go jawnie przy zleceniu.
Dla wieloetapowych zadań użyj sprawdzonego wykonawcy i niezależnego
recenzenta. Zachowaj nazwane modele bezpłatne jako rezerwę.
Nie przekazuj żadnemu z nich konfiguracji hosta ani sekretów.

## Modele i MCP na stanowisku z EZCPA

1. W EZCPA zarządzaj kolejnością dostawców w Model Router. Wybierz
   [profile](models.md) w panelu Agents. Użyj Apply dla nowego klienta,
   Update dla skonfigurowanego. Opcja Use EZCPA Template zastępuje
   ustawienia klienta i może usunąć hooki i integracje.
2. Przy zmianie nazwy profilu wykonaj Update w kliencie, a w OpenCode
   dodatkowo `opencode reload`. Sprawdź `opencode models` i
   `opencode mcp list`. W wersji 2.7 wpisy MCP są pod `mcp.servers`.
   Sama zmiana kolejności celów danego aliasu odbywa się w CPA.
3. Uruchom nową sesję. Sprawdź wynik narzędzia oraz rzeczywistego
   dostawcę w Usage. Po aktualizacji sprawdź zachowanie integracji.
   Do wycofania użyj kopii sprzed zmiany oraz odpowiedniego profilu
   z EZCPA. Kopie zawierają dane uwierzytelniające i pozostają na hoście.

| Klient | Model lub sposób uruchomienia |
|---|---|
| Codex | `gpt-6.3-astra` przez CPA, subagenci `agent-work` HIGH |
| Claude Code | `claude-opus-5.6`, subagenci i Sonnet `agent-work`, Haiku `agent-fast`, Fable `agent-review` |
| OpenCode, Hermes, DeepSeek Harness, Pi | `agent-work`. OpenCode stosuje prefiks `cpa-gui/`, Pi `cliproxyapi/` |
| Antigravity CLI i Copilot CLI | `agent-work` przez integrację uruchomieniową EZCPA, która wczytuje dane połączenia |
| Grok Build | `patron/grok-4.7` |
| Gemini CLI | Oddzielna konfiguracja klienta. Adapter ACP w T3 może wymagać logowania Google |

T3 Code zarządza wspólnymi MCP dla sesji T3. Nie powielaj tych wpisów
w projekcie. Niezależne CLI mają odrębne katalogi MCP. EZCPA 0.3.163
udostępnia synchronizację MCP do OpenClaw. Sprawdzenie aktywnego profilu
i protokołu nie zastępuje testu sesji danego klienta.

## Weryfikacja etapów

Na karcie sprawdź konkretną zmianę oraz sytuację, która musi zostać odrzucona.
Grupuj powiązane karty w jeden raport i commit etapu. Pełna regresja przypada
na zakończenie kamienia milowego. Wydanie wymaga jednego pełnego E2E
na konkretnej parze digestów pobranej z Docker Hub przed promocją.
Nie łącz wyników różnych uruchomień w dowód odbioru.

## Backlog.md w terminalu

Na tym hoście działa globalne polecenie `backlog` w wersji 2.1.1.
W katalogu repozytorium wykonaj `backlog task flow --plain`,
`backlog milestone list --plain` albo `backlog doc view doc-002 --plain`.
Na innym hoście możesz zainstalować tę samą wersję poleceniem
`npm install --global --ignore-scripts backlog.md@2.1.1`. Skrypty npm
nadal korzystają z wersji przypiętej przez projekt.

## Wybór narzędzi, 28 grudnia 2026

[Backlog.md](https://github.com/MrLesk/Backlog.md) 2.1.1 przechowuje karty
i dokumenty w Git. CLI bez klucza modelu oblicza kolejność, kontroluje AC
oraz DoD i pozwala obejrzeć mały diff po jednej zmianie. Sprawdziliśmy też
[Task Master](https://github.com/eyaltoledano/claude-task-master), który
ma własną konfigurację modeli do generowania i rozwijania planów,
[Beads](https://github.com/gastownhall/beads) z wersjonowaną bazą Dolt oraz
[Spec Kit](https://github.com/github/spec-kit) z procesem specyfikacji i
generowania zadań. Przy jednej gałęzi wystarczają pliki z zależnościami
i lokalne CLI. Wyłączenie auto-commit i synchronizacji innych gałęzi
pozwala przejrzeć każdą kartę razem z jej zmianą.

- `npm run --silent backlog -- task flow --plain` pokazuje gotowe zadania.
- `npm run --silent backlog -- task PB-001 --plain` pokazuje zakres i DoD.
- `npm run --silent backlog -- milestone list --plain` pokazuje postęp.
- `npm run --silent backlog -- task ask PB-008 "Treść pytania"` zapisuje
  blokadę. Samo odnotowanie pytania nie zastępuje odpowiedzi właściciela.
- `npm run --silent backlog -- task create "Cel" -m m-0 -d "Pliki i zakres" --ac "Wynik" --dod "Test i dowód"`
  dodaje pracę. Nie edytuj stanu ręcznie.

Z [Superpowers 7.1.0](https://github.com/obra/superpowers/tree/v7.1.0/skills)
instalujemy 15 skilli, w tym TDD, diagnostykę, planowanie, przegląd i
weryfikację końcową. Z [oficjalnego katalogu Docker](https://github.com/docker/skills/tree/80c327c9d2303393b0604aa04a61bfe84bb0e739/skills)
wybraliśmy `docker-build-strategies` oraz `docker-compose-patterns`.
Stanowią wskazówki do przeglądu w ramach rejestru. Nie włączamy zdalnych
hooków ani automatycznego przepisywania Dockerfile. Jeden projektowy
pre-commit sprawdza nazwy plików w indeksie i białe znaki. Nie skanuje
treści pod kątem wszystkich możliwych sekretów i nie zastępuje kontroli CI.

Struktura wynika z dokumentacji [Codex](https://developers.openai.com/codex/skills/),
[jego ról](https://developers.openai.com/codex/subagents/),
[Claude Code](https://code.claude.com/docs/en/skills),
[Antigravity](https://antigravity.google/docs/skills/),
[agentów Antigravity](https://antigravity.google/docs/subagents/) i
[OpenCode](https://opencode.ai/docs/skills/). Wybór krótkich reguł,
procedur na żądanie i osobnego sprawdzenia deterministycznego wynika
z różnych sposobów ładowania instrukcji w tych klientach.
[Zalecenia GitHub](https://docs.github.com/en/actions/reference/security/secure-use)
i [Docker](https://docs.docker.com/build/building/secrets/) uzasadniają
przypięcie akcji do SHA i oddzielenie sekretów publikacji od budowania.

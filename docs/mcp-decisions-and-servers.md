# MCP w Patronie: licznik decyzji, blokady i dodanie serwera

Stan źródeł: oficjalny Patron `66055857db5316735c7e970daa75e24ed50a1104`. Dokument opisuje zachowanie kodu i nakładek klienta. Konkretne odczyty wdrożenia, tożsamość zainstalowanych artefaktów i ścieżki hosta należą do prywatnego audytu operatora.

## Co liczy „decyzji / 24 h”

To liczba zapisów audytowych bramki sprawdzającej **definicje serwerów i narzędzi MCP** w ruchomym oknie ostatnich 24 godzin. Endpoint `/api/security/mcp-status` wybiera z `audit_log` wyłącznie `event_type = mcp_security.gateway`, filtruje po `ts`, a następnie sumuje pola `payload.action`:

| Akcja | Znaczenie | W liczniku decyzji | W odznace „zablokowane” w pasku statusu |
| --- | --- | --- | --- |
| `audit` | Konektor dopuszczony z informacją audytową; także start konektora z uznanym zatwierdzeniem | Tak | Nie |
| `human_review` | Werdykt wymagający przeglądu konkretnej definicji i pochodzenia | Tak | Tak |
| `denied` | Odrzucenie przez bramkę; obecna ścieżka zatwierdzenia nie może go nadpisać | Tak | Tak |
| Czyste `allowed` | Brak zastrzeżeń wymagających takiego wpisu | Nie | Nie |

Formuły odznaki w pasku statusu to `decisions_total = audit + human_review + denied` i `blocked = human_review + denied`. Górny baner rozróżnia dodatkowo zwykłe oczekiwanie nowego, nieznanego konektora na pierwsze zatwierdzenie: od alarmowej liczby odejmuje `awaiting_operator_approval`. Gdy wszystkie wpisy należą do tej kategorii, wyświetla spokojniejszy komunikat o oczekiwaniu. Pozostałe `human_review` — np. dryf, niezgodność kontraktu albo zatwierdzenie innej definicji — pozostają w alarmie.

Podsumowanie nie jest liczbą wiadomości, tokenów, ataków, dokumentów ani aktualnie zablokowanych serwerów. Oddzielne zdarzenie `ring_policy.decision` opisuje uprawnienia przy wykonaniu pojedynczego wywołania narzędzia; ten typ nie wchodzi do powyższego licznika. Nie wchodzą też zdarzenia zabezpieczeń treści dokumentów.

Techniczne ograniczenie obecnego endpointu: odczyt nie jest stronicowany. Przy bardzo dużej liczbie zdarzeń podsumowanie może zostać ograniczone przez limit PostgREST (`PGRST_DB_MAX_ROWS`, domyślnie 1000 w tym przepisie).

Skan jest wykonywany przy pierwszym `getMcpTools()` w procesie, m.in. przy uruchomieniu czatu albo odczycie szczegółów zatwierdzenia konektora. Wynik jest buforowany w procesie. Ponowne uruchomienie backendu umożliwia kolejny skan tej samej konfiguracji i kolejny zapis. Panel odświeża status co 60 sekund. Zakres licznika obejmuje zapisane zdarzenia bramki w bazie wdrożenia, bez filtra konkretnego czatu czy użytkownika; odczyt statusu wymaga roli administratora.

Źródła: [endpoint podsumowania](https://github.com/matematicsolutions/patron/blob/66055857db5316735c7e970daa75e24ed50a1104/backend/src/routes/security.ts), [liczenie odznaki](https://github.com/matematicsolutions/patron/blob/66055857db5316735c7e970daa75e24ed50a1104/frontend/src/hooks/useMcpSecurityStatus.ts), [odróżnienie oczekiwania w banerze](https://github.com/matematicsolutions/patron/blob/66055857db5316735c7e970daa75e24ed50a1104/frontend/src/components/mcp-security-banner.tsx), [skan i rejestracja](https://github.com/matematicsolutions/patron/blob/66055857db5316735c7e970daa75e24ed50a1104/backend/src/lib/mcp/index.ts), [typy wpisów audytu](https://github.com/matematicsolutions/patron/blob/66055857db5316735c7e970daa75e24ed50a1104/backend/src/lib/mcp/audit-bridge.ts).

### Dlaczego historia może pokazywać blokady po zatwierdzeniu

Stare wpisy nie są usuwane po zatwierdzeniu; opuszczają licznik po upływie 24 godzin. Dodatkowo aktualny upstream zapisuje zatwierdzenie z panelu z oryginalną akcją `human_review` oraz `operator_approval.status = approved`. Sumowanie patrzy wyłącznie na `action`, więc taki wpis też zwiększa historyczny licznik blokad. Dopiero następny skan z zaakceptowanym zatwierdzeniem jest zapisywany jako `audit`. Nie wolno utożsamiać odznaki z bieżącą liczbą niedostępnych konektorów. To ograniczenie prezentacji wskazanej rewizji upstreamu.

Źródło: [`gatewayApprovalAuditArgs` i zapis zatwierdzenia](https://github.com/matematicsolutions/patron/blob/66055857db5316735c7e970daa75e24ed50a1104/backend/src/lib/mcp/gateway-approval.ts).

## Trwałość stanu MCP

Konfiguracja operatora i odciski definicji muszą przetrwać wymianę kontenera lub aktualizację aplikacji. Domyślny katalog runtime to `/home/patron/.patron` na Linuksie oraz `%USERPROFILE%\.patron` na Windows. Obejmuje `mcp-servers.operator.json` i `mcp-drift-baseline.json`.

W Dockerze należy zapewnić trwały mount całego katalogu stanu z prywatnie wybranej lokalizacji hosta. Sam mount katalogu dokumentów nie zachowuje automatycznie stanu MCP. Użytkownik procesu backendu potrzebuje dostępu do odczytu i zapisu; plik zawierający sekrety powinien być dostępny wyłącznie temu użytkownikowi. Mount katalogu obsługuje atomowe zapisy przez plik tymczasowy oraz kopię ostatniej poprawnej konfiguracji tworzoną przez upstream.

Po wymianie kontenera należy sprawdzić zachowanie konfiguracji, baseline i zatwierdzeń. Powtórne informacyjne ustalanie baseline może oznaczać, że poprzedni stan nie został zachowany. Dziennik audytu w bazie oraz te pliki stanu to odrębne mechanizmy; utrwalenie stanu nie wymaga automatycznego zatwierdzania konektorów ani zmiany detektora.

## Dodanie kolejnego MCP: natywny overlay konfiguracji

Patron już posiada mechanizm dokładnie odpowiadający hardgate: **zewnętrzną nakładkę konfiguracji operatora**, dołączaną do konfiguracji dostarczanej przez instalator lub obraz. Własny MCP należy dopisać do niej, a nie do `resources/backend/mcp-servers.json` ani plików wewnątrz obrazu.

| Element | Domyślna lokalizacja / sterowanie |
| --- | --- |
| Windows: własne MCP, przełączniki i zatwierdzenia | `%USERPROFILE%\.patron\mcp-servers.operator.json` |
| Docker: własne MCP, przełączniki i zatwierdzenia | `/home/patron/.patron/mcp-servers.operator.json` |
| Odciski definicji i pochodzenia | `mcp-drift-baseline.json` w tym samym katalogu |
| Nadpisanie ścieżki konfiguracji przez upstream | `PATRON_MCP_OPERATOR_CONFIG` |
| Nadpisanie ścieżki baseline przez upstream | `PATRON_MCP_BASELINE_PATH` |

Na Windows wystarczy domyślna lokalizacja profilu użytkownika. Import zmiennych z `PatronOverlay/overlay.env` określa jawna lista i prefiksy w runtime nakładki; obsługiwany prefiks MCP to `PATRON_MCP_`. Zmienna ustawiona wyłącznie w nieobsługiwanym miejscu nie zmieni konfiguracji procesu. W Dockerze domyślną ścieżkę wewnętrzną można zachować i zamontować do niej prywatnie wybrany katalog hosta, z uprawnieniami dla użytkownika backendu.

Nakładka jest **tablicą JSON**. Przy istniejącej konfiguracji dopisuje się wpis, zachowując pozostałe. Dla konektora dostarczonego przez instalator można zmienić wyłącznie `enabled` i `gatewayApproval`; jego komenda/adres nadal pochodzą z nowego upstreamu. Nowy konektor otrzymuje cały własny wpis i pozostaje Ring 2. Nadanie nazwy znanego konektora nie podnosi jego uprawnień. Nazwę własnego MCP warto dobrać jednoznacznie: zbyt bliskie podobieństwo do nazwy zaufanego konektora jest osobnym sygnałem typosquattingu.

Źródła: [natywne scalanie i zapis nakładki](https://github.com/matematicsolutions/patron/blob/66055857db5316735c7e970daa75e24ed50a1104/backend/src/lib/mcp/operator-overlay.ts), [polityka Ring 1 / Ring 2](https://github.com/matematicsolutions/patron/blob/66055857db5316735c7e970daa75e24ed50a1104/backend/src/lib/mcp/ring-policy.ts), [aktualny runtime Windows](../overlay/windows/engine.cjs).

### Wariant A: Streamable HTTP

Przykład nowego wpisu; adres jest przykładem do zastąpienia rzeczywistym endpointem dostępnym **z backendu**:

```json
[
  {
    "name": "homelab-document-search",
    "transport": "http",
    "url": "https://mcp.example.invalid/mcp",
    "enabled": true
  }
]
```

W aktualnym kodzie `http` tworzy `StreamableHTTPClientTransport`. Odpowiedź tego transportu może używać SSE, ale konfiguracja **nie obsługuje osobnego `transport: "sse"` ani klienta legacy HTTP+SSE**. Sam stary endpoint `/sse` nie jest zamiennikiem endpointu Streamable HTTP.

Sam upstream w podanej rewizji przekazuje jedynie URL. Nakładka kompilacji `mcp-http-auth` dodaje przekazywanie nagłówków do natywnego klienta SDK (`requestInit.headers`). Jej stan musi być `applied` albo `already-satisfied` w raporcie zgodności obrazu. Przykład prywatnej konfiguracji uwierzytelnionego serwera:

```json
[
  {
    "name": "homelab-document-search",
    "transport": "http",
    "url": "https://mcp.example.invalid/mcp",
    "headers": {"Authorization": "Bearer REPLACE_IN_PRIVATE_FILE"},
    "enabled": true
  }
]
```

Alternatywnie `"headerEnv": {"Authorization": "DOCUMENT_MCP_AUTHORIZATION"}` odczytuje z procesu backendu **całą wartość nagłówka**, np. `Bearer ...`. Zmienna musi istnieć w środowisku backendu; mapa `env` służy wyłącznie transportowi stdio. `headerEnv` ma pierwszeństwo przed `headers`, niezależnie od wielkości liter nazwy nagłówka. Brak lub pusta wartość zmiennej zatrzymuje połączenie przed wysłaniem żądania; JSON nie interpoluje `${NAZWA}`. Komunikaty o błędach połączenia nie wypisują wartości nagłówków.

W nakładce Windows plik prywatny `overlay.env` importuje dla MCP nazwy z prefiksem `PATRON_MCP_`, np. `PATRON_MCP_AUTHORIZATION`; w takim przypadku właśnie tę nazwę należy wskazać w `headerEnv`. Dowolna inna nazwa nie jest automatycznie importowana z tego pliku. Zasada dotyczy wczytywania pliku nakładki, a nie zmiennych już obecnych w środowisku procesu backendu.

Literalne sekrety zapisuje się wyłącznie w prywatnym pliku operatora dostępnym dla właściciela procesu (na Linuksie tryb `0600`). Uwierzytelnienie nie zatwierdza konektora: bramka nadal skanuje pobrane definicje, wymaga właściwego hash/origin dla `human_review` i sprawdza Ring 2 przy wywołaniu. Mechanizm nie dodaje obsługi OAuth.

Źródła: [`connectAndDiscover`](https://github.com/matematicsolutions/patron/blob/66055857db5316735c7e970daa75e24ed50a1104/backend/src/lib/mcp/index.ts), [oficjalne transporty MCP](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports).

Implementacja nakładki i jej test rzeczywistego SDK: [patch](../patches/mcp-http-auth.patch), [test HTTP](../patches/mcp/http-auth.test.ts).

### Wariant B: lokalny proces stdio

```json
[
  {
    "name": "homelab-archive-tools",
    "transport": "stdio",
    "command": "node",
    "args": ["/home/patron/.patron/connectors/archive-tools/dist/index.js"],
    "env": {
      "MCP_API_TOKEN": "REPLACE_IN_PRIVATE_FILE"
    },
    "enabled": true
  }
]
```

To przykład dla Linuksa; na Windows `args` powinny zawierać rzeczywistą trwałą ścieżkę, np. `C:\\PatronMcp\\archive-tools\\dist\\index.js`. Konektor i zależności muszą znajdować się poza katalogiem wymienianym przez instalator. W Dockerze proces uruchamia się **wewnątrz kontenera backendu**; program i zależności trzeba udostępnić pod wskazaną ścieżką za pomocą właściwego trwałego mounta. Node jest runtime backendu. Inne runtime muszą być faktycznie dostępne w kontenerze lub zapewnione przez odtwarzalny adapter. Plik znajdujący się wyłącznie na hoście poza mountem nie będzie widoczny.

`env` jest prywatną mapą wartości przekazywanych procesowi. W tym czytniku nie ma interpolacji `${NAZWA_ZMIENNEJ}` z JSON. Sekret trzeba dostarczyć przez obsługiwaną konfigurację konektora lub jego własny launcher. Backend nie przekazuje automatycznie wszystkich swoich sekretów procesowi MCP. Pod Electronem komenda `node` jest zastępowana właściwym runtime Electrona w trybie Node.

### Uruchomienie i zatwierdzenie nowego serwera

1. Uruchomić serwer Streamable HTTP albo zapewnić trwały, wykonywalny program stdio i jego zależności. Sprawdzić osiągalność z backendu.
2. Dopisać wpis do istniejącej tablicy `mcp-servers.operator.json`, zachowując inne wpisy i zatwierdzenia.
3. Zrestartować backend Dockera lub aplikację Windows. Konfiguracja i odkryta lista narzędzi są buforowane w procesie; sam zapis pliku nie przeładowuje aktywnej sesji.
4. Otworzyć **Konto → Konektory** (`/account/connectors`). Nowy, nieznany serwer Ring 2 zwykle otrzyma `human_review` i status oczekiwania.
5. Operator używa **„Przejrzyj i zatwierdź”**, czyta zastrzeżenia i zatwierdza konkretną definicję oraz jej pochodzenie. Aplikacja zapisuje bieżące hashe w `gatewayApproval`, a decyzję w audycie.
6. Ponownie uruchomić backend/aplikację. Zgodne zatwierdzenie pozwala zarejestrować narzędzia i dopuszcza ich wykonanie w Ring 2. Nie jest potrzebne dopisywanie ogólnego `operatorApproved: true`.
7. Sprawdzić faktyczne wykonanie potrzebnego narzędzia, a nie tylko pozycję w pickerze. Nazwy funkcji udostępnianych modelowi mają postać `nazwa-serwera__nazwa-narzędzia`.

Aktualizacja definicji narzędzi, schematu albo pochodzenia może unieważnić dotychczasowe zatwierdzenie. Nie należy z góry generować hasha ani automatycznie zatwierdzać każdego przyszłego serwera. `denied` nie ma ścieżki zatwierdzenia w tym mechanizmie.

Panel nie ma ogólnego formularza „dodaj dowolny MCP”. Pokazuje wpisy z konfiguracji, przełączniki zaufanego zestawu oraz przegląd/akceptację nowych konektorów. Siedem serwerów bundlowanych przez obecny przepis Docker to SAOS, NSA, ISAP, KRS, EU SPARQL, EU Compliance i Eureka; własny MCP nie wymaga dołączenia go do tego bundla ani zmiany listy zaufanych nazw.

Źródła: [API konektorów](https://github.com/matematicsolutions/patron/blob/66055857db5316735c7e970daa75e24ed50a1104/backend/src/routes/connectors.ts), [panel](https://github.com/matematicsolutions/patron/blob/66055857db5316735c7e970daa75e24ed50a1104/frontend/src/app/%28pages%29/account/connectors/page.tsx), [reguły zatwierdzania](https://github.com/matematicsolutions/patron/blob/66055857db5316735c7e970daa75e24ed50a1104/backend/src/lib/mcp-security/operator-approval.ts), [bundler siedmiu konektorów](https://github.com/matematicsolutions/patron/blob/66055857db5316735c7e970daa75e24ed50a1104/scripts/bundle-mcp.cjs).

## Ograniczenie panelu dotyczące zaufanych konektorów Ring 1

Aktualny `getConnectorList()` pomija pole stanu bramki dla Ring 1. Przycisk przeglądu jest renderowany tylko przy `gateway = awaiting_operator_approval`. W rezultacie zaufany, bundlowany konektor może być wstrzymany przez bramkę, lecz jego karta nie pokazuje ścieżki przeglądu, którą mają nowe konektory Ring 2.

Diagnostyczny, chroniony endpoint `GET /connectors/:name/gateway` zwraca bieżące zastrzeżenia i odciski po skanie. Istnieje też osobne API zatwierdzenia `POST /connectors/:name/gateway-approval`, wymagające `hash` i `origin` z bieżącego skanu oraz administratora. Natywna ścieżka pozwala obsłużyć świadomą decyzję bez osłabiania globalnej polityki; ewentualną poprawkę widoczności Ring 1 trzeba rozpatrzyć oddzielnie z zachowaniem hardgate.

Źródła: [`toInfo` w liście konektorów](https://github.com/matematicsolutions/patron/blob/66055857db5316735c7e970daa75e24ed50a1104/backend/src/lib/mcp/connectors.ts), [API](https://github.com/matematicsolutions/patron/blob/66055857db5316735c7e970daa75e24ed50a1104/backend/src/routes/connectors.ts).

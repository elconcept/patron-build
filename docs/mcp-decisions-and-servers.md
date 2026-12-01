# MCP w Patronie: licznik decyzji, blokady i dodanie serwera

Stan źródeł: oficjalny Patron `66055857db5316735c7e970daa75e24ed50a1104`. Odczyt wdrożenia Docker: **29 listopada 2026, 04:33:58 Europe/Warsaw** (03:33:58 UTC), przed konsolidacją katalogów. Badanie było tylko do odczytu: nie dodano konektora, nie zmieniono polityki i nie zatwierdzono istniejącej blokady.

## Co liczy „decyzji / 24 h”

To liczba zapisów audytowych bramki sprawdzającej **definicje serwerów i narzędzi MCP** w ruchomym oknie ostatnich 24 godzin. Endpoint `/api/security/mcp-status` wybiera z `audit_log` wyłącznie `event_type = mcp_security.gateway`, filtruje po `ts`, a następnie sumuje pola `payload.action`:

| Akcja | Znaczenie | W liczniku decyzji | W odznace „zablokowane” w pasku statusu |
| --- | --- | --- | --- |
| `audit` | Konektor dopuszczony z informacją audytową; także start konektora z uznanym zatwierdzeniem | Tak | Nie |
| `human_review` | Werdykt wymagający przeglądu konkretnej definicji i pochodzenia | Tak | Tak |
| `denied` | Odrzucenie przez bramkę; obecna ścieżka zatwierdzenia nie może go nadpisać | Tak | Tak |
| Czyste `allowed` | Brak zastrzeżeń wymagających takiego wpisu | Nie | Nie |

Formuły odznaki w pasku statusu to `decisions_total = audit + human_review + denied` i `blocked = human_review + denied`. Górny baner rozróżnia dodatkowo zwykłe oczekiwanie nowego, nieznanego konektora na pierwsze zatwierdzenie: od alarmowej liczby odejmuje `awaiting_operator_approval`. Gdy wszystkie wpisy należą do tej kategorii, wyświetla spokojniejszy komunikat o oczekiwaniu. Pozostałe `human_review` — np. dryf, niezgodność kontraktu albo zatwierdzenie innej definicji — pozostają w alarmie. W badanym przypadku wszystkie trzy wpisy `eu-sparql` dotyczą niezgodności kontraktu, więc zarówno odznaka, jak i alarmowy baner uwzględniają trzy blokady.

Podsumowanie nie jest liczbą wiadomości, tokenów, ataków, dokumentów ani aktualnie zablokowanych serwerów. Oddzielne zdarzenie `ring_policy.decision` opisuje uprawnienia przy wykonaniu pojedynczego wywołania narzędzia; ten typ nie wchodzi do powyższego licznika. Nie wchodzą też zdarzenia zabezpieczeń treści dokumentów.

Techniczne ograniczenie obecnego endpointu: odczyt nie jest stronicowany. Przy bardzo dużej liczbie zdarzeń podsumowanie może zostać ograniczone przez limit PostgREST (`PGRST_DB_MAX_ROWS`, domyślnie 1000 w tym przepisie). Nie wpływa to na odnotowany tutaj odczyt 21 wpisów.

Skan jest wykonywany przy pierwszym `getMcpTools()` w procesie, m.in. przy uruchomieniu czatu albo odczycie szczegółów zatwierdzenia konektora. Wynik jest buforowany w procesie. Ponowne uruchomienie backendu umożliwia kolejny skan tej samej konfiguracji i kolejny zapis. Panel odświeża status co 60 sekund. Zakres licznika obejmuje zapisane zdarzenia bramki w bazie wdrożenia, bez filtra konkretnego czatu czy użytkownika; odczyt statusu wymaga roli administratora.

Źródła: [endpoint podsumowania](https://github.com/matematicsolutions/patron/blob/66055857db5316735c7e970daa75e24ed50a1104/backend/src/routes/security.ts), [liczenie odznaki](https://github.com/matematicsolutions/patron/blob/66055857db5316735c7e970daa75e24ed50a1104/frontend/src/hooks/useMcpSecurityStatus.ts), [odróżnienie oczekiwania w banerze](https://github.com/matematicsolutions/patron/blob/66055857db5316735c7e970daa75e24ed50a1104/frontend/src/components/mcp-security-banner.tsx), [skan i rejestracja](https://github.com/matematicsolutions/patron/blob/66055857db5316735c7e970daa75e24ed50a1104/backend/src/lib/mcp/index.ts), [typy wpisów audytu](https://github.com/matematicsolutions/patron/blob/66055857db5316735c7e970daa75e24ed50a1104/backend/src/lib/mcp/audit-bridge.ts).

### Dlaczego historia może pokazywać blokady po zatwierdzeniu

Stare wpisy nie są usuwane po zatwierdzeniu; opuszczają licznik po upływie 24 godzin. Dodatkowo aktualny upstream zapisuje zatwierdzenie z panelu z oryginalną akcją `human_review` oraz `operator_approval.status = approved`. Sumowanie patrzy wyłącznie na `action`, więc taki wpis też zwiększa historyczny licznik blokad. Dopiero następny skan z zaakceptowanym zatwierdzeniem jest zapisywany jako `audit`. Nie wolno utożsamiać odznaki z bieżącą liczbą niedostępnych konektorów. To ograniczenie prezentacji upstreamu; w tym badaniu nie zmieniano go.

Źródło: [`gatewayApprovalAuditArgs` i zapis zatwierdzenia](https://github.com/matematicsolutions/patron/blob/66055857db5316735c7e970daa75e24ed50a1104/backend/src/lib/mcp/gateway-approval.ts).

## Skąd wzięło się konkretne „21 decyzji, 3 zablokowane”

Bezpośredni odczyt metadanych istniejącego audytu zwrócił **18 `audit`, 3 `human_review`, 0 `denied`**. Były to trzy grupy skanów po siedem konektorów:

| Czas w Europe/Warsaw | Zwykłe informacje `audit` | `human_review` |
| --- | --- | --- |
| 28.11.2026, 05:39:26 | 6 pierwszych ustaleń baseline | 1: `eu-sparql` |
| 29.11.2026, 02:56:40 | 6 pierwszych ustaleń baseline | 1: `eu-sparql` |
| 29.11.2026, 04:12:42 | 6 pierwszych ustaleń baseline | 1: `eu-sparql` |

Sześć dopuszczonych konektorów to `saos`, `nsa`, `isap`, `krs`, `eu-compliance` i `eureka`. Każdy wpis miał informacyjną wagę `low` i komunikat o pierwszym ustaleniu odcisku definicji. Trzy blokady dotyczą **tego samego serwera `eu-sparql`**, powtórzonego w trzech skanach, z brakiem zatwierdzenia. Nie są trzema niezależnymi atakami ani odrzuceniami zapytań użytkownika.

### Dokładna przyczyna `eu-sparql`

Detektor `tool-poisoning`, waga `medium`, zakwestionował narzędzie `search_gdprhub`: opis wymienia `license`, którego nie ma w `inputSchema`. Wynik ryzyka wynosił 5.

Porównanie z **faktycznie zainstalowanym kodem** wykazało, że opis mówi o licencji wyniku: „pole license w kazdej citation”. Wejściowe parametry to `query` i `limit`; `license` należy do cytowania w **odpowiedzi**. Heurystyka wyszukuje wzorzec `pole X` i traktuje go jako deklarację wejścia. W tym konkretnym przypadku jest to fałszywy alarm pomiędzy opisem wyjścia a schematem wejścia. Samo słowo `tool-poisoning` jest nazwą detektora i nie dowodzi próby ataku.

Bramka podejmuje decyzję na poziomie serwera, dlatego wstrzymuje **cały `eu-sparql`**, a nie tylko `search_gdprhub`. Podczas badania nie zatwierdzano konektora ani nie osłabiano detektora.

Tożsamość odczytanego artefaktu, potwierdzona ponownie **29.11.2026, 04:47:23 Europe/Warsaw**:

- plik: `/app/mcp-bundled/eu-sparql/dist/index.js`;
- wersja pakietu: `1.2.1`, wielkość pliku: 22 302 bajty;
- SHA-256: `d3812a29113a64fee6b26b95fedea3cc5d536de74a1ae0afc91c1779aa58a5b4`;
- wersja Patrona: `66055857db5316735c7e970daa75e24ed50a1104`, para obrazów `sha-b54fdaff40dcf0a9cc46`.

Dokładny commit osobnego repozytorium konektora nie był dostępny w zachowanym manifeście pary. Identyfikatorem badanego kodu jest powyższy digest zainstalowanego pliku; nie utożsamiamy aktualnego HEAD konektora z rewizją używaną przez build. [Publiczna definicja `search_gdprhub` na ruchomej gałęzi main](https://github.com/matematicsolutions/mcp-eu-sparql/blob/main/src/index.ts), odczytana tego dnia, potwierdziła tę samą treść opisu i pola wejściowe, ale pozostaje odnośnikiem referencyjnym. [Heurystyka pól wejścia](https://github.com/matematicsolutions/patron/blob/66055857db5316735c7e970daa75e24ed50a1104/backend/src/lib/mcp-security/detectors/tool-poisoning.ts) jest przypięta do dokładnego commita Patrona.

### Dlaczego baseline był ponownie „pierwszy”

W odczytanym kontenerze jedynymi mountami backendu były katalog danych aplikacji i cache modelu. Natywny stan MCP znajdował się w **niezamontowanym** `/home/patron/.patron`:

- `mcp-drift-baseline.json` istniał i zawierał sześć dopuszczonych konektorów;
- `mcp-servers.operator.json` nie istniał;
- wymiana kontenera nie zachowywała tego katalogu.

To wyjaśnia powtarzane informacyjne ustalanie baseline po odtworzeniu kontenera. Konsolidacja wdrożenia powinna zachować cały katalog stanu MCP jako trwały katalog aplikacji. Nie wymaga to zmiany backendu ani automatycznego zatwierdzania czegokolwiek. Stan operatora i odciski definicji są odrębne od dziennika audytu w Supabase.

**Wynik konsolidacji:** cały ten katalog jest już trwałym mountem z `/volume2/docker/patrom-stack/patron/mcp-state`. Po rzeczywistej wymianie backendu potwierdzono identyczne bajty baseline, właściciela UID/GID 1100 i tryb 0600. Nie dopisano pliku operatora ani nie zatwierdzono `eu-sparql`.

## Dodanie kolejnego MCP: natywny overlay konfiguracji

Patron już posiada mechanizm dokładnie odpowiadający hardgate: **zewnętrzną nakładkę konfiguracji operatora**, dołączaną do konfiguracji dostarczanej przez instalator lub obraz. Własny MCP należy dopisać do niej, a nie do `resources/backend/mcp-servers.json` ani plików wewnątrz obrazu.

| Element | Domyślna lokalizacja / sterowanie |
| --- | --- |
| Windows: własne MCP, przełączniki i zatwierdzenia | `%USERPROFILE%\.patron\mcp-servers.operator.json` |
| DS1821+: plik do edycji na hoście | `/volume2/docker/patrom-stack/patron/mcp-state/mcp-servers.operator.json` |
| Docker: własne MCP, przełączniki i zatwierdzenia | `/home/patron/.patron/mcp-servers.operator.json` |
| Odciski definicji i pochodzenia | `mcp-drift-baseline.json` w tym samym katalogu |
| Nadpisanie ścieżki konfiguracji przez upstream | `PATRON_MCP_OPERATOR_CONFIG` |
| Nadpisanie ścieżki baseline przez upstream | `PATRON_MCP_BASELINE_PATH` |

Na Windows wystarczy domyślna lokalizacja profilu użytkownika. Obecny prywatny plik `PatronOverlay/overlay.env` ma własną listę dozwolonych zmiennych dostawców/OCR i nie przekazuje automatycznie powyższych zmiennych MCP; dopisanie ich wyłącznie tam nie zmieni ścieżek. Dla Dockera ścieżka wewnętrzna pozostaje domyślna, a wdrożony Compose już montuje cały katalog z katalogu stacka. Zachowaj odczyt konfiguracji i zapis w katalogu dla użytkownika backendu UID 1100. Trwały mount katalogu obsługuje atomowe zapisy przez plik tymczasowy i wbudowaną kopię ostatniej poprawnej konfiguracji tworzoną przez sam upstream.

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

To przykład dla Linuksa; na Windows `args` powinny zawierać rzeczywistą trwałą ścieżkę, np. `C:\\PatronMcp\\archive-tools\\dist\\index.js`. Konektor i zależności muszą znajdować się poza katalogiem wymienianym przez instalator. W Dockerze proces uruchamia się **wewnątrz kontenera backendu**. Dla powyższego przykładu umieść program i jego zależności na NAS pod `/volume2/docker/patrom-stack/patron/mcp-state/connectors/archive-tools/`; istniejący mount udostępni je we wskazanej ścieżce kontenera. Node jest już runtime backendu, więc taki konektor Node nie wymaga edycji generowanego Compose. Inne runtime muszą być faktycznie dostępne w kontenerze lub zapewnione przez osobny odtwarzalny adapter. Plik znajdujący się wyłącznie na hoście poza mountem nie będzie widoczny.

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

## Ograniczenie panelu dotyczące obecnego `eu-sparql`

Aktualny `getConnectorList()` pomija pole stanu bramki dla Ring 1. Przycisk przeglądu jest renderowany tylko przy `gateway = awaiting_operator_approval`. W rezultacie zaufany, bundlowany `eu-sparql` może być wstrzymany przez bramkę, lecz jego karta nie pokazuje ścieżki przeglądu, którą mają nowe konektory Ring 2.

Diagnostyczny, chroniony endpoint `GET /connectors/eu-sparql/gateway` zwraca bieżące zastrzeżenia i odciski po skanie. Istnieje też osobne API zatwierdzenia `POST /connectors/:name/gateway-approval`, wymagające `hash` i `origin` z bieżącego skanu oraz administratora. W tym badaniu nie wywoływano API zatwierdzenia. Natywna ścieżka pozwala obsłużyć świadomą decyzję bez osłabiania globalnej polityki; ewentualną poprawkę widoczności Ring 1 trzeba rozpatrzyć oddzielnie z zachowaniem hardgate.

Źródła: [`toInfo` w liście konektorów](https://github.com/matematicsolutions/patron/blob/66055857db5316735c7e970daa75e24ed50a1104/backend/src/lib/mcp/connectors.ts), [API](https://github.com/matematicsolutions/patron/blob/66055857db5316735c7e970daa75e24ed50a1104/backend/src/routes/connectors.ts).

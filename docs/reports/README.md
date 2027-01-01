# Raporty z etapów

Każdy wpis opisuje stan na koniec danego etapu. Zacznij od najnowszego
raportu i sprawdź [plan](../../backlog/docs/Plan-budowy-i-wydawania.md),
[karty](../../backlog/tasks) i [zakres zgód](../../UPSTREAM-EXCEPTIONS.md).
Daty są podane w UTC. Raporty 00–04 odtworzono 29 grudnia z historii Git,
kart i wyników testów. Ich kolejność odpowiada zakresom planu, które częściowo
realizowano równolegle. Począwszy od 05 raport wchodzi do commita etapu.

| Etap | Zakończenie | Zakres |
|---|---|---|
| [00](00-workspace.md) | 2026-12-28 | Środowisko, narzędzia i plan |
| [01](01-granice.md) | 2026-12-28 | PB-001–004. Źródła i granice zmian |
| [02](02-modele.md) | 2026-12-28 | PB-005–007, PB-016. URL, lista i domyślny model czatu |
| [03](03-obrazy.md) | 2026-12-28 | PB-008–011. Błędy oryginału, budowa, testy i runtime |
| [04](04-publikacja.md) | 2026-12-29 | PB-012–014. Workflow i przegląd publikacji |
| [05](05-adaptery.md) | 2026-12-29 | PB-017. Nagłówki autoryzacji i odmowa przy błędach |
| [06](06-manifest.md) | 2026-12-29 | PB-018. Weryfikacja pary, manifest i blokada w Actions |
| [07](07-strumienie.md) | 2026-12-29 | PB-019. Strumienie czatu i próba podmiany nagłówka |
| [08](08-wydanie-dev.md) | 2026-12-29 | PB-015. Wydanie dev, oba digesty i dowód pominięcia budowy |
| [09](09-minio.md) | 2026-12-29 | PB-020. Zapis, odczyt i podpisany link z rzeczywistym MinIO |
| [10](10-supabase.md) | 2026-12-29 | PB-021. Testy Auth, profili i blokady schematu Supabase |
| [11](11-pierwsza-wiadomosc.md) | 2026-12-29 | PB-022. Pierwsza wiadomość przed odczytem profilu i po nim |
| [12](12-chmura.md) | 2026-12-29 | PB-024. CLIProxyAPI, dwie flagi chmury i 18 prób czatu przez HTTP |
| [13](13-menu-chmurowe.md) | 2026-12-29 | PB-025. Chmurowa lista bez automatycznego Bielika i testy zgodności wyboru |
| [14](14-wydanie-chmurowe.md) | 2026-12-29 | PB-026. Para z chmurowym menu, logi publikacji i potwierdzona zgodność digestów |
| [15](15-harmonogram.md) | 2026-12-29 | PB-023. Automatyczna synchronizacja, zgodność ośmiu SHA i obu digestów |
| [16](16-plan.md) | 2026-12-29 | PB-027. CLI na hoście, plan Compose i E2E oraz rejestr zgód |
| [17](17-obraz.md) | 2026-12-29 | PB-028. Wykonanie embeddera, indeksu i kontrola dostępności OCR |
| [18](18-katalog.md) | 2026-12-29 | PB-029. Funkcje dostępne w trybie serwerowym |
| [19](19-openrouter.md) | 2026-12-29 | PB-038. Rzeczywista odpowiedź openrouter/free i aktualizacja planu |
| [20](20-schemat.md) | 2026-12-29 | Instalacja schematu Supabase |
| [21](21-konfiguracja.md) | 2026-12-29 | Prywatna konfiguracja stosu |
| [22](22-model-e5.md) | 2026-12-29 | Embedder E5 w obrazie backendu |
| [23](23-zgody-mcp.md) | 2026-12-29 | Kontrola automatycznych zgód na konektory |
| [24](24-ocr.md) | 2026-12-29 | Azure OCR i Tesseract w obrazie |
| [25](25-docker-hub.md) | 2026-12-29 | Pomiar OCR i E5 w opublikowanych obrazach |
| [26](26-dysk.md) | 2026-12-29 | PB-052. Kontrola dysku i selektywne czyszczenie BuildKit |
| [27](27-indeks-postgresql.md) | 2026-12-29 | PB-050. PostgreSQL, wektory i wyszukiwanie po restarcie |
| [28](28-compose.md) | 2026-12-29 | PB-032. Samodzielne usługi, świeża baza i prywatny bucket |
| [29](29-router-e2e.md) | 2026-12-29 | PB-053. Bezpośrednie żądania do openrouter/free |
| [30](30-konta.md) | 2026-12-29 | PB-033. Supabase Studio, Operator, sesje i cztery klucze |
| [31](31-brama-www.md) | 2026-12-29 | PB-054 i PB-035. Wspólny adres dla Auth i API, oczekiwanie na Repertorium |
| [32](32-sesja-sprawa.md) | 2026-12-29 | PB-036. Chromium, logowanie i zgodność nowej sprawy z API |
| [33](33-skan-i-wektor.md) | 2026-12-29 | PB-037 · PDF bez tekstu, OCR Azure i wyszukanie parafrazy po restarcie |
| [34](34-czat-i-akta.md) | 2026-12-29 | PB-039 · OpenRouter, czat ogólny i zweryfikowany cytat z akt |
| [35](35-docx.md) | 2026-12-29 | PB-042 · Generowanie, rewizja DOCX i akceptacja w Patronie |
| [36](36-skille.md) | 2026-12-29 | PB-055 · Recenzent, adwokat i redakcja w jednym wywołaniu |
| [37](37-tabele.md) | 2026-12-29 | PB-056 · Dwie umowy najmu, osiem wartości oraz tabela na skanie |
| [38](38-workflow.md) | 2026-12-29 | PB-057 · Cztery instrukcje asystenta z obrazu i cztery wywołania w czacie |
| [39](39-modele.md) | 2026-12-29 | PB-044 · Modele do akt, publiczne wyniki i kolejność pul |
| [40](40-plan-odbioru.md) | 2026-12-29 | PB-040, PB-043, PB-059–063 · Osobne kryteria odbioru z Hub |
| [41](41-szablony.md) | 2026-12-29 | PB-058 · 11 tabel z interfejsu, 166 kolumn i kontrola limitu |
| [42](42-orzeczenie.md) | 2026-12-29 | PB-041 · Cytat z wyroku SN i odwzorowanie prób smoke:surfaces |
| [43](43-receptura-compose.md) | 2026-12-29 | PB-059 · Ochrona Compose i skryptów runtime w Actions |
| [44](44-https.md) | 2026-12-29 | PB-060 · HTTPS w Chromium na lokalnej bramie i sprzątanie po budowie |
| [45](45-sondy-compose.md) | 2026-12-29 | Sondy backendu i bramy po pełnym oknie limitu, osobne 429 Repertorium |
| [46](46-plan-odbioru.md) | 2026-12-29 | Podział prac nad odbiorem, dowodem i izolacją w Backlog.md |
| [47](47-szesc-odczytow.md) | 2026-12-29 | Sześć udanych zapytań MCP na danych publicznych |
| [48](48-polaczenia-konfiguratora.md) | 2026-12-29 | Odczyt po restarcie i potwierdzenie jednokrotnego zapisu |
| [49](49-eu-sparql.md) | 2026-12-29 | Zatwierdzenie eu-sparql, audyt Operatora i siedem poprawnych odpowiedzi MCP |
| [50](50-dowod-e2e.md) | 2026-12-29 | Tożsamość pary i wymagane kroki odbioru |
| [51](51-kontrola-osmiu-mcp.md) | 2026-12-29 | Osiem wymaganych odpowiedzi MCP i odrzucenie wyniku 7/8 |
| [52](52-uprawnienia-wejsc.md) | 2026-12-30 | Inicjalizacja PostgreSQL przy prywatnej masce plików |
| [53](53-izolacja-odbioru.md) | 2026-12-30 | Dwie fazy na nowej bazie, kontrole obrazów i sprzątanie |
| [54](54-wykonawcy-cpa.md) | 2026-12-30 | PB-072 · wykonawca Vertex i rozdzielenie prób modeli |
| [55](55-workspace-i-odbior.md) | 2026-12-30 | Przeniesienie projektu, miejsce na dysku i zasady odbioru |
| [56](56-routing-cpa.md) | 2026-12-30 | Profile agentów i sześć tras aplikacji w CPA |
| [57](57-integracje-ezcpa.md) | 2026-12-30 | Integracje EZCPA oraz kontrola MCP i hooków |
| [58](58-portainer.md) | 2027-01-01 | PB-079 i PB-080 · Start od zera w GitHub Actions, pełny Supabase i MinIO |
| [59](59-runtime-and-e2e.md) | 2027-01-01 | PB-080–083 · STATUS-AUTH, MINIO-DOWNLOAD-PROXY, Repertorium, `.env.example` i 9-VM E2E (8/9 PASS) |
| [60](60-release-latest.md) | 2027-01-01 | PB-082–083 · Rozróżnienie awarii zewnętrznych MCP, 9/9 PASS i promocja `:latest` + `compose.yaml` |
| [61](61-bind-mounts-models-toml-vlan-audit.md) | 2027-01-01 | PB-084–085 · Port VLAN, bind mounty `PATRON_DATA_DIR`, `models.toml`, bezsekretowe `:latest` (9/9 PASS) i audyt Docker Hub |
| [62](62-port-28471-ui-overrides-backlog.md) | 2027-01-01 | PB-086 · Port `28471`, porządek w Backlog.md, `UI-I18N-PL`, `HIDE-MCP-WARNING-BANNER`, `CLOUD-CONSENT-UI` i `:latest` (9/9 PASS) |
| [63](63-public-patron-server-signup-and-gemini-e2e.md) | 2027-01-01 | PB-085 · Publiczne `concept5400/patron-server` (`patron` prywatne), `/signup` bez SMTP, E2E na Gemini AI Studio i `:latest` (9/9 PASS) |

## Jak sprawdzić historię

W pełnym klonie użyj `git log --oneline -- docs/reports` i
`git show <commit>`. Dla wcześniejszych etapów identyfikatory źródłowych
commitów podano w raportach. Porównuj stan submodułu i ośmiu SHA z tego
samego commita. Przy zmianie receptury porównaj również zawartość plików
objętych sumą w [instrukcji wydawania](../publishing.md).

Kolejne raporty powinny wymieniać zadania, zmiany, potwierdzone problemy
i ich rozwiązania, polecenia i wyniki, ograniczenia oraz następny krok.
W przypadku CI podaj adres przebiegu, przy publikacji oba digesty.
Nie kopiuj wartości konfiguracji, danych operatora ani surowych logów.

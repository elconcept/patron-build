# Gemini jako embedder Patrona — analiza wpływu, bez wdrożenia

**Data:** 2026-11-29, Europe/Warsaw.  
**Status:** propozycja do zatwierdzenia. **Nie wdrożono embeddera Gemini, nie zmieniono modelu ani wymiaru działających indeksów, nie wykonano wywołań embedding API i nie wysłano dokumentów.**

Analiza obejmuje Patron upstream `66055857db5316735c7e970daa75e24ed50a1104`, istniejące receptury `patron-build` z punktu wyjścia `89defb4b9e8ad6e01fad6cc8898f6f2157d2f710` oraz publiczny kod OmniRoute `release/v3.8.55`. Lokalny checkout Patrona zawiera już zatwierdzone nakładki OCR/providerów/retrievalu; poniżej rozróżniono te nakładki od niezmienionego rdzenia upstream. Źródła Google odczytano przez Firecrawl. Jedyny wykonany eksperyment był lokalnym, całkowicie syntetycznym testem `sqlite-vec` w bazie `:memory:`.

## Wniosek i rekomendacja

**Tekstowy embedder Gemini da się dodać jako odtwarzalną nakładkę bez utrzymywania forka Patrona. Nie wystarczy zmiana nazwy modelu w konfiguracji.** Potrzebny jest niewielki adapter istniejącego kontraktu `embed(texts, kind)`, jawny wybór przestrzeni wektorowej, kontrolowane przeindeksowanie i wspólna decyzja o aktywacji adaptera oraz konfiguracji. Te elementy muszą być weryfikowane razem przy aktualizacji.

Rekomenduję do ewentualnego pierwszego, osobno zatwierdzonego etapu **`gemini-embedding-2`, tekst po obecnym OCR, początkowo 768 wymiarów**, z porównaniem jakości do 1536/3072 przed wyborem docelowego rozmiaru. To propozycja inżynierska, nie zatwierdzona konfiguracja. Gemini Embedding 2 jest obecnie modelem stabilnym, obsługuje również media i ma publicznie oferowany free tier. Istniejący OmniRoute ma już dla niego obsługę embeddings; nowy osobny kontener proxy nie jest z tego powodu konieczny. [Model Google][G2] · [Kod rejestru OmniRoute][O1]

**Pełny retrieval multimodalny jest osobnym etapem.** Samo wysłanie obrazu/PDF do modelu nie zachowa automatycznie chunków, odwołań do stron, cytatów, wyszukiwania tekstowego ani grafu Patrona. Warto pozostawić ADI jako źródło czytelnego tekstu i cytowań, a wektory wizualne rozważyć jako dodatkowy sygnał rankingowy.

## 1. Co Google rzeczywiście udostępnia

| Cecha | `gemini-embedding-001` | `gemini-embedding-2` |
| --- | --- | --- |
| Status w karcie modelu | Stable | Stable |
| Wejście | Tekst | Tekst, obrazy, audio, wideo, PDF |
| Limit wejścia | 2048 tokenów | 8192 tokeny łącznie |
| Wymiary | 128–3072 | 128–3072 |
| Rozmiary rekomendowane przez Google | 768, 1536, 3072 | 768, 1536, 3072 |
| Free tier standardowej usługi synchronicznej | Tak | Tak, również dla wymienionych modalności |
| Kierunek zapytanie/dokument | Parametr `task_type` | Formatowanie tekstu instrukcją zadania; `task_type` nie jest obsługiwany |
| Normalizacja krótszych wektorów | Wymagana po stronie klienta | Automatyczna według dokumentacji; klient nadal powinien walidować wynik |

Źródła: [karta 001][G1], [karta Embedding 2][G2], [cennik][G3], [przewodnik embeddings][G4]. Wstęp karty 001 ogólnie wspomina obrazy, ale formalna tabela wejścia wskazuje **Text**, a przewodnik opisuje ten model jako tekstowy. Do projektu multimodalnego należy wybierać jednoznacznie udokumentowany Embedding 2, nie wywodzić obsługi obrazów z tego zdania wstępnego.

W Embedding 2 pojedyncze wejście wieloczęściowe jest **agregowane do jednego wektora**. Adapter Patrona musi zachować relację **N chunków → N wektorów w tej samej kolejności**. Jest to szczególnie ważne, ponieważ obecny indekser łączy wyniki z chunkami według pozycji w tablicy. Dla zapytań i dokumentów trzeba stosować dwa formaty zalecane dla wyszukiwania, zamiast zachowywać prefiksy E5 lub ustawiać semantyczne podobieństwo zdań. [Przewodnik embeddings][G4]

Native API udostępnia `POST /v1beta/models/{model}:embedContent` oraz `:batchEmbedContents`; odpowiedź batch zachowuje kolejność żądań. Asynchroniczny Batch API jest innym, płatnym trybem pracy i nie jest automatycznym zamiennikiem synchronicznego wyszukiwania w czacie. Wzmianki o free tier w tej analizie dotyczą standardowej usługi synchronicznej. Ogólny schemat `Content` wymienia więcej MIME niż konkretne modele — akceptację pliku należy wywodzić z ograniczeń wybranego modelu. [API embeddings][G5] · [Karta i cennik modelu][G2]

### Free tier i rzeczywisty budżet

Publiczna strona limitów **nie podaje obecnie liczbowych RPM/TPM/RPD dla obu embedderów**; odsyła do aktywnych limitów projektu w AI Studio. Nie zweryfikowano limitów ani trybu rozliczania konkretnego konta Operatora. Quota jest przypisana do projektu, a nie osobnego klucza; kilka kluczy tego samego projektu nie tworzy kilku limitów. Dzienny licznik resetuje się według czasu Pacific. [Limity Google][G6]

W wariancie bezkosztowym potrzebne byłoby połączenie przypisane do potwierdzonego projektu free oraz limiter wspólny dla Windows i Dockera. Wyczerpanie quota powinno pozostawić zapytanie w kolejce lub ograniczyć wyszukiwanie do lokalnego BM25/grafu. Nie należy dodawać płatnej trasy ani innego modelu embeddingowego jako automatycznego fallbacku. Samo istnienie free tier w cenniku nie dowodzi, że istniejące połączenie Google w OmniRoute rozlicza dane wywołanie bezpłatnie.

Dla osobistego wdrożenia chmura jest świadomym wyborem użytkownika; nie dodaje się z tego powodu kancelaryjnego procesu zatwierdzeń. Istotne są jednak prawdziwe informacje o usłudze: ogólne oznaczenie użycia danych do ulepszania produktów w tabeli free tier ma w warunkach Google wyjątek dla EOG/Szwajcarii/UK. Warunki rozróżniają też powiązanie projektu z billingiem i użycie AI Studio od API. Ta analiza nie weryfikuje statusu konkretnego projektu ani jego warunków regionalnych i nie przedstawia chmurowego embeddera jako lokalnego. [Warunki usługi Google][G7]

## 2. Pełna ścieżka danych w obecnym Patronie

| Miejsce | Obecne zachowanie | Wpływ zmiany |
| --- | --- | --- |
| [documentIngest.ts][P1] | Wyciąga tekst, uruchamia input-security, zapisuje plik/wersję i zleca indeksowanie tylko dopuszczonego tekstu | Adapter tekstowy może zachować tę ścieżkę; media wymagają przekazania oryginalnych bajtów, wersji i metadanych |
| [index-queue.ts][P2] | Kolejka w pamięci, domyślnie dwa zadania; `setImmediate` odsuwa pracę poza odpowiedź HTTP | Nie jest trwałą kolejką cloud retry i nie koordynuje quota między hostami |
| [indexer.ts][P3] | Tnie tekst per `[Page N]`, zachowuje offsety, wywołuje `embed(..., "passage")`, zapisuje wektory/FTS i buduje graf | Wymaga kompletnej, uporządkowanej odpowiedzi adaptera; nie przyjmuje bajtów obrazów |
| [embeddings.ts][P4] | Transformers/ONNX, lokalny model E5, prefiksy query/passage, paczki po 16, L2 normalization | Tu znajduje się najmniejszy wspólny punkt wymiany inferencji tekstowej |
| [sqlite-connection.ts][P5] | `PATRON_EMBED_DIM` domyślnie 384, `vec_chunks` jako `vec0(float[dim])`, metadane modelu/wymiaru | Wymaga spójnego modelu, wymiaru i migracji istniejących wektorów |
| [schema.sqlite.ts][P6] | Tekstowy `doc_chunks`, numer strony i offsety; `retrieval_meta`; graf i encje | Brak niezależnego multimodalnego manifestu stron/mediów i profilu przestrzeni embeddingowej |
| [retrieval.ts][P7] | Embed zapytania, L2/KNN w SQLite, BM25, RRF oraz strukturalne rerankingi | Normalizacja jest konieczna dla zachowania porównywalności L2/cosine; zakres dokumentów pozostaje wewnątrz wyszukiwania |
| [tool-dispatch.ts][P8] | `search_corpus` ustala dozwolone dokumenty; wyniki wiąże z plikiem/sprawą; cytowania używają tekstu i offsetów | Sam wektor obrazu nie zastąpi treści do przytoczenia i sprawdzenia cytatu |
| [health.ts][P9] + [nakładka server retrieval][B1] | Status czyta model/wymiar z lokalnego indeksu; `vector.enabled` oznacza dostępność rozszerzenia SQLite | Nie jest to test sprawności zdalnego API ani licznik zakończonych embeddingów |
| [prepare-resources.cjs][P10] i [desktop/main.js][P11] | Instalator zawiera lokalne wagi, a desktop ustawia ich ścieżkę | Oficjalny instalator nadal może zawierać E5; brak użycia ONNX nie wymaga przerabiania instalatora |
| [Windows engine][B2] | Prywatna konfiguracja ma allowlistę providerów/OCR | Obecnie `PATRON_EMBED_*` nie przechodzi przez tę allowlistę; samo dopisanie zmiennych niczego nie wdroży |
| [Docker orchestrator][B3] | Nakładki w disposable checkout, raport zgodności i fallback do nowego czystego upstreamu | Aktywacja konfiguracji Gemini musi zależeć od faktycznie obecnego adaptera, także po fallback buildzie |

**Wektory są lokalnym indeksem SQLite również w obecnym wdrożeniu Docker z Supabase.** Supabase przechowuje metadane aplikacji, MinIO bajty dokumentów, a lokalny SQLite obsługuje retrieval. Zwiększenie wymiaru nie wymaga w tej architekturze przeniesienia retrievalu do `pgvector`, zmiany Supabase ani dodania osobnego vector database. [Opis bieżącego storage/retrievalu][B4]

Nie ma istniejącego odpowiednika `PATRON_EMBED_BASE_URL` ani zewnętrznego kontraktu polecenia analogicznego do OCR. `PATRON_EMBED_MODEL=gemini-embedding-2` w niezmienionym module nadal oznaczałoby próbę załadowania modelu przez Transformers, nie żądanie do Google. W przeszukanej ścieżce startu/ingest nie znaleziono automatycznego runnera reindeksującego cały korpus po zmianie modelu.

Zmiana embeddera wpływa przede wszystkim na indeksowanie i `search_corpus`. Narzędzie `read_document` może bezpośrednio odczytać/konwertować dokument przez istniejącą ścieżkę OCR, bez wyszukiwania wektorowego. Poprawna odpowiedź na załączony PDF sama nie dowodzi poprawnego działania nowego embeddera; akceptacja musi osobno wymusić wyszukiwanie korpusu i sprawdzić wykorzystanie nowej warstwy wektorowej. [Dyspozytor narzędzi][P8]

### Błędy i niekompletna indeksacja

Obecny indekser po błędzie embeddingu zapisuje tekst/FTS/graf bez wektorów. `retrieve()` po błędzie zdalnego adaptera również mógłby kontynuować przez BM25/graf, bo taki fallback już istnieje. Jednak wyjątek podczas jednej paczki całego dokumentu oznacza obecnie utratę wektorowego wyniku całego wywołania, bez trwałego harmonogramu ponowienia. Sam zielony `vector.enabled` nie ujawniłby tego stanu. Po zatwierdzeniu konieczne byłyby stan `pending/ready/degraded`, cache wyników oraz kontrolowane ponowienia quota/timeoutów. [Indekser][P3] · [Retrieval][P7]

## 3. Najważniejszy hardgate: spójność przestrzeni wektorowej

`reconcileEmbedderMeta()` zachowuje się obecnie następująco:

| Zmiana | Zachowanie upstreamu | Konsekwencja |
| --- | --- | --- |
| Inny wymiar | Usuwa `vec_chunks`, zeruje znaczniki embeddingów w chunkach, zapisuje nowe metadane | BM25/graf pozostają, ale wektory wymagają odbudowy |
| Inny model, ten sam wymiar | Tylko ostrzega i zapisuje nowe metadane; nie usuwa starych wektorów | Możliwe porównywanie zapytania nowego modelu z niezgodnymi wektorami starego modelu |
| Błąd API w trakcie indeksacji | Pozostaje indeks tekstowy/graf | Potrzebny jest jawny stan i retry; restart sam nie naprawia brakujących wektorów |

Kod wyszukiwania nie filtruje wektorów po `embedding_model` każdego chunka. Google również zaznacza, że embeddingi 001 i 2 mają różne, nieporównywalne przestrzenie. **Zmiana modelu wymaga przeindeksowania także wtedy, gdy zachowamy 384 wymiary.** Ta sama zasada dotyczy zmian formatu task/prefix. [Metadane SQLite][P5] · [Retrieval][P7] · [Migracja Google][G4]

Proponowany profil indeksu musi identyfikować model/providera, wymiar, wersję formatu zadania, normalizację i wersję reguł przygotowania tekstu. Aktywnego profilu nie wolno zmienić przez samą edycję aliasu OmniRoute. Fallbacki między różnymi modelami, sensowne dla zwykłego czatu Free LLM, są tutaj niewłaściwe.

Dla istniejących dokumentów najwęższą migracją byłaby odbudowa **samych wektorów z już zatwierdzonych `doc_chunks`**, zachowująca rowid, tekst, strony, offsety, FTS i graf. Wymaga to osobnego, kontrolowanego zadania sprawdzającego, czy chunk nie został w międzyczasie zmieniony/usunięty. Alternatywą jest pełny ponowny ingest z oryginalnych wersji plików; oznacza więcej konwersji, pracy grafu i potencjalnych wywołań OCR. Żadna z tych operacji nie została wykonana.

### Wymiary i CPU

Izolowany test obecnej biblioteki `sqlite-vec 0.1.9` potwierdził utworzenie tabeli, zapis oraz odczyt KNN pojedynczego syntetycznego wektora dla wszystkich czterech wymiarów; wynik samopodobieństwa miał odległość 0:

| Wymiar | Surowy wektor float32 | Względem obecnego 384D |
| --- | --- | --- |
| 384 | 1536 B | 1× |
| 768 | 3072 B | 2× |
| 1536 | 6144 B | 4× |
| 3072 | 12 288 B | 8× |

To test kształtu danych na lokalnym Linuxie, **nie benchmark jakości, czasu ani test wdrożenia 3072D na A520/DS1821+**. Inferencja ONNX zostałaby przeniesiona z CPU do chmury, ale lokalne chunkowanie, FTS, graf i porównywanie wektorów pozostają. Przy tej samej liczbie chunków 3072D zwiększa objętość wektorów ośmiokrotnie i powiększa pracę odległościową. Więcej wymiarów nie gwarantuje lepszego wyniku na polskich dokumentach; uzasadnia to początkowe porównanie 768/1536/3072.

## 4. OmniRoute i jeden wspólny overlay

Publiczny kod `release/v3.8.55` potwierdza następującą obsługę:

- rejestr providera `gemini` zawiera `gemini-embedding-2`, `gemini-embedding-2-preview` i `gemini-embedding-001`;
- `/v1/embeddings` przyjmuje żądanie OpenAI-compatible; alias modelu dla proponowanej trasy to `gemini/gemini-embedding-2`;
- dla rodziny Embedding 2 transport przechodzi na native Gemini, również dla wejścia tekstowego;
- każdy element najwyższego poziomu `input` tworzy osobny wektor przez `embedContent`/`batchEmbedContents`; części wewnątrz jednego `Content` mogą być agregowane;
- `dimensions` jest przenoszone na rozmiar wektora, a odpowiedź normalizowana do postaci OpenAI;
- kod obsługuje też strukturalne wejście Gemini oraz deklaracje modalności.

Źródła: [registry][O1], [handler][O2], [konwersja structured input][O3]. **To potwierdzenie implementacji wskazanej wersji źródeł, nie wykonany test konta ani aktywnej trasy embeddingowej.** Poprawny klucz, dostępność modelu, limit free oraz pełny kontrakt obecnego kontenera pozostają do sprawdzenia dopiero w zatwierdzonym etapie.

Dla tekstowego wariantu nowy komponent może być częścią tego samego pakietu overlayu co aktualizacja, konfiguracja i relay OCR. Najmniejszy adapter przekazywałby teksty do istniejącego OmniRoute, zamiast utrzymywać kolejny samodzielny serwis. Cache/limiter, jeśli będą potrzebne wspólnie dla obu instalacji, można umieścić w jednym wspólnym runtime overlayu. Łączenie pakietów nie oznacza mieszania kluczy Azure z kluczami Google ani utożsamienia OCR z embeddingiem.

## 5. Warunki zachowania aktualizacji z upstreamu

Proponowane rozwiązanie musi spełnić łącznie:

1. **Opcjonalna, kontekstowa nakładka.** Docker przekształca nowy checkout; Windows nowe zasoby oficjalnego instalatora. Żadnych starych pełnych modułów, zamrożonego backendu ani własnego feedu wydawniczego.
2. **Konfiguracja zależna od kompatybilności.** Dopiero udana kontrola adaptera aktywuje profil Gemini. Samo pozostawienie Gemini w env przy pominiętej nakładce spowodowałoby próbę uruchomienia go przez Transformers i nieprawdziwe metadane.
3. **Bezpieczny fallback funkcjonalny.** Gdy po aktualizacji adapter jest niekompatybilny, nowy Patron startuje z BM25/grafem, a warstwa wektorowa jest jawnie nieaktywna. W aktualnym kodzie `PATRON_DISABLE_VEC` trzeba usunąć przy ponownym włączeniu; nawet tekst `false` jest wartością truthy. Wyłączenie musi nastąpić przed otwarciem indeksu, aby upstream nie przebudował metadanych/dimension pod E5.
4. **Ochrona profilu indeksu.** Brak mieszania modeli, brak automatycznego przełączenia na E5 w tej samej tabeli oraz brak ponownego wysyłania całego korpusu przy każdym restarcie.
5. **Dokładna walidacja kontraktu.** Liczba i kolejność wyników, żądany model/wymiar, skończone floaty, poprawna długość i norma; błędna odpowiedź nie może wypełnić tabeli przesuniętymi wektorami.
6. **Jawna chmurowa funkcja.** Ustawienie lokalnego modelu czatu nie lokalizuje osobno skonfigurowanego embeddera. Obecny kontrakt `embed(texts, kind)` nie przenosi użytkownika/sprawy; nie należy przedstawiać samego adaptera jako pełnej implementacji kancelaryjnej polityki egress. Dla tego homelabu wystarczy świadomie określona konfiguracja, prawdziwy status i pozbawiony treści dokumentów zapis operacyjny; istniejąca izolacja dokumentów i input-security mają zostać zachowane.

Do publicznej receptury Windows doszłyby kontekstowe przekształcenia, świadomie rozszerzona allowlista konfiguracji oraz warunek aktywacji przed uruchomieniem backendu. Receptura Docker wymaga analogicznego raportu zgodności i mechanizmu startowego. Są to **proponowane przyszłe zmiany**, obecnie nieobecne w działającym wdrożeniu.

## 6. Dlaczego multimodalność jest większym projektem

Google obsługuje PDF jako tekst i obraz, do jednego pliku/sześciu stron na wejście, rekomendując pojedynczą stronę. Wspólny limit 8192 tokenów obejmuje również obraz strony i wydobyty tekst; dokumentacja uprzedza o cichym ucinaniu przekroczenia. To wymaga jawnego dzielenia i kontroli wejścia. Model ma też ograniczone liczby obrazów oraz długości audio/wideo — nie przyjmuje dowolnego pliku binarnego jako równoważnego tekstu. [Modalności i limity][G4]

Patron przyjmuje obecnie PDF/DOCX, warunkowo DOC i obrazy przy skonfigurowanym OCR. Frontendowe uploadery są jeszcze węższe i wskazują PDF/DOCX/DOC. Nie ma kompletnej ścieżki audio/wideo do renderowania, indeksowania, odwołań czasowych i cytowań. Zmiana samego embeddera nie doda tych funkcji. [Ingest][P1]

Rozsądny kolejny wariant to osobny indeks **wektorów stron/obrazów**, mapowany do `(document_id, version_id, page_no)` i łączony rankingiem z obecnymi chunkami tekstowymi. Nadal potrzebne byłyby:

- kanoniczne teksty ADI do wyszukiwania dokładnego, odczytu i weryfikacji cytatów;
- kontrola wersji pliku, strony/obszaru i powiązanych chunków;
- usuwanie indeksu i cache przy zmianie/usunięciu dokumentu;
- zachowanie zakresu użytkownika/sprawy przed rankingiem;
- walidacja podziału PDF/MIME i sygnalizacja ucięcia;
- testy, czy obraz daje istotną poprawę dla pieczątek, podpisów, układu i tabel, bez traktowania podobieństwa wektorowego jako dowodu autentyczności.

To wykracza poza minimalny adapter tekstowy i zwiększa liczbę punktów zależnych od upstreamu. Embedding nie zwraca wiernej transkrypcji, opisu podpisu ani gotowego searchable PDF, więc nie zastępuje obecnego OCR.

## 7. Opcje i proponowany zakres zgody

| Wariant | Zakres | Wpływ na aktualizacje | Rekomendacja |
| --- | --- | --- | --- |
| A. Pozostawić E5 384D | Brak nowego adaptera i API | Obecny mechanizm | Zachowany do czasu decyzji |
| B. Gemini Embedding 2 dla tekstu po ADI | Adapter, profil indeksu, migracja wektorów, quota/cache/status | Ograniczony i możliwy do testowania jako overlay; wymaga bramki konfiguracji | **Pierwszy proponowany etap**, zacząć od porównania 768/1536/3072 |
| C. Wektory tekstowe oraz wizualne stron | Wariant B + oddzielny indeks mediów i łączenie rankingu | Więcej zależności od ingest/retrieval/proweniencji | Dopiero po pomiarze korzyści i osobnym projekcie |
| D. Zastąpić cały OCR/RAG chmurowym pipeline | Nowe ingest, storage/retrieval i cytowania | Duża ingerencja; słaby stosunek korzyści do hardgate | Niezalecane dla tego celu |

Przed jakimkolwiek wdrożeniem wariantu B potrzebna jest **wyraźna zgoda użytkownika na ten wariant i jego zakres**. Następnie dopiero można przygotować aktywną trasę, testowe wywołania, zmienić konfigurację lub rozpocząć reindeksowanie. Obecna analiza nie jest taką zgodą.

### Bramki akceptacji po ewentualnej zgodzie

- Potwierdzony model i projekt free, działająca trasa OmniRoute, wspólny limit obu aplikacji i brak płatnego fallbacku.
- Porównanie E5/768/1536/3072 na syntetycznym polskim korpusie z sygnaturami, datami, kwotami, negacjami, granicami stron i podobnymi dokumentami; recall@k, ranking, czas, obciążenie oraz faktyczne quota.
- Test N wejść/N wektorów, query/document asymetrii, normalizacji, błędnego wymiaru, odpowiedzi częściowej i pomieszanej kolejności.
- Test 429, timeoutu, niedostępności API, restartu w połowie reindeksowania i ponowienia bez zbędnych powtórnych wysyłek.
- Brak mieszanych przestrzeni przy zmianie modelu przy tym samym wymiarze i przy zmianie wymiaru.
- Pełna ścieżka upload → OCR → indeks → obowiązkowe `search_corpus` z potwierdzonym wykorzystaniem nowych wektorów → odczyt/cytowanie → usunięcie wraz z cache; zachowany zakres sprawy i użytkownika. Sam sukces `read_document` nie zalicza tej bramki.
- Rzeczywista aktualizacja/reinstalacja Windows i automatyczna wymiana pary Docker z kompatybilnym adapterem; osobny test pominięcia nakładki przy nowym upstreamie, poprawnego BM25 fallbacku i nieuszkodzonego profilu wektorowego.
- Kontrola, że przy aktywnym Gemini backend nie uruchamia lokalnej inferencji ONNX; potwierdzenie 3072D na docelowych platformach, jeśli ten rozmiar zostanie wybrany.

## Źródła

Wersjonowane źródła kodu i aktualne strony oficjalne wskazano przy ustaleniach. Nazwa gałęzi OmniRoute `release/v3.8.55` jest etykietą analizowanej wersji, nie dowodem identyczności każdej warstwy uruchomionego obrazu. Nie odczytywano ani nie odszyfrowywano credentials i nie zmieniano tieru Google.

[G1]: https://ai.google.dev/gemini-api/docs/models/gemini-embedding-001
[G2]: https://ai.google.dev/gemini-api/docs/models/gemini-embedding-2
[G3]: https://ai.google.dev/gemini-api/docs/pricing
[G4]: https://ai.google.dev/gemini-api/docs/embeddings
[G5]: https://ai.google.dev/api/embeddings
[G6]: https://ai.google.dev/gemini-api/docs/rate-limits
[G7]: https://ai.google.dev/gemini-api/terms
[O1]: https://github.com/cheaper-inference/OmniRoute/blob/release/v3.8.55/open-sse/config/embeddingRegistry.ts
[O2]: https://github.com/cheaper-inference/OmniRoute/blob/release/v3.8.55/open-sse/handlers/embeddings.ts
[O3]: https://github.com/cheaper-inference/OmniRoute/blob/release/v3.8.55/open-sse/handlers/embeddingStructuredInput.ts
[P1]: https://github.com/matematicsolutions/patron/blob/66055857db5316735c7e970daa75e24ed50a1104/backend/src/lib/documentIngest.ts
[P2]: https://github.com/matematicsolutions/patron/blob/66055857db5316735c7e970daa75e24ed50a1104/backend/src/lib/retrieval/index-queue.ts
[P3]: https://github.com/matematicsolutions/patron/blob/66055857db5316735c7e970daa75e24ed50a1104/backend/src/lib/retrieval/indexer.ts
[P4]: https://github.com/matematicsolutions/patron/blob/66055857db5316735c7e970daa75e24ed50a1104/backend/src/lib/retrieval/embeddings.ts
[P5]: https://github.com/matematicsolutions/patron/blob/66055857db5316735c7e970daa75e24ed50a1104/backend/src/lib/db/sqlite-connection.ts
[P6]: https://github.com/matematicsolutions/patron/blob/66055857db5316735c7e970daa75e24ed50a1104/backend/src/lib/db/schema.sqlite.ts
[P7]: https://github.com/matematicsolutions/patron/blob/66055857db5316735c7e970daa75e24ed50a1104/backend/src/lib/retrieval/retrieval.ts
[P8]: https://github.com/matematicsolutions/patron/blob/66055857db5316735c7e970daa75e24ed50a1104/backend/src/lib/chat/tool-dispatch.ts
[P9]: https://github.com/matematicsolutions/patron/blob/66055857db5316735c7e970daa75e24ed50a1104/backend/src/routes/health.ts
[P10]: https://github.com/matematicsolutions/patron/blob/66055857db5316735c7e970daa75e24ed50a1104/desktop/scripts/prepare-resources.cjs
[P11]: https://github.com/matematicsolutions/patron/blob/66055857db5316735c7e970daa75e24ed50a1104/desktop/main.js
[B1]: https://github.com/elconcept/patron-build/blob/89defb4b9e8ad6e01fad6cc8898f6f2157d2f710/scripts/configure-server-retrieval.mjs
[B2]: https://github.com/elconcept/patron-build/blob/89defb4b9e8ad6e01fad6cc8898f6f2157d2f710/overlay/windows/engine.cjs
[B3]: https://github.com/elconcept/patron-build/blob/89defb4b9e8ad6e01fad6cc8898f6f2157d2f710/overlay/docker/apply-overlays.mjs
[B4]: https://github.com/elconcept/patron-build/blob/89defb4b9e8ad6e01fad6cc8898f6f2157d2f710/docs/storage-and-retrieval.md

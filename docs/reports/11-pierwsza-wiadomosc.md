# 11 · Model pierwszej wiadomości przy opóźnieniu profilu

29 grudnia 2026 · PB-022 · [Wydanie dev](08-wydanie-dev.md) · Patron `8516526`

**Przed odebraniem profilu formularz może podać model innego dostawcy.**
Dotyczy to również własnego modelu lokalnego zapisanego w przeglądarce.
Na ustawieniach domyślnych serwera brama Patrona zablokowała badany
wybór chmurowy dla czatu ogólnego. Nie kontaktowano się z dostawcami LLM.

## Powód i odtworzenie

Po [błędzie odczytu profilu](10-supabase.md) sprawdzono, kiedy żądanie
otrzymuje ID modelu. Niezależny przegląd DeepSeek Free wskazał, że
[formularz](https://github.com/matematicsolutions/patron/blob/85165264719ec9ba2d8bba3246323671fa19810b/frontend/src/app/components/assistant/ChatInput.tsx#L114-L140)
może zatwierdzić tekst, gdy `profile` jest jeszcze pusty. Wtedy nie ma
informacji o kluczach, a [zmiana katalogu](../../changes/models.patch)
zależy od sukcesu `GET /user/profile`. Podane niżej wyniki zweryfikowano
niezależnie od przeglądu statycznego.

1. Przygotowano jednorazową kopię kodu z `node tools/guard.mjs`. Po `npm ci`
   w Node 20.20.2 zamontowano dodatkowy test tylko do odczytu w osobnym
   kontenerze bez sieci. Użyto Vitest 4.1.11, jsdom i React Testing Library.
2. Uruchomiono `UserProfileProvider`, `ChatHistoryProvider`, ekran asystenta
   i ekran utworzonego czatu. Podmieniono uwierzytelnienie, nawigację,
   poboczne elementy interfejsu i odpowiedzi `fetch`. Pozostawiono rzeczywiste
   pole tekstowe, wybór modelu, obsługę pierwszej wiadomości i klienta HTTP.
3. Na początku każdego przypadku wyczyszczono stan. Ustawiono w profilu
   `modelCatalog=gpt-one,ollama/local:7b`, `defaultChatModel=ollama/local:7b`
   i dostępność kluczy. Dla każdej wartości `patron.selectedModel` w pamięci
   przeglądarki powtórzono wpisanie syntetycznego tekstu i zatwierdzenie
   klawiszem Enter przy oczekiwaniu na profil, po HTTP 200 lub po HTTP 500.
4. W próbie opóźnienia dostarczono profil **po zatwierdzeniu tekstu, ale
   przed otwarciem utworzonego czatu**. Sprawdzono rzeczywiste treści JSON
   przygotowane przez frontend dla `POST /chat` i generowania tytułu.
   Atrapa akceptowała utworzenie czatu także przy błędzie profilu. Próba
   nie zakłada, że baza z PB-021 potrafi w takim stanie utworzyć czat.

## Wynik 19 prób

W tabeli **OpenRouter** oznacza `openrouter/google/gemini-3-flash-preview`.
Pole `model` w obu żądaniach było takie samo. W żądaniu o tytuł to informacja
o modelu rozmowy. Odrębny algorytm dobiera model pomocniczy.

| Sposób rozpoczęcia | Profil w trakcie odczytu | HTTP 200 | HTTP 500 |
|---|---|---|---|
| Tekst, brak zapisanego wyboru | OpenRouter | `ollama/local:7b` | Brak wysyłki |
| Tekst, zapisany `gpt-one` | OpenRouter | `gpt-one` | Brak wysyłki |
| Tekst, zapisany `ollama/local:7b` | OpenRouter | `ollama/local:7b` | Brak wysyłki |
| Tekst, zapisany wbudowany `gpt-5.5` | `gpt-5.5` | `gpt-5.5` | Brak wysyłki |
| Tekst, zapisany wbudowany Bielik | Bielik | Bielik | Bielik |
| Gotowe pytanie, zapisany `gpt-one` | Brak pola `model` | Brak pola `model` | Brak pola `model` |

W czterech przypadkach bez wysyłki pojawił się komunikat o braku klucza.
Żaden wariant nie nadpisał zapisanego wyboru. Dodatkowa, dziewiętnasta próba
wykluczyła sugestię z przeglądu, że wszystkie własne ID pozostają dopuszczone
po zmianie katalogu. Po poprawnym zastąpieniu katalogu własne ID poprzedniej
listy przestały być rozpoznawane. Wbudowane modele są zachowane celowo.

## Co robi backend

W lokalnym obrazie `e86f9dcae67a` z wyłączoną siecią sprawdzono
`resolveModel` i `guardEgress` dla sześciu przypadków czatu bez projektu.
Przy `PATRON_DEFAULT_MODEL=ollama/local:7b` brak ID wybrał Ollamę. Jawne
ID pozostały bez zmian. Oba lokalne modele uzyskały `local-no-egress`.
OpenRouter oraz oba GPT uzyskały `us-providers-disabled`. Nie włączano
transferów. Wynik może zależeć od decyzji operatora i rodzaju sprawy.

[Gotowe pytania](https://github.com/matematicsolutions/patron/blob/85165264719ec9ba2d8bba3246323671fa19810b/frontend/src/app/components/assistant/InitialView.tsx#L127-L134)
pomijają ID w oryginalnym kodzie. [Endpoint tytułu](https://github.com/matematicsolutions/patron/blob/85165264719ec9ba2d8bba3246323671fa19810b/backend/src/routes/chat.ts#L406-L447)
dla rozpoznanego modelu Ollama zapisuje skrót tekstu. Gdy nie dostaje ID,
próbuje odczytać `chat_messages.model`. [Oryginalny schemat](https://github.com/matematicsolutions/patron/blob/85165264719ec9ba2d8bba3246323671fa19810b/backend/schema.sql#L304-L313)
nie definiuje tej kolumny, a [zapis odpowiedzi](https://github.com/matematicsolutions/patron/blob/85165264719ec9ba2d8bba3246323671fa19810b/backend/src/routes/chat.ts#L680-L685)
nie przekazuje ID. To ustalenie z analizy kodu. Nie zakładaj, że lokalny
domyślny czat wystarczy do rozpoznania rozmowy przez endpoint tytułów.

## Ostrzeżenia przy przygotowaniu testu

Po ostrzeżeniach z instalacji sprawdzono oryginalne pliki zależności
przez `npm audit --package-lock-only --ignore-scripts` oraz ten sam odczyt
z `--omit=dev`. Pełny zestaw zgłosił 37 pozycji dla frontendu i 16 dla
backendu. Po wyłączeniu zależności deweloperskich pozostało odpowiednio
28 i 13. W obu pełnych zestawach oznaczenia krytyczne dotyczą
[cross-spawn na Windows](https://github.com/advisories/GHSA-ghv9-86vm-4v8m)
i [serwera deweloperskiego Vite](https://github.com/advisories/GHSA-p4f5-76q4-ffq7).
Vite wypadł po wyłączeniu zależności deweloperskich.

Obrazy działają na Linux amd64. W lokalnym backendzie i w siedmiu MCP
znaleziono `cross-spawn` 7.0.6. Next zawiera własną kopię bez numeru wersji
w metadanych. Liczby z plików zależności nie określają podatności końcowych
obrazów. Osobne ostrzeżenie dla EUREKA opisano w [03](03-obrazy.md).
Nie wykonano automatycznych zmian zależności.

## Stan i decyzje

W [instrukcji runtime](../runtime.md#pierwsza-wiadomość) opisano konieczność
sprawdzenia profilu i faktycznego wyboru przed wpisaniem pierwszej wiadomości.
Zalecenie operacyjne pozostawia ryzyko w aplikacji. Kod i receptura
wydania pozostają bez zmian. Nie dodano żadnej zgody do rejestru.

Ewentualne wstrzymanie wysyłki w formularzu do poprawnego odczytu profilu
i ustalenia modelu wymaga decyzji użytkownika. Przy awarii profilu blokada
dotknęłaby też użytkowników bez własnej konfiguracji. Przed ewentualnym
wydaniem trzeba ponowić powyższe próby, sprawdzić ponowienie po błędzie,
brak utraty tekstu oraz zachowanie zapisanego wyboru. Wycofanie odbywa się
przez obie poprzednie wersje po digestach. Odrębnym etapem jest potwierdzenie
przebiegu z harmonogramu w PB-023.

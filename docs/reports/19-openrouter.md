# 19 · OpenRouter w próbach funkcjonalnych

29 grudnia 2026 · PB-038 · [stan wejściowy](https://github.com/elconcept/patron-build/commit/52d500e97295ce43436eb0831499d684a52d2703)

## Działania i wynik

Uruchomiono [bramę E2E](../../runtime/free-router.mjs) i wykonano rzeczywiste
syntetyczne zapytanie do openrouter/free. HTTP 200, poprawny wynik działania
arytmetycznego i zakończenie odpowiedzi stop. Przed zmianą kierunku przez
użytkownika sprawdzono też zwrócone usage.cost równe 0. Dalsze próby dotyczą
funkcji aplikacji.

DeepSeek V4.1 Flash Free przygotował testy formatu żądań. Koordynator
zweryfikował implementację oraz obsługę HTTP. Osiem testów lokalnych
przeszło. Klucz dostawcy zna tylko brama E2E. Do backendu trafia osobny
token testowy. Klient nie może przekierować wywołania na inny host.
Adapter usuwa jeden prefiks openrouter/, stąd ID w Patronie to
openrouter/openrouter/free. W testach brama obsługuje też wbudowane
żądania tytułów przez ten sam router. Nie zmieniono modelu tytułów Patron.

## Stan i następne kroki

W [planie](../../backlog/docs/Plan-Compose-i-E2E.md) i
[rejestrze](../../UPSTREAM-EXCEPTIONS.md) odnotowano decyzje dotyczące
biblioteki skilli, modelu E5, Azure Document Intelligence, Tesseracta i
zapisu w PostgreSQL. Zachowano decyzję o domyślnych uprawnieniach.
PB-048–050 obejmują implementację i testy. Azure potwierdził dostęp do
zasobu kodem 200. W GitHub Secrets ustawiono AZURE_DOCUMENT_ENDPOINT oraz
AZURE_DOCUMENT_KEY. Sprawdzenie dostępu nie potwierdza jeszcze OCR.
Pełna próba czatu przez Patron jest osobnym zadaniem PB-039. Nie było
publikacji ani połączenia z hostem przez Tailscale.

# 38 · Wykonanie read_workflow

29 grudnia 2026 · PB-057 · [poprzedni etap](https://github.com/elconcept/patron-build/commit/649bb2195197204cdd3be4989a991734b262ac27)

[Próba](../../tests/e2e/workflows.mjs) przygotowana z pomocą subagenta
openrouter/free odczytała katalog z backendu. Użyła buildWorkflowStore
dla zalogowanego Operatora oraz natywnego runToolCalls i Supabase.
Dla każdego z czterech wywołań sprawdzono pełną zgodność otrzymanej
instrukcji z prompt_md i zdarzenie workflow_applied. Wylistowanie
katalogu i nieznany identyfikator nie powodowały oznaczenia wykonania.

Po przeglądzie rozszerzyłem częściową próbę czatu dotyczącą analizy
kredytu na porównanie czterech przepływów w jednej rozmowie. Model
wywołał read_workflow cztery razy. Lista kontrolna warunków, analiza
kredytu, umowa wspólników i analiza akt karnych były obecne w odpowiedzi,
zdarzeniach strumienia i zapisanej historii. Sprawdzono cztery wywołania
w audycie. Badano działanie narzędzia i interpretację instrukcji.
Nie oceniano poprawności prawnej analiz dokumentów klienta.

W jednym z przebiegów model zwrócił błędny JSON bloku cytowań. Próba
przerwała się mimo czterech poprawnych wywołań. Doprecyzowano cel
porównania biblioteki bez cytowania dokumentów i sprawdzono też treść
odpowiedzi. Pełne powtórzenie oraz 114 testów npm run verify i HARDGATE
przeszły. Wynik dotyczy lokalnej pary. Pozostają próby i zbiorcze
potwierdzenie wszystkich funkcji na Hub.

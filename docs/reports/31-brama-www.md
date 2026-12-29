# 31 · Warstwa WWW i sesja Operatora

29 grudnia 2026 · PB-054 · PB-035 w toku · [konta](https://github.com/elconcept/patron-build/commit/c5a2f60ef2eb1daaaef1d28f5f96866c5e3e0cc9)

CSP frontendu pozwala na połączenia do własnego originu oraz API.
Osobny port Supabase nie mieścił się w tej regule. Przebudowałem lokalną
parę z adresem API pod ścieżką /backend na originie Supabase. Przypięty
Nginx obsługuje wspólny port na pętli zwrotnej. Zdejmuje prefiks dla
backendu i kieruje pozostałe wywołania do Envoy. Zachowano CSP aplikacji.

Po przebudowie Compose pozostawił działający backend z poprzednim
identyfikatorem manifestu. Kod konfiguracji obrazu miał identyczny skrót.
Launcher wykrył rozbieżność przed etapem MCP. Teraz odtwarza tylko daną
usługę i ponawia kontrolę ID. Próba z rozbieżnością zakończyła się
zastąpieniem kontenera i potwierdzeniem obu identyfikatorów.

## Wyniki lokalne

- Przeszła budowa pary, próby bez sieci, siedem konektorów w obrazie,
  E5 i Tesseract. Zapas dysku przed budową i po niej wyniósł 24 GiB.
- W niezależnym projekcie E2E z pustą bazą odrzucono podmieniony klucz
  publiczny Next. Prawidłowe trzy wartości wykryto w paczkach JS obrazu.
  Studio i Operator działają. Sesja Supabase dała 200 na profilu przez
  /backend, a odpowiedzi CORS i CSP wskazują właściwe originy.
  Obie flagi chmury są aktywne. W profilu testowym ustawiono dla tabel
  openrouter/openrouter/free. Przeszło 114 testów npm run verify.
- Test wszystkich konektorów poprawnie odmówił odbioru siedmiu z ośmiu
  wymaganych usług. Na etapie rejestracji oficjalny serwer Repertorium
  zwrócił 429 issuance_address_capped. Poprzednie sondy miały tymczasowe
  środowisko. Odpowiedź Retry-After wyznaczyła ponowienie po 23:00 UTC.
  Launcher zgłasza taki błąd bez wypisywania odpowiedzi lub klucza.

## Dalej

[Plan](../../backlog/docs/Plan-Compose-i-E2E.md) wydziela PB-054,
aby w czasie oczekiwania można było sprawdzić aplikację w przeglądarce.
Pełny start pozostaje niezaliczony. PB-035 musi jeszcze potwierdzić
aktywację, audyt oraz trwałość obu decyzji. PB-043 wymaga bezpośrednio
PB-035 i PB-040. Nie publikowano nowej pary.

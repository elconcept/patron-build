# 58 · Patron z jednego pliku Compose

1 stycznia 2027 · PB-079, PB-080 · [sprawdzony plik YAML](https://raw.githubusercontent.com/elconcept/patron-build/9b72e96ab7f82ca02245e5be5d650c5f26e6f96b/compose.yaml)

## Wynik

[GitHub Actions 53115054642](https://github.com/elconcept/patron-build/actions/runs/53115054642)
uruchomił [wydanie 9b72e96](https://github.com/elconcept/patron-build/commit/9b72e96ab7f82ca02245e5be5d650c5f26e6f96b)
od zera w 3 min 53 s łącznie z pobraniem obrazów, sprawdzeniem i odtworzeniem
kontenerów. W katalogu stosu znajdował się wyłącznie `compose.yaml`.
Runner utworzył sieć symulującą istniejącą sieć tunelu. Brak było wcześniejszej
bazy, danych i skryptów na hoście. Użyto konta i dokumentu syntetycznego.

- Wszystkie 11 usług [domyślnej dystrybucji Supabase](https://github.com/supabase/supabase/blob/a999533493fb15e2699f280eb032a0816e060b5a/docker/docker-compose.yml)
  oraz MinIO, backend, frontend i brama uzyskały stan `healthy`. Trzy procesy
  przygotowujące konfigurację, bucket i konto zakończyły się poprawnie.
- Chromium zalogowało się przez bramę i Auth oraz utworzyło sprawę.
  Próba odczytu profilu bez sesji otrzymała HTTP 401.
- Po wysłaniu PDF przez API Patrona podgląd zwrócił te same bajty.
  PostgreSQL przechował wektor dokumentu o wymiarze 384. Po odtworzeniu
  kontenerów zachowały się sesja, numer sprawy i treść PDF.
- Patron udostępnił trzy wbudowane umiejętności i osiem wpisów konektorów.
  API operatora zatwierdziło znaną definicję EU SPARQL. Dla Repertorium
  nie wysłano zatwierdzenia. Wymaga decyzji operatora.

## Co poprawiono

Poprzedni Compose wymagał plików z hosta i lokalnego buildu MinIO.
Przeniesiono go do [compose.dev.yaml](../../compose.dev.yaml). Nowy pakiet
korzysta z oficjalnych skryptów Supabase i wykonuje inicjalizację w kontenerach.

W [pierwszej próbie](https://github.com/elconcept/patron-build/actions/runs/53109114026)
Supavisor nie mógł ustawić limitu otwartych plików. Compose przydziela teraz
`nofile=100000`, zgodnie z wartością obrazu. Sonda Realtime otrzymuje klucz
`anon` generowany przy pierwszym uruchomieniu. Lokalnie przeszło 18 prób
konfiguracji i konektorów. Brak hasła operatora zatrzymuje interpolację YAML.

## Niezależny przegląd

Wersja po przeglądzie używa osobnych aliasów DNS na sieci stosu. W próbie
drugi kontener na sieci tunelu miał te same ogólne nazwy usług. Po zmianie
wartości hasła startowego i odtworzeniu kontenerów Supabase nadal przyjmowało
dotychczasowe hasło operatora. Pakiet inicjalizacji ma własny tag na przebieg
i próbę. Odczyt plików funkcji sprawdzono jako użytkownik bez uprawnień root.
Adresy instalacji w nowych przebiegach przekazano przez sekrety Actions.
Niezależna kontrola potwierdziła pięć poprawek. Przy aktualizacji Supabase
należy zachować dostęp do katalogów dostarczonych funkcji.

## Obrazy w Docker Hub

| Obraz | Przebieg publikacji | Digest |
|---|---|---|
| Backend | [53101339134](https://github.com/elconcept/patron-build/actions/runs/53101339134) | `sha256:ee6083784531f05bde341748dbd3d4287562da4a0dbaa9ae639bba9b7e8a3e3a` |
| Frontend | [53101339134](https://github.com/elconcept/patron-build/actions/runs/53101339134) | `sha256:5b223babad8585d6b6572be0490cb79d7f15d094921da85d7b6fad45bc202d08` |
| MinIO | [53102598961](https://github.com/elconcept/patron-build/actions/runs/53102598961) | `sha256:af3ff6ba4ff65484901106b3610d55dc31b76ecf305b42c16b1d008af3ee533c` |
| Inicjalizacja | [53114591247](https://github.com/elconcept/patron-build/actions/runs/53114591247) | `sha256:170bede054e692f0fb50748300f0105fb9b75c82db92ed4af3fcfca09e808341` |

## Pozostałe próby

PB-080 obejmuje kliknięcie **Pobierz** przy PDF w sprawie po wdrożeniu przez
właściciela. Adres MinIO i generowanie linków pozostały bez zmian. Test nie
obejmował prywatnej instalacji Portainera, rzeczywistego tunelu, wywołań
modeli ani kompletu operacji MCP z PB-040 i PB-043.

# 08 · Potwierdzone wydanie dev

29 grudnia 2026 · PB-015 · Linux amd64 · `sha-e41feee3a18c4675b9e53bdb`

[Budowa 52420233639](https://github.com/elconcept/patron-build/actions/runs/52420233639/attempts/1)
z [commita 0bed2eb](https://github.com/elconcept/patron-build/commit/0bed2eb915fef7baa5aec88aa328b720ea01629c)
zakończyła wszystkie pięć zadań sukcesem. Bot zapisał wyłącznie
[release.json w 607cd36](https://github.com/elconcept/patron-build/blob/607cd36b2690b6d6e93629ddf77b94dd68baf005/release.json).
Repozytorium obrazów Docker Hub jest prywatne. Nie przeprowadzano wdrożenia.

| Wersja | Potwierdzony digest |
|---|---|
| `backend-sha-e41feee3a18c4675b9e53bdb` | `sha256:3dff92a32bda74139bb8e50b31a4c2a40e7cabca95e46c4b307fa4d2e5491df8` |
| `frontend-sha-e41feee3a18c4675b9e53bdb` | `sha256:2f51253ad93d0b13f5ca81637937ef069940a6dcd0050bf9e3028fa79c78e04d` |

## Blokada, rozwiązanie i granice zgody

Wcześniejsza suma nie obejmowała końcowych kontroli. Po niezależnym przeglądzie,
porównaniu ośmiu SHA i sprawdzeniu obu metod liczenia sumy koordynator
zaktualizował zmienną GitHub z sesji administracyjnej. Zastosowano wartość
`9912a01dc6a0007cdc57ea50af40b3c5a63e86a2042f2a111ea7ab348a4e16e9`.
`git diff 2c7a3db 0bed2eb -- changes policy patron sources.lock.json UPSTREAM-EXCEPTIONS.md`
jest pusty. Nie dodano odstępstw. Dla Patron `8516526` i siedmiu MCP
potwierdzono zgodność z bieżącymi gałęziami.

Sam workflow nie ma mechanizmu zmiany zatwierdzonej sumy.
Sesja z uprawnieniami administratora ma taką możliwość. W chwili próby
gałąź `main` nie miała wymuszonej ochrony. Ta konfiguracja nie zapewnia
niezależności właściciela od administratora wykonującego operacje GitHub.
Zasady dostępu i sekrety pozostały bez zmian.

## Dowody

- [Testy](https://github.com/elconcept/patron-build/actions/runs/52420233639/job/162154245113)
  wykonały 66 testów projektu, 2365 backendu, 301 frontendu i 1 React.
  Bez błędów. W backendzie 14 pominiętych i 5 todo.
- [Budowa i publikacja](https://github.com/elconcept/patron-build/actions/runs/52420233639/job/162155825827)
  potwierdziły HTTP, CSP, trzy konfiguracje profilu i S3 na loopbacku,
  cztery adaptery, strumienie, saldo, siedem procesów MCP i 22 narzędzia.
  Korpus UE podał stan na 4 lipca 2026. `eu-sparql` pozostał w `human_review`.
  Miejsce na runnerze zmieniło się z 85 do 77 GiB wolnego.
  O 00:59:32 UTC przeszedł ponowny test obu obrazów pobranych z Docker Hub
  po digestach. O 00:59:40 potwierdzono wersje i oba aliasy.
- [Kontrola powtórna 52421735153](https://github.com/elconcept/patron-build/actions/runs/52421735153/job/162159207853)
  o 01:02:23 UTC potwierdziła `Verified unchanged`. Porównano oba digesty
  z logiem publikacji i manifestem. Pominięto testy kompilacji, budowę i zapis
  manifestu. Jest to ręczne uruchomienie tego samego workflow co harmonogram.
- Publiczny płytki klon przeszedł `npm run verify` 66/66 i dwukrotną
  instalację 19 umiejętności. Git pozostał czysty. Na GitHubie tylko `main`.
  Alert Dependabot nr 1 odnoszący się do usuniętego w `c9db8c3` pliku
  `overlay/ocr/requirements.txt` wciąż był otwarty. Nie zamknięto go ręcznie.

## Stan i następne kroki

Wydanie dev gotowe do pobierania po digestach. Publikacja nie potwierdza
dostępności usług w docelowej sieci. Dodatkowe próby PB-020 i PB-021
obejmą lokalny backend oraz tymczasowe MinIO i komponenty Supabase
bez danych kancelarii. Pozostają ostrzeżenia opisane w [03](03-obrazy.md)
i [06](06-manifest.md).

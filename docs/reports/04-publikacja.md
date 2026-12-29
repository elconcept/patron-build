# 04 · Projekt publikacji i przegląd

29 grudnia 2026 · PB-012–014 · `6583a48`, `58f4177`, `ee710e4`, `e097b83`, `2c7a3db`

## Prace i problemy

Wprowadzono godzinową synchronizację, kontrolę czterech wyjątków,
osobne testy bez sekretów i przygotowanie publikacji prywatnej pary.
Pierwsza wersja skryptu oczekiwała niewłaściwego pola odpowiedzi Docker Hub.
Poprawiono odczyt `access_token`. Niezależny przegląd DeepSeek free wykazał,
że po awarii wysłania frontendu kolejna próba mogłaby promować nieprzetestowaną
parę. Wskazał też potrzebę kontroli sumy przed wykonaniem kodu z PR.

`e097b83` pobiera oba obrazy według digestów, testuje je razem bez
dostępu do tokenu, ponownie sprawdza wersje i gałąź przed przesunięciem
aliasów. Dla PR sumę porównuje przed uruchomieniem skryptów.

## Dowody i stan

- `npm run verify` wykonało 59 testów bez błędu, w tym 10 symulacji
  publikacji. Awaria drugiego push i nieudany test wznowionej pary
  zablokowały przesuwanie aliasów. Przeszły actionlint, ShellCheck i zizmor offline.
- `bash tools/test-patron.sh` w kontenerach slim wykonało 2365 testów
  backendu, 301 frontendu i dodatkowy test React. Backend miał 14
  pominiętych i 5 todo. Różnicę względem środowiska z Pythonem stanowiło
  10 testów wymagających interpretera.
- Pierwsza suma dla `2c7a3db` wynosiła
  `dbc927e3f56f11aeb7fea68fa26541bfd1907696d2e6856b32021a3a944ab35c`.
  Zapisano ją z sesji administracyjnej w zmiennej repozytorium.
  Administrator może zmienić zmienną. Ta kontrola wykrywa rozbieżności,
  lecz nie zapewnia rozdzielenia osób. W workflow brak zapisu tej zmiennej.

Potwierdzenie dotyczyło lokalnych testów i symulacji. Do sprawdzenia
pozostały nagłówki, wspólny manifest, publikacja w Actions i ponowny
przebieg bez budowy. Samo poprawienie testów zmienia sumę receptury.

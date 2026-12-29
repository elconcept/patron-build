# 32 · Pierwsza sprawa w przeglądarce

29 grudnia 2026 · PB-036 · [brama WWW](https://github.com/elconcept/patron-build/commit/13ff1e3ce713a2b0c7dfc53034541e4616981eaf)

W odizolowanym projekcie E2E uruchomiono prawdziwy Chromium 161
przez przypięty playwright-core 1.66.1. Przeglądarka korzystała wyłącznie
z lokalnego interfejsu oraz wspólnego originu Auth i API. Wpisano hasło
Operatora do formularza logowania. Po odpowiedzi GoTrue 200 i otwarciu
asystenta formularz nowej sprawy wysłał POST /projects przez bramę.
Po 201 interfejs otworzył szczegóły. Odświeżenie potwierdziło działającą
sesję, numer i nazwę sprawy. Porównano je z listą i szczegółami z API
z użyciem sesji uzyskanej w przeglądarce.

Na hoście brakowało libasound.so.2. Rozpakowałem bibliotekę z pakietu
dystrybucji do katalogu roboczego i udostępniłem tylko procesowi testowemu.
Pierwsze odświeżenie nastąpiło zaraz po zmianie adresu i test nie potwierdził
odczytu. Zaczekałem w teście na widoczny numer sprawy przed odświeżeniem
i ograniczyłem sprawdzenia do widocznych elementów. Nie zmieniano frontendu.

Trzy kolejne wykonania [próby web](../../tests/e2e/web.mjs) przeszły.
[Sprawdzenie API](../../tests/e2e/cases.mjs) przygotował subagent skierowany
na openrouter/free. Koordynator dodał kontrolę numeru, nazwy, właściciela
i jednokrotnego wystąpienia sprawy na liście oraz powtórzył próby.
Przeszło także 114 testów npm run verify. Pozostały 24 GiB wolnego.
Nie zapisano zrzutów ekranu ani sesji przeglądarki.

Kolejny krok to PB-037, przesłanie obrazu strony w PDF i zbadanie
rzeczywistej indeksacji. Test dotyczy lokalnej pary. Zbiorczy odbiór
wymaga jeszcze PB-035 i próby na digestach z Hub.

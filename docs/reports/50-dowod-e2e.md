# 50 · Warunek kompletności E2E

29 grudnia 2026 · PB-065 · [stan wejściowy](https://github.com/elconcept/patron-build/commit/c76ab1161b2ef043a3ee443fbbedd17e9679bf17)

Subagent openrouter/free przygotował [listę kroków](../../tests/e2e/steps.mjs)
i [testy](../../tests/steps.test.mjs). Funkcja wymaga wszystkich 19 kroków
po kolei. Ostatnim jest sprzątanie. Suma wiąże wersję, oba digesty,
commit main, numer przebiegu Actions i numer próby. Każda wartość
ma końcowy znak LF. Pochodzenie wyniku potwierdzają zależności zadań
w zatwierdzonym workflow. Sama suma jest publicznie obliczalna.

Dodatkowa próba ujawniła, że pola dziedziczone z prototypu mogły zastąpić
brakujący krok lub parametr. Ograniczyłem odczyt do bezpośrednio zapisanych
wartości i ujednoliciłem walidację parametrów wejścia i wyjścia.
Wszystkie 10 testów przeszło. Dla syntetycznego przykładu
`printf` i `sha256sum` dały ten sam wynik co Node.

To weryfikacja warunku. PB-068 musi rejestrować wyłącznie dokonane kroki,
PB-061 sprawdzić wynik przed promocją, a PB-043 potwierdzić go w Actions.

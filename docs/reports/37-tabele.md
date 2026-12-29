# 37 · Przegląd tabelaryczny w trybie serwerowym

29 grudnia 2026 · PB-056 · [plan i umiejętności](https://github.com/elconcept/patron-build/commit/5ad4a4941b3ac35861ed090f5faf42ded29acea1)

[Test](../../tests/e2e/tables.mjs) odczytuje jako dane akapity obu
fikcyjnych umów z [próby upstreamu](../../patron/backend/scripts/smoke-surfaces.ts).
Generuje w obrazie dwa pliki Word, przesyła je przez API sprawy i sprawdza
obecność wektorów w PostgreSQL. Osobno tworzy i odczytuje własny przepływ
tabelaryczny. Model pochodzi z profilu Operatora. Uruchomiono odpowiednik
scenariusza na Supabase. Sam skrypt upstreamu startuje oddzielny backend
SQLite z wyłączonymi wektorami.

## Wykryte problemy

Pierwszy przebieg dał osiem komórek w stanie done i poprawne powierzchnie,
ale obie nazwy najemców miały wartość Not Found. Sprawdzono rzeczywiste
maskowanie i odtwarzanie nazw w Patronie. W pytaniu poproszono o przepisanie
tokena organizacji przy roli najemcy. Zachowano pseudonimizację. Dodano
kontrolę wszystkich ośmiu wartości i sprawdzono oddzielnie osiem przypadków
z brakującym wynikiem. W kolejnej próbie jeden dokument miał cztery komórki
error mimo poprawnego statusu HTTP. Test odmówił zaliczenia.

## Wynik pełnego powtórzenia

Nowe przesłanie dokumentów i oba generowania zakończyły się poprawnie.
Potwierdzono nazwy obu najemców, powierzchnie 86,5 i 412 m², stawki
24,50 oraz 15,90 EUR za m² i zabezpieczenia obu umów. Wszystkie osiem
cytatów miało w tym przebiegu status verified. Sprawdzono osobny przegląd
skanu PDF bez warstwy tekstowej, kwotę 4287 zł i dosłowny zweryfikowany
cytat ze strony 1. Obie tabele miały zgodne wyniki w SSE, historii
i audycie. Test wymaga poprawnych wartości oraz audytu cytowań w obu
tabelach. Dla skanu wymaga też verified konkretnego cytatu.

Przeszło 114 testów npm run verify i HARDGATE. Są to próby lokalne.
Trwają weryfikacja czterech instrukcji asystenta i jedenastu szablonów
tabel oraz przygotowanie pełnego odbioru z Hub.

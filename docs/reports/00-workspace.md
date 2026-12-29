# 00 · Historia, środowisko i plan

28 grudnia 2026 · Stan po `e140216`

## Prace i problemy

Siedem dawnych gałęzi zawierało fragmenty wdrożenia i niespójne poprawki.
Scalono ich historię w `65f35c8` bez ponownego nałożenia tamtych zmian.
Usunięto ich referencje. Commit `c9db8c3` usuwa stare nakładki i automatyzację
wdrożenia, dodaje submoduł, instrukcje i rejestr zgód. W `e140216` dodano
lokalne procedury dla czterech klientów, plan i cztery kamienie milowe.
[Porównanie narzędzi i źródła](../workspace.md) wyjaśniają wybór Backlog.md
2.1.1, Superpowers 7.1.0, dwóch umiejętności Docker i ról recenzenta.

## Dowody i stan

- `git show -s --format=%P 65f35c8` pokazuje poprzednią gałąź główną
  i siedem zachowanych końcówek. `git ls-remote --heads origin` wykazał
  wyłącznie `main`.
- Powtórne `npm run setup` w świeżym klonie potwierdziło działanie instalatora.
  Do lokalnych 15 procedur Superpowers i 2 Docker dochodzą 2 procedury projektu.
- Podzadania zlecano modelowi `opencode/deepseek-v4.1-flash-free`.
  Koordynator odpowiada za akceptację, Git i czynności z uprawnieniami.

Do wykonania pozostały kontrakt zmian, budowa, testy i publikacja.
Starsze eksperymenty nie są źródłem zgody na zmiany w Patronie.

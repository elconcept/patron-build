# 40 · Odbiór wersji z Docker Hub

29 grudnia 2026 · [stan przed podziałem zadań](https://github.com/elconcept/patron-build/commit/8920c994b0bc607c5d9d24d516a57ff2afe95463)

Podzieliłem [plan](../../backlog/docs/Plan-Compose-i-E2E.md) w Backlog.md.
Kontrola wykazała, że dodane skrypty runtime i Compose nie wchodzą
jeszcze do zewnętrznej sumy. Wersja frontendu używa HTTPS. Próby na
lokalnym HTTP nie dają dowodu dla takiej kompilacji. Dodatkowo po
przerwaniu wysyłki trzeba sprawdzić w E2E dokładnie tę parę, która
oczekuje w rejestrze na przesunięcie aliasów.

PB-059 weryfikuje sumę. PB-060 sprawdza adres HTTPS w izolacji. PB-061
oddziela wysyłkę od promocji po weryfikacji. PB-062 spina testy i sprzątanie.
PB-063 umożliwia sprawdzenie sześciu serwerów podczas oczekiwania na
Repertorium. Pozostałe dwa i kompletny zestaw są wymagane w PB-040.

Sprawdziłem graf zależności CLI dla PB-040 i PB-043 oraz różnice planu.
Wszystkie pięć kart ma własne AC, DoD i zakres plików. Jest to etap
planowania. Do odbioru potrzebne są jeszcze testy i potwierdzony przebieg
Actions. Ustawienia wydawcy oraz uprawnienia pozostają bez zmian.

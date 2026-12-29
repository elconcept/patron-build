# 26 · Miejsce na budowanie i testy

29 grudnia 2026 · PB-052 · [stan przed etapem](https://github.com/elconcept/patron-build/commit/66e733a1c73112fc7731c6ccbabab973da51ec5a)

Na lokalnym systemie plików zostało 7,2 GiB. Ustaliłem rozmiary obrazów,
wolumenów i poszczególnych rekordów przez `df`, `docker system df` i
`docker buildx du --verbose`. Wskazane przez użytkownika zasoby NFS
były dostępne. W prywatnym katalogu roboczym na udziale zapisałem
skompresowany eksport dwóch lokalnych obrazów referencyjnych PB-028.
Przed usunięciem ich lokalnych tagów sprawdziłem integralność zstd,
obie nazwy w manifest.json i identyfikatory źródłowe.

Usunąłem zbędny pobrany egzemplarz E5 po porównaniu SHA-256 z recepturą,
warstwy próbnych wersji obrazów i cache kompilacji MinIO. Każde
`docker buildx prune` miało filtr konkretnego ID oraz poprzedzającą
kontrolę pochodzenia i braku współdzielenia. Pominąłem działający
zestaw, wolumeny, pliki konfiguracyjne i inne projekty.

Po sprzątaniu było 24 GiB wolnego. Dziewięć usług Compose było zdrowych,
a identyfikatory tabeli indeksu pozostały takie same. Była to operacja
lokalna, bez zmiany obrazów w rejestrze i bez przebiegu Actions.

Przed następną dużą lokalną kompilacją sprawdzam dostępność udziału
i wolne miejsce, z roboczą rezerwą 14 GiB na tym hoście. Po kompilacji
powtarzam pomiar. Samo przeniesienie katalogu roboczego na NFS nie zmienia
lokalizacji warstw demona Docker. Kolejne etapy obejmują odbiór indeksu
PostgreSQL i uruchomienie kompletnego Compose.

# 42 · Sprawdzenie cytatu z SAOS

29 grudnia 2026 · PB-041 · [stan wejściowy](https://github.com/elconcept/patron-build/commit/bbeba612758a99217e2503359564cead2c3009c3)

Wyszukanie pierwszej zaproponowanej sygnatury w SAOS dało pustą listę.
Wyszukanie słowa „spread” z filtrem Sądu Najwyższego dało
[wyrok I CSK 1049/14](https://www.saos.org.pl/judgments/244282).
Po potwierdzeniu treści uzasadnienia [próba](../../tests/e2e/surfaces.mjs)
przekazuje modelowi wyłącznie ID i opis poszukiwanego zdania. Sprawdza
narzędzie, sygnaturę, dokładny tekst klauzuli o kursie NBP, zgodność
karty i wyniku z historią oraz audyt. Dwie rozmowy przez openrouter/free
na lokalnym stosie dały cytat zgodny ze źródłem. Dla próby kontrolnej
odległość od tekstu wyniosła zero. Jedna karta, jeden cytat i jeden
werdykt zielony. Dziesięć zmian wyniku odrzucono.

Oryginalny smoke:surfaces uruchamia własną bazę desktopową bez wektorów.
Dla serwera z Supabase porównałem scenariusze z wynikami prób lokalnych.

| Scenariusz | Potwierdzenie |
|---|---|
| Dwie umowy, indeks, wypełnienie tabeli i własny przepływ | [PB-056](37-tabele.md) |
| Katalog i narzędzia asystenta oraz szablony | [PB-057](38-workflow.md), [PB-058](41-szablony.md) |
| Utworzenie DOCX, rewizja i zatwierdzenie | [PB-042](35-docx.md) |
| Orzecznictwo i weryfikacja cytatu | Próba SAOS powyżej |
| Redakcja przez trzy wbudowane umiejętności | [PB-055](36-skille.md) |

Sprawdziłem sześć braków na liście zakończonych prób i dwie zmiany
scenariuszy upstreamu. Każda przerwała odbiór. Są to osobne wyniki
lokalne. PB-062 połączy je w jeden przebieg, PB-043 wymaga dowodu z Hub.

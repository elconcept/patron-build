# 47 · Rzeczywiste odpowiedzi sześciu MCP

29 grudnia 2026 · PB-063 · [stan wejściowy](https://github.com/elconcept/patron-build/commit/0c14e98257bcf6da3c836477be56940926595306)

[Próba](../../tests/e2e/reads.cjs) używa modułu MCP gotowego backendu
i wywołuje `runMcpTool`. W pierwszych próbach CBOSA zamykała połączenie
także przy odczycie źródła poza Patronem. O 23:32 UTC odpowiedź wróciła.
Potwierdziłem sygnaturę z tytułem w [CBOSA](https://orzeczenia.nsa.gov.pl/doc/7E50984BB7).
Obie kolejne próby w lokalnym Compose potwierdziły wszystkie sześć odpowiedzi.

| Operacja | Weryfikowany fakt |
|---|---|
| saos__get_judgment | SN, I CSK 1049/14, ID 244282 |
| nsa__get_judgment | III OSK 1377/23, dokument 7E50984BB7 |
| isap__get_act | DU/1964/93, Kodeks cywilny |
| krs__get_entity | KRS 0000028860, ORLEN SPÓŁKA AKCYJNA |
| eu-compliance__eu_article | RODO art. 33, 72 godziny, CELEX 32016R0679 |
| eureka__get_interpretation | Interpretacja 726860, sygnatura 0113-KDIPT1-3.4012.999.2026.2.KF, VAT i komornik |

Subagent openrouter/free przygotował część [testów](../../tests/reads.test.mjs).
Dodałem próby błędów protokołu, nazw, metadanych i źródeł. Zła sygnatura
i podwójna rejestracja narzędzia początkowo przechodziły. Po zaostrzeniu
porównań przeszło 16 testów. Wyjściem próby są tylko nazwy i wartości
logiczne. Wynik dotyczy lokalnej pary. Dwa serwery z decyzją Operatora
oraz łączna próba ośmiu odpowiedzi pozostają w PB-066 i PB-040.

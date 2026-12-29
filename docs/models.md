# Dobór modeli do pracy z aktami

Stan na 29 grudnia 2026, PB-044. Proponuję sześć pozycji w selektorze.
Astra 6.3, Opus 5.6 i Gemini 4 mają pozostać stałe. Dodatkowe pozycje to
DeepSeek V4.1 Flash, GLM 5.3 i Grok 4.7. W bezpłatnych pulach warto zacząć
od **GLM 5.3** dla wyszukiwania prawa i **Muse Ember 1.1** dla pracy na plikach.
Dostęp do Groka wymaga potwierdzenia przydziału. Do odbioru obrazów nadal
służy wyłącznie `openrouter/free`.

## Co mierzą dostępne testy

Wyniki procentowe [Vals AI](https://www.vals.ai/) z 20 grudnia dla
[LegalBench](https://www.vals.ai/benchmarks/legalbench) i 22 grudnia dla
[Legal Index](https://www.vals.ai/benchmarks/legal_index),
[Legal Research Bench v2](https://www.vals.ai/benchmarks/legal_research)
oraz [HLAB-Vals-1.1](https://www.vals.ai/benchmarks/hlab).
Kreska oznacza brak wyniku dla danego wariantu.

| Model | LegalBench | Legal Index | Badanie źródeł | Praca na plikach |
|---|---:|---:|---:|---:|
| GPT-6.3 Astra | 89,12 | 75,46 | 58,17 | 17,08 |
| Claude Opus 5.6 | — | 75,01 | 58,65 | 6,67 |
| Gemini 4 Neon | — | 80,75 | 63,46 | 19,58 |
| Gemini 4 Carbon | — | 79,98 | 63,94 | 17,50 |
| Gemini 4 Argon | 88,30 | 79,68 | 62,98 | 27,08 |
| Gemini 4 Hydrogen | — | 76,44 | 61,06 | 11,25 |
| GLM 5.3 | 84,84 | 76,89 | 55,29 | 14,58 |
| GLM 5.3 Flash | 83,93 | 71,40 | 47,60 | 10,42 |
| Grok 4.7 | 84,39 | 75,01 | 53,85 | 18,33 |
| DeepSeek V4.1 Flash 1017 | — | 74,14 | 50,96 | 14,17 |
| DeepSeek V4.1 Flash 1214 | — | 72,24 | 44,23 | 15,83 |
| Muse Ember 1.1 | — | 76,94 | 50,00 | 27,92 |
| Muse Ember | — | 75,87 | 51,44 | 25,00 |
| Hy4 | — | — | — | 12,50 |
| Hy4 Flash | — | — | — | 5,42 |

LegalBench mierzy rozumowanie prawnicze. Legal Index waży zadania według
struktury pracy kancelarii amerykańskich. [Badanie źródeł](https://arxiv.org/abs/2610.00609)
obejmuje wyszukiwanie i sprawdzanie autorytetów prawnych w USA. W tabeli
podano wyniki wersji v2, oddzielnie od wyników z publikacji. HLAB sprawdza
operacje na plikach biurowych z narzędziami bez internetu. Nawet najlepszy
wynik w tej próbie to 27,92%. Weryfikacja XML, zmian i liczb w DOCX
pozostaje potrzebna. Astra for Law to osobny model. Wynik LegalBench 83,28%
dla DeepSeek nie wskazuje rewizji, a 83,76% dla Hy4 dotyczy Preview.

W sprawdzonych polskich publikacjach brakuje porównania wszystkich tych
wersji. [PoliRAG-Bench](https://arxiv.org/abs/2612.19069) uwzględnia
odpowiedzi, odmowy i cytowanie. [CRAwLeR-PL](https://arxiv.org/abs/2606.21676)
bada odesłania między przepisami. [Badanie 300 pytań egzaminacyjnych](https://arxiv.org/abs/2608.30929)
pokazuje różnicę między pozycją przepisu w wynikach a trafnością cytatu.
W [próbie egzaminu KIO](https://arxiv.org/abs/2511.04205) oceny modeli
odbiegały od ocen komisji. Przed przyjęciem kolejności dla polskiego prawa
trzeba sprawdzić w Patronie sygnaturę, dosłowny cytat i stronę, zachowanie
liczb przy redakcji oraz zapis zmian w Wordzie.

## Katalog i proponowana kolejność

[Publiczny katalog OpenRouter](https://openrouter.ai/api/v1/models) deklaruje
`tools`, `tool_choice` i `reasoning` dla poniższych ID. Okna są podane w tokenach.
Przy przełączeniu trzeba uwzględnić rozmiar całej historii i wyników narzędzi
oraz miejsce na odpowiedź. Katalog usługi i wynik `opencode models` dla
CPA potwierdzają nazwy. Dostępność puli, tryb rozumowania i realny limit
dla konkretnego klienta wymagają próby po odbiorze E2E.

| ID w OpenRouter | Okno |
|---|---:|
| `openai/gpt-6.3-astra` | 1 050 000 |
| `anthropic/claude-opus-5.6` | 1 000 000 |
| `google/gemini-4-neon`, `google/gemini-4-carbon`, `google/gemini-4-hydrogen`, `google/gemini-4-argon` | 1 048 576 |
| `deepseek/deepseek-v4.1-flash`, warianty `-1017` i `-1214` | 1 048 576 |
| `z-ai/glm-5.3:free`, `z-ai/glm-5.3-flash`, `meta/muse-ember-1.1`, `tencent/hy4-flash` | 1 048 576 |
| `x-ai/grok-4.7` | 500 000 |
| `openrouter/free` | 200 000 |

Dla każdego szczebla najpierw sprawdź wszystkie odrębne przydzielone pule
tego samego modelu. Różne pisownie ID mogą prowadzić do jednego przydziału.
Użyj najwyższego obsługiwanego poziomu rozumowania w danej puli.
Poniżej podano ID widoczne w katalogu CPA bez prefiksu klienta.

| Pozycja w Patronie | Kolejność przed wspólną pulą bezpłatną |
|---|---|
| Astra 6.3 | `gpt-6.3-astra` → `gpt-6.2-astra` → `gpt-6-astra` → `gpt-6.2-sol` → `gpt-6.1-sol` → `gpt-6-sol` → zgodne przydziały Copilota |
| Opus 5.6 | `claude-opus-5-6` → `claude-opus-5-5-high` → pozostałe Opus → `claude-sonnet-5-6` → `claude-sonnet-5-5-high` → pozostałe Sonnet. W każdym kroku uwzględnij dostępne pule Anthropic i Antigravity |
| Gemini 4 | `gemini-4-neon-xhigh` → `gemini-4-carbon-high` → `gemini-helium-xhigh` → `gemini-helium-high` → `gemini-4-hydrogen-high` → `gemini-flash-latest` |
| DeepSeek V4.1 Flash | `deepseek/deepseek-v4.1-flash-1017` → `deepseek/deepseek-v4.1-flash-1214` → `deepseek-v4.1-flash-free` |
| GLM 5.3 | `z-ai/glm-5.3` → `z-ai/glm-5.3:free` → `z-ai/glm-5.3-flash` → `glm-5.3-flash-free` |
| Grok 4.7 | `grok-4.7` i sprawdzone pule tego samego modelu. Brak potwierdzenia bezpłatnego Groka |

Helium ma odrębne ID. Nie przypisuję mu wyników Gemini 4. W katalogu
są pozycje Copilota, lecz ich zgodność z Astra i Sol wymaga potwierdzenia.
Dla typowego badania źródeł proponuję kolejno `z-ai/glm-5.3:free`,
`muse-ember-1.1-free`, `deepseek-v4.1-flash-free`, `glm-5.3-flash-free`
i `hy4-flash-free`. Przy pracy na plikach pierwszeństwo ma Muse Ember 1.1.
Na końcu można rozważyć routery `openrouter/free` i `kilo-auto/free`,
jeśli przyjmują wymagany kontekst i narzędzia. Router nie gwarantuje modelu.

Przełączenie po wyczerpaniu przydziału powinno pozostawić w audycie
rzeczywisty model. Po odebraniu fragmentu odpowiedzi albo wywołaniu
narzędzia zapisującego dane przerwij próbę. Automatyczne odtworzenie
takiego żądania mogłoby utworzyć drugi dokument.

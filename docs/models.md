# Dobór modeli do pracy z aktami

Stan na 30 grudnia 2026, PB-044 i PB-073–074. Lokalne trasy CPA dla
Patrona obejmują trzy modele główne i trzy dodatkowe. Selektor wyświetla
pełny identyfikator z konfiguracji. Przy wyczerpaniu puli pod tym samym
ID może odpowiedzieć inny model. Sprawdź dostawcę i model wykonujący
żądanie w widoku Usage wtyczki Model Router. Do odbioru obrazów w CI
służy wyłącznie `openrouter/free`.

## Aktywne trasy lokalne

| ID dla Patrona | Kolejność przed wspólną rezerwą |
|---|---|
| `gpt-astra-6.3` | Astra 6.3 → 6.2 → 6 → Sol 6.2 → 6.1 → 6 → Copilot Fusion Standard |
| `claude-opus-5.6` | Opus 5.6 → Opus 5.5 → Sonnet 5.6 → Sonnet 5.5. Dla 5.5 uwzględnij też Antigravity High |
| `gemini-4` | Neon XHIGH → Carbon HIGH → Helium XHIGH i HIGH → Hydrogen HIGH → Flash 3.8 i Flash Latest |
| `openrouter/patron/deepseek-v4.1` | DeepSeek V4.1 Flash 1017 → dostępne pule DeepSeek V4.1 Flash Free |
| `openrouter/patron/glm-5.3` | GLM 5.3 Free → GLM 5.3 Flash → GLM 5.3 Flash Free |
| `openrouter/patron/grok-4.7` | Grok 4.7 → 4.6 → 4.5 |

Patron usuwa pierwszy człon `openrouter/` przed przekazaniem ID do CPA.
Trzy ostatnie pozycje korzystają z adaptera zgodnego z Chat Completions.
Pozostałe stosują własne protokoły. Zachowaj również ID pomocnicze
`google/gemini-3-flash-preview` dla tytułów i `gemini-3-flash-preview`
dla tabel. Ich dobór pozostaje w kodzie Patrona.

Na danym poziomie CPA wykorzystuje kolejne dostępne poświadczenia,
a następnie przechodzi do następnego celu. Dostawca, model i poziom
rozumowania są określone w [Model Router](https://github.com/markhuangai/cpa-plugin-model-router).
Równorzędne przydziały obsługuje wbudowana rotacja z utrzymaniem sesji.
Limit dodatkowych rund wynosi zero. Po rozpoczęciu odpowiedzi nie
ponawiaj operacji. Po wyczerpaniu całej trasy oczekuj HTTP 503.
Błędy danych wejściowych 400 i 422 zatrzymują pracę. Wyjątkiem jest
rozpoznany przez router brak modelu u dostawcy.

Wspólna rezerwa obejmuje kolejno GLM 5.3 Free, Muse Ember 1.1 Free,
DeepSeek V4.1 Flash Free, GLM 5.3 Flash Free, Hy4 Flash Free, Nemotron
3 Ultra 550B, Nemotron 3.5 Super VL, Flint 1.1 i Kilo Auto Free. Pomijaj
wcześniej sprawdzone pary dostawcy i modelu. Różne integracje mogą
współdzielić limit. Jeden wynik testu nie gwarantuje następnego przydziału.
Próby udokumentowano w [raporcie 56](reports/56-routing-cpa.md).

| Profil wykonawcy | Pierwsze cele |
|---|---|
| `agent-work` | Vertex Hydrogen HIGH, Flash 3.8 HIGH |
| `agent-review` | Vertex Neon XHIGH, Carbon HIGH, Hydrogen XHIGH |
| `agent-fast` | Vertex Flash 3.8 HIGH, Hydrogen HIGH |
| `agent-helium` | AI Studio Helium HIGH, następnie Vertex Hydrogen HIGH |

Po wykorzystaniu priorytetowych przydziałów profile mają dostęp do
AI Studio oraz wspólnej rezerwy agentów obejmującej Grok, Codex i pule
bezpłatne. Profil wykonawcy wybiera się w kliencie. Zmiana kolejności
celów odbywa się w CPA. Konfiguracja klienta i klucze pozostają prywatne.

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

## Rozmiar kontekstu i katalogi dostawców

[Publiczny katalog OpenRouter](https://openrouter.ai/api/v1/models) deklaruje
`tools`, `tool_choice` i `reasoning` dla poniższych ID. Okna są podane w tokenach.
Przy przełączeniu trzeba uwzględnić rozmiar całej historii i wyników narzędzi
oraz miejsce na odpowiedź. Katalog usługi i wynik `opencode models` dla
CPA potwierdzają nazwy. Wartości zależą od źródła. Natywny katalog Codex
dla `gpt-6.3-astra` ma okno domyślne 272 000, maksymalne 872 000 i limit
wyjścia 128 000. Dla nowej trasy nie zakładaj, że każdy poziom zapasowy
obsłuży ten sam kontekst.

| ID w OpenRouter | Okno |
|---|---:|
| `openai/gpt-6.3-astra` | 1 050 000 |
| `anthropic/claude-opus-5.6` | 1 000 000 |
| `google/gemini-4-neon`, `google/gemini-4-carbon`, `google/gemini-4-hydrogen`, `google/gemini-4-argon` | 1 048 576 |
| `deepseek/deepseek-v4.1-flash`, warianty `-1017` i `-1214` | 1 048 576 |
| `z-ai/glm-5.3:free`, `z-ai/glm-5.3-flash`, `meta/muse-ember-1.1`, `tencent/hy4-flash` | 1 048 576 |
| `x-ai/grok-4.7` | 500 000 |
| `openrouter/free` | 200 000 |

Do porównań rezerw na polskich aktach używaj tylko syntetycznych próbek.
Oceniaj również zapis zmian, poprawność cytatu, wskazanie strony i zachowanie
liczb. Wykonanie narzędzia wymaga osobnego sprawdzenia wyniku po drugiej turze.

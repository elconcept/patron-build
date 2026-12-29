# 25 · Weryfikacja wydania z Docker Hub

29 grudnia 2026 · PB-051 · [manifest](https://github.com/elconcept/patron-build/blob/852b03e56e0fffef8ee45dd1e31fd9113649c9df/release.json) · [publikacja](https://github.com/elconcept/patron-build/actions/runs/52441616115/attempts/1)

## Pochodzenie i dostęp

GH CLI potwierdził obecność sekretu Actions DOCKERHUB_TOKEN używanego przez
workflow. GitHub nie zwraca jego wartości. Nie nadpisano go ani nie dodano
kolejnej kopii. Wskazane przez właściciela poświadczenie pozwoliło uzyskać
krótkotrwałe uprawnienie pull do repozytorium obrazów. Sprawdzono skróty
pobranych manifestów, zgodność tagów wersji sha-480683f4437822e9d986ad88
i lokalne identyfikatory po pobraniu obu obrazów przez digest.

| Komponent | SHA-256 |
| --- | --- |
| backend | `dda4d93373984afd6454e31e6a867edb7c14e3865b4defbfccca803b043ae3be` |
| frontend | `9204592c7c129773af52f54f8ebbb242c8927e8468051233a5e17f94fc5a8b4a` |

## Próby na tej parze

Lokalne uruchomienie oryginalnego zestawu tools/smoke.sh z commita
[4b91bb4](https://github.com/elconcept/patron-build/commit/4b91bb4b83860b3b39f2d24a0ea5a81d91566879)
przeszło. Działa HTTP i CSP, integracje na pętli zwrotnej, testy adapterów
i kontrola siedmiu MCP. Przed akceptacją eu-sparql Patron rejestruje
22 narzędzia. Dodatkowa sonda PB-028 bez sieci wykazała brak config.json
modelu E5, brak OCR i Tesseracta, jeden fragment, zero wektorów i brak
trafienia semantycznego. Kod modelu i sqlite-vec są w obrazie.

## Stan

Skuteczność zmian potwierdzono dotąd w lokalnych kompilacjach
[PB-048](22-model-e5.md) i [PB-049](24-ocr.md). Przed odbiorem następnej
pary potrzebna jest weryfikacja indeksu PostgreSQL, pełnego stosu
i zatwierdzenie receptury. PB-043 sprawdzi wydanie z Hub. Ten etap
nie zmienił żadnego tagu zdalnego.

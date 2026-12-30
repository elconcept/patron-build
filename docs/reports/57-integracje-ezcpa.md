# 57 · Integracje EZCPA

30 grudnia 2026 · PB-075 · [stan wejściowy](https://github.com/elconcept/patron-build/commit/d9678863f3eb8b95b213c7bbcf5e7a62f7a298ac)

W EZCPA 0.3.163 użyłem zwykłych operacji Apply i Update. Doinstalowałem
integrację Pi. Po zapisie 9 z 9 wykrytych klientów miało prawidłowy profil,
zgodny katalog i aktywne połączenie według GUI. [Instrukcja](../workspace.md)
opisuje powtórzenie i wycofanie zmian. Integracje Copilot i Antigravity CLI
wymagają uruchomienia z poświadczeniami przekazanymi przez integrację.
Nie sprawdzałem interaktywnej sesji każdego z dziewięciu klientów.

Poprzednie użycie szablonu usunęło hooki i sekcję MCP. Przywróciłem trzy
grupy hooków Claude i działające lokalne połączenie OpenCode. Wygenerowanie
przykładu poleceniem OpenCode 2.7 potwierdziło składnię `mcp.servers`.
Powtórne Update obu klientów zachowało ustawienia. Stary samodzielny wpis
LEX zwrócił 401, więc pozostał w kopii. Portal LEX odpowiada przez T3.
Wspólny katalog T3 ma pięć aktywnych integracji MCP.

Nowy proces Codex odrzucał odświeżenie OAuth. Sprawdziłem działanie
trybu API w osobnym katalogu, zapisałem prywatną kopię poświadczeń
i zmieniłem sposób dostępu przez EZCPA. Odczyty konta, katalogu i konfiguracji
przeszły. T3 widzi gotowy Codex i nowe role. Osobny adapter Gemini CLI
w T3 nadal żąda logowania Google. Ten adapter nie jest potrzebny do Vertex.

W próbach przez CPA wszystkie cztery protokoły zwróciły poprawną nazwę
narzędzia i argument. W dwóch przypadkach krótki limit czasu klienta
przerwał próbę. Z ograniczeniem długości odpowiedzi i dłuższym czasem
obie się powiodły. Po przeładowaniu katalogu OpenCode w T3 profil
`agent-work` wykonał zadanie PB-068 przez Vertex Hydrogen HIGH.
Nowe testy odtworzyły błąd sygnału podczas synchronicznej operacji
i problem z nietypowymi wyjątkami. Naprawa należy do PB-068.

Zmiany dotyczą stacji roboczej. Zapisy, klucze i kopie pozostają poza Git.
Do sprawdzenia pozostały izolacja klienta Patron i sześć tras z obrazu.
Bez nowej publikacji, wdrożenia i dostępu runnera.

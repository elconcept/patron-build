# 52 · Publiczne wejścia inicjalizacji przy umask 077

30 grudnia 2026 · PB-071 · [stan wejściowy](https://github.com/elconcept/patron-build/commit/6d10f49905ffba8b3d5f954ceeb70ea9bf9c44a0)

Na pustym wolumenie przy `umask 077` PostgreSQL zgłosił Permission denied
dla `98-webhooks.sql`. Host utworzył pliki 0600 mimo deklaracji 0644.
W drugim projekcie przy masce 022 baza i brama wystartowały. Porównanie
wykluczyło błąd w treści SQL. Żadnej z tych baz nie naprawiano po starcie.

[Generator wejść](../../runtime/db/inputs.mjs) tworzy prywatny plik
tymczasowy i ustawia mu 0644 przed dowiązaniem do docelowej ścieżki.
Dotyczy to skontrolowanego schematu oraz publicznych plików Supabase.
Katalog próby pozostaje prywatny. Skrypt zachowuje uprawnienia
istniejących plików i odrzuca podmienione dane.

[Test regresji](../../tests/compose.test.mjs) najpierw zwrócił 0600 zamiast
0644. Po zmianie przy masce 077 przeszło 20 testów Compose i konfiguracji,
w tym 0600 dla sekretów. Lokalny Compose z PB-067 wystartował z nowym
wolumenem. PostgreSQL potwierdził sumę schematu w obu profilach. Sprzątanie
usunęło zasoby testu. Nie zmieniano uprawnień SQL ani obrazów.
Odbiór kandydata z Docker Hub pozostaje w PB-043.

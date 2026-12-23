# Gang Case Konfigurator

Aplikacja Fabryki Dźwięku do układania gotowych wkładów ze sprzętem w case'ach.

**Strona:** https://filipcepiga.github.io/gang-case-konfigurator/ (tylko po zalogowaniu)

## Jak działa

Strona to jeden plik `index.html` bez żadnych danych firmy. Projekty, sprzęt i zdjęcia są w prywatnym repozytorium i wczytują się dopiero po zalogowaniu. Klucz do niego jest zaszyfrowany hasłami kont w `logowanie.json` (PBKDF2 i AES-GCM). Uprawnień ról pilnuje sama aplikacja, więc konta są dla zaufanych osób z firmy. Konta i hasła ustawia Admin w zakładce „Konta”.

**To repozytorium jest publiczne. Nie wgrywaj tu danych, zdjęć ani projektów.**

## Zmiany w kodzie

Kod jest w katalogu `src/`. Po zmianach uruchom `python3 build.py`, a potem zatwierdź nowy `index.html`.

Użyte biblioteki: jsPDF (MIT), krój Inter (SIL OFL, `src/fonts/OFL.txt`).

## Wersja dla CRM (gałąź crm-integracja)

`python3 build.py --crm wynik.html` składa edytor, który działa wewnątrz CRM: logowanie i dane daje CRM, w pliku nie ma obsługi klucza GitHub (`src/crm.js` zastępuje `src/cloud.js`). Zwykłe `python3 build.py` nadal tworzy stronę działającą jak dotąd.

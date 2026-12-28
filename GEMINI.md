# Reguły projektu SALON-REZERWACJE

- Po każdym wprowadzeniu zmian w kodzie lub konfiguracji tego projektu:
  1. Zweryfikuj build (`npm run build`).
  2. Uruchom `npm run sync -- -Message "<krótki opis zmian>"`, aby automatycznie zatwierdzić i wypchnąć zmiany na GitHuba (`origin main`), co uruchamia wdrożenie podglądu na https://michalmotor123.github.io/SALON-KALENDARZ/.

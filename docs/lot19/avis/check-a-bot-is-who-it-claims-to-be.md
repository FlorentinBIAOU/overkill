ACCEPTÉE

# Relecture D, 22 décembre 2026

## Exécuté

- `node scripts/test-snippets.mjs <id>` : vert. `check-figures`, `check-raisons` et `check-content` sont rouges dans le dépôt, mais aucune ligne ne vise cette fiche ; les autres contrôles de contenu sont verts. Zone d’essai exécutée en français et en anglais.
- Quatorze visiteurs avec le DNS réel, dans les deux langages, verdicts et raisons identiques :
  - confirmés : Googlebot depuis `66.249.66.1`, `66.249.79.35` et `2001:4860:4801:10::1`, Googlebot-Image depuis `66.249.66.2`, bingbot depuis `157.55.39.1` et `40.77.167.1`, Applebot depuis `17.241.208.161` ;
  - non confirmés : Googlebot annoncé depuis `1.1.1.1`, `9.9.9.9`, `34.90.0.1` (Google Cloud) et `203.0.113.10` ; bingbot depuis `8.8.8.8` ;
  - indéterminé : DuckDuckBot sans liste ; aucune prétention : Firefox.
- Point de rupture et témoin rejoués, avec le double et avec le DNS réel.
- Relevé DNS refait : `34.90.0.1` rend `1.0.90.34.bc.googleusercontent.com`, qui se résout vers `34.90.0.1`.
- Sources ouvertes : Google (deux pages), Bing, Apple (4 septembre 2026), DuckDuckGo, IETF (révision 01 du 29 octobre 2026), trustbot 1.1.0, is-crawler 1.6.1. Elles disent ce qu’on leur fait dire ; le paquet publié de trustbot contient bien `googleusercontent.com` dans ses domaines de Google.

La latence n’a pas été remesurée. Le français et l’anglais disent la même chose.

## Remarque

- PyPI présente is-crawler 1.6.1 comme abandonné : « Deprecated: use uaid ». La source le cite comme un outil courant « avec sa dépendance uaid » ; mieux vaut le dire, ou citer uaid.

ACCEPTÉE

## Exécuté

Aucune commande analysée par la fiche n’a été lancée : seules des chaînes ont été passées à `decide()`.

- `node scripts/test-snippets.mjs <id>` (vert), les contrôles du dépôt (rien sur cette fiche), la zone d’essai en français et en anglais, et mes entrées dans les deux langages.
- Vingt-trois commandes à moi : décisions identiques en Python et en JavaScript. Demandent confirmation : `git commit`, `docker compose down -v`, `git branch -D main`, `find … -delete`, `find … -exec rm {} +`, `ls && rm -rf dist`, `git diff --ext-diff`. Autorisées : `git status`, `ls -la src`, `head -n 20 app.log`, `pytest tests/test_api.py -k login -v`. Aucune commande destructrice de cette liste ne passe.
- Chiffres publiés : dix motifs et douze écritures, comptés et rejoués par les tests ; « npm test » échappe bien aux deux listes.
- Sources ouvertes : les trois pages de Claude Code, pytest, git diff, npm test, Python subprocess, plus OWASP et GTFOBins. Les citations y sont.

## Remarques

- `git diff HEAD~1 -- src/app.js`, écriture courante, demande confirmation : « -- » n’est accepté que pour `npm test`. C’est sûr, seulement gênant.
- Les douze écritures sont choisies contre la liste d’interdits, et la fiche le dit : ce n’est pas un taux.

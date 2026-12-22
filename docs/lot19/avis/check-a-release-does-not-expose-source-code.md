ACCEPTÉE

## Exécuté

- `node scripts/test-snippets.mjs <id>` (vert), les contrôles du dépôt (rien sur cette fiche), la zone d’essai en français et en anglais, et mes entrées dans les deux langages.
- Dix-sept fichiers à moi (carte dans un `.js` et un `.css`, carte préfixée, carte encodée en URL, `.env.local`, etc.) et onze dossiers réels. Les neuf dossiers de ce dépôt cités au relevé (zod 332, ajv 106 et 106, astro 10, les autres à zéro) donnent les mêmes nombres, dans les deux langages.
- `npm pack --dry-run` hors ligne sur un paquet factice sans champ « files » : `.env` est bien dans l’archive, comme l’affirme le verdict.
- Sources ouvertes : InfoQ, npm (package.json et developers), ECMA-426, webpack, Gitleaks. Les citations y sont ; la liste de npm ne nomme pas `.env`.

Le point de rupture et son témoin sont démontrés, et les deux langues concordent.

## Remarques

- Écart entre langages : une carte en base64 dont les « = » de fin manquent est décodée en JavaScript (« source map carrying original source ») et rendue « inline source map that could not be read » en Python. Le fichier est signalé des deux côtés, d’où l’absence de refus.
- `.sass`, `.go`, `.java`, `.php` et `.envrc` passent sans alerte. La docstring dit « comme .ts » sans donner la liste ; la donner éviterait une fausse assurance.
- L’ancienne écriture `//@ sourceMappingURL=data:` n’est pas vue, et ce n’est pas dit.

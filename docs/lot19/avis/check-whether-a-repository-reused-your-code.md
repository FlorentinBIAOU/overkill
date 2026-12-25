ACCEPTÉE

Première lecture, 22 décembre 2026.

## Exécuté

- `node scripts/test-snippets.mjs` : vert. L’essai, en français et en anglais : conforme à ses libellés.
- Sept paires de vrais projets prises dans `node_modules` et `.venv-tools` : mêmes passages, dans le même ordre, en Python et en JavaScript. Je retrouve les nombres du relevé pour tomli/tomllib (25, 354 jetons), acorn/esprima (0), pypdf/pdfplumber (0), pytest/pypdf (1, 44), chrono-node/ibantools (13, 53) et hast/mdast (1, 42).
- Huit retouches à moi sur la fonction témoin, en plus du renommage : accolades ajoutées, ligne de journal, types TypeScript, `let` et `const` échangés, fonction fléchée, variable supprimée, deux noms fusionnés, puis accolades et journal ensemble. Sept sont signalées en partie ; la dernière ne l’est pas. Parité complète.
- 4,8 millions de caractères de vrai code, près du plafond : quelques secondes dans les deux langages.
- jscpd 5.4.4, déjà installé par le rédacteur : rien par défaut, rien sur la fonction réécrite, un passage sur la fonction renommée avec les deux options (voir la première remarque).
- Sources ouvertes : Moss, « Winnowing », jscpd, Dolos. Les citations sont exactes. La licence MIT de Dolos se lit sur npm, pas sur la page citée.
- Français et anglais disent la même chose.

Le point de rupture, le témoin et le verdict sont tenus par les tests.

## Remarques

- **jscpd ne fait pas tout à fait « le même travail ».** Sur la fonction `RENAMED` des tests, écrite sans points-virgules, `--ignore-identifiers --ignore-literals --min-tokens 40 --min-lines 3` ne trouve rien, alors que l’extrait la rend en entier. Les points-virgules remis, jscpd la trouve. Une phrase dans la docstring et la source éviterait qu’un lecteur suive le verdict sur un grand dépôt et manque une copie reformatée.
- Deux petits ajouts suffisent à cacher la fonction témoin de 78 jetons (accolades autour de `continue`, plus un `console.log`) : chaque morceau tombe sous quarante jetons. La docstring parle de fonctions courtes, pas de ce cas.
- Quand deux de vos fichiers commencent par le même code, un passage peut être rendu en deux morceaux, le début étant attribué au premier fichier : 122 et 83 jetons au lieu d’un seul passage de 166. Rien n’est perdu, mais « a passage is extended as far as both sides go on agreeing » n’est pas exact dans ce cas.
- ajv/zod : je trouve 106 passages, le plus long de 108 jetons, contre 9 et 60 au relevé. J’ai sans doute lu plus de fichiers ; le relevé ne dit pas lesquels. Ces nombres ne sont pas publiés.
- Je n’ai pas rejoué `jscpd --semantic` ni le renommage par esbuild.

## Relecture de l'accélération, 25 décembre 2026

ACCEPTÉE. Relu : le commit 4450fed seulement, ancienne version contre nouvelle.

- Ancien contre nouveau, dans les deux langages : 1 500 paires de projets à graine fixe (vides, code renommé, tables plates, \r\n, accents, guillemets ouverts, « known »). Résultats identiques.
- `fingerprints` seule, en Python : 3 000 listes de jetons autour du seuil de six signes, 46 804 empreintes non vides, aucun écart.
- Python contre JavaScript : aucun écart.
- Seul l'ordre du calcul change : le seuil est lu avant de construire la forme. Aucun état ajouté.
- Gain, modeste : table plate de 60 000 paires de signes, 0,20 puis 0,13 s en Python, 0,06 puis 0,04 s en JavaScript ; suites, 5,8 puis 4,0 s et 2,0 puis 1,5 s.
- Tests non modifiés : 19 dans chaque langage.
- Longueur : 73 et 75 lignes utiles.
- `node scripts/test-snippets.mjs` sur la fiche : vert. `check-raisons`, `check-chiffres-tenus`, `check-longueur-rupture` : verts.

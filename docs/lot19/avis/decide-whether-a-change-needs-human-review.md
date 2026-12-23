ACCEPTÉE

Verdict de la seconde lecture, en fin de page. La première lecture, ci-dessous, concluait : REFUSÉE.

Première lecture, 22 décembre 2026. Un seul motif, et il se corrige en quelques lignes. Le verdict N0 tient.

## Motif : une exclusion écrite « !fichier » est ignorée en silence, et le fichier passe

| Motifs | Fichier modifié | Obtenu | Attendu |
|---|---|---|---|
| `*.txt`, `!runtime.txt` | `runtime.txt` | `can-skip` | `review`, ou une erreur sur le motif |
| `*.md`, `!SECURITY.md` | `SECURITY.md` | `can-skip` | idem |
| `docs/**`, `!docs/legal/**` | `docs/legal/cgv.md` | `can-skip` | idem |
| `docs/[ab].md` (témoin d’un autre motif non géré) | `docs/a.md` | `review` | `review` |

Même résultat en Python et en JavaScript. « ! » est l’écriture de `.gitignore` et des filtres de GitHub Actions. La fiche y conduit : `escalate_when` conseille « retirez le fichier des motifs » (« take the file out of your patterns »), et avec `*.md` ou `*.txt` une exclusion est le geste naturel. Le code cherche un fichier dont le nom commence par « ! », ne le trouve pas, et laisse passer celui que l’équipe voulait protéger. Ni la fiche, ni la docstring, ni un test n’en parlent. Tous les autres motifs mal compris que j’ai essayés (`docs/`, `./docs/**`, `*.{md,txt}`, `[ab]`) mènent à la relecture ; celui-ci est le seul qui en dispense.

Règles R2 et R5, danger pour le lecteur. **Pour lever le refus :** gérer « ! », ou refuser un motif qui commence par « ! », et le tester dans les deux langages.

## `runtime.txt` : la fiche le dit-elle assez ?

Le principe est dit : la docstring prévient que des fichiers texte « commandent une construction, un robot ou un assistant » et que « cette liste n’est pas complète ». Seul, ce point ne me ferait pas refuser. Mais il est trop général pour qu’on pense à `*.txt`, et le relevé en dit plus que la docstring, qui ne nomme aucun fichier oublié. À faire dans la même correction :

- nommer `runtime.txt` et `packages.txt` dans la docstring, ou les garder ;
- y conseiller de lister des dossiers plutôt qu’une extension entière.

Même trou avec `*.md`, motif montré dans l’essai : `.windsurf/rules/a.md`, `.clinerules/a.md`, `.kiro/steering/a.md`, `.junie/guidelines.md`, `AGENTS.override.md` et `prompts/system.md` donnent `can-skip`, alors que `.cursor/rules/a.md` est gardé. Garder tout dossier dont le nom commence par un point réglerait la plupart de ces cas.

## Exécuté

- `node scripts/test-snippets.mjs` : vert. Contrôles relancés sur une copie où la fiche est publiée : aucun problème pour elle.
- 57 cas à moi dans les deux langages : sorties identiques.
- Vrai dépôt git, avec la commande de la docstring : un commit touchant `docs/a.md` et `runtime.txt` donne `can-skip` avec `*.txt`, `review` sans.
- Point de rupture et témoin : exacts. L’essai est conforme à ses libellés.
- Sources ouvertes : CODEOWNERS, branches protégées, policy-bot (1.43.1, Apache 2.0, `only_changed_files`), git diff. Elles disent ce que la fiche leur fait dire.

## Remarques

- La docstring dit que les lignes « restent sous la limite » ; 200 lignes exactement passent.
- Scénario : « ouvrir un accès à tout le monde » est rendu par « open an account to everyone » ; « access » serait plus juste.

## Seconde lecture

ACCEPTÉE. 22 décembre 2026, limitée au motif refusé, à `runtime.txt` et à leurs effets.

- **Exclusions :** `!runtime.txt`, `!SECURITY.md` et `!docs/legal/**` renvoient maintenant toute la modification en relecture, avec la raison `exclusion-not-supported`. C’est dit dans la docstring et testé dans les deux langages, avec `^`, `-` et `:!`.
- **`escalate_when` :** la phrase conseille des motifs plus étroits, dans les deux langues, et ne pousse plus vers « ! ».
- **Noms gardés :** `runtime.txt`, `packages.txt`, tout dossier commençant par un point et les dossiers `prompts` partent en relecture. La docstring les nomme, conseille de lister des dossiers et prévient de ce que `*.txt` laisse passer.
- **Témoins :** `docs/a.md`, `docs/!important.md`, `README.md` et `packages/core/README.md` passent toujours quand leur motif est listé.

Exécuté : tests de la fiche, verts ; 210 couples de motifs et de chemins dans les deux langages, sorties identiques. Les deux remarques du premier avis (limite de 200 lignes, « open access ») sont corrigées.

Remarque : une exclusion écrite dans une forme qui n’est pas courante, comme `~docs/legal/**` ou `not docs/legal/**`, reste ignorée. La docstring dit quels signes sont reconnus.

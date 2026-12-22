# decide-whether-a-change-needs-human-review — relevé

| # | Où | Affirmation | Statut | Test |
|---|---|---|---|---|
| 1 | N0 breaking_point | « … curl … \| sh d'un README listé passe » ; témoin install.sh | démontrée | point de rupture : une commande remplacée dans le README passe |
| 2 | scénario, docstring | la taille ne laisse rien passer ; une règle de taille passerait la ligne grave | démontrée | comparaison : une ligne grave contre une règle de taille |
| 3 | scénario, docstring | un test touché ne dispense de rien | démontrée | un test touché ne dispense de rien |
| 4 | docstring | noms gardés quels que soient les motifs | démontrée pour les noms listés | noms gardés quels que soient les motifs |
| 5 | docstring | documents texte seulement, fichiers simples, limite de 200 lignes | démontrée | docs ne suffit pas… ; types de fichier ; limite de lignes |
| 6 | docstring | motifs : `*`, `**`, motif sans `/` | démontrée | motifs |
| 7 | N1 unavailable_reason | un fichier, deux lignes, dans les deux cas | démontrée | comparaison |
| 8 | N0 production | vide, illisible, encodages, 20 000 fichiers, vraie sortie de git (renommage compris) | démontrée | production : … ; vraie sortie de git |
| 9 | docstring | « nothing-checked » aussi quand git échoue | démontrée pour la sortie vide | production : vide |
| 10 | N2, N3 | ce qu'un modèle ferait | non testable : aucun modèle essayé, la fiche le dit | — |
| 11 | verdict | policy-bot, CODEOWNERS | non testable ici : documentation lue, outils non essayés | — |

## Dix entrées ordinaires

Les dix derniers commits de ce dépôt (hors fusions), motifs `docs/**` et `*.md`,
relevés le 22 décembre 2026 : commit, décision, fichiers, lignes, raisons, titre.

```
7f45ec0 can-skip 4 177 [] docs(lot 19): avis de relecture F
d62d5d0 review 13 1514 ['not-a-text-document', 'not-in-the-skip-list', 'over-the-line-limit'] feat(fiches): envoyer une requête au plus petit modèle qui s
789a35d review 13 1190 ['not-a-text-document', 'not-in-the-skip-list', 'over-the-line-limit'] feat(fiches): repérer les données personnelles dans un table
21b493c review 11 1196 ['not-a-text-document', 'not-in-the-skip-list', 'over-the-line-limit'] feat(fiches): garder une preuve datée de son travail
5e227d0 review 9 858 ['not-a-text-document', 'not-in-the-skip-list', 'over-the-line-limit'] feat(fiches): repérer un texte écrit par une machine
545ebe4 review 1 1 ['guarded-name'] chore(extraits): épingler pillow, déjà installé par pdfplumb
5c301fc review 9 689 ['not-a-text-document', 'not-in-the-skip-list', 'over-the-line-limit'] feat(fiches): vérifier qu'on a le droit d'utiliser une bibli
bc29ed9 review 5 202 ['over-the-line-limit'] docs(lot 19): avis de relecture E
0e5a4de can-skip 1 31 [] docs(lot 19): dix fiches en ligne
e59ab17 review 12 1761 ['not-a-text-document', 'over-the-line-limit'] feat(fiches): ne pas payer deux fois la même question à une
```

Sur quarante commits examinés, ceux qui passent sont des écritures de `docs/lot19`.
`545ebe4` (une ligne d'épinglage de dépendance) part en relecture. `bc29ed9`, de la
documentation seule, est retenu par la limite (202 lignes). Ce relevé dépend de
l'historique : aucun de ces nombres n'est publié.

Latence : environ 0,006 ms par appel sur un fichier (mille appels, Node 22), hors git.

## Non testable, et pourquoi

Voir les lignes 10 et 11.

## Infirmé, et ce que le code fait réellement

Rien.

## Défauts de production et limites restantes

- La liste des noms gardés n'est pas complète (`runtime.txt`, `packages.txt` passent si
  l'équipe liste `*.txt`). La docstring le dit.
- Aucune image, traduction ou page HTML ne peut passer : choix voulu.
- Un document exécuté par les tests (doctest) passe. La docstring le dit.

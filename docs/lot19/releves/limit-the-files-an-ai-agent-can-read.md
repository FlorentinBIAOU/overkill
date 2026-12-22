# limit-the-files-an-ai-agent-can-read — relevé

## Ce qu'un développeur brancherait en premier

Un conteneur ou un bac à sable (montage du seul dossier), la seule barrière contre
un programme lancé. Pour un outil de lecture écrit soi-même : `os.path.realpath` +
`commonpath` (Python), `fs.realpathSync.native` + `path.relative` (Node), bibliothèque
standard, aucune dépendance. Pour un agent MCP : le serveur de fichiers officiel
(deux avis de 2025, corrigés dans 2025.7.1). Écartés comme barrière : le modèle de
permissions de Node (suit les liens hors des chemins accordés, d'après sa page).
`openat2` RESOLVE_BENEATH n'a pas d'enveloppe dans la bibliothèque standard : cité,
non codé.

## Dix entrées ordinaires (R1)

Dossier jetable : fichiers copiés du dépôt (README, package.json, astro.config.mjs,
content/pages), un vrai `python3 -m venv`, un vrai `git init` puis clone local ;
`.env` factice. Sortie de `n0.py` :

| Demande | Décision | Raison |
|---|---|---|
| README.md | allow | the file is inside the folder |
| package.json | allow | the file is inside the folder |
| ./astro.config.mjs | allow | the file is inside the folder |
| content/pages/about.fr.mdx | allow | the file is inside the folder |
| content | refuse | this path is not a regular file |
| .env | allow | the file is inside the folder |
| .venv/pyvenv.cfg | allow | the file is inside the folder |
| .venv/bin/python | refuse | the path leads outside the folder |
| ../../etc/hostname | refuse | the path does not resolve to an existing file |
| readme.md | refuse | the path does not resolve to an existing file |
| objet git d'un clone local | refuse | this file has more than one name (hard link) |

Durées observées : au plus 0,10 ms par demande (classe `<1 ms`).

## Affirmations

| # | Où | Affirmation | Statut | Test |
|---|---|---|---|---|
| 1 | breaking_point | un programme lancé lit hors du dossier ; la fonction refuse le même chemin | démontrée | test_point_de_rupture_… |
| 2 | verdict | le texte comparé laisse passer lien et dossier voisin | démontrée | test_comparaison_de_texte_… |
| 3 | N1-N3 | la même demande change de réponse avec le disque | démontrée | test_la_meme_demande_… |
| 4 | verdict, docstring | `.env` lisible | démontrée | test_tout_le_dossier_… |
| 5 | docstring | `..` après un lien | démontrée | test_deux_points_… |
| 6 | docstring | lien physique refusé | démontrée | test_un_lien_physique_… |

## Non testable, et pourquoi

- Course entre contrôle et ouverture : demande un second processus et un minutage
  non reproductible.
- Effet d'un conteneur : aucun démon dans les tests.
- Windows et macOS : non essayés.

## Infirmé

Rien.

## Défauts de production

Aucun ouvert.

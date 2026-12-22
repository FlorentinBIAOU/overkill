REFUSÉE

# Avis du relecteur G, 22 décembre 2026

Le calcul des expressions est juste et ne laisse rien passer à tort. Le refus porte sur deux phrases de la page que les faits démentent ou ne soutiennent pas.

## Motif 1 : la table d’alias ne règle pas numpy, pandas ni scipy

Le verdict dit des licences écrites en toutes lettres : « votre table d’alias les règle, une formule vérifiée à la fois » (« your alias table settles them »).

Entrée : `read_installed()` dans `.venv-tools`, puis `check_licences`. Je recopie dans `aliases` la licence rendue par le rapport, et je relance.

| Bibliothèque | Taille du champ License | Alias = texte rendu par le rapport | Alias = champ entier |
|---|---|---|---|
| numpy 2.3.4 | 48 551 caractères | `to-review` | `all-accepted` |
| pandas 3.0.5 | 52 990 caractères | `to-review` | `all-accepted` |
| scipy 1.18.1 | 47 567 caractères | `to-review` | `all-accepted` |

Sortie obtenue : toujours `not-an-spdx-expression`. Sortie attendue : acceptée, comme promis.

- Le rapport coupe le texte à 80 caractères (`declared[:80]`, `declared.slice(0, 80)`) sans le dire, ni dans la sortie, ni dans la docstring.
- Le seul moyen est d’écrire une clé d’environ cinquante mille caractères, à refaire dès que le texte change. Aucun test ne couvre ce cas : celui des alias n’essaie que « MIT License » et la licence vide.
- L’essai en ligne montre « pandas: BSD 3-Clause License ». Ce n’est pas ce que pandas déclare : ce titre n’est que la première ligne du champ.

Attendu : un moyen praticable de régler ces trois paquets, testé, ou la limite écrite dans le verdict et la docstring, avec la coupure signalée. Il n’y a pas de liste d’exceptions par bibliothèque, donc rien d’autre ne les règle aujourd’hui.

## Motif 2 : le scénario affirme une erreur de modèle que rien ne montre

« Le faire à l’œil ou le demander à un modèle laisse passer le détail qui compte » (« Doing that by eye, or asking a model, misses the detail that matters »), à propos de OR et AND.

C’est dit comme un fait. Aucune source, aucun essai ; le relevé écrit lui-même « comportement d’un modèle | non testable : aucun modèle appelé ». La charte demande de supprimer ce que rien ne soutient. Attendu : dire ce que le détail change, sans attribuer l’erreur à un modèle, ou l’appuyer sur une source.

## Exécuté

- `test-snippets` sur la fiche : vert. `check-figures`, `check-longueur-rupture`, `check-chiffres-tenus`, `check-egress`, `check-marquages`, `check-adaptateur` : verts. `check-raisons` est rouge pour une autre fiche. `check-content` ne reproche à celle-ci que son essai sans fiche publiée, effet du brouillon.
- Trente-deux déclarations à moi, dans les deux langages : OR, AND, WITH, parenthèses, casse, virgule, barre, « N/A », « Proprietary », objets, vides. Aucune acceptation à tort.
- Les 72 paquets de `.venv-tools` (19 refus) et les 574 entrées du `package-lock.json` du dépôt (49 refus) : tous justifiés par la liste. Un verrou npm version 1 rend `nothing-checked`, pas « accepté ».
- Point de rupture : pillow 12.3.0 déclare `MIT-CMU`, son LICENSE porte bien la section FREETYPE2 et la licence FreeType.
- Essai exécuté en français et en anglais. Lignes utiles : 73 en Python, 67 en JavaScript.
- Sources ouvertes : SPDX 3.0.1, métadonnées Python, npm, fiches npm et PyPI ; citations, versions et licences exactes.
- pip-licenses 6.0.2 : non exécuté, puisque je n’installe rien. J’ai lu son code : la comparaison stricte porte sur le texte entier, la partielle cherche une sous-chaîne ; les deux résultats annoncés en découlent. licensee : fiche npm lue, comportement non rejoué.
- Aucun conseil juridique trouvé. Le français et l’anglais disent la même chose.

## Remarques

- Une marque d’ordre des octets devant « MIT » : Python refuse, JavaScript accepte (`trim()` la retire). Le test Python l’affirme ; la docstring n’en dit rien.
- « MIT Or ISC » est refusé, ce qui suit la norme ; le lecteur pourrait s’en étonner.

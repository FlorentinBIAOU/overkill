# check-you-are-allowed-to-use-a-library — relevé

Verdict N0. Code des deux langages exécuté ; aucun service, aucun double.

## Dix entrées ordinaires

Métadonnées réellement installées dans `.venv-tools`, lues par `read_installed`
(liste : MIT, Apache-2.0, BSD-2-Clause, BSD-3-Clause, ISC, MIT-CMU), 22 décembre 2026.

| Bibliothèque | Déclaré (début) | Sortie |
|---|---|---|
| click 8.5.0 | BSD-3-Clause | acceptée |
| cryptography 50.0.1 | Apache-2.0 OR BSD-3-Clause | acceptée |
| regex 2026.9.10 | Apache-2.0 AND CNRI-Python | not-in-the-accepted-list |
| tld 0.13.2 | MPL-1.1 OR GPL-2.0-only OR LGPL-2.1-or-later | not-in-the-accepted-list |
| certifi 2026.7.22 | MPL-2.0 | not-in-the-accepted-list |
| dateparser 1.2.2 | BSD | not-in-the-accepted-list |
| pandas 3.0.5 | BSD 3-Clause License (texte entier) | not-an-spdx-expression |
| numpy 2.3.4 | Copyright (c) 2005-2025, NumPy Developers… | not-an-spdx-expression |
| python-dateutil 2.9.0.post0 | Dual License | not-an-spdx-expression |
| pillow 12.3.0 | MIT-CMU | acceptée (point de rupture) |

Lecture des 73 paquets : 45 à 60 ms, calcul 2 ms ; `package-lock.json` du dépôt (575 entrées) en
JavaScript : 3 à 7 ms. D'où la classe « ~100 ms », celle du plus lent des deux.

numpy, pandas et scipy déclarent un texte de 47 000 à 53 000 caractères. Avec `numpy@2.3.4`,
`pandas@3.0.5` et `scipy@1.18.1` dans la table, les trois passent et les 16 autres refus restent.

Sur ce même environnement et sur le `package-lock.json` du dépôt, les refus
viennent d'identifiants hors de la liste d'essai et, côté Python, de licences
écrites en toutes lettres. Aucune acceptation d'un texte libre.

## Outil standard (R3), essayé dans un dossier temporaire

- licensee 13.0.0 (npm, Apache-2.0) : évalue les expressions SPDX ; accepte
  « MIT or GPL-3.0-only » avec MIT, refuse « Apache-2.0 AND CNRI-Python » avec
  MIT et Apache-2.0, signale « SEE LICENSE IN LICENSE » et la licence absente.
  Recommandé en premier pour npm.
- pip-licenses 6.0.2 (MIT), `--allow-only` : refuse cryptography
  (« Apache-2.0 OR BSD-3-Clause ») avec MIT, BSD-3-Clause, Apache-2.0 dans la
  liste ; avec `--partial-match` et la seule Apache-2.0, accepte regex
  (« Apache-2.0 AND CNRI-Python », code de sortie 0).
- Ces deux essais ne sont rejoués par aucun test : les outils ne sont pas des
  dépendances du dépôt.

## Affirmations et tests

| Où | Affirmation | Statut | Test |
|---|---|---|---|
| breaking_point | pillow passe, son LICENSE porte FreeType ; témoin FTL | démontrée | test_point_de_rupture_… (les deux langages ; la lecture du fichier en Python) |
| docstring | OR, AND, priorité, casse | démontrée | test_et_avant_ou_…, entrées ordinaires |
| docstring | WITH et « + » exigent la ligne exacte | démontrée | test_exception_et_version_… |
| scenario | OR laisse un choix, AND réunit | démontrée | test_scenario_… |
| docstring, verdict | alias d'une formule | démontrée | test_alias_ecrit_par_l_equipe |
| docstring, verdict | alias d'une version (numpy et scipy installés, texte long pour pandas) ; la suivante revient | démontrée | test_alias_d_une_version_verifiee |
| docstring | cette clé ne couvre ni expression lisible ni licence absente | démontrée | test_alias_de_version_… |
| docstring | texte sur une ligne, coupé après 80 caractères | démontrée | test_texte_coupe_dans_le_rapport |
| docstring | « MIT Or ISC » refusé | démontrée | test_production_grand_volume_… |
| docstring | champ License lu avant les classifieurs | démontrée | test_lecture_de_l_environnement |
| docstring | plus de 200 caractères non lus | démontrée | test_production_valeurs_aux_limites |
| verdict_rationale | licensee, pip-licenses | non testable : outils absents du dépôt | — |
| N3 unavailable_reason | un nom seul ne contient pas la déclaration | non testable : aucun modèle appelé | — |

## Non testable, et pourquoi

Voir les deux dernières lignes du tableau.

## Infirmé

Rien.

## Défauts de production

Aucun connu.

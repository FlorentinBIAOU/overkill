# check-whether-a-repository-reused-your-code — relevé du testeur

| # | Où | Affirmation (citée) | Statut | Test (Python, jumeau JavaScript) |
|---|---|---|---|---|
| 1 | N0 breaking_point | une boucle « for » devenue « filter » puis « reduce » ne donne aucun passage | démontrée | test_point_de_rupture_la_boucle_reecrite_avec_filter_et_reduce_ne_donne_aucun_passage |
| 2 | N0 breaking_point | la fonction réécrite rend les mêmes montants | démontrée | « point de rupture : la fonction réécrite rend pourtant les mêmes montants » (JavaScript) ; test_point_de_rupture_la_meme_reecriture_en_python_echappe_aussi (Python, sur un second exemple) |
| 3 | N0 breaking_point | témoin : d'autres noms, nombres et textes, la fonction ressort en entier | démontrée | test_point_de_rupture_temoin_la_fonction_aux_noms_changes_ressort_en_entier |
| 4 | scenario | après renommage, aucune ligne ne se retrouve mot pour mot | démontrée | test_scenario_apres_renommage_aucune_ligne_de_code_ne_se_retrouve_mot_pour_mot |
| 5 | docstring | « total = total + price » se lit comme « sum = sum + cost », pas comme « a = b + c » | démontrée | test_les_noms_comptent_par_leur_ordre |
| 6 | verdict, docstring | deux projets sans lien se ressemblent par leur compilateur ; « known » le retire | démontrée | test_ce_qui_vient_du_meme_generateur_ressort_et_known_le_retire |
| 7 | docstring | moins de quarante jetons, rien | démontrée | test_production_seuil_de_quarante_jetons |
| 8 | docstring | le code traduit ne ressort pas | démontrée | test_le_code_traduit_dans_un_autre_langage_ne_ressort_pas |
| 9 | docstring | commentaires, virgules et points-virgules sont écartés | démontrée | témoin (ligne 3) et test_le_meme_controle_en_python_docstring_et_commentaire_compris |
| 10 | commentaire | une table de données a trop peu de signes différents | démontrée | test_une_table_de_donnees_a_trop_peu_de_signes_differents ; seuil : test_production_seuil_de_six_signes_differents |
| 11 | docstring | les autres extensions reviennent dans « skipped » | démontrée | test_les_extensions_lues_et_les_autres_rendues_dans_skipped |
| 12 | docstring | le passage le plus long vient en premier | démontrée | test_le_passage_le_plus_long_vient_en_premier |
| 13 | risks | rien ne sort | démontrée | test_rien_ne_sort_du_processus |
| 14 | essai | une fonction écrite à part pour le même besoin ne ressort pas | démontrée | test_un_besoin_commun_ne_suffit_pas_une_fonction_ecrite_a_part_ne_ressort_pas |
| 15 | N0 production | vide, énorme, hostile, encodage, plafond | démontrée | test_production_* |
| 16 | verdict, docstring | jscpd applique la même idée | non testable dans la suite : outil externe, lancé à la main (plus bas) | — |
| 17 | N2 raison | les deux essais de jscpd --semantic : une réécriture retrouvée, une manquée, une fonction écrite à part signalée | non testable dans la suite : modèle externe, lancé à la main (plus bas) | — |
| 18 | N1, N3 raisons | paires jugées introuvables, avis variable du modèle | non testable : raisonnement, aucun modèle appelé | — |

## Dix entrées ordinaires

De vrais projets, pris dans `node_modules` et `.venv-tools` de ce dépôt.
Sorties identiques en Python et en JavaScript sur les onze paires.

| Mon code / dépôt comparé | Lien réel | Passages | Le plus long |
|---|---|---|---|
| tomli embarqué par pip / tomllib de Python | même code | 25 | 354 jetons |
| pygments / copie embarquée par pip | même code | 148 | 1928 jetons |
| acorn / esprima (deux analyseurs JavaScript) | aucun | 0 | — |
| fflate / file-type | aucun | 0 | — |
| jsonschema / pdfplumber | aucun | 0 | — |
| pypdf / pdfplumber (deux lecteurs de PDF) | aucun | 0 | — |
| trafilatura / dateparser | aucun | 0 | — |
| pytest / pypdf | aucun | 1 | 44 jetons, surcharges de `__getitem__` |
| hast-util-to-html / mdast-util-to-markdown | mêmes auteurs | 1 | 42 jetons, liste d'imports et table |
| ajv / zod | aucun | 9 | 60 jetons, code écrit par TypeScript |
| chrono-node / ibantools | aucun | 13 | 53 jetons, code écrit par TypeScript |

Première sortie trompeuse sur des données réelles : le code produit par un même
compilateur. Elle est dite dans la docstring et le verdict, et « known » la retire.
Première chose manquée : la réécriture. C'est le point de rupture.

Renommage par un outil (esbuild, noms seuls) : fflate 170 passages, le plus long
465 jetons ; acorn 194 et 882 ; ibantools 42 et 512. Avec la réduction complète, qui
réécrit aussi les expressions, il en reste moins : 87, 13 et 10.

## Outils évalués

- jscpd 5.4.4 (MIT) : sur la fonction renommée, rien par défaut ni avec
  `--ignore-identifiers` seul ; trouvée avec `--ignore-literals` en plus, et avec
  `--similarity`. Sur la fonction réécrite, rien dans les quatre réglages.
- Dolos (MIT, tree-sitter, service web pour l'enseignement), JPlag (GPL-3.0, Java),
  copydetect 0.5.0 (dernière version en 2024) : lus, non lancés.
- PMD CPD : ses options pour ignorer noms et littéraux ne valent que pour Java et C++.
- jscpd `--semantic` (modèle CodeRankEmbed, lancé en local, seuil par défaut), sur la
  fonction de frais de port. Premier essai, face à une version réécrite et renommée et à
  une fonction au calcul différent, écrite à part : seule la fonction au calcul différent
  est signalée, à 0,64. Second essai, réécriture gardant les noms de variables : elle est
  signalée, à 0,73, et une autre fonction écrite à part ne l'est pas. Deux essais, sur des
  fonctions écrites par le rédacteur : une indication, pas une mesure de qualité. Aucun
  de ces nombres n'est publié.

## Non testable, et pourquoi

Voir les lignes 16 à 18. Aucun test ne peut dire qui a copié : le code ne le prétend pas.

## Infirmé, et ce que le code fait réellement

Rien.

## Défauts de production

Aucun restant. Corrigé en route : les nombres et les textes comptaient comme des signes,
ce qui faisait ressortir deux tables de données sans rapport. Une chaîne ou un
commentaire jamais refermé est lu jusqu'au bout, pour ne pas relancer la lecture à
chaque guillemet ; le test des entrées hostiles le garde.

Latence mesurée : de quelques dizaines à quelques centaines de millisecondes par paire
en JavaScript, jusqu'à une seconde et demie en Python sur la plus grosse ; classe « ~100 ms ».

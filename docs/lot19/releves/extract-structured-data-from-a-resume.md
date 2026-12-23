# extract-structured-data-from-a-resume — relevé

Verdict N0 (`executed`), N3 disponible (`stubbed`), N1 et N2 fermés. Aucun modèle n'a été
appelé : ce que N3 rend dans les tests est écrit par le double. Tous les CV sont inventés,
aucune vraie personne ; ils ont donc été écrits par le rédacteur, pas recopiés de vrais
documents, et la fiche dit qu'aucun niveau n'a été mesuré sur de vrais CV.

| # | Où | Affirmation (citée) | Statut | Test |
|---|---|---|---|---|
| 1 | N0 breaking_point | « « Chorale » sort sous « Langues », alors qu'une barre latérale sur toute la hauteur est bien séparée » | démontrée | point de rupture : deux colonnes sous une partie en pleine largeur |
| 2 | N0 breaking_point | « un poste reste une ligne » | démontrée | point de rupture : un poste reste une ligne |
| 3 | N0 name, docstring | coordonnées, rubriques, tabulation | démontrée | le cas ordinaire ; une barre latérale se lit à part |
| 4 | N0 docstring | un titre centré n'ouvre pas de colonne | démontrée | un titre centré n'ouvre pas de colonne |
| 5 | N0 docstring | genre `mixed` ; titre maison reconnu à son style, ou pas vu ; postes imprimés comme les titres | démontrée | trois tests à ces noms |
| 6 | N0 docstring | `assumed_region` ; rubrique de chaque contact ; `to_check` | démontrée | un numéro sans indicatif… ; un contact dit sa rubrique ; ce qui ressemble à un contact… |
| 7 | N0 docstring | `not_found`, `reason` d'une page scannée | démontrée | « rien trouvé » n'est pas « pas regardé » |
| 8 | N0 docstring | lien caché non rendu ; un fichier non PDF lève | démontrée | un lien derrière un mot… ; production : un fichier qui n'est pas un PDF lève |
| 9 | N0 docstring, scenario | ne note, ne classe personne | démontrée | rien n'est noté ni classé (clés de sortie) |
| 10 | N0 docstring | un texte caché est lu comme le reste ; un PDF Europass peut porter un XML | non testable ici : pas de test écrit pour le premier ; le second vient d'une source non officielle | — |
| 11 | N3 breaking_point | « Harbour Foods » en intitulé passe, un employeur absent est vidé et listé | démontrée | point de rupture : un employeur rangé comme intitulé passe |
| 12 | N3 docstring | `refused`, `uncovered`, `shared` ; lève en cas de panne | démontrée | tests à ces noms |
| 13 | verdict | le modèle sait reconnaître un employeur | non testable : aucun appel réel | — |
| 14 | N1, N2 | raisons de fermeture | N2 : d'après les fiches des modèles et PyPI, non essayés ; N1 : raisonnement, sans mesure | — |

## Dix entrées ordinaires

PDF produits par LibreOffice (1, 6, 9) et par Chromium (les autres), lus dans les deux
langages : sorties identiques. Fichiers d'essai non conservés.

| # | CV | Ce qui sort |
|---|---|---|
| 1 | traitement de texte, une colonne, titres en capitales | tout sous le bon titre |
| 2 | bandeau, barre latérale à gauche, lien caché sur « LinkedIn » | colonnes séparées ; lien non rendu |
| 3 | barre à droite, deux pages | l'expérience continue page 2 |
| 4 | titres centrés, lettres espacées | reconnus, aucune fausse colonne |
| 5 | CV anglais, « Northgate Logistics — Operations Analyst » | une ligne, **employeur non distingué** |
| 6 | tableau, dates à gauche | bonne rubrique ; une date centrée dans sa cellule sort entre deux lignes du poste |
| 7 | trois blocs côte à côte en bas | rubrique `mixed`, et « compétences » dans `not_found` |
| 8 | « Où j'ai travaillé », « Mes engagements » | genre `other`, « expérience » dans `not_found` |
| 9 | Cotonou, 01 97 00 12 34, région BJ, une référence | +229 lu, contact de la référence rattaché à « Références » |
| 10 | page scannée | `no text in this file` |

Huit variantes ensuite : titres à icône, texte d'introduction à droite d'une barre, « Compétences : »
sous chaque poste, postes imprimés comme les titres, titres en marge, adresse coupée en deux
(signalée dans `to_check`), titre maison en style courant (**versé dans la rubrique du dessus**),
deux colonnes en bas aux titres décalés (**mélangées**). Les deux derniers cas sont dits ;
le dernier ouvre le point de rupture.

Trouvé et corrigé : les dates de droite du CV 7 partaient dans l'en-tête ; la colonne
principale était choisie au nombre de lignes, et une barre latérale longue la remplaçait.

## Latence mesurée

Médiane de cinq lectures. CV court d'une page : 26 ms en Python, 7 ms en JavaScript. CV dense
de trois pages : 474 ms en Python (1010 ms lors d'une première mesure, avant l'arrêt de la
machine), 26 ms en JavaScript. Classe annoncée `~100 ms` ; la docstring dit qu'un CV dense de
plusieurs pages la dépasse. Le profil donne presque tout le temps à `pdfplumber`.

## Non testable, et pourquoi

La qualité du découpage par N3 (aucun appel). La tenue sur de vrais CV (données personnelles).

## Infirmé, et ce que le code fait réellement

Rien d'ouvert.

## Défauts de production

Aucun ouvert. Longueur : 75, 75, 68 et 72 lignes (n0.py, n0.js, n3.py, n3.js).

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
| 5 | N0 docstring | genre `mixed` ; titre maison reconnu à son allure ; postes imprimés comme les titres | démontrée | trois tests à ces noms |
| 5b | N0 docstring | un mot connu imprimé comme le texte n'est pas un titre, un vrai titre non plus ; sans allure qui se détache, seuls les mots comptent, sauf puce | démontrée | un mot d'une liste… ; limite : un vrai titre imprimé comme le texte… ; limite : sans allure qui se détache… ; un CV court d'une seule police |
| 5d | N0 docstring | chaque poste imprimé comme les titres ouvre sa rubrique, quel qu'en soit le nombre ; « Projets » en gras aussi | démontrée | une barre latérale tient quel que soit le nombre d'employeurs ; un titre maison après six employeurs… |
| 5e | N0 docstring | « SAP », « POWER BI » ; titre isolé manqué ; deux mots connus dans une liste d'un corps à part ; date décalée | démontrée | un sigle en capitales… ; trois tests « limite » à ces noms |
| 5c | N0 docstring | des lettres espacées gardent leurs espaces en JavaScript | constatée sur un PDF de Chromium, pas de test | — |
| 6 | N0 docstring | `assumed_region` ; rubrique de chaque contact ; `to_check` | démontrée | un numéro sans indicatif… ; un contact dit sa rubrique ; ce qui ressemble à un contact… ; un numéro non lu est signalé, quoi que porte la ligne |
| 6b | N0 docstring | une date n'est jamais un numéro ; « ISO 9001 2015 » l'est en Tunisie ; « 12 000 000 » en Autriche, en JavaScript seulement | démontrée | une période n'est jamais un numéro ; un vrai numéro reste lu près d'une année ; limite : un autre nombre… |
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

## Correction après le premier avis

| Motif | Avant | Après |
|---|---|---|
| 1 | une période sortait comme numéro (TN, DZ, MR, LU, ML, NE) | dates mises de côté avant la recherche. Balayage : 93 périodes et 108 autres écritures de dates, 245 régions, deux langages : aucun contact, aucune ligne dans `to_check`, aucun écart |
| 2 | JavaScript prenait une ligne sans lettre pour des capitales | même règle dans les deux langages, et une ligne sans lettre n'est jamais un titre |
| 3 | un CV court d'une seule police devenait une suite de titres | l'allure des titres n'est jamais celle de la plupart des lignes, et les titres connus doivent y être au moins aussi nombreux que les autres lignes |
| 4 | « Formation » en puce ouvrait une rubrique | un mot connu qui n'a pas l'allure des titres reste dans sa liste ; sans allure propre, la puce suffit. **Le mot nu ouvre encore une rubrique** : dit dans la docstring |
| 5 | une année sur la ligne empêchait le signalement | le contrôle porte sur ce qui reste une fois dates et coordonnées retirées ; un second numéro illisible, ou écrit avec des barres, est signalé aussi |

Trouvé en plus et corrigé : une coordonnée imprimée comme un titre n'était ni lue ni signalée ; en
JavaScript, un titre en marge posé un point plus bas que son texte perdait sa rubrique ; en Python,
un `\r\n` gardé dans un texte du PDF sortait en « (cid:13)(cid:10) » et cachait le titre.

Trouvé et annoncé, non corrigé : un autre nombre peut passer pour un numéro dans une région aux
numéros courts, et les deux bibliothèques ne s'accordent pas toujours.

Vingt CV voisins rejoués, avec l'ancien et le nouveau code (seize mises en page par Chromium, quatre
par LibreOffice avec le nouveau seul) : titres ordinaires, capitales, gras au corps du texte, barre à
gauche, à droite, courte, titres centrés, anglais, icônes, tableau, titres maison, « Compétences : »
sous chaque poste, deux pages, titres en marge, postes imprimés comme les titres, un seul titre
distinct. Les changements sont tous des rubriques rendues justes, sauf un choix : quand un seul titre
connu a une allure à lui, les autres, imprimés comme le texte, sont manqués et `not_found` les liste.
Python et JavaScript rendent la même chose, à l'exception des titres aux lettres espacées. Le test
des postes imprimés comme les titres a reçu une ligne de texte de plus : sur six lignes, aucune allure
n'était majoritaire.

## Correction après la seconde lecture

Cause confirmée : une allure partagée par plus de postes que de titres faisait perdre leur genre aux
titres. Les deux cas de l'avis, écrits d'abord en tests dans les deux langages, échouaient.

La piste de l'avis, appliquée seule, règle ces deux cas mais ne suffit pas. Un mot connu dans une liste
de barre latérale, imprimée d'un corps un peu différent, ouvrait de nouveau une rubrique ; un titre
maison imprimé comme six postes était versé sans bruit dans la rubrique du dessus. Règle retenue :
l'allure du texte est cherchée parmi celles qui ont le plus de lettres ou de lignes ; toute autre allure
portée par un mot connu est une allure de titre, sauf si autant de titres d'un corps voisin sont
au-dessus d'elle sur la même verticale. Les postes ouvrent chacun leur rubrique, toujours.

CV fabriqués par un générateur à graine fixe, sortie attendue écrite à la construction : une et deux
colonnes, barre à gauche et à droite, capitales ou non, gras ou non, un à six employeurs, corps
différents, français et anglais, `\r\n` pour un sur huit, un mot connu glissé dans les compétences.

| Lot | Nombre | Justes avant | Justes après | Colonnes mélangées avant | après |
|---|---|---|---|---|---|
| ordinaires | 1200 | 898 | 1200 | 103 | 0 |
| retors : diplômes en gras, titre maison, titres de corps inégaux, « Projets : » en gras | 2400 | 1528 | 2092 | 199 | 0 |
| imprimés par Chromium, quatre polices | 24 | 10 | 23 | 6 | 0 |

Aucun CV juste avant n'est faux après. Python et JavaScript : aucun écart sur les CV fabriqués, contre
114 avant (l'ordre des colonnes à longueur égale). Sur les CV de Chromium, un écart trouvé et corrigé : en
JavaScript, une date posée un peu plus haut que son poste se rattachait à une ligne de la barre. Le compteur tient pour juste un poste rendu en
rubrique ou en ligne.

Erreurs restantes, toutes dites dans la docstring : « Projets : » en gras ouvre une rubrique (presque
toutes) ; un titre isolé à l'allure des postes ; un titre maison quand aucune allure ne se détache ;
une liste d'un corps à part qui contient deux mots connus ; une date décalée de plus de trois points.

## Latence mesurée

Médiane de cinq lectures, code final.

| CV | Python | JavaScript |
|---|---|---|
| court, une page | 27 ms | 6 ms |
| deux pages, dix-huit postes | 119 ms | 15 ms |
| dense, trois pages | 461 ms (344 ms à une autre mesure) | 29 ms |

Classe annoncée `~100 ms` ; la docstring dit qu'un CV dense de plusieurs pages la dépasse. Le profil
donne presque tout le temps à `pdfplumber`.

## Non testable, et pourquoi

La qualité du découpage par N3 (aucun appel). La tenue sur de vrais CV (données personnelles).

## Infirmé, et ce que le code fait réellement

Rien d'ouvert.

## Défauts de production

Aucun ouvert. Longueur : 75, 75, 68 et 72 lignes (n0.py, n0.js, n3.py, n3.js).

REFUSÉE

Première lecture, 23 décembre 2026. CV, noms et numéros inventés, PDF fabriqués avec la fonction `pdf()` des tests. `te` = Helvetica corps 10, `ti` = Helvetica gras corps 14.

## Motif 1 : des périodes d’emploi sortent comme numéros de téléphone

Une ligne ordinaire « Comptable, Ateliers Morel ⇥ 2019 – 2022 », sous « Expérience » :

| Région | Obtenu | Attendu |
|---|---|---|
| `TN`, Python et JavaScript | contact `phone` `+21620192022`, rubrique « Expérience » | aucun contact |
| `DZ`, JavaScript | `phone` `+21320192022` | aucun contact |
| `DZ`, Python | aucun contact | idem : les deux langages diffèrent |
| `ML`, « 2020 - 2021 » | `phone` `+22320202021` | aucun contact |
| `NE`, « 2020 - 2021 » | `phone` `+22720202021` | aucun contact |
| `FR`, `BJ`, `TG`, `CI`, `SN`, `CM`, `BF`, `GA`, `GN` (témoins) | aucun contact | idem |

Sur 93 périodes de un à six ans entre 2008 et 2026 : 93 faux numéros en Tunisie et en Mauritanie, 93 en Algérie (JavaScript seul), 81 au Luxembourg, 21 au Mali, 6 au Niger. Un CV tunisien de trois lignes datées rend quatre numéros, dont un seul est vrai. Rien ne le dit : ni la page, ni la docstring, ni `to_check`. Règles R1, R2 et R5 : écarter deux années accolées suffit.

## Motif 2 : JavaScript perd le téléphone d’un CV aux titres en capitales

Toutes les lignes en `te`, une par ligne : `Kossi Exemple`, `06 12 34 56 78`, `kossi@example.com`, `EXPÉRIENCE`, `2019 – 2024`, `Comptable, Ateliers Morel`, …, `FORMATION`, `2016`, `Licence de gestion`, `COMPÉTENCES`, …, `LANGUES`, … Région `FR`.

| | Obtenu | Attendu |
|---|---|---|
| Python | `+33612345678` et l’adresse ; « EXPÉRIENCE » contient les postes | idem |
| JavaScript | l’adresse seule ; « 06 12 34 56 78 » devient un **titre** de rubrique ; « EXPÉRIENCE » et « FORMATION » sont **vides**, les postes passent sous des rubriques `other` nommées « 2019 – 2024 » et « 2016 – 2019 » ; `to_check` et `not_found` vides | la sortie de Python |

Cause : `text === text.toUpperCase()` est vrai pour une ligne sans lettre, `str.isupper()` est faux. Même écart pour les postes quand titres et dates sont en gras au même corps.

## Motif 3 : un CV court d’une seule police perd ses coordonnées et vide ses rubriques

Onze lignes en `te` : `Kossi Exemple`, `06 12 34 56 78`, `Expérience`, `Comptable, Ateliers Morel, 2019 – 2024`, `Caissier, Garage du Pont, 2016 – 2019`, `Formation`, `Licence de gestion, 2016`, `Compétences`, `Excel, Sage 100`, `Langues`, `Français, anglais`.

| Obtenu | Attendu |
|---|---|
| chaque ligne devient un titre ; « Expérience », « Formation » et « Compétences » sont vides ; Python ne rend **aucun** contact, JavaScript rend le téléphone ; `to_check` et `not_found` vides | les lignes sous leur rubrique, le téléphone dans `contacts` |

Même résultat avec quinze lignes et cinq titres. Témoin : vingt lignes avec les mêmes cinq titres, sortie juste. La docstring dit l’inverse : la règle de style ne vaudrait que pour un style « that the body does not use » / « que le texte courant n’emploie pas ». Le code l’applique dès qu’un tiers des lignes de ce style sont des titres connus. En plus, un contact placé dans un titre n’est ni lu ni signalé.

## Motif 4 : une puce d’un seul mot ouvre une rubrique

CV ordinaire, titres en `ti`, texte en `te`. Sous « Compétences » : `• Recrutement`, `• Formation`, `• Paie`, `• Droit du travail`.

| Obtenu, deux langages | Attendu |
|---|---|
| `skills` : « • Recrutement » ; `education` « • Formation » : « • Paie », « • Droit du travail » | les quatre lignes dans `skills` |

En anglais, `Projects` sous « Skills » emporte `Payroll` et `Excel` dans une rubrique `other`. Aucune alerte. Les vrais titres ont pourtant un style distinct, que le code connaît (R5). À corriger, ou à dire au lecteur.

## Motif 5 : `to_check` ne tient pas sa promesse

| Entrée, région | Obtenu | Attendu |
|---|---|---|
| « Né le 12/03/1995 à Cotonou – Tél. : 97 00 12 34 », `BJ` | ni contact, ni `to_check` | la ligne dans `to_check` |
| « Né en 1995 – Tél. 97 00 12 34 », `BJ` | idem | idem |
| « Né le 12/03/1995 – Tél. : 07 12 34 56 », `CI` | idem | idem |
| « Tél. : 97 00 12 34 », `BJ` (témoin) | `to_check` | idem |

La docstring promet, dans les deux langues, qu’une ligne « with an @ or eight digits that gave no contact goes to `to_check` ». L’exception des lignes qui portent une année n’est écrite que dans un commentaire du code. Les anciens numéros du Bénin et de Côte d’Ivoire, trop courts aujourd’hui, sont le cas ordinaire.

## Exécuté

- `node scripts/test-snippets.mjs` : vert. Contrôles de contenu : rien pour cette fiche. Essais figés rejoués : conformes à leurs libellés.
- Plus de quatre-vingts PDF dans les deux langages : numéros de treize pays, périodes dans vingt-huit régions, barres à gauche et à droite, barre sans titre de contact, tableau, état civil, CV béninois aux noms composés, accents.
- Points de rupture de N0 et de N3 : ils tiennent. N3 avec un double, cinq réponses dont des `\r\n` : sorties identiques. Aucun modèle appelé.
- Latence de N0 en Python : page dense 77 ms, quatre pages denses 323 ms. La classe et la réserve de la docstring tiennent.
- Sources : toutes ouvertes, elles disent ce que la fiche leur fait dire. Le français et l’anglais concordent.
- La fiche extrait et ne note personne : aucune clé de sortie ne porte un avis.

## Remarques

- Deux colonnes sous un profil de trois lignes se mélangent (« Ewe » et « Français » sous « Formation ») : c’est le point de rupture annoncé, donc pas un motif.
- Dans un tableau à une seule police, « Rédaction de contrats » ouvre sa propre rubrique : même cause que le motif 3.

## Seconde lecture

REFUSÉE. 23 décembre 2026, limitée aux cinq motifs et à leurs effets. Les cinq motifs sont levés ; la correction des motifs 3 et 4 casse un cas ordinaire qui sortait juste.

### Motif nouveau, né de la correction : une barre latérale aux titres plus petits se mélange de nouveau aux postes

CV d’une page, barre latérale sur toute la hauteur. À gauche, en gras corps 10 : `CONTACT`, `LANGUES`, `COMPÉTENCES`, avec leur texte. À droite, en gras corps 11 : `EXPÉRIENCE`, trois employeurs (`ATELIERS MOREL`, `GARAGE DU PONT`, `HARBOUR FOODS`), `FORMATION`. Texte courant en corps 10. Même sortie en Python et en JavaScript.

| Version | Sortie |
|---|---|
| avant la correction (Python) | colonnes séparées ; `EXPÉRIENCE` et `FORMATION` reconnues, une rubrique par employeur |
| après, obtenu | `CONTACT` : « EXPÉRIENCE », « 06 12 34 56 78 », « ATELIERS MOREL », « kossi@example.com », « Comptable, 2019 – 2022 »… ; `LANGUES` : « Français ⇥ GARAGE DU PONT » ; `COMPÉTENCES` : « HARBOUR FOODS », « Excel »…, « FORMATION », « Licence de gestion, 2016 » ; `not_found` : `experience`, `education` |
| attendu | les colonnes séparées, comme avant ou comme avec deux employeurs |

- **Témoins :** deux employeurs au lieu de trois, ou des titres de même corps des deux côtés : colonnes séparées, sortie juste.
- **Sans barre latérale :** `Expérience`, `Formation` et `Compétences` en gras 12, quatre postes en gras 12, `Langues` en gras 10 : tout le CV reste dans `header`, seul `Langues` est reconnu. Avant, tous les titres l’étaient.
- **Cause :** une allure est écartée quand plus de lignes ordinaires que de titres connus la portent. S’il reste une autre allure, ne serait-ce que pour un seul titre, tous les titres de la première perdent leur genre. Si aucune ne reste, les mots suffisent et la sortie est juste.
- **Ce que dit la fiche :** « une barre latérale sur toute la hauteur est bien séparée » (point de rupture, deux langues), ce qui est faux ici. La docstring n’annonce comme manqué qu’un titre « imprimé comme le texte » ; ceux-ci sont en gras et plus grands. `not_found` signale les rubriques perdues, pas le mélange.
- **Piste :** ne retirer son genre à un mot connu que s’il a l’allure du texte courant.

### Les cinq motifs du premier avis

- **Périodes (1) :** quatorze écritures de dates, vingt-trois régions, aucun faux numéro, aucun écart entre les langages. Les vrais numéros qui ressemblent à une année passent toujours : `20 19 20 22` en Tunisie, `613-555-1995` au Canada, `020 7946 2019` au Royaume-Uni.
- **Titres en capitales (2) :** téléphone et postes rendus, sorties identiques, dates en gras comprises.
- **Police unique (3) :** rubriques remplies, téléphone rendu, avec onze ou treize lignes, et tout en gras. Un contact placé dans un titre est désormais lu.
- **Puce d’un mot (4) :** « • Formation », « • Projets » et « Formation » sans puce restent dans `skills`.
- **`to_check` (5) :** les trois lignes de naissance y sont ; le témoin à dix chiffres donne un contact.

### Exécuté

- Tests de la fiche : verts. Essais figés rejoués : conformes. Python : page dense 51 ms, quatre pages 241 ms.
- Docstring : le français et l’anglais concordent sur les phrases touchées. Longueur de `n0.py` : 75 lignes.

### Remarque

- « 2019 06 12 34 56 78 », sans séparateur entre l’année et le numéro, va dans `to_check` : signalé, donc sans gravité.

## Relecture par un relecteur neuf, 25 décembre 2026

REFUSÉE. Le motif restant est levé et les cinq premiers le restent, mais la correction `c157ca4` fait sortir des postes de `experience` sur un CV ordinaire que la version précédente lisait juste.

### Motif : un « Compétences : » ou « Projets : » en gras sous deux postes emporte les postes suivants

Une colonne, région `FR`. Titres en gras 14 (`Expérience professionnelle`, `Formation`, `Compétences`, `Langues`), texte en corps 10, intitulés de poste en gras 10 avec la date à droite. Sous les deux premiers postes, une ligne `Compétences :` en gras 10, puis `PHP, JavaScript`.

| | Rubriques rendues, mêmes en Python et en JavaScript |
|---|---|
| Avant (parent de `c157ca4`) | `experience` : les trois postes ; `skills` : « Git, Linux » |
| Obtenu | `experience` : « Développeur web » seul ; `skills` « Compétences : » : « PHP, JavaScript », « Intégrateur ⇥ 2018 – 2021 », « Agence Mélèze »… ; `skills` « Compétences : » : « PHP, JavaScript », « Technicien support ⇥ 2016 – 2018 », « Boutique Orme »… |
| Attendu | la sortie d'avant |

`not_found` et `to_check` sont vides : rien ne signale que deux postes sur trois sont rangés en compétences. Même résultat en anglais avec `Skills:`, et avec `Projets :` ou `Projects:` (genre `other`).

- **Ampleur :** 120 CV imprimés par Chromium, intitulés de poste en gras, cinq allures de titres, avec et sans barre latérale, deux langues, le mot sous un, deux ou trois postes. Dernier poste sous `experience` : 120 avant, 40 après. Les 80 perdus sont tous ceux où le mot revient deux ou trois fois. Le relevé dit « Aucun CV juste avant n'est faux après » : ce n'est pas le cas ici.
- **C'est ordinaire :** un CV technique répète souvent ce mot sous chaque poste.
- **Le lecteur n'en est pas averti assez clairement :** la docstring dit, dans les deux langues, que « Projets » en gras sous un poste ouvre une rubrique. Elle ne dit ni que les postes suivants quittent `experience`, ni que « Compétences : » les range dans `skills`. La phrase est même fausse pour un seul « Projets : » sous des intitulés en gras : il reste dans `experience`. Le point de rupture et la zone d'essai n'en parlent pas.
- **Cause :** une allure devient celle d'un titre quand elle porte plus de mots connus qu'il n'y a de titres au-dessus. Sous « Expérience », premier titre, deux « Compétences : » suffisent. Le même mot répété compte deux fois.
- **Piste, essayée sur une copie :** compter les textes différents, pas les lignes, dans `known.count(run["style"]) > max(…)` et son équivalent JavaScript. Les 80 CV redeviennent justes ; les tests de la fiche restent verts (118 et 43) ; mes 1 572 autres CV fabriqués donnent autant de sorties justes (1 571) dans les deux langages ; aucune ligne de plus.
- **Ce que la piste laisse :** « Projets : » sous un poste puis « Compétences : » sous un autre (juste avant, faux aujourd'hui) ; et le mot en gras quand les intitulés sont maigres, ou aussi fréquent qu'eux (déjà faux avant). À corriger, ou à dire avec sa conséquence : les postes suivants quittent `experience`.

### Ce qui est levé

- **Barre latérale aux titres plus petits, et titres de même corps, deux à six employeurs imprimés comme les titres :** 300 CV à barre gauche, à barre droite ou sans barre, capitales ou non. Justes : 152 avant, 300 après ; colonnes mélangées : 74 avant, 0 après. Mêmes résultats dans les deux langages.
- **Les cinq motifs du premier avis :** cinq écritures de dates dans 22 régions, aucun contact ; titres en capitales, police unique, puce d'un mot et « Formation » nue dans une liste, anciens numéros du Bénin et de Côte d'Ivoire dans `to_check` : conformes, sans écart entre les langages.

### Exécuté

- **72 CV ordinaires** (18 mises en page, quatre personnes, français et anglais, une colonne, barre à gauche ou à droite), sortie attendue connue à la construction : 67 justes avant, 72 après, aucun mélange, aucune coordonnée fausse, aucun écart entre Python et JavaScript.
- **1 200 CV tirés au hasard :** 1 131 justes avant, 1 199 après ; 34 mélanges avant, 0 après. Le seul perdu : un titre maison versé dans la rubrique du dessus quand les postes tiennent autant de place que le texte ; la docstring le dit.
- **36 CV imprimés par Chromium,** lus à l'œil : aucun écart entre les langages.
- **Tests de la fiche :** verts. Contrôles des chiffres, de la longueur du point de rupture, des raisons, des marquages et de l'adaptateur : verts. Le contrôle du contenu signale la zone d'essai, parce que la fiche est en brouillon.
- **Zone d'essai :** les cinq cas rejoués dans les deux langues, conformes à leurs libellés.
- **Longueur :** 75, 75, 68 et 72 lignes. Le français et l'anglais de la docstring de N0 disent la même chose.
- **Non refait :** l'ouverture des sources et la mesure de latence, que cette correction ne touche pas et que le premier avis a vérifiées.

### Remarque

- Une adresse longue qui déborde de la barre jusqu'à moins de douze points du texte principal est collée à la ligne voisine : « garth.ellerby@example.com Thornbury Freight » sous « Contact ». Si elle le touche, l'adresse rendue est fausse (« …@example.comBâti »). Même sortie avant la correction, sur une page déjà mal imprimée : pas un motif.

## Dernière relecture par un relecteur neuf, 25 décembre 2026

REFUSÉE. Le motif du dernier avis est levé et rien ne régresse. Mais un CV ordinaire, titres à gauche et contenu à droite, perd le premier poste de l'expérience sans alerte. Le défaut est ancien : les trois versions l'ont.

### Motif : titres à gauche, contenu à droite, le premier poste sort de l'expérience

Tableau de traitement de texte à deux colonnes, sans marge particulière, imprimé par LibreOffice : titres en gras 14 dans la colonne de gauche, texte en corps 11 dans celle de droite, première ligne en face du titre. Région `FR`.

| Rubrique | Obtenu en Python | Attendu (et obtenu en JavaScript) |
|---|---|---|
| `header` | nom, coordonnées, **« Coloriste textile, Atelier Pervenche, 2021 – 2024 »** | nom, coordonnées |
| `experience` | « Préparation des bains de teinture », « Aide coloriste… », « Contrôle des nuances… », **« BTS Métiers de la mode, Roubaix, 2018 »** | les deux postes et leurs lignes, « Coloriste textile… » en tête |
| `education` | « Baccalauréat… », **« Colorimétrie »** | le BTS et le baccalauréat |

`not_found` et `to_check` sont vides : chaque rubrique cède sa première ligne à celle du dessus, et rien ne le signale.

- **Ampleur, LibreOffice, huit couples titre / texte :** Python faux sur six (13/10, 14/10, 14/11 sans et avec empattements, 16/11, 16/12), juste sur 12/10 et 13/11. JavaScript faux sur trois (14/10, 16/11, 16/12). Même sortie avec `c157ca4` et son parent.
- **Ampleur, Chromium :** 32 CV à titres en marge, texte en corps 10. Titre de 11 ou 12 points, de 13 à l'interligne serré, ou aligné sur la ligne de base : juste (16 CV). Titre de 13 points, en bloc ou en tableau, ou de 11 posé deux points plus bas : faux en Python, juste en JavaScript (12 CV). Titre de 14 points : faux dans les deux (4 CV).
- **Sans imprimante :** avec le `pdf()` de la zone d'essai, un titre de 14 posé 2,7 points plus bas que son texte de 11 donne la même sortie fausse en Python, juste en JavaScript. À 3,6 points et texte de 10, les deux sont faux.
- **Le lecteur n'en est pas averti :** la docstring ne parle que d'une date décalée de plus de trois points, qui « sort sur sa propre ligne ». Elle ne dit pas qu'un poste change de rubrique, ni que les deux langages diffèrent. La page et la zone d'essai n'en disent rien. Règles R2 et R5.
- **Cause :** un titre plus grand, aligné en haut avec son texte, a son bas plus de trois points plus bas. Il est donc lu après la première ligne. Python compare le bas des mots, JavaScript la ligne de base : le seuil n'est pas atteint au même moment.
- **Piste, essayée sur une copie :** comparer le milieu des mots. En Python, `cluster_objects(page, lambda w: (w["top"] + w["bottom"]) / 2, SAME_LINE)` ; en JavaScript, `y: transform[5] + 0.3 * height`. Aucune ligne de plus. Les tests de N0 restent verts (153 et 47), mes 536 CV de Chromium ne perdent aucune sortie juste, et douze des seize CV faux en Python redeviennent justes. LibreOffice : sept couples sur huit justes dans les deux langages. Restent 16/11, et 14/10 avec l'interligne large de Chromium : à corriger, ou à dire avec la conséquence.

### Ce qui est levé

- **Motif du dernier avis :** 380 CV imprimés par Chromium, 19 mises en page, cinq façons de poser les étiquettes, dont « Projets : » sous un poste puis « Compétences : » sous un autre, deux langues. Justes : 144 avant `c157ca4`, 96 avec, **380** maintenant, dans les deux langages.
- **Barre latérale aux titres plus petits :** deux, trois, quatre et six employeurs imprimés comme les titres, capitales ou non : colonnes séparées, sorties justes.
- **Les cinq motifs du premier avis :** cinq écritures de périodes dans dix régions, titres en capitales, police unique, mot d'une liste avec et sans puce, anciens numéros du Bénin et de Côte d'Ivoire : conformes, sans écart entre les langages.

### Les deux limites annoncées : pas des motifs

- **Étiquette prise pour un titre :** reproduite avec une étiquette imprimée exactement comme les titres. Ce n'est pas une mise en page courante, et je ne vois pas de règle simple. La docstring et le verdict de la page disent, dans les deux langues, que les postes suivants quittent l'expérience sans alerte.
- **Titres centrés dans deux colonnes :** reproduite. La mise en page existe sans être la plus courante, et la réparation n'est pas simple. La docstring dit le mélange sans alerte dans les deux langues, et le point de rupture ne promet que des titres « alignés sur leur texte ». Une barre aux titres centrés à côté d'une colonne aux titres à gauche est bien lue. À préciser : le mélange arrive aussi quand seuls les titres de la colonne principale sont centrés.

### Exécuté

- **156 CV ordinaires sans étiquette, imprimés par Chromium :** 39 mises en page, quatre personnes, deux langues, sortie attendue connue à la construction. Python : 128 justes dans les trois versions. JavaScript : 140. Les faux sont les titres en marge (motif) et les titres centrés (limite dite). Aucune coordonnée fausse, aucune régression.
- **Écarts entre Python et JavaScript :** les titres en marge (motif), les titres aux lettres espacées (dit), et quatre CV déjà mélangés par des titres centrés.
- **Tests de la fiche :** verts. Contrôles des chiffres, de la longueur du point de rupture, des raisons, des marquages et de l'adaptateur : verts. Celui du contenu signale des zones d'essai de fiches en brouillon.
- **Zone d'essai :** cinq cas, deux langues, conformes à leurs libellés.
- **Latence, médiane de sept :** une page, 28 ms en Python et 4 à 7 ms en JavaScript ; trois pages denses, 143 et 8 ms. La classe et la réserve de la docstring tiennent.
- **Longueur :** 75, 75, 68 et 72 lignes utiles.
- **Langues :** la page et la docstring de N0 disent la même chose en français et en anglais.
- **Non refait :** l'ouverture des sources, que le premier avis a vérifiées et que cette correction ne touche pas.

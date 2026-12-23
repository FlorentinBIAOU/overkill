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

REFUSÉE

Première lecture, 22 décembre 2026. Personnes et numéros inventés. Sorties identiques en Python et en JavaScript.

## Motif 1 : la colonne « Social Security Number » sort vide

| Entrée (N0) | Obtenu | Attendu |
|---|---|---|
| en-tête `Social Security Number`, valeur `123-45-6789` | `findings` vide | `social security number` (header) |
| en-tête `N° SS`, valeur `2850578006084` (numéro sans sa clé) | `findings` vide | idem |
| en-tête `Credit card` ou `Numéro de carte`, valeur masquée ou fausse | `findings` vide | `payment card` (header) |
| en-tête `Numéro de sécurité sociale`, même valeur (témoin) | `social security number` (header) | idem |

L’anglais est la version canonique, et « social security number » est le nom que le code donne lui-même à ce type : `header_kinds("social security number")` rend une liste vide. `header_only` ne prévient pas : il ne liste ni ce type ni la carte. Le lecteur lit donc « rien trouvé » sur une colonne de numéros sociaux. N2 a le même trou. Règles R2 et R5 : quelques mots dans `HEADERS` suffisent. `Postal code`, `Birthday` et `Né le` manquent aussi, mais `header_only` les couvre.

## Motif 2 : une colonne de SIRET est annoncée comme des cartes bancaires, et des taux comme des téléphones

| Entrée (N0) | Obtenu | Attendu |
|---|---|---|
| 2 000 SIRET fabriqués à clé juste, premier chiffre de 2 à 6 | 2 000 fois `payment card` | rien, ou limite dite |
| colonne `Taux` : `0.3333333333`, `0.6666666667`, `0.1428571429` | `phone`, 3 cases sur 3 | rien |

Le SIRET ordinaire suit la même clé (Luhn) que la carte, sur quatorze chiffres. La docstring parle de « certains numéros de commande et de version » et conseille : « lisez les décomptes ». Ici le décompte est plein, donc il trompe. Pour le téléphone, elle ne dit que des oublis, aucune fausse alerte. Règles R1, R2 et R5 : limiter les cartes de quatorze chiffres à leurs vrais préfixes, ne pas lire un téléphone après « 0. » dans un nombre décimal, ou nommer ces deux cas.

## Motif 3 : la docstring de N2 ne dit pas la même chose dans les deux langues

- `n2.py` et `n2.js` : « it takes some products, cities or **statuses** for people ».
- `doc.fr.yaml` : « il prend des produits, des villes ou des **sociétés** pour des personnes ».

Les réponses enregistrées et le vrai modèle, relancé, donnent raison au français : aucune colonne de statuts n’est signalée (dix-huit valeurs, deux langues), les colonnes de sociétés le sont dans les deux.

## Motif 4 : les chiffres anglais du verdict viennent d’un autre modèle que celui du service indiqué

La fiche annonce « all six » et « three » fausses alertes en anglais. Ces chiffres ont été mesurés avec `en_core_web_md`. Or la fiche envoie le lecteur vers le service tel quel et cite en source son modèle par défaut, `en_core_web_lg`, que le relevé déclare « non mesuré ici ». Rien sur la page ne le dit. Le modèle français, `fr_core_news_md`, n’y est pas nommé non plus. Règles R6 et R7. Mesurer avec le modèle par défaut, ou nommer sur la page les modèles mesurés.

## Exécuté

- `node scripts/test-snippets.mjs` : vert. Contrôles relancés sur une copie où la fiche est publiée : aucun problème pour elle.
- 89 colonnes à moi sur N0, dans les deux langages.
- Vrai modèle relancé (presidio-analyzer 2.2.366, modèles déjà téléchargés par le rédacteur), derrière un petit serveur HTTP local qui imite `/analyze` : 46 colonnes, clients par défaut Python et JavaScript, sorties identiques. Je n’ai pas lancé l’image Docker ni `en_core_web_lg`.
- Chiffres du verdict : 6 sur 6, 2 sur 5 en français, 3 sur 5 en anglais. Ils tiennent avec les modèles « md ». Le point de rupture tient dans les deux langues.
- Sources ouvertes : elles disent ce que la fiche leur fait dire. L’essai est conforme à ses libellés.

## Remarques

- Le verdict N2 découle des tests ; sur mes colonnes françaises de personnes, seule « Léa, Karim » sort vide.
- Le test de la raison de N1 utilise une liste de quatre prénoms écrite pour lui : il ne prouve rien sur une vraie liste.
- Une ligne de la docstring de N2 est bien plus longue que les autres.

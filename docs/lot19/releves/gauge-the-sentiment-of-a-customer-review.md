# gauge-the-sentiment-of-a-customer-review — relevé

| # | Où | Affirmation | Statut | Test |
|---|---|---|---|---|
| 1 | N0 breaking_point | ironie sans note rendue positive | démontrée | test_point_de_rupture_sans_note_l_ironie_passe_pour_un_compliment |
| 2 | N0 breaking_point | négation trop loin, perdue | démontrée | test_point_de_rupture_une_negation_a_plus_de_trois_mots_est_perdue |
| 3 | N0 breaking_point | avec une étoile, négatif et à relire | démontrée | test_la_note_rattrape_l_ironie_et_signale_le_desaccord |
| 4 | N1 breaking_point | une phrase sans opinion reçoit un avis | démontrée sur le jeu d'essai (inventé) | test_point_de_rupture_une_phrase_sans_opinion_recoit_un_avis |
| 5 | N2 breaking_point | étoiles rendues telles quelles, texte long non lu | démontrée (double) | n2 : les deux tests « point de rupture » |
| 6 | N3 breaking_point | avis hostile accepté s'il rend une étiquette | démontrée (double) | n3 : test « point de rupture » |

## Dix entrées ordinaires

Entrées écrites par le rédacteur à la manière d'avis courants, pas copiées d'avis réels : elles ne mesurent aucune justesse. N0, sans note, Python.

| # | Avis | Sortie | Mots retenus |
|---|---|---|---|
| 1 | Très bon produit, je recommande ! | positive | bon positive, recommande positive |
| 2 | Colis arrivé cassé, je suis très déçu. | negative | casse negative, decu negative |
| 3 | Livraison rapide mais l'emballage était abîmé | mixed | rapide positive, abime negative |
| 4 | Pas mal du tout | positive | mal positive |
| 5 | Rien à redire | positive | redire positive |
| 6 | Conforme à la description. | positive | conforme positive |
| 7 | J'ai commandé le 3 mars et reçu le 12. | unknown | — |
| 8 | Ne fonctionne plus au bout de deux semaines | negative | fonctionne negative |
| 9 | Bravo, trois semaines pour recevoir un carton vide | positive | bravo positive |
| 10 | On ne m'y reprendra pas. | unknown | — |
| 11 | Je ne pense pas que ce soit une bonne affaire | positive | bonne positive |
| 12 | Le serveur nous a ignorés toute la soirée | unknown | — |
| 13 | J'espérais mieux pour ce prix | unknown | — |
| 14 | Meilleur achat de l'année | unknown | — |
| 15 | Great value, would buy again | positive | great positive |
| 16 | Not what I expected | unknown | — |
| 17 | 5/5 👍 | unknown | — |
| 18 | Franchement pas terrible | negative | terrible negative |
| 19 | Trop top !!! | positive | top positive |
| 20 | Le SAV n'a jamais répondu à mes mails | unknown | — |
| 21 | Aucun souci, nickel | positive | souci positive, nickel positive |
| 22 | Fuit de partout. | unknown | — |

Fautes trouvées au premier passage et corrigées dans le code : « Franchement pas terrible » sortait positif ; « jamais été aussi satisfait » aurait été nié ; « souci » manquait à la liste. Restent fausses : 9 (ironie) et 11 (négation lointaine). Restent « unknown » : reproches sans mot de la liste.

Parité : 3000 suites de mots tirées à graine fixe, N0 et N1, sorties identiques en Python et JavaScript après avoir remplacé casefold par lower (« ß » divergeait).

## Latence mesurée (cette machine, moyenne de 50 appels)

| Niveau | 42 caractères Py / JS | 4200 caractères Py / JS |
|---|---|---|
| N0 | 0,01 / 0,02 ms | 0,34 / 0,14 ms |
| N1 (prédiction) | 0,01 / 0,01 ms | 0,37 / 0,14 ms |

Rejouée après la dernière retouche du code. Seules les classes de latence sont publiées. N2 et N3 : classes déclarées, non mesurées.

## Non testable, et pourquoi

- La justesse de N2 et N3 : aucun modèle n'a été appelé.
- Lexique contre modèle léger en français : **non mesuré**. L'installation de VADER-fr, TextBlob-fr et pyarrow dans le dossier temporaire, avec le téléchargement d'Allociné, a été refusée par le mode de permission ; rien n'a été tenté autrement. Les outils prêts à l'emploi sont donc cités, pas évalués.
- Chargement réel de transformers / transformers.js : non exécuté.
- Essai dans un navigateur : le module a été exécuté sous Node seulement.

## Infirmé
Rien.

## Défauts de production
- N0 et N1 : alphabet latin seulement ; « œ » coupe un mot (absent de la liste).

# gauge-the-sentiment-of-a-customer-review — relevé

| # | Où | Affirmation | Statut | Test |
|---|---|---|---|---|
| 1 | N0 breaking_point | sans note, « Très bon produit, je recommande » inconnu ; positif avec cinq étoiles ; « Problème réglé, merci » négatif | démontrée | test_point_de_rupture_sans_note_presque_tout_revient_inconnu |
| 2 | verdict | 32 avis inventés sans note, 29 « unknown » | démontrée | test_trente_deux_avis_nouveaux_29_restent_inconnus |
| 3 | N0 docstring, verdict | jamais « positive » sans note | démontrée | test_sans_note_un_compliment_n_est_jamais_rendu_positif |
| 3 bis | N0 docstring, verdict | un reproche hors liste sous cinq étoiles n'est pas signalé | démontrée | test_cinq_etoiles_et_un_reproche_signale_seulement_avec_les_mots_de_la_liste |
| 4 | N1 breaking_point | une phrase sans opinion reçoit un avis | démontrée sur le jeu d'essai (inventé) | test_point_de_rupture_une_phrase_sans_opinion_recoit_un_avis |
| 5 | N2 breaking_point | étoiles rendues telles quelles, texte long non lu | démontrée (double) | n2 : les deux tests « point de rupture » |
| 6 | N3 breaking_point | avis hostile accepté s'il rend une étiquette | démontrée (double) | n3 : test « point de rupture » |

## Dix entrées ordinaires

Entrées écrites par le rédacteur à la manière d'avis courants, pas copiées d'avis réels : elles ne mesurent aucune justesse. N0, sans note, code final, mêmes sorties en Python et en JavaScript. « badphrase » et « goodphrase » remplacent une tournure.

| # | Avis | Sortie | Mots retenus |
|---|---|---|---|
| 1 | Très bon produit, je recommande ! | unknown | bon positive, recommande positive |
| 2 | Colis arrivé cassé, je suis très déçu. | negative | casse negative, decu negative |
| 3 | Livraison rapide mais l'emballage était abîmé | mixed | rapide positive, abime negative |
| 4 | Pas mal du tout | unknown | mal positive |
| 5 | Rien à redire | unknown | redire positive |
| 6 | Conforme à la description. | unknown | conforme positive |
| 7 | J'ai commandé le 3 mars et reçu le 12. | unknown | — |
| 8 | Ne fonctionne plus au bout de deux semaines | negative | badphrase negative |
| 9 | Bravo, trois semaines pour recevoir un carton vide | unknown | bravo positive |
| 10 | On ne m'y reprendra pas. | unknown | — |
| 11 | Je ne pense pas que ce soit une bonne affaire | unknown | bonne positive |
| 12 | Le serveur nous a ignorés toute la soirée | unknown | — |
| 13 | J'espérais mieux pour ce prix | unknown | — |
| 14 | Meilleur achat de l'année | unknown | — |
| 15 | Great value, would buy again | unknown | great positive, goodphrase positive |
| 16 | Not what I expected | unknown | — |
| 17 | 5/5 👍 | unknown | — |
| 18 | Franchement pas terrible | negative | badphrase negative |
| 19 | Trop top !!! | unknown | top positive |
| 20 | Le SAV n'a jamais répondu à mes mails | unknown | — |
| 21 | Aucun souci, nickel | unknown | souci positive, nickel positive |
| 22 | Fuit de partout. | unknown | — |

## Reprise du 23 décembre 2026, après l'avis

Les dix entrées du motif 1 et les quatre du motif 2 sont dans les tests. Huit des dix sortent comme attendu ; « Arrived without any problem » et « Cher vendeur, merci pour votre sérieux », attendues positives, sortent « unknown » : leurs mots sont lus du bon côté, mais le code ne rend plus « positive » sans note.

Pourquoi. Trois lots de 32 avis ordinaires ont été écrits, chacun avant de voir ce que le code en faisait.

- Lot 1, sur une version aux listes complétées : sept « positive », dont cinq faux (« Super application qui plante à chaque ouverture », « Perfect way to ruin a birthday »).
- Lot 2, sur une version qui n'acceptait qu'un compliment court et entouré de mots connus : cinq « positive », dont trois faux (« Excellent pour caler une porte », « Bon débarras », « Nice try »).
- La réponse « positive » sans note a donc été retirée, puis le lot 3 a été écrit. Il n'a rien changé au code ; il est dans les tests.

Lot 3, code final. « Attendu » est mon jugement.

| Avis | Attendu | Sortie | Mots retenus |
|---|---|---|---|
| Bouilloire rapide et silencieuse, on en est contents | positive | unknown | rapide positive |
| Merci pour le petit mot dans le colis, ça fait plaisir | positive | unknown | — |
| Aucun défaut, coutures impeccables | positive | unknown | — |
| Trois ans que je l'ai, il tourne toujours | positive | unknown | — |
| Je recommande les yeux fermés | positive | unknown | recommande positive |
| Aide précieuse de la vendeuse, je repasserai | positive | unknown | — |
| Pas de mauvaise surprise, conforme aux photos | positive | unknown | mauvaise positive, conforme positive |
| Sac décousu au bout de deux sorties | negative | unknown | — |
| Efficace pour vider mon compte, ça oui | negative | unknown | efficace positive |
| On m'a facturé deux fois la même chambre | negative | unknown | — |
| Chambre bruyante, impossible de dormir | negative | unknown | — |
| La peinture s'écaille déjà, c'est du mauvais travail | negative | negative | mauvais negative |
| Ne répond ni au téléphone ni aux mails | negative | unknown | — |
| Produit périmé à la réception | negative | unknown | — |
| Jolie robe mais la fermeture coince | mixed | unknown | — |
| Bon goût, portions trop petites | mixed | unknown | bon positive |
| Une erreur dans ma commande, corrigée le jour même | positive | unknown | — |
| Honnête sans être exceptionnel | mixed | unknown | — |
| Exactly what I needed, thank you | positive | unknown | — |
| Third pair I have bought, still the best | positive | unknown | — |
| The driver was polite and early | positive | unknown | — |
| Soft, warm and easy to wash | positive | unknown | — |
| No regrets, great purchase | positive | unknown | great positive |
| Stopped charging after a week | negative | unknown | — |
| The colour washed out the first time | negative | unknown | — |
| Customer service hung up on me | negative | unknown | — |
| Fast at draining my battery | negative | unknown | fast positive |
| Missing screws, no manual, waste of money | negative | negative | missing negative |
| Lovely room, noisy street | mixed | unknown | — |
| Good sound but the strap snapped | mixed | unknown | good positive |
| Late by a day but the seller refunded the shipping | mixed | negative | late negative |
| It was fine, I guess | mixed | unknown | — |

Bilan : 29 « unknown », deux reproches trouvés sur douze, un avis mitigé rendu négatif, aucun « positive ». Avec cinq étoiles, les reproches des trois lots (35) sont signalés 4 fois : le signalement en manque la plupart. **Sans note, N0 ne suffit donc pas**, et le verdict le dit.

Erreurs restantes connues : un problème réglé, ou un retard excusé, ressort négatif ; « Cant recommend enough » ressort négatif ; une négation séparée du mot par un retour à la ligne n'est pas lue.

Parité N0 : 4 000 suites de mots tirées au hasard, une sur deux avec une note, aucun écart.

## Latence mesurée (cette machine, moyenne de 50 appels)

| Niveau | 42 caractères Py / JS | 4200 caractères Py / JS |
|---|---|---|
| N0 | 0,03 / 0,03 ms | 1,0 / 0,2 ms |
| N1 (prédiction) | 0,01 / 0,01 ms | 0,37 / 0,14 ms |

N0 rejoué avec le code final : 0,2 / 0,05 ms à 500 caractères, et jusqu'à 9 ms en Python au plafond de 20 000. La classe « <1 ms » vaut donc pour un avis courant. N1 n'a pas été rejoué : seule sa garde sur les notes a changé. Seules les classes de latence sont publiées. N2 et N3 : classes déclarées, non mesurées.

## Non testable, et pourquoi

- La justesse de N2 et N3 : aucun modèle n'a été appelé.
- Lexique contre modèle léger en français : **non mesuré**. L'installation de VADER-fr, TextBlob-fr et pyarrow dans le dossier temporaire, avec le téléchargement d'Allociné, a été refusée par le mode de permission ; rien n'a été tenté autrement. Les outils prêts à l'emploi sont donc cités, pas évalués.
- L'erreur attendue de N2 en Python au-delà des 512 jetons : déduite du code de transformers 4.57.0, lu et non exécuté. La coupe en JavaScript vient de l'avis du relecteur.
- Chargement réel de transformers / transformers.js : non exécuté.
- Essai dans un navigateur : le module a été exécuté sous Node seulement.

## Infirmé
Rien.

## Défauts de production
- N0 et N1 : alphabet latin seulement ; « œ » coupe un mot (absent de la liste).

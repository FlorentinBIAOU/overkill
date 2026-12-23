# `detect-fraudulent-payment-attempts` — relevé

Les noms de test sont ceux de Python ; les jumeaux JavaScript portent le même nom à la syntaxe près.

| # | Où | Affirmation | Statut | Test |
|---|---|---|---|---|
| 1 | N0 breaking_point | carte volée acceptée du premier coup : même réponse que pour un cadeau ; témoin signalé à la quatrième carte sur ce compte | démontrée | `test_point_de_rupture_une_carte_volee_acceptee_du_premier_coup` |
| 2 | N0 docstring | script qui change tout à chaque essai, ou qui attend plus d'une heure : aucun signal | démontrée | `test_point_de_rupture_un_script_qui_change_tout_ou_qui_attend` |
| 3 | N0 docstring | quatre règles et leurs limites | démontrée, de chaque côté de la limite | `test_les_quatre_regles_juste_sous_la_limite_puis_a_la_limite` |
| 4 | N0 docstring | commandes par téléphone, foyer de trois comptes, adresse partagée : signalés | démontrée | `test_les_faux_signalements_annonces` |
| 4 bis | N0 docstring | relever la dernière limite épargne les adresses partagées et signale plus tard qui change de compte à chaque carte | démontrée (5 et 7 cartes refusées) | `test_relever_la_limite_d_adresse_et_ce_que_cela_coute` |
| 5 | N0 docstring | `incomplete`, `missing`, `partial`, `skipped` | démontrée | `test_rien_trouve_ne_se_confond_pas_avec_pas_regarde` |
| 6 | N0 docstring | quatorze à dix-neuf chiffres : ni utilisés ni rendus ; 13 et 20 chiffres servent de clé | démontrée | `test_un_numero_de_carte_n_est_ni_utilise_ni_rendu` |
| 7 | N0 commentaire | secondes et millisecondes mélangées : refusées et comptées | démontrée | `test_secondes_et_millisecondes_melangees_se_voient` |
| 8 | N0 docstring | avis reçus en double, points Gmail | démontrée | `test_production_deux_avis_…`, `test_production_accents_decomposes_…` |
| 9 | N1 breaking_point | mêmes six nombres, seul le montant départage ; 3 sur 41 arrêtées, et 7 cadeaux sur 689 | démontrée | `test_point_de_rupture_la_carte_volee_et_le_cadeau_ont_le_meme_score` |
| 10 | N1 docstring | ne rien signaler a raison presque à chaque fois (0,99345 ici) | démontrée | `test_ne_rien_signaler_a_presque_toujours_raison` |
| 11 | N1 docstring | sans rééquilibrage, la somme des scores vaut le nombre de fraudes ; rééquilibrés, ils gonfleraient | démontrée | `test_les_scores_sont_des_probabilites_et_l_equilibrage_les_gonfle` |
| 12 | N1 docstring | seuil par commande tiré des deux coûts | démontrée | `test_le_seuil_suit_les_deux_couts` |
| 13 | N1 docstring | cinquante fraudes au moins | démontrée (49 refusées, 50 acceptées) ; le nombre est une règle d'usage | `test_production_l_entrainement_refuse_ce_qui_ne_suffit_pas` |
| 14 | N1 docstring JS | même résultat que scikit-learn | démontrée à un millionième | `test_parite_les_memes_probabilites_dans_les_deux_langages` |
| 15 | verdict | 20 000 commandes, 131 fraudes ; N1 : 93 et 189 ; N0 : 54 et 407 | démontrée | `test_verdict_n0_et_n1_sur_la_boutique_inventee` |
| 15 bis | verdict | coûts à 500 : 1 778 123 sans rien, 1 835 823 avec N0, 838 364 avec N1 ; N0 rentable à 358, plus à 359 ; 2 700 évités par essai de cartes ; 373 fausses alertes d'adresse partagée | démontrée | `test_verdict_ce_que_coute_chaque_niveau_sur_la_boutique_inventee` |
| 15 ter | verdict | limite d’adresse à 7 : mêmes 54 fraudes, 34 acheteurs dérangés, coût 1 649 323 ; N1 moins cher aux sept coûts ; jamais plus de 6 cartes refusées par adresse partagée | démontrée | `test_verdict_la_limite_d_adresse_a_7_rend_n0_rentable_sur_cette_boutique` |
| 15 quater | N1 `decide` | ne lève ni sur une commande, ni sur un montant ; `not-scored` | démontrée | `test_production_une_commande_illisible_n_est_pas_notee` |
| 16 | verdict | compte ancien détourné : N0 le signale, N1 non ; témoin avec un compte neuf | démontrée | `test_verdict_un_compte_ancien_detourne_n0_le_voit_n1_non` |
| 17 | N2, N3 `unavailable_reason` | raisonnement, dit « non essayé » | non testable : aucun modèle ici | — |
| 18 | verdict | le prestataire peut voir une carte dans d'autres boutiques | non testable : documentation citée en source | — |

## Dix entrées ordinaires

Situations de boutique écrites pour l'essai : le dépôt ne contient aucun paiement réel, et il ne doit pas en contenir. Sorties identiques en Python et en JavaScript.

```
Première commande
    {"status":"no-signal","signals":[],"missing":[],"read":0,"partial":0,"skipped":0}
Code de sécurité mal saisi trois fois, puis juste
    {"status":"no-signal","signals":[],"missing":[],"read":3,"partial":0,"skipped":0}
Quatrième refus de la même carte : plafond de paiement atteint
    {"status":"verify","signals":[{"rule":"declines-per-card","count":4,"limit":4}],"missing":[],"read":4,"partial":0,"skipped":0}
Un couple, une carte, deux comptes
    {"status":"no-signal","signals":[],"missing":[],"read":1,"partial":0,"skipped":0}
Un foyer de trois comptes sur une carte
    {"status":"verify","signals":[{"rule":"accounts-per-card","count":3,"limit":3}],"missing":[],"read":2,"partial":0,"skipped":0}
Vente flash, douze acheteurs derrière une même adresse, deux refus
    {"status":"no-signal","signals":[],"missing":[],"read":12,"partial":0,"skipped":0}
Même adresse partagée, cinq cartes refusées dans l’heure
    {"status":"verify","signals":[{"rule":"declined-cards-per-ip","count":5,"limit":5}],"missing":[],"read":40,"partial":0,"skipped":0}
Commandes saisies au téléphone par la boutique
    {"status":"verify","signals":[{"rule":"cards-per-account","count":4,"limit":4}],"missing":[],"read":3,"partial":0,"skipped":0}
Adresse du répartiteur de charge à la place de celle du client
    {"status":"incomplete","signals":[],"missing":["ip"],"read":30,"partial":30,"skipped":0}
Six cartes essayées sur un compte, adresse IPv6 changeante
    {"status":"verify","signals":[{"rule":"cards-per-account","count":6,"limit":4},{"rule":"declined-cards-per-ip","count":5,"limit":5}],"missing":[],"read":5,"partial":0,"skipped":0}
Cadeau payé depuis l’étranger, compte neuf
    {"status":"no-signal","signals":[],"missing":[],"read":0,"partial":0,"skipped":0}
Carte volée acceptée du premier coup
    {"status":"no-signal","signals":[],"missing":[],"read":0,"partial":0,"skipped":0}
```

Ce qui en découle : le premier manque est la carte qui passe du premier coup, d'où le point de rupture. Le foyer de trois comptes, la boutique qui saisit des commandes par téléphone et l'adresse partagée sont signalés à tort : c'est écrit dans la docstring, et la sortie est une vérification, pas un refus. L'adresse du répartiteur de charge aurait fait signaler tout le monde ; elle est écartée et déclarée illisible.

## Boutique inventée, profil par profil

Commandes de la graine 2, modèle entraîné sur la graine 1 (95 fraudes). Les parts de chaque profil sont des choix du rédacteur.

| Profil | Commandes | Signalées par N0 | Signalées par N1 |
|---|---|---|---|
| ordinaire | 16 085 | 0 | 0 |
| code mal saisi | 1 349 | 0 | 96 |
| adresse partagée | 1 159 | 373 | 31 |
| foyer | 553 | 0 | 43 |
| cadeau | 689 | 0 | 7 |
| commandes par téléphone | 34 | 34 | 12 |
| fraude : cartes à la chaîne | 54 | 54 | 54 |
| fraude : quelques cartes | 36 | 0 | 36 |
| fraude : premier coup | 41 | 0 | 3 |

Résultat qui va contre le verdict, publié dans la fiche : N1 fait mieux que N0 sur cette boutique. Avec les coûts inventés du test (500 par acheteur dérangé, montant plus 1 500 par fraude passée), N0 coûte même un peu plus que ne rien faire : 1 835 823 contre 1 778 123, et 838 364 pour N1. Deux raisons à garder en tête : les essais de cartes portent sur de petits montants, et leurs autres effets (frais, réputation auprès des banques) ne sont pas comptés. Ces trois totaux sont dans la fiche et tenus par un test. N0 devient rentable à 358 par acheteur dérangé. N1 revient moins cher que N0 aux sept coûts essayés, de 50 à 2 000.

N0 reste le verdict pour une raison qui ne vient pas de ces totaux : N1 refuse de s'entraîner sous cinquante fraudes confirmées, et la boutique inventée le favorise, puisqu'il y apprend et s'y mesure sur les mêmes profils de fraude.

La limite d’adresse à 7 a été confirmée après relecture : N0 passe sous « ne rien faire ». Le 7 reste un réglage de cette boutique, dont le tirage plafonne à 6 les cartes refusées par adresse partagée ; la limite par défaut reste donc 5, et l’appelant la change avec `rules`.

## Outil standard (R3)

Le contrôle antifraude du prestataire de paiement (`Stripe Radar`, par exemple) : il est nommé en premier dans le verdict, mais n'est pas un niveau, parce qu'il ne s'exécute pas hors ligne et qu'il dépend du prestataire. Ses règles par heure emploient les mêmes comptes que N0. Rien n'y a été essayé : documentation lue seulement.

## Latence

N0, liste de la dernière heure : 4 à 7 ms avec mille tentatives, dans les deux langages ; avec dix mille, 37 à 68 ms en Python et 12 à 16 ms en JavaScript ; avec cent mille, 358 ms en Python. La classe « ~10 ms » vaut donc jusqu'à quelques milliers de tentatives par heure, et la docstring dit de compter en base au-delà. N1 par commande : 0,38 ms en Python, moins d'un centième de milliseconde en JavaScript.

## Non testable, et pourquoi

L'efficacité sur de vraies fraudes : aucune donnée réelle étiquetée. Les limites de N0 sont des points de départ, la docstring le dit.

## Infirmé, et ce que le code fait réellement

Rien.

## Défauts de production

Trouvés en écrivant et corrigés : une adresse `Nom <adresse>` faisait un compte distinct ; un historique entièrement illisible sortait `no-signal` ; un `now` en millisecondes vidait l'historique sans le dire. Deux caractères de contrôle étaient retirés par Python et pas par JavaScript.

Trouvés à la relecture et corrigés : `decide` levait en Python sur un montant absent ou en texte et dans les deux langages sur une commande absente ; `check` levait aussi sur une commande absente. L’essai lisait 23:50 comme une heure future pour une commande de 00:05, et taisait les tentatives écartées.

## Rejoué après correction

Quinze saisies dans la zone d’essai : une seule ligne, trois refus de la même carte, minuit pile, minuit avec plus d’une heure d’écart, une carte de part et d’autre de minuit, matin puis soir, soir puis matin, lignes en désordre, une ligne tardive au milieu, IPv6, adresse privée, heure impossible, numéro de carte, « accepté ». Une réponse « À vérifier » seulement avec quatre cartes sur le compte dans l’heure. Une heure qui dépasse la commande de plus de douze heures est lue comme celle de la veille, la note de l’essai le dit.

## Écarts entre langages et fins de ligne

20 000 commandes hostiles tirées au hasard (accents, chiffres arabes, `\r\n`, caractères de contrôle, dates et champs du mauvais type), rejouées des deux côtés : aucun écart. Une fin de ligne Windows ne change ni une adresse e-mail ni la zone d'essai, testé.

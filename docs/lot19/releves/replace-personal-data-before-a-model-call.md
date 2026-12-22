# replace-personal-data-before-a-model-call — relevé

Tests : `content/snippets/replace-personal-data-before-a-model-call/n{0,2}.test.{py,js}`. Un test existe sous le même nom dans les deux
langages. Aucun marquage `INFIRMÉ` ni `DÉFAUT`. Toutes les personnes sont fictives.

| # | Où | Affirmation (citée) | Statut | Test |
|---|---|---|---|---|
| 1 | N0 breaking_point | « Un nom que vous n'avez pas fourni part en clair » ; Claire Fontaine remplacée | démontrée, avec témoin | test_point_de_rupture_un_nom_que_vous_n_avez_pas_fourni_part_en_clair |
| 2 | N0 docstring | « It does not see … » nom mal orthographié, adresse, date de naissance, pseudonyme, récit | démontrée | test_point_de_rupture_ce_que_la_docstring_dit_ne_pas_voir |
| 3 | N0 docstring | le retour est exact ; chaque écriture a son jeton | démontrée | test_l_aller_retour_est_exact, test_un_nom_connu_est_reconnu_sous_ses_ecritures_et_chacune_a_son_jeton |
| 4 | N0 docstring | « a value replaced by mistake comes back too » | démontrée | test_un_faux_positif_revient_exactement |
| 5 | N0 docstring | jetons stables d'un tour à l'autre ; danger d'un coffre partagé | démontrée | test_les_jetons_restent_stables_d_un_tour_a_l_autre, test_un_coffre_partage_revelerait_le_nom_d_un_autre |
| 6 | N0 commentaire | jeton échappé en Markdown ou en minuscules relu ; jeton inconnu signalé | démontrée | test_les_jetons_abimes_par_le_modele_sont_relus_ou_signales |
| 7 | N0 production | vide, énorme, hostile, NFD, insécables, pleine largeur, jeton tapé par l'auteur | démontrée | test_production_… |
| 7 bis | N0 docstring | chaque mot d'un nom est cherché seul (Li, Ng, Van), sauf une lettre isolée ; « Van » seulement avec une majuscule | démontrée, limites comprises | test_un_nom_court_fourni_est_remplace_partout, test_les_deux_limites_d_un_mot_cherche_seul |
| 7 ter | N0 docstring | « any run of nine digits or more » : numéros de sécurité sociale français (Corse comprise) et américains | démontrée | test_neuf_chiffres_ou_plus_sont_remplaces |
| 7 quater | N0 `known` | étiquette de A à Z ; toute autre lève au lieu de produire un jeton illisible | démontrée | test_production_une_etiquette_illisible_est_refusee |
| 8 | N1 unavailable_reason | une liste remplace « une pierre rose », ne contient pas « Ramel » | démontrée | test_une_liste_de_prenoms_remplace_aussi_les_mots_ordinaires |
| 9 | N2 breaking_point | « Bonjour Ramel » sort intact, Karim est remplacé | démontrée sur réponses enregistrées, avec témoin | test_point_de_rupture_un_prenom_que_le_modele_ne_reconnait_pas_part_en_clair |
| 10 | verdict | quatorze messages : N0 en laisse dix, N2 aucun | démontrée, égalité stricte, sur réponses enregistrées | test_verdict_sur_quatorze_messages_ordinaires |
| 10 bis | verdict | « mehdi » et le nom de famille de « Zoé Blanc » échappent à N2 ; fournis, ils sont remplacés | démontrée sur réponses enregistrées | test_verdict_un_nom_courant_peut_aussi_echapper_au_modele |
| 11 | verdict | « Ramel » échappe aussi à N0 ; fourni, il est remplacé aux deux niveaux | démontrée (R4) | test_verdict_n0_et_n2_sur_le_point_de_rupture_de_n2 |
| 12 | N2 docstring | fenêtres de 500 caractères ; morceaux joints ; seconde lecture en capitales ; trois étiquettes ; introuvable lève | démontrée | test_production_la_fin_d_un_long_texte_est_lue et les quatre suivants |
| 13 | N2 production | vide, plafond, panne, NFD, coffre reçu, chargement par défaut | démontrée | test_production_… |
| 14 | N3 unavailable_reason | l'appel enverrait le texte entier | non testable : raisonnement, aucun code | — |

## Ce qui a tourné avec le vrai modèle

Le 22 décembre 2026, hors du dépôt : `transformers` 5.27.1 et `@huggingface/transformers` 4.3.2, sur
processeur. Les réponses de `RECORDED` et de l'essai en sortent, sans retouche.

- L'appel simple coupe bien le texte : sur 3 984 caractères finissant par « Voyez avec Oumar Traoré. », il ne
  voit pas le nom ; l'extrait le remplace, et l'aller-retour est exact.
- Transformers.js ne rend pas la position des jetons et son regroupement `simple` colle des jetons non voisins
  (« H German » pour « Htet Germann »). D'où le regroupement écrit dans l'extrait, le même dans les deux langages.
- À réponses de modèle égales, Python et JavaScript rendent le même texte sur les 90 messages. Les deux versions
  du modèle diffèrent sur 15 d'entre eux : la version JavaScript est quantifiée.
- Latence : quelques centièmes de milliseconde pour N0 ; de cinquante à trois cents millisecondes par message
  pour N2 en Python, une cinquantaine en JavaScript.

## Après la relecture

Le vrai modèle a été relancé sur les seize messages du relecteur, sans nom fourni, avec le code corrigé : N2 laisse
un nom dans deux d'entre eux, dans les deux langages, comme l'avis le disait. L'aller-retour est exact sur les seize.

| Entrée | Python | JavaScript |
|---|---|---|
| Je m'appelle Zoé Blanc et je souhaite changer mon adresse. | texte inchangé | Je m'appelle [PERSON_1] Blanc et je souhaite changer mon adresse. |
| salut c'est mehdi, tu peux rappeler lucie stp | salut c'est mehdi, tu peux rappeler [PERSON_1] | identique |

Prix du seuil à neuf chiffres : un numéro de commande ou un montant de neuf chiffres est remplacé aussi, et revient
exactement. Prix des mots courts : avec « Yann Le Goff » fourni, « Le » en tête de phrase est remplacé, et revient.
Un identifiant national qui n'est ni français ni américain et compte moins de neuf chiffres n'est pas vu.

## Quatorze messages écrits pour la fiche

Sortie de N2 en JavaScript, sans nom fourni. N0 sans nom fourni laisse un nom dans les quatorze ; avec
l'expéditeur fourni, dans dix.

| Entrée | Sortie |
|---|---|
| Bonjour, je suis Claire Fontaine, ma commande n'est toujours pas arrivée. Vous pouvez me joindre au 06 12 34 56 78. | Bonjour, je suis [PERSON_1], ma commande n'est toujours pas arrivée. Vous pouvez me joindre au [PHONE_1]. |
| Bonjour, je vous écris pour ma fille Léa, qui n'a pas reçu son colis. Cordialement, Claire Fontaine | Bonjour, je vous écris pour ma fille [PERSON_1], qui n'a pas reçu son colis. Cordialement, [PERSON_2] |
| Merci de livrer chez ma voisine Mme Lemoine, au 12 rue Victor Hugo, 69002 Lyon. | Merci de livrer chez ma voisine Mme [PERSON_1], au 12 [PLACE_1], 69002 [PLACE_2]. |
| bonjour c'est karim benali, j'ai changé d'adresse mail : karim.benali@example.org | bonjour c'est [PERSON_1], j'ai changé d'adresse mail : [EMAIL_1] |
| Suite à mon échange avec Thomas de votre service, je souhaite annuler l'abonnement. | Suite à mon échange avec [PERSON_1] de votre service, je souhaite annuler l'abonnement. |
| Le chèque est au nom de DUPONT-MOREAU Jean-Baptiste, merci de corriger. | Le chèque est au nom de [PERSON_1]-[PERSON_2] [PERSON_3], merci de corriger. |
| Mon mari Oumar Traoré passera chercher la commande jeudi, est-ce possible ? | Mon mari [PERSON_1] passera chercher la commande jeudi, est-ce possible ? |
| Pierre a posé une pierre rose dans le jardin de Rose. | [PERSON_1] a posé une [PERSON_2] [PERSON_3] dans le jardin de [PERSON_4]. |
| Je vous transfère le message de Nguyen Thi Hoa, elle attend votre réponse avant vendredi. | Je vous transfère le message de [PERSON_1], elle attend votre réponse avant vendredi. |
| Le Dr Marchand m'a prescrit un arrêt jusqu'au 14 mars, à transmettre à Sophie aux RH. | Le Dr [PERSON_1] m'a prescrit un arrêt jusqu'au 14 mars, à transmettre à [PERSON_2] aux RH. |
| Rappeler M. Petit au sujet de la facture 2026-0417, il n'a pas payé. | Rappeler [PERSON_1] au sujet de la facture 2026-0417, il n'a pas payé. |
| Hello, my name is Sarah Whitfield and my son Noah left his jacket at your Leeds store. | Hello, my name is [PERSON_1] and my son [PERSON_2] left his jacket at your [PLACE_1] store. |
| Salut, tu peux dire à Fatou et à Jean-Luc que la réunion est décalée ? | Salut, tu peux dire à [PERSON_1] et à [PERSON_2] que la réunion est décalée ? |
| Signé : K. Benali, gérant de la SARL Boulangerie Martin | Signé : [PERSON_1], gérant de la [ORG_1] |

La version Python remplace aussi « passera » dans le message d'Oumar Traoré : un faux positif, qui revient exactement.

## Dix entrées ordinaires

Les dix premiers textes français portant un nom dans la partie validation de
[ai4privacy/open-pii-masking-500k](https://huggingface.co/datasets/ai4privacy/open-pii-masking-500k-ai4privacy).
Ils n'ont pas été écrits pour la fiche ; ils sont synthétiques, une vraie donnée personnelle étant interdite ici.
Sortie de N2 en Python.

| Entrée | Sortie |
|---|---|
| Ma mère Astrit Nani Kofi est née à Ruswil en février/75 | Ma mère [PERSON_1] est née à [PLACE_1] en février/75 |
| Lesушки Noris peuvent être atteints à rocalça@outlook.com pour les demandes de partenariat pour les événements de danse. | Lesушки [PERSON_1] peuvent être atteints à [EMAIL_1] pour les demandes de partenariat pour les événements de danse. |
| Nous remercions Dzevad Gutwirth pour son soutien à notre projet de bijoux de créature fantastique. Nous sommes heureux de l'avoir comme partenaire. | Nous remercions [PERSON_1] pour son soutien à notre projet de bijoux de créature fantastique. Nous sommes heureux de l'avoir comme partenaire. |
| La poème postcoloniale est intitulée : Mtre et est dédiée à Sazgar Gussoni. | La poème postcoloniale est intitulée : Mtre et est dédiée à [PERSON_1]. |
| Bonjour Loriana Ylla, je me demandais si vous seriez intéressé pour participer à un atelier sur les symboles culturels et les motifs maritimes. Il aura lieu à Luthern le 7e janvier 1993. Pouvez-vous me donner votre R7017365 pour que je puisse vous inscrire ? | Bonjour [PERSON_1], je me demandais si vous seriez intéressé pour participer à un atelier sur les symboles culturels et les motifs maritimes. Il aura lieu à [PLACE_1] le 7e janvier 1993. Pouvez-vous me donner votre R7017365 pour que je puisse vous inscrire ? |
| Ajljin : 'Je suis très excité de commencer ce projet ! Quel est le prochain étape ?' | [PERSON_1] : 'Je suis très excité de commencer ce projet ! Quel est le prochain étape ?' |
| 1h27 Evica Shalaku Tepedino : 'J'ai trouvé un document intéressant sur la bataille de Bordeaux Chartrons-Grand Parc-Jardin Public. Il contient des informations sur les 34 soldats qui y ont participé.' | 1h27 [PERSON_1] : 'J'ai trouvé un document intéressant sur la bataille de [PLACE_1] [PLACE_2]-[PLACE_3]-[PLACE_4]. Il contient des informations sur les 34 soldats qui y ont participé.' |
| Naphtali Mártin de Tavernier Bronchales sera en charge de la logistique pour le projet de culture sur toit. Vous pouvez la joindre à S1946@yahoo.com ou au +2-897-558 4956. | [PERSON_1] de [PLACE_1] [PLACE_2] sera en charge de la logistique pour le projet de culture sur toit. Vous pouvez la joindre à [EMAIL_1] ou au [PHONE_1]. |
| Le 22/08/1945 de Julián a été ajouté aux documents de la société. | Le 22/08/1945 de [PERSON_1] a été ajouté aux documents de la société. |
| Le N0H 1B0 de Tüba est L9N. | Le N0H 1B0 de [PLACE_1] est L9N. |

Sur les 76 textes de cet échantillon qui portent un nom, N2 laisse au moins un mot de nom dans six : Aliman, Ayan,
Nashaat, Nyma Bedra, Ramel, et une particule « von ». Le point de rupture de N2 en vient. Les noms y sont plus
rares que dans un courrier ordinaire ; ce décompte n'est pas publié sur la fiche.

## Non testable, et pourquoi

- Ce que le modèle répondra à un autre texte : les tests rejouent des réponses enregistrées.
- Ce que le modèle généraliste fait des jetons (les recopier, les traduire, les oublier) : `put_back` rend la liste
  des jetons absents et des jetons inconnus, l'appelant tranche.

## Outils regardés et non retenus

- **Presidio** 2.2.366 (MIT) : bibliothèque Python, configuration par défaut en anglais seulement. L'essai en français
  avec `fr_core_news_lg` n'a pas abouti, le téléchargement n'ayant pas fini : aucune comparaison chiffrée.
- **openai/privacy-filter** (Apache 2.0) : non mesuré, même raison. La fiche d'un modèle dérivé
  (OpenMed/privacy-filter-multilingual-v2) dit son entraînement « English-only ».
- **Jean-Baptiste/camembert-ner** (MIT) : français seulement ; la fiche sert deux langues.

## Constaté ailleurs

`mask-personal-data-in-chat` N0 masque une date suivie d'une heure : « rendez-vous le 01/02/2026 14:30 » devient
« rendez-vous le [phone]:30 ». Vérifié sur l'extrait JavaScript publié ; non corrigé, ce n'est pas cette fiche.

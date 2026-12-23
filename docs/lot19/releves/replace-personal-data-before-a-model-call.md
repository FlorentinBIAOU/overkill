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
| 7 ter A | N0 docstring | deux valeurs collées ou séparées de « / » ou « - » sont remplacées toutes les deux, parfois sous un seul jeton | démontrée sur les entrées de l'avis et deux mille paires tirées au hasard | test_deux_coordonnees_collees_ou_separees_d_un_signe_sont_remplacees, test_deux_mille_paires_tirees_au_hasard_ne_laissent_rien_a_moitie |
| 7 ter B | N0 docstring | ce qui se lit comme une date ou une référence datée reste en place | démontrée | test_dates_montants_references_et_plages_ordinaires_restent_en_place |
| 7 ter C | N0 docstring | les formes dont une partie reste en clair, une par une | démontrée | test_les_restes_en_clair_que_la_docstring_annonce |
| 7 ter D | N0 production | les fins de ligne Windows donnent les mêmes jetons | démontrée | test_production_les_fins_de_ligne_windows_ne_changent_rien |
| 7 ter E | N0 docstring | un numéro de huit chiffres groupé est vu, aux deux niveaux ; les écritures ambiguës partent en clair, l'indicatif ou `known` y remédie | démontrée | test_un_telephone_de_huit_chiffres_groupes_est_remplace, test_un_telephone_de_huit_chiffres_groupes_est_remplace_ici_aussi |
| 7 ter F | N0 docstring | montants, scores, listes annoncées, dates, heures et années de huit chiffres restent en place | démontrée | test_huit_chiffres_ordinaires_restent_en_place |
| 7 ter G | N0 `known` | un nom turc (« Işık ») est vu quelle que soit la casse, dans les deux langages | démontrée | test_un_nom_turc_est_reconnu_sans_egard_a_la_casse |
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
- Latence : N0 est remesuré plus bas, après la correction ; de cinquante à trois cents millisecondes par message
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

## Après le second refus (23 décembre 2026)

Le motif de téléphone franchissait la frontière entre deux numéros, puis la seconde occurrence, en chevauchement, était
écartée. Trois changements dans N0, repris par N2 : une suite de chiffres n'a plus de longueur maximale et s'arrête où
commence un numéro de forme connue ou une date ; deux occurrences qui se chevauchent donnent leur réunion ; une date est
reconnue pour être laissée en place, y compris deux fois de suite.

- **Tirage hors du dépôt**, dans les deux langages, sorties identiques : douze mille textes de deux valeurs (téléphones de
  dix pays, IBAN de dix pays, numéros de sécurité sociale, cartes, adresses électroniques, nom et adresse connus) sous
  38 séparateurs, puis douze mille autres de deux ou trois valeurs, sans valeur connue. L'extrait refusé laissait un
  reste dans 2 481 des douze mille premiers. L'extrait corrigé en laisse un dans 42, tous d'une seule famille, dite dans la
  docstring : une adresse ou un nom connu, collé sans rien à un autre mot ou à un chiffre. Aucun dans les douze mille autres.
- **Fausses alertes** : sur les 46 299 lignes sans arobase des textes du dépôt, 302 jetons au lieu de 283.
- **Latence de N0**, message de 118 caractères, puis 5 000, 20 000 et 200 000 caractères : 0,12, 3,3, 13 et 130 ms en
  Python ; 0,03, 0,6, 2,5 et 31 ms en JavaScript. Onze entrées hostiles de cent mille caractères ou plus : moins d'une
  demi-seconde chacune. L'extrait refusé prenait 1,8 ms en Python sur 5 000 caractères.
- **Non rejoué** : le vrai modèle de N2, dont les poids sont introuvables sur la machine. Ses réponses enregistrées passent.
- **Prix** : « 10 000-20 000 € », « Tailles 36 38 40 42 44 » ou « 08.30 - 12.00 / 14.00 - 18.00 » deviennent un jeton, et
  reviennent exactement. Deux numéros étrangers à la suite, ou un IBAN et un téléphone séparés d'une espace, partagent un jeton.

Messages essayés sans rien de fourni, sorties identiques en Python et en JavaScript :

| Entrée | Sortie |
|---|---|
| Claire Fontaine - 06 12 34 56 78 / 04 72 10 20 30 | Claire Fontaine - [PHONE_1] / [PHONE_2] |
| Tél. 06 12 34 56 78 - 04 72 10 20 30 | Tél. [PHONE_1] - [PHONE_2] |
| 06.12.34.56.78 / 04.72.10.20.30 | [PHONE_1] / [PHONE_2] |
| 06 12 34 56 78 ou 04 72 10 20 30 | [PHONE_1] ou [PHONE_2] |
| 06 12 34 56 78 06 98 76 54 32 07 11 22 33 44 | [PHONE_1] [PHONE_2] [PHONE_3] |
| 06 12 34 56 78/79 | [PHONE_1] |
| 06-12-34-56-78–04-72-10-20-30 | [PHONE_1]–[PHONE_2] |
| +33 6 12 34 56 78/+33 4 72 10 20 30 | [PHONE_1]/[PHONE_2] |
| +33612345678+33472102030 | [PHONE_1][PHONE_2] |
| +33 6 12 34 56 78 / 04 72 10 20 30 | [PHONE_1] / [PHONE_2] |
| +32 470 12 34 56 / 0475 65 43 21 | [PHONE_1] / [PHONE_2] |
| 02/123 45 67 - 0470/12 34 56 | [PHONE_1] |
| (415) 555-0123 / (415) 555-0199 | [PHONE_1] / [PHONE_2] |
| 415-555-0123 415-555-0199 ext. 12 | [PHONE_1] [PHONE_2] ext. 12 |
| claire@example.org/paul@example.org | [EMAIL_1]/[EMAIL_2] |
| claire@example.org-paul@example.org | [EMAIL_1] |
| claire@example.org+paul@example.org | [EMAIL_1] |
| claire@example.org06 12 34 56 78 | [EMAIL_1] |
| 06 12 34 56 78claire@example.org | [EMAIL_1] |
| claire@example.org / 06 12 34 56 78 | [EMAIL_1] / [PHONE_1] |
| FR76 3000 6000 0112 3456 7890 189 / 06 12 34 56 78 | [IBAN_1] / [PHONE_1] |
| FR76 3000 6000 0112 3456 7890 189 06 12 34 56 78 | [IBAN_1] |
| FR76 3000 6000 0112 3456 7890 189 DE89 3704 0044 0532 0130 00 | [IBAN_1] [IBAN_2] |
| NL91 ABNA 0417 1643 00 MT84 MALT 0110 0001 2345 MTLC AST0 01S | [IBAN_1] [IBAN_2] |
| FR14 2004 1010 0505 0001 3M02 606 GB29 NWBK 6016 1331 9268 19 | [IBAN_1] [IBAN_2] |
| FR76 3000 6000 0112 3456 7890 189 Merci | [IBAN_1] Merci |
| 1 85 05 78 006 084 36 / 06 12 34 56 78 | [NUMBER_1] / [PHONE_1] |
| 1 85 05 78 006 084 / 36 | [NUMBER_1] |
| 1 85 05 2A 006 084 36 - 06 12 34 56 78 | [NUMBER_1] - [PHONE_1] |
| 06 12 34 56 78 - 1 85 05 2A 006 084 36 | [PHONE_1] |
| 123-45-6789/987-65-4321 | [NUMBER_1] |
| 4111 1111 1111 1111 4222 2222 2222 2222 | [NUMBER_1] |
| 06 12 34 56 78, né le 01/02/1985 | [PHONE_1], né le 01/02/1985 |
| 06 12 34 56 78 01/02/2026 | [PHONE_1] 01/02/2026 |
| 01/02/2026 06 12 34 56 78 | 01/02/2026 [PHONE_1] |
| le 01/02/2026 14:30 | inchangé |
| du 01-02-2026 01-03-2026 | inchangé |
| du 01/02/2026 - 03/02/2026 | inchangé |
| du 01/02/2026-03/02/2026 | inchangé |
| du 01/02 - 01/03/2026 | inchangé |
| du 01/02/26 au 03/02/26 | inchangé |
| 01/02/26 - 03/02/26 | inchangé |
| 03/2026 - 04/2026 | inchangé |
| 2026-02-01/2026-02-15 | inchangé |
| Exercice 2024/2025 - 2025/2026 | inchangé |
| Facture 2026-0417 / 2026-0418 | inchangé |
| Commande n° 1204567 / 1204568 | inchangé |
| pages 120-135 et 140-152 | inchangé |
| 12 500,00 € - 15 000,00 € | inchangé |
| entre 10 000 et 20 000 € | inchangé |
| 10 000 - 20 000 € | inchangé |
| 1 250 000,50 FCFA | inchangé |
| 69002 Lyon / 75011 Paris | inchangé |
| lots 0012-0045 | inchangé |
| ouvert 08h30-12h00 / 14h00-18h00 | inchangé |
| de 8:30 à 12:00 / 14:00-18:00 | inchangé |
| Taille 38/40, réf. AB-2041/B | inchangé |
| Réunion le 3 mars 2026 à 14 h 30 | inchangé |
| version 2.14.3 / 2.15.0 | inchangé |
| RDV 12/03 10:30 ou 13/03 14:00 | inchangé |
| Vol AF1234 / AF1235 | inchangé |
| 12 rue des Lilas, 69002 Lyon | inchangé |
| note 12/20 - 15/20 | inchangé |
| colis de 3 x 250 g, 45 cm | inchangé |
| 3 enfants, 2 adultes, chambre 204-205 | inchangé |
| TVA 20 % sur 1 200,00 € | inchangé |
| Le 24/12/2026 de 9 h à 12 h | inchangé |
| 12/25/2026 - 01/05/2027 | inchangé |
| semaine 04 01/02/2026 | inchangé |
| SIRET 552 100 554 00025 | SIRET [NUMBER_1] |
| Tailles 36 38 40 42 44 | Tailles [NUMBER_1] |
| 08.30 - 12.00 / 14.00 - 18.00 | [PHONE_1] |
| 10 000-20 000 € | [NUMBER_1] € |

## Après la troisième lecture (23 décembre 2026)

Un téléphone de huit chiffres sans indicatif partait en clair. Les groupements reconnus (2-2-2-2, 2-3-3, 3-2-3, 2-2-4, et
4-4 avec une espace) viennent des règles d'écriture de [libphonenumber](https://github.com/google/libphonenumber/blob/master/resources/PhoneNumberMetadata.xml),
où 53 territoires ont un tel format sans préfixe national, certains (Chine, Italie, Japon) pour des numéros spéciaux seulement.

- **Tirage** : 24000 textes de deux valeurs dont une de huit chiffres au moins, sorties identiques et retour exact dans les deux
  langages. Il reste un numéro en clair dans 7, tous lus comme une date (« 30 25 2063 »), limite dite dans la docstring.
- **Fausses alertes** : sur les 46 541 lignes sans arobase des textes du dépôt, 374 jetons au lieu de 363.
- **Latence de N0**, qui remplace les mesures ci-dessus : 118, 5 000, 20 000 et 200 000 caractères, de 0,12 à 0,17, de 4 à 7, de 17 à 25 et de 170 à 263 ms en
  Python ; de 0,04 à 0,06, de 0,7 à 1,3, de 3 à 5 et de 36 à 59 ms en JavaScript (deux mesures, machine plus ou moins chargée).
- **Prix** : une liste non annoncée (« 12 15 09 18 »), une adresse IP à groupes de deux chiffres ou « 12 450 300 abonnés »
  deviennent un jeton, et reviennent exactement.
- **Après la quatrième lecture** : « note(s) » et « marks » n’annoncent plus une liste, car « Note : » précède souvent un
  téléphone. Une suite de notes scolaires devient donc un jeton, et revient exactement.
- **Corrigé aussi** : `120 000 - 150 000 €` reste en place ; « Işık » fourni couvre `ışık` et `ISIK` en JavaScript comme en Python.

| Entrée | Sortie |
|---|---|
| Bonjour, je suis à Lomé, rappelez-moi au 90 12 34 56. Merci | Bonjour, je suis à Lomé, rappelez-moi au [PHONE_1]. Merci |
| Tél. 76 12 34 56 (Bamako) | Tél. [PHONE_1] (Bamako) |
| Tél : 70 12 34 56 / 78 65 43 21 | Tél : [PHONE_1] / [PHONE_2] |
| Tunis : 20 123 456 | Tunis : [PHONE_1] |
| My number is 20 12 34 56, I live in Copenhagen | My number is [PHONE_1], I live in Copenhagen |
| Call me on 8123 4567 tomorrow | Call me on [PHONE_1] tomorrow |
| +228 90 12 34 56 | [PHONE_1] |
| Sénégal 77 123 45 67 | Sénégal [NUMBER_1] |
| 412 34 567 (Oslo) | [PHONE_1] (Oslo) |
| Haïti 34 10 1234 | Haïti [PHONE_1] |
| 03 123 456 | [PHONE_1] |
| 90.12.34.56 ou 90-12-34-56 | [PHONE_1] ou [PHONE_2] |
| 70 12 34 56/57 | [PHONE_1] |
| 70 12 34 56 78 65 43 21 | [NUMBER_1] |
| 70 12 34 56 06 12 34 56 78 | [PHONE_1] [PHONE_2] |
| 90 12 34 56 le 01/02/2026 | [PHONE_1] le 01/02/2026 |
| 90 12 34 56, 91 22 33 44 | [PHONE_1], [PHONE_2] |
| 90 12 34 56claire@example.org | [EMAIL_1] |
| +228 90123456 | [PHONE_1] |
| 90123456 | inchangé |
| 2222-1234 | inchangé |
| 2012 3456 | inchangé |
| 20 123 000 | inchangé |
| 2222 12 34 | inchangé |
| 99 123456 | inchangé |
| 555 1234 | inchangé |
| 12 500 000 FCFA | inchangé |
| 12 345 678 FCFA | inchangé |
| montant 12 345 678,90 € | inchangé |
| 12.345.678 € | inchangé |
| €12 345 678 | inchangé |
| $ 12 345 678 | inchangé |
| 10 500 000 habitants | inchangé |
| 12 450 300 abonnés | [PHONE_1] abonnés |
| 1 250 000 FCFA | inchangé |
| 120 000 - 150 000 € | inchangé |
| budget 120 000 - 150 000 € | inchangé |
| scores 12 15 09 18 | inchangé |
| Notes : 12 14 09 17 | Notes : [PHONE_1] |
| Nom : Koffi. Note : 90 12 34 56, rappeler le soir | Nom : Koffi. Note : [PHONE_1], rappeler le soir |
| Notes: 20 12 34 56, call after 6pm | Notes: [PHONE_1], call after 6pm |
| Note : 90 12 34 56 est mon nouveau numéro | Note : [PHONE_1] est mon nouveau numéro |
| Tailles 36 38 40 42 | inchangé |
| 21-19 18-21 21-15 | inchangé |
| 21-19 18-21 | inchangé |
| 6-4 7-5 6-3 | inchangé |
| 12 03 26 09h30 | inchangé |
| 12 03 26 09:30 | inchangé |
| le 12 03 2026 | inchangé |
| le 12-03-2026 09 h | inchangé |
| 3 March 2026 1430 | inchangé |
| exercices 2024 2025 | inchangé |
| 2019-2024 | inchangé |
| 2026-0417 | inchangé |
| lots 0012-0045 | inchangé |
| articles 1240-1245 | inchangé |
| de 1200 à 1500 € | inchangé |
| 1200-1500 € | inchangé |
| 12 15 09 18 pour finir | [PHONE_1] pour finir |
| 10.20.30.40 | [PHONE_1] |
| 69002 Lyon 75011 Paris | inchangé |
| BP 123 69002 Lyon | inchangé |
| facture 20260417 | inchangé |
| 10 20 30 40 % | inchangé |
| version 12.04.05 | inchangé |
| SIREN 552 100 554 | SIREN [NUMBER_1] |
| 06 12 34 56 78 / 04 72 10 20 30 | [PHONE_1] / [PHONE_2] |
| commande 1204567 / 1204568 | inchangé |
| 12 rue des Lilas 69002 Lyon | inchangé |
| 4111 1111 1111 1111 | [NUMBER_1] |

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

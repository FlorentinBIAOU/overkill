# find-personal-data-in-a-spreadsheet — relevé

Tests : `content/snippets/find-personal-data-in-a-spreadsheet/n{0,2}.test.{py,js}`, mêmes noms dans les deux langages.
Aucun marquage. Personnes et numéros fictifs.

| # | Où | Affirmation | Statut | Test |
|---|---|---|---|---|
| 1 | N0 breaking_point | « Suivi par » avec « Claire Fontaine » sort vide ; sous « Nom » signalé | démontrée, avec témoin | test_point_de_rupture_des_noms_sous_suivi_par_ne_sont_pas_signales |
| 2 | N0 docstring | header_only : « rien trouvé » veut dire « pas regardé » | démontrée | test_ce_qui_n_est_vu_que_par_l_en_tete |
| 3 | N0 docstring | valeurs, texte libre, clés de contrôle | démontrée | test_les_valeurs_parlent_sans_en_tete, test_un_texte_libre_est_lu_au_dedans, test_les_cles_de_controle_ecartent_les_numeros_faux |
| 4 | N0 docstring | zéro perdu ; numéros sans zéro manqués ; une forme n'est pas une preuve (codes-barres, références, commandes, versions) | démontrée | test_un_numero_saisi_comme_nombre_perd_son_zero, test_les_numeros_nationaux_sans_zero_sont_manques, test_la_carte_et_l_ip_… |
| 4 bis | N0 docstring | numéro masqué, tronqué ou étranger : vu seulement si l'en-tête l'annonce | démontrée, avec et sans en-tête | test_un_numero_masque_ou_etranger_n_est_vu_que_par_l_en_tete, test_les_en_tetes_ordinaires |
| 4 ter | N0 docstring | carte de 14 chiffres en 4-6-4 seulement, à cause du SIRET | démontrée sur deux mille SIRET fabriqués | test_un_siret_n_est_pas_une_carte, test_les_cartes_ordinaires |
| 4 quater | N0 code | un nombre décimal ou une date pointée n'est pas un téléphone | démontrée, avec témoins | test_un_nombre_decimal_ou_une_date_n_est_pas_un_telephone |
| 5 | N1 unavailable_reason | une liste qui contient « Louis » et « Victoria » signale les meubles ; un nom de famille seul lui échappe | démontrée par construction, sur une liste de quatre prénoms ; aucune vraie liste essayée | test_une_liste_de_prenoms_signale_aussi_des_produits |
| 6 | N2 breaking_point | « Léa », « Karim » rien ; noms complets signalés | démontrée sur réponses enregistrées, avec témoin | test_point_de_rupture_une_colonne_de_prenoms_ne_donne_rien |
| 7 | verdict | N0 0 sur six ; N2 six sur six, deux fausses alertes sur cinq en français, trois en anglais | démontrée, égalité stricte, réponses enregistrées | test_verdict_n0_et_n2_sur_les_memes_colonnes |
| 8 | verdict (R4) | N0 partage le point de rupture de N2 | démontrée | test_verdict_n0_partage_le_point_de_rupture_de_n2 |
| 8 bis | N2 docstring | produits, villes ou sociétés pris pour des personnes (jamais les statuts, ici) | démontrée, réponses enregistrées | test_ce_que_le_modele_prend_pour_des_personnes |
| 9 | N2 docstring | capitales ; 200 valeurs ; service muet ; client par défaut | démontrée | test_les_capitales_…, test_au_dela_de_200_…, test_un_service_muet_…, test_le_client_par_defaut_… |
| 10 | N2 production | vide, grand volume, NFD, emoji | démontrée | test_production_… |
| 11 | N3 unavailable_reason | envoyer les valeurs les transmet ; les en-têtes seuls ne disent rien du contenu | non testable : raisonnement sur le flux | — |

## Dix entrées ordinaires

N0, deux lignes par colonne (une onzième : le commentaire libre).

| Colonne | Valeurs | Rendu |
|---|---|---|
| Nom | Claire Fontaine ; Karim Benali | name (header, 0) |
| Courriel | claire@example.org ; k@example.com | email (values, 2) |
| Tel | 06 12 34 56 78 ; 612345678 | phone (values, 1) |
| IBAN | FR76 3000 6000 0112 3456 7890 189 ; fr7630006000011234567890189 OK | iban (values, 2) |
| NIR | 2 85 05 78 006 084 41 ; 190017512345655 | social security number (values, 2) |
| Date de naissance | 12/05/1985 | birth date (header, 0) |
| Ville | Boulogne-Billancourt ; Lyon | rien |
| Produit | Lampe Victoria ; Chaise | rien |
| Référence | FA-2026-0012 ; 3000600001 | rien |
| Statut | payé ; annulé | rien |
| Commentaire | rappeler au +33 (0)6 12 34 56 78 ou lea@example.com ; IBAN DE89 3704 0044 0532 0130 00 merci | email (values, 1), iban (values, 1), phone (values, 1) |

La mesure a fait corriger trois choses avant rédaction : un IBAN et un numéro de sécurité sociale
espacés ressortaient aussi en téléphone, et « +33 (0)6 … » n'était pas lu.

N2 sur des colonnes à en-tête muet, modèle réel : noms complets signalés ; prénoms seuls « Léa »,
« Karim » manqués ; noms de famille en capitales manqués sans la seconde écriture, en partie vus
avec ; « Lampe Victoria », « Boulangerie Dupont » pris pour des personnes.

## Après l'avis du 22 décembre 2026

- En-têtes : « Social Security Number », « N° SS », « Credit card », « Numéro de carte », « Postal
  code », « Birthday », « Né le » et leurs voisins sont reconnus. Le symbole « ° » et l'apostrophe
  courbe séparent désormais les mots : « N°Tel » et « Carte d’identité » étaient manqués. Le code
  reconnaît chacun des noms qu'il donne lui-même aux types.
- Cartes : premiers chiffres réels sur 15 et 16 chiffres. Deux mille SIRET : aucun signalement ; un
  IMEI non plus. Une carte suivie de sa date d'expiration, manquée avant, est reconnue.
- Téléphone : « 0.3333333333 », « 1,0333333333 » et « 01.02.2024 10:30 » ne sont plus signalés ;
  « 06.12.34.56.78 » et « 0.800.10.20.30 » le restent.
- 80 en-têtes et 84 valeurs ordinaires ou voisines rejoués, sorties identiques dans les deux langages. Restent
  signalés à tort, et dits dans la docstring : code-barres ou référence commençant par 0, numéro de
  version. Un ISBN commençant par 0 l'est aussi, écrit avec des tirets.

Latence remesurée, tableau de dix colonnes, Python puis Node 22. N0 : cent lignes, 27 et 37 ms ;
mille lignes, 196 et 43 ms ; dix mille lignes, 1,8 et 0,4 s. La classe annoncée passe de « ~10 ms »
à « ~100 ms ». N2, vrai modèle en_core_web_md sans HTTP : dix lignes, 0,9 s ; cent lignes, 7 s ;
mille lignes, 12 s. La classe passe de « ~1 s » à « >1 s ».

## Outils évalués

- presidio-analyzer 2.2.366 (MIT) : retenu en N2, par son service HTTP, appelable des deux langages.
- presidio-structured : écarté d'après son code source (non exécuté jusqu'au bout) : pandas, Python
  seul, une colonne reçoit le type le plus fréquent parmi les détections, sans décompte de cases.
- DataProfiler, piicatcher, scrubadub : version et date relevées sur PyPI, non essayés.

## Non testable, et pourquoi

Ce que le modèle répond hors des valeurs enregistrées. Les réponses viennent de
presidio-analyzer 2.2.366 avec fr_core_news_md 3.8.0 et **en_core_web_md 3.8.0**, par
BatchAnalyzerEngine, la fonction qu'appelle la route /analyze. Le service Docker lui-même n'a pas
tourné, et son modèle anglais par défaut est en_core_web_lg, non mesuré ici : téléchargement
commencé puis arrêté, trop lent. Le verdict et la docstring de N2 nomment les modèles mesurés.

## Infirmé

Rien.

## Défauts de production

Aucun ouvert.

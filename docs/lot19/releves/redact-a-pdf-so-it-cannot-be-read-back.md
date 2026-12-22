# redact-a-pdf-so-it-cannot-be-read-back — relevé du testeur

## Ce qu'un développeur brancherait en premier (R3)

PyMuPDF 1.26.6 (`search_for`, `add_redact_annot`, `apply_redactions`), licence AGPL ou
commerciale, essayé à la main hors intégration continue, sans `scrub()` ni autre nettoyage :

| Document | Trouvés | Le nom est-il encore dans le fichier ? |
|---|---|---|
| lettre, nom aussi dans le titre du fichier | 1 | oui, dans le titre ; plus dans la page |
| commentaire | 1 | non |
| champ de formulaire | 1 | oui, le champ se relit |
| pièce jointe | 0 | oui |
| « M A R I E   D U R A N D » | 0 | oui, lettres espacées non trouvées |
| attestation Chrome | 6 | plus dans la page, oui dans le titre |

Il garde un document cherchable, ce que l'extrait ne fait pas. Pour un document isolé,
LibreOffice exporte le document caviardé en pixels (lu dans son aide, non essayé).

Retenu : PDFium, dans les deux langages (pypdfium2 5.13.0, BSD-3-Clause / Apache-2.0 ;
@hyzyla/pdfium 3.0.1, MIT). pdf.js ne rend pas la boîte de chaque lettre. La sortie est une
image par page : l'article de Bland, Iyer et Levchenko (arXiv 2206.02285, résumé lu) montre
que retirer le texte sous le cache peut laisser fuir le nom par la position des lettres.

| # | Où | Affirmation | Statut | Test |
|---|---|---|---|---|
| 1 | N0 breaking_point | « Mme Durand » reste, rien n'est signalé ; témoin avec « Durand » | démontrée | test_point_de_rupture_un_nom_ecrit_autrement_reste_lisible |
| 2 | N0 breaking_point | un nom dans une image n'est pas lu, la page est signalée | démontrée | test_point_de_rupture_un_nom_dans_une_image_… |
| 2 bis | N0 breaking_point | un nom ou une signature en tracés n'est pas lu, la page est signalée (les deux documents de l'avis) | démontrée | test_point_de_rupture_un_nom_ou_une_signature_en_traces_…, test_un_titre_en_traces_… |
| 2 ter | N0 docstring | courbe ou plus de six points ; une signature en traits droits séparés n'est pas signalée | démontrée | test_filets_cadres_et_traits_droits_separes_… |
| 3 | scénario | un rectangle noir laisse le texte | démontrée | test_un_rectangle_noir_laisse_le_texte |
| 4 | verdict | relu par un autre lecteur, flux ouverts : plus rien | démontrée (pypdf, pdf.js) | test_relecture_plus_aucun_texte_… |
| 5 | verdict | même largeur de nom, même image, en police droite ; en italique le bord du cache suit la dernière lettre | démontrée, nom et montant, puis Helvetica et Helvetica-Oblique 24 | test_deux_documents_qui_ne_different_que_par_le_secret_…, test_en_italique_… |
| 6 | docstring | commentaires et champs cherchés | démontrée | test_un_commentaire_et_un_champ_de_formulaire_sont_cherches |
| 7 | docstring | pièces jointes et versions antérieures non recopiées | démontrée | test_piece_jointe_et_version_anterieure_… |
| 8 | docstring | casse, accents, espaces, coupures | démontrée | test_casse_accents_espaces_et_coupures_… |
| 9 | docstring | trouve à l'intérieur des mots | démontrée | test_un_nom_court_est_aussi_masque_… |
| 10 | docstring | la largeur du cache renseigne sur la longueur | démontrée | test_la_largeur_du_cache_… |
| 11 | docstring | missing, look_at | démontrée | test_un_terme_introuvable_…, test_une_image_rangee_dans_un_groupe_… |
| 12 | docstring | un commentaire ou un champ sans dessin propre est absent du résultat | essai manuel : absent de l'image, terme rendu dans missing | — |
| 13 | N0 production | vide, pas un PDF, mot de passe, termes vides, plafond de pages, page géante, texte répétitif, page tournée, rognée, décalée | démontrée | test_production_…, test_page_tournee_… |
| 14 | N1, N2, N3 raisons | envoi à un tiers, rien à apprendre, un modèle propose sans effacer | non testable : arguments de conception | — |

## Dix entrées ordinaires

Quatre documents composés pour l'essai et exportés par Chrome ou LibreOffice, six fichiers
trouvés sur la machine. Mêmes comptes en Python et en JavaScript.

| # | Document | Termes | Noircis | Introuvables | À regarder |
|---|---|---|---|---|---|
| 1 | attestation (Chrome) : justifiée, lettres espacées, texte incliné, tableau | Marie Durand ; 12 500,00 ; 3000 6000 0112 ; Lefevre | 7 ; 2 ; 1 ; 1 | — | — |
| 2 | compte rendu sur deux colonnes (Chrome) | Jean-Pierre Lemoine ; 84 200 | 13 ; 12 | — | — |
| 3 | facture (Chrome) | Martin ; 228 750,00 € ; 06 12 34 56 78 | 1 ; 1 ; 0 | 06 12 34 56 78 (écrit +33 6…) | — |
| 4 | courrier (LibreOffice) | Eve Martin ; Eve ; 06 12 34 56 78 | 2 ; 4 ; 1 | — | — |
| 5 | page de test CUPS | Printer | 1 | — | page 1 (logo en tracés) |
| 6 | formulaire CUPS | Form ; CONFIDENTIAL | 2 ; 0 | CONFIDENTIAL | page 1 (tracés) |
| 7 | spécification shared-mime-info | Thomas Leonard | 2 | — | — |
| 8 | contrat LibreOffice du dépôt | Lambert | 1 | — | — |
| 9 | scan sans texte du dépôt | Exemple | 0 | Exemple | page 1 |
| 10 | carte de raccourcis PhpStorm | PhpStorm | 3 | — | page 1 (tracés) |

Ce que ces essais ont changé : « M A R I E  D U R A N D », en lettres espacées, passait sans
un mot dans la première version ; la recherche ne compare plus que lettres et chiffres. Dans
le même document, « Mme Durand » reste en clair : c'est le point de rupture. Dans le courrier,
« Eve » noircit aussi une partie de « développement » et de « relevée ».

Après l'avis de relecture C, rejoué le 22 décembre 2026 avec le signalement des tracés : mêmes
comptes, trois pages de plus à regarder (5, 6 et 10). Les filets de tableau et les cadres ne font
rien signaler ; un pictogramme, un coin arrondi ou une courbe de graphique, si. L'extrait préfère
signaler trop.

Latence : un document d'une page se traite en quelques dizaines de millisecondes en Python,
de 59 à 126 ms en JavaScript, chargement de PDFium compris. D'où la classe « ~100 ms ».
Mémoire : environ 700 Mo pour cent pages en Python, ce qui fixe le plafond de pages.

## Non testable, et pourquoi

Qu'une personne ne reconnaisse pas l'intéressé par le reste du texte : aucun code ne le dit.

## Infirmé, défauts de production

Relecture C : un nom ou une signature en tracés passait sans avertissement. Corrigé, voir 2 bis.
Reste, et la docstring le dit : une signature faite de traits droits séparés n'est pas signalée.

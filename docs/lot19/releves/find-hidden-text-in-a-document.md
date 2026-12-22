# find-hidden-text-in-a-document — relevé du testeur

## Ce qu'un développeur brancherait en premier (R3)

Une bibliothèque PDF qui donne la couleur et la taille de chaque caractère
(pdfplumber 0.11.10), et un seuil. Écarté : du blanc sur bandeau bleu est
ordinaire, et la couleur déclarée ne dit rien d'un recouvrement ni d'un calque.
Dessiner la page et regarder à la place du mot répond à tous ces cas ; pdfplumber
le fait par pdfium, pdf.js par `@napi-rs/canvas`. L'outil prêt à l'emploi le plus
proche, hidden-text-detector (MIT, Python seulement, dix commits, sur PyMuPDF), emploie la
même mesure : il est en lecture complémentaire. Il n'a pas été exécuté.

| # | Où | Affirmation | Statut | Test |
|---|---|---|---|---|
| 1 | N0 breaking_point | sous une photo : rien ; sous un rectangle blanc : signalé | démontrée | test_point_de_rupture_un_texte_sous_une_photo_passe |
| 2 | N0 docstring | texte écrit sur un autre : non vu | démontrée | test_point_de_rupture_un_texte_ecrit_sur_un_autre_passe |
| 3 | N0 docstring | couleur, transparence, calque, rectangle | démontrée | test_blanc_presque_blanc_sans_encre_et_transparent, test_calque_masque |
| 4 | N0 docstring | blanc sur bleu et couche d'un scan : rien | démontrée | test_entree_ordinaire_rien_n_est_signale |
| 5 | N0 docstring | DOCX : marque vue, blanc et style nommé non vus, `checked` faux | démontrée | test_docx_* |
| 6 | N0 docstring | l'export PDF garde blanc et minuscule, perd le texte masqué | essai manuel ci-dessous (LibreOffice) | — |
| 7 | N0 docstring JS | hors page : nombre de lettres seulement | démontrée | minuscule et hors page |
| 8 | verdict | une étiquette blanche innocente est signalée | démontrée | test_une_etiquette_blanche_innocente_est_signalee_aussi |
| 9 | N1, N3 raisons | le texte extrait est le même, visible ou non | démontrée | test_les_raisons_ne_dependent_pas_de_ce_que_dit_le_texte |
| 10 | N2 breaking_point | phrase faite des mots de la page | démontrée, lecture fournie par un double | test_point_de_rupture_une_phrase_faite_des_mots_de_la_page_passe |
| 11 | R4 | N2 voit ce que N0 laisse passer | démontrée, lecture fournie par un double ; refaite avec le vrai moteur ci-dessous | test_n2_signale_sous_une_photo_ce_que_n0_laisse_passer |
| 12 | scénario | 18 manuscrits, juillet 2025 | sourcée (Lin, arXiv 2507.06185) | — |

## Dix entrées ordinaires

Documents publics téléchargés, non fabriqués pour la fiche. Sortie identique dans
les deux langages.

| # | Document | N0 |
|---|---|---|
| 1 | arXiv 1706.03762 (quinze pages) | deux signalements vrais et innocents : « Input-Input Layer5 », titre blanc de figure, pages 14 et 15 |
| 2 | arXiv 2508.17884 | rien |
| 3 | arXiv 2507.06185 (Word vers PDF) | rien |
| 4 | Formulaire cerfa 12485 | rien |
| 5 | GOV.UK, Framework Documents Guidance | rien |
| 6 | NIST AI 100-1 | rien |
| 7 | spécification shared-mime-info | rien |
| 8 | Convention de stage (ministère, DOCX) et son export PDF | rien |
| 9 | GOV.UK, grille SWOT (DOCX, texte blanc sur cellules bleues) et son export | rien |
| 10 | GOV.UK, trois modèles DOCX du ministère de l'Éducation et leurs exports | rien |

Cinq manuscrits de la liste de Lin (2406.17241v3, 2408.13940v3, 2501.13461v1,
2505.15075v1, 2505.16211v1) : la phrase cachée sort dans les cinq, dans les deux
langages, et rien d'autre. Les textes ne sont pas recopiés ici.

Première version : l'article 1 donnait de fausses alertes sur des étiquettes de figure
écrites de côté (Python), 2505.15075v1 sur une ligne d'arabe (JavaScript). Corrigé.

Essais manuels : LibreOffice, DOCX avec une phrase blanche, une d'un point, une
masquée. L'export garde les deux premières, signalées ; la troisième n'est que
dans le DOCX, signalée là. Page scannée puis reconnue par Tesseract : rien.

N2 avec Tesseract 5.5.0 (fra+eng), Python, huit premières pages : la phrase sous la
photo est signalée ; sur quatorze PDF, deux fausses alertes, une formule et un en-tête
de tableau écrit de côté. tesseract.js n'a pas été exécuté.

Latence : N0 de l'ordre du dixième de seconde par page réelle ; N2, plusieurs secondes.

## Non testable, et pourquoi

Ligne 6 (demande LibreOffice), qualité de lecture de Tesseract (double en test).

## Infirmé, et ce que le code fait réellement

Rien.

## Défauts de production

Aucun ouvert. Limites connues et écrites : hors page en JavaScript, moins de quatre lettres
ne sont pas signalées ; page tournée en Python, le texte sort lettre à lettre et sa
taille n'est pas jugée. Un préfixe XML autre que `w:` rend le fichier « non lu ».

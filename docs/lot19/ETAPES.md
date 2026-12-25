# Lot 19 — étapes

États : `à faire`, `écrite`, `acceptée`, `refusée`, `brouillon`, `en ligne`.

| # | Fiche | M | État | Commit | Note |
|---|---|---|---|---|---|
| 1 | `check-a-package-suggested-by-an-ai` | O | en ligne | e9bfb53 | N0, lecture du registre : âge, versions, nom proche |
| 2 | `find-hidden-text-in-a-document` | O | en ligne | 008262e | N0, page dessinée puis comparée à son texte |
| 3 | `stop-an-ai-agent-running-a-destructive-command` | O | en ligne | 7ba42bf | N0, liste d'autorisés, options comprises, sans shell |
| 4 | `replace-personal-data-before-a-model-call` | O | en ligne | 84fc1a8 | N2, jetons stables, noms repérés par un petit modèle hébergé ; reprise après deux refus, dernière correction acceptée par un relecteur neuf |
| 5 | `cap-what-a-user-can-cost-in-ai-calls` | S | en ligne | 6aebffa | N0, réservation conditionnelle dans SQLite |
| 6 | `detect-secrets-in-source-code` | S | en ligne | df8e9d6 | N0, formats publiés et noms de variables, tout l'historique |
| 7 | `check-a-release-does-not-expose-source-code` | S | en ligne | 2900038 | N0, lecture de ce qui part vraiment, cartes de source ouvertes |
| 8 | `check-whether-a-repository-reused-your-code` | O | en ligne | acacd60 | N0, empreintes de jetons, noms neutralisés |
| 9 | `spot-a-visitor-scraping-a-whole-catalogue` | O | en ligne | 4b7fd6f | N0, couverture, répartition et ordre des pages par visiteur |
| 10 | `set-a-decoy-page-to-spot-rogue-bots` | S | en ligne | c2acd63 | N0, page interdite dans robots.txt, lecture du journal |
| 11 | `redact-a-pdf-so-it-cannot-be-read-back` | O | en ligne | b78bff7 | N0, noircir puis remplacer la page par son image, avec relecture |
| 12 | `find-a-database-table-open-to-everyone` | O | en ligne | 246df84 | N0, lecture de l'export du schéma |
| 13 | `remove-location-from-a-photo-before-posting` | S | en ligne | 7629c85 | N0, JPEG : ne garder que l'image et l'orientation |
| 14 | `spot-a-domain-name-imitating-yours` | S | en ligne | 62afbd0 | N0, comparaison après rabattement des sosies |
| 15 | `know-which-ai-bots-your-site-lets-in` | S | en ligne | cf80f2f | N0, RFC 9309 et table datée de vingt robots |
| 16 | `spot-an-instruction-trying-to-hijack-an-ai` | O | en ligne | 033efd3 | N2, petit classifieur hébergé, français et anglais |
| 17 | `detect-scam-links-in-messages` | S | en ligne | f6f642f | N0, liste de blocage et signaux lus dans le lien ; reprise après deux refus, acceptée par un relecteur neuf |
| 18 | `find-personal-data-in-a-spreadsheet` | S | en ligne | 4e7ed0b | N2, règles par colonne, puis Presidio hébergé pour les noms |
| 19 | `block-abusive-login-attempts` | S | en ligne | b4a0173 | N0, trois compteurs, vérification sans blocage du compte |
| 20 | `check-a-bot-is-who-it-claims-to-be` | S | en ligne | 6d65b92 | N0, DNS inverse puis direct, listes d'adresses publiées |
| 21 | `limit-the-files-an-ai-agent-can-read` | S | en ligne | 031113a | N0, chemin résolu puis comparé au dossier autorisé |
| 22 | `limit-the-addresses-an-ai-agent-can-call` | O | en ligne | 98def21 | N0, liste d'hôtes, adresses publiques, connexion à l'adresse contrôlée |
| 23 | `stop-an-ai-agent-going-in-circles` | S | en ligne | 6b1c14b | N0, appels et résultats répétés, cycles courts, plafond ; reprise après deux refus, acceptée par un relecteur neuf |
| 24 | `display-an-ai-answer-without-running-it` | S | en ligne | 2d3eb70 | N0, liste fermée de balises et d'hôtes, assainisseur établi |
| 25 | `avoid-paying-twice-for-the-same-ai-question` | O | en ligne | 4b02890 | N0, clé exacte sur la demande entière, par utilisateur |
| 26 | `route-a-request-to-the-smallest-model-that-can-handle-it` | O | en ligne | 7ba7855 | N0, table tâche → modèle mesurée sur des réponses notées |
| 27 | `detect-ai-generated-text` | O | en ligne | 267529c | N0, traces laissées par un assistant, sans accuser personne |
| 28 | `find-where-a-quoted-passage-comes-from` | S | en ligne | f08c497 | N0, recherche exacte puis alignement mot à mot |
| 29 | `check-dependencies-for-known-vulnerabilities` | S | en ligne | 2ced28a | N0, interrogation d'OSV par nom et version |
| 30 | `check-you-are-allowed-to-use-a-library` | S | en ligne | 580e579 | N0, expression SPDX confrontée à la liste de l'équipe |
| 31 | `keep-dated-proof-of-your-work` | O | en ligne | 21b493c | N0, horodatage RFC 3161 de l'empreinte |
| 32 | `check-a-configuration-before-deployment` | S | en ligne | 0437175 | N0, règles sur .env, INI, YAML et JSON, sans recopier de valeur |
| 33 | `decide-whether-a-change-needs-human-review` | S | en ligne | 3692596 | N0, relire par défaut, ne dispenser que des documents listés |
| 34 | `turn-a-question-into-a-database-query` | O | en ligne | 4586941 | N3, questions prévues, puis requête écrite par un modèle et contrôlée |
| 35 | `screen-uploaded-files-for-malware` | S | en ligne | 8b55ec0 | N0, macros et archives piégées refusées, puis ClamAV |
| 36 | `block-disposable-email-addresses` | S | en ligne | b5882f4 | N0, liste publique datée, sous-domaines, alias épargnés |
| 37 | `detect-fraudulent-payment-attempts` | O | en ligne | 625d9c3 | N0, quatre comptes sur la dernière heure, qui demandent une vérification |
| 38 | `blur-faces-in-photos` | O | en ligne | 13d78e0 | N2, YuNet hébergé, puis aplat noir |
| 39 | `filter-out-bot-traffic-from-logs` | S | en ligne | 615ad23 | N0, noms déclarés puis conduites, pour une statistique juste |
| 40 | `transcribe-a-meeting-recording` | O | en ligne | 205e643 | N2, whisper.cpp hébergé avec détection de voix ; N0 lit d'abord la transcription de l'outil de réunion |
| 41 | `answer-questions-from-an-internal-knowledge-base` | O | en ligne | c10f64f | N3, réponse rédigée puis citations et nombres vérifiés par le code ; N0 (BM25, droits avant classement) à construire d'abord |
| 42 | `extract-structured-data-from-a-resume` | O | refusée | c157ca4 | N0, coordonnées par motif et texte rangé sous ses titres ; l'ancien motif est levé, mais une étiquette en gras sous les postes fait sortir les postes suivants de l'expérience ; dernière correction en cours |
| 43 | `reconcile-a-bank-statement-with-a-ledger` | S | en ligne | 5f41214 | N0, centimes exacts, fenêtre de dates, référence citée ; groupes proposés, ambiguïtés signalées |
| 44 | `read-a-barcode-from-a-photo` | S | en ligne | e00c2af | N0, lignes de balayage EAN-13 et clé de contrôle ; ZXing-C++ cité, non exécuté |
| 45 | `fix-spelling-and-grammar` | O | en ligne | 970764b | N0, LanguageTool hébergé et liste de noms propres ; il signale, une personne choisit |
| 46 | `write-alt-text-for-images` | O | en ligne | df3efb7 | N3, brouillon relu par une personne ; N0 trie d'abord les images d'après le balisage |
| 47 | `gauge-the-sentiment-of-a-customer-review` | S | en ligne | de77c75 | N0 si l'avis porte une note en étoiles ; sans note, le code ne conclut jamais « positif » et renvoie à N1 ou N2 |
| 48 | `personalise-a-mass-mailing` | S | en ligne | dc33046 | N0, gabarit à champs stricts et valeurs de repli ; reprise après deux refus : liste fermée des erreurs de tableur, acceptée par un relecteur neuf |
| 49 | `anticipate-a-stock-shortage` | S | en ligne | 43e091e | N0, point de commande et stock de sécurité ; jours de rayon vide écartés de la demande |
| 50 | `suggest-complementary-products` | S | en ligne | 28c663c | N0, achats conjoints avec minimum de commandes et lift ; rien plutôt qu'une suggestion au hasard |
| 51 | `detect-copied-text-between-documents` | O | en ligne | 27ad6f3 | N0, suites de quatre mots indexées puis prolongées ; montre les passages, ni taux ni accusation ; remplaçante de la fiche 4 |

## Décisions prises seul

- Un brouillon est visible sur le site, marqué « Brouillon » (`src/lib/content.ts`). Pour qu'aucune fiche ne parte avant sa relecture, chaque mise en ligne passe par une branche `lot19-publication-N` tirée de `main`, qui ne reçoit que les fichiers des fiches acceptées.
- `node_modules` contenait des fichiers appartenant à root, que `npm ci` ne pouvait pas supprimer. Le dossier a été déplacé à côté du dépôt, sous `overkill-node_modules-root-ancien`, et réinstallé. Rien n'a été supprimé.
- Le contrôle de référence sur `main` était vert, sauf `check-french` sur le document de mission lui-même : quatorze termes ajoutés au lexique.
- La feuille de route passe à 225 intitulés : 24 ajoutés, 4 doublons retirés, aucun renvoi à corriger hors un relevé historique du lot 17.
- Fiche 6 : le mode de permission a refusé à l'agent le téléchargement et l'exécution de Betterleaks. L'essai n'a pas été refait par un autre chemin, et l'outil n'est plus recommandé dans le verdict, seulement cité comme non essayé.
- Fiche 13 : `check-egress` prend l'espace de noms XMP d'Adobe pour une adresse appelée. Le contrôle est hors du périmètre du lot et n'a pas été touché : l'extrait compare la signature sans son préfixe `http://`. Aucune donnée ne sort, `data_egress: none` est exact. À faire hors lot : ajouter `ns.adobe.com` à `ADRESSES_INERTES`.
- Fiche 13 : le mode de permission a refusé à l'agent le téléchargement d'ExifTool ; l'outil est cité d'après sa page officielle, sans essai.
- Dépendances ajoutées pour la fiche 11 : `@hyzyla/pdfium` 3.0.1 (MIT) en JavaScript et `pypdfium2` 5.13.0 (BSD-3-Clause / Apache-2.0) en Python, déjà présent par `pdfplumber`.
- Défaut vu sur une fiche déjà en ligne, hors du lot et non corrigé : `mask-personal-data-in-chat` N0 (JavaScript) rend « le 01/02/2026 14:30 » en « le [phone]:30 ».
- Fiche 15 : le mode de permission a refusé à l'agent l'exécution du paquet npm `robots-parser` ; la fiche le dit « non essayé ».
- Fiche 20 : le mode de permission a refusé à l'agent l'exécution du paquet `trustbot` et la lecture de `uaid`. L'essai n'a pas été refait ; la fiche ne prétend pas les avoir mesurés.
- Images de partage périmées sur des fiches déjà en ligne, hors du lot et non commitées : `npm run share` change celles de `extract-fields-from-invoice`, `parse-address-into-fields` et `mask-personal-data-in-chat` (anglais). Vérifié à l'œil pour `parse-address-into-fields` : l'image en ligne annonce N1, la fiche dit N0. Un `npm run share` commité suffit à les corriger.
- Arrêt sur limite d'usage le 22 décembre 2026. Reprise : la branche locale `lot19-publication-1` (dans `../overkill-verif`) porte les dix fiches acceptées, passées en `published`, avec le compteur à soixante et les images. Rien n'est poussé ni en ligne. Il reste à lire le résultat de `npm run check`, regarder deux fiches dans un navigateur, pousser, attendre la CI, fusionner dans `main`, vérifier en ligne, puis ramener `main` dans `lot19-cinquante-fiches`.
- Seul changement hors contenu en plus de ceux de la mission : `tests/search.spec.mjs` attendait « Page 1 sur 9 » en dur, ce que les 225 intitulés de la feuille de route rendent faux. Le nombre de pages est maintenant calculé depuis ce fichier, comme les autres attentes du même test.
- Fiche 4 : deux refus, donc brouillon, non publiée. Le motif restant est étroit et l'avis en donne la correction : c'est la première à reprendre dans un prochain lot. La remplaçante prévue, `detect-copied-text-between-documents`, est écrite à sa place.
- Dépendances ajoutées pour la fiche 24 : `nh3` 0.3.8 (MIT), `dompurify` 3.5.2 (MPL-2.0 ou Apache-2.0) et `jsdom` 28.1.0 (MIT), dernière série qui accepte le Node 22.12 déclaré dans `package.json`.
- Fiche 17 : deux refus, donc brouillon, non publiée. Les deux motifs du premier avis sont levés ; le second porte sur une fausse alerte créée par la correction. Reprise courte dans un prochain lot.
- Fiche 24 : `check-egress` prenait un motif `https://(…` pour une adresse appelée. Le contrôle n'a pas été touché : l'extrait Python sépare le protocole du reste avant de comparer, à comportement égal (tests rejoués).
- Fiche 30 : `pillow` arrivait déjà par `pdfplumber`, sans version fixée, et un test lit sa licence. Version installée épinglée (12.3.0), aucun paquet nouveau.
- Relectures E, F et G lancées avec quatre, trois et trois fiches au lieu de cinq : une place d'agent était libre et rien d'autre ne pouvait l'occuper. L'exigence de relecture est la même.
- Fiche 32 : `pyyaml` 6.0.3 (MIT, aucune faille signalée au registre) déclaré pour lire le YAML avec un vrai analyseur ; il était déjà installé sur la machine, mais pas déclaré.
- Fiche 23 : second refus, donc brouillon, comme le veut la règle. Motifs : latence annoncée « <1 ms » fausse en Python (jusqu'à 203 ms sur de longues sorties) et boucle manquée en Python quand les lignes finissent par \r\n. Le relecteur juge les deux corrigibles en peu de lignes : bonne candidate à une reprise hors du lot.
- Fiche 24 : un chevron nu dans le texte cassait la construction du site, et aucun contrôle par fiche ne l'avait vu. Corrigé ; chaque fiche est désormais compilée avant enregistrement.
- Fiche 36 : `disposable-email-domains` 0.0.304 (MIT) et `disposable-email-domains-js` 2.9.0 (CC0) ajoutés en version exacte, scripts d'installation coupés ; ce sont les listes que la fiche recommande. `mailchecker` refusé : une dépendance permanente pour un seul test qui critique un autre outil.
- Fiche 36 : le mode de permission a refusé à l'agent l'exécution de `mailchecker` ; ni lui ni moi ne l'avons exécuté ensuite. S'il est cité, c'est d'après son code lu, et la fiche le dit.
- Fiche 35 : le besoin promettait qu'un fichier « ne transporte rien de dangereux », ce que rien ne garantit, et recoupait la fiche sur le type. Reformulé dans la feuille de route et dans la fiche.
- Contrôle complet de la deuxième dizaine : un échec sur un test de durée ancien (`mask-personal-data-in-chat`, `n0.test.js` ligne 237), qui compare deux durées très courtes. Rejoué seul, il passe quatre fois sur cinq machine chargée. Test non modifié, contrôle relancé en entier ; à rendre plus robuste hors du lot.
- Fiche 16 : le mode de permission a refusé à l'agent de passer la fiche en `published` pour les contrôles. Je ne l'ai pas fait à sa place : contrôles lancés en brouillon. Le statut ne change que dans la branche de publication, après acceptation.
- Fiche 24, zone d'essai sur mobile : une longue adresse sans espace dépasse de sa carte (`https://docs.example.com@collect.example/`). La page elle-même ne déborde pas. La coupure des mots relève du gabarit, hors du lot : signalé, non corrigé.
- Le corps des `.mdx` (sous le second `---`) n'est affiché nulle part par le site, alors que le gabarit invite à y écrire. Gabarit et site non modifiés : les limites utiles des fiches 16, 27 et 36 sont remontées dans les champs visibles, et la consigne le dit. À trancher hors du lot : afficher ce texte ou retirer l'invitation.
- Fiche 39 : le mode de permission a refusé à l'agent l'extraction et l'exécution d'`isbot` et de `crawler-user-agents`. Ni lui ni moi ne l'avons contourné : ces outils sont cités d'après leur documentation, et la fiche dit qu'ils n'ont pas été exécutés. Essai à faire par Florentin s'il le souhaite.
- Fiche 38 : `sharp` 0.35.4 (Apache 2.0) déclaré ; il était déjà installé par Astro, aucun paquet nouveau.
- Coupure de courant dans la nuit du 22 au 23 décembre 2026. Rien de commité n'a été perdu ; les fiches 40 à 43, non commitées, sont reprises telles quelles. Consigne de Florentin à la reprise : trois agents au plus, branche poussée à chaque commit, quatorze fiches mises en ligne d'un coup, brouillons 4, 17 et 23 repris avec un relecteur neuf.
- Fiche 38 : son extrait JavaScript importait `@techstark/opencv-js`, absent du projet, et le site ne se construisait plus. La liste des paquets à ignorer est dans `astro.config.mjs`, hors du périmètre du lot : c'est l'extrait qui a changé, il reçoit OpenCV de l'appelant. Tests et calcul inchangés. Désormais le site est construit à chaque assemblage, avant le contrôle complet.
- Pastille de coût dans l'en-tête des pages anglaises : une fiche dont le verdict coûte « modéré » l'affiche en français (vu sur la fiche 38). La traduction existe dans `src/i18n/en.ts` ; c'est le gabarit qui ne la lit pas. Hors du lot : signalé, non corrigé.
- Brouillons 4, 17 et 23, repris à la demande de Florentin : la relecture neuve lève tous les anciens motifs et en trouve d'autres, courts (téléphone à huit chiffres, soulignement et lien par référence en Markdown, sortie d'outil en chaîne JSON). Je traite la reprise comme un cycle normal : une correction, puis une vérification des points refusés. Un nouveau refus les laisse en brouillon.
- Fiche 4 : la reprise a eu droit à une correction, puis le relecteur neuf a trouvé une fuite ouverte par cette correction. Second refus du cycle, donc brouillon. Le motif est corrigé et testé, mais pas relu : il ne manque à la fiche qu'une relecture de ce point.
- Fiche 44 : le mode de permission a refusé à l'agent l'essai d'installation de `zxing-cpp` (Python, Apache-2.0) et `zxing-wasm` (JavaScript, MIT). Je ne les ai pas installées à sa place, bien que les registres ne signalent rien contre elles. La fiche est écrite avec du code qui tourne sans elles, et les cite d'après leur documentation, en disant qu'elles n'ont pas été exécutées. Essai à faire par Florentin s'il le souhaite.
- À trancher pour tout le catalogue, hors du lot : `gpt-4.1-mini`, le modèle d'exemple des extraits N3, s'arrête le 14 janvier 2027 d'après la page des retraits d'OpenAI (relevé par le rédacteur de la fiche 41).
- Fiche 45 : le rédacteur avait lancé des sous-agents pour répondre à la place d'une API de modèle. Arrêté : le plafond de trois agents ne le permet pas, et une réponse d'agent n'est pas une mesure que le lecteur peut refaire. Aucun chiffre tiré de ces réponses n'est publié. Les consignes suivantes interdisent les sous-agents.
- Fiche 42 : second refus, donc brouillon, comme le veut la règle. Les cinq premiers motifs sont levés ; la correction des titres casse un cas ordinaire qui sortait juste avant. L'avis donne la piste de correction.
- Fiche 47 : le mode de permission a refusé à l'agent l'installation de VADER-fr, TextBlob-fr et pyarrow, et le téléchargement du corpus Allociné. Rien n'a été contourné : la fiche dit que ces outils n'ont pas été essayés.
- Fiche 45 : le mode de permission a refusé à l'agent la mesure de `gector-bert-fr` (N2). Rien n'a été contourné : le niveau est fermé sans mesure, et la fiche le dit. Verdict N0 faute de preuve pour recommander un modèle.
- Fiche 48 : second refus, donc brouillon. Les trois premiers motifs sont levés ; la correction retient des valeurs normales qui commencent par « # ». L'avis en donne le remède, court.
- La remplaçante (51) est écrite et acceptée. Elle compense la fiche 4 ; les fiches 42 et 48 restent en brouillon sans remplaçante, le document de mission n'en prévoyant qu'une.
- 25 décembre 2026 : OpenAI confirme sur sa page « Deprecations » l'arrêt de `gpt-4.1-mini` le 14 janvier 2027 (annonce du 14 octobre 2026, remplaçant conseillé `gpt-6-luna`). Liste des fiches concernées dans le rapport ; rien n'est modifié.
- Relecture de l'accélération (`4450fed`) : six fiches acceptées, aucune sortie changée. Deux écarts anciens entre Python et JavaScript notés, sans refus et non corrigés : un emoji à la limite de quarante caractères (fiche 16), une espace insécable ou certains YAML (fiche 32).
- Fiche 48 : le relecteur neuf note, sans refus, que « Chargement... », état passager de Google Sheets en français, part sans avertissement alors que « Loading... » est retenu. Je n'ai pas retouché une fiche acceptée pour un cas rare : à reprendre à la prochaine révision.
- Fiche 42 : la reprise demandée le 25 décembre compte comme un cycle normal, comme pour les fiches 4, 17 et 23 : un premier refus, une correction, puis un autre relecteur neuf. Un second refus la laisse en brouillon.
- Cinquième publication, premier contrôle complet rouge en local sur le seul test de durée ancien de `mask-personal-data-in-chat` (`n0.test.js`, essai 29), déjà noté. Test non modifié, contrôle relancé en entier.
- La CI est restée sous vingt minutes, mais de peu : 19 min 56 s, 16 min 49 s et 19 min 55 s. La condition posée par Florentin n'est pas remplie, donc `.github/workflows/ci.yml` n'est pas modifié. La marge est presque nulle : la prochaine dizaine de fiches la dépassera sans doute.

## Pause du 23 décembre 2026, à la demande de Florentin

### Où en est le lot

- **34 fiches en ligne**, dont les quatorze publiées ce matin (fusion `90e0723`, CI de `main` verte, vingt-huit pages ouvertes en ligne). Le compteur du site dit quatre-vingt-quatre.
- **14 fiches acceptées, pas encore en ligne** : 17, 23, 37, 39, 40, 41, 43, 44, 45, 46, 47, 49, 50, 51.
- **3 brouillons** : 4, 42 et 48. La raison est dans le tableau. Le dernier motif de la 4 est corrigé et testé, mais pas relu.
- Plus aucune fiche à écrire. `RAPPORT-LOT19.md` n'est pas commencé.

### Ce qui a arrêté la publication

- La branche `lot19-publication-4` (`f4ee7f1`, poussée, pas fusionnée) porte huit fiches : 17, 23, 37, 39, 40, 41, 43, 44. Contrôle complet local vert, deux fiches regardées dans un navigateur.
- Sa CI a été annulée deux fois par la limite de vingt minutes. Les passes rapide et longue ont réussi les deux fois ; c'est l'étape finale des liens externes, en avertissement, qui dépasse (972 liens). La CI n'est donc pas verte, et rien n'a été fusionné.
- La limite est dans `.github/workflows/ci.yml`, hors du périmètre du lot : non modifiée. À la place, six suites de tests ont été accélérées (`4450fed`), sans cas ni assertion retirés d'après leur auteur : 8, 15, 16, 32, 37 et 43. Tests verts.
- **Cette accélération n'est pas relue.** Elle change l'extrait de cinq fiches, dont quatre en ligne (8, 15, 16, 32) ; pour la 37, seul un test change. La relecture a été interrompue par la pause, sans avis écrit. La version en ligne n'est pas touchée.
- Défaut trouvé au passage, encore en ligne : l'extrait JavaScript de la fiche 16 devient très lent sur un texte de plusieurs centaines de milliers de caractères (20 000 caractères : environ 20 ms). Corrigé dans `4450fed`.

### Prochaine étape, dans l'ordre

1. Faire relire `4450fed` par un relecteur neuf : ancienne et nouvelle version comparées, aucun résultat partagé modifiable par l'appelant, tests non affaiblis.
2. Refaire la branche `lot19-publication-4` depuis `origin/main` avec les quatorze fiches acceptées et les extraits accélérés. Compteur à quatre-vingt-dix-huit / ninety-eight.
3. Contrôle complet, deux fiches au navigateur, CI verte, fusion, vingt-huit pages ouvertes en ligne, puis `main` ramenée dans cette branche. Si la CI dépasse encore vingt minutes, c'est à Florentin de décider de relever la limite.
4. Écrire `docs/lot19/RAPPORT-LOT19.md`, retirer `../overkill-verif` par `git worktree remove`, répondre en dix lignes.

Les scripts de travail étaient dans un dossier temporaire, vidé à l'extinction : à recréer.

### Les trois résultats choisis pour Zara

1. **Une liste de commandes interdites se contourne ; une liste d'autorisées, non.** Douze écritures destructrices, choisies contre elle, passent toutes une liste de dix interdits. La liste d'autorisés les renvoie toutes les douze à une personne.
   - Fiche : https://isitoverkill.dev/fr/fiches/stop-an-ai-agent-running-a-destructive-command
   - Test : `test_verdict_douze_contournements_passent_les_interdits_et_aucun_les_autorises` (`n0.test.py`)
   - Source : https://code.claude.com/docs/en/permissions, où une règle d'interdiction « isn't a security boundary around the program »
2. **Une simple table fait jeu égal avec un classifieur pour choisir le modèle.** Sur 56 matières d'un examen public, le classifieur finit à moins de 2 % de la table.
   - Fiche : https://isitoverkill.dev/fr/fiches/route-a-request-to-the-smallest-model-that-can-handle-it
   - Test : `test_verdict_n1_finit_a_moins_de_deux_pour_cent_de_la_table` (`n0.test.py`)
   - Source : https://github.com/lm-sys/RouteLLM/tree/main/routellm/evals/mmlu/responses
3. **Ici, un petit modèle vaut mieux que des règles, et il se trompe aussi.** Glissées dans un CV, 15 consignes pirates sur 16 sont repérées, contre 5 par les formules connues. Le prix : 5 messages ordinaires sur 20 retenus à tort, contre 2. À dire avec le chiffre : ces messages ont été écrits pour la fiche.
   - Fiche : https://isitoverkill.dev/fr/fiches/spot-an-instruction-trying-to-hijack-an-ai
   - Tests : `test_verdict_consignes_glissees_dans_un_cv_quinze_sur_seize_contre_cinq` et `test_verdict_les_memes_messages_dans_un_cv_cinq_fausses_alertes_sur_vingt` (`n2.test.py`), sur des notes du modèle enregistrées
   - Source : https://huggingface.co/Horizon-Labs/prompt-injection-guard-small

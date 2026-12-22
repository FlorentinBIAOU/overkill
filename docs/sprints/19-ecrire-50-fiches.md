# Lot 19 — Écrire, relire et mettre en ligne cinquante fiches

## Mission

Tu es le chef d'orchestre de ce lot sur **Overkill** (https://isitoverkill.dev).
Le catalogue compte cinquante fiches publiées. Tu en ajoutes cinquante, du même
niveau, testées, relues par un agent indépendant, et tu les mets en ligne.

Deux objectifs, dans cet ordre : **la qualité des fiches existantes, puis la
vitesse.** Tu gagnes du temps en parallélisant et en lisant moins, jamais en
sautant un test ou une relecture.

Flo a validé la liste et autorise la mise en ligne de tout ce qui passe les
contrôles. Tu ne lui poses pas de question : quand tu hésites, tu tranches, tu
notes dans `docs/lot19/ETAPES.md`, tu continues. Tu ne t'arrêtes que si tu ne
peux plus pousser, ou si une action détruirait du travail existant.

---

## 1. Préparer (toi seul, une fois)

1. `git status` propre, `main` à jour, version de Node de `.nvmrc`, `npm ci`,
   `.venv-tools` installé avec `content/snippets/requirements-snippets.txt`.
2. `git push --dry-run` : si l'accès manque, dis-le tout de suite.
3. Branche `lot19-cinquante-fiches`.
4. `npm run check:fast` sur `main` : note ce qui est déjà rouge avant toi.
5. Un second dossier de travail pour les contrôles complets, afin que les
   fiches en cours d'écriture ne les fassent pas échouer :
   `git worktree add --detach ../overkill-verif`, avec ses propres `node_modules`
   (`npm ci`) et un lien vers `.venv-tools`. Avant chaque contrôle :
   `git -C ../overkill-verif checkout --detach lot19-cinquante-fiches`.
6. Dans `content/roadmap.yaml` :
   - **ajoute** les identifiants du tableau (section 5) qui n'y sont pas.
     `check-content` refuse une fiche absente de la feuille de route ;
   - **ne retire pas** les fiches que tu publies, pour la même raison ;
   - **retire** quatre doublons : `strip-quotes-and-signatures-from-emails`,
     `turn-a-web-page-into-clean-text`, `normalise-phone-numbers-to-one-format`,
     `query-a-database-in-plain-language`. Corrige les renvois éventuels.
7. Le nombre « Cinquante / Fifty » est écrit en dur à quatre endroits :
   `src/pages/[lang]/index.astro` (deux), `src/i18n/fr.ts`, `src/i18n/en.ts`.
   Mets-le à jour à chaque mise en ligne. C'est, avec la feuille de route, le
   seul changement permis hors contenu : ne touche ni au design ni aux gabarits.
8. Commite, puis lance les rédacteurs.

---

## 2. Qui fait quoi, avec quel modèle

| Rôle | Modèle | Combien à la fois | Ce qu'il fait |
|---|---|---|---|
| Chef d'orchestre (toi) | Opus | 1 | Distribue, commite, lance les contrôles complets, publie. Ne rédige pas, ne relit pas |
| Rédacteur, fiche marquée **S** | Sonnet | 5 rédacteurs au total | Une fiche de bout en bout : recherche, code, tests, texte, zone d'essai |
| Rédacteur, fiche marquée **O** | Opus | compris dans les 5 | Même travail, fiches où le verdict est incertain ou l'enjeu élevé |
| Relecteur | Opus | 1 ou 2 | Relit un paquet de 5 fiches qu'il n'a pas écrites |
| Tâches mécaniques | aucun modèle | — | Images, contrôles, compteurs, liens : ce sont des scripts |

Règles d'exécution :

- **Sept agents au plus en même temps**, toi non compris. Si une limite d'usage
  approche ou si des agents échouent, descends à trois.
- **Flux continu** : dès qu'un rédacteur finit, tu lances la fiche suivante. Tu
  n'attends jamais la fin d'un lot pour commencer le suivant.
- **Un agent neuf par fiche.** Il ne lit que ce dont il a besoin (section 3).
- **Toi seul commites**, fichier par fiche nommé explicitement, jamais
  `git add -A` : le travail inachevé des autres est dans le même dossier.
- **Un commit par fiche** dès qu'elle est écrite et verte. Une coupure ne doit
  coûter que les fiches en cours.
- Un agent te rend dix lignes : identifiant, verdict, outil retenu, chiffres
  publiés, dépendance ou mot à ajouter, doute restant. Pas le contenu.

---

## 3. Consigne du rédacteur

À transmettre à chaque rédacteur, avec la ligne du tableau qui le concerne :

> **Lis d'abord, en entier :** `docs/sprints/CHARTE-REDACTION.md`,
> `CHARTE-EXTRAITS.md`, `CHARTE-TESTS.md`, `content/tryouts/README.md`,
> `content/entries/_TEMPLATE.mdx`. Puis **une seule** fiche publiée proche de la
> tienne, avec ses extraits et ses tests. Rien d'autre.
>
> **Tu ne modifies que les fichiers de ta fiche :**
> `content/entries/<id>.mdx`, `content/snippets/<id>/`,
> `content/tryouts/live|frozen/<id>.js`, `docs/lot19/releves/<id>.md`.
> Une dépendance ou un mot du lexique à ajouter se signale au chef
> d'orchestre. Tu ne commites pas, tu ne construis pas le site.
>
> 1. **Cherche.** Qu'est-ce qu'un développeur expérimenté brancherait en
>    premier (R3) ? Vérifie à la source : version, licence, maintenance,
>    langues. Les pistes du tableau sont à vérifier, pas des conclusions.
> 2. **Code** en Python et en JavaScript, avec `doc.fr.yaml`. Un niveau sans
>    intérêt se ferme avec une raison mesurée.
> 3. **Fais tourner le code sur dix entrées ordinaires** avant d'écrire le
>    point de rupture (R1). Colle-les, avec les sorties, dans le relevé.
> 4. **Teste** : cas ordinaire, vide, énorme, mal encodé, limite, hostile, point
>    de rupture avec son témoin, parité des deux langages. Si tu recommandes un
>    niveau plutôt que celui du dessous, un test fait tourner les deux (R4).
> 5. **Rédige** en français et en anglais, chacun écrit dans sa langue. Le
>    besoin doit se comprendre sans savoir coder. **Le verdict sort des tests** :
>    si l'IA est le bon choix, dis-le.
> 6. **Zone d'essai**, dont le dernier cas montre l'échec.
> 7. **Contrôle** jusqu'au vert sur ta fiche : `node scripts/test-snippets.mjs <id>`,
>    `node --import tsx scripts/check-content.mjs`, puis `check-figures`,
>    `check-longueur-rupture`, `check-raisons`, `check-chiffres-tenus`,
>    `check-egress`, `check-marquages`, `check-adaptateur`. Ignore les erreurs qui
>    concernent une autre fiche.
>
> **Les quatre fautes qui ont fait refuser 19 fiches sur 25 au lot 17 :**
> une sortie fausse et silencieuse sur une entrée ordinaire ; un chiffre qu'aucun
> test ne produit ; une raison rendue par le code qui suppose une cause ; un
> `data_egress` faux. Cherche-les dans ta fiche avant de rendre.
>
> **Interdits :** chiffre, cas ou client inventé ; prix absolu ; scénario
> présenté comme observé sans source ; conseil juridique ; code qui détruit ou
> abîme quoi que ce soit chez quelqu'un ; vraie clé, vraie donnée personnelle ou
> consigne malveillante réutilisable dans les exemples. Une fiche dont le code
> n'a pas tourné reste en `status: draft`.

---

## 4. Relire, corriger, publier

### Relire

Dès que cinq fiches sont commitées, lance un relecteur neuf. Il lit les trois
chartes et les cinq fiches, **pas** les échanges avec les rédacteurs.

> Tu n'as pas écrit ces fiches et tu ne les modifies pas. Cherche à les faire
> tomber. Pour chacune : exécute le code sur au moins cinq entrées ordinaires
> qu'elle n'a pas choisies, compare Python et JavaScript, rejoue chaque chiffre
> publié, ouvre chaque source, vérifie que le verdict découle des tests, et que
> le français et l'anglais disent la même chose. Rends `ACCEPTÉE` ou `REFUSÉE`
> dans `docs/lot19/avis/<id>.md`, avec pour chaque refus l'entrée, la sortie
> obtenue et la sortie attendue. Le goût n'est pas un motif de refus.

### Corriger

Une fiche refusée repart à un rédacteur Opus avec le seul avis. Le relecteur
vérifie ensuite **les points refusés et leurs effets**, pas toute la fiche.
Après deux refus, la fiche passe en `draft` avec la raison, et tu avances. Elle
n'est pas publiée. Remplaçante si une fiche tombe tôt :
`detect-copied-text-between-documents`.

### Publier, toutes les dix fiches acceptées

Le lot en cours d'écriture continue pendant ce temps.

1. Compteur du site mis à jour, `npm run share` pour les images et les badges,
   commit. `npm run share` lit le disque : ne commite que les images des fiches
   acceptées.
2. Une fiche écrite mais pas encore acceptée reste en `status: draft` dans le
   commit, pour ne jamais partir en ligne avant sa relecture.
3. Dans `../overkill-verif` : `npm run check` complet, au vert.
4. Regarde vraiment deux des nouvelles fiches dans un navigateur, en français et
   en anglais, sur ordinateur et sur mobile, zone d'essai comprise.
5. Pousse la branche, attends la CI verte, fusionne dans `main`, pousse.
6. Le déploiement part de `main`. Quand il est fini, ouvre en ligne les dix
   fiches dans les deux langues : la page répond, le verdict et l'image de
   partage sont les bons. Si le site est cassé, reviens sur la fusion par un
   `git revert`, corrige, recommence.

Aucun `push --force`. Messages de commit en français, format conventionnel,
sans mention d'un modèle d'IA.

---

## 5. Les cinquante fiches

Dans cet ordre. **M** : modèle du rédacteur (S Sonnet, O Opus). Les titres
anglais sont à écrire. La colonne « Attendu » donne des pistes **à vérifier**.

### Fiches 1 à 10

| # | id | Famille | Titre | M | Attendu |
|---|---|---|---|---|---|
| 1 | `check-a-package-suggested-by-an-ai` | decide-validate | Vérifier un paquet conseillé par une IA avant de l'installer | O | Registres npm et PyPI. Exister ne suffit pas : un attaquant a pu publier le nom inventé. Âge, historique, proximité avec un nom connu. Source : étude USENIX Security 2025 sur les paquets hallucinés |
| 2 | `find-hidden-text-in-a-document` | detect-filter | Repérer un texte caché dans un document avant de le donner à une IA | O | Texte blanc, minuscule, hors page, caractères invisibles, dans un PDF et un DOCX. Dire ce que le contrôle ne voit pas (texte sous une image) |
| 3 | `stop-an-ai-agent-running-a-destructive-command` | decide-validate | Empêcher un agent IA de lancer une commande destructrice | O | Liste d'interdits contre liste d'autorisés contre isolement. Démontrer qu'une liste d'interdits se contourne. Le test n'exécute aucune commande |
| 4 | `replace-personal-data-before-a-model-call` | transform | Remplacer les données personnelles avant un appel de modèle, puis les remettre | O | Aller-retour exact avec des jetons stables. Les noms propres sont le point dur. À distinguer de `mask-personal-data-in-chat` |
| 5 | `cap-what-a-user-can-cost-in-ai-calls` | decide-validate | Plafonner ce qu'un utilisateur peut coûter en appels d'IA | S | Réserver avant l'appel, corriger après. Deux appels simultanés ne dépassent pas le plafond. Montants jamais en flottant |
| 6 | `detect-secrets-in-source-code` | detect-filter | Repérer les identifiants oubliés dans du code | S | gitleaks, detect-secrets : motifs et entropie. L'historique du dépôt compte aussi |
| 7 | `check-a-release-does-not-expose-source-code` | decide-validate | Vérifier qu'une mise en ligne n'expose pas le code source | S | Fichiers `.map`, `sourcesContent`, `.git`, `.env`, contenu réel du paquet publié. Cas public de mars 2026 : le code de Claude Code sorti par un fichier de correspondance |
| 8 | `check-whether-a-repository-reused-your-code` | detect-filter | Savoir si un dépôt a repris votre code | O | Comparaison avec un dépôt soupçonné, pas une fouille de GitHub. Empreintes de jetons (winnowing), outils type jscpd. Renommage des variables. Une ressemblance n'est pas une preuve |
| 9 | `spot-a-visitor-scraping-a-whole-catalogue` | detect-filter | Repérer un visiteur qui aspire tout un catalogue | O | Volume, rythme, couverture et ordre des pages. Faux positifs : bureau derrière une même adresse, robots de recherche voulus |
| 10 | `set-a-decoy-page-to-spot-rogue-bots` | detect-filter | Placer une page leurre pour repérer les robots qui ignorent vos règles | S | Interdite dans robots.txt, cachée aux lecteurs d'écran et au clavier, `nofollow`. Elle signale, elle ne détruit rien |

### Fiches 11 à 20

| # | id | Famille | Titre | M | Attendu |
|---|---|---|---|---|---|
| 11 | `redact-a-pdf-so-it-cannot-be-read-back` | transform | Masquer une information dans un PDF sans qu'on puisse la relire | O | Montrer qu'un rectangle noir laisse le texte. Suppression réelle, puis relecture du fichier pour le prouver. Attention aux licences (PyMuPDF) |
| 12 | `find-a-database-table-open-to-everyone` | decide-validate | Repérer une table ouverte à tous dans sa base de données | O | Migrations SQL PostgreSQL / Supabase : RLS absente, politique trop large, vue ou fonction qui la contourne |
| 13 | `remove-location-from-a-photo-before-posting` | transform | Retirer la localisation d'une photo avant de la publier | S | GPS dans EXIF et XMP, sans abîmer l'orientation. `extract-metadata-from-a-file` lit, celle-ci enlève |
| 14 | `spot-a-domain-name-imitating-yours` | detect-filter | Repérer un nom de domaine qui imite le vôtre | S | dnstwist, distance d'édition, caractères sosies, punycode. Aucun accès réseau dans les tests |
| 15 | `know-which-ai-bots-your-site-lets-in` | decide-validate | Savoir quels robots d'IA votre site laisse entrer | S | RFC 9309, groupes et priorités. Noms de robots pris dans la documentation officielle, avec la date. robots.txt demande, il n'empêche pas |
| 16 | `spot-an-instruction-trying-to-hijack-an-ai` | detect-filter | Repérer une consigne qui tente de détourner une IA | O | Texte visible. Règles contre classifieur spécialisé : langues et licence à vérifier. Aucun filtre ne suffit : limiter les droits de l'IA |
| 17 | `detect-scam-links-in-messages` | detect-filter | Repérer les liens frauduleux dans les messages | S | Domaine réel contre texte affiché, listes publiques, redirections |
| 18 | `find-personal-data-in-a-spreadsheet` | detect-filter | Repérer les données personnelles dans un tableur | S | Par colonne : en-tête, motifs, clés de contrôle. Presidio à évaluer |
| 19 | `block-abusive-login-attempts` | detect-filter | Bloquer les tentatives de connexion abusives | S | Compter par compte et par adresse. Ne pas permettre de bloquer le compte d'un autre |
| 20 | `check-a-bot-is-who-it-claims-to-be` | decide-validate | Vérifier qu'un robot est bien celui qu'il prétend être | S | DNS inverse puis direct, plages publiées par les moteurs. Résolveur injecté dans les tests |

### Fiches 21 à 30

| # | id | Famille | Titre | M | Attendu |
|---|---|---|---|---|---|
| 21 | `limit-the-files-an-ai-agent-can-read` | decide-validate | Limiter les fichiers qu'un agent IA peut lire | S | Chemin résolu, liens symboliques, `..`, dossier autorisé. L'isolement du système comme vraie barrière |
| 22 | `limit-the-addresses-an-ai-agent-can-call` | decide-validate | Limiter les adresses qu'un agent IA peut appeler | O | Liste d'autorisés, adresses internes, redirections, changement de DNS entre contrôle et appel |
| 23 | `stop-an-ai-agent-going-in-circles` | decide-validate | Arrêter un agent IA qui tourne en rond | S | Plafond d'étapes, action et résultat répétés, cycle de plusieurs étapes. Un réessai légitime doit passer |
| 24 | `display-an-ai-answer-without-running-it` | transform | Afficher la réponse d'une IA sans exécuter ce qu'elle contient | S | DOMPurify, nh3. Images et liens qui font sortir des données |
| 25 | `avoid-paying-twice-for-the-same-ai-question` | decide-validate | Ne pas payer deux fois la même question à une IA | O | Cache exact contre cache par ressemblance. Démontrer la mauvaise réponse servie. Ne jamais mélanger deux utilisateurs |
| 26 | `route-a-request-to-the-smallest-model-that-can-handle-it` | classify-route | Envoyer une requête au plus petit modèle qui suffit | O | Règle, classifieur léger, puis modèle. Le coût d'une erreur d'aiguillage |
| 27 | `detect-ai-generated-text` | detect-filter | Repérer un texte écrit par une machine | O | Dire ce que vaut la réponse. Faux positifs publiés, textes de non-natifs, français. « Aucun niveau n'est fiable » est une conclusion permise si le schéma la porte ; sinon, choisis le moins mauvais et dis-le |
| 28 | `find-where-a-quoted-passage-comes-from` | search | Retrouver l'origine d'un passage cité | S | Exact, normalisé, puis approché. Sert à vérifier une citation donnée par une IA |
| 29 | `check-dependencies-for-known-vulnerabilities` | decide-validate | Savoir si une bibliothèque utilisée a une faille connue | S | OSV, `npm audit`, `pip-audit`. Comparer des versions n'est pas comparer du texte. Service indisponible : le dire |
| 30 | `check-you-are-allowed-to-use-a-library` | decide-validate | Vérifier qu'on a le droit d'utiliser une bibliothèque | S | Expressions SPDX, liste décidée par l'équipe, licence absente ou inconnue. Aucun conseil juridique |

### Fiches 31 à 39

| # | id | Famille | Titre | M | Attendu |
|---|---|---|---|---|---|
| 31 | `keep-dated-proof-of-your-work` | decide-validate | Garder une preuve datée de son travail | O | Empreintes, horodatage RFC 3161 ou OpenTimestamps, dépôt officiel nommé. Une date de commit se modifie. Aucun conseil juridique |
| 32 | `check-a-configuration-before-deployment` | decide-validate | Contrôler une configuration avant mise en production | S | Schéma, valeurs d'exemple oubliées, mode debug, CORS ouvert |
| 33 | `decide-whether-a-change-needs-human-review` | decide-validate | Décider si une modification doit être relue | S | Chemins sensibles, taille, tests touchés, CODEOWNERS. Une petite modification peut être grave |
| 34 | `turn-a-question-into-a-database-query` | generate | Traduire une question en requête de base de données | O | Questions prévues en N0. Pour N3 : compte en lecture seule, analyse de la requête, limite de lignes |
| 35 | `screen-uploaded-files-for-malware` | detect-filter | Contrôler les fichiers déposés par les utilisateurs | S | Le type est déjà traité par `check-a-file-is-really-the-format-it-claims`. Ici : ClamAV, macros, archives piégées. Fichier de test EICAR seulement |
| 36 | `block-disposable-email-addresses` | detect-filter | Écarter les adresses e-mail jetables | S | Listes publiques, sous-domaines, date de la liste. Les alias légitimes ne sont pas jetables |
| 37 | `detect-fraudulent-payment-attempts` | detect-filter | Repérer une tentative de paiement frauduleuse | O | Règles de vélocité contre modèle léger, classes déséquilibrées, coût d'un client refusé à tort. Données synthétiques dites comme telles |
| 38 | `blur-faces-in-photos` | detect-filter | Flouter les visages sur des photos | O | Détecteur léger (YuNet, MediaPipe) : licence à vérifier. Profil, foule, peau foncée. Un flou faible peut se défaire. Images libres ou synthétiques |
| 39 | `filter-out-bot-traffic-from-logs` | detect-filter | Écarter le trafic des robots dans les journaux | S | Listes d'agents connues, puis comportement. À distinguer des fiches 9 et 20 |

### Fiches 40 à 50

| # | id | Famille | Titre | M | Attendu |
|---|---|---|---|---|---|
| 40 | `transcribe-a-meeting-recording` | recognize-transcribe | Transcrire l'enregistrement d'une réunion | O | Whisper et dérivés en local. Texte inventé sur les silences. Accents francophones d'Afrique : ne rien affirmer sans source |
| 41 | `answer-questions-from-an-internal-knowledge-base` | search | Répondre à des questions à partir d'une base interne | O | Rendre le bon passage d'abord, rédiger ensuite. Source citée et vérifiée, « je ne sais pas », droits d'accès |
| 42 | `extract-structured-data-from-a-resume` | extract | Extraire les informations d'un CV | O | Coordonnées en N0. Mises en page à colonnes. Extraire n'est pas noter |
| 43 | `reconcile-a-bank-statement-with-a-ledger` | decide-validate | Rapprocher un relevé bancaire d'un journal comptable | S | Montant exact, fenêtre de dates, paiements groupés. Une ambiguïté se signale, elle ne se tranche pas |
| 44 | `read-a-barcode-from-a-photo` | recognize-transcribe | Lire un code-barres sur une photo | S | zxing-cpp et équivalent JavaScript, clé de contrôle EAN. Photo penchée, floue, mal éclairée |
| 45 | `fix-spelling-and-grammar` | transform | Corriger l'orthographe et la grammaire d'un texte | O | Hunspell, LanguageTool, puis modèle. Noms propres d'Afrique francophone, corrections qui changent le sens |
| 46 | `write-alt-text-for-images` | generate | Rédiger le texte alternatif des images | O | Image décorative : texte vide. Le contexte de la page compte. L'IA peut gagner ici |
| 47 | `gauge-the-sentiment-of-a-customer-review` | classify-route | Mesurer le ton d'un avis client | S | La note en étoiles d'abord. Lexique contre modèle léger, en français. Négation, ironie, avis mitigé |
| 48 | `personalise-a-mass-mailing` | generate | Personnaliser un envoi en nombre | S | Gabarit et valeurs de repli. Champ vide, civilité, accents, échappement |
| 49 | `anticipate-a-stock-shortage` | predict | Anticiper une rupture de stock | S | Point de commande et stock de sécurité avant toute prévision. Vente nulle parce que le rayon était vide |
| 50 | `suggest-complementary-products` | recommend | Suggérer des produits complémentaires | S | Achats conjoints avec support et lift. Produit populaire partout, produit nouveau |

---

## 6. Reprendre après une coupure

`docs/lot19/ETAPES.md` porte une ligne par fiche, tenue à jour à chaque
changement : `à faire`, `écrite`, `acceptée`, `refusée`, `brouillon`, `en ligne`,
avec le commit. Pour reprendre : lis ce fichier et `git log`, repars de la
première fiche non terminée, ne refais rien.

---

## 7. Fini quand

- Les cinquante fiches sont en ligne dans les deux langues, ou en brouillon avec
  une raison écrite. Le compteur du site dit le vrai nombre.
- `npm run check` et la CI sont verts sur `main`. Aucun fichier temporaire, le
  dossier `../overkill-verif` est retiré par `git worktree remove`.
- `docs/lot19/RAPPORT-LOT19.md` contient : le tableau des fiches (verdict, outil
  retenu, lien), les refus et leur correction, les brouillons et leur raison, les
  décisions prises seul, le nombre de verdicts N0, N1, N2 et N3.
- **Pour Zara**, à la fin du rapport : les cinquante liens, et les trois
  résultats les plus surprenants, chacun avec son chiffre, le test qui le tient
  et sa source.

Ta réponse finale tient en dix lignes : combien en ligne, combien en brouillon
et pourquoi, les trois résultats, le lien du rapport.

Commence maintenant.

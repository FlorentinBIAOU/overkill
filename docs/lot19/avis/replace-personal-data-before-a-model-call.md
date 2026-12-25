ACCEPTÉE

Seconde lecture, 22 décembre 2026, limitée aux points refusés et à leurs effets. Les quatre motifs de la première lecture sont levés. Un seul point reste. Il existait déjà avant la correction et je l’avais manqué ; mais la phrase nouvelle de la docstring le contredit, et il laisse partir une donnée personnelle.

## Motif : de deux numéros de téléphone séparés par « / » ou « - », le second part à moitié en clair

La docstring corrigée promet de remplacer « any run of nine digits or more » (« toute suite de neuf chiffres ou plus ») et les numéros de téléphone. Une signature ordinaire suffit à la mettre en défaut. Numéros inventés, sorties identiques en Python et en JavaScript.

| Entrée (N0, rien de fourni) | Obtenu | Attendu |
|---|---|---|
| `Claire Fontaine - 06 12 34 56 78 / 04 72 10 20 30` | `Claire Fontaine - [PHONE_1] 10 20 30` | les deux numéros remplacés en entier |
| `Tél. 06 12 34 56 78 - 04 72 10 20 30` | `Tél. [PHONE_1] 10 20 30` | idem |
| `06.12.34.56.78 / 04.72.10.20.30` | `[PHONE_1].10.20.30` | idem |
| `06 12 34 56 78 ou 04 72 10 20 30` (témoin) | `[PHONE_1] ou [PHONE_2]` | idem |
| `04 72 10 20 30` (témoin) | `[PHONE_1]` | idem |

Le motif accepte jusqu’à quatorze chiffres après le préfixe et franchit le séparateur : il avale le début du second numéro, puis l’occurrence du second, qui chevauche la première, est écartée. Trois numéros à la suite, séparés par des espaces, ont le même défaut : `06 12 34 56 78 06 98 76 54 32 07 11 22 33 44` laisse `22 33 44`. N2 utilise le même remplacement.

Règles enfreintes : R2 (sortie fausse et silencieuse sur une entrée ordinaire) et R5 (réparable). **Pour lever le refus :** quand deux occurrences se chevauchent, couvrir leur réunion plutôt que d’écarter la plus courte, ou empêcher le motif de franchir la frontière entre deux numéros. Mettre ces lignes dans les tests des deux langages.

## Revérifié : les quatre motifs levés

- Noms courts : « Li », « Ng » et « Van » sont remplacés partout. Les limites (lettre isolée, « Van » ou « Le » seulement avec une majuscule) sont dites dans les deux langues et testées.
- Sécurité sociale : `123-45-6789` et les numéros corses, avec 2A ou 2B, sont remplacés.
- Étiquettes : `company` devient `[COMPANY_1]` et revient ; `CUSTOMER_ID` et `SOCIÉTÉ` lèvent une erreur nommée, dans les deux langages.
- Verdict : « rare » a disparu, et les deux exemples donnés, « mehdi » et « Zoé Blanc », sont exacts. Vrai modèle relancé dans les deux langages : toujours dix messages sur quatorze pour N0 et aucun pour N2 ; deux sur seize parmi les miens.
- Tests de la fiche : verts. Cinquante et une entrées comparées : sorties identiques en Python et en JavaScript.

## Nouvelles fausses alertes

Jetons posés avant puis après la correction, extrait Python, sur les 40 849 lignes des textes `.md` et `.mdx` du dépôt :

| Nom fourni | Avant | Après |
|---|---|---|
| aucun | 134 | 214 |
| Claire Fontaine | 143 | 223 |
| Wei Li | 135 | 220 |
| Lan Vu | 134 | 256 |
| Yann Le Goff | 135 | 2296 |

Les ajouts sans nom fourni sont surtout des identifiants d’article arXiv, des SIREN et des numéros d’exécution ; `Tailles 36 38 40 42 44` devient aussi un jeton. Avec « Le Goff », c’est chaque « Le » à majuscule. Tout revient exactement, et la docstring assume des motifs larges. Aucun motif de refus.

## Remarques

- `du 01-02-2026 01-03-2026` devient `du 01-[PHONE_1]` : la seconde moitié d’une date peut ouvrir un numéro. Le retour est exact.
- Avec « Le Goff » ou « De La Tour », un même nom se coupe en plusieurs jetons, et l’article en tête de phrase reçoit un jeton de personne : le modèle généraliste peut croire à une autre personne. Une phrase dans la docstring aiderait.
- Un nom fourni en chinois n’est pas trouvé au milieu d’une phrase sans espaces (`你好李伟`). Hors du public visé, mais le modèle de N2 annonce le chinois.

---

# Ancien avis, 22 décembre 2026 (première lecture) : REFUSÉE

Toutes les personnes et tous les numéros ci-dessous sont inventés. Sorties identiques en Python et en JavaScript, sauf mention contraire.

### Motif 1 : un nom fourni part en clair s’il est court

Le verdict dit : « seuls les noms que vous fournissez sont sûrs d’être remplacés » (« only the names you supply are certain to be replaced »). C’est faux dès que le nom de famille a une ou deux lettres, ou figure dans `SMALL_WORDS`, et que le texte le cite seul.

| Entrée (N0) | `known` | Obtenu | Attendu |
|---|---|---|---|
| `Bonjour, ici M. Li, merci de rappeler Mme Li.` | `Wei Li` | texte inchangé | les deux « Li » remplacés, ou limite dite |
| `Mme Ng a appelé. Jo Ng rappellera.` | `Jo Ng` | `Mme Ng a appelé. [PERSON_1] rappellera.` | « Ng » remplacé deux fois, ou limite dite |
| `Message de M. Van, à rappeler` | `Thi Van` | texte inchangé | « Van » remplacé, ou limite dite |

Ni la fiche ni la docstring ne le disent ; seul un commentaire du code évoque les mots de trois lettres. N2 peut rattraper le nom si le modèle le voit (« Mme Li », essayé, l’est), mais ce n’est plus une certitude. Règle R2 : sortie fausse et silencieuse, sur la garantie centrale de la fiche.

### Motif 2 : le numéro de sécurité sociale annoncé n’est pas toujours vu

La docstring range « a card or social security number » parmi ce qui est remplacé.

| Entrée | Obtenu | Attendu |
|---|---|---|
| `My SSN is 123-45-6789, call me back.` | texte inchangé | `[NUMBER_1]` |
| `Mon numéro de sécu : 1 85 05 2A 006 084 36` (Corse) | texte inchangé | `[NUMBER_1]` |
| `Mon numéro de sécu : 1 85 05 78 006 084` (témoin) | `[NUMBER_1]` | `[NUMBER_1]` |

L’anglais est la version canonique : pour son lecteur, « social security number » désigne d’abord le premier format, à neuf chiffres. Le motif en demande douze.

### Motif 3 : le retour échoue avec une étiquette ordinaire

`known` « maps a value to its kind », sans contrainte dite. Le jeton n’est relu que si l’étiquette est en majuscules ASCII, sans tiret bas.

| `known` | Jeton envoyé | Après `put_back` | Attendu |
|---|---|---|---|
| `{"Acme": "company"}` | `[company_1]` | `Client [company_1]` | `Client Acme`, ou étiquette refusée |
| `{"Acme": "CUSTOMER_ID"}` | `[CUSTOMER_ID_1]` | `Client [CUSTOMER_ID_1]` | idem |
| `{"Acme": "SOCIÉTÉ"}` | `[SOCIÉTÉ_1]` | `Client [SOCIÉTÉ_1]` | idem |

Le texte remis diffère du texte de départ, alors que la docstring promet un retour exact. Le défaut se répare en quelques lignes (R5).

### Motif 4 : « un prénom rare lui échappe » minimise ce que N2 laisse passer

Vrai modèle relancé, seize messages ordinaires à moi, aucun nom fourni : N2 laisse un nom dans deux messages, dans les deux langages.

| Entrée | Python | JavaScript |
|---|---|---|
| `Je m'appelle Zoé Blanc et je souhaite changer mon adresse.` | texte inchangé | `Je m'appelle [PERSON_1] Blanc et…` |
| `salut c'est mehdi, tu peux rappeler lucie stp` | « mehdi » reste | « mehdi » reste |

Zoé Blanc et Mehdi ne sont pas des noms rares. Le verdict, dans les deux langues, doit dire qu’un nom courant peut aussi passer.

### Pour lever le refus

Remplacer les noms courts fournis, ou dire la limite et corriger la phrase du verdict ; couvrir les deux formats de numéro, ou retirer la promesse ; refuser ou accepter toute étiquette ; corriger « rare ». Mettre ces entrées dans les tests des deux langages.

### Exécuté

- `node scripts/test-snippets.mjs` : vert. L’essai, en français et en anglais : conforme à ses libellés.
- Vingt-trois entrées sur N0 dans les deux langages : sorties identiques.
- Le décompte publié, rejoué avec le vrai modèle (poids et bibliothèques déjà téléchargés par le rédacteur) : quatorze messages, N0 dix, N2 aucun, en Python comme en JavaScript. Il tient.
- Sources ouvertes : fiches des deux modèles, Transformers, Presidio, CNIL. Elles disent ce que la fiche leur fait dire.

### Remarques

- `4155550123`, `6 12 34 56 78` et le numéro espagnol `612 345 678` ne sont pas vus.
- `claire_fontaine` et `clairefontaine84` restent en clair avec « Claire Fontaine » fourni ; la docstring dit bien ne pas voir les pseudonymes.
- Le dépôt Presidio redirige maintenant vers `data-privacy-stack/presidio`.
- Il manque une espace dans la docstring de `n2.js` : « *It reads capitals ».
- Je n’ai pas rejoué l’échantillon ai4privacy du relevé.

---

# Troisième lecture, relecteur neuf, 23 décembre 2026 : REFUSÉE

Fiche et code jugés avant d’ouvrir l’ancien avis. Les motifs des deux premières lectures sont levés. Un motif reste. Numéros inventés, sorties identiques en Python et en JavaScript.

## Motif : un numéro de téléphone à huit chiffres part en clair, sans que la fiche le dise

La docstring de N0 range « phone number » (« numéro de téléphone ») parmi ce qui est remplacé, sans réserve de longueur. Or, sans indicatif, un numéro de huit chiffres n’est jamais vu. C’est l’écriture nationale ordinaire au Togo, au Mali, au Burkina Faso, au Niger, en Tunisie, au Danemark, en Norvège et à Singapour.

| Entrée (N0, rien de fourni) | Obtenu | Attendu |
|---|---|---|
| `Bonjour, je suis à Lomé, rappelez-moi au 90 12 34 56. Merci` | inchangé | `… rappelez-moi au [PHONE_1]. Merci`, ou limite dite |
| `Tél. 76 12 34 56 (Bamako)` | inchangé | idem |
| `Tél : 70 12 34 56 / 78 65 43 21` | inchangé, deux numéros en clair | les deux remplacés, ou limite dite |
| `Tunis : 20 123 456` | inchangé | idem |
| `My number is 20 12 34 56, I live in Copenhagen` | inchangé | idem |
| `Call me on 8123 4567 tomorrow` | inchangé | idem |
| `+228 90 12 34 56` (témoin) | `[PHONE_1]` | idem |
| `Sénégal 77 123 45 67` (témoin, neuf chiffres) | `Sénégal [NUMBER_1]` | idem |

La liste de ce qui « reste en clair » ne cite pas ce cas. « Toute suite de neuf chiffres ou plus » ne l’annonce pas : la phrase la présente comme un ajout aux numéros de téléphone, pas comme leur limite. N2 emploie les mêmes motifs, et le modèle n’étiquette que personnes, lieux et organisations : même fuite au niveau recommandé, d’après le code. Règles R1 (« un numéro de téléphone étranger ») et R2 (sortie fausse et silencieuse sur une entrée ordinaire).

**Pour lever le refus :** reconnaître au moins les écritures groupées de huit chiffres, ou dire la limite dans la docstring, dans les deux langues, avec un exemple et le remède (l’indicatif, ou le numéro passé dans `known`, qui fonctionne). La forme collée, `20123456`, se confond avec une date ou une référence : la dire suffit. Mettre ces lignes dans les tests des deux langages.

## Anciens motifs : levés

Entrées des deux avis rejouées ou retrouvées à l’égalité stricte dans les tests : noms courts (Li, Ng, Van), numéros de sécurité sociale américain et corse, étiquettes, « rare » retiré du verdict, numéros séparés par « / », « - » ou une espace. Tout est remplacé en entier. La remarque sur `du 01-02-2026 01-03-2026` est corrigée aussi.

## Exécuté

- Tests de la fiche : verts. Essai, cinq cas en deux langues : conforme à ses libellés, retour exact.
- Plus de trois cents messages à moi, puis 138 528 textes tirés au hasard : 48 écritures de coordonnées, 37 débuts et 26 fins de phrase. Retour exact partout, aucun écart entre Python et JavaScript sur ces tirages. Un reste en clair dans 216 combinaisons, toutes avec une année ou une référence datée juste après le numéro (`079 457 32 12 2026-0417`) : rare, et du ressort de la limite annoncée sur les dates.
- Fins de ligne \r\n : mêmes jetons, retour exact.
- Latence de N0, meilleur temps : message de 116 caractères, 0,1 ms en Python et 0,04 ms en JavaScript ; 8 120 caractères, 4,8 et 0,6 ms ; 200 000 caractères, 120 et 20 ms. Quatorze textes longs (tableaux de nombres, base64, tirets, dates) : moins de 130 ms chacun. Les phrases de la docstring tiennent.
- Verdict, dix sur quatorze et aucun : rejoué sur les réponses enregistrées seulement. **Le vrai modèle n’a pas été relancé**, ses poids et `transformers` étant absents de la machine ; la latence de N2 n’est donc pas revérifiée.
- Sources ouvertes : les deux modèles, Transformers, Presidio (langues et exemple), CNIL. Elles disent ce que la fiche leur fait dire. Français et anglais concordent.

## Limites annoncées

« 06 12 34 56 78 ou 79 », l’adresse à deux noms, la date dans un numéro, les virgules, l’IBAN en minuscules et la valeur collée sont rares et dites. Le numéro coupé par un retour à la ligne l’est moins, dans un courriel en texte brut, mais il est dit clairement. Aucune ne motive un refus.

## Remarques, sans refus

- Groupes séparés par deux espaces ou une tabulation, comme après une copie depuis un tableau ou un PDF : `IBAN FR76  3000  6000  0112  3456  7890  189` donne `IBAN FR76  3000  6000  [PHONE_1]` ; `4111  1111  1111  1111` et `06` … `78` avec des tabulations restent en clair. Peu courant, mais non dit : à ajouter à la même phrase.
- `budget 120 000 - 150 000 €` devient `budget 120 [PHONE_1] €` : le retour est exact, mais le modèle lit un montant de 120.
- `(11) 98765-4321` devient `(11) [NUMBER_1]` : l’indicatif de zone brésilien reste.
- Seul écart trouvé entre les langages : avec « Işık » fourni, `ışık` et `ISIK` sont remplacés en Python, pas en JavaScript.
- Avec « Strauß », « Søren » ou « Łukasz » fournis, `Strauss`, `Soren` et `Lukasz` restent en clair : le verdict dit bien « écrit comme dans la fiche client ».

---

# Quatrième lecture, 23 décembre 2026 : REFUSÉE

Limitée au motif de la troisième lecture et à ses effets. Ce motif est levé : les huit lignes du tableau donnent la sortie attendue. Mais la correction ouvre une fuite nouvelle. Numéros inventés, sorties identiques en Python et en JavaScript.

## Motif : après « Note : » ou « Notes : », un téléphone de huit chiffres part en clair

| Entrée (N0, rien de fourni) | Obtenu | Attendu |
|---|---|---|
| `Note : 90 12 34 56 est mon nouveau numéro` | inchangé | `Note : [PHONE_1] est mon nouveau numéro` |
| `Nom : Koffi. Note : 90 12 34 56, rappeler le soir` | inchangé | `… Note : [PHONE_1], rappeler le soir` |
| `Notes: 20 12 34 56, call after 6pm` | inchangé | `Notes: [PHONE_1], call after 6pm` |
| `Numéro : 90 12 34 56` (témoin) | `Numéro : [PHONE_1]` | idem |

« Note(s) » est l’intitulé courant d’un champ libre dans une fiche client ou un message. `PLAIN` y voit une liste de notes scolaires. La docstring ne l’annonce pas : elle parle d’une « liste comme « 12 15 09 18 » », et l’anglais cite « marks » sans dire que le code écarte aussi « note » et « notes ». Règle R2. N2 emploie les mêmes motifs.

**Pour lever le refus :** retirer « note(s) » des mots qui annoncent une liste (une liste de notes devient un jeton et revient exactement), ou n’accepter après ce mot que des valeurs de 0 à 20. Mettre ces lignes dans les tests des deux langages.

## Vérifié

- Groupements : les cinq annoncés comme vus le sont ; `90123456`, `99 123456`, `2222-1234`, `2012 3456` et `20 123 000` restent en clair, comme annoncé ; l’indicatif et `known` y remédient. Tabulations et espaces doubles sont maintenant dits.
- Textes voisins, une centaine : dates, scores, heures, montants en € ou FCFA et plages comme `120 000 - 150 000 €` restent en place. Retour exact partout.
- Tirage : 25 974 textes autour de numéros de huit chiffres, plus les 138 528 de la troisième lecture. Aucun écart entre les langages sur les premiers. Les restes en clair tiennent aux limites dites (année, date, montant), sauf un montant en € juste avant un numéro (remarque ci-dessous).
- Turc : « Işık » fourni couvre `ışık` et `ISIK` dans les deux langages, par le test de la fiche.
- Latence de N0 : message de 116 caractères, 0,16 ms en Python et 0,06 ms en JavaScript ; 8 120 caractères, 14 et 1,1 ms ; 200 000 caractères, 209 et 63 ms. Quatorze textes longs : moins d’une demi-seconde chacun.
- Source libphonenumber ouverte : elle porte bien ces groupements, et la « quarantaine » de pays est un ordre de grandeur juste. Tests de la fiche : verts.
- Français et anglais concordent, sauf « notes » / « marks » ci-dessus.

## Remarques, sans refus

- Une lettre ou un sigle qui ressemble à une monnaie écarte aussi un numéro : `90 12 34 56 F. Mensah`, `EDF 20 123 456`, `de 12,50 € 54 635 624` restent en clair, comme `90 12 34 56 h24`. Rare ; une limite de mot avant la monnaie réglerait le deuxième.
- `12 345 678 CHF`, `MAD` ou `kr` deviennent un jeton : retour exact, prix assumé.

---

## Relecture de la dernière correction, 25 décembre 2026

**ACCEPTÉE.** Relecteur neuf. Portée : la correction `84fc1a8`, qui retire « note(s) » et « marks » des mots annonçant une liste, et ses effets. Le motif de la quatrième lecture est levé, sans fuite nouvelle. Personnes et numéros inventés.

### Le motif restant

| Entrée (N0 et N2, deux langages) | Avant | Maintenant |
|---|---|---|
| `Note : 90 12 34 56 est mon nouveau numéro` | inchangé | `Note : [PHONE_1] est mon nouveau numéro` |
| `Nom : Koffi. Note : 90 12 34 56, rappeler le soir` | inchangé | `Nom : Koffi. Note : [PHONE_1], rappeler le soir` |
| `Notes: 20 12 34 56, call after 6pm` | inchangé | `Notes: [PHONE_1], call after 6pm` |

### Exécuté

- **Variantes** : 5 060 textes, soit 46 intitulés français et anglais (majuscules, accents, accents décomposés), onze numéros et dix gabarits (\r\n, plusieurs lignes, espace insécable, nom au début ou à la fin). Aucun numéro ne reste en clair ; l’ancienne version en laissait dans 195. N2, avec un modèle muet, rend les mêmes sorties que N0.
- **Ancienne et nouvelle version** : sur 130 messages ordinaires, cinq sorties changent, toutes voulues : un téléphone maintenant couvert, et quatre listes après « Notes », « Marks » ou « Keynote » qui deviennent un jeton. Dates, montants, scores, tailles et références restent en place.
- **Avis précédents et relevé** : 271 chaînes rejouées ; seules quatre changent, les trois du tableau et `Notes : 12 14 09 17`. Les anciens motifs restent levés.
- **Tirage** : 20 000 textes autour d’un numéro de huit chiffres. Un seul reste, `20-27-2042`, lu comme une date : limite dite. L’ancienne version en laissait 248 ; aucun reste nouveau.
- **Langages et retour** : aucun écart entre Python et JavaScript, ni sur le texte ni sur le coffre ; texte remis exact partout.
- **Tests de la fiche** : verts, dont le décompte du verdict (dix sur quatorze, aucun), sur réponses enregistrées. Essai : cinq cas en deux langues, conformes aux libellés. N0 en Python : 0,14 ms pour 118 caractères, la classe publiée tient.
- **Non exécuté** : le vrai modèle, dont les poids sont absents de la machine ; la correction ne touche pas à la reconnaissance de noms. Les sources, que la correction ne touche pas, n’ont pas été rouvertes.

### Ce que lit le lecteur

Les docstrings anglaise et française disent maintenant la même chose, et le code le fait : une liste devient un jeton, sauf si « scores » ou « tailles » l’annonce. Les écritures de huit chiffres qui partent en clair y sont dites, avec le remède.

### Remarque, sans refus

Déjà notée à la quatrième lecture, antérieure à cette correction : une lettre lue comme une monnaie ou une heure écarte encore un numéro. `90 12 34 56 F. Mensah`, `90 12 34 56 h24` et `SNCF 20 123 456` restent en clair ; avec une virgule, un tiret, un deux-points ou un retour à la ligne entre les deux, le numéro est remplacé. Rare, et voisin de la limite dite (« ceux qui se lisent comme […] un montant »), mais un exemple de plus dans la docstring aiderait.

REFUSÉE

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

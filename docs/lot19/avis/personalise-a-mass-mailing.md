ACCEPTÉE

## Motifs

Les entrées sont passées dans `prepare` avec le gabarit « Bonjour {{prénom}}, à {{ville}}. » ; Python et JavaScript rendent la même chose.

**1. Les erreurs d'un Excel français partent dans le message (R1, R2).** La docstring promet qu'une case « qui ne porte qu'un marqueur de tableur ou d'export compte pour vide ». La liste ne connaît que les formes anglaises, et le lecteur est francophone.

| Entrée | Sortie obtenue | Sortie attendue |
|---|---|---|
| ville = `#VALEUR!` | prêt, « Bonjour Zoé, à #VALEUR!. », `warnings: []` | retenu, « no usable value: ville » |
| prénom = `#NOM?` | prêt, « Bonjour #NOM?, … », seul avertissement : capitales | retenu, « no usable value: prénom » |
| prénom = `#NOMBRE!`, `#NUL!`, `#NUM!` | prêt, même avertissement | retenu |

Témoin : `#DIV/0!` et `#REF!` sont retenus.

**2. « œ » mal décodé passe sans avertissement.** Le verdict annonce le tri des « accents mal décodés ». « œ » lu dans le mauvais encodage donne « Å“ », que le motif ne connaît pas.

| Entrée | Sortie obtenue | Sortie attendue |
|---|---|---|
| prénom = `LÅ“titia` (Lœtitia) | prêt, « Bonjour LÅ“titia, », `warnings: []` | retenu, « wrongly decoded value: prénom » |
| `CÅ“ur` | prêt, `warnings: []` | retenu |
| `Nicol` + `Ã` + espace insécable (Nicolà) | prêt, « Bonjour NicolÃ, » : le nettoyage ôte l'espace avant le contrôle | retenu |

Témoin : `LÃ¦titia` est retenu.

**3. Une valeur posée dans l'adresse d'un lien casse le lien, et rien ne le dit.** La docstring liste les endroits non protégés (script, style, événement, attribut sans guillemets) ; l'intérieur d'un href entre guillemets n'y est pas, alors qu'un lien prérempli est courant dans un envoi.

- Entrée : prénom = `Dupont & Fils`, HTML `<a href="https://example.com/rdv?nom={{prénom}}&ref=12">`
- Obtenu : `…?nom=Dupont &amp; Fils&ref=12`, prêt, `warnings: []`. Le navigateur lit nom = « Dupont », puis un paramètre « Fils ».
- Attendu : `nom=Dupont%20%26%20Fils`, ou la ligne retenue, ou la limite écrite dans la docstring et `doc.fr.yaml`.

## Vérifié sans grief

- Tests de la fiche : verts, Python et JavaScript. 44 appels de mon choix : aucun écart entre langages.
- Tenus : case vide, colonne absente ou d'une autre casse, plusieurs adresses, adresse en double à la casse près, \r\n en fin de case, saut de ligne dans l'objet, échappement HTML, `{{ville}}` contenu dans une valeur (non réinterprété). Le code n'envoie rien.
- Latence : 0,01 ms pour un message court ; pour 50 000 caractères de valeur et un corps long, 1,1 ms en Python et 0,3 ms en JavaScript. L'ordre de grandeur tient.
- Mustache, Jinja et `string.Template` : sources relues, conformes. Mille destinataires, un seul texte : rejoué par le test. Français et anglais concordent. Zone d'essai exécutée dans les deux langues.

## Remarques, sans refus

- Un gabarit `{{{prénom}}}`, écriture normale de Mustache, donne « Bonjour {Zoé}, » au lieu d'être refusé.
- « Ren?e » et « NaN » partent sans avertissement.
- L'adresse `a..b@ex.fr` est acceptée.

## Seconde lecture

REFUSÉE

Lu à `279b9d1`. Code d'avant et d'après comparés sur 133 appels ; aucun écart entre Python et JavaScript. Tests verts.

### Ce qui reste : un effet de la correction

**Une référence qui commence par « # » est prise pour une erreur de tableur.** Le motif accepte tout « # » suivi d'un mot avec un souligné (`#\S+_\S+`), et tout « # » suivi d'une lettre et terminé par « ! » ou « ? ». Ces lignes partaient justes avant la correction. Même sortie dans les deux langages, colonne ville du gabarit d'essai.

| Entrée | Avant | Sortie obtenue | Sortie attendue |
|---|---|---|---|
| `#CMD_2026_001` | prêt | retenu, « no usable value: ville » | prêt : c'est un numéro de commande |
| `#ORD_1042` | prêt | retenu, même raison | prêt |
| `#NOEL2026!` | prêt | retenu, même raison | prêt : c'est un code promotionnel |

La raison est fausse (R14) : la case porte une valeur. Avec un repli déclaré, la référence serait remplacée par le repli, avec le seul avertissement « fallback used ». La docstring parle d'« une erreur de tableur en français ou en anglais », ce que ces valeurs ne sont pas. Témoins : `#1042`, `#A-1042` et `#merci` passent.

Correction possible : une liste fermée des erreurs connues, françaises et anglaises, au lieu d'une forme générale, avec ces entrées en témoins dans les tests.

### Levé

- Motif 1 : `#VALEUR!`, `#NOM?`, `#NOMBRE!`, `#NUL!`, `#NUM!`, `#CALC!`, `#PROPAGATION!` et `Err:502` sont retenus.
- Motif 2 : `LÅ“titia`, `CÅ“ur` et « Nicolà » mal décodé sont retenus. Passent comme avant : Lœtitia, Łukasz, Nicolà, Åsa, Ângela, JOÃO, SEBASTIÃO, Nguyễn, Đặng, CAFÉ®, « SANTÉ », CHÂTEAU, 20 Å.
- Motif 3 : `Dupont & Fils` donne `nom=Dupont%20%26%20Fils`. Lien entier, texte hors lien, attribut `title` et `mailto:` restent justes.
- `{{{prénom}}}` est refusé, `a..b@ex.fr` et « Ren?e » sont retenus.
- Latence : par message dans un envoi de mille, 0,02 ms pour un corps de 5 000 caractères et 0,1 ms pour 50 000, en Python, comme avant.
- Phrases touchées : français et anglais concordent.

### Remarques, sans refus

- Dans `href="tel:{{téléphone}}"`, « +33612345678 » devient `tel:%2B33612345678`, alors que la forme normale d'un numéro international garde le « + ». Avant la correction il était intact. L'effet sur un téléphone n'a pas été essayé ; à corriger dans le même passage.

## Relecture par un relecteur neuf, 25 décembre 2026

ACCEPTÉE

Lu à `dc33046`, comparé à son parent. Le motif restant est levé, et les motifs des deux premiers avis le restent.

### Exécuté

- `node scripts/test-snippets.mjs personalise-a-mass-mailing` : vert, Python et JavaScript.
- 1 029 appels de mon choix, ancienne et nouvelle version, Python 3.13 et Node 22 : aucun écart entre langages. 237 appels changent entre les versions, tous lus : valeurs à dièse, `#FMT`, `Loading...`, formes hors liste, `#BLOQUÃ‰!` et « + » d'un numéro.
- check-figures, check-longueur-rupture, check-raisons, check-chiffres-tenus, check-marquages, check-egress : verts.
- Zone d'essai : les trois cas dans les deux langues, sorties conformes aux libellés, plus un tableau avec `#ORD_1042` (prêt), `#NOM?` et `#VALEUR!` (retenus).
- Latence en Python : environ 0,005 ms pour un message court, 0,14 ms pour 50 000 caractères et 75 liens tel:. Valeurs hostiles de 50 000 caractères : 2 ms au plus.

### Vérifié

- **Valeurs à dièse.** `#CMD_2026_001`, `#ORD_1042`, `#NOEL2026!`, `#REF_12`, `#REF12!`, `#NUM_1`, `#BLACKFRIDAY!`, `#CHAMPION!`, `#Merci !`, `#2026_01` et une quarantaine d'autres partent telles quelles, avec et sans repli.
- **Erreurs de tableur.** Toutes les entrées de la liste sont retenues, en ville comme en prénom, avec espace ordinaire, insécable ou fine avant « ! », et « É » décomposé.
- **Sources.** Pages Microsoft (TYPE.ERREUR, ERROR.TYPE, corrections d'erreurs, Python dans Excel, ExternalErrorCellValue), aide et traductions françaises de LibreOffice, ErrorType de Google, RFC 3966, Mustache et Jinja ouvertes : les libellés cités y figurent. `#ERREUR!` n'a pas de source officielle, le relevé le dit.
- **Lien tel: et sms:.** Le « + » est gardé dans le numéro, avec ou sans guillemets, et reste encodé dans `?body=`, `&body=`, `mailto:`, un paramètre ou un chemin web. Guillemets, chevrons, « & », « ? », « # » et saut de ligne restent encodés dans le numéro : aucune sortie d'attribut, aucun paramètre ajouté.
- **Anciens motifs.** `LÅ“titia`, `CÅ“ur`, `NicolÃ` retenus ; Lœtitia, Nicolà, JOÃO, Nguyễn prêts ; « Dupont & Fils » encodé dans un lien ; triple accolade refusée.
- **Langues.** Page, docstrings anglaises et `doc.fr.yaml` disent la même chose.

### Remarques, sans refus

- **« Chargement... » n'est pas dans la liste, alors que « Loading... » y est.** ville = `Chargement...` donne « à Chargement.... », prêt, sans avertissement, comme avant la correction. L'aide française de Google (https://support.google.com/docs/answer/3093340?hl=fr) dit que le message « Chargement » peut s'afficher dans une cellule IMPORTRANGE. Pas un refus : c'est un état passager d'import, rare dans une liste d'envoi, et je n'ai pas pu établir le texte exact qu'un export contiendrait. Mais ni la page ni le relevé ne le disent. Piste : ajouter `chargement` suivi de trois points, et le caractère « … » pour les deux langues (`Loading…` passe aussi), avec « Chargement » seul en témoin.
- `#Python!` ou `#Champ!` seuls dans une case sont retenus : dit au relevé, rare et visible dans « held ».
- `#EXTERNE!` passe : aucune source trouvée de mon côté non plus, limite écrite au relevé.
- Le numéro dans un lien n'a pas été essayé sur un téléphone.

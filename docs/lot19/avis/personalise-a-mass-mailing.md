REFUSÉE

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

# personalise-a-mass-mailing — relevé

| # | Où | Affirmation | Statut | Test |
|---|---|---|---|---|
| 1 | N0 breaking_point | « Boulangerie Martin » dans la colonne prénom part sans avertissement, la case vide est retenue | démontrée | point de rupture : une raison sociale… |
| 2 | N0 breaking_point | colonne intervertie, accord au mauvais genre | non testable : conséquence de la substitution telle quelle | — |
| 3 | verdict | string.Template écrit « Bonjour , » sur une valeur vide | démontrée (Python) | test_le_gabarit_nu… |
| 4 | verdict | Mustache et Jinja rendent une variable absente comme un texte vide | lue dans leur documentation, non exécutée (paquets absents) | — |
| 5 | verdict, docstring | case vide, colonne absente, adresse multiple ou répétée, mal décodé, saut de ligne, HTML | démontrées | tests de n0 |
| 6 | N3 raison | mille destinataires, un seul texte une fois les valeurs retirées | démontrée | le verdict : un seul texte… |
| 7 | N1 à N3 | qualité d'un modèle | non testée : aucun modèle appelé, la fiche le dit | — |
| 8 | docstring | erreurs d'Excel, LibreOffice et Google Sheets en français et en anglais, « NaN », « (vide) », en capitales ou en minuscules | démontrée | les erreurs de tableur… |
| 9 | docstring | traces de mauvais décodage retenues, noms accentués intacts, « RenÈ » non vu | démontrée | un texte mal décodé… ; les noms bien décodés passent |
| 10 | docstring | valeur encodée dans un lien, « / » et « @ » gardés, morceau avec « ? » encodé aussi | démontrée | une valeur dans un lien est encodée |
| 11 | docstring | « ? » dans un nom : ligne retenue | démontrée | un nom avec un point d'interrogation… |
| 12 | docstring | liste fermée : « #ORD_1042 » est une valeur, avec ou sans repli ; une erreur en allemand (« #WERT! ») part telle quelle | démontrée | une référence qui commence par un dièse… |
| 13 | docstring | le « + » d'un numéro reste dans un lien tel: ou sms:, et est encodé partout ailleurs dans une adresse | démontrée | un numéro garde son plus… |

## Reprise après refus

Une centaine d'entrées comparées avant et après, Python et JavaScript : aucun écart entre langages.

| Entrée | Avant | Après |
|---|---|---|
| `#VALEUR!`, `#NOM?`, `#NOMBRE!`, `#NUL!`, `#NUM!`, `#N/D`, `Err:502` | prêt | retenu, no usable value |
| `#1`, `N°3`, `C#`, « Nan », « Vide » (témoins) | prêt | prêt |
| `LÅ“titia`, `CÅ“ur`, « Nicol » + `Ã` + espace insécable | prêt | retenu, wrongly decoded value |
| `IonuÈ›`, `Nguyá»…n`, `Ren√©`, `Ren├®` | prêt | retenu, wrongly decoded value |
| SÃO, Åsa, Ângela, CAFÉ®, «Été», McÉvoy, Đặng, 張偉 (témoins) | prêt | prêt |
| « Dupont & Fils » dans `href="…?nom={{prénom}}"` | `Dupont &amp; Fils` | `Dupont%20%26%20Fils` |
| lien entier `{{lien}}`, « recu/12 » en fin d'adresse (témoins) | intact | intact |
| `{{{prénom}}}` | « Bonjour {Zoé}, » | gabarit refusé |
| « Ren?e » en prénom ; `a..b@ex.fr` | prêt | retenu |

## Reprise après la seconde lecture

Tests écrits d'abord : les références de l'avis et le « + » d'un lien tel: échouaient dans les deux langages.
Ancienne et nouvelle version comparées sur 546 appels, Python contre JavaScript : aucun écart entre langages,
93 appels changent entre les deux versions, tous expliqués ici.

| Entrée | Avant | Après | Raison |
|---|---|---|---|
| `#CMD_2026_001`, `#ORD_1042`, `#NOEL2026!`, `#Merci!`, `#promo_été`, `#REFERENCE!`, `#REF_12` | retenu, ou repli | prêt | ce sont des valeurs |
| `#nomade?`, `#Jesuisla ?` en ville | retenu | prêt | idem ; en prénom, retenu pour son « ? » |
| `#FMT`, `Loading...` | prêt | retenu | écrits par LibreOffice et Google Sheets |
| `#BLOQUÃ‰!` | retenu, no usable value | retenu, wrongly decoded value, même avec un repli | l'erreur mal décodée n'est plus reconnue comme erreur |
| `#WERT!`, `#EXTERNE!`, `#REF!#REF!` | retenu | prêt | hors de la liste, voir les limites |
| « +33612345678 » dans `href="tel:{{t}}"` ou `sms:` | `%2B33612345678` | `+33612345678` | seul le « + » change |
| `#1042`, `#A-1042`, `#merci`, les erreurs de l'avis, « Dupont & Fils » et « + » dans un paramètre (témoins) | — | inchangés | — |

### D'où vient la liste

- Excel, français puis anglais : [TYPE.ERREUR](https://support.microsoft.com/fr-fr/office/type-erreur-type-erreur-fonction-10958677-7c8d-44f7-ae77-b9a9ee6eefaa),
  [ERROR.TYPE](https://support.microsoft.com/en-us/office/error-type-function-10958677-7c8d-44f7-ae77-b9a9ee6eefaa).
- `#PROPAGATION!`, `#CHAMP!`, `#BLOQUÉ!`, `#CONNEXION!`, `#OCCUPÉ!`, `#CALC!` : pages « Comment corriger une erreur »,
  `https://support.microsoft.com/fr-fr/excel/how-to-correct-a-spill-error`, et de même `field`, `blocked`, `connect`, `busy`, `calc`.
- `#INCONNU!`, `#PYTHON!`, `#TIMEOUT!`, `#EPARS!` : <https://support.microsoft.com/fr-fr/excel/python/troubleshoot-python-in-excel-errors>.
- `#EXTERNAL!` : <https://learn.microsoft.com/en-us/javascript/api/excel/excel.externalerrorcellvalue>.
- LibreOffice : [codes d'erreur](https://help.libreoffice.org/latest/fr/text/scalc/05/02140000.html) ; `#RÉF !`, `#ADDIN ?`, `#MACRO ?`,
  `#NOM !` et « Err : » avec une espace viennent de ses fichiers de traduction, <https://github.com/LibreOffice/translations> (`source/fr/sc` et `source/fr/formula`).
- Google Sheets : [ErrorType](https://developers.google.com/workspace/sheets/api/reference/rest/v4/spreadsheets/other).
- `#ERREUR!` est la seule entrée **sans source officielle trouvée** : des guides tiers en français la montrent dans Google Sheets, et
  aucune valeur normale ne s'écrit ainsi.
- Casse ignorée : une colonne passée en minuscules garde ses erreurs. En contrepartie `#Python!` ou `#Champ!`, seuls dans la
  case, sont retenus. Une ligne retenue à tort se voit ; une erreur envoyée, non.
- Lien tel: : [RFC 3966](https://www.rfc-editor.org/rfc/rfc3966.txt), le « + » n'est pas encodé ; `sms:` reprend la même forme de numéro
  (RFC 5724). La norme refuse aussi les espaces : « +33 6 12 » donne `+33%206%2012`, espaces
  encodées comme avant cette reprise. Non essayé sur un téléphone.

## Dix entrées ordinaires

CSV à « ; », BOM et fins de ligne CRLF, gabarit « {{prénom}}, votre reçu » / « Votre reçu de {{montant}} à {{ville}} ».

| Entrée (prénom) | Sortie |
|---|---|
| Camille | prêt |
| JEAN | prêt, signalé « all capitals or all lower case: prénom » |
| Sofía (adresse avec blancs et capitales) | prêt |
| Li | prêt |
| Boulangerie Martin | prêt, « Bonjour Boulangerie Martin, » (point de rupture) |
| M. Paul | prêt, « Bonjour M. Paul, » (même famille) |
| Marie et Luc, deux adresses dans la case | retenu, not a single email address |
| InÃ¨s | retenu, wrongly decoded value |
| - | retenu, no usable value |
| ligne « ;;;;; » | retenu, empty row |

## Non testable, et pourquoi

Aucun envoi réel. Mustache, Jinja et le publipostage d'un outil de courriel n'ont pas été exécutés.

## Infirmé, et ce que le code fait réellement

Rien.

## Défauts de production

Aucun connu. Limites : une seule raison par ligne (la première) ; un champ dans un script, un style,
un attribut d'événement ou sans guillemets n'est pas protégé ; une langue autre que le français et l'anglais
peut écrire une erreur de tableur que le code ne voit pas (`#NV`, `#WERT!` en allemand), comme `#EXTERNE!`, dont aucune source n'a été trouvée ; un nom lu dans un mauvais
codage sans symbole étrange (« RenÈ ») passe ; les minuscules et capitales ne sont
signalées que sur les colonnes déclarées dans `names` ; deux personnes partageant une adresse sont
retenues toutes deux.

Latence mesurée sur cette machine, chargée par d'autres travaux : un message court, et un corps d'environ
cinquante mille caractères, tous deux sous la milliseconde dans les deux langages. Une seule valeur de cinquante
mille caractères : 1 à 3 ms en Python, 4 à 5 ms en JavaScript. Après la seconde reprise, un corps de même taille avec
75 liens tel: reste vers 0,1 ms par message dans les deux langages, comme avant. Longueur : 75 et 75 lignes.

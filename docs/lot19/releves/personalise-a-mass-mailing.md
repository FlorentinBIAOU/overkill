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
| 8 | docstring | erreurs de tableur en français et en anglais, « NaN », « (vide) » | démontrée | les erreurs de tableur… |
| 9 | docstring | traces de mauvais décodage retenues, noms accentués intacts, « RenÈ » non vu | démontrée | un texte mal décodé… ; les noms bien décodés passent |
| 10 | docstring | valeur encodée dans un lien, « / » et « @ » gardés, morceau avec « ? » encodé aussi | démontrée | une valeur dans un lien est encodée |
| 11 | docstring | « ? » dans un nom : ligne retenue | démontrée | un nom avec un point d'interrogation… |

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
peut écrire une erreur de tableur que le code ne voit pas (`#NV` en allemand) ; un nom lu dans un mauvais
codage sans symbole étrange (« RenÈ ») passe ; les minuscules et capitales ne sont
signalées que sur les colonnes déclarées dans `names` ; deux personnes partageant une adresse sont
retenues toutes deux.

Latence mesurée sur cette machine, chargée par d'autres travaux : un message court, et un corps d'environ
cinquante mille caractères, tous deux sous la milliseconde dans les deux langages. Une seule valeur de cinquante
mille caractères : 1 à 3 ms en Python, 4 à 5 ms en JavaScript. Longueur : 75 et 75 lignes.

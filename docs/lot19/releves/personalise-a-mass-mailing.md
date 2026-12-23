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
un attribut d'événement ou sans guillemets n'est pas protégé ; les minuscules et capitales ne sont
signalées que sur les colonnes déclarées dans `names` ; deux personnes partageant une adresse sont
retenues toutes deux.

Latence mesurée sur cette machine, un message : court, et corps d'environ cinquante mille caractères,
tous deux sous la milliseconde en Python comme en JavaScript.

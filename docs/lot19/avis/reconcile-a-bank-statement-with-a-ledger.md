ACCEPTÉE

Verdict de la seconde lecture, en fin de page. La première lecture, ci-dessous, concluait : REFUSÉE.

Première lecture, 23 décembre 2026. Opérations et écritures inventées. Python et JavaScript rendent la même chose sur toutes mes entrées. Les calculs sont justes ; ce sont deux statuts qui disent au lecteur autre chose que ce que le code a constaté.

## Motif 1 : `ambiguous` avec une seule réponse, et de bonnes paires déclassées

Toutes les lignes au 2026-11-10, sans référence citée :

| Entrée | Obtenu | Attendu |
|---|---|---|
| relevé B1 `300,00` « VIR MARTIN », B2 `500,00` « VIR INCONNU » ; journal E1 `300.00`, E2 `200.00` | B1 `ambiguous [["E1"]]`, B2 `ambiguous [["E1","E2"]]` | B1 apparié à E1, ou un statut qui dise que B2 réclame aussi E1 |
| deux fois la même opération `300,00` citant `F-2026-0001`, une écriture | deux fois `ambiguous [["E1"]]` | signalé, avec la vraie raison |

La docstring définit `ambiguous` : « several answers fit: they are listed » / « plusieurs réponses conviennent : elles sont listées ». Ici une seule est listée. La vraie raison, une autre opération qui réclame la même écriture, n’est écrite ni dans la sortie, ni sous ce statut, ni sur la page (R14).

Ce n’est pas rare. Vingt mois fabriqués de soixante opérations, montants ronds tous différents de 10 à 3 000, une écriture sur dix manquante : **259 des 1 078 bonnes paires** sortent `ambiguous` avec leur seule écriture juste. Il suffit qu’une opération sans écriture tombe, par hasard, sur la somme de deux à quatre autres. Aucune paire fausse n’est rendue, mais le lecteur doit relire à la main une paire exacte et unique sans savoir pourquoi. Correction possible : ne pas laisser un groupe seulement proposé déclasser un montant exact, ou dire la règle et nommer l’opération rivale.

## Motif 2 : un virement net d’un avoir ou d’une commission est dit « cherché, pas trouvé »

| Entrée | Obtenu | Attendu |
|---|---|---|
| relevé `900,00` « VIR DUPONT » ; journal `1000.00` (F-1001) et `-100.00` (AV-1001) | `unmatched` | groupe proposé, ou limite dite |
| le même, libellé « VIR DUPONT F-1001 AV-1001 » | `review` | idem |
| relevé `175,80` « REMISE CB » ; journal `100.00`, `50.00`, `30.00`, `-4.20` | `unmatched` | idem |

Les écritures sont là et la somme est exacte. Le code écarte d’avance les écritures de signe contraire et celles qui dépassent le montant, puis rend `unmatched`, défini « looked for, not found » / « cherché, pas trouvé ». Ce groupe n’a pas été cherché. La liste « What this does not do » parle de frais bancaires, pas de ce cas, où la commission est bien saisie. L’avoir déduit et la remise de carte nette de commission sont des virements groupés ordinaires (R1, R2). Une ligne dans la docstring des deux langues suffit si le code ne change pas.

## Exécuté

- `node scripts/test-snippets.mjs` : vert. Contrôles de contenu : rien pour cette fiche. Essai rejoué, trois cas en deux langues : conforme.
- Dix-sept petits jeux : avoir, commission, paiement à trente jours, doublons des deux côtés, facture saisie deux fois, trois factures citées, références `0001/0002`, montants en francs CFA, formats refusés, centimes.
- Centimes : `0,30` = `0.10` + `0.20` ; `19,99` n’est pas apparié à `19.98`. `1.250.000`, `25 000 FCFA`, `120,00 €`, `(120.00)` et `10/11/2026` sont listés dans `rejected`, jamais devinés.
- `\r\n` : toléré sur montant, libellé et référence ; une date finie par `\r` est rejetée et listée.
- Point de rupture et témoin : ils tiennent. Deux opérations de 49,00 face à deux écritures : jamais tranchées.
- Latence, 5 000 lignes par côté : 1 288 ms en Python, 367 ms en JavaScript. La classe « ~1 s » tient.
- Sources ouvertes : ERPNext, tieout et smart_importer disent ce que la fiche leur fait dire.

## Remarques

- `escalate_when` attribue les lignes non cherchées à « plus de 30 écritures dans la fenêtre ». Le plafond de 2 000 000 de groupes en est une autre cause : 90 opérations face à 30 écritures en laissent 28 `not_searched`. La docstring le dit, la page non.
- Une facture réglée trente jours après sa date, référence citée, sort `review` : juste, mais la fenêtre par défaut de cinq jours n’est écrite ni sur la page ni dans la docstring.
- Verdict : « prouvé par une référence » est plus fort que « what a reference backs ». L’anglais est plus exact.

## Seconde lecture

ACCEPTÉE. 23 décembre 2026, limitée aux deux motifs et à leurs effets. Les deux sont levés.

- **Statut `ambiguous` (1) :** « VIR MARTIN » sort `matched_by_amount [["E1"]]` avec `rivals` B2 ; « VIR INCONNU » sort `contested` avec `rivals` B1. L’opération importée deux fois sort deux fois `contested`, chacune nommant l’autre. Sur les vingt mois du premier avis, les 1 078 bonnes paires sont appariées, dont 259 avec leurs rivales listées ; aucune paire fausse, aucun `ambiguous` à une seule réponse, aucun `contested` sans rivale.
- **Avoir et commission (2) :** le code ne change pas, la limite est annoncée. La docstring donne l’exemple 1000.00 et -100.00 payés 900.00, et dit `unmatched`, ou `review` quand le libellé les cite : c’est ce que j’obtiens. Le nom du niveau dit « de même signe » et le verdict le répète, dans les deux langues. La définition d’`unmatched` ne promet plus que ce qui est cherché.
- **Voisins :** trois opérations pour une écriture, deux groupes qui partagent une écriture, deux groupes identiques, référence contre groupe, trente rivales (vingt listées, comme annoncé), `\r\n` : statuts conformes à la docstring.
- **Parité :** sorties identiques sur les quarante-deux jeux, `rivals` et leur ordre compris.
- **Latence, 5 000 lignes par côté :** 823 ms en Python et 244 ms en JavaScript sur des montants variés. La classe « ~1 s » tient. Avec 5 000 montants tous égaux : 5,3 s et 2,5 s, cas extrême.
- **Zone d’essai :** la colonne « Disputée par » / « Rivals » et le nouveau cas rendent les sorties du code.
- **Remarques du premier avis :** plafond de groupes, fenêtre de cinq jours et « prouvé » sont corrigés. Le français et l’anglais concordent sur les phrases touchées.

Exécuté : tests de la fiche, verts ; longueur de `n0.py`, 75 lignes.

Remarque, sans gravité : la définition de `matched_by_amount` ne dit pas qu’une seconde opération du même montant la fait passer à `contested` ; le paragraphe suivant le dit.

## Relecture de l'accélération, 25 décembre 2026

ACCEPTÉE. Relu : le commit 4450fed seulement, ancienne version contre nouvelle.

- Ancien contre nouveau, dans les deux langages : 6 012 rapprochements à graine fixe (opérations répétées, mêmes montants avec et sans référence citée, références doubles, devises, signes, zéro, identifiants en double, fenêtres de 0, 1, 5 et 30 jours). Statuts, propositions, rivales, écritures ouvertes, rejets et ordre identiques.
- Python contre JavaScript : aucun écart.
- Clé de la mémoire : jour, montant, devise et références citées, soit tout ce dont dépend la recherche exacte. En JavaScript, des références citées dans un autre ordre font seulement recommencer la recherche.
- Budget : seules les réponses exactes, qui ne coûtent rien, sont gardées. Les groupes sont recherchés et décomptés à chaque fois, comme avant. Essayé autour de l'épuisement, avec 61, 62, 63, 70, 90, 120 et 200 opérations : mêmes « not_searched », aux mêmes places.
- Partage : chaque opération reçoit ses propres listes. Résultat modifié puis fonction relancée : même réponse, entrées intactes.
- Gain : 2 000 opérations contre 2 000 écritures identiques, 2,16 puis 0,43 s en Python, 0,86 puis 0,31 s en JavaScript ; suites, 18,3 puis 4,7 s et 7,0 puis 3,6 s.
- Tests non modifiés : 47 en Python, 23 en JavaScript. Docstring et classe « ~1 s » toujours vraies.
- Longueur : 75 lignes utiles dans les deux langages.
- `node scripts/test-snippets.mjs` sur la fiche : vert. `check-raisons`, `check-chiffres-tenus`, `check-longueur-rupture` : verts.

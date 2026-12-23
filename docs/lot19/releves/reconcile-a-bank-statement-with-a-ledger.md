# reconcile-a-bank-statement-with-a-ledger — relevé

| # | Où | Affirmation (citée) | Statut | Test |
|---|---|---|---|---|
| 1 | N0 breaking_point | virement « DUPONT F-2026-0041 » apparié à F-2026-0042 ; témoin | démontrée | point_de_rupture_le_montant_ne_dit_pas_qui_a_paye |
| 2 | N1 unavailable_reason | deux lignes de 49,00 indiscernables | démontrée | deux_lignes_identiques_ne_sont_jamais_tranchees |
| 3 | docstring | montants exacts, formes lues et refusées | démontrée | montants_exacts, production_aucun_flottant |
| 4 | docstring | chaque statut ; une référence citée réserve son écriture | démontrée | dix_lignes, reference, reserve_son_ecriture |
| 4b | docstring | `contested` et `rivals` ; un montant exact passe avant un groupe, jamais avant un autre montant égal | démontrée | groupe_dont_une_ecriture_sert_ailleurs, la_meme_reference_citee_deux_fois, deux_lignes_identiques, production_volume (vingt rivales au plus) |
| 4c | docstring, verdict | un virement net d'un avoir ou d'une commission n'est pas cherché | démontrée | limite_un_virement_net |
| 4d | docstring | une facture payée à 30 jours sort de la fenêtre | démontrée | limite_une_facture_payee_a_trente_jours |
| 5 | docstring | fenêtre de 5 jours, groupes de 2 à 4, 30 écritures, budget de 2 000 000 essais | démontrée | tests « limite » et « groupes » |
| 5b | docstring | doublons, fins de ligne Windows, fenêtre à cheval sur deux mois | démontrée | production_doublons, production_fins_de_ligne_windows, limite_fenetre |
| 6 | docstring | groupes non essayés si un montant seul colle ; acomptes non cherchés | démontrée | groupes_de_deux_a_quatre |
| 7 | N1 à N3 | ce qu'un modèle choisirait ou rédigerait | non testable : aucun modèle n'est exécuté | — |

## Dix entrées ordinaires

Lignes inventées (aucun vrai compte), jouées avant d'écrire la fiche. Sorties identiques en Python et en JavaScript.
Journal : E1 1200.00 (réf. F-2026-0142), E2 -89.90, E3 540.00, E4 260.00, E5 520.00, E6 -1450.00, E7 et E8 300.00, E9 65.00 (10/11), E10 1200.00.

| Ligne | Entrée | Sortie |
|---|---|---|
| B1 | 2026-11-03 `1 200,00` « VIR SEPA DUPONT SARL FACTURE F-2026-0142 » | matched_by_reference [["E1"]] |
| B2 | 2026-11-04 `-89,90` « PRLV SEPA ORANGE SA » | matched_by_amount [["E2"]] |
| B3 | 2026-11-05 `540.00` « VIR MARTIN » | matched_by_amount [["E3"]] |
| B4 | 2026-11-06 `-12,50` « FRAIS TENUE DE COMPTE » | unmatched |
| B5 | 2026-11-09 `780,00` « REMISE CHEQUES 4471 » | proposed [["E4","E5"]] |
| B6 | 2026-11-10 `-1.450,00` « VIR LOYER NOVEMBRE » | matched_by_amount [["E6"]] |
| B7 | 2026-11-12 `300,00` « VIR BOULANGERIE DU PARC » | ambiguous [["E7"],["E8"]] |
| B8 | 2026-11-30 `65,00` « CB 29/11 CAFE » | unmatched |
| B9 | 2026-11-17 `1188,00` « VIR DURAND » | unmatched |
| B10 | 2026-11-18 `12,500` « VIR » | listée dans rejected (montant à trois décimales) |

## Correction après le premier avis

**Motif 1.** Un groupe seulement possible ne déclasse plus un montant exact. Chaque opération porte
`rivals`, les autres opérations qui pourraient prendre une de ses écritures : la paire exacte reste
appariée et nomme sa rivale, le groupe sort `contested` et nomme la paire. Une seule réponse
disputée par un montant égal sort `contested`, plus jamais `ambiguous`.

Jeu refait d'après la description de l'avis (vingt mois de soixante opérations, montants ronds
différents, une écriture sur dix manquante ; graines 0 à 19, donc pas les mêmes tirages) : 1 073 bonnes paires.

| | Ancien code | Nouveau code |
|---|---|---|
| appariées à leur écriture | 848 | 1 073, dont 225 avec une rivale nommée |
| `ambiguous` avec leur seule écriture juste | 225 | 0 |
| opérations sans écriture appariées à tort | 0 | 0 |

Ces chiffres ne sont pas publiés. Reste possible : une opération dont l'écriture manque et dont le
montant tombe sur une écriture d'un vrai groupe. C'est le point de rupture de la fiche, et la rivale
est alors nommée.

**Motif 2.** Le code n'a pas changé, après essai d'une variante qui mêle les signes, sur vingt mois
d'entrées et de sorties mêlées. À 120 opérations par mois, les opérations non cherchées passent de 0 à
185 sur 2 400 ; à 60 opérations aux montants ronds, les `ambiguous` passent de 50 à 127 sur 1 200,
sans une bonne paire de plus. La limite est dite dans la docstring, le nom du
niveau et le verdict, et `unmatched` et `review` ne disent plus que ce qui a été cherché.

**Remarques de l'avis.** Le plafond de groupes essayés est nommé dans `escalate_when`, la fenêtre de
cinq jours dans la docstring, « prouvé » est retiré du verdict.

Vingt-deux petits jeux voisins, ancien et nouveau code : loyer, salaires égaux, abonnement, remise de
chèques, factures citées, frais, acomptes, francs CFA, devise absente, remboursement, chèque tardif,
doublon, référence et ligne libre, groupes, fenêtres décalées, zéro, montant refusé, `\r\n`,
prélèvements. Trois sorties changent, toutes pour une écriture disputée. Python et JavaScript
identiques, sur ces jeux et sur les vingt mois.

## Latence mesurée

Montants aléatoires, 28 jours, neuf opérations sur dix ayant leur écriture. Code final, mêmes sorties dans les deux langages sur les cinq jeux.

| Lignes par côté | Python | JavaScript | Non cherchées |
|---|---|---|---|
| 10 | 0,6 ms | 1,7 ms | 0 |
| 100 | 15 ms | 40 ms | 2 |
| 500 | 26 ms | 14 ms | 39 |
| 2 000 | 295 ms | 86 ms | 184 |
| 5 000 | 1 658 ms | 322 ms | 510 |

Classe annoncée : ~1 s, à cause de l'entrée longue en Python. Ces temps ne sont pas publiés.
Dès quelques centaines de lignes par mois, la recherche de groupes s'arrête souvent au plafond de 30. Le code le signale ligne par ligne.

## Réduction à 75 lignes

Les extraits comptaient 137 (Python) et 159 (JavaScript) lignes ; ils en comptent 75 chacun. Retirés : la raison en toutes lettres par opération et par ligne rejetée (le statut est défini dans la docstring), le plafond de 5 000 lignes, les réglages de taille de groupe et de budget, le diagnostic de signe inversé ou de date hors fenêtre. Une écriture citée par une référence est désormais réservée à l'opération qui la cite.

## Outils écartés

- Outil de rapprochement du logiciel comptable (ERPNext lu) : nommé en premier dans le verdict ; il suppose les deux listes dans le logiciel.
- tieout 0.1.0 (Apache-2.0, alpha, une version, Python seul) : annonce le même refus de deviner et une recherche de groupes bornée. Non installé, non exécuté.
- reconcile-mcp, ledger-recon-kit, remitmatch : vus sur PyPI, versions 0.0.x ou 0.1.x récentes, non exécutés.
- smart_importer 1.2 : prédit comptes et tiers, n'apparie pas deux listes d'après sa documentation.

## Non testable, et pourquoi

Le comportement d'un modèle sur des lignes identiques.

## Infirmé, et ce que le code fait réellement

Rien.

## Défauts de production

Aucun ouvert. Limites connues dans la docstring.

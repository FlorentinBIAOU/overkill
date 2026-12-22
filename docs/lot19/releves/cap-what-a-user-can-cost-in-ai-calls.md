# cap-what-a-user-can-cost-in-ai-calls — relevé du testeur

| # | Où | Affirmation | Statut | Test |
|---|---|---|---|---|
| 1 | N0 breaking_point | 10 réservés, 40 facturés : dix passent, total 400 | démontrée | point de rupture : une réservation trop basse laisse dépasser |
| 2 | N0 breaking_point | témoin à 40 : deux passent, 80 | démontrée | point de rupture : témoin, au pire cas deux passent |
| 3 | need, name | appels simultanés sous le plafond | démontrée | appels simultanés (20 fils, une connexion chacun) |
| 4 | scenario | lire puis écrire laisse tout passer | démontrée | scénario : lire puis écrire |
| 5 | docstring | arrondi unique après la somme | démontrée | le pire cas arrondit une fois |
| 6 | docstring | jamais de flottant | démontrée | un montant qui n'est pas un entier est refusé |
| 7 | docstring | une réservation non réglée reste retenue ; zéro la libère | démontrée | une réservation jamais réglée reste retenue |
| 8 | docstring | base en erreur : rien n'est réservé | démontrée | base verrouillée |
| 9 | chaînes rendues | les raisons de reserve et settle | démontrées | réserver puis régler ; facture au-dessus |
| 10 | verdict_rationale | comportement de LiteLLM | non testable : lu dans la documentation et la source, non exécuté | — |
| 11 | escalate_when | la mise à jour conditionnelle tient sur une base partagée | non testable : aucun serveur ; source PostgreSQL | — |

## Dix entrées ordinaires

Exécutées avec n0.py sur une base en mémoire, plafond 2000000.

| Entrée | Sortie |
|---|---|
| worst_case(1200, 1024, "150000", "600000") | 795 |
| worst_case(35, 4096, 3000000, 15000000) | 61545 |
| reserve u42:2026-12 c1 795 | autorisé, reste 1999205 |
| settle c1 312 | réglé |
| settle c1 312 (rejeu) | non réglé, déjà réglé |
| reserve c1 (nouvelle tentative) | refusé, identifiant déjà utilisé |
| reserve c2 0.0123 | ValueError |
| reserve c2 "12,500" | ValueError |
| reserve c3, plafond abaissé à 100 | refusé, reste -212 |
| reserve c4 sur u42:2027-01 | autorisé, reste 1999205 |

Ligne du point de rupture : rien ne sort faux sur ces entrées ; ce qui reste à la charge de
l'appelant est le montant réservé, que le code ne peut pas vérifier.

Latence : environ 0,04 ms par réservation sur un fichier local du dossier temporaire ; la
classe « ~10 ms » est retenue pour une base sur disque ou partagée, non mesurée.

## Non testable, et pourquoi

LiteLLM n'a pas été installé ni exécuté. Aucun serveur PostgreSQL ou Redis n'a été utilisé.

## Infirmé, et ce que le code fait réellement

Rien.

## Défauts de production

Aucun trouvé. Limites connues : deux unités différentes (centimes, millionièmes) ne se
détectent pas ; une réservation abandonnée reste retenue jusqu'au changement de clé.

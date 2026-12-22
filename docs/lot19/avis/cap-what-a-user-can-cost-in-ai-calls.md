ACCEPTÉE

## Exécuté

- `node scripts/test-snippets.mjs <id>` (vert), les contrôles du dépôt (rien sur cette fiche), la zone d’essai en français et en anglais, et mes entrées dans les deux langages.
- Quinze opérations à moi (réservations, règlements, rejeux, montant `"007"`, identifiant repris par un autre utilisateur, facture au-dessus de la réservation) : sorties identiques en Python et en JavaScript, soldes recomptés à la main.
- Huit processus lancés ensemble, quatre Python et quatre Node, sur le même fichier : 1600 demandes de 7 sous un plafond de 1000, 142 acceptées, soit le maximum exact. Un seul processus a pris les 142 : l’entrelacement réel a donc été faible, et la preuve de simultanéité reste celle des tests de la fiche, que j’ai rejoués.
- Chiffres publiés rejoués par les tests et par l’essai : 10 réservés pour 40 facturés donnent 400 ; à 40, deux passent et la dépense reste à 80.
- Sources ouvertes : SQLite, PostgreSQL, Redis, LiteLLM (documentation, licence, `budget_reservation.py`, version 1.114.2 sur PyPI). Les citations y sont ; le code rend bien « None » quand le modèle est absent de la table des coûts.

Le verdict découle des tests, et les deux langues disent la même chose.

## Remarques

- LiteLLM n’a pas été exécuté, ni par le rédacteur ni par moi : la fiche ne s’appuie que sur sa documentation et son code.

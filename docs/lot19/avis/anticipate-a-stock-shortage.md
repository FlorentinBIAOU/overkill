ACCEPTÉE

## Motifs

**1. Suivre la docstring pour un magasin fermé chaque week-end donne une fausse alerte (R2).** Elle dit d'ajouter `skip` à un jour de « fermeture ». Ces jours sortent de la moyenne, qui devient un rythme par jour ouvert, mais le code la multiplie par un délai et des échéances en jours du calendrier. Rien ne l'annonce.

Ventes 5, 5, 5, 5, 5, 0, 0 sur 56 jours depuis le 2026-10-01, stock 36, délai 7 jours, commande de 100 attendue dans 8 jours. Même sortie dans les deux langages.

| Jours fermés | Sortie obtenue |
|---|---|
| marqués `skip`, comme le dit la docstring | `short_before_delivery`, « stock runs out before an open order arrives, at the average rate », rythme 5, 7,2 jours de stock |
| laissés à zéro vente | `ok`, rythme 3,57, 10 jours de stock |

Attendu : `ok` dans les deux cas. Les huit jours à venir comptent six jours ouverts, soit 30 ventes pour 36 en stock. Avec un stock de 40, la couverture passe de même de 11,2 à 8 jours.

Correction possible : dire que `skip` vaut pour une fermeture exceptionnelle et qu'une fermeture hebdomadaire se laisse à zéro, dans `n0.py`, `n0.js` et `doc.fr.yaml`, avec un test ; ou corriger le calcul.

**2. Python et JavaScript divergent sur des ventes au poids.** Python additionne avec `fmean`, JavaScript avec une somme simple.

- Entrée : 0,7 kg vendu chaque jour pendant 56 jours, stock 7, délai 3.
- Python : `cover_days` 10. JavaScript : `cover_days` 9.9. Attendu : 10 dans les deux.
- Sur 4 000 séries tirées au hasard, 17 écarts, tous sur les 2 000 séries à décimales. Aucun sur les entiers. Les écarts examinés portent sur le dernier chiffre de `rate`.

## Vérifié sans grief

- Tests de la fiche : verts, Python et JavaScript, chiffres publiés compris (5,9 et 6,7 ; 95, 78 et 38 ; quatrième jour ; point de commande 21).
- 21 cas de mon choix : stock nul, négatif ou absent, rayon vide récent, historique court, délai unique ou variable, commande lointaine, date suivie de \r\n. Statuts corrects hors motif 1.
- N1 fermé alors qu'il fait mieux sur une montée : les deux résultats sont publiés et la fiche dit de garder la droite pour ces articles. Le verdict N0 en découle.
- Latence : moins de 0,1 ms avec 1 800 jours d'historique.
- King (1,65 ; indépendance ; normalité), Odoo, ERPNext, stockpyl 1.0.2 (MIT) et Chronos-3 (apache-2.0, quantiles) : sources relues, conformes. Français et anglais concordent. Zone d'essai exécutée dans les deux langues.

## Remarques, sans refus

- Un historique arrêté en 2020 répond `ok` : le code ne sait pas quel jour on est. La docstring demande un historique jusqu'à hier, sans dire que ce n'est pas contrôlé.
- Un seul soir à stock négatif, ou un jour à ventes nettes négatives (retour), rend `bad_data` pour tout l'article, avec une raison qui n'indique pas la ligne.
- « il tenait quatorze » : le code rend 13,3 jours, le rayon se vide au cours du quatorzième.

## Seconde lecture

ACCEPTÉE

Lu à `43e091e`. Code d'avant et d'après comparés sur 24 cas choisis et 6 000 séries tirées au hasard, de zéro à deux décimales, avec ou sans jour fermé.

- Motif 1 levé : magasin fermé le week-end, jours marqués `skip`, stock 36, commande dans 8 jours : `ok`, 3,57 par jour, 10 jours. Avec un stock de 40 : 11,2 jours. Sur 500 séries, marquer les jours fermés ou les laisser à zéro donne la même sortie, au nombre de jours utilisables près.
- Voisins justes : fermeture le lundi, jour férié en plus du week-end, rayon vide pendant la fermeture, vacances de deux ou trois semaines, promotion marquée chaque samedi, historique de 28 ou 42 jours.
- Motif 2 levé : aucun écart entre Python et JavaScript sur les 6 000 séries ; 0,7 kg par jour donne 10 jours dans les deux.
- Commerce ouvert tous les jours, 3 000 séries : rythme, point de commande et jours de stock identiques, sauf deux derniers chiffres désormais mieux arrondis. Huit statuts changent entre `ok` et `short_before_delivery`, quatre dans chaque sens, parce que l'attente d'une commande s'additionne avec les ventes de chaque jour de la semaine ; la docstring le dit. À ventes constantes, rien ne change.
- Un stock de 29 face à trente ventes à venir est maintenant signalé ; un stock de 30 reste `ok`.
- « le quatorzième jour » est juste (40 / 3 = 13,3). `bad_line` donne le bon rang. Français et anglais concordent, docstrings et `doc.fr.yaml` compris. Tests verts, latence toujours sous la milliseconde.

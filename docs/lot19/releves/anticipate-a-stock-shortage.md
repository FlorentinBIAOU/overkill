# anticipate-a-stock-shortage — relevé

Toutes les données sont inventées. Aucun modèle n'a été appelé, aucun sous-agent lancé.

| # | Où | Affirmation | Statut | Test |
|---|---|---|---|---|
| 1 | N0 breaking_point | hausse absente du passé : « ok », vide le quatrième jour, contre quatorze | démontrée (le vidage est un calcul stock / demande) | point de rupture : la demande monte demain |
| 2 | N1 unavailable_reason | droite de tendance : 6,7 contre 5,9 ; 95 vendus, 78 contre 38 | démontrée | une droite de tendance fait moins bien sans tendance |
| 3 | N0 docstring | rayon vide ignoré, jour « skip », grosse vente, délai variable, commandes en route | démontrée | tests de même nom |
| 4 | chaînes rendues | chaque `reason` | démontrée | cités mot pour mot |
| 5 | N2 unavailable_reason | Chronos-3 rend des quantiles, licence Apache | lu sur la fiche du modèle, non exécuté | — |
| 6 | N0 docstring | z = 1,65 vise environ 95 % des cycles | source King, non testable ici | — |
| 7 | N0 production | texte encodé : seule la date est du texte (marque d'ordre des octets, chiffres pleine chasse refusés) ; pas de fin de ligne à lire | démontrée | production : une ligne illisible |
| 8 | parité | 100 séries, mêmes statuts et même somme des points de commande | démontrée | parité |

## Dix entrées ordinaires

Ventes sur 56 jours à partir du 2026-10-01 (nom, stock, délais, sortie).

```
pain regulier 20 [3,3,4] {"status":"order_now","reason":"stock and open orders are at or below the reorder point","usable_days":56,"rate":4.14,"reorder_point":22,"cover_days":4.8,"late_orders":0}
vis par boite, lent 6 [10,12] {"status":"order_now","reason":"stock and open orders are at or below the reorder point","usable_days":56,"rate":0.27,"reorder_point":7,"cover_days":22.4,"late_orders":0}
grosse commande pro isolee 60 [5,5] {"status":"order_now","reason":"stock and open orders are at or below the reorder point","usable_days":56,"rate":4.25,"reorder_point":80,"cover_days":14.1,"late_orders":0}
nouveau produit 10 jours 30 [5] {"status":"not_enough_data","reason":"fewer than 28 usable days of sales","usable_days":10,"rate":null,"reorder_point":null,"cover_days":null,"late_orders":0}
rupture 10 jours 40 [6] {"status":"ok","reason":"above the reorder point at the average rate","usable_days":46,"rate":5,"reorder_point":30,"cover_days":8,"late_orders":0}
stock fantome 12 jours 8 [6] {"status":"check_shelf","reason":"no sale lately on an item that usually sells: count the shelf","usable_days":56,"rate":null,"reorder_point":null,"cover_days":null,"late_orders":0}
commande en route trop tard 12 [6] {"status":"short_before_delivery","reason":"stock runs out before an open order arrives, at the average rate","usable_days":56,"rate":5,"reorder_point":30,"cover_days":2.4,"late_orders":0}
saison qui monte 90 [7] {"status":"ok","reason":"above the reorder point at the average rate","usable_days":56,"rate":5.36,"reorder_point":52,"cover_days":16.8,"late_orders":0}
promo non marquee 60 [7] {"status":"ok","reason":"above the reorder point at the average rate","usable_days":56,"rate":4.5,"reorder_point":49,"cover_days":13.3,"late_orders":0}
export sans les jours sans vente 30 [5] {"status":"bad_data","reason":"a day is missing from the history or out of order","usable_days":0,"rate":null,"reorder_point":null,"cover_days":null,"late_orders":0}
```

« saison qui monte » et « promo non marquée » répondent « ok » : c'est le point de rupture.
La grosse commande isolée gonfle le point de commande (80) : dit dans la docstring.

## Latence

Mesurée sur ce poste, 56 et 5 600 jours d'historique, deux délais : moins de 0,1 ms par appel dans les deux langages (seuls les 56 derniers jours sont lus).

## Non testable, et pourquoi

Le taux de service réel : il dépend des ventes du lecteur. Chronos et les logiciels cités : non exécutés.

## Infirmé, et ce que le code fait réellement

La droite de tendance fait mieux que la moyenne sur la montée : publié tel quel dans la raison de N1.

## Défauts de production

Aucun resté ouvert. Limites : un stock enregistré faux est cru ; les ruptures en cours de journée sous-estiment la demande.

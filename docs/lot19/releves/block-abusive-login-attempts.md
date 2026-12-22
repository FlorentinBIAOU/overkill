# block-abusive-login-attempts — relevé

| # | Où | Affirmation | Statut | Test |
|---|---|---|---|---|
| 1 | N0 breaking_point | 1 000 comptes, 1 000 adresses, un essai chacun : 1 000 passent | démontrée | point de rupture : mille comptes depuis mille adresses |
| 2 | N0 breaking_point | témoin : une seule adresse, 20 passent | démontrée | point de rupture : témoin |
| 3 | scenario, docstring | un tiers ne bloque pas le compte depuis une autre adresse | démontrée ; la règle naïve est écrite dans le test | un tiers ne bloque pas ; verdict : un verrou par compte |
| 4 | scenario, verdict | sans compteur par compte, un essai réparti passe entier | démontrée sur les compteurs de l'extrait | verdict : sans compteur par compte |
| 5 | docstring | 5 par couple, 20 comptes par adresse, 10 par compte, fenêtre de 15 minutes | démontrée | un compte depuis une adresse ; vingt comptes ; au-delà de dix |
| 6 | docstring | des requêtes simultanées ne lisent pas le même compte | démontrée | requêtes simultanées : cinq passent |
| 7 | docstring | 10 essais par fenêtre et par compte quand ils sont répartis | démontrée (960 sur une journée) | réparti sur une journée |
| 8 | docstring | appareil connu hors des compteurs d'adresse et de compte, mais limité | démontrée | un appareil connu passe |
| 9 | docstring | un voisin de la même adresse peut bloquer le couple | démontrée | un voisin de la même adresse |
| 10 | docstring | IPv6 par /64 ; IPv4 mappée lue comme IPv4 ; port retiré | démontrée | les écritures d'une adresse |
| 11 | chaînes rendues | les six motifs | démontrées | cas nominal, couple, adresse, compte, illisible, vide |
| 12 | N1 unavailable_reason | un essai réparti rend le même résultat qu'une faute de frappe | démontrée pour les compteurs ; aucun classifieur entraîné | un essai réparti est identique |
| 13 | verdict | ce que comptent rate-limiter-flexible (recette) et django-axes (défaut) | non testable : lu à la source, non installé | — |

## Dix entrées ordinaires

Entrées écrites d'après des saisies courantes (aucun journal réel de connexion n'a été utilisé) ;
exécutées avec n0.py, un essai toutes les cinq secondes.

| # | Entrée | Sortie |
|---|---|---|
| 1 | une saisie bonne | admise |
| 2 | deux fautes puis le bon mot de passe | 3 admises |
| 3 | six fautes | 5 admises, 1 bloquée (couple), attente 875 s |
| 4 | « Marie@Exemple.fr » avec espace finale, puis en minuscules | même compteur : 5 admises, 1 bloquée |
| 5 | bureau : 30 personnes, une faute puis bon, une seule adresse | 60 admises |
| 6 | IPv6 qui change dans le même /64 | 5 admises, 2 bloquées |
| 7 | 29 adresses IPv4 écrites `::ffff:` | 29 admises : comptées chacune pour elle |
| 8 | `203.0.113.4:5512` | port retiré : 5 admises, 1 bloquée. Avant correction, l'adresse était illisible |
| 9 | liste `203.0.113.4, 10.0.0.1` | admise, « address not read, account count only » |
| 10 | 30 essais d'un tiers depuis 6 adresses, puis la titulaire depuis une adresse neuve | 10 admises, puis vérification demandée, à elle aussi |

Ce qui en découle : l'entrée 10 est le prix du compteur par compte, et la raison pour laquelle
la réponse est une vérification et non un blocage. Le point de rupture est l'essai réparti sur les
comptes et les adresses à la fois, que les trois compteurs ne voient pas.

## Non testable, et pourquoi

La force de la vérification demandée et la signature du cookie d'appareil sont chez l'appelant.
rate-limiter-flexible et django-axes n'ont pas été installés.

## Infirmé, et ce que le code fait réellement

Rien.

## Défauts de production

Aucun ouvert. Les compteurs sont en mémoire d'un seul processus (dit dans la docstring).

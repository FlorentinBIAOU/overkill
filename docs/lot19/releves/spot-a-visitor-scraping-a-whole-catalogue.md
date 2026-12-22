# spot-a-visitor-scraping-a-whole-catalogue — relevé du testeur

| # | Où | Affirmation | Statut | Test |
|---|---|---|---|---|
| 1 | N0 breaking_point | 1 000 pages, 40 adresses, 25 chacune : aucune signalée | démontrée | point de rupture : le même relevé réparti sur quarante adresses |
| 2 | N0 breaking_point | témoin : une seule adresse, signalée | démontrée | point de rupture : témoin |
| 3 | verdict | un relevé à une page par seconde ne déclenche pas le seau de 40 qui perd 2 par seconde | démontrée sur un modèle du seau écrit dans le test | verdict : un seuil de vitesse manque l'aspirateur lent ; témoin à dix pages par seconde |
| 4 | scenario | un bureau peut dépasser une limite de vitesse par minute | non testable : dépend de la limite choisie ; la phrase dit « peut » | — |
| 5 | docstring | un bureau revient en général aux mêmes pages | démontrée sur un tirage inégal, et vue sur deux relais réels | un bureau ouvre la moitié du catalogue sans être signalé |
| 6 | docstring | une semaine attrape ce qu'un jour manque | démontrée | une semaine attrape ce qu'un jour manque |
| 7 | docstring | `known` par adresse, pas par nom | démontrée | un robot voulu est reconnu par son adresse |
| 8 | docstring | adresses écrites autrement : `outside`, personne signalé | démontrée | des adresses écrites autrement se voient dans outside |
| 9 | docstring | un acheteur méthodique est signalé | démontrée | un acheteur méthodique est signalé lui aussi |
| 10 | docstring | listes, ou arrêt avant la moitié sans ordre : non vus | démontrée | un aspirateur de listes ; moins de la moitié dans le désordre |
| 11 | chaînes rendues | les six raisons | démontrées | cas nominal, bureau, ordre, désordre, robot voulu |
| 12 | N1 unavailable_reason | chaque ligne montre 25 pages | démontrée pour les comptes ; aucun classifieur entraîné | point de rupture |
| 13 | docstring | petit catalogue : signalé dès les neuf dixièmes, jamais sous 10 pages | démontrée | un petit catalogue entièrement aspiré ; limites d'un petit catalogue |
| 14 | docstring | un client qui regarde toute une petite boutique est signalé | démontrée | un bureau et un client sur un petit catalogue |
| 15 | docstring | des pages rouvertes souvent font lire un aspirateur comme un bureau | démontrée | un aspirateur qui rouvre souvent les mêmes pages |

## Dix entrées ordinaires

Journal public du site de la NASA, août 1995 (https://ita.ee.lbl.gov/html/contrib/NASA-HTTP.html),
début du fichier jusqu'au 23 août : 1 099 529 lignes, 302 550 vues de pages. Catalogue : les
655 adresses de pages vues sous `/shuttle/missions/`, triées (reconstitué du journal, faute de
plan de site). 6 signalés sur 28 343 visiteurs. Exécuté avec n0.py, réglages par défaut.
Les noms d'hôtes sont retirés : la notice du journal demande de s'en tenir aux tendances
générales du trafic.

| Visiteur | Pages | Vues | Couverture | Concentration | Ordre | Signalé |
|---|---|---|---|---|---|---|
| visiteur A (passerelle d'entreprise) | 174 | 194 | 26 | 19 | 57 | oui, ordre |
| visiteur B | 170 | 209 | 25 | 22 | 54 | oui, ordre |
| visiteur C | 163 | 203 | 24 | 25 | 61 | oui, ordre |
| visiteur D | 129 | 131 | 19 | 11 | 77 | oui, ordre |
| visiteur E | 104 | 105 | 15 | 11 | 78 | oui, ordre |
| visiteur F | 54 | 66 | 8 | 21 | 63 | oui, ordre |
| visiteur G (relais partagé) | 150 | 406 | 22 | 32 | 17 | non, concentré |
| visiteur H (relais partagé) | 95 | 271 | 14 | 47 | 9 | non, concentré |
| visiteur I | 130 | 130 | 19 | 10 | 1 | non, ni moitié ni ordre |
| visiteur J | 116 | 126 | 17 | 17 | 1 | non, ni moitié ni ordre |
| visiteur K | 112 | 233 | 17 | 16 | 32 | non, ni moitié ni ordre |

Ce qui en découle :
- les deux relais partagés sont écartés, comme annoncé ;
- les signalés avancent de mission en mission, avec un écart médian de 8 à 37 secondes, un
  rythme de personne. Rien ne dit si ce sont des robots, et l'un porte un nom de passerelle.
  D'où « un regard, pas un blocage », et la phrase dans les sources ;
- le visiteur I, au profil de robot (chaque page une fois, écart médian de 264 secondes), s'arrête à
  19 % sans suivre l'ordre et n'est pas signalé. La docstring le dit.

Latence : 0,19 s pour ces 302 550 vues, classe « ~100 ms » retenue pour un journal entier.

Séparation du bureau, hors tests : 60 réglages simulés (popularité, taille de catalogue, nombre
de vues), 50 tirages chacun. Un seul réglage donne des signalements, 6 sur 50 : 100 vues presque
égales entre elles sur un catalogue de 100 pages.

## Non testable, et pourquoi

CrowdSec n'a pas été installé : son seuil est modélisé d'après le scénario publié. La
vérification d'un robot de recherche demande le réseau et reste à la charge de l'appelant.

## Infirmé, et ce que le code fait réellement

Corrigé après la relecture B : sous 50 produits, un catalogue ouvert en entier sortait
« too few different pages to tell ». Rejoué à 10, 12, 30, 40, 49 et 50 produits, dans l'ordre
et dans le désordre : signalé à chaque fois, dans les deux langages. Le journal de la NASA n'a
pas été rejoué : la règle ajoutée ne joue que si moins de 50 pages font neuf dixièmes du
catalogue, ce qu'un catalogue de 655 pages ne permet pas.

Reste visible seulement dans la raison rendue : entre la moitié et les neuf dixièmes d'un
petit catalogue (35 pages sur 40), le visiteur n'est pas signalé.

## Défauts de production

Aucun trouvé. Limites : une page dont l'adresse est encodée autrement que dans le catalogue
(accents, casse) compte dans `outside` ; un aspirateur caché derrière l'adresse d'un bureau
très actif peut être écarté comme lui.

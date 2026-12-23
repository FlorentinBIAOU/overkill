# write-alt-text-for-images — relevé du testeur

Aucun modèle n'a été appelé, et aucun sous-agent n'a joué ce rôle. N3 est testé sur un double.

| # | Où | Affirmation | Statut | Test |
|---|---|---|---|---|
| 1 | N0 breaking_point | un tableau à texte vide ressort comme un filet ; sans alt, il est signalé | démontrée | point de rupture : un tableau déclaré vide… |
| 2 | N0 breaking_point | la description d'une autre image ressort « unchecked » | démontrée | un texte faux ressort non vérifié |
| 3 | N0 docstring, N1 | le même fichier à trois places appelle trois réponses | démontrée | le même fichier à trois places… |
| 4 | verdict | sur dix images, N0 n'écrit qu'un texte | démontrée | dix images, un seul texte écrit |
| 5 | N0 docstring | nom de fichier, mot seul, légende répétée | démontrée | les textes que personne n'a écrits |
| 6 | N0 docstring | « caché » lu sur l'image et son lien ; « title » ne nomme pas | démontrée | ce que le balisage cache… ; ce qui nomme un lien |
| 7 | N0 docstring | SVG, boutons-images et fonds comptés | démontrée | ce qui n'est pas trié est compté |
| 8 | N3 breaking_point | aplat bleu décrit rouge : aucun signalement ; témoin « Norvane » | démontrée (réponse simulée) | point de rupture : un aplat bleu… |
| 9 | verdict (R4) | les deux niveaux sur les deux points de rupture | démontrée (réponse simulée) | les deux niveaux sur le point de rupture |
| 10 | N3 docstring | chaque signalement, premier mot non contrôlé, allemand | démontrée | chaque signalement ; les noms et les nombres… |
| 11 | N3 regulatory | le fichier part avec ses données cachées | démontrée | le fichier part avec ses données cachées |
| 12 | verdict, N2 | qualité des textes d'un modèle | non testable : sources citées | — |

## Dix entrées ordinaires

Quatorze vraies pages lues le 23 décembre 2026 (Louvre, Wikipédia fr et en, Debian, Insee, LDLC,
service-public, NASA, Arte, Mozilla, Framasoft, GOV.UK, python.org, W3C), 388 images. Python et
JavaScript rendent les mêmes entrées, sans un écart. Pages hors du dépôt : ces chiffres ne sont pas publiés.

| Décision | Images |
|---|---|
| unchecked | 158 |
| declared empty | 152 |
| name the link | 57 |
| empty | 16 |
| confirm empty | 5 |
| describe | 0 |

| Page | Image | Sortie |
|---|---|---|
| Louvre | francisco-de-zurbaran-sain… | declared empty |
| Louvre | Logo_Pierre_Bernard.jpg | declared empty |
| Wikipédia, Phare | Fresnel_lens_loschen_hg.jpg | name the link, légende « Vue éclatée d'une optique… » |
| Wikipédia, Phare | PhareHague.jpg | unchecked, « Le phare de la Hague dans le Cotentin. » |
| Debian | debconf26_group_photo.jpg | unchecked, « DebConf26 Group Photo » |
| Insee | logoInseeFr.svg | unchecked |
| LDLC | cover-seconde-vie… | declared empty |
| LDLC | escda-home.jpg | name the link |
| NASA | Lake Magadi | unchecked, alt égal au titre de l'article |
| Arte | 325x183 | name the link |

Point de rupture qui en découle : sur la page du Louvre, 52 images sur 53 ont un texte vide, tableaux
compris, et N0 ne peut pas dire lesquelles le méritent.

Trois défauts trouvés sur ces pages et corrigés : un lien `aria-hidden` était dit sans nom (Debian,
8 images) ; une infobulle comptait comme nom (Insee, Wikipédia) ; les entités coupaient le texte
en JavaScript seulement (LDLC, NASA).

## Comparaison avec axe-core 4.13.0

Mêmes pages, dans jsdom, règles image-alt, image-redundant-alt et link-name : axe signale les alt absents
(17 sur chaque page Wikipédia) et les liens sans nom, liens sans image compris ; rien sur les textes
vides du Louvre. Les deux outils ont donc le même angle mort. axe reste l'outil d'audit courant, cité en
lecture ; il n'existe pas en Python et ne rend ni la légende ni le texte du lien.

## Signalements de N3 sur de vrais textes

Trente alt de ces pages, rejoués comme réponses avec le seul titre de page comme contexte : dix-neuf
sont signalés, presque tous pour un nom propre légitime (« Artemis », « Google Play »). Avec si
peu de contexte, le contrôle des noms est bavard ; il demande le vrai texte de la page. « Otari » et
« Corsair », premiers mots, passent : c'est dit dans la docstring.

## Latence mesurée

| Page | Python | JavaScript |
|---|---|---|
| W3C, 4 images | 2 ms | 1 ms |
| LDLC, 57 images | 5 ms | 4 ms |
| Wikipédia fr, 64 images, 600 Ko | 34 ms | 31 ms |

Médiane de cinq lectures. Classe annoncée `~10 ms`. Deux mille liens jamais refermés prennent deux secondes
en JavaScript. N3 : `>1 s` et `élevé` sont des estimations, aucun appel n'ayant été fait.

## Non testable, et pourquoi

La qualité d'un modèle. L'étude ASSETS 2026 n'a été lue que par son résumé (ACM refuse la lecture
automatique) ; celle de 2024 aussi. L'essai de Buytaert porte sur cinq photos et un seul juge.

## Infirmé, et ce que le code fait réellement

Rien d'ouvert.

## Défauts de production

Aucun ouvert. Longueur : 75, 60, 75 et 75 lignes (n0.py, n0.js, n3.py, n3.js).

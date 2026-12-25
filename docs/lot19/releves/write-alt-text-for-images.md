# write-alt-text-for-images — relevé du testeur

Aucun modèle n'a été appelé, et aucun sous-agent n'a joué ce rôle. N3 est testé sur un double.

| # | Où | Affirmation | Statut | Test |
|---|---|---|---|---|
| 1 | N0 breaking_point | un tableau à texte vide ressort comme un filet ; sans alt, il est signalé | démontrée | point de rupture : un tableau déclaré vide… |
| 2 | N0 breaking_point | la description d'une autre image ressort « unchecked » | démontrée | un texte faux ressort non vérifié |
| 3 | N0 docstring, N1 | le même fichier à trois places appelle trois réponses | démontrée | le même fichier à trois places… |
| 4 | verdict | sur dix images, N0 n'écrit qu'un texte | démontrée | dix images, un seul texte écrit |
| 5 | N0 docstring | extension d'image, mot seul ou nom automatique, légende répétée | démontrée | les textes que personne n'a écrits |
| 5a | N0 docstring | un texte égal au nom du fichier reste « unchecked », avec sa raison | démontrée | un texte égal au nom du fichier peut être le bon |
| 5b | N0 docstring | « Photo » ou « plan.png » signalés même quand ils nomment bien le lien | démontrée | un lien dont le seul nom est un mauvais texte |
| 5c | N0 production | attributs en capitales, sans guillemets, écrits deux fois | démontrée | attributs en capitales ou sans guillemets |
| 5d | N0 production | « img » écrit dans textarea, title ou template | démontrée | une image écrite dans une zone de texte n'en est pas une |
| 6 | N0 docstring | « caché » lu sur l'image et son lien ; « title » ne nomme pas | démontrée | ce que le balisage cache… ; ce qui nomme un lien |
| 7 | N0 docstring | SVG, boutons-images et fonds comptés | démontrée | ce qui n'est pas trié est compté |
| 8 | N3 breaking_point | aplat bleu décrit rouge : aucun signalement ; témoin « Norvane » | démontrée (réponse simulée) | point de rupture : un aplat bleu… |
| 9 | verdict (R4) | les deux niveaux sur les deux points de rupture | démontrée (réponse simulée) | les deux niveaux sur le point de rupture |
| 10 | N3 docstring | chaque signalement, premier mot non contrôlé, allemand | démontrée | chaque signalement ; les noms et les nombres… |
| 11 | N3 regulatory | le fichier part avec ses données cachées | démontrée | le fichier part avec ses données cachées |
| 12 | verdict, N2 | qualité des textes d'un modèle | non testable : sources citées | — |

## Dix entrées ordinaires

Quatorze vraies pages relues le 23 décembre 2026 avec le code corrigé (Louvre, Wikipédia fr et en, Debian,
Insee, LDLC, service-public, NASA, Arte, Mozilla, Framasoft, GOV.UK, python.org, W3C), 393 images. Python et
JavaScript rendent les mêmes entrées, sans un écart. Pages hors du dépôt : ces chiffres ne sont pas publiés.

| Décision | Images |
|---|---|
| unchecked | 161 |
| declared empty | 155 |
| name the link | 56 |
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

Sur ces pages, la correction change deux décisions : une image dont le lien n'a pas d'autre nom, dite sans
texte alors que son alt répète la légende d'à côté (Wikipédia, Phare), et le logo du W3C, égal au nom de son
fichier. Trois autres images gardent leur décision avec une raison plus juste.

Reprise après refus, une quarantaine de fragments comparés avant et après, dans les deux langages, sans écart :

| Entrée | Avant | Après |
|---|---|---|
| lien, airbus.svg, « Airbus » | name the link | unchecked, « the text is also the name of the file… » |
| lien, france.png, « France » | name the link | unchecked, même raison |
| paris.jpg, « Paris » | describe, « a file name » | unchecked, même raison |
| 3m.svg « 3M », coca-cola.svg « Coca-Cola » | name the link | unchecked, même raison |
| `<IMG SRC … ALT="Le port de Sète">` | texte perdu en JavaScript | unchecked dans les deux langages |
| lien, « IMG_2041 » | name the link, « no text… » | name the link, « only a generic word or an automatic name » |
| « P1020304 », « DJI_0042 » (autre nom de fichier) | unchecked | describe |
| image cachée portant « Accueil », seule dans un lien | empty | name the link |
| logo-airbus.svg, « Airbus » (témoin) | unchecked | unchecked |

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
| W3C, 9 images | 6 ms | 15 ms |
| LDLC, 57 images | 15 ms | 23 ms |
| Wikipédia fr, 64 images, 600 Ko | 100 ms | 111 ms |

Médiane de cinq lectures, poste chargé par d'autres travaux ; le code d'avant la correction y met le même temps
(101 et 116 ms sur la dernière page), et le relecteur a mesuré 48 et 44 ms au calme. Classe annoncée `~10 ms`. Deux mille liens jamais refermés prennent deux secondes
en JavaScript. N3 : `>1 s` et `élevé` sont des estimations, aucun appel n'ayant été fait.

## Non testable, et pourquoi

La qualité d'un modèle. L'étude ASSETS 2026 n'a été lue que par son résumé (ACM refuse la lecture
automatique) ; celle de 2024 aussi. L'essai de Buytaert porte sur cinq photos et un seul juge.

## Infirmé, et ce que le code fait réellement

Rien d'ouvert.

## Défauts de production

Aucun ouvert. N3 accepte désormais une clôture `JSON` en capitales, un accent grave dans le texte et une marque
d'ordre des octets devant la réponse. Longueur : 75 lignes chacun (n0.py, n0.js, n3.py, n3.js). Limite
restante : `aria-labelledby` et `title` posés sur l'image elle-même ne sont pas lus.

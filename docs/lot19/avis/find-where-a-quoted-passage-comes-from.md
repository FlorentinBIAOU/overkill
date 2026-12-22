REFUSÉE

Première lecture, 22 décembre 2026.

## Motif 1 : une citation qui dit l’inverse de la source sort « found », sans aucun écart

Le verdict promet que N0 « dit quels mots ont changé ». Sorties identiques en Python et en JavaScript :

| Citation | Source | Sortie obtenue | Attendue |
|---|---|---|---|
| le taux de réussite est > 5 % en 2024 | … est < 5 % en 2024 | `found`, 0 écart | `altered`, `>` → `<` |
| significant with p < 0.05 in both groups | … p > 0.05 … | `found`, 0 écart | `altered` |
| une température de 5 degrés au sol | … de –5 degrés … (tiret demi-cadratin) | `found`, 0 écart | `altered`, 5 → –5 |
| the balance is $1,200 at year end | … is -$1,200 … | `found`, 0 écart | `altered` |
| the balance is ¥1200 at year end | … is ₹1200 … | `found`, 0 écart | `altered` |
| Le candidat maîtrise C++ et Python | … maîtrise C et Python | `found`, 0 écart | `altered` |

Ce n’est pas le point de rupture annoncé : ici le texte cité **diffère** de la source, et le rapport affirme qu’il n’en diffère pas. Les nombres comparés et le tiret demi-cadratin en guise de signe moins sont courants dans un rapport. La docstring dit ignorer « la ponctuation » ; `<`, `>`, `+` et `₹` n’en sont pas, et le code traite déjà `-5`, `€`, `$`, `£` et `%` à part. C’est donc réparable (R5), et à défaut à dire en premier (R2).

## Motif 2 : la zone d’essai affirme une chose fausse sur une citation tronquée

L’essai ne lit pas `reason`. Le besoin annonce pourtant un extrait « tronqué ».

| Citation collée | Affiché | Fait |
|---|---|---|
| Le client dispose d’un délai […] à compter de la livraison | « Aucun des documents ne contient ces mots, même à quelques mots près. » | le code n’a **rien cherché** : `the quote is cut with an ellipsis: search each part on its own` |
| Le client dispose d’un délai de rétractation... | même message | les mots y sont, à la suite |
| 30 jours | même message | sous quatre mots, seul le mot pour mot est cherché |
| (champ vide) | même message | `the quote holds no word` |

Même défaut en anglais (« No document holds these words, even allowing for a few changes. »). Attendu : un message par raison rendue par le code.

Par ailleurs, une citation finie par « ... » est la forme la plus courante d’un extrait tronqué, et N0 la refuse. Seule la docstring le dit. Retirer les points de suspension du bord, ou le dire dans le point de rupture.

## Motif 3 : Python et JavaScript ne comptent pas les mêmes mots en hindi

- Citation : `उपयोगकर्ता को पंद्रह दिनों की अवधि मिलती है` ; source : la même phrase avec `चौदह`.
- Python : 3 écarts, `प द रह` → `च दह`. JavaScript : 1 écart, `पंद्रह` → `चौदह`.
- Attendu : la réponse de JavaScript, dans les deux langages, ou la limite écrite.

Python n’admet que les signes combinants U+0300 à U+036F, JavaScript tous (`\p{M}`) : Python coupe donc les mots à leurs voyelles, ce qui change aussi la tolérance.

## Exécuté

- `node scripts/test-snippets.mjs <id>` : vert. `check-figures`, `check-raisons` et `check-content` sont rouges au moment de ma lecture, mais pas pour un défaut de cette fiche : brouillons voisins en cours d’écriture, et essais dont la fiche est encore `draft`. `check-longueur-rupture`, `check-marquages`, `check-adaptateur`, `check-egress`, `check-chiffres-tenus` : verts.
- Trente citations à moi dans les deux langages, puis 6 000 tirages au hasard sur un vocabulaire français piégé (accents, césures, ligatures, nombres, signes) : aucun écart entre Python et JavaScript hors du hindi.
- 120 mots contre 100 000 en JavaScript : 0,6 s.
- N2 en JavaScript avec le vrai encodeur quantifié : « les girafes dorment debout » reçoit bien trois candidats ; « L’acheteur a deux semaines pour changer d’avis » met « Le client dispose de 14 jours » en tête.
- Zone d’essai exécutée en français et en anglais. Sources ouvertes : licences et langues conformes ; article de Sellers vérifié par sa notice.

Le français et l’anglais disent la même chose.

## Remarques

- N2 en JavaScript envoie toutes les phrases au modèle en une seule fois. Mesuré : 0,8 Go pour 500 phrases, 1,6 Go pour 1 500, 3,5 Go pour 4 000. Le plafond annoncé est de 20 000. À encoder par lots.
- Seuls les documents ayant le moins d’écarts sont rendus : une version un peu plus éloignée dans un autre document disparaît sans un mot. La docstring ne dit que « une correspondance par document ».

ACCEPTÉE

# Seconde lecture, 22 décembre 2026, sur la correction f08c497

Je n’ai revu que les points refusés et leurs effets, pas toute la fiche.

- **Premier motif, levé.** Mes six paires sortent `altered`, avec le signe changé dans la liste, en Python et en JavaScript. De même pour `≤` et `≥`, `<=` et `>=`, `!=` et `==`, `±`, `+5`, `‰`, `C#`, `$-1,200`.
- **Entrées ordinaires voisines, toujours « found »** : `2020-2024` contre `2020–2024`, `5%` contre `5 %`, numéro à tirets, puce en tête de ligne, courriel cité par `>`, adresse entre chevrons, titre souligné par `====`.
- **Deuxième motif, levé.** La zone d’essai a un message par raison, exact en français et en anglais : champ vide, points de suspension au milieu, plus de 120 mots, moins de quatre mots, hors tolérance. Une citation finie ou commencée par « ... », « … » ou « […] » est trouvée.
- **Troisième motif, levé.** La phrase en hindi donne le même écart unique dans les deux langages ; arabe et thaï essayés, identiques aussi.
- **Parité** : 20 000 tirages au hasard sur un vocabulaire plein de signes, de chevrons, de retours à la ligne et d’hindi : aucun écart entre Python et JavaScript. Huit textes hostiles de cent à deux cent mille signes : moins d’une seconde chacun.
- **Phrases de la fiche** : le verdict et la docstring nomment les signes lus, les signes ignorés et la règle des documents les plus proches. Le français et l’anglais concordent.
- Tests de la fiche et contrôles relancés (longueur, marquages, sortie de données, chiffres, raisons) : verts. 75 lignes utiles en Python, soit le plafond.

## Remarques

- « – 5 degrés », avec une espace après le signe, reste `found` face à « 5 degrés ». La docstring le laisse entendre (« le moins collé à son nombre ») et le relevé le dit.
- Un montant négatif écrit entre parenthèses, `($1,200)`, sort `found` face à `$1,200` : usage comptable, non dit.

---

# Premier avis, 22 décembre 2026 (refus, levé ci-dessus)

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

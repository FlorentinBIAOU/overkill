REFUSÉE

# stop-an-ai-agent-going-in-circles — relecture E

Suites Python et JavaScript de la fiche relancées : vertes. Contrôles du dépôt relancés : aucune
erreur sur cette fiche. Scripts de relecture hors dépôt.
Quatorze séries de trois résultats du même appel, dans les deux langages : décisions identiques.
Chiffres 50 et 3 rejoués : exacts. Toutes les sources ouvertes : elles disent ce que la fiche rapporte.

## Motif 1 : les durées d'exécution ne sont pas toutes effacées, et la boucle du scénario est manquée

La docstring affirme, dans les deux langues, que les « durées d'exécution sont effacées des résultats ».
Le scénario est « relance le même test, obtient le même échec ». Avec des formats courants, trois échecs
identiques à la durée près rendent `continue`, « no repeat long enough at the end of the run ».
Attendu pour chacun : `stop` à la troisième étape.

| Format | Résultats successifs (seule la durée change) | Obtenu |
|---|---|---|
| Jest | `Time:        0.412 s`, `0.398 s`, `0.405 s` | continue |
| go test | `FAIL example.com/total 0.003s`, `0.002s`, `0.004s` | continue |
| Vitest | `Duration  312ms`, `298ms`, `305ms` | continue |
| RSpec | `Finished in 0.00212 seconds`, `0.00198`, `0.00205` | continue |
| Maven | `Time elapsed: 0.05 s`, `0.041 s`, `0.06 s` | continue |
| PHPUnit | `Time: 00:00.012`, `00:00.010`, `00:00.014` | continue |
| curl | `Connection timed out after 2002 milliseconds`, `2004`, `2002` | continue |

La ligne curl est une vraie sortie, relevée trois fois ; les autres sont écrites d'après le format de
ces outils, qui ne sont pas installés ici. Le relevé ne pouvait pas le voir : son essai curl affichait
« after 0 ms » et son essai pytest « 0.00s » à chaque fois. Pytest et unittest sont bien traités.

## Motif 2 : un progrès daté ou minuté est effacé, et le travail est arrêté avec une raison fausse

Le besoin est d'interrompre « sans couper un nouvel essai légitime », et le verdict dit qu'une attente
qui avance continue. Trois résultats différents donnent pourtant `stop`, « the same call gave the same
result again and again », dans les deux langages :

| Résultats successifs | Obtenu | Attendu |
|---|---|---|
| `pending, ready in 45s`, `in 30s`, `in 15s` | stop | continue |
| `importing, last row dated 2026-12-20 10:00:00`, `2026-12-21 …`, `2026-12-22 …` | stop | continue |
| `copied up to 08:00:00`, `12:00:00`, `16:00:00` | stop | continue |

La raison est fausse (règle R14) : les résultats diffèrent, c'est le code qui a effacé la différence.
Rien dans la fiche ni dans la docstring ne dit que l'effacement peut cacher un progrès.

Pistes : laisser l'appelant déclarer ce qu'il faut effacer pour ses outils, ou couvrir les formats
ci-dessus et annoncer les deux erreurs possibles ; ne pas écrire « le même résultat » quand il ne l'est
qu'après effacement ; mettre ces séries dans les deux suites.

## Remarques

- Point de rupture et témoin reproduits. Français et anglais disent la même chose.
- Si la liste des durées reste fermée, la durée d'un outil de test passe avant la reformulation comme
  première chose qui casse (règle R1).

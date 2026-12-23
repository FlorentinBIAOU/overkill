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

## Seconde lecture

REFUSÉE

22 décembre 2026, limitée aux points refusés et à leurs effets, sur la version d8b56ff. Suites
relancées : vertes. Les quatorze séries de la première lecture et vingt voisines sont rejouées dans les
deux langages.

Le motif 2 est levé : les progrès datés ou minutés continuent, et la raison dit ce qui a été effacé.
Le motif 1 l'est pour toutes les entrées citées. Deux points restent.

### 1. La latence publiée, « <1 ms », n'est pas tenue en Python, et la correction l'a aggravée

Un appel à `check()`, minimum de quinze mesures, sur une machine chargée (les étapes courtes y
restent sous la milliseconde) :

| Historique | Python avant | Python après | JavaScript après |
|---|---|---|---|
| 49 étapes « ok » | 0,14 ms | 0,22 ms | 0,06 ms |
| 20 étapes, sortie Jest d'un test en échec (15 lignes) | 1,5 ms | **5,5 ms** | 0,37 ms |
| 20 étapes, fichier lu de 199 lignes | 35 ms | **203 ms** | 24 ms |

Attendu : une classe vraie sur le cas du scénario, « relance le même test, obtient le même échec ».
Le relevé ne mesure que des « étapes courtes ». Le défaut existait déjà pour les longues sorties et je
l'avais manqué en première lecture. L'effet est faible à côté d'un appel de modèle, mais c'est un
chiffre publié que la mesure contredit. Pistes : publier la classe mesurée sur une sortie de test et
dire que le temps suit la longueur des résultats ; ne calculer chaque clé qu'une fois par appel.

### 2. Reste du motif 1 : avec des fins de ligne « \r\n », Python manque la boucle et JavaScript l'arrête

Trois sorties identiques à la durée près, d'outils que la liste nomme :

| Entrée | Python | JavaScript | Attendu |
|---|---|---|---|
| `FAIL\texample.com/total\t0.001s\r\n`, `0.002s`, `0.003s` (go test) | continue | stop | stop |
| `  ✕ total (3 ms)\r\n`, puis 4 et 5 ms (Jest) | continue | stop | stop |

En Python, `$` ne s'arrête pas avant `\r`. Ces fins de ligne arrivent d'une sortie Windows ou d'un
terminal émulé. Piste : `\r?$`, avec l'entrée dans les deux suites.

### Remarques

- `added to queue, starts in 45s`, puis 30s et 15s, donne `stop` : le motif de npm (« added … in »)
  efface ce compte à rebours. La docstring annonce ce genre d'erreur et le remède.
- Une sortie pytest colorée (codes d'échappement de terminal) n'est pas reconnue, dans les deux langages.
- Le verdict et `escalate_when` décrivent bien le nouveau comportement, en français comme en anglais.

## Troisième lecture, relecteur neuf

REFUSÉE

23 décembre 2026, fiche et code lus en entier avant les avis précédents. Les motifs anciens sont levés. Un motif nouveau, sorties identiques en Python et en JavaScript.

### Motif : la même sortie de test, rendue en chaîne JSON, cache la boucle du scénario

Un même test unittest en échec, réellement lancé trois fois, puis présenté sous quatre formes. Durées relevées : « Ran 1 test in 0.018s », « 0.012s », « 0.018s ».

| Résultat de l'outil | Obtenu à la troisième étape | Attendu |
|---|---|---|
| le texte brut (témoin) | stop | conforme |
| l'objet `{"exit_code": 1, "stderr": "…"}` (témoin) | stop | conforme |
| le même objet en chaîne JSON | continue | stop |
| la même chaîne dans un bloc `{"type": "text", "text": "…"}` | continue | stop |

Sur cinq séries réelles, les deux dernières formes manquent la boucle quatre fois ; la cinquième a trois durées égales. Même « continue » avec des chaînes JSON écrites d'après le format de go test, de Jest et d'un journal « 2026-12-22 22:04:01 ERROR connection refused ». Pytest est arrêté : son motif n'est pas ancré.

La cause : dans une chaîne JSON, la fin de ligne est écrite `\n` en deux caractères, donc les motifs ancrés par « ^ » et « $ » ne trouvent plus de début ni de fin de ligne.

C'est une entrée ordinaire : le ToolNode de LangGraph, cadriciel que la fiche cite, passe par `json.dumps` tout objet rendu par un outil (`msg_content_output`, lu à la source), et FastMCP fait de même. La docstring affirme que les résultats perdent les durées de ces outils et demande des « valeurs de type JSON ; ce qui arrive d'un modèle ou d'un appel d'outil en JSON », sans dire qu'une chaîne JSON doit d'abord être décodée. Seul le plafond de 50 étapes arrête alors le scénario même de la fiche (R1, R2).

Pistes : décoder une chaîne qui se lit comme un objet ou une liste JSON avant de l'effacer, ou dire dans les deux langues qu'il faut la décoder avant l'appel ; mettre l'entrée dans les deux suites.

### Motifs anciens, rejoués

- Durées de Jest, go test, Vitest, RSpec, Maven, PHPUnit et curl, en texte ou en objet : arrêt à la troisième. Levé.
- Progrès datés ou minutés : continuent, et la raison dit ce qui a été effacé. Levé.
- Fins de ligne « \r\n » : même décision dans les deux langages. Levé.
- Latence « ~10 ms », médiane de quinze appels en Python, 20 étapes d'un fichier différent à chaque lecture : 199 lignes 8 ms, 300 lignes 12 ms, 500 lignes 21 ms, 2 000 lignes 86 ms. L'ordre de grandeur tient pour « quelques centaines de lignes », et la docstring dit que le temps suit la longueur. Levé.

### Exécuté

- Suites de la fiche : vertes. Aucune ligne des contrôles du dépôt ne vise la fiche. Zone d'essai lancée en français et en anglais : conforme.
- Près de quarante séries de trois résultats à moi, dans les deux langages : décisions identiques.
- 50 et 3 rejoués : exacts. L'attente à 10, 40, 70 % continue ; comparer les appels seuls la coupe. Point de rupture et témoin exacts.
- Sources ouvertes : OpenHands, Gemini CLI, OpenAI Agents SDK, LangGraph (10,007), Claude Agent SDK, LangChain disent ce que la fiche rapporte. Le français et l'anglais disent la même chose.

### Remarques, sans refus

- Bilans d'outils nommés que la liste n'efface pas : « no tests ran in 0.31s » (pytest), « 1 failed, 2 subtests passed in 0.12s » (pytest), « removed 1 package … in 2s » et « changed 1 package … in 2s » (npm). Écrits à la main, avec des durées différentes, ils donnent « continue ». Sur dix-huit vraies séries « no tests ran », la durée était assez stable pour un arrêt à la troisième. À ajouter en corrigeant.
- Le test des entrées hostiles répète trois fois la même chaîne : l'égalité brute suffit et les motifs ne sont jamais exécutés. Rejouées avec une fin différente, ces entrées restent sous 0,2 seconde : le code est bon, le test ne le prouve pas.

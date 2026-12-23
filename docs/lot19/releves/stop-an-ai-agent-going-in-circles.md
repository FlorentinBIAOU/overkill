# stop-an-ai-agent-going-in-circles — relevé

| # | Où | Affirmation | Statut | Test |
|---|---|---|---|---|
| 1 | breaking_point | une recherche reformulée n’est arrêtée que par le plafond | démontrée | point de rupture : une recherche reformulée… |
| 2 | breaking_point | un numéro de requête dans l’erreur cache la boucle | démontrée | point de rupture : un numéro de requête… |
| 3 | breaking_point | témoin : la même recherche est arrêtée à la troisième | démontrée | point de rupture : témoin… |
| 4 | verdict | 50 étapes avec le plafond seul, 3 avec les deux règles | démontrée | verdict : la boucle arrêtée… |
| 5 | verdict | l’attente à 10, 40, 70 % passe ; comparer les appels seuls la coupe | démontrée | verdict : une attente qui avance… |
| 6 | docstring | deux échecs puis une réussite passent ; patience | démontrée | deux échecs… ; trois échecs… ; attente déclarée… |
| 7 | docstring | une étape intercalée cache la boucle | démontrée | limite : une étape différente… |
| 8 | docstring | durées des outils nommés, heure d'une ligne de journal, adresse d'objet effacées | démontrée | les valeurs volatiles sont effacées ; le même échec, à la durée près… |
| 9 | docstring | une valeur inconnue cache la boucle, jusqu'à l'ajout de son motif | démontrée | limite : une valeur inconnue… |
| 10 | docstring, verdict | une ligne de journal dont seule l'heure avance est arrêtée, sauf patience ou motif retiré | démontrée | limite : une ligne de journal… |
| 11 | besoin | un progrès daté ou minuté continue | démontrée | un progrès daté ou minuté continue |
| 12 | docstring | couleurs de terminal et fins de ligne ne comptent pas | démontrée | les fins de ligne ne changent rien ; le même échec, à la durée près… |
| 13 | docstring | le temps suit la longueur des résultats ; la classe vaut pour quelques centaines de lignes différentes à chaque appel | mesurée, tableau du bas | — |
| 14 | N2 | un modèle de similarité rapprocherait les reformulations et les appels voisins | non testable : aucun modèle chargé | — |
| 15 | N3 | un modèle généraliste juge l’avancement | non testable : aucun appel de modèle ; Gemini CLI lu à la source | — |

Choix R3 : le plafond d’étapes du cadriciel est le premier geste ; il est la seconde règle du code.
Les détecteurs d’OpenHands et de Gemini CLI sont liés à leur propre boucle d’agent et n’ont pas été installés.
Latence « ~10 ms » : voir la reprise du 23 décembre, en bas.

## Dix entrées ordinaires

Sorties réelles de commandes lancées trois fois sur la machine, à plus d’une seconde d’écart,
puis passées à check() comme trois résultats du même appel.

| # | Entrée | Décision |
|---|---|---|
| 1 | pytest -q, test en échec (trois fois) | arrêt |
| 2 | node --test, test en échec | arrêt (les durées sont effacées) |
| 3 | curl vers un port fermé | arrêt |
| 4 | cat d’un fichier absent | arrêt |
| 5 | grep sans résultat | arrêt |
| 6 | git log -1 --oneline | arrêt |
| 7 | ls -l sur les mêmes fichiers | arrêt |
| 8 | journal Python horodaté « connection refused » | arrêt (horodatage effacé) |
| 9 | print(object()), adresse mémoire différente | arrêt (adresse effacée) |
| 10 | erreur 503 avec « request id req_… » aléatoire | continue : boucle manquée |

### 1. pytest

```text
F                                                                        [100%]
=================================== FAILURES ===================================
[…]
FAILED test_total.py::test_total - assert (2 + 2) == 5
1 failed in 0.00s
```

### 2. node

```text
TAP version 13
# Subtest: total
[…]
# todo 0
# duration_ms 35.317731
--- appel suivant ---
TAP version 13
# Subtest: total
[…]
# todo 0
# duration_ms 51.165464
```

### 3. curl

```text
curl: (7) Failed to connect to 127.0.0.1 port 9 after 0 ms: Could not connect to server
```

### 4. cat

```text
cat: config/settings.yaml: No such file or directory
```

### 5. grep

```text
exit 1
```

### 6. git

```text
a363997 docs(lot 19): fiche 17 refusée à la relecture D
```

### 7. ls

```text
-rw-rw-r-- 1 florentin florentin  40 Dec 22 22:03 test_total.py
-rw-rw-r-- 1 florentin florentin 116 Dec 22 22:03 total.test.mjs
```

### 8. date

```text
2026-12-22 22:04:03,445 connection refused
--- appel suivant ---
2026-12-22 22:04:04,592 connection refused
```

### 9. obj

```text
<object object at 0x79294bd8c1f0>
--- appel suivant ---
<object object at 0x7d0b7c9801f0>
```

### 10. req

```text
503 Service Unavailable, request id req_704bb5533733
--- appel suivant ---
503 Service Unavailable, request id req_76fcbc52edd2
```

## Correction après la relecture E

Deux défauts : sept formats de durée n’étaient pas effacés ; toute date et toute heure
l’étaient, ce qui arrêtait un progrès daté. La liste `VOLATILE` nomme maintenant chaque
format avec son contexte, l’appelant peut la compléter ou la réduire, les UUID n’y sont
plus (une file d’attente en rend un nouveau à chaque appel) et la raison rendue dit que
des valeurs ont pu être effacées.

- Vraies sorties, trois lancements : Jest 30.5.2, Vitest 5.1.2, Mocha 12.0.3, node --test,
  unittest, pytest -q, Gradle, Vite, esbuild, curl (délai dépassé), wget et `time` : arrêt à la
  troisième, en texte brut comme dans un objet { exit_code, stdout }. pytest avec
  `--durations` et ping : continue, boucle manquée. npm install, dont le premier message
  diffère des suivants : continue.
- Écrits d’après le format de l’outil, non installé ici : go test, RSpec, Maven, PHPUnit, Cargo.
- Vingt-deux séries de trois résultats qui avancent (compte à rebours, date ou heure dans le
  texte, date seule, file d’attente, créneaux, octets reçus, étapes de journal) : continue
  dans les deux langages.
- Entrées hostiles de plusieurs centaines de milliers de caractères : un motif quadratique
  trouvé pendant la correction, ancré en début de ligne et testé.

## Non testable, et pourquoi

Ce qu’un modèle jugerait (lignes 14 et 15).

## Infirmé, et ce que le code fait réellement

Rien.

## Défauts de production

Rien de marqué. Limites connues et testées : reformulation, identifiant à format propre, étape
intercalée, cycle de plus de cinq étapes, ligne de journal dont seule l’heure avance, action répétée qui répond « ok » sans patience déclarée.

## Reprise du 23 décembre 2026, après le second refus

**Fins de ligne.** Python et JavaScript ne plaçaient pas « ^ » et « $ » aux mêmes endroits. Les deux ramènent maintenant « \r\n », « \r » et les séparateurs Unicode à une seule fin de ligne avant de comparer, et retirent les couleurs du terminal. Les séries de l'avis (go test, Jest), toutes celles du même échec et tous les progrès sont rejoués avec quatre fins de ligne dans les deux suites. Un vrai pytest en couleur, lancé trois fois avec des durées différentes, est arrêté à la troisième, avec « \n » comme avec « \r\n ».

**Écarts entre langages.** 30 000 séries tirées au hasard à partir de fragments de sorties : aucune décision différente (33 avant). Lettres et espaces sont lus de la même façon des deux côtés.

**Progrès arrêtés à tort.** « added to queue, starts in 45s » et « up to date, next check in 45s », puis 30 et 15, continuent : les motifs de npm sont resserrés. « Finished copying », puis « next in 45.5s » sur la ligne suivante, continue aussi.

**Latence.** Un résultat n'est nettoyé que si le même appel revient avec une réponse différente, et une seule fois. Un appel à check(), médiane de quinze, en millisecondes, même machine et mêmes entrées :

| Historique | Python avant | Python après | JavaScript avant | JavaScript après |
|---|---|---|---|---|
| 49 étapes « ok » | 0,089 | 0,015 | 0,095 | 0,015 |
| 20 étapes, échec Jest, durées différentes | 0,189 | 0,121 | 0,031 | 0,021 |
| 20 étapes, échec Jest, contenu différent | 2,835 | 0,249 | 0,454 | 0,036 |
| 20 étapes, même fichier de 199 lignes | 4,968 | 0,111 | 0,639 | 0,085 |
| 20 étapes, fichier de 199 lignes modifié à chaque lecture | 75,803 | 9,269 | 7,116 | 0,936 |
| 20 étapes, journal de 2 000 lignes, durées différentes | 28,536 | 6,368 | 4,226 | 3,826 |

Classe publiée : « ~10 ms », le plus long de ces cas en Python. Une sortie de test courte reste sous la milliseconde dans les deux langages.

## Après la troisième lecture, 23 décembre 2026

| Où | Affirmation | Statut | Test |
|---|---|---|---|
| docstring | une chaîne JSON donne la même décision que le texte ou l'objet | démontrée | une chaîne JSON donne la même décision que le texte |
| docstring | du JSON au milieu d'un texte n'est pas décodé et cache la boucle | démontrée | limite : du JSON au milieu d'un texte… |
| docstring | un dictionnaire Python passé par str() n'est pas décodé | même cause, non testée à part | — |

- Un vrai unittest en échec, lancé trois fois (0,014 s, 0,034 s, 0,061 s), est arrêté à la troisième sous les quatre formes de l'avis. L'ancien code manquait les deux dernières.
- Toutes les séries du même échec et tous les progrès sont rejoués sous six formes JSON, dont une chaîne dans une chaîne, dans les deux suites.
- Bilans ajoutés : « no tests ran in », « 2 subtests passed in », « removed 1 package … in », « changed 1 package … in ».
- Le test des entrées hostiles donne trois fins différentes à chaque entrée : les motifs sont exécutés, en texte et en JSON.
- 56 000 séries tirées au hasard : aucun écart entre Python et JavaScript.

Latence remesurée, médiane de quinze appels en millisecondes, machine chargée, 20 étapes :

| Historique | Python | JavaScript |
|---|---|---|
| échec Jest, durées différentes, en texte | 0,151 | 0,022 |
| le même en chaîne JSON | 0,313 | 0,029 |
| fichier de 199 lignes modifié à chaque lecture, en texte | 10,665 | 1,022 |
| le même en chaîne JSON | 23,266 | 1,900 |
| JSON de mille lignes de tableau, modifié à chaque appel | 46,208 | 4,811 |

La classe « ~10 ms » reste l'ordre de grandeur pour quelques centaines de lignes ; la docstring dit que le JSON prend plus de temps que le même texte.

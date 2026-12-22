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
| 12 | N2 | un modèle de similarité rapprocherait les reformulations et les appels voisins | non testable : aucun modèle chargé | — |
| 13 | N3 | un modèle généraliste juge l’avancement | non testable : aucun appel de modèle ; Gemini CLI lu à la source | — |

Choix R3 : le plafond d’étapes du cadriciel est le premier geste ; il est la seconde règle du code.
Les détecteurs d’OpenHands et de Gemini CLI sont liés à leur propre boucle d’agent et n’ont pas été installés.
Latence « <1 ms » : mesure d’un appel à check() sur 49 étapes courtes, en Python : 0.3604449409995141 ms.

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

Ce qu’un modèle jugerait (lignes 12 et 13).

## Infirmé, et ce que le code fait réellement

Rien.

## Défauts de production

Rien de marqué. Limites connues et testées : reformulation, identifiant à format propre, étape
intercalée, cycle de plus de cinq étapes, ligne de journal dont seule l’heure avance, action répétée qui répond « ok » sans patience déclarée.

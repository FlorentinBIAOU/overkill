REFUSÉE

Première lecture, 22 décembre 2026.

## Motif 1 : en JavaScript, la réponse d’une autre question est servie

Le verdict affirme que la clé exacte « ne sert jamais la réponse d’une autre question ». La clé vient de `JSON.stringify`, qui efface sans erreur ce qu’il ne sait pas écrire. Même portée, deux demandes différentes, `n0.js` :

| Première demande | Seconde demande | Obtenu à la seconde | Attendu |
|---|---|---|---|
| « Que montre cette photo ? », `image` : Blob « chat » | même question, Blob « facture » | réponse à la première, `paid: false` | nouvel appel, ou erreur |
| « Résume », `pdf` : ArrayBuffer du contrat A | même question, contrat B | réponse à la première | idem |
| « Résume », `vars` : Map client → Awa | même question, client → Paul | réponse à la première | idem |
| `docs` : Set A | `docs` : Set B | réponse à la première | idem |
| `doc` : une promesse non attendue (A) | une autre (B) | réponse à la première | idem |
| `t: NaN` | `t: null` | réponse à la première | idem |

`call` reçoit `{}` à la place de l’image ou des variables : la question réellement posée est déjà perdue au premier appel, sans un signal. Et si `call` se sert de la demande d’origine, comme le fait couramment une fonction fléchée, la réponse au premier document est rangée puis servie pour le second.

Python lève dans les cas équivalents que j’ai essayés (`TypeError` pour `bytes` et `set`, `ValueError` pour `NaN`). Les deux langages divergent donc sur la garantie centrale de la fiche. `sortKeys` sert aussi à `context` dans `n2.js` : à corriger au même endroit.

## Motif 2 : en JavaScript, `forget` n’efface pas les réponses du fichier

La docstring dit : « les réponses sont rangées en clair. `forget(scope)` les efface ». La fiche rappelle que ce sont des données personnelles.

- Entrée : cinq réponses `SECRET-DE-AWA…` rangées dans un fichier, une pour Paul, puis `forget('awa')`.
- JavaScript (Node 22.23.2) : `forget` rend 5, et les **cinq textes se lisent encore dans le fichier**. `PRAGMA secure_delete` y vaut 0. Une réponse périmée, purgée par l’appel suivant, y reste aussi.
- Python sur cette machine : aucun texte restant, parce que le SQLite de la distribution est compilé avec `SECURE_DELETE`. Un autre Python peut ne pas l’être.
- Attendu : plus aucune trace dans le fichier. Régler `secure_delete` à l’ouverture, dans les deux langages, et le tester sur les octets du fichier ; ou écrire que l’effacement n’est que logique.

## Exécuté

- `node scripts/test-snippets.mjs <id>` : vert. `check-figures`, `check-raisons` et `check-content` sont rouges au moment de ma lecture, mais pas pour un défaut de cette fiche : brouillons voisins en cours d’écriture, et essais dont la fiche est encore `draft`. `check-longueur-rupture`, `check-marquages`, `check-adaptateur`, `check-egress`, `check-chiffres-tenus` : verts.
- N0 : onze paires de demandes à moi en JavaScript, six en Python. L’ordre des clés, les portées et les délais se comportent comme annoncé.
- N2 avec le vrai encodeur, révision e8f8c211, par `n2.py` : les vingt scores publiés sont retrouvés, 2 reformulations sur 10 et 6 erreurs sur 10. Par `n2.js` avec les poids quantifiés : 0,973 et 0,744, comme au relevé.
- Zone d’essai exécutée en français et en anglais : conforme.
- Sources ouvertes : RedisVL 0.35.0, LiteLLM, LangChain, GPTCache 0.1.44, Anthropic et OpenAI disent ce qu’on leur fait dire.

Le français et l’anglais disent la même chose.

## Remarques

- « Si le stockage tombe, le modèle est appelé » vaut une fois le cache ouvert. Un dossier absent lève à la construction (`OperationalError` en Python) : une demi-phrase suffirait.
- En Python, `{1: "a"}` et `{"1": "a"}` ont la même clé. Rare, et `call` reçoit la même copie.
- `temperature` à 1 puis à 1.0 est payée deux fois en Python. Sans danger.

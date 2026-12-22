# avoid-paying-twice-for-the-same-ai-question — relevé du testeur

| # | Où | Affirmation | Statut | Test |
|---|---|---|---|---|
| 1 | N0 breaking_point | samedi puis dimanche : le oui de samedi est resservi | démontrée | point de rupture : une réponse périmée est resservie |
| 2 | N0 breaking_point | témoin : la date dans la demande rend la bonne réponse | démontrée | point de rupture : témoin, la date dans la demande |
| 3 | N0 breaking_point | une reformulation est payée de nouveau | démontrée | point de rupture : une reformulation est payée de nouveau |
| 4 | N0 docstring | une portée n'est jamais servie à une autre, et elle est obligatoire | démontrée | deux utilisateurs… ; une portée collée… ; une portée absente… |
| 5 | N0 docstring | `call` reçoit une copie de ce qui a servi à la clé | démontrée | l'appel reçoit une copie |
| 6 | N0 docstring | un seul appel pour des demandes simultanées, dans un processus ; une fois chacun entre deux | démontrée (deux caches sur un fichier, pas deux processus) | des demandes identiques… ; deux caches… |
| 7 | N0 docstring | réponse vide ou exception : rien n'est rangé ; une réponse coupée l'est | démontrée | trois tests du même nom |
| 8 | N0 docstring | stockage en panne : la réponse est rendue | démontrée | si le stockage tombe |
| 9 | N0 docstring | réponses en clair ; `forget` les efface, ne laisse aucun texte dans le fichier, lève s'il est occupé ; une réponse périmée est écrasée au rangement suivant | démontrée sur les octets du fichier | les réponses sont en clair ; forget efface ; forget ne laisse aucun texte ; forget lève si… ; une réponse périmée est écrasée |
| 9 bis | N0 et N2 docstring, verdict | une valeur que JSON perdrait lève avant tout appel | démontrée | ce que JSON perdrait… ; un contexte que JSON perdrait… |
| 9 ter | N0 docstring | date, Buffer et champ absent en JavaScript ; nombre en nom de champ en Python | démontrée | dates, octets de Buffer… ; un nombre en nom de champ… |
| 9 quater | N0 docstring | un fichier impossible à ouvrir lève à la construction | démontrée | un fichier impossible à ouvrir… |
| 10 | N0 docstring | une réponse en cours d'écriture au moment de `forget` est rangée après | non testée : lue dans le code | — |
| 11 | N2 breaking_point | 0,976 servi à tort, 0,813 manqué, seuil 0,9 | démontrée sur scores rejoués | point de rupture (deux tests) |
| 12 | verdict | 2 reformulations sur 10, 6 erreurs sur 10 ; N0 : aucune erreur | démontrée sur scores rejoués | verdict ; comparaison |
| 13 | N1 unavailable_reason | 7 questions différentes sur 10 au-dessus de la meilleure reformulation | démontrée | N1 : les lettres… |
| 14 | N2 docstring | 128 jetons lus | non testable ici : fiche du modèle | la garde MAX_CHARS est testée |
| 15 | chaînes `source` | les huit | démontrées | citées mot pour mot |
| 16 | sources | RedisVL, LiteLLM, LangChain, GPTCache | non testable : lus, non exécutés | — |

## Mesure de l'encodeur

22 décembre 2026, sentence-transformers 6.0.1, torch 2.14.0, processeur, copie locale de
`sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2`, révision `e8f8c211`,
sans réseau. `encode([a, b], normalize_embeddings=True)`, puis produit scalaire. Les vingt
paires ont été écrites par le rédacteur avant la mesure ; toutes sont publiées dans
`n2.test.py`, y compris celles qui ne vont pas dans le sens du verdict (Belgique et Suisse :
0,68, bien séparées ; « expédiez en Belgique » : 0,98, bien reconnue). Vingt paires
choisies à la main ne donnent pas un taux d'erreur sur du trafic réel.

`n2.py` a aussi tourné avec le vrai encodeur sur les vingt paires : mêmes scores, mêmes
décisions (2 sur 10, 6 sur 10). `n2.js` a tourné sur deux paires avec la version quantifiée
(`dtype: q8`) des poids Xenova : 0,973 et 0,744, mêmes décisions, scores un peu différents.
Un seuil ne se transporte donc pas d'une version des poids à l'autre.

## Dix entrées ordinaires

n0.py, base en mémoire, délai 3600 s ; le double numérote ses réponses.

| Portée | Question | Température | Sortie |
|---|---|---|---|
| u1 | Quels sont vos horaires ? | 0 | réponse 1, payée |
| u1 | Quels sont vos horaires ? | 0 | réponse 1, resservie |
| u2 | Quels sont vos horaires ? | 0 | réponse 2, payée |
| u1 | Quels sont vos horaires? | 0 | réponse 3, payée |
| u1 | quels sont vos horaires ? | 0 | réponse 4, payée |
| u1 | la même, espace insécable | 0 | réponse 5, payée |
| u1 | la même, espace en fin | 0 | réponse 6, payée |
| u1 | Quels sont vos horaires ? | 0.7 | réponse 7, payée |
| u1 | Vous ouvrez à quelle heure ? | 0 | réponse 8, payée |
| u1 | la première, champs dans un autre ordre | 0 | réponse 1, resservie |

La première à 3599 s : resservie ; à 3600 s : payée. Ligne du point de rupture : rien ne sort
faux sur ces entrées, mais une même question dont la bonne réponse a changé ressort périmée ;
c'est la seule sortie fausse et silencieuse, elle est donc dite en premier.

Le code ne retire ni espace ni majuscule : ce serait choisir à la place de l'appelant ce qui
ne change pas la question (du code collé, par exemple). L'appelant peut le faire avant.

Latence : moins de 0,1 ms par lecture ou écriture sur un dossier temporaire en mémoire ; la
classe « ~10 ms » est retenue pour un vrai disque, non mesurée. N2 : non mesurée.

## Non testable, et pourquoi

Aucun appel de modèle généraliste. RedisVL, LiteLLM, LangChain et GPTCache n'ont pas été exécutés.

## Infirmé, et ce que le code fait réellement

Rien.

## Défauts de production

Trouvé et corrigé pendant l'écriture : N2 aurait confondu deux longues questions au même
début, parce que l'encodeur s'arrête à 128 jetons. Au-delà de 120 caractères, il ne compare plus.

Refusés à la première lecture, corrigés le 22 décembre 2026 :

1. En JavaScript, `JSON.stringify` vidait sans erreur Blob, ArrayBuffer, Map, Set, promesse et NaN :
   deux demandes différentes avaient la même clé. `faithful` les refuse dans n0.js et n2.js. Une
   instance de classe sans `toJSON` est refusée aussi : ses champs privés ne se voient pas.
2. `forget` laissait le texte dans le fichier. `secure_delete` seul ne suffit pas : sur quarante bases
   tirées au hasard, une gardait encore des morceaux de réponse. `forget` lance donc aussi `VACUUM` ;
   sur deux cents bases, plus aucune trace. Une réponse périmée n'a que `secure_delete` : une trace
   peut rester jusqu'à un `forget`, et la docstring le dit.

Entrées ordinaires rejouées en JavaScript après correction :

| Demande | Sortie |
|---|---|
| question, puis la même | payée, puis resservie |
| la même avec `seed: undefined` | resservie |
| la même avec `stop: null` | payée |
| une date, la même date, une autre date | payée, resservie, payée |
| image en base64, puis une autre | payée, payée |
| Buffer « A », puis « B » | payée, payée |
| adresse (objet URL) ; outils décrits en JSON ; texte seul ; liste | payées |
| `temperature: 1.0`, puis `1` | payée, resservie |
| copie par `structuredClone` | resservie |
| Uint8Array, File, BigInt, outil portant une fonction, instance de classe | TypeError, aucun appel |

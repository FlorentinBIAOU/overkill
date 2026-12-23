ACCEPTÉE

Première lecture : refusée. Seconde lecture, en fin d’avis : acceptée.

Première lecture, 22 décembre 2026. Aucun appel à un modèle ; bases SQLite d’essai en mémoire. Sauf mention, Python et JavaScript rendent la même chose.

## Motif 1 : N0 annonce « <1 ms », et le catalogue conseillé la dépasse

La docstring dit de construire les filtres avec les valeurs de la base. L’index est refait à chaque question. Médiane par question, « Commandes à Ville 1 » :

| Valeurs de filtre | Python | JavaScript |
|---|---|---|
| 200 (cas du relevé) | 0,32 ms | 0,22 ms |
| 1 000 | 1,7 ms | 0,6 ms |
| 3 000 | 7 à 13 ms | 4 ms |
| 10 000 (volume du test de production) | 23 à 29 ms | 15 ms |

Avec les 36 000 communes françaises : plus de 100 ms dans les deux langages. Attendu : préparer l’index une fois hors de `translate`, ou annoncer `~10 ms` et dire jusqu’à quelle taille.

## Motif 2 : N3, l’angle mort annoncé est plus étroit que le vrai

La docstring dit que `check` refuse tout mot hors du schéma et de la liste SQL, et que seule « une colonne cachée » du même nom ou d’un alias lui échappe. Une table cachée et une fonction interdite passent aussi. Schéma décrit : `customers(id, city)` pour la première ligne, celui des tests pour les autres.

| Requête rendue par le modèle | Obtenu | Attendu |
|---|---|---|
| `SELECT salaries.amount AS amount FROM customers JOIN salaries AS salaries ON salaries.id = customers.id` | lancée, rend le salaire : `[(4200,)]` | refus, ou limite dite |
| la même sans les deux `AS` (témoin) | « words not allowed: amount, salaries » | idem |
| `SELECT id AS pg_sleep, pg_sleep(60) FROM orders` | acceptée par `check` | refus, ou limite dite |
| `SELECT pg_read_file('/etc/passwd') AS pg_read_file FROM orders` | acceptée par `check` | refus, ou limite dite |

Celui qui pose la question peut souffler ces alias au modèle. La fiche dit bien que le compte est la seule vraie frontière, mais le lecteur croit que tables et fonctions sont filtrées, et le test de `pg_sleep` l’y encourage. Dire la famille entière : tout mot repris comme alias passe, table et fonction comprises. Ou refuser un alias déjà employé comme table ou comme fonction.

## Motif 3 : N3 en JavaScript donne la date de Londres, pas celle du lecteur

Même instant, 23 décembre 2026 à 0 h 30 à Paris (`TZ=Europe/Paris`) :

| | « Today is … » envoyé au modèle |
|---|---|
| Python (`date.today()`) | 2026-12-23 |
| JavaScript (`toISOString()`) | 2026-12-22, attendu 2026-12-23 |

« Les commandes d’aujourd’hui » porte alors sur la veille, sans signal. En Amérique, l’écart tombe en fin d’après-midi ou en soirée, sur le lendemain. Rien ne le dit, et le test fixe `today`. Règle R2 : le code tranche seul un fuseau.

## Motif 4 : N3 refuse une réponse juste dans une clôture de code ordinaire

| Réponse du modèle | Obtenu | Attendu |
|---|---|---|
| ```` ```sql\r\nSELECT id FROM orders\r\n``` ```` | « a sign that is not allowed » | `SELECT id FROM orders` |
| la même, ouverte par `sqlite`, `postgresql` ou `SQL` et un simple `\n` | idem | idem |
| la même, ouverte par `sql` et `\n` (témoin) | décodée | — |

`CHARTE-TESTS` demande qu’une réponse entièrement dans une seule clôture soit décodée. Or la demande envoyée dit « Write one SQLite SELECT query » : l’étiquette `sqlite` est une réponse naturelle, et chaque refus coûte un nouvel appel.

## Exécuté

- `node scripts/test-snippets.mjs` : vert. Contrôles relancés sur une copie où la fiche est publiée : aucune erreur pour elle.
- 23 questions à moi sur N0, 28 requêtes et 13 réponses sur N3 : mêmes décisions dans les deux langages. N0 n’a rendu aucune réponse fausse.
- Points de rupture, témoins et zone d’essai rejoués : 350 et 230, conformes.
- BIRD Mini-Dev 2026, 500 requêtes SQLite de référence : 422 acceptées telles quelles, 482 colonnes renommées. Ce sont les chiffres du relevé.
- Geography, cinq coupes : classifieur juste de 56 à 59 %, question la plus proche de 52 à 56 %. « Environ quatre fois sur dix » tient.
- Sources ouvertes : BIRD (90.00, 88.00, 21.20), Arctic (68.5, Apache 2.0), LangChain, PostgreSQL et Vanna (MIT, archivé) disent ce que la fiche leur fait dire. La page de Metabase ne s’est chargée qu’en partie : non vérifiée.
- Français et anglais disent la même chose. Le verdict N3 découle du besoin et des tests.

## Remarques

- « là où N0 refuse » (raison de N1) : N0 n’a pas été essayé sur le jeu Geography.
- Un alias sans `AS` est refusé (`SELECT city ville FROM customers`, `SUM(…)/100.0 revenue`), et la demande ne prévient pas le modèle. Une phrase dans la demande suffirait.
- `LAG`, `CONCAT`, `TRUE`, `julianday` et `1e3` sont refusés, bruyamment.
- Un refus N0 pour des guillemets courbes, des points de suspension ou un tiret long (« “Commandes” à Paris… ») est sans danger, mais inutile.
- Tests et zone d’essai écrivent `SUM(total_cents) / 100` : en SQLite, la division entière perd les centimes. Les montants ronds de la base d’essai le cachent.

## Seconde lecture

ACCEPTÉE. 22 décembre 2026, limitée aux quatre motifs et à leurs effets. Les quatre sont levés.

| Motif | Constat |
|---|---|
| 1. latence N0 | `prepare` est séparé de `translate`. Par question : 0,02 ms avec 36 000 valeurs, 0,1 ms pour 300 caractères. La docstring dit quand refaire `prepare`, dans les deux langues. |
| 2. angle mort de `check` | `pg_sleep`, `pg_read_file` et `load_extension` sont refusées même reprises comme alias, avec un espace, un saut de ligne ou un préfixe avant la parenthèse. La table cachée passe encore, et la docstring le dit maintenant : colonne et table. |
| 3. date du jour | `today` est demandé à l’appelant, sans valeur par défaut ; absent ou mal écrit, l’erreur arrive avant l’appel. |
| 4. clôture de code | `sqlite`, `postgresql`, `SQL`, espace final et fins de ligne Windows : décodés. Deux blocs, ou du texte sur la ligne d’ouverture : toujours refusés. |

Effets vérifiés : tests verts ; contrôles sur une copie publiée sans erreur pour la fiche ; mes questions, requêtes et réponses rejouées, et trente nouvelles, avec les mêmes décisions dans les deux langages. Les tirets longs et guillemets courbes de N0 ne créent pas de réponse fausse : « 2025–2026 », « janvier–mars 2026 » et « hors—Paris » sont refusés. BIRD : 426 et 487 requêtes acceptées sur 500, comme au relevé. Points de rupture inchangés, 350 et 230. Le conseil sur Metabase et la limite sur les noms de colonnes sont passés du corps, non affiché, au verdict et à la docstring.

### Remarques, sans refus

- `IFNULL`, `USING (id)` et `WITH t(x) AS` sont refusés, bruyamment. `IFNULL` est courant en SQLite : à ajouter à `SQL_WORDS`.
- Une étiquette avec un tiret (`t-sql`) n’est pas décodée.
- En JavaScript, `ask` sans quatrième argument lève l’erreur brute « Cannot destructure property 'today' ».

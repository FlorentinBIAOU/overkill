ACCEPTÉE

Première lecture : refusée. Seconde lecture, en fin d’avis : acceptée.

Première lecture, 22 décembre 2026. Secrets inventés. Sauf mention, Python et JavaScript rendent la même chose.

## Motif 1 : le rapport recopie un secret rangé dans une liste

| Entrée | Obtenu | Attendu |
|---|---|---|
| YAML `session:⏎  secrets:⏎    - e9XUfkRvzsKj2BFzYRDleBvMzqaWdi5hFsbpyS2ZvzU=` | `key: "e9XUfkRvzsKj2BFzYRDleBvMzqaWdi5hFsbpyS2ZvzU"`, « empty value » | `session.secrets`, sans la valeur |
| JSON `{"keys":["dGhpcy1pcy1hLXNlY3JldC1rZXktMDE="]}` | `key: "dGhpcy1pcy1hLXNlY3JldC1rZXktMDE"` | `keys` |
| .env, clé PEM collée sans guillemets, dernière ligne `c2VjcmV0VmFsdWUx0=` | `key: "c2VjcmV0VmFsdWUx0"` | ligne non lue, sans texte |

Le code prend un élément de liste pour un `NOM=valeur` de Compose, et le « = » final du base64 pour l’affectation. Sur 2 000 secrets aléatoires de 32 octets en base64 (la forme de `openssl rand -base64 32`), 426 sont recopiés. Le verdict dit « sans jamais recopier la valeur » et la docstring « never a value ». Sa réserve ne couvre que le secret écrit « à la place d’un nom de clé », pas une valeur à sa place normale. `test_le_rapport_ne_recopie_jamais_une_valeur` n’essaie aucune liste. Pistes : ne lire les paires que sous `environment`, et ne jamais citer un nom sans valeur issu d’une liste ou d’une ligne orpheline.

## Motif 2 : en JavaScript, un .env Windows qui commence par un commentaire n’est pas lu

| Entrée | Python | JavaScript |
|---|---|---|
| `# prod\r\nDEBUG=true\r\nSECRET_KEY=changeme\r\n` | DEBUG et SECRET_KEY signalés | 0 réglage lu, « no setting read » |
| `; c\r\n[db]\r\npassword = admin\r\n` | password signalé | 0 réglage lu, « no setting read » |
| `# Production\r\nDATABASE_URL=…\r\nDEBUG=true\r\n`, DATABASE_URL attendue | DEBUG signalé | DATABASE_URL « expected setting is absent », alors qu’elle est là |

Dans l’expression qui choisit le format, `.` s’arrête à `\r` en JavaScript : le fichier part à l’analyseur YAML. Avec des fins de ligne `\n`, tout est juste. Le test d’encodage essaie `\r\n`, mais sans commentaire en tête.

## Motif 3 : un secret bien rangé est déclaré absent

| Entrée, avec `DB_PASSWORD` attendue | Obtenu | Attendu |
|---|---|---|
| Kubernetes `- name: DB_PASSWORD` + `valueFrom: secretKeyRef` | « expected setting is absent » | `skipped` : « value set outside this file » |
| Compose, liste : `- DB_PASSWORD` (repris de la machine) | « expected setting is absent » | idem |
| Compose, table : `DB_PASSWORD:` (repris de la machine) | « empty value » | idem |

Ce sont les écritures ordinaires de qui ne met pas son mot de passe dans le fichier. La raison rendue est fausse (R14), et la docstring promet que ces valeurs figurent dans `skipped`.

## Motif 4 : le point de rupture mis en avant est un défaut réparable

`secret1234` passe parce que la liste exige le mot exact. `admin123`, `secret1`, `root123` et `password123` passent aussi : accepter des chiffres après le mot suffit (R5). La raison de N1 dit que « secret1234 » n’est faux « que par ce que vous savez de vos serveurs » : non, il est devinable à la lecture, comme `secret`, que le code signale. L’exemple de l’ancienne base est, lui, une vraie limite.

## Motif 5 : des variantes ordinaires passent en silence

| Entrée | Obtenu | Témoin signalé |
|---|---|---|
| `APP_ENV=local` (valeur du .env d’exemple de Laravel) | rien | `APP_ENV=dev` |
| `DB_PASS=admin` | rien | `DB_PASSWORD=admin` |
| `DB_PASSWORD=${A:-${B:-admin}}` (forme imbriquée décrite par la page Compose citée) | rien, ni dans `skipped` | `${B:-admin}` |

Les noms et les formes sont connus du code. La docstring n’avertit que des interrupteurs « sous un nom qu’il ne connaît pas ».

## Motif 6 : « ~10 ms » ne tient pas sur un long YAML ou JSON

Meilleures mesures, sur YAML : 500 réglages, 15 ms en Python ; 3 000, 92 ms en Python et 39 ms en JavaScript ; 9 000, 316 ms et 71 ms. Machine chargée, trois à quatre fois plus. Le code accepte 10 000 réglages. Le relevé n’a mesuré que de petits fichiers. Annoncer `~100 ms`, ou abaisser le plafond.

## Exécuté

- `node scripts/test-snippets.mjs` : vert. Contrôles relancés sur une copie où la fiche est publiée : aucune erreur pour elle.
- 69 fichiers à moi (.env, INI, TOML, Compose, Kubernetes, Spring, Symfony, JSON) et 26 entrées longues ou hostiles, dans les deux langages. Zone d’essai rejouée en français et en anglais.
- Point de rupture et témoins : conformes à la fiche.
- Sources ouvertes : elles disent ce que la fiche leur fait dire. `MINIO_ROOT_PASSWORD=secret1234` est bien dans le fichier de Supabase.
- Essai de Django non rejoué (aucune installation permise). Son code source confirme que W020 ne vise qu’une liste d’hôtes vide.
- Français et anglais disent la même chose. Le verdict N0 reste le bon choix.

## Remarques

- JavaScript : une valeur contenant 30 000 espaces d’affilée prend de 0,3 à 1,4 s, et quatre fois plus quand on double ; Python reste sous 2 ms.
- `{{ .Values.image }}` (gabarit Helm) : refusé en Python, « image.[object Map] » en JavaScript. `.inf` : « empty value » en JavaScript seulement.
- `DB_SSL=false`, `GIT_SSL_NO_VERIFY=true` et `REDIS_HOST=::1` passent.
- Dans un INI, une clé en majuscules présente dans deux sections est dite « set twice ». La docstring annonce que les sections sont ignorées.

## Seconde lecture

ACCEPTÉE. 22 décembre 2026, limitée aux six motifs et à leurs effets. Les six sont levés.

| Motif | Constat |
|---|---|
| 1. secret recopié | Le rapport ne rend plus que des numéros de ligne et les noms passés dans `required`. Mes trois entrées ne rendent plus rien du fichier. Le test essaie 2 000 secrets à dix places, dans les deux langages. |
| 2. .env Windows en JavaScript | Commentaire en tête, section INI, marque d’ordre des octets, guillemets sur deux lignes, YAML et JSON en `\r\n` : lus, mêmes lignes dans les deux langages. |
| 3. secret rangé ailleurs | `valueFrom`, nom seul et valeur nulle de Compose, secrets ECS et GitHub Actions : dans `skipped`, sans « absent ». |
| 4. point de rupture réparable | `secret1234`, `admin123`, `root123`, `Password1!` sont signalés. Le point de rupture est l’ancienne base, une vraie limite ; la raison de N1 est corrigée dans les deux langues. |
| 5. variantes muettes | `APP_ENV=local`, `DB_PASS=admin` et les valeurs par défaut imbriquées sont signalées. |
| 6. latence | « ~100 ms » et plafond de 2 000 réglages : 84 ms en Python au relevé, 183 ms chez moi sur une machine chargée. |

Exécuté : tests verts ; contrôles sur une copie publiée sans erreur pour la fiche ; mes entrées de la première lecture rejouées ; 40 nouvelles ; 3 000 fichiers tirés au hasard, comparés entre les deux langages. Sur les 88 écarts, ceux que j’ai lus viennent de fichiers mal formés (première ligne illisible) ou d’une clé YAML répétée. Soixante-quinze lignes utiles par extrait, la limite.

### Remarques, sans refus

- Python recompte les lignes depuis le début à chaque ligne : un .env de 100 000 lignes de commentaires prend 17 s, contre 0,06 s en JavaScript. Sans effet sur un fichier ordinaire.
- Un YAML dont la racine est une liste d’alias imbriqués échappe au plafond : six étages prennent 1 à 2 s, et chaque étage multiplie par dix. À savoir si le fichier vient d’un inconnu.
- Un YAML au-delà du plafond est analysé en entier avant d’être refusé : 0,6 s en Python pour 9 000 réglages. Le relevé le dit, pas la page.
- `${DB_PASSWORD:admin}` (défaut à la façon de Spring) : rangé dans `skipped`, le défaut n’est pas contrôlé.

## Relecture de l'accélération, 25 décembre 2026

ACCEPTÉE. Relu : le commit 4450fed seulement, ancienne version contre nouvelle.

- Python, ancien contre nouveau : 20 006 fichiers tirés au hasard à graine fixe (.env, INI, YAML, marque d'ordre, \r\n, \r seul, valeurs sur plusieurs lignes, guillemet ouvert, accolades imbriquées). Rapports identiques.
- Motif `ELSEWHERE` : les 349 525 chaînes de zéro à neuf signes parmi « $ { } a » donnent le même remplacement.
- Python contre JavaScript : 1 610 écarts, dont 766 sur des fichiers lus ligne à ligne, tous avec une espace insécable ; les autres passent par les deux lecteurs YAML. Les sorties Python étant inchangées, aucun ne vient de ce commit.
- État : `number` et `end` sont des entiers propres à chaque appel.
- Gain : 100 000 lignes de commentaires, 3,52 s avant, 0,07 s après ; 32 000 accolades ouvertes, 2,28 s puis 0,19 s ; suite Python, 11,0 puis 3,9 s. La remarque du premier avis sur le recomptage des lignes est levée.
- Tests non modifiés, 103 réussis. Dans ma copie de l'ancienne version, le test de parité échoue : le module `yaml` est introuvable hors du dépôt.
- Longueur de `n0.py` : 75 lignes utiles.
- `node scripts/test-snippets.mjs` sur la fiche : vert. `check-raisons`, `check-chiffres-tenus`, `check-longueur-rupture` : verts.

Remarque : le motif JavaScript garde l'ancienne écriture ; 32 000 accolades ouvertes y prennent 0,41 s.

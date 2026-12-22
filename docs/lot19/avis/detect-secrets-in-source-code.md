ACCEPTÉE

Seconde lecture, 22 décembre 2026, limitée aux points refusés et à leurs effets.

## Revérifié

- Tests de la fiche : verts dans les deux langages.
- Les huit écritures refusées rendent toutes `named-value` : docker-compose, Dockerfile, commentaire final (.env et YAML), `docker run -e`, `--password=`, `define(…)`, accents graves. `DB_PASS=` et `Bearer` sont vus aussi. Elles sont dans les tests des deux langages.
- Sept autres écritures à moi sont vues : `ARG API_TOKEN=`, `set DB_PASSWORD=`, `PGPASSWORD=… psql`, une chaîne de connexion à virgules, une liste JSON `["DB_PASSWORD=…"]`, etc.
- 52 lignes comparées : sorties identiques en Python et en JavaScript.
- La docstring dit maintenant, dans les deux langues, ce qui reste non vu, et un test le tient.

## Nouvelles fausses alertes

Lignes signalées avant puis après la correction, extrait Python, sur du code réel :

| Corpus | Lignes lues | Avant | Après |
|---|---|---|---|
| `src` et `scripts` de ce dépôt | 8719 | 0 | 0 |
| `/usr/lib/python3` | 1128307 | 77 | 167 |
| `node_modules` (9019 fichiers) | 826071 | 36 | 209 |

Dans l’échantillon tiré au hasard, les ajouts viennent surtout de vecteurs de test de passlib (`("password", "$sha1$…")`) et des traductions chinoises et japonaises d’axe-core (`"pass": "…"`, sans espace). La hausse est réelle mais reste rare au regard du volume, et `connect(password=cfg.db1)` ou `def f(token=token1):` ne sont pas signalés. Aucun motif de refus.

## Remarques

- `dbPass = "…"` n’est pas vu : « pass » n’est reconnu que s’il ne suit pas une lettre. La docstring ne le dit pas.
- Nouvelles alertes possibles sur `password=password1 if a else b`, `?token=abc12345&x=1` dans une URL, `pass=1234567` dans une sortie de tests, `first_pass=second1`, `form.add('password', 'string2')`.

---

# Ancien avis, 22 décembre 2026 (première lecture) : REFUSÉE

### Motif : des mots de passe ordinaires, derrière un nom parlant, passent sans un mot

La fiche dit qu’une valeur passe quand elle n’a « ni format connu ni nom parlant », et la docstring donne ce que la seconde règle ne signale pas : moins de six caractères, une espace ou un guillemet, ou une valeur sans guillemets et sans chiffre. Les entrées ci-dessous n’entrent dans aucune de ces exceptions. Le mot de passe est inventé ; les sorties sont les mêmes en Python et en JavaScript.

| Entrée | Obtenu | Attendu |
|---|---|---|
| `DB_PASSWORD=Marseille13!` (témoin) | `named-value` | `named-value` |
| `      - DB_PASSWORD=Marseille13!` (liste `environment` de docker-compose) | `[]` | `named-value` |
| `ENV DB_PASSWORD=Marseille13!` (Dockerfile) | `[]` | `named-value` |
| `DB_PASSWORD=Marseille13! # base de prod` | `[]` | `named-value` |
| `  password: Marseille13!   # prod` (YAML) | `[]` | `named-value` |
| `docker run -e MYSQL_ROOT_PASSWORD=Marseille13! mysql` | `[]` | `named-value` |
| `mysql --password=Marseille13!` | `[]` | `named-value` |
| `define('DB_PASSWORD', 'Marseille13!');` (WordPress) | `[]` | `named-value`, ou limite dite |
| un mot de passe entre accents graves, après `const password =` | `[]` | `named-value`, ou limite dite |

Règles enfreintes : R1 (le point de rupture n’est pas la première chose qui casse), R2 (sortie fausse et silencieuse sur une entrée ordinaire), R5 (la règle sans guillemets exige que la ligne entière soit `NOM=valeur` : accepter un préfixe et un commentaire final règle une bonne part des cas). Seul un commentaire du code mentionne cette contrainte de ligne entière ; ni la fiche ni la docstring ne la disent.

Le verdict est touché : il préfère cette règle à Gitleaks seul parce qu’elle « attrape » les mots de passe choisis à la main, ce qui est faux pour ces écritures.

**Pour lever le refus :** traiter au moins docker-compose, Dockerfile et le commentaire final, dire dans la docstring ce qui reste non vu, et mettre ces lignes dans les tests des deux langages.

### Exécuté

- `node scripts/test-snippets.mjs <id>` (vert), les contrôles du dépôt (rien sur cette fiche), la zone d’essai en français et en anglais, et mes entrées dans les deux langages.
- Vingt-huit lignes à moi, parité complète sur les valeurs signalées.
- L’historique entier de ce dépôt, lu par tranches de commits : 33 signalements dans chaque langage, même répartition par règle.
- Gitleaks 8.30.1, le binaire déjà téléchargé par le rédacteur, sur cinq lignes : seul le faux jeton GitHub est signalé. L’affirmation du verdict sur ses règles par défaut tient. Il manque aussi la ligne docker-compose.
- Sources ouvertes : Gitleaks (README et version), Betterleaks, detect-secrets. Elles disent ce que la fiche leur fait dire.

### Remarques

- `DB_PASS=…` et `Authorization: Bearer …` ne sont pas signalés non plus ; « pass » mériterait d’entrer dans la liste des noms.
- Je n’ai pas rejoué la colonne detect-secrets du relevé.

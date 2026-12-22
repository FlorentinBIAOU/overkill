REFUSÉE

## Motif : des mots de passe ordinaires, derrière un nom parlant, passent sans un mot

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

## Exécuté

- `node scripts/test-snippets.mjs <id>` (vert), les contrôles du dépôt (rien sur cette fiche), la zone d’essai en français et en anglais, et mes entrées dans les deux langages.
- Vingt-huit lignes à moi, parité complète sur les valeurs signalées.
- L’historique entier de ce dépôt, lu par tranches de commits : 33 signalements dans chaque langage, même répartition par règle.
- Gitleaks 8.30.1, le binaire déjà téléchargé par le rédacteur, sur cinq lignes : seul le faux jeton GitHub est signalé. L’affirmation du verdict sur ses règles par défaut tient. Il manque aussi la ligne docker-compose.
- Sources ouvertes : Gitleaks (README et version), Betterleaks, detect-secrets. Elles disent ce que la fiche leur fait dire.

## Remarques

- `DB_PASS=…` et `Authorization: Bearer …` ne sont pas signalés non plus ; « pass » mériterait d’entrer dans la liste des noms.
- Je n’ai pas rejoué la colonne detect-secrets du relevé.

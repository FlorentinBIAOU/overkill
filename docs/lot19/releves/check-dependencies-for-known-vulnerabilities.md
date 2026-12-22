# check-dependencies-for-known-vulnerabilities — relevé du rédacteur

Tests : `content/snippets/check-dependencies-for-known-vulnerabilities/n0.test.{py,js}`, 23 en Python
(dont la parité), 22 en JavaScript. Le service est un double ; le client par défaut est testé avec un
transport remplacé. Verdict N0, `data_egress: third-party`. Aucune dépendance ajoutée.

| # | Où | Affirmation | Statut | Test |
|---|---|---|---|---|
| 1 | N0 breaking_point | « pillow-simd » revient sans avis | démontrée contre le double ; observée sur OSV.dev (ligne 6 ci-dessous) | point de rupture : un fork… |
| 2 | N0 breaking_point, témoin | « pillow » 9.0.0 est signalé | idem (ligne 7) | point de rupture : témoin |
| 3 | scenario, docstring | 4.2.9 précède 4.2.28, le code ne compare rien | démontrée | le code ne compare aucune version |
| 4 | docstring | « rien trouvé » et « pas regardé » distincts | démontrée | ligne sans version exacte, verrou illisible, service muet, pages sans fin, vide |
| 5 | docstring | un avis déjà trouvé est conservé | démontrée | une panne au second lot |
| 6 | docstring | nom inconnu : réponse vide | démontrée (ligne 10) | un nom inconnu d'OSV |
| 7 | regulatory | noms et versions seuls partent | démontrée | le client par défaut |
| 8 | verdict | « npm audit », « pip-audit », « osv-scanner » font ce contrôle | non exécutés ici : lus dans leur documentation | — |
| 9 | docstring | un registre se reconnaît à « nom/-/nom-version.tgz », toute autre adresse est `address-not-recognised` | démontrée | une archive de registre est vérifiée ; une autre adresse n'est jamais dite vérifiée |
| 10 | docstring | `skipped` donne la ligne du fichier | démontrée | le numéro est celui de la ligne du fichier |
| 11 | N1 à N3 | raisons de fermeture | non testables : raisonnement et date d'un avis, cité dans `sources` | — |

## Dix entrées ordinaires

Exécutées avec l'extrait Python sur le vrai OSV.dev le 22 décembre 2026 (entrée tronquée à
160 caractères, trois identifiants au plus affichés). Sorties d'avant la correction : `entry N` se dit
maintenant `line N`, et `not-from-a-registry` se dit `address-not-recognised` ou `local-folder`.

```
1 | "Django==4.2.9\nrequests==2.31.0\nasgiref==3.8.1\n" | {"decision": "affected", "checked": 3, "affected": [{"name": "Django", "version": "4.2.9", "ids": ["GHSA-2mcm-79hx-8fxw", "GHSA-33mw-q7rj-mjwj", "GHSA-3h9f-r86x-qvjx", "... 92 au total"]}, {"name": "requests", "version": "2.31.0", "ids": ["GHSA-9hjg-9r4m-mvj7", "GHSA-9wx4-h78v-vm56", "GHSA-gc5v-m9x4-r6x2", "... 6 au total"]}], "skipped": []}
2 | "# web\nuvicorn[standard]==0.30.0  # serveur\nflask_cors==3.0.0\n" | {"decision": "affected", "checked": 2, "affected": [{"name": "flask_cors", "version": "3.0.0", "ids": ["GHSA-43qf-4rqw-9q2g", "GHSA-7rxf-gvfg-47g4", "GHSA-84pr-m4jr-85g5", "... 12 au total"]}], "skipped": []}
3 | "-r base.txt\nrequests>=2.0\nflask\n" | {"decision": "incomplete", "checked": 0, "affected": [], "skipped": [{"entry": "entry 1", "reason": "not-an-exact-pin"}, {"entry": "entry 2", "reason": "not-an-exact-pin"}, {"entry": "entry 3", "reason": "not-an-exact-pin"}]}
4 | "urllib3==1.26.4 \\\n    --hash=sha256:aaaa \\\n    --hash=sha256:bbbb\n" | {"decision": "affected", "checked": 1, "affected": [{"name": "urllib3", "version": "1.26.4", "ids": ["GHSA-2xpw-w6gg-jr37", "GHSA-34jh-p97f-mpxf", "GHSA-38jv-5279-wg99", "... 22 au total"]}], "skipped": []}
5 | "pywin32==306 ; sys_platform == \"win32\"\ndjango==4.2.*\n" | {"decision": "incomplete", "checked": 1, "affected": [], "skipped": [{"entry": "entry 2", "reason": "not-an-exact-pin"}]}
6 | "pillow-simd==9.0.0.post1\n" | {"decision": "none-reported", "checked": 1, "affected": [], "skipped": []}
7 | "pillow==9.0.0\n" | {"decision": "affected", "checked": 1, "affected": [{"name": "pillow", "version": "9.0.0", "ids": ["GHSA-22hg-r758-rrw9", "GHSA-254f-3936-288h", "GHSA-27h8-gf7j-v5hc", "... 89 au total"]}], "skipped": []}
8 | "{\"lockfileVersion\": 3, \"packages\": {\"\": {\"name\": \"app\"}, \"node_modules/express\": {\"version\": \"4.17.1\", \"resolved\": \"https://registry.npmjs.org/express/-/express" | {"decision": "affected", "checked": 3, "affected": [{"name": "express", "version": "4.17.1", "ids": ["GHSA-qw6h-vgh9-j6wx", "GHSA-rv95-896h-c2vc"]}, {"name": "@babel/traverse", "version": "7.23.0", "ids": ["GHSA-67hx-6x53-jw92"]}], "skipped": [{"entry": "node_modules/ma-lib", "reason": "not-from-a-registry"}]}
9 | "{\"name\":\"app\",\"dependencies\":{\"lodash\":\"^4.17.20\"}}" | {"decision": "incomplete", "checked": 0, "affected": [], "skipped": [{"entry": "file", "reason": "file-not-read"}]}
10 | "acme-billing-interne==2.0.0\n" | {"decision": "none-reported", "checked": 1, "affected": [], "skipped": []}
```

La ligne 6 donne le point de rupture : réponse identique à celle d'une version saine.

## Correction après la relecture E

Rejoué sur le vrai OSV.dev le 22 décembre 2026, dans les deux langages, sorties identiques :

| Entrée | Décision | Non vérifié |
|---|---|---|
| archive de GitLab, « /-/archive/ » (motif 1) | incomplete | address-not-recognised |
| lodash sur GitHub Packages (motif 2) | incomplete | address-not-recognised |
| git+ssh | incomplete | address-not-recognised |
| lien vers `packages/atelier` | incomplete | local-folder, deux fois |
| lodash 4.17.20 : npmjs, yarnpkg avec `#`, sans adresse, sous un alias | affected | rien |
| @babel/traverse 7.23.0 : adresse simple, puis en `%2f` | affected | rien |
| next 15.0.0-rc.0 | affected | rien |
| is-odd 3.0.1 | none-reported | rien |
| `package-lock.json` de ce dépôt | affected, 574 versions vérifiées | rien |
| pip-compile replié, `flask>=2` à la ligne 8 | affected | line 8 |
| commentaire fini par « \\ », puis jinja2 3.1.2 | affected | rien |
| django 4.2.9 et requests, uvicorn et flask_cors, pillow, torch +cu118 en CRLF | affected | rien |
| `--index-url` puis idna 3.7 | affected | line 1 |
| `-r`, `>=`, sans version, `==4.2.*` | incomplete | chaque ligne |
| pillow-simd 9.0.0.post1 | none-reported | rien |

Trouvé en rejouant : une ligne de commentaire finie par « \\ » avalait la ligne suivante, sans rien
dire. Le découpage suit maintenant celui de pip (`preprocess`, comparé sur quatre cas).

## Limites connues

- `ids` compte des identifiants, pas des failles (doublons GHSA et PYSEC) ; les versions corrigées
  ne sont pas rendues.
- Un `package-lock.json` de version 1 est refusé (`file-not-read`).
- Un registre dont l'adresse a une autre forme (GitHub Packages) sort en `address-not-recognised` :
  dit dans la docstring. L'hôte n'est pas contrôlé, seule la forme de l'adresse l'est.
- `===` et `==2.0.1,<3` sortent en `not-an-exact-pin` : signalés, non vérifiés.
- yarn, pnpm, Poetry, uv : non lus. Leurs lignes sortent en `not-an-exact-pin` ou `file-not-read`.

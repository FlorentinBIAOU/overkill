REFUSÉE

# check-dependencies-for-known-vulnerabilities — relecture E

Suites Python et JavaScript de la fiche relancées : vertes. Contrôles du dépôt relancés : aucune
erreur sur cette fiche. Scripts de relecture hors dépôt.
Trente et un fichiers soumis au vrai OSV.dev dans les deux langages. Le réseau a coupé trois fois en
Python : chaque fois « service-not-read », décision « incomplete », comme promis. Hors ces coupures,
décisions identiques. Toutes les sources ouvertes ; la date de CVE-2025-13473 (3 février 2026) et le
refus de 1001 questions (« too many queries ») sont exacts.

## Motif 1 : un paquet pris hors du registre est déclaré vérifié et sans avis

La fiche promet que « rien trouvé » et « pas regardé » restent distincts, et qu'« un paquet installé
depuis git ou un dossier » figure dans `skipped`. Le code reconnaît un registre à la présence de « /-/ »
dans l'adresse. Les archives de GitLab contiennent aussi « /-/ ».

Entrée, dans un `package-lock.json` :

    "node_modules/ma-lib": {"version": "1.0.0",
      "resolved": "https://gitlab.com/groupe/ma-lib/-/archive/v1.0.0/ma-lib-v1.0.0.tar.gz"}

- Obtenu, Python et JavaScript : `none-reported`, `checked: 1`, `skipped: []`.
- Attendu : `incomplete`, avec `not-from-a-registry` pour `node_modules/ma-lib`.

C'est la confusion que l'extrait existe pour éviter, et elle est silencieuse.

## Motif 2 : la raison rendue est fausse pour un registre dont l'adresse n'a pas « /-/ »

Entrée : `"resolved": "https://npm.pkg.github.com/download/lodash/4.17.20/abc"`, forme des adresses de
GitHub Packages, qui est un registre npm.

- Obtenu : `incomplete`, raison `not-from-a-registry`. Le même lodash 4.17.20 pris sur
  registry.npmjs.org est signalé, avec quatre avis.
- Attendu : le paquet est vérifié, ou la raison dit seulement ce que le code a constaté (règle R14),
  par exemple une adresse non reconnue.

Le relevé connaît ce cas (« Limites connues ») ; ni la fiche ni la docstring ne le disent au lecteur.

Piste commune : reconnaître la forme complète d'une archive de registre (« /nom/-/nom-version.tgz »),
et nommer la raison d'après l'adresse, sans en déduire l'origine. Mettre les deux entrées dans les suites.

## Remarques

- `entry N` n'est pas un numéro de ligne quand des lignes `--hash` sont repliées : dans un fichier où
  `flask>=2` est à la ligne 6, le rapport dit `entry 3`. Sur un fichier de pip-compile, on ne retrouve
  pas la ligne. Le dire, ou compter les lignes du fichier.
- `django===4.2.9` et `flask==2.0.1,<3` sortent en `not-an-exact-pin` : signalé, donc sans danger.
- Écritures équivalentes d'une version (`4.2`, `4.2.0.0`, `v4.2.0`, `2.1.0+cu118`) et casse des noms :
  OSV rend les mêmes avis. Bon point.
- Point de rupture, témoin et verdict reproduits. Français et anglais disent la même chose.

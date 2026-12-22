# check-a-package-suggested-by-an-ai — relevé du rédacteur

Tests : `content/snippets/check-a-package-suggested-by-an-ai/n0.test.{py,js}`, 20 en Python, 19 en JavaScript
(le vingtième est la parité). Longueur : 75 lignes en Python, 75 en JavaScript.

| # | Où | Affirmation (citée) | Statut | Test |
|---|---|---|---|---|
| 1 | N0 breaking_point | « « jwt », sur PyPI depuis 2014, passe sans objection » | démontrée | point de rupture : jwt, ancien et suivi, passe |
| 2 | N0 breaking_point, témoin | « « fitz » […] une seule version publiée, donc une relecture demandée » | démontrée | point de rupture : témoin, fitz |
| 3 | verdict | « « react-codeshift » […] passe ces deux filtres et c'est sa version unique qui l'arrête » | démontrée | exister ne suffit pas, et un délai de quatre-vingt-dix jours seul non plus |
| 4 | docstring | première version lue parmi celles encore installables, pas dans `created` | démontrée | la première version est lue parmi celles… |
| 5 | docstring | `crossenv` : rien à installer | démontrée | un paquet que npm a retiré et remplacé… |
| 6 | docstring | `loadsh` attrapé, `preact` questionné | démontrée | un nom à une frappe d'un paquet connu… |
| 7 | regulatory | « seul le nom du paquet part » | démontrée | seul le nom part, chez le registre public |
| 8 | docstring | un registre muet n'approuve jamais | démontrée | un registre muet ou illisible n'approuve jamais |
| 9 | N1 unavailable_reason | un modèle statistique échouerait sur « jwt » | non testable : raisonnement sur les mêmes champs, pas une mesure | — |
| 10 | scenario, N3 | chiffres de l'étude | non testable : lus dans l'article, cités dans `sources` | — |
| 11 | risks.deterministic | `true` | à réponse du registre et date égales, même sortie ; le registre, lui, change | parité |

## Dix entrées ordinaires

Exécutées sur les vraies réponses de npm et de PyPI le 22 décembre 2026,
enregistrées une fois puis données aux deux langages : sorties identiques.
Colonnes : nom, registre, décision, raisons, première version, âge en jours,
versions, nom proche. Paquets déclarés connus : express, react, lodash, axios,
cross-env, @babel/core, express-rate-limit, uuid ; requests, pyjwt,
python-dotenv, scikit-learn, beautifulsoup4.

```
["express","npm","no-objection",[],"2010-12-29",5837,290,null]
["react-hook-form","npm","no-objection",[],"2019-03-20",2834,1107,null]
["react-codeshift","npm","review",["few-releases"],"2026-01-14",342,1,null]
["huggingface-cli","npm","missing",["no-release-to-install"],null,null,null,null]
["huggingface-cli","pypi","missing",["not-in-registry"],null,null,null,null]
["loadsh","npm","review",["deprecated-or-archived","close-to-known-name"],"2018-09-13",3022,4,"lodash"]
["crossenv","npm","missing",["no-release-to-install"],null,null,null,null]
["preact","npm","review",["close-to-known-name"],"2015-09-11",4120,293,"react"]
["babel-core","npm","review",["close-to-known-name"],"2015-02-15",4328,257,"@babel/core"]
["request","npm","review",["deprecated-or-archived"],"2011-01-22",5813,126,null]
["fs","npm","missing",["no-release-to-install"],null,null,null,null]
["node-uuid","npm","review",["deprecated-or-archived"],"2012-02-06",5433,14,null]
["react-hook-forms","npm","missing",["no-release-to-install"],null,null,null,null]
["express-rate-limiter","npm","no-objection",[],"2014-10-20",4446,16,null]
["@types/react","npm","no-objection",[],"2016-05-17",3871,718,null]
["JSONStream","npm","no-objection",[],"2011-09-23",5569,54,null]
["requests","pypi","no-objection",[],"2011-02-14",5790,160,null]
["request","pypi","missing",["not-in-registry"],null,null,null,null]
["jwt","pypi","no-objection",[],"2014-04-16",4633,18,null]
["fitz","pypi","review",["few-releases"],"2026-08-11",133,1,null]
["PIL","pypi","missing",["no-release-to-install"],null,null,null,null]
["bs4","pypi","no-objection",[],"2016-03-03",3946,3,null]
["sklearn","pypi","no-objection",[],"2015-07-15",4178,10,null]
["Flask_Login","pypi","no-objection",[],"2013-06-18",4935,25,null]
["Python.DotEnv","pypi","no-objection",[],"2014-09-08",4488,52,null]
["dotenv","pypi","no-objection",[],"2013-01-23",5081,5,null]
["crypto","pypi","no-objection",[],"2014-11-13",4422,16,null]
["uvicorn[standard]","pypi","unchecked",["not-a-bare-package-name"],null,null,null,null]
["react@18","npm","unchecked",["not-a-bare-package-name"],null,null,null,null]
```

Le point de rupture en découle : `jwt`, `crypto` (PyPI) et
`express-rate-limiter` sont anciens, publiés plusieurs fois, et ne sont pas ce
qu'on cherche d'ordinaire. `sklearn` et `dotenv` se disent dépréciés dans leur
description, pas dans l'état du projet : le code ne le voit pas.

## Réglages un jour ordinaire (R7)

Trois cents noms tirés au hasard (graine 19) parmi les 15 000 paquets PyPI les
plus téléchargés, les deux cents premiers déclarés connus : 277 sans objection,
22 à relire, 1 non lu. Raisons : 15 `few-releases`, 5 `first-release-recent`,
2 `deprecated-or-archived`, 1 `close-to-known-name` (`isolate` / `isodate`).
Côté npm (liste npm-high-impact), 83 noms sur 300 n'ont pas été lus, faute de
réponse à temps ; sur les 217 lus, 201 sans objection, 15 à relire, 1 sans
version. Mesure faite avant la dernière réduction du code, qui ne change que le
traitement des paquets remplacés par npm. Rien de cela n'est publié sur la page.

Latence : de une demi-seconde à deux secondes et demie par lecture avec `curl`,
d'où la classe « ~1 s ». Sous charge réseau, plusieurs lectures ont dépassé le
délai de dix secondes et sont revenues en `registry-not-read`, jamais en accord.

## Non testable, et pourquoi

- Que PyJWT soit « souvent » ce qu'attend `import jwt` : c'est l'usage que montre
  sa documentation ; aucune fréquence n'est mesurée.
- Les seuils de quatre-vingt-dix jours et de trois versions ne viennent d'aucune
  norme ; la docstring le dit.

## Infirmé, et ce que le code fait réellement

Rien ne reste infirmé. Une version intermédiaire ne reconnaissait un paquet
retiré par npm que si toutes ses versions portaient la marque : `crossenv` a
aussi un 1.0.0 et un 1.0.1, et passait en relecture. Corrigé : la version servie
décide.

## Défauts de production

Aucun connu. Non vu par le code, et dit : l'âge de la dernière version, le
contenu du paquet, les dépendances, la version demandée (`react@18` est refusé
comme nom), l'existence d'un paquet interne du même nom.

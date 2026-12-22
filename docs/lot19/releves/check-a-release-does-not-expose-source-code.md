# check-a-release-does-not-expose-source-code — relevé du testeur

Noms de test Python ; les jumeaux JavaScript portent le même nom. Aucun marquage.

| # | Où | Affirmation | Statut | Test |
|---|---|---|---|---|
| 1 | N0 breaking_point | « lib/pricing.js » écrit à la main part sans alerte | démontrée | test_point_de_rupture_un_original_sous_un_nom_ordinaire_passe |
| 2 | N0 breaking_point | témoin : mêmes lignes en .ts ou dans sourcesContent | démontrée | test_point_de_rupture_temoin_les_memes_lignes_en_ts_ou_dans_une_carte |
| 3 | docstring | cartes reconnues au contenu ; avec ou sans sourcesContent ; BOM toléré | démontrée | test_la_carte_…, test_une_carte_sans_…, test_la_marque_… |
| 4 | docstring | cartes base64 dans .js ou .css décodées ; non vus : liens, chaîne eval, carte indexée ou préfixée sous un autre nom que .map | démontrée | test_les_cartes_ecrites_…, test_non_vu_un_lien_…, test_non_vu_carte_indexee_… |
| 5 | docstring | ne cherche pas les secrets | démontrée | test_un_secret_en_dur_nest_pas_cherche |
| 6 | docstring | .git, .env, extensions de source signalés (vidéo .ts comprise) ; non vus : copies de sauvegarde, archives | démontrée | test_le_dossier_git_…, test_fichiers_…, test_extensions_de_source, test_non_vu_copies_… |
| 7 | risks | lecture seule, rien n'est écrit ; Python et JavaScript concordent | démontrée | test_un_dossier_est_lu_sans_etre_modifie, test_parite_… |
| 8 | raisons rendues | trop gros, lien, tube, droit refusé, dossier absent : « content not checked » | démontrée | test_ce_qui_nest_pas_lu_…, test_un_fichier_ou_un_dossier_…, test_production_rien_… |
| 9 | N0 production | vide, énorme, hostile, encodage, entrées ordinaires | démontrée | test_production_* |
| 10 | scenario | le cas Claude Code de mars 2026 | non testable : source InfoQ | — |
| 11 | verdict | npm n'écarte pas .env d'office | non testable en suite (lance npm) : documentation, et essai ci-dessous | — |

## Dix entrées ordinaires

Paquets et dossiers réellement installés ou construits sur la machine, plus un
projet d'essai (TypeScript compilé par esbuild avec `--sourcemap`, un `.env` factice).

| Entrée | Fichiers lus | Rendu (identique en Python et en JavaScript) |
|---|---|---|
| `node_modules/astro` | 1372 | 10 « source file, by its extension » (composants `.astro`) |
| `node_modules/zod` | 840 | 332 « source file, by its extension » (`src/*.ts`, publiés exprès) |
| `node_modules/ajv` | 466 | 106 « source file, by its extension », 106 « source map without original source » |
| `node_modules/yaml` | 233 | rien |
| `node_modules/vite` | 58 | rien |
| `node_modules/playwright-core` | 114 | rien |
| `node_modules/semver` | 53 | rien |
| `node_modules/debug` | 7 | rien |
| `site-packages/babel/` | 1140 | rien |
| `dist/` de ce dépôt (le site construit) | 407 | rien |
| projet d'essai, `npm pack` puis `tar -xzf` | 5 | `.env`, `out/a.js.map` (carte avec source), `src/pricing.ts` |

Le paquet du projet d'essai, fait par `npm pack` (npm 10.9.8) sans champ `files`,
contenait `.env`. Le code ne dit pas qu'un fichier signalé est une faute : zod et
astro publient leurs sources exprès. L'inverse est la limite : un original lisible
sous un nom ordinaire passe, ce qui donne le point de rupture.

## Outils écartés

- `npm pack --dry-run` : premier réflexe, cité dans le verdict ; il liste les
  noms et n'ouvre aucun fichier, donc ne dit pas ce que porte une carte.
- Gitleaks : cherche des secrets (« passwords, API keys, and tokens »), pas du code
  source ; complémentaire, cité en lecture. Non exécuté.

## Non testable, et pourquoi

- La qualité d'un modèle pour deviner ce qu'un auteur voulait publier.
- Le déroulé de la fuite de Claude Code : les comptes rendus divergent sur le
  mécanisme ; la fiche ne reprend que celui d'InfoQ. BleepingComputer a refusé la
  lecture (403), VentureBeat et TechRadar n'étaient pas joignables.

## Infirmé, et défauts de production

Aucun à la remise. Extraits raccourcis sous 75 lignes utiles : les cas rares ont
été retirés, et la docstring dit ce qui n'est plus vu (copies de sauvegarde,
archives, liens vers une carte, carte indexée ou préfixée, chaîne `eval`).

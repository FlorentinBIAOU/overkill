ACCEPTÉE

# Relecture D, 22 décembre 2026

## Exécuté

- `node scripts/test-snippets.mjs <id>` : vert. `check-figures`, `check-raisons` et `check-content` sont rouges dans le dépôt, mais aucune ligne ne vise cette fiche ; les autres contrôles de contenu sont verts. Zone d’essai exécutée en français et en anglais.
- Serveur PostgreSQL 17 jetable, créé dans mon dossier temporaire, sans port réseau, arrêté ensuite. Aucune base ni aucun conteneur existant n’a été touché. Schéma à moi : 22 tables et vues, des fonctions et une procédure, avec partition, droits par colonne, nom à espace, vue matérialisée, vues avec et sans `security_invoker`, RLS désactivée après coup, fonction `BEGIN ATOMIC`.
- SELECT, DELETE et INSERT tentés pour de bon avec `anon` et avec `authenticated`, puis comparés aux deux extraits. UPDATE n’a pas été tenté. Les seules ouvertures en lecture non signalées sont celles dont la condition nomme le visiteur, limite annoncée (voir la première remarque).
- Python et JavaScript rendent la même chose sur l’export ordinaire, sur l’export avec guillemets partout et sur l’export sans privilèges ; ce dernier est signalé `no-privilege-in-dump`.
- Point de rupture rejoué dans l’essai et dans les tests, témoin compris.
- Sources ouvertes : PostgreSQL (droits, CREATE VIEW, pg_dump), Supabase (changement du 30 octobre 2026, `db dump`), Splinter 2026.11.0. Les phrases citées y sont.

`supabase db dump` n’a pas été lancé. Le français et l’anglais disent la même chose.

## Remarques

- **La plus utile à dire dans la page.** La docstring conseille de relancer pour `authenticated` si n’importe qui peut s’inscrire. Or `auth.role() = 'authenticated'`, condition courante chez Supabase, laisse alors lire tous les inscrits et rien n’est signalé (vérifié sur le serveur). De même, pour `anon`, `auth.uid() IS NULL OR …` et `auth.role() = 'anon'`. C’est couvert par le point de rupture (« une condition qui nomme le visiteur mais laisse aussi passer tout le monde »), donc pas un motif de refus, mais cet exemple est plus ordinaire que celui de la page.
- `DEFAULT ARRAY['a', 'b']` dans une signature de fonction est mal retiré : l’objet s’affiche `public.purge(…, t text[], 'b'::text])`. Un REVOKE sur cette fonction ne serait donc pas rattaché ; il sortirait en `not-read`, et la fonction resterait signalée. L’erreur va dans le sens prudent.
- `true = true` et `NOT false` sortent `condition-ignores-caller`, pas `always-true-policy` : signalés quand même.

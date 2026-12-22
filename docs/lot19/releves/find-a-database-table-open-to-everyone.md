# find-a-database-table-open-to-everyone — relevé du testeur

## Ce qu'un développeur brancherait en premier (R3)

Security Advisor de Supabase, dont les contrôles sont publiés dans Splinter
(2026.11.0, 17 novembre 2026, licence PostgreSQL). Ce sont des requêtes SQL sur
la base en marche. La fiche le recommande en complément.

La piste « lire les migrations » est écartée : une table créée depuis le tableau
de bord et les privilèges accordés d'office n'y sont pas, et Supabase a changé ces
privilèges le 30 octobre 2026 pour les tables à venir. L'extrait lit l'export
`pg_dump --schema-only`, qui dit l'état en vigueur, et refuse le reste.

| # | Où | Affirmation | Statut | Test |
|---|---|---|---|---|
| 1 | N0 breaking_point | condition qui nomme le visiteur et ouvre à tous : rien ; sous-requête seule : à relire | démontrée | test_point_de_rupture_une_condition_qui_nomme_le_visiteur_et_laisse_passer_tout_le_monde |
| 2 | docstring | table sans RLS, vue matérialisée | démontrée | test_une_table_sans_securite_par_ligne_est_ouverte, test_une_vue_materialisee_n_a_pas_de_securite_par_ligne |
| 3 | docstring | true, 1 = 1 | démontrée | test_une_condition_toujours_vraie |
| 4 | docstring | condition qui ne demande pas qui appelle ; suite de OR découpée | démontrée | test_une_condition_qui_ne_demande_pas_qui_appelle |
| 5 | docstring | vue et fonction aux droits du propriétaire | démontrée | test_une_vue_contourne_sauf_avec_security_invoker, test_une_fonction_security_definer_est_appelable_par_defaut |
| 6 | docstring, scénario | migrations refusées ; export sans privilèges signalé | démontrée | test_des_migrations_sont_refusees, test_un_export_sans_privileges_est_signale |
| 7 | docstring | ce qui n'est pas suivi est dit | démontrée | test_ce_qui_n_est_pas_suivi_est_dit |
| 8 | docstring | export de Supabase | forme reconstituée, voir plus bas | test_l_export_de_supabase_se_lit_pareil |
| 9 | verdict | Security Advisor écarte les lectures ouvertes à tous | source citée et essai manuel ci-dessous | — |
| 10 | N1, N2, N3 raisons | arguments de conception | non testable | — |

Latence : 5 ms pour un export de 115 000 caractères, en Python, sur la machine de
rédaction.

## Confrontation à un vrai PostgreSQL

Serveur PostgreSQL 17.7 jetable, créé pour l'essai dans le dossier temporaire,
sans port réseau, arrêté ensuite. Aucune base existante n'a été touchée. Rôles et
privilèges par défaut de Supabase reproduits à la main.

Sur le schéma de pièges, SELECT, INSERT, UPDATE et DELETE ont été tentés pour de
bon avec le rôle anon sur chaque table et chaque vue, puis comparés à la sortie de
l'extrait : voir la ligne « Résultat ». Une condition à relire compte ici comme
une ouverture signalée.

Résultat : 24 tables et vues, aucune différence, pour les quatre verbes.

Le point de rupture a été vérifié de la même façon : anon lit le message de la
conversation partagée, l'extrait ne signale rien.

Sept contrôles de Splinter (0007, 0008, 0010, 0013, 0016, 0024, 0028) ont tourné
sur la même base. Ils n'ont pas signalé quatre tables que l'extrait signale et
qu'anon lit : `USING (true)` en lecture, `user_id IS NULL`, la même après un OR,
et une condition sur la date et le statut. Ils signalent une fonction de
déclencheur que PostgreSQL refuse d'appeler directement ; l'extrait l'écarte.

## Dix entrées ordinaires

Schémas de six projets publics (exemples de Supabase, modèle d'abonnement de
Vercel, Basejump, Chatbot UI), chargés dans le serveur jetable puis exportés.
Chatbot UI a été chargé sans les extensions http et vector (colonnes vectorielles
remplacées par du texte), Basejump avec quelques instructions en erreur.

| # | Entrée | Sortie |
|---|---|---|
| 1 | `profiles` : `USING (true)` en lecture | always-true-policy, SELECT |
| 2 | `products`, `prices` : `USING (true)` | always-true-policy, SELECT |
| 3 | `customers` : RLS, aucune politique | rien |
| 4 | `todos` : `auth.uid() = user_id` | rien |
| 5 | `users` : `auth.role() = 'authenticated'` | rien |
| 6 | `chats` : `sharing <> 'private'` | condition-ignores-caller, SELECT |
| 7 | `messages` : `chat_id IN (SELECT … sharing <> 'private')` | condition-to-read, SELECT |
| 8 | `channels` : `authorize('channels.delete')` | condition-to-read, DELETE |
| 9 | `handle_new_user()`, déclencheur SECURITY DEFINER | rien |
| 10 | `delete_storage_object(…)`, SECURITY DEFINER | owner-rights, EXECUTE |

La ligne 7 passait d'abord en silence ; elle a fait ajouter la règle
condition-to-read. Le point de rupture est la même condition, réunie par un OR à
celle qui nomme le visiteur.

## Non testable, et pourquoi

Ligne 10 du tableau des affirmations. La commande `supabase db dump` n'a pas été lancée : sa forme
(guillemets partout, IF NOT EXISTS, OR REPLACE, sans commentaires) est imitée à
partir de `pg_dump --quote-all-identifiers`, et n'est pas vérifiée sur l'outil.

## Infirmé, et ce que le code fait réellement

Rien.

## Défauts de production

Aucun ouvert. Corrigés avant rédaction : temps quadratique sur des blocs COPY non
refermés ; espace insécable remplacée dans un nom entre guillemets.

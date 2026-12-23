# check-a-configuration-before-deployment — relevé

Tests : `node scripts/test-snippets.mjs check-a-configuration-before-deployment`, vert. Longueur : 75 lignes utiles en
Python, 75 en JavaScript. Dépendances : PyYAML 6.0.3 (MIT, déclarée par le chef
d'orchestre), `yaml` 2.9 (ISC, déjà dans package.json). Tests nommés ci-dessous en Python ;
chacun a son jumeau JavaScript.

| # | Où | Affirmation | Statut | Test |
|---|---|---|---|---|
| 1 | N0 breaking_point et témoin | l'ancienne base passe, localhost non | démontrée | test_point_de_rupture_lancienne_base_passe_la_machine_locale_non |
| 2 | docstring | mot de passe hors liste, interrupteur inconnu, DB_SSL=false, code : non vus | démontrée | test_ce_que_la_docstring_dit_laisser_passer |
| 3 | docstring | chaque raison rendue | démontrée | test_chaque_raison_sur_un_env, test_un_certificat_non_verifie, test_une_variable_donnee_deux_fois |
| 4 | docstring | « admin », « secret1234 » et leurs voisins | démontrée | test_un_secret_devinable_suivi_de_chiffres |
| 5 | docstring | Compose, Kubernetes, YAML, JSON | démontrée | test_compose_listes_tables_et_valeurs_par_defaut, test_kubernetes_nom_et_valeur, test_yaml_json_et_cors |
| 6 | docstring, rationale | le rapport ne recopie rien du fichier | démontrée | test_le_rapport_ne_recopie_rien_du_fichier |
| 7 | docstring | ce qui n'est pas lu ou pas contrôlé est dit | démontrée | test_ce_qui_nest_pas_lu_ou_pas_controle_est_dit, test_un_secret_range_ailleurs_nest_pas_declare_absent |
| 8 | docstring | au-delà de MAX_SETTINGS, le rapport le dit | démontrée | test_production_la_limite_de_reglages |
| 9 | N3 | un modèle relèverait SHOW_ERRORS | non testable : aucun modèle appelé | — |
| 10 | rationale | Django ne signale ni CORS ouvert ni hôtes `*` | essai manuel ci-dessous | — |

## Corrections après la relecture du 22 décembre 2026

| Motif | Correction |
|---|---|
| 1. secret recopié | le rapport ne rend que des numéros de ligne et les noms passés dans `required`. Essai : 5 000 secrets au hasard, onze places, 55 000 rapports, aucun recopié ; 2 000 secrets à dix places dans les tests des deux langages |
| 2. .env Windows en JavaScript | fins de ligne ramenées à un saut simple avant toute lecture |
| 3. secret bien rangé dit absent | `valueFrom`, nom seul, valeur nulle sous `environment`, `env_file`, étiquettes YAML : dans « skipped » |
| 4. point de rupture réparable | mot courant suivi de chiffres signalé ; le point de rupture est l'ancienne base |
| 5. variantes muettes | `APP_ENV=local`, `DB_PASS`, valeurs par défaut imbriquées ou au milieu d'une adresse |
| 6. latence | plafond de 2 000 réglages, « ~100 ms » annoncé |

Remarques traitées : temps sur les longs espaces, gabarit Helm, `.inf`, `::1`, `NO_VERIFY=true`, sections INI. `DB_SSL=false`
passe toujours, et la docstring le dit. Le YAML est lu nœud par nœud, sans conversion : l'écart entre les deux langages
sur les clés on, off, yes, no a disparu, et une clé écrite deux fois est contrôlée deux fois.
Fausses alertes retirées : `secretName: postgres`, `key: password`, ports et test de santé de Compose sur 127.0.0.1,
`NO_PROXY`, `apiGroups: [""]`, `SameSite: None`, `NO_DEBUG=true`.

## Dix entrées ordinaires

Vingt-deux fichiers propres écrits pour l'essai (Spring, MySQL, tsconfig, GitHub Actions, Compose, Service et ConfigMap
Kubernetes, CORS, Django, Redis, Grafana, Stripe, Dependabot, proxy, .env Windows, SMTP, clé PEM entre guillemets…) :
aucun signalement, et deux valeurs seulement dans « skipped » (`${{ secrets.TOKEN }}`, `${DATABASE_URL:?missing}`). Même
rapport dans les deux langages.

Dix-sept fichiers publiés, téléchargés le 22 décembre 2026, même rapport dans les deux langages :

| Fichier | Réglages lus | Signalés | Non contrôlés |
|---|---|---|---|
| Laravel, .env d'exemple | 43 | 18 | 2 |
| Supabase, .env d'exemple | 72 | 23 | 0 |
| Supabase, compose | 340 | 3 | 106 |
| Symfony demo, .env | 6 | 3 | 0 |
| Mastodon, .env d'exemple | 28 | 16 | 0 |
| Immich, .env puis compose | 6 ; 33 | 1 ; 0 | 0 ; 7 |
| Spring PetClinic, compose puis properties | 13 ; 14 | 1 ; 0 | 0 ; 2 |
| awesome-compose, trois fichiers | 26 ; 19 ; 32 | 0 | 0 |
| Express, package.json | 81 | 0 | 0 |
| Kubernetes, WordPress | 34 | 0 | 1 |
| ingress-nginx, manifeste | 450 | 1 | 4 |
| Argo CD, valeurs Helm | 1 198 | 175 | 5 |
| Grafana, sample.ini | 10 | 5 | 0 |

Ce que cet essai a montré : ingress-nginx était signalé pour `apiGroups: [""]`, corrigé. Un fichier de valeurs par
défaut (Argo CD) porte beaucoup de valeurs vides voulues : la fiche en prévient. `supabaserealtime` passe.

## Outil standard essayé

Django 6.1.4 et django-cors-headers 4.9.0, dans un environnement d'essai. Projet neuf, avec
`DEBUG = True`, `ALLOWED_HOSTS = ["*"]`, `CORS_ALLOW_ALL_ORIGINS = True`, puis
`manage.py check --deploy` : mail.E001, security.W004, W008, W009, W012, W016, W018. Rien sur
les hôtes ni sur CORS.

Checkov vise les fichiers d'infrastructure : écarté sur la foi de son README, non essayé.

## Latence

Meilleure de sept mesures en Python, de cinq en JavaScript, machine partagée, en millisecondes :

| Entrée | Python | JavaScript |
|---|---|---|
| .env, 50 réglages | 0,4 | 0,1 |
| .env, 2 000 réglages | 26 | 6 |
| YAML, 50 réglages | 2 | 1 |
| YAML, 500 réglages | 20 | 8 |
| YAML, 2 000 réglages (le plafond) | 84 | 19 |
| Argo CD, valeurs Helm, 200 000 caractères | 100 | 24 |

## Non testable, et pourquoi

Ce qu'un modèle ferait du fichier : aucun appel.

## Infirmé, et ce que le code fait réellement

Rien.

## Défauts de production

Aucun à la remise. Limites pour tenir les 75 lignes : pas de sections INI, pas de comparaison entre réglages hors
variable répétée, pas de schéma de types, pas de nom de clé dans le rapport hors des noms attendus. Un fichier YAML
au-delà du plafond est analysé en entier avant d'être refusé.

# check-a-configuration-before-deployment — relevé

Tests : `node scripts/test-snippets.mjs check-a-configuration-before-deployment`, vert. Longueur : 75 lignes utiles en
Python, 75 en JavaScript. Dépendances : PyYAML 6.0.3 (MIT, déclarée par le chef
d'orchestre), `yaml` 2.9 (ISC, déjà dans package.json). Tests nommés ci-dessous en Python ;
chacun a son jumeau JavaScript.

| # | Où | Affirmation | Statut | Test |
|---|---|---|---|---|
| 1 | N0 breaking_point | secret1234 passe | démontrée | test_point_de_rupture_un_mot_de_passe_dexemple_hors_liste_passe |
| 2 | N0 témoin | secret est signalé | démontrée | test_point_de_rupture_temoin_le_mot_de_la_liste_est_signale |
| 3 | N0 breaking_point et témoin | l'ancienne base passe, localhost non | démontrée | test_point_de_rupture_lancienne_base_passe_la_machine_locale_non |
| 4 | docstring | chaque raison rendue | démontrée | test_chaque_raison_sur_un_env |
| 5 | docstring | Compose, Kubernetes, YAML, JSON | démontrée | test_compose_liste_et_valeur_par_defaut, test_kubernetes_nom_et_valeur, test_yaml_json_et_cors |
| 6 | rationale | le rapport ne recopie jamais une valeur | démontrée sur les formes essayées | test_le_rapport_ne_recopie_jamais_une_valeur |
| 7 | docstring | ce qui n'est pas lu est dit | démontrée | test_ce_qui_nest_pas_lu_est_dit |
| 8 | docstring | code non lu, clé YAML répétée | démontrée | test_non_vu_le_code_et_la_cle_yaml_ecrite_deux_fois |
| 9 | docstring | écart YAML 1.1 / 1.2 sur les clés on, off, yes, no | démontrée | test_ecart_yaml_une_cle_on_devient_true_en_python |
| 10 | N3 | un modèle relèverait SHOW_ERRORS | non testable : aucun modèle appelé | — |
| 11 | rationale | Django ne signale ni CORS ouvert ni hôtes `*` | essai manuel ci-dessous | — |

## Dix entrées ordinaires

Composées pour l'essai (clé, raisons, puis ce qui n'a pas été lu) :

```
dotenv False 5 [('SECRET_KEY', 'example value left in')] []
compose False 5 [('DEBUG', 'debug or development setting is on'), ('API_URL', 'address of this machine')] [('DB_PASSWORD', 0, 'value set outside this file')]
k8s False 3 [('DEBUG', 'debug or development setting is on'), ('LOG_LEVEL', 'debug or development setting is on')] []
yaml False 4 [('server.cors.allowed_origins', 'open to every origin or host'), ('mail.from', 'example value left in'), ('mail.password', 'empty value')] []
json False 5 [('env', 'debug or development setting is on'), ('cors.origin', 'open to every origin or host'), ('db.host', 'address of this machine'), ('db.ssl.rejectUnauthorized', 'certificate check is off')] []
django False 4 [('DEBUG', 'debug or development setting is on'), ('ALLOWED_HOSTS', 'open to every origin or host'), ('CORS_ALLOW_ALL_ORIGINS', 'open to every origin or host')] []
ini False 4 [('password', 'guessable secret'), ('sslmode', 'certificate check is off')] []
pem True 2 [] []
package True 4 [] []
wrong True 4 [] []
```

« package » a d'abord été signalé à tort (dépendance `debug` de package.json) : corrigé.

Fichiers publiés, téléchargés le 22 décembre 2026 (exemples Laravel et Supabase,
docker/awesome-compose, kubernetes/examples, package.json d'Express, alembic.ini, compose de
spring-petclinic, gabarit settings.py de Django). Même résultat dans les deux langages.

```
compose-nginx.yaml True 33 0 [] empty: 0 PARITY
compose-pg.yaml True 13 0 [] empty: 0 PARITY
dockerdj.py False 0 1 [('', 'no setting read')] empty: 0 PARITY
k8s.yaml True 24 0 [] empty: 0 PARITY
laravel.env False 43 17 [('APP_DEBUG', 'debug or development setting is on'), ('APP_URL', 'address of this machine'), ('LOG_LEVEL', 'debug or development setting is on'), ('MEMCACHED_HOST', 'address of this machine'), ('REDIS_HOST', 'address of this machine'), ('MAIL_HOST', 'address of this machine'), ('MAIL_FROM_ADDRESS', 'example value left in')] empty: 10 PARITY
pg.env True 5 0 [] empty: 0 PARITY
sample-package.json True 81 0 [] empty: 0 PARITY
sentry.ini False 22 4 [('sqlalchemy.url', 'address of this machine')] empty: 3 PARITY
spring.yml False 13 1 [] empty: 1 PARITY
supabase.env False 72 22 [('POSTGRES_PASSWORD', 'example value left in'), ('JWT_SECRET', 'example value left in'), ('DASHBOARD_PASSWORD', 'example value left in'), ('VAULT_ENC_KEY', 'example value left in'), ('PG_META_CRYPTO_KEY', 'example value left in'), ('LOGFLARE_PUBLIC_ACCESS_TOKEN', 'example value left in'), ('LOGFLARE_PRIVATE_ACCESS_TOKEN', 'example value left in'), ('SUPABASE_PUBLIC_URL', 'address of this machine'), ('API_EXTERNAL_URL', 'address of this machine'), ('POOLER_TENANT_ID', 'example value left in'), ('OPENAI_API_KEY', 'example value left in'), ('SITE_URL', 'address of this machine'), ('SMTP_ADMIN_EMAIL', 'example value left in'), ('PROXY_DOMAIN', 'example value left in'), ('CERTBOT_EMAIL', 'example value left in')] empty: 7 PARITY
```

Ce que cet essai a changé : les valeurs « your-… », « insecure » et « xxxxxxxx » passaient ;
les volumes et réseaux Compose sans corps étaient signalés comme vides. Ce qui reste :
beaucoup de valeurs vides voulues sur un fichier d'exemple (Laravel, Supabase) ;
`secret1234` et `supabaserealtime` passent ; le gabarit Django, du code, n'est pas lu et le
rapport le dit.

## Outil standard essayé

Django 6.1.4 et django-cors-headers 4.9.0, dans un environnement d'essai. Projet neuf, avec
`DEBUG = True`, `ALLOWED_HOSTS = ["*"]`, `CORS_ALLOW_ALL_ORIGINS = True`, puis
`manage.py check --deploy` : mail.E001, security.W004, W008, W009, W012, W016, W018. Rien sur
les hôtes ni sur CORS.

Checkov vise les fichiers d'infrastructure : écarté sur la foi de son README, non essayé.

## Latence

Sur les fichiers ci-dessus, en Python, sur la machine d'essai : moins de 10 ms par fichier.

## Non testable, et pourquoi

Ce qu'un modèle ferait du fichier : aucun appel.

## Infirmé, et ce que le code fait réellement

Rien.

## Défauts de production

Aucun à la remise. Limites pour tenir les 75 lignes : pas de sections INI dans les clés, pas
de comparaison entre réglages hors variable répétée, pas de schéma de types.

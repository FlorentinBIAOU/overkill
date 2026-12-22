# detect-secrets-in-source-code — relevé du testeur

## Ce qu'un développeur brancherait en premier (R3)

Gitleaks (v8.30.1, MIT ; son README annonce un projet terminé, correctifs de
sécurité seulement, et renvoie à Betterleaks), Betterleaks (v2.0.3, MIT,
16 décembre 2026), detect-secrets (1.5.0, Apache-2.0, mai 2024), TruffleHog
(v3.100.2, AGPL-3.0). Ce sont des programmes à installer : la fiche les nomme,
et l'extrait montre le mécanisme en bibliothèque standard.

Non essayé : Betterleaks et TruffleHog. Le mode automatique a refusé la commande
qui téléchargeait Betterleaks et lisait la documentation de GitHub ; elle n'a pas
été refaite autrement. La fiche n'affirme rien de leur détection, ni rien de la
protection à la poussée de GitHub.

| # | Où | Affirmation | Statut | Test |
|---|---|---|---|---|
| 1 | N0 breaking_point | valeur sans format ni nom : rien ; avec « api_key = » : signalée | démontrée | test_point_de_rupture_une_cle_sans_format_ni_nom_passe_sans_un_mot |
| 2 | N0 breaking_point | un nom de champ est signalé | démontrée | test_point_de_rupture_un_nom_de_champ_est_pris_pour_un_secret |
| 3 | scénario | la clé retirée reste dans l'historique | démontrée | test_une_cle_retiree_reste_dans_l_historique |
| 4 | N0 docstring | formats publiés | démontrée | test_un_format_publie_est_repere_une_seule_fois |
| 5 | N0 docstring | limites de la règle sur les noms | démontrée | test_limite_six_caracteres_un_chiffre_pas_d_espace, test_limite_ce_que_la_regle_sur_les_noms_ne_voit_pas |
| 5 bis | N0 docstring | .env, YAML, docker-compose, Dockerfile, commande, code | démontrée | test_un_mot_de_passe_nomme_est_repere_dans_les_ecritures_courantes |
| 6 | N1 raison | mot de passe moins aléatoire qu'un hachage | démontrée | test_aucun_seuil_d_entropie_ne_separe_le_mot_de_passe_de_l_anodin |
| 7 | verdict | Gitleaks ne signale pas les mots de passe de l'essai | essai manuel ci-dessous, hors intégration continue | — |
| 8 | N2, N3 raisons | envoi à un tiers, poids à maintenir | non testable : arguments de conception | — |

Latence : une ligne ordinaire se lit bien en dessous de la milliseconde ;
un historique entier coûte en proportion de sa taille.

## Dix entrées ordinaires

Composées pour l'essai, pas copiées d'un dépôt réel (aucune vraie clé permise).
Les fausses clés sont abrégées ici. Gitleaks 8.30.1 (`dir`, règles par défaut),
detect-secrets 1.5.0 (`scan --no-verify`, essayé avant le remplacement du
huitième caractère de fin de la clé AWS).

| # | Entrée | Extrait N0 | Gitleaks | detect-secrets |
|---|---|---|---|---|
| 1 | `DB_PASSWORD=Soleil2024!` | named-value | rien | Secret Keyword |
| 2 | `SECRET_KEY = "django-insecure-k3j9#…"` | named-value | rien | Secret Keyword |
| 3 | `POSTGRES_PASSWORD: example` (compose) | rien (sans chiffre) | rien | rien |
| 4 | `PaymentClient("shop-eu", "9f8a…")` | rien | rien | rien |
| 5 | `postgres://app:Tr0…@db.internal/shop` | password-in-url | rien | Basic Auth Credentials |
| 6 | `AWS_ACCESS_KEY_ID = "AKIA…"` | aws-access-key-id | aws-access-token | AWS Access Key |
| 7 | jeton GitHub et clé Stripe | les deux | les deux | les deux, et deux autres alertes sur la ligne Stripe |
| 8 | code qui lit `request`, `form`, `os.environ` | rien | rien | deux alertes |
| 9 | `PASSWORD_FIELD = "password"` et constantes voisines | rien | rien | trois alertes |
| 10 | noms de champs, empreinte `sha384-…`, hachage de commit | deux fausses alertes (noms de champs) | rien | trois alertes |

Gitleaks exige l'alphabet base32 dans un identifiant AWS : la première clé
composée, avec un « 8 », n'était pas signalée ; l'extrait N0 accepte les deux.

## Correction après la relecture A

Les neuf lignes de l'avis sont dans les tests des deux langages, avec leurs voisines
(élément de liste entre guillemets, chaîne de connexion, repli de `os.environ.get`).

| Entrée | Avant | Après |
|---|---|---|
| `      - DB_PASSWORD=Marseille13!` | rien | named-value |
| `ENV DB_PASSWORD=Marseille13!` | rien | named-value |
| `DB_PASSWORD=Marseille13! # base de prod` | rien | named-value |
| `  password: Marseille13!   # prod` | rien | named-value |
| `docker run -e MYSQL_ROOT_PASSWORD=Marseille13! mysql` | rien | named-value |
| `mysql --password=Marseille13!` | rien | named-value |
| `define('DB_PASSWORD', 'Marseille13!');` | rien | named-value |
| mot de passe entre accents graves | rien | named-value |
| `DB_PASS=…`, `Authorization: Bearer …` (remarques) | rien | named-value |

Restent non vus, dits dans la docstring et testés : valeur séparée du nom par une
espace, `mysql -p…`, balises XML, `name:` puis `value:` de Kubernetes,
`DB_PASSWORD_PROD`, `${VAR:-valeur}`, valeur nue avec parenthèse ou sans chiffre.

- Historique de ce dépôt, commit par commit : 33 signalements avant, 50 après, même
  répartition en Python et en JavaScript. Les nouveaux sont tous dans les fichiers
  de cette fiche et son avis : aucune fausse alerte ajoutée ailleurs.
- Quarante mille lignes tirées au hasard, lues par les deux langages : cinq écarts
  sur « Bearer » précédé d'un « é », corrigés, puis aucun.
- Gitleaks n'a pas été relancé ; l'avis confirme qu'il manque la ligne docker-compose.
- Lignes hors vides, commentaires et docstrings : 61 en Python, 67 en JavaScript.

## Non testable, et pourquoi

Les lignes 7 et 8 du tableau des affirmations.

## Infirmé, et ce que le code fait réellement

Rien.

## Défauts de production

Aucun ouvert. Corrigés avant rédaction : un fichier UTF-16 ou marqué binaire
passait en silence (les NUL sont retirés, `--text` est dans la commande) ; le
seuil de huit caractères est descendu à six.

## Décision du chef d'orchestre

Betterleaks n'a été ni exécuté ni lu au-delà de sa version et de sa licence : la
fiche ne le recommande donc plus dans le verdict. Il reste en lecture
complémentaire, présenté comme non essayé.

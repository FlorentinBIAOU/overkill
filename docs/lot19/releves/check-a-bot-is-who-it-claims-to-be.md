# check-a-bot-is-who-it-claims-to-be — relevé

| # | Où | Affirmation | Statut | Test |
|---|---|---|---|---|
| 1 | N0 breaking_point | derrière un relais, le vrai Googlebot (203.0.113.10) n'est pas confirmé | démontrée, avec témoin | test_point_de_rupture_derriere_un_relais_le_vrai_googlebot_est_refuse |
| 2 | verdict, docstring | une machine sous googleusercontent.com n'est pas Googlebot | démontrée (double) ; observation DNS réelle du 22/12/2026 | test_une_machine_google_cloud_n_est_pas_googlebot |
| 3 | docstring | DuckDuckBot se vérifie par la liste, et une liste périmée refuse | démontrée | test_duckduckbot_…, test_une_liste_perimee_refuse_une_adresse_nouvelle |
| 4 | verdict | un échec DNS rend « undetermined » | démontrée | test_une_panne_de_dns_n_accuse_personne |
| 5 | N1 à N3 | même User-Agent, deux verdicts | démontrée | test_le_meme_user_agent_donne_deux_verdicts |
| 6 | N3 | ce que ferait un modèle généraliste | non testable : aucun niveau N3 | — |

Le résolveur des tests est un double local (`verification: stubbed`).

## Dix entrées ordinaires

Exécutées le 22/12/2026 avec le DNS réel (extrait Python ; adresses relevées sur
les plages publiées, pas sur un journal de site).

| Robot annoncé | Adresse | Verdict | Raison |
|---|---|---|---|
| Googlebot | 66.249.66.1 | confirmed | nom inverse sous le domaine, résolu en retour |
| Googlebot | ::ffff:66.249.66.1 | confirmed | idem |
| Googlebot | 2001:4860:4801:10::1 | confirmed | idem |
| bingbot | 157.55.39.1 | confirmed | idem |
| Applebot | 17.241.208.161 | confirmed | idem |
| DuckDuckBot, avec la liste | 104.43.54.127 | confirmed | adresse dans la liste |
| DuckDuckBot, sans la liste | 104.43.54.127 | undetermined | aucune liste fournie |
| Googlebot (machine Google Cloud) | 34.90.0.1 | not_confirmed | aucun nom inverse sous le domaine |
| Googlebot | 8.8.8.8 | not_confirmed | idem |
| Googlebot | 10.0.0.4 | undetermined | adresse interne |
| Firefox | 66.249.66.1 | no_claim | aucun robot nommé |
| Googlebot | 66.249.66.1:443 | undetermined | adresse non valide |

Ligne du point de rupture qui en découle : le verdict dépend entièrement de
l'adresse fournie ; derrière un relais, c'est la mauvaise.

## Latence

Trois adresses non mises en cache, une mesure chacune : 849 ms, 262 ms, 261 ms
(la première comprend le premier appel au résolveur). La fiche déclare
`~100 ms`, classe la plus proche pour une réponse ordinaire.

## Outils existants (R3)

- trustbot 1.1.0 (npm, MIT, 01/12/2026) : listes embarquées, DNS, signatures.
  Son code liste googleusercontent.com pour Google. Lu, non exécuté.
- is-crawler 1.6.1 (PyPI, Apache-2.0, 21/11/2026), dépend de uaid : suffixes dans
  les données de uaid, non lus.
- se-bot-checker 1.0.3 (GPLv3+, 2022), googlebot-verify 0.1.3 (2023),
  is-google 1.0.2 (2018) : anciens.

Aucun n'a été exécuté : ils ne sont pas écartés sur une mesure de comportement.

## Non couvert

AdsBot et les autres robots de Google, Yandex, Baidu, les robots d'IA, les
signatures Web Bot Auth.

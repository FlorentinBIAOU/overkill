# filter-out-bot-traffic-from-logs — relevé

| # | Où | Affirmation | Statut | Test |
|---|---|---|---|---|
| 1 | N0 breaking_point | « charge la feuille de style … 200 pages restent » | démontrée | test_point_de_rupture_un_navigateur_pilote… |
| 2 | N0 breaking_point | page d'origine ; quatre pages par adresse | démontrée | test_angle_mort… |
| 3 | N0 breaking_point | témoin | démontrée | test_point_de_rupture_temoin… |
| 4 | N0 docstring | conduites retirées, raisons rendues | démontrée | test_les_trois_autres_conduites |
| 5 | N0 docstring | journal sans fichier statique : règle non appliquée et dite | démontrée | test_journal_sans_fichier_statique… |
| 6 | verdict_rationale | GoAccess, crawler-user-agents | non testable : non exécutés | — |
| 7 | N1 unavailable_reason | mêmes champs qu'une personne | démontrée | test_point_de_rupture_un_navigateur_pilote… |

## Dix entrées ordinaires

Une page demandée, un nom par ligne. Les noms sont écrits à la main d'après les formes usuelles, pas copiés d'un journal réel.

| Entrée | Nom envoyé | Sortie au premier essai |
|---|---|---|
| iPhone Safari | `Mozilla/5.0 (iPhone; …) Version/18.5 Mobile/15E148 Safari/604.1` | compté |
| Instagram intégré | `… Mobile/15E148 Instagram 390.0.0.0` | compté |
| téléphone CUBOT | `… Android 10; CUBOT X30 …` | compté |
| bingbot | `compatible; bingbot/2.0` | retiré |
| GPTBot | `compatible; GPTBot/1.2` | retiré |
| curl | `curl/8.5.0` | retiré |
| lecteur de flux | `Feedly/1.0` | **compté** |
| sonde | `compatible; Zabbix` | **compté** |
| aperçu Slack | `Slackbot-LinkExpanding 1.0` | retiré |
| programme Java | `Java/21` | **compté** |

Les trois manqués ont été ajoutés à la liste ensuite (test_les_noms_manques…). La liste par défaut reste écrite à la main : sa couverture n'est pas mesurée.

## Latence mesurée

Journal de cent mille lignes, sur la machine de rédaction : moins d'une demi-seconde en Python, moins d'un dixième en JavaScript. Dix lignes : moins d'une milliseconde. La classe « ~1 s » est prise large.

## Non testable, et pourquoi

crawler-user-agents, isbot et GoAccess : métadonnées et documentation lues, aucun exécuté. L'essai des deux listes sur des noms ordinaires reste à faire.

## Infirmé

Rien.

## Défauts de production

Aucun connu.

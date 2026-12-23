# filter-out-bot-traffic-from-logs — relevé

| # | Où | Affirmation | Statut | Test |
|---|---|---|---|---|
| 1 | N0 breaking_point | un nom absent de la liste est compté ; Googlebot est retiré | démontrée | test_point_de_rupture_un_nom_absent… |
| 2 | N0 breaking_point | lecteur aux fichiers en cache, sans page d'origine : retiré dès cinq pages ; témoin avec page d'origine | démontrée | test_point_de_rupture_un_lecteur_aux_fichiers_en_cache… |
| 3 | N0 docstring | application okhttp : comptée à quatre appels, retirée à partir de cinq | démontrée | test_une_application_okhttp… |
| 4 | N0 docstring | lecteur en cache qui ouvre robots.txt : retiré dès la première page | démontrée | test_un_lecteur_en_cache_qui_ouvre_robots… |
| 5 | N0 docstring | robot qui charge un fichier, envoie une page d'origine ou lit moins de cinq pages : compté | démontrée | test_point_de_rupture_un_navigateur_pilote…, test_angle_mort… |
| 6 | N0 docstring | ce qui est une page, ce qui est un fichier ; `files` réglable | démontrée | test_les_fichiers_statiques_ne_sont_pas_des_pages |
| 7 | N0 docstring | fichier chargé : 200, 206, 304 ; ni 301, 302, 403, 404, 500, ni HEAD | démontrée | test_un_fichier_refuse…, test_un_fichier_charge… |
| 8 | N0 docstring | conduites retirées, raisons rendues | démontrée | test_les_trois_autres_conduites |
| 9 | N0 docstring | journal sans fichier statique : règle non appliquée et dite | démontrée | test_journal_sans_fichier_statique… |
| 10 | essai | suite non lue et lignes illisibles dites | démontrée (JavaScript, l'essai n'existe que là) | zone d’essai : la suite non lue… |
| 11 | verdict_rationale | GoAccess, crawler-user-agents | non testable : non exécutés | — |
| 12 | N1, N2, N3 unavailable_reason | raisonnement ; N1 et N3 dits « non essayé » | non testable : aucun modèle ici | — |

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

Après relecture, cinq noms ordinaires de plus sont sur la liste : `Python-urllib`, `GoogleOther`, `Mediapartners-Google`, `ChatGPT-User`, `StatusCake`. `Google-InspectionTool` n'y est pas et sert d'exemple au point de rupture : toute liste écrite à la main en oublie.

## Rejoué après correction

| Entrée, avec une visiteuse ordinaire à côté | Sortie |
|---|---|
| police, manifeste ; application web avec sw.js ; vidéo en huit morceaux ; pages en 304 | une page, comptée |
| arrivée par un moteur de recherche puis six pages en cache | comptée |
| formulaire envoyé ; accueil redirigé ; PDF ; balado ; iPhone en IPv6 ; Samsung Internet | compté |
| deux personnes derrière une adresse, deux navigateurs | deux visiteurs comptés |
| curieuse qui ouvre robots.txt, fichiers chargés | comptée |
| six articles, feuille de style redirigée vers un CDN, page d'origine envoyée | compté |
| okhttp, trois appels ; lecteur en cache, quatre articles | compté |
| lecteur en cache, six articles sans page d'origine | **retiré**, annoncé |
| six articles d'une personne dont seul le favicon est demandé, en 404 | **retiré**, annoncé (aucun fichier chargé) |
| /wiki/node.js | **0 page**, annoncé |
| script : un .js en 404 puis vingt pages | retiré |

Trois mille journaux tirés au hasard (codes, méthodes, casse, `\r\n`, noms vides, non ASCII) : aucun écart entre Python et JavaScript.

## Latence mesurée

Secondes sur la machine de rédaction, occupée par d'autres travaux ; lignes d'environ 190 caractères.

| Lignes | Visiteurs | Noms différents | Motifs | Python | JavaScript |
|---|---|---|---|---|---|
| 100 000 | 250 | 20 | 27 | 1,27 | 0,25 |
| 100 000 | 100 000 | 20 | 27 | 1,46 | 0,45 |
| 100 000 | 100 000 | 5 000 | 27 | 1,58 | 0,40 |
| 100 000 | 100 000 | 20 | 600 inventés | 1,32 | 0,43 |
| 100 000 | 100 000 | 5 000 | 600 inventés | 4,04 | 0,84 |
| 1 000 000 | 250 | 20 | 27 | 11,42 | 2,16 |
| 1 000 000 | 1 000 000 | 20 | 27 | 13,47 | 4,17 |

Chaque nom différent est jugé une seule fois. La classe « ~1 s » vaut pour cent mille lignes et la liste par défaut : la docstring et le verdict le disent.

## Non testable, et pourquoi

crawler-user-agents, isbot et GoAccess : métadonnées et documentation lues, aucun exécuté. L'essai des deux listes sur des noms ordinaires reste à faire.

## Infirmé

Rien.

## Défauts de production

Trouvés à la relecture et corrigés : polices, vidéos et manifeste comptés comme des pages ; un fichier en 404 valait un fichier chargé ; chaque motif essayé sur chaque visiteur même quand le nom revient ; l'essai coupait et écartait des lignes sans le dire.

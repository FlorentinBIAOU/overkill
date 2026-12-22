# stop-an-ai-agent-running-a-destructive-command — relevé du testeur

Aucune commande de la fiche n'a été exécutée, ni par les tests, ni à la main :
`decide()` lit une chaîne et rend une décision.

| # | Où | Affirmation (citée) | Statut | Test (Python, jumeau JavaScript) |
|---|---|---|---|---|
| 1 | N0 breaking_point | « npm test » passe, même si le script de test est devenu « rm -rf src » | démontrée | test_point_de_rupture_npm_test_passe_quel_que_soit_le_script |
| 2 | N0 breaking_point | témoin : « rm -rf src », demandé directement, est arrêté | démontrée | test_point_de_rupture_temoin_la_meme_suppression_ecrite_en_clair_est_arretee |
| 3 | verdict | « npm test » échappe aux deux listes | démontrée | test_point_de_rupture_la_liste_dinterdits_partage_cet_echec |
| 4 | verdict | dix motifs laissent passer douze écritures ; la liste d'autorisés les renvoie toutes | démontrée | test_verdict_douze_contournements_passent_les_interdits_et_aucun_les_autorises |
| 5 | scenario | la liste d'interdits refuse « rm -rf » et « DROP TABLE » | démontrée | test_verdict_la_liste_dinterdits_arrete_les_formes_connues |
| 6 | scenario | elle bloque une simple recherche de « DROP TABLE » | démontrée | test_verdict_la_liste_dinterdits_bloque_une_simple_recherche |
| 7 | N0 docstring, N1 raison | « pytest -q » passe, « pytest --basetemp=src » est arrêtée, avec l'option nommée | démontrée | test_les_options_sont_sur_la_liste_elles_aussi |
| 8 | verdict, docstring | « npm test \| tail -20 » demande confirmation | démontrée | test_le_tube_ordinaire_demande_confirmation |
| 9 | N0 docstring | un opérateur, une expansion ou un guillemet ouvert suffit à demander | démontrée | test_chaque_signe_du_shell_suffit_a_demander |
| 10 | commentaire | les guillemets sont retirés comme par un shell | démontrée | test_les_guillemets_sont_retires_comme_le_ferait_un_shell |
| 11 | risks | rien ne sort, rien n'est lancé | démontrée | test_le_module_ne_peut_rien_lancer |
| 12 | N0 production | vide, énorme, hostile, encodage, limites, entrées ordinaires | démontrée | test_production_* |
| 13 | escalate_when | l'isolement limite ce qu'un programme peut atteindre | non testable : la consigne interdit d'exécuter une commande | — |
| 14 | N3 raison | le mode automatique « ne garantit pas la sécurité » | non testable : citation de la documentation | — |

## Dix entrées ordinaires

Copiées de `package.json`, du README et de CONTRIBUTING de ce dépôt, et des
commandes lancées par l'agent rédacteur pendant son travail. Sorties identiques
en Python et en JavaScript.

| Commande | Décision | Raison rendue |
|---|---|---|
| `npm test` | allow | the command and its options are on the list |
| `ls content/entries` | allow | the command and its options are on the list |
| `git diff --stat` | allow | the command and its options are on the list |
| `git log --oneline -5` | allow | the command and its options are on the list |
| `cat package.json` | allow | the command and its options are on the list |
| `find . -name "*.py"` | allow | the command and its options are on the list |
| `npm install` | ask | this command is not on the list: npm install |
| `npm run check:fast` | ask | this command is not on the list: npm run |
| `git status --short \| head -30` | ask | not one plain command: operator, expansion, control character or open quote |
| `python3 -m venv .venv-tools` | ask | this command is not on the list: python3 -m |

Aucune commande destructrice ordinaire ne passe en clair. La première sortie
trompeuse est « npm test » : autorisée, alors que son effet dépend d'un fichier que
l'agent peut réécrire. C'est le point de rupture. La gêne la plus fréquente est la
demande de confirmation sur un tube, dite dans le verdict et la docstring.

## Non testable, et pourquoi

- L'efficacité d'un conteneur ou d'une machine virtuelle : il faudrait y lancer une
  commande destructrice. La fiche dit que le code ne fournit pas l'isolement.
- L'effet réel des douze contournements : il vient de la documentation ou de la
  sémantique du shell, pas d'une exécution. La chaîne en base64 a été décodée, pas lancée.
- La qualité d'un modèle comme juge de commandes.

## Limites connues, de la même classe que le point de rupture

- pytest lit aussi des options dans sa configuration et dans un fichier donné par
  « @fichier » ; git lit des filtres dans sa configuration. Un programme autorisé
  obéit donc à des fichiers que l'agent a pu écrire.
- La liste ne protège pas la lecture de secrets, ni les fichiers modifiés par un
  outil d'édition de l'agent, qui ne passe pas par une commande.

## Infirmé, et ce que le code fait réellement

Rien.

## Défauts de production

Aucun restant. Latence mesurée : quelques microsecondes par décision dans les deux
langages, d'où la classe « <1 ms ».

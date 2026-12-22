# know-which-ai-bots-your-site-lets-in — relevé

| # | Où | Affirmation (citée) | Statut | Test |
|---|---|---|---|---|
| 1 | N0 breaking_point | « fermée à ChatGPT-User [...] peuvent ne pas s'appliquer » | démontrée | test_point_de_rupture_la_page_dite_fermee_a_chatgpt_user_n_est_qu_une_demande |
| 2 | N0 breaking_point | témoin GPTBot sans réserve | démontrée | test_point_de_rupture_temoin_gptbot_est_rapporte_sans_reserve |
| 2 bis | N0 breaking_point | « Perplexity-User les ignore en général » : la réserve est rendue | démontrée ; page de Perplexity rouverte le 2026-12-22 : « this fetcher generally ignores robots.txt rules » | test_point_de_rupture_perplexity_user_..., test_les_reserves_... |
| 3 | N0 docstring | groupes réunis, « * », règle la plus longue, Allow à égalité | démontrée | test_les_groupes_..., test_un_groupe_nomme_..., test_la_regle_la_plus_longue_... |
| 4 | N0 docstring | Applebot suit Googlebot | démontrée | test_applebot_non_nomme_suit_googlebot |
| 5 | N0 docstring | lignes non lues en entier listées, vingt au plus ; « GPTBot, ClaudeBot » n'est lu que pour GPTBot | démontrée | test_les_lignes_non_lues_..., test_un_nom_de_robot_lu_en_partie_est_signale, test_production_entree_hostile_et_grande |
| 5 bis | N0 docstring | un groupe réduit à Crawl-delay est réuni au suivant | démontrée | test_un_groupe_reduit_a_crawl_delay_... |
| 6 | verdict_rationale | urllib.robotparser avant 3.13.14 / 3.14.5 | démontrée sur 3.13.3 (ancien comportement) ; sur le robotparser.py de v3.13.14, essai hors suite | test_la_bibliotheque_standard_depend_de_la_version_de_python |
| 7 | verdict_rationale | « pour un seul robot, une bibliothèque comme protego suffit » | protego : essai hors suite ci-dessous. robots-parser : dit « non essayé » dans la fiche | — |
| 8 | N0 docstring | pare-feu, code HTTP, identité du visiteur non connus | non testable : aucune de ces données n'est une entrée | — |

## Dix entrées ordinaires

`o` ouvert, `x` fermé, une lettre par chemin ; puis lignes non lues et nombre d'avertissements. Script : entrées écrites d'après des fichiers courants (WordPress, boutique), aucun fichier réel d'un tiers copié.

```
1 '' ('/',) {'GPTBot': 'o', 'ClaudeBot': 'o', 'Applebot': 'o', 'ChatGPT-User': 'o'} [] 0
2 'User-agent: *\nDisallow:\n' ('/',) {'GPTBot': 'o', 'ClaudeBot': 'o', 'Applebot': 'o', 'ChatGPT-User': 'o'} [] 0
3 'User-agent: *\nDisallow: /wp-admin/\nAllow: /wp-admin/admin-ajax.php\n' ('/', '/wp-admin/x', '/wp-admin/admin-ajax.php') {'GPTBot': 'oxo', 'ClaudeBot': 'oxo', 'Applebot': 'oxo', 'ChatGPT-User': 'oxo'} [] 0
4 'User-agent: GPTBot\nDisallow: /\n' ('/', '/robots.txt') {'GPTBot': 'xo', 'ClaudeBot': 'oo', 'Applebot': 'oo', 'ChatGPT-User': 'oo'} [] 0
5 'User-agent: *\nDisallow: /admin/\nDisallow: /panier\nAllow: /\n\nUser-agent: GPTBot\nUser-agent:' ('/', '/blog/a', '/blog/public/b', '/panier', '/admin/') {'GPTBot': 'xxxxx', 'ClaudeBot': 'oxooo', 'Applebot': 'oooxx', 'ChatGPT-User': 'oooxx'} [] 0
6 'User-agent: *\nDisallow: /*.pdf$\nDisallow: /*?tri=\n' ('/a.pdf', '/a.pdf?x=1', '/liste?tri=prix') {'GPTBot': 'xox', 'ClaudeBot': 'xox', 'Applebot': 'xox', 'ChatGPT-User': 'xox'} [] 0
7 'User-agent: Googlebot\nDisallow: /prive/\n' ('/prive/a',) {'GPTBot': 'o', 'ClaudeBot': 'o', 'Applebot': 'x', 'ChatGPT-User': 'o'} [] 0
8 'user-agent : gptbot\r\ndisallow : /Tarifs\r\n' ('/Tarifs', '/tarifs') {'GPTBot': 'xo', 'ClaudeBot': 'oo', 'Applebot': 'oo', 'ChatGPT-User': 'oo'} [] 0
9 'User-agent: GPTBot\nDisalow: /\nDisallow: admin\n' ('/', '/admin') {'GPTBot': 'oo', 'ClaudeBot': 'oo', 'Applebot': 'oo', 'ChatGPT-User': 'oo'} [{'line': 2, 'reason': 'line not understood'}, {'line': 3, 'reason': 'path does not start with / or *'}] 0
10 '<!doctype html><title>Accueil</title>' ('/',) {} [] 1```

L'entrée 9 (« Disalow ») reste ouverte, avec la ligne signalée dans `ignored`.

## Outil standard (R3), essai du 2026-12-22, hors suite

Treize cas. Réponses fausses au regard de la RFC 9309 :
urllib.robotparser de 3.13.3 : exception Allow, joker, second groupe du même robot, ligne vide après User-agent, marque d'ordre, préfixe de nom, nom plus court, suffixe de version, égalité.
robotparser.py de v3.13.14 et Protego 0.7.0 : marque d'ordre, préfixe de nom, nom plus court, suffixe de version (la tolérance sur les noms et la marque d'ordre est un choix de ces cas, pas une faute certaine de ces outils).
robots-parser 3.1.2 (npm) : non exécuté. L'exécution du paquet téléchargé a été refusée par le mode automatique ; la fiche le cite en disant qu'il n'a pas été essayé.

## Latence

Fichier d'une quinzaine de lignes, un chemin, vingt robots, millisecondes par appel (Python puis Node) : 0.1185589099986828 ; 0.11761241000000001.

## Non testable, et pourquoi

Ce que les robots font réellement : aucun réseau dans les tests. Les affirmations sur chaque éditeur viennent de sa documentation (voir `sources`).

## Infirmé, et ce que le code fait réellement

Relecture C : Perplexity-User était rendu sans réserve, et une ligne « User-agent » lue en partie (« GPTBot, ClaudeBot », « *bot », « 123 ») n'était pas signalée. Corrigés dans les deux langages, entrées de l'avis dans les tests.

## Défauts de production

Aucun connu. Non couverts : un nom qui contient un chiffre (MJ12bot), hors de la RFC 9309, n'est lu qu'en partie (signalé) ; « Allow » et « Disallow » mal orthographiés restent sans effet (signalés) ; Amzn-SearchBot est absent de la table ; les préférences d'entraînement ne sont pas évaluées ; le fichier est lu en entier, au-delà des 500 Kio de Google ; le nombre de chemins n'est pas plafonné (cas retiré pour tenir la longueur).

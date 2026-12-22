# set-a-decoy-page-to-spot-rogue-bots — relevé du testeur

Noms de test Python ; les jumeaux JavaScript portent le même nom. Aucun marquage.

| # | Où | Affirmation | Statut | Test |
|---|---|---|---|---|
| 1 | N0 breaking_point | 200 pages prises via le plan du site, rien au rapport ; témoin | démontrée | test_point_de_rupture_un_aspirateur_… |
| 2 | verdict, docstring | curieux, image posée ailleurs, adresse partagée : au rapport | démontrée | test_une_personne_curieuse_…, test_une_image_…, test_une_adresse_partagee_… |
| 3 | docstring | groupe nommé qui ignore « * » ; règle la plus longue ; Allow à égalité | démontrée | test_un_groupe_nomme_…, test_la_regle_la_plus_longue_…, test_sans_groupe_… |
| 4 | docstring | lien non affiché ; texte qui dit de ne pas suivre ; nofollow | démontrée (attributs) | test_le_lien_est_cache_… |
| 5 | docstring, verdict | hors lecteur d'écran et clavier ; « hidden » seul annulé par « display: block » | vérifiée hors suite (ci-dessous) | — |
| 6 | docstring | URL complète non reconnue ; casse et barre finale comptent | démontrée | test_ce_que_robots_txt_n_interdit_pas_… |
| 6 bis | docstring | adresse accentuée, brute ou encodée, dans les trois endroits | démontrée | test_une_adresse_accentuee_…, test_une_autre_adresse_accentuee_…, test_la_longueur_d_une_regle_… |
| 7 | raisons rendues | « internal network address », et les deux erreurs | démontrée | test_une_adresse_interne_…, test_un_groupe_nomme_…, test_un_leurre_… |
| 8 | N0 production | vide, énorme, hostile, encodage, limite de ligne | démontrée | test_production_* |
| 9 | docstring | un robot peut garder une vieille copie un jour | non testable : RFC 9309 | — |

## Vérification dans Chromium (Playwright, hors suite)

Trois liens dans un « nav », arbre d'accessibilité puis deux tabulations.

| Lien essayé | Dans l'arbre d'accessibilité | Atteint au clavier |
|---|---|---|
| « DECOY_LINK » | non | non |
| « DECOY_LINK » avec « nav a{display:block} » | non | non |
| « hidden » seul avec « nav a{display:block} » | oui | oui |

Aucun lecteur d'écran réel n'a été essayé.

## Dix entrées ordinaires

Lignes au format « combined », écrites pour l'essai (aucun journal réel disponible).

| Entrée | Rendu |
|---|---|
| visiteur, page produit | rien |
| robot qui suit tous les liens | au rapport, read_rules faux |
| robot poli (robots.txt puis produits) | rien |
| robots.txt puis leurre | au rapport, read_rules vrai |
| relais non réglé (127.0.0.1) | écartée, « internal network address » |
| personne curieuse | au rapport, comme un robot |
| leurre sans barre finale (301) | rien : robots.txt ne l'interdit pas |
| IPv6, agent « - » | au rapport |
| poignée TLS sur le port HTTP (400) | rien |
| ligne du journal d'erreurs nginx | comptée illisible |

## Correction après la relecture A

Le leurre, les règles et le journal sont ramenés à une même écriture avant comparaison.
Les trois premières lignes de l'avis, « /archives-privées/ » écrite brute ou encodée,
rendent toutes 198.51.100.7 au rapport ; toutes les combinaisons sont dans les tests.

- Ajouté : la forme « \xC3\xA9 » que nginx écrit quand le robot envoie l'accent brut.
- Ajouté : un leurre qui porte « ? » ou « # » est refusé ; il donnait un rapport vide.
- « %2F » n'est plus lu comme une barre : c'est une autre adresse.
- Sans navigateur au journal, les deux langages rendent un agent nul (remarque de l'avis).
- Quarante mille triplets tirés au hasard : aucun écart entre Python et JavaScript.

## Non testable, et pourquoi

Le comportement des robots réels et des lecteurs d'écran.

## Écarté

Les pièges qui servent du contenu sans fin ou faux (HellPot, par exemple) : la mission les exclut.
fail2ban n'a pas été essayé : il bannit, et ne compare pas robots.txt au leurre.

## Longueur

Lignes hors vides, commentaires et docstrings : 75 en Python, 75 en JavaScript.

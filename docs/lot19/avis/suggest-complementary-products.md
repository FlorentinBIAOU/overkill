ACCEPTÉE

## Ce que j'ai exécuté

- Tests de la fiche : verts, Python et JavaScript. Les deux moitiés du point de rupture sont démontrées, avec leurs témoins.
- 300 petites boutiques tirées au hasard (accents, identifiants numériques, emoji, \r\n en fin d'identifiant, articles en double, ex aequo, groupes, produits indisponibles) : aucun écart entre les deux langages.
- Quatre boutiques de mon choix : paire présente dans presque toutes les commandes, cafetière et filtres, espace de largeur nulle, tailles d'un même vêtement. Les raisons rendues sont exactes.
- Corpus Online Retail II, à partir du CSV converti par le rédacteur, avec les scripts du relevé. Tout se retrouve à l'identique : 41 353 commandes, 4 943 produits, 378 écartées, 531 et 367 produits sans suggestion, 3 663 cas ; meilleures ventes 0,201, N0 0,473 avec ou sans lift, 0,480 au minimum de 1 (sans lift) ou de 2, cosinus 0,443, SVD de 0,351 à 0,381, TF-IDF 0,336 ; 908 premières suggestions sur 4 045 partagent les deux derniers mots.
- Table complète du corpus : 4 943 lignes identiques en Python et en JavaScript.
- Construction, machine chargée : 16 s en Python, 6 s en JavaScript ; l'ordre annoncé tient. Lecture d'une ligne en Python : moins d'une microseconde, donc `<1 ms` est juste pour la consultation.
- Sources ouvertes : UCI, Shopify, WooCommerce et mlxtend disent ce que la fiche leur fait dire.
- Le verdict découle des mesures, y compris celles qui ne flattent pas les seuils par défaut, publiées. Français et anglais concordent. Zone d'essai exécutée dans les deux langues.

## Remarques, sans refus

- Avec un lift minimal de 1,5, un article présent dans plus des deux tiers des commandes ne peut jamais être proposé. Dans une boutique spécialisée, 30 commandes « cafetière et filtres » et 5 « cafetière » seule ne donnent aucune suggestion. Le code rend « no companion reaches min_lift » et la docstring invite à lire les raisons, mais une phrase sur ce cas aiderait un petit catalogue.
- Un espace de largeur nulle dans un identifiant le sépare de son jumeau du catalogue.

ACCEPTÉE

# Relecture D, 22 décembre 2026

## Exécuté

- `node scripts/test-snippets.mjs <id>` : vert. `check-figures`, `check-raisons` et `check-content` sont rouges dans le dépôt, mais aucune ligne ne vise cette fiche ; les autres contrôles de contenu sont verts. Zone d’essai exécutée en français et en anglais.
- Sept scénarios à moi, dans les deux langages, sorties identiques, durées d’attente comprises :
  - trois fautes puis réussite : tout passe, le compteur repart ;
  - sept fautes en trois minutes : cinq admises, puis blocage de 750 s et 720 s ;
  - douze adresses sur un même compte : dix admises, puis vérification ; la titulaire, depuis une adresse neuve, reçoit la vérification, puis passe avec `challenge_passed` ;
  - vingt-cinq comptes depuis une adresse : vingt admis, cinq bloqués ; un appareil connu passe ; l’adresse se libère à la fin de la fenêtre ;
  - un attaquant qui intercale des connexions réussies à son propre compte ne remet pas le compteur de l’adresse à zéro : blocage à la même limite ;
  - la réussite d’un autre compte ne rend pas d’essais au couple visé ;
  - noms en grec, en turc, et de quatre cents caractères : lus, sans erreur.
- Chiffres publiés rejoués par les tests : 1 000 essais sur 1 000 passent, 20 depuis une seule adresse. L’essai donne 40 sur 40 et 20 sur 40, comme écrit.
- Sources ouvertes : OWASP (deux pages), NIST SP 800-63B, rate-limiter-flexible 11.9.0 (ISC), django-axes 9.1.1 (MIT). Les citations y sont. La recette « Login endpoint protection » borne bien l’adresse et le couple ; le réglage par défaut de django-axes est bien `["ip_address"]`. Aucune des deux bibliothèques n’a été exécutée.

Le verdict découle des tests. Le français et l’anglais disent la même chose.

## Remarques

- La même page de rate-limiter-flexible porte aussi une recette minimale qui, elle, compte par compte. La fiche parle de « la recette de connexion », ce qui est exact ; nommer « Login endpoint protection » lèverait le doute.
- Le nombre de clés gardées en mémoire n’a pas de plafond dans la fenêtre : un attaquant qui invente des comptes le fait grossir. La docstring pourrait le dire.

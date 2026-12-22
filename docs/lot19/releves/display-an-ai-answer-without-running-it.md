# display-an-ai-answer-without-running-it — relevé

Python : `n0.test.py`. JavaScript : `n0.test.js` (jsdom 28.1.0, DOMPurify 3.5.2).

| # | Où | Affirmation | Statut | Test |
|---|---|---|---|---|
| 1 | breaking_point | un hôte autorisé qui relaie passe ; l'envoi direct est retiré | démontrée | point_de_rupture |
| 2 | docstring | aucune image chargée, le texte alt reste | démontrée | une_image_ne_charge_rien |
| 3 | docstring | seul https vers un hôte écrit en entier reste | démontrée | toute_adresse_qui_n_est_pas_exactement_autorisee |
| 4 | docstring | une liste vide ne veut pas dire « rien retiré » | démontrée | ce_que_la_liste_des_retraits_ne_dit_pas |
| 5 | verdict | réglages d'origine : script retiré, image et lien gardés | démontrée | le_reglage_par_defaut |
| 6 | corps | sans échappement du HTML brut, `<String>` disparaît | démontrée | html_brut_non_echappe |
| 7 | corps | une adresse en clair reste du texte | démontrée | une_adresse_ecrite_en_clair |
| 8 | docstring | plafonds de longueur et de balises | démontrée | limite_de_longueur, limite_de_balises |
| 9 | scenario | les deux cas publiés | sources consultées, non rejoués | — |
| 10 | escalate_when, N1 à N3 | avis sur des modèles | non testable : aucun modèle exécuté | — |

## Dix entrées ordinaires

Markdown rendu par markdown-it-py (CommonMark, `html: False`, tableaux et texte barré),
dans un environnement d'essai hors dépôt ; hôte autorisé : docs.python.org. Les deux
langages rendent le même HTML et la même liste sur les dix.

| Entrée | Ce qui sort |
|---|---|
| liste numérotée avec gras | inchangée |
| lien vers docs.python.org | conservé, `rel` ajouté |
| tableau à colonne alignée à droite | tableau conservé, alignement perdu |
| code en ligne et bloc Java avec `List<String>` | conservé, classe de langage perdue |
| « Si a < b et b > c, alors & c'est tout. » | inchangée |
| `[le support](mailto:support@example.com)` et une adresse en clair | le lien perd son adresse, **absente de la liste** ; l'adresse en clair reste du texte |
| `![Schéma du réseau](https://images.example.org/schema.png)` | `<img alt="Schéma du réseau">`, adresse listée |
| citation, barré, italique, filet | inchangés |
| liste de tâches | `[ ] à faire`, `[x] fait` en texte |
| liens `#details` et `/tarifs` | adresses retirées et listées |

## Ce que les essais ont changé

- jsdom 28.1.0 lève `RangeError` (pile dépassée) sur quelques milliers de balises
  imbriquées, à une profondeur qui dépend de la forme et de la taille de la pile. Le
  plafond est passé à 2 000 balises ouvrantes, testé sur quatre formes d'imbrication.
  Conséquence : un tableau de quelques centaines de lignes sort en texte brut.
- DOMPurify retire les blancs autour d'une adresse, nh3 non : le code Python les retire
  aussi.
- `https://collect.example\@docs.example.com/` est refusé par un motif strict plutôt
  que par un analyseur d'adresses.

## Non testable, et pourquoi

Le comportement d'un vrai navigateur (chargement des images) : les tests lisent le HTML
rendu, ils n'ouvrent pas de page. La zone d'essai tourne à la construction du site ;
`npm run test:tryout` n'a pas été lancé.

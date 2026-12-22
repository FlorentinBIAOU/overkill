REFUSÉE

# Avis du relecteur G, 22 décembre 2026

La fiche dit bien qu’aucun niveau ne permet d’accuser quelqu’un. Mais son code signale comme parole d’assistant des phrases ordinaires de personnes qui parlent d’IA, et la fiche ne le dit pas.

## Motif 1 : une personne qui parle de ChatGPT est signalée comme un assistant qui se nomme

Entrées à moi, mêmes réponses en Python et en JavaScript :

| Entrée | Sortie obtenue | Relevé |
|---|---|---|
| En tant qu’IA générative, ChatGPT est pratique, mais je n’ai pas confiance dans ses réponses. | `trace`, non citée | « En tant qu’IA générative, ChatGPT est pratique, mais je n’ai » |
| En tant que modèle de langage, ChatGPT se trompe parfois, donc je ne peux pas m’y fier. | `trace`, non citée | jusqu’à « donc je ne peux » |
| En tant qu’IA, Siri me déçoit : je ne suis pas convaincue. | `trace`, non citée | jusqu’à « je ne suis » |
| I’m a language model researcher at a small lab. | `trace`, non citée | « I’m a language model » |
| I am an AI assistant professor in Lyon. | `trace`, non citée | « I am an AI assistant » |
| The function return0file1 is deprecated. | `trace`, famille `markup` | « turn0file1 » |

Sortie attendue : `none` pour les six.

- Causes : le motif français accepte jusqu’à soixante caractères quelconques entre « En tant qu’IA » et « je », donc un autre sujet. Le motif anglais ne regarde pas le mot qui suit « language model » ou « AI assistant ». Le code `turn0…` est cherché au milieu d’un mot.
- Cela dément la docstring, « l’assistant qui se nomme à la première personne », et le commentaire « First person only: "GPT-4, as an AI language model, has limits" is not a trace ». La même phrase suivie de « je » est une trace.
- La fiche n’annonce qu’une fausse alerte, la citation sans marque. Le verdict présente l’alarme comme le point fort du niveau.
- C’est l’entrée du lecteur visé : une copie ou une lettre de motivation qui parle d’IA. Sur la page, l’essai affiche alors « Une trace d’assistant ».

Attendu : ces phrases rendues `none`, avec un test pour chacune dans les deux langages. Une limite écrite ne suffirait que pour les formes que le code ne peut pas séparer, comme « As an AI language model, I find ChatGPT disappointing ».

## Motif 2 : les chiffres qui ferment N1 dépendent d’un réglage que rien ne dit

La page écrit qu’un classifieur « signale à tort environ un texte humain sur huit, et plus d’un tiers des réponses humaines rédigées d’un ton posé ».

J’ai refait l’essai sur les mêmes données et avec la même bibliothèque : entraînement sur la validation, mesure sur 350 réponses humaines, 360 de ChatGPT et 61 au ton posé.

| Lettres, 2 à 5 | ChatGPT reconnu | Humains signalés | Ton posé |
|---|---|---|---|
| fiche (relevé) | 96,7 % | 12,6 % | 23 sur 61 |
| classes rééquilibrées, C = 1 | 96,9 % | 12,3 à 12,6 % | 24 à 30 sur 61 |
| réglage par défaut (C = 1, sans rééquilibrage) | 90,8 à 93,6 % | 6,9 à 7,1 % | 9 à 15 sur 61 |
| C = 10, sans rééquilibrage | 93,1 à 95,3 % | 4,6 à 6,6 % | 10 à 15 sur 61 |

Sur les mots, je retrouve exactement la ligne du relevé (95,6 % ; 13,1 % ; 21 ; 62) avec `class_weight="balanced"`, `sublinear_tf` et `min_df=3`.

Les chiffres publiés sont donc obtenus, mais avec un réglage qui double presque les fausses alertes, sans que la fiche ni le relevé le disent. C’est présenter comme limite de l’approche ce qu’un réglage réduit (R5). La conclusion peut tenir : même au mieux, environ une réponse humaine sur vingt est signalée, et une sur six au ton posé. Attendu : donner le réglage dans le relevé, et une phrase vraie pour les réglages ordinaires.

## Chiffres vérifiés à leur source

- OpenAI, 26 %, 9 % et le retrait du 20 juillet 2023 : exacts. Le calcul donne bien 76 %.
- Liang et al. : 91 copies, sept détecteurs, 61,22 %, 18 copies signalées par les sept : exacts.
- Antoun et al., tableau 3 : 62,26 % et 45,90 % sur 61 réponses : exacts. « Près de quatre sur dix » en découle.
- Jabarian et Imas, Pangram (0 % sur les 91 copies, exactitude seule pour le français), licence MIT et langues du modèle : exacts.
- Wikipédia : les codes cités et la phrase sur `utm_source` y sont.
- Corpus rejoué en entier : 0 trace sur 46 817 et 11 711 réponses humaines ; 49 sur 21 466 et 15 sur 5 396 réponses de ChatGPT ; 0 sur 106 de Bing ; 0 sur 61 au ton posé. Tout concorde avec le relevé.
- Les jeux que le rédacteur n’avait pas atteints : aucune trace sur 235 et 4 454 réponses de foires aux questions en français. Ces corpus ne parlent guère d’IA, ce qui explique qu’ils ne montrent pas le motif 1.

## Exécuté

- `test-snippets` sur la fiche : vert. `check-figures`, `check-longueur-rupture`, `check-chiffres-tenus`, `check-egress`, `check-marquages`, `check-adaptateur` : verts. `check-raisons` est rouge pour une autre fiche. `check-content` ne reproche à celle-ci que son essai sans fiche publiée, effet du brouillon.
- Vingt-neuf phrases à moi dans les deux langages : aucun écart entre Python et JavaScript.
- Essai exécuté en français et en anglais. Lignes utiles : 69 en Python, 75 en JavaScript, soit le plafond.
- Le français et l’anglais disent la même chose.

## Remarques

- Les taux d’OpenAI viennent d’un jeu de textes anglais choisis pour être difficiles, et la page ajoute que l’outil fait nettement moins bien dans les autres langues. Le verdict gagnerait à dire « sur des textes anglais ».
- « Je suis une IA et je ne peux pas répondre », « En tant qu’assistant virtuel, je ne peux pas vous aider » et « I’m an AI and don’t have personal opinions » rendent `none`. La fiche prévient que `none` ne prouve rien, mais ce sont des formes courantes.
- Un guillemet droit isolé plus tôt dans la ligne, comme dans « Écran de 24" : en tant qu’IA, je ne peux pas répondre », fait passer la trace pour une citation.

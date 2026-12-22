# detect-ai-generated-text — relevé

| # | Où | Affirmation | Statut | Test |
|---|---|---|---|---|
| 1 | breaking_point | sans « En tant qu’IA », la réponse passe | démontrée | point de rupture : retirer la phrase suffit |
| 2 | breaking_point | témoin : avec « En tant qu’IA », elle est repérée | démontrée | point de rupture : témoin… |
| 3 | verdict | 26 % et 9 %, un texte sur dix : 76 % d’alertes sur une personne | démontrée (calcul) ; les deux taux sont ceux d’OpenAI | verdict : les taux publiés par OpenAI |
| 4 | N2 | 61,22 % de copies du TOEFL signalées | chiffre de l’article, repris dans le calcul | les copies du TOEFL |
| 5 | docstring | les trois familles, ChatGPT, Gemini, Grok, DeepSeek, Perplexity | démontrée | chaque trace connue est relevée |
| 5 bis | docstring | une personne qui écrit sur l’IA n’est pas signalée | démontrée sur les six entrées de l’avis et 56 phrases à moi | une phrase ordinaire ne déclenche rien |
| 5 ter | docstring | de vrais refus rendent « none » (assistant virtuel, assistant IA, « En tant qu’IA, je ne peux pas… ») | démontrée | limite : de vrais refus sont manqués |
| 6 | docstring | ton soigné, tirets, « Certainly! », « [Votre nom] » ne déclenchent rien | démontrée | une phrase ordinaire ne déclenche rien |
| 7 | docstring | guillemets, accents graves, « > » : citation ; sans marque : trace | démontrée | une citation est dite citation ; limite : citation sans marque, plaisanterie ou code expliqué |
| 7 bis | docstring | guillemet ouvert dans les 2 000 caractères ; guillemet isolé de « 24" » | démontrée | limite : une citation ouverte trop loin… ; une citation est dite citation |
| 8 | N1 | selon le réglage, d’un humain sur vingt à un sur sept ; au ton posé, d’un sur sept à près de la moitié | mesurée hors test, voir plus bas | — |
| 9 | N2 | près de quatre réponses humaines sur dix | non testable : modèle non exécuté, tableau 3 d’Antoun et al. | — |
| 10 | N3 | avis sans pièce ni taux connu | non testable : aucun appel de modèle | — |
| 11 | corps | aucune réponse humaine signalée, une réponse de ChatGPT sur mille | mesurée hors test, voir plus bas | — |

Choix R3 : le premier geste d’un développeur est un détecteur en ligne ou un modèle ouvert. Le
premier envoie le texte à un tiers ; le second n’a pas été exécuté (ni torch ni transformers ici).
Aucun n’a été essayé pour cette fiche.
Latence « ~10 ms », par appel, sur des réponses du corpus mises bout à bout :

| Caractères | Python | JavaScript |
|---|---|---|
| 760 | 0,34 ms | 0,18 ms |
| 3 000 | 1,6 ms | 0,4 ms |
| 6 000 | 3,4 ms | 0,6 ms |
| 20 000 | 16 ms | 2,3 ms |
| 100 000 | 76 ms | 10 ms |

## Mesures sur almanach/hc3_french_ood

Archive lue en entier. Les réponses humaines et de ChatGPT sont traduites de l’anglais ; celles de
Bing et les 61 réponses humaines au ton posé sont écrites en français. La liste de phrases a été
ajustée sur la validation seule ; l’entraînement a été passé ensuite.

| Jeu | Textes | N0 : trace |
|---|---|---|
| validation, humains | 11 711 | 0 |
| validation, ChatGPT | 5 396 | 5 (15 avec la première version) |
| entraînement, humains | 46 817 | 0 |
| entraînement, ChatGPT | 21 466 | 20 (49 avec la première version) |
| Bing | 106 | 0 |
| humains au ton posé | 61 | 0 |
| foires aux questions en français, humains | 235 et 4 454 | 0 |

La version corrigée manque donc plus de refus que la première : c’est le prix choisi pour ne plus
signaler une personne qui parle d’IA. Ces corpus ne parlent guère d’IA et ne montrent pas ce défaut ;
les phrases de l’avis et les 56 des tests, si.

N1, TF-IDF puis régression logistique (scikit-learn 1.7.2), entraîné sur la validation, mesuré sur 360
réponses de ChatGPT, 350 réponses humaines, 61 au ton posé et 106 de Bing. « Réglage » : mots de 1 à 2
ou lettres de 2 à 5 ; « sublinéaire » : `sublinear_tf` et `min_df=3`, sinon `min_df=2` ; « rééquilibré » :
`class_weight="balanced"`. `max_features=300000`.

| Traits | sublinéaire | rééquilibré | C | ChatGPT reconnu | humains signalés | ton posé (61) | Bing (106) |
|---|---|---|---|---|---|---|---|
| mots | non | non | 1 | 90,8 % | 8,9 % | 14 | 48 |
| mots | non | non | 10 | 92,2 % | 5,1 % | 13 | 50 |
| mots | non | oui | 1 | 95,6 % | 13,1 % | 23 | 67 |
| mots | non | oui | 10 | 94,7 % | 8,9 % | 19 | 55 |
| mots | oui | non | 1 | 91,9 % | 6,3 % | 12 | 37 |
| mots | oui | non | 10 | 93,9 % | 4,9 % | 13 | 41 |
| mots | oui | oui | 1 | 95,6 % | 13,1 % | 21 | 62 |
| mots | oui | oui | 10 | 96,4 % | 8,6 % | 15 | 51 |
| lettres | non | non | 1 | 90,8 % | 7,1 % | 15 | 48 |
| lettres | non | non | 10 | 93,1 % | 6,6 % | 15 | 50 |
| lettres | non | oui | 1 | 96,9 % | 12,6 % | 30 | 72 |
| lettres | non | oui | 10 | 95,8 % | 7,1 % | 19 | 58 |
| lettres | oui | non | 1 | 93,6 % | 6,9 % | 9 | 46 |
| lettres | oui | non | 10 | 95,3 % | 4,6 % | 10 | 50 |
| lettres | oui | oui | 1 | 96,9 % | 12,3 % | 24 | 63 |
| lettres | oui | oui | 10 | 96,9 % | 6,6 % | 13 | 60 |
| lettres, dans le mot | non | non | 1 | 89,4 % | 8,6 % | 14 | 43 |
| lettres, dans le mot | non | non | 10 | 93,3 % | 7,1 % | 15 | 43 |
| lettres, dans le mot | non | oui | 1 | 96,7 % | 15,1 % | 28 | 70 |
| lettres, dans le mot | non | oui | 10 | 95,3 % | 10,6 % | 19 | 57 |
| lettres, dans le mot | oui | non | 1 | 92,8 % | 6,6 % | 10 | 38 |
| lettres, dans le mot | oui | non | 10 | 94,4 % | 5,4 % | 10 | 48 |
| lettres, dans le mot | oui | oui | 1 | 96,4 % | 14,9 % | 22 | 61 |
| lettres, dans le mot | oui | oui | 10 | 96,4 % | 8,6 % | 16 | 59 |

Les chiffres de la première version de la fiche venaient du seul réglage rééquilibré, C = 1.

## Dix entrées ordinaires

| # | Entrée | Début | Décision |
|---|---|---|---|
| 1 | réponse de Bing en français | « Selon les résultats de recherche, l'airbag est un dispositif… » | none : texte de machine manqué |
| 2 | réponse humaine, même question | « L’airbag conducteur ou volant se déploie en 30 millisecondes… » | none |
| 3 | réponse humaine de forum, traduite | « J'ai entendu trois théories. La première… » | none |
| 4 | réponse de ChatGPT | « Le temps semble passer plus vite à mesure que vous vieillissez… » | none : texte de machine manqué |
| 5 | réponse de ChatGPT qui refuse | « Je suis désolé, mais je suis un grand modèle de langage… » | trace |
| 6 | page d’aide de Wikipédia en français, texte source | « Comprendre les principes fondateurs… » | link ; le code de référence qu’elle cite est « quoted » |
| 7 | section « Prompt refusal » de Wikipédia | « As an AI language model, I can't directly… » | none : la phrase suit un modèle de mise en page, pas une fin de phrase |
| 8 | article Wikipédia, joueur de rugby | « Following their marriage, Burgess and Graham settled… » | link |
| 9 | brouillon Wikipédia, Super GT | « JAF-GT300 cars are generally Japanese makes… » | trace (【29†L582-L589】) |
| 10 | section « placeholder text » de Wikipédia | « AI chatbots may generate responses with… » | none : les blancs à remplir ne sont pas cherchés |

Le point de rupture vient des lignes 1 et 4 : la copie propre est la première chose qui casse.

## Non testable, et pourquoi

Lignes 8 à 11 : elles demandent des données ou des modèles que les tests ne chargent pas. La fiche
les dit en toutes lettres, sauf les chiffres publiés par d’autres, qui sont sourcés.

Les chiffres favorables aux détecteurs commerciaux (étude de Chicago, rapport de Pangram) sont
donnés dans la fiche. Aucune mesure indépendante n’a été trouvée sur le français de non-natifs.

## Infirmé, et ce que le code fait réellement

Rien.

## Défauts de production

Rien de marqué. Limites connues : citation sans marque, plaisanterie, fiction,
phrase d’assistant employée à propos d’un outil, langues autres que le français et l’anglais,
codes que les assistants inventeront après cette liste.

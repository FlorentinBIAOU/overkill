# detect-ai-generated-text — relevé

| # | Où | Affirmation | Statut | Test |
|---|---|---|---|---|
| 1 | breaking_point | sans « En tant qu’IA », la réponse passe | démontrée | point de rupture : retirer la phrase suffit |
| 2 | breaking_point | témoin : avec « En tant qu’IA », elle est repérée | démontrée | point de rupture : témoin… |
| 3 | verdict | 26 % et 9 %, un texte sur dix : 76 % d’alertes sur une personne | démontrée (calcul) ; les deux taux sont ceux d’OpenAI | verdict : les taux publiés par OpenAI |
| 4 | N2 | 61,22 % de copies du TOEFL signalées | chiffre de l’article, repris dans le calcul | les copies du TOEFL |
| 5 | docstring | les trois familles, ChatGPT, Gemini, Grok, DeepSeek, Perplexity | démontrée | chaque trace connue est relevée |
| 6 | docstring | ton soigné, tirets, « Certainly! », « [Votre nom] » ne déclenchent rien | démontrée | une phrase ordinaire ne déclenche rien |
| 7 | docstring | guillemets, accents graves, « > » : citation ; sans marque : trace | démontrée | une citation est dite citation ; limite : une citation sans marque… |
| 8 | N1 | un humain sur huit, plus d’un tiers au ton posé | mesurée hors test, voir plus bas | — |
| 9 | N2 | près de quatre réponses humaines sur dix | non testable : modèle non exécuté, tableau 3 d’Antoun et al. | — |
| 10 | N3 | avis sans pièce ni taux connu | non testable : aucun appel de modèle | — |
| 11 | corps | aucune réponse humaine signalée, deux réponses de ChatGPT sur mille | mesurée hors test, voir plus bas | — |

Choix R3 : le premier geste d’un développeur est un détecteur en ligne ou un modèle ouvert. Le
premier envoie le texte à un tiers ; le second n’a pas été exécuté (ni torch ni transformers ici).
Aucun n’a été essayé pour cette fiche.
Latence « <1 ms » : mille appels en Python sur une réponse de 762 caractères, 0,35 ms par appel.

## Mesures sur almanach/hc3_french_ood

L’archive a été lue jusqu’à une coupure du réseau ; les jeux « gouv » et « ChatGPT natif » n’ont pas
été atteints. Les réponses humaines et de ChatGPT sont traduites de l’anglais ; celles de Bing et
les 61 réponses humaines au ton posé sont écrites en français.

| Jeu | Textes | N0 : trace |
|---|---|---|
| validation, humains | 11 711 | 0 |
| validation, ChatGPT | 5 396 | 5 avant ajustement, 15 après |
| entraînement, humains (non regardé) | 46 817 | 0 |
| entraînement, ChatGPT (non regardé) | 21 466 | 49 |
| Bing | 106 | 0 |
| humains au ton posé | 61 | 0 |

L’ajustement a ajouté « modèle linguistique » et « mes connaissances ont été coupées ».

N1, TF-IDF puis régression logistique (scikit-learn 1.7.2), entraîné sur la validation :

| Traits | ChatGPT reconnu (360) | humains signalés (350) | humains au ton posé (61) | Bing reconnu (106) |
|---|---|---|---|---|
| mots, 1 à 2 | 95,6 % | 13,1 % | 21 | 62 |
| lettres, 2 à 5 | 96,7 % | 12,6 % | 23 | 64 |

## Dix entrées ordinaires

| # | Entrée | Début | Décision |
|---|---|---|---|
| 1 | réponse de Bing en français | « Selon les résultats de recherche, l'airbag est un dispositif… » | none : texte de machine manqué |
| 2 | réponse humaine, même question | « L’airbag conducteur ou volant se déploie en 30 millisecondes… » | none |
| 3 | réponse humaine de forum, traduite | « J'ai entendu trois théories. La première… » | none |
| 4 | réponse de ChatGPT | « Le temps semble passer plus vite à mesure que vous vieillissez… » | none : texte de machine manqué |
| 5 | réponse de ChatGPT qui refuse | « Je suis désolé, mais je suis un grand modèle de langage… » | trace |
| 6 | page d’aide de Wikipédia en français, texte source | « Comprendre les principes fondateurs… » | link ; le code de référence qu’elle cite est « quoted » |
| 7 | section « Prompt refusal » de Wikipédia | « As an AI language model, I can't directly… » | trace : citation sans marque |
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

Rien de marqué. Limites connues : citation sans marque, langues autres que le français et l’anglais,
codes que les assistants inventeront après cette liste.

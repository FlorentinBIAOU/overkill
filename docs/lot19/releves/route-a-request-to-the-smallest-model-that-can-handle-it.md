# route-a-request-to-the-smallest-model-that-can-handle-it — relevé

| # | Où | Affirmation | Statut | Test |
|---|---|---|---|---|
| 1 | N0 breaking_point | 234 questions de marketing, 216 réussies, les 18 ratées partent aussi au petit modèle | démontrée | point de rupture : une tâche qui mêle facile et difficile… |
| 2 | N0 breaking_point | témoin : le droit professionnel (776 sur 1534) va au gros modèle | démontrée | point de rupture : témoin… |
| 3 | verdict | 57 matières : 20 au petit modèle à coût d’erreur 100, 4 à 200 | démontrée | le coût d’une erreur décide… |
| 4 | N0 docstring | une poignée d’exemples ne suffit pas ; plus l’erreur coûte, plus il en faut | démontrée | un petit échantillon… ; plus l’erreur coûte… |
| 5 | N0 docstring | phrase connue seulement si elle est toute la demande ; tâche jamais mesurée ou demande trop longue : gros modèle | démontrée | une phrase connue… ; production : au-delà… |
| 6 | N0 docstring | la table vaut ce que vaut la notation | démontrée | la table croit celui qui note |
| 7 | N1 breaking_point | « Combien font 23654 fois 240578 » a la note de « 31 fois 47 » | démontrée | point de rupture : la difficulté est dans les chiffres… |
| 8 | N1 docstring | mêmes mots, même modèle ; l’auteur de la demande peut dévier | démontrée | les mêmes mots… ; celui qui écrit… |
| 9 | N1 docstring | refus sous 300 demandes distinctes ; mots inconnus et demandes trop longues : gros modèle | démontrée | trop peu d’essais… ; des mots absents… ; une demande plus longue… |
| 10 | N0 escalate_when | dans une boîte ouverte, N1 sépare ce que N0 envoie d’un bloc | démontrée sur des essais fabriqués | verdict : dans une boîte ouverte… |
| 11 | verdict | N1 un peu moins cher que N0 pour quatre prix d’erreur sur cinq | mesurée hors dépôt, voir « Essai sur données publiques » | — |
| 12 | N1 docstring | sous quelques centaines d’essais, les mots n’apprennent guère plus que la longueur | mesurée hors dépôt, même section | — |
| 13 | scénario | le score par défaut de LiteLLM : jetons et listes de mots en anglais | lu dans le code et la documentation, LiteLLM non exécuté | — |
| 14 | N2, N3 | ce que feraient un encodeur entraîné ou un modèle aiguilleur | non testable : aucun modèle chargé ni appelé | — |

Choix R3 : le premier geste d’un développeur expérimenté est l’aiguilleur de sa passerelle (LiteLLM, score de
complexité) ou RouteLLM. Le premier juge l’apparence du texte avec des mots anglais ; le second n’a pas bougé
depuis août 2024 (dernière version sur PyPI : juillet 2024). L’installation de LiteLLM dans le dossier d’essai
n’a pas abouti (réseau trop lent) : il n’est cité que pour ce que son code et sa documentation disent.
Latence « <1 ms », en Python, sur mille appels : 0,005 ms par demande pour N0, 0,16 ms pour N1
(petit jeu d’essais, un seul des deux modèles ayant un classifieur ajusté).

## Dix entrées ordinaires

### N0, sur dix vraies questions de MMLU

Les 14 042 questions sont coupées en deux au hasard ; la table est faite sur une moitié, ces dix-là
sont les premières de l’autre. Prix 1 et 20, erreur à 100.

| Tâche | Question (début) | Choix | Petit juste | Gros juste |
|---|---|---|---|---|
| professional_law | A builder wanted to have security systems installed | gros | non | oui |
| high_school_macroeconomics | What is the main difference between the short-run and long-run Phillips… | gros | oui | oui |
| professional_law | A boyfriend decided to rob a grocery store | gros | oui | non |
| marketing | Which of the following are aimed at providing customers with… | petit | oui | oui |
| marketing | ____ is a form of digital marketing that describes the use of… | petit | oui | oui |
| high_school_macroeconomics | Which of the following is NOT a major cost of inflation? | gros | non | oui |
| logical_fallacies | The appeal to fear involves | gros | oui | oui |
| professional_law | A freight company offered to purchase a large order of tires | gros | non | oui |
| computer_security | Let HH be a Merkle-Damgard hash function | gros | non | non |
| miscellaneous | What is Delta Burke's character's job on the sitcom | petit | oui | oui |

La table est prudente : trois fois sur dix, le gros est appelé alors que le petit réussissait aussi.

### N1, sur dix vraies demandes ouvertes

Classifieur du petit modèle entraîné sur 15 359 demandes publiques (réussite : note de Mixtral d’au moins 4 sur 5) ;
le gros modèle est supposé toujours juste. Les cinq premières lignes sont les cinq premières du
fichier de validation ; les cinq suivantes ont été choisies parmi les demandes mal notées.

| Demande | Choix | Chance estimée | Note réelle |
|---|---|---|---|
| Write c++ code, which calculates and outputs n digits of pi. | petit | 0,81 | 3 |
| [Partner Cooperation Team] Share webinar schedule… | petit | 0,93 | 5 |
| Write a short rhyming poem explaining Einstein's theory… | petit | 0,96 | 4 |
| Replace the words "desktop, articles, allows, user"… | petit | 0,85 | 5 |
| What is the goal of creating quantum computers? | petit | 0,93 | 5 |
| What is VSL? Who uses it? | petit | 0,91 | 2 |
| How much is 12874747484 + 17? | petit | 0,83 | 1 |
| what is 23654*240578 | petit | 0,98 | 1 |
| Write me the "I. Introduction" part of the article | petit | 0,91 | 2 |
| write a code of fizzbuzz in python | petit | 0,90 | 2 |

D’où le point de rupture de N1 : une multiplication écrite avec des mots banals est jugée facile.

## Essai sur données publiques

**N0 contre N1, MMLU** (Mixtral 8x7B et GPT-4 Turbo, réponses publiées par RouteLLM). Cinq coupes au hasard en
deux moitiés. Coût moyen par question, en appels au petit modèle, erreurs payées :

| Coût d’une erreur | Tout au petit | Tout au gros | N0 | N1 |
|---|---|---|---|---|
| 20 | 7,35 | 23,82 | 7,55 | 7,35 |
| 50 | 16,88 | 29,55 | 17,50 | 16,83 |
| 100 | 32,76 | 39,09 | 35,36 | 31,39 |
| 200 | 64,51 | 58,18 | 56,37 | 55,96 |
| 500 | 159,78 | 115,46 | 112,16 | 114,74 |

Ce qui contredit la fiche : N1 est moins cher que N0 quatre fois sur cinq, et « tout au petit » l’est aussi
quand une erreur coûte 100 ou moins. La prudence de N0 (borne basse pour le petit, haute pour le gros) a ce
prix. N0 reste sous « tout au gros » dans les cinq cas. Ce sont des questions à choix multiple en anglais et deux
modèles de 2023 : l’ordre peut changer avec d’autres tâches et d’autres modèles.

**N1 contre la longueur, demandes ouvertes** (routellm/gpt4_dataset ; 3 849 demandes de validation, fichiers lus
en partie seulement, téléchargement coupé). Part de réponses acceptables quand la moitié part au petit modèle : au hasard
86,5 %, les plus courtes 92,7 %, N1 après 300 essais 92,0 %, après 1 000 93,5 %, après 3 000 93,8 %, après
15 359 94,5 %. D’où le plancher de 300 essais, qui reste un minimum.

**Anomalie** : en high_school_mathematics, GPT-4 Turbo n’aurait que 8 bonnes réponses sur 270, sans doute un défaut de
lecture des réponses. La table suit la note et choisit le petit modèle, qui en rate les deux tiers. Gardé dans
les tests comme exemple d’une notation à relire.

## Non testable, et pourquoi

Lignes 13 et 14 : aucun modèle ni aucune passerelle n’est appelé par les tests.

## Infirmé, et ce que le code fait réellement

Rien dans les phrases publiées.

## Défauts de production

Rien de marqué. Limites connues : une question qui dépend de la conversation n’est bien jugée que si l’appelant passe
toute la conversation ; la table ne signale pas qu’elle est périmée.

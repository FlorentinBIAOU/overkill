# route-a-request-to-the-smallest-model-that-can-handle-it — relevé

| # | Où | Affirmation | Statut | Test |
|---|---|---|---|---|
| 1 | N0 breaking_point | 234 questions de marketing, 216 réussies, les 18 ratées partent aussi au petit modèle | démontrée | point de rupture : une tâche qui mêle facile et difficile… |
| 2 | N0 breaking_point | témoin : le droit professionnel (776 sur 1534) va au gros modèle | démontrée | point de rupture : témoin… |
| 3 | verdict, N0 docstring | 56 matières : toutes au petit modèle à coût d’erreur 1, 20 et 50, 49 à 100, 23 à 200, 4 à 500 | démontrée | le coût d’une erreur décide… |
| 4 | N0 docstring | chaque tâche emprunte vingt exemples ; moins de cent par modèle : refus | démontrée | une tâche peu essayée… ; vingt exemples… ; moins de cent exemples… |
| 5 | N0 docstring | phrase connue seulement si elle est toute la demande, en mille caractères au plus ; tâche jamais mesurée ou demande trop longue : gros modèle | démontrée | une phrase connue… ; une phrase connue tient… ; production : au-delà… |
| 6 | N0 docstring | la table vaut ce que vaut la notation | démontrée | la table croit celui qui note |
| 7 | N1 breaking_point | « Combien font 23654 fois 240578 » a la note de « 31 fois 47 » | démontrée | point de rupture : la difficulté est dans les chiffres… |
| 8 | N1 docstring | mêmes mots, même modèle ; l’auteur de la demande peut dévier | démontrée | les mêmes mots… ; celui qui écrit… |
| 9 | N1 docstring | refus sous 300 demandes distinctes ; mots inconnus et demandes trop longues : gros modèle | démontrée | trop peu d’essais… ; des mots absents… ; une demande plus longue… |
| 10 | N0 escalate_when | dans une boîte ouverte, N1 sépare ce que N0 envoie d’un bloc | démontrée sur des essais fabriqués | verdict : dans une boîte ouverte… |
| 11 | verdict | la table ne dépasse ni « tout au petit » ni « tout au gros » ; même coût que « tout au petit » à 20 et 50 | démontrée | verdict : la table ne coûte jamais plus… |
| 11 bis | verdict | N1 à moins de deux pour cent de la table, moins cher à 50 et 200 | démontrée sur des comptes relevés (n1 rejoué hors dépôt, textes de 7 Mo) | verdict : N1 finit… |
| 11 ter | verdict | dix exemples par matière, erreur à 500 : « tout au gros » coûte un peu moins que la table | démontrée | verdict : avec dix exemples… |
| 12 | N1 docstring | sous quelques centaines d’essais, les mots n’apprennent guère plus que la longueur | mesurée hors dépôt, même section | — |
| 13 | scénario | le score par défaut de LiteLLM : jetons et listes de mots en anglais | lu dans le code et la documentation, LiteLLM non exécuté | — |
| 14 | N2, N3 | ce que feraient un encodeur entraîné ou un modèle aiguilleur | non testable : aucun modèle chargé ni appelé | — |

Choix R3 : le premier geste d’un développeur expérimenté est l’aiguilleur de sa passerelle (LiteLLM, score de
complexité) ou RouteLLM. Le premier juge l’apparence du texte avec des mots anglais ; le second n’a pas bougé
depuis août 2024 (dernière version sur PyPI : juillet 2024). LiteLLM n’a pas pu être
exécuté : pip a installé une version ancienne (1.72.6.post2), antérieure à cet aiguilleur (1.94.0 selon la documentation), et
qui ne s’importe pas sous Python 3.13. Il n’est cité que pour ce que son code et sa documentation disent.
Latence, médiane en ms sur au moins 100 appels, machine partagée, N1 appris sur 6 882 questions :

| Longueur de la demande | N0 Python | N0 JavaScript | N1 Python | N1 JavaScript |
|---|---|---|---|---|
| 120 caractères | 0,017 | 0,005 | 0,018 | 0,004 |
| 1 000 | 0,132 | 0,035 | 0,107 | 0,032 |
| 4 800 | 0,135 | 0,086 | 0,487 | 0,141 |
| 10 000 | 0,137 | 0,103 | 0,001 (écartée) | 0,042 (écartée) |
| 100 000 | 0,132 | 0,853 | 0,001 (écartée) | 0,784 (écartée) |

Avant la correction, N0 repliait tout le texte (18 à 22 ms à 100 000 caractères en Python) et N1 lisait les mots
avant de regarder la longueur (13 ms). « Écartée » : plus longue que toute réussite, ici 4 868 caractères. Un N1 appris
sur des documents de 100 000 caractères les lirait en une dizaine de ms : sa docstring dit que le temps grandit.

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
| logical_fallacies | The appeal to fear involves | petit | oui | oui |
| professional_law | A freight company offered to purchase a large order of tires | gros | non | oui |
| computer_security | Let HH be a Merkle-Damgard hash function | petit | non | non |
| miscellaneous | What is Delta Burke's character's job on the sitcom | petit | oui | oui |

Deux fois sur dix, le gros est appelé alors que le petit réussissait aussi.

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

**N0, N1, « tout au petit », « tout au gros », MMLU** (Mixtral 8x7B et GPT-4 Turbo, réponses publiées par RouteLLM).
56 matières, 13 738 questions distinctes ; une sur deux pour apprendre, 6 856 pour juger. Coût moyen par question,
en appels au petit modèle, erreurs payées. C’est la coupe des tests.

| Réponses notées par modèle | Coût d’une erreur | Tout au petit | Tout au gros | N0 | N1 |
|---|---|---|---|---|---|
| 6 882 | 20 | 7,30 | 23,71 | 7,30 | 7,31 |
| 6 882 | 50 | 16,75 | 29,28 | 16,75 | 16,73 |
| 6 882 | 100 | 32,51 | 38,55 | 31,10 | 31,52 |
| 6 882 | 200 | 64,01 | 57,11 | 55,73 | 55,69 |
| 6 882 | 500 | 158,53 | 112,77 | 112,59 | 113,40 |
| 560 | 20 | 7,30 | 23,71 | 7,30 | 7,42 |
| 560 | 50 | 16,75 | 29,28 | 16,75 | 16,83 |
| 560 | 100 | 32,51 | 38,55 | 31,94 | 32,68 |
| 560 | 200 | 64,01 | 57,11 | 56,07 | 56,53 |
| 560 | 500 | 158,53 | 112,77 | 113,00 | 112,75 |

**Cinq coupes au hasard** (moyennes), pour vérifier que l’ordre ne tient pas à une coupe :

| Réponses notées par modèle | Coût d’une erreur | Tout au petit | Tout au gros | N0 | N1 |
|---|---|---|---|---|---|
| 6 869 | 20 | 7,27 | 23,60 | 7,27 | 7,28 |
| 6 869 | 50 | 16,67 | 29,01 | 16,71 | 16,68 |
| 6 869 | 100 | 32,35 | 38,02 | 31,05 | 31,18 |
| 6 869 | 200 | 63,70 | 56,04 | 54,52 | 54,77 |
| 6 869 | 500 | 157,75 | 110,10 | 109,81 | 110,85 |
| 1 140 | 100 | 32,35 | 38,02 | 31,31 | 31,24 |
| 1 140 | 500 | 157,75 | 110,10 | 110,51 | 110,37 |
| 570 | 20 | 7,27 | 23,60 | 7,37 | 7,43 |
| 570 | 50 | 16,67 | 29,01 | 16,76 | 16,81 |
| 570 | 100 | 32,35 | 38,02 | 31,62 | 31,31 |
| 570 | 200 | 63,70 | 56,04 | 56,28 | 56,43 |
| 570 | 500 | 157,75 | 110,10 | 111,10 | 110,80 |

Ce qui contredit la fiche : à 50, « tout au petit » passe devant N0 de 0,04 en moyenne sur ces coupes, là où la coupe des
tests les donne égaux ; avec 570 réponses, « tout au gros » passe devant N0 dès 200. L’ordre de N0 et N1
change d’une coupe à l’autre. Ce sont des questions à choix multiple en anglais et deux modèles de 2023.

**Ce que la correction a changé dans N0.** L’ancienne table prenait la borne basse de Wilson pour le petit modèle et la
borne haute pour le gros, et limitait la longueur tâche par tâche. Sur les cinq mêmes coupes, elle coûtait 35,23 à 100 et
17,31 à 50, plus que « tout au petit », et rejoignait « tout au gros » à 500 : son avance à 500 venait de la seule matière mal notée.
La table compare maintenant les deux modèles à la même aune, avec vingt exemples empruntés au taux général. Vingt a été choisi
sur ces données ; sur huit coupes, 5, 10, 20 et 40 donnent des coûts à moins de 1 % les uns des autres avec la moitié des
réponses, et moins de 3 % avec 570. Le plancher de cent exemples par modèle est une prudence, pas une mesure.

Script des comptes de N0 et N1 cités dans les tests (depuis la racine, avec le dossier des fichiers en argument) :

```python
import csv, glob, sys
sys.path.insert(0, "content/snippets/route-a-request-to-the-smallest-model-that-can-handle-it")
import n0, n1
P = {"small": 1, "large": 20}
apprendre, juger, dix = [], [], []
for f in sorted(glob.glob(sys.argv[1] + "/mmlu_*.csv")):  # fichiers de routellm/evals/mmlu/responses
    tache, vues = f.split("mmlu_")[-1][:-4], {}
    if tache == "high_school_mathematics":
        continue
    for q, petit, gros in list(csv.reader(open(f, newline="", encoding="utf-8")))[1:]:
        texte, a, b = vues.get(n0.fold(q), (q, True, True))
        vues[n0.fold(q)] = (texte, a and petit == "True", b and gros == "True")
    lignes = [(tache, *v) for v in vues.values()]
    apprendre += lignes[::2]; juger += lignes[1::2]; dix += lignes[::2][:10]
for nom, appris in (("moitié", apprendre), ("dix", dix)):
    trials = [{"task": t, "model": m, "request": q, "passed": ok}
              for t, q, a, b in appris for m, ok in (("small", a), ("large", b))]
    n1_appris = n1.train(trials, P)
    for erreur in (20, 50, 100, 200, 500):
        table = n0.build_table(trials, P, erreur)
        for niveau, choix in (("N0", lambda q, t: n0.route(q, t, table)["to"]),
                              ("N1", lambda q, t: n1.route(n1_appris, q, P, erreur)["to"])):
            choisis = [(choix(q, t) == "small", a, b) for t, q, a, b in juger]
            print(nom, erreur, niveau, sum(c for c, _, _ in choisis), sum(not (a if c else b) for c, a, b in choisis))
```

**N1 contre la longueur, demandes ouvertes** (routellm/gpt4_dataset ; 3 849 demandes de validation, fichiers lus
en partie seulement, téléchargement coupé). Part de réponses acceptables quand la moitié part au petit modèle : au hasard
86,5 %, les plus courtes 92,7 %, N1 après 300 essais 92,0 %, après 1 000 93,5 %, après 3 000 93,8 %, après
15 359 94,5 %. D’où le plancher de 300 essais, qui reste un minimum.

**Anomalie** : en high_school_mathematics, GPT-4 Turbo n’aurait que 8 bonnes réponses sur 270, moins que le hasard sur
quatre choix. La matière est écartée de tous les comptes publiés. Elle reste dans un test à part : la table suit
la note et y choisit le petit modèle à tout prix d’erreur.

## Non testable, et pourquoi

Lignes 13 et 14 : aucun modèle ni aucune passerelle n’est appelé par les tests.

## Infirmé, et ce que le code fait réellement

Rien dans les phrases publiées.

## Défauts de production

Rien de marqué. Limites connues : une question qui dépend de la conversation n’est bien jugée que si l’appelant passe
toute la conversation ; la table ne signale pas qu’elle est périmée.

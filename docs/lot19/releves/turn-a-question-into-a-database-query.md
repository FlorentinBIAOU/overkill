# turn-a-question-into-a-database-query — relevé

| # | Où | Affirmation | Statut | Test |
|---|---|---|---|---|
| 1 | N0 breaking_point | « encaissé » refusé ; « Chiffre d’affaires à Paris en mars 2026 » compris | démontrée | point de rupture : la même question avec un autre verbe… |
| 2 | N0 docstring | chaque mot doit être au catalogue ; « hors Paris » refusé ; mot de sens dans `ignore` = réponse fausse | démontrée | un mot qui change le sens… ; un mot de sens mis dans ignore… |
| 3 | N0 docstring | une vue à plusieurs lignes par commande fausse la somme | démontrée | une vue à plusieurs lignes… |
| 4 | N0 docstring | expression à deux sens refusée, les autres passent ; `reading` ; sans période, toutes les dates | démontrée | une expression à deux sens… ; la lecture dit… |
| 5 | N0 docstring | la question ne devient jamais du SQL | démontrée | la question ne devient jamais du SQL |
| 6 | N0 raisons | les sept motifs de refus | démontrée | les autres refus… ; production… |
| 7 | N1 | « hors Paris » rapproché de « à Paris », ressemblance presque parfaite | démontrée, en Python seulement (scikit-learn) | n1 : la question préparée la plus proche… |
| 8 | N1 | environ quatre erreurs sur dix sur de vraies questions | mesurée hors dépôt, voir plus bas | — |
| 9 | N2 | deux requêtes justes sur trois, pas de production sans validation | lue sur la fiche du modèle, modèle non essayé | — |
| 10 | N3 breaking_point | 350 au lieu de 230 | démontrée | point de rupture : une requête valide compte deux fois… |
| 11 | N3 docstring | le compte est la seule vraie frontière ; colonne cachée qui échappe à `check` | démontrée | la vraie barrière est le compte |
| 12 | N3 docstring | limite signalée, sauf si le modèle écrit la sienne ; valeur mal écrite = résultat vide | démontrée | la limite de lignes… ; une valeur mal écrite… |
| 13 | N3 docstring, regulatory | aucune ligne envoyée au modèle ; un seul appel par question, pannes rendues telles quelles | démontrée | la demande porte le schéma… ; une question fait un seul appel… ; l’erreur de la base… ; une panne du modèle… |
| 14 | verdict | N0 : 230 là où une requête acceptée en N3 donne 350 ; la question refusée par N0 passe en N3 | démontrée | verdict : … dans les deux suites |
| 15 | verdict | meilleurs modèles près de neuf sur dix, d’autres à peine un sur cinq | lue dans BIRD Mini-Dev 2026, non rejouée | — |

Choix R3. Le premier geste serait Vanna (dépôt archivé, licence MIT) ou l’agent SQL de LangChain, qui fait la même
chose que N3 et renvoie aux droits de la connexion. sqlglot (MIT) analyserait mieux la requête, mais ajoute une
dépendance par langage pour une barrière qui reste secondaire : non retenu, non essayé. `node:sqlite` n’a pas
`setAuthorizer` dans le Node 22 installé : le contrôle lit donc les mots, de la même façon dans les deux langages.

Latence N0, catalogue de deux cents villes, par question : 0.215 ms en JavaScript, 0.545 ms en Python. N3 : classe
déclarée d’après les autres fiches du catalogue, non mesurée.

## Dix entrées ordinaires

### N0

Neuf questions écrites par le rédacteur, une reprise de la documentation de LangChain (« Which country’s customers spent the
most? »). Le catalogue a été écrit par la même personne : la part de questions comprises n’est donc pas publiée.

| Question | Sortie |
|---|---|
| Quel est le chiffre d’affaires de mars 2026 ? | 230, juste |
| Combien de commandes à Paris en 2026 ? | 3, juste |
| Chiffre d’affaires par ville en 2026 | Lyon 80, Paris 200, juste |
| Combien de clients avons-nous à Lyon ? | 1, juste |
| Quel est le meilleur client ? | refus : meilleur, client |
| Combien a-t-on encaissé à Paris en mars 2026 ? | refus : encaisse |
| Ventes du mois dernier | refus : ventes, mois, dernier |
| Which country’s customers spent the most? | refus : tous les mots |
| Combien de commandes depuis janvier 2026 ? | refus : depuis |
| Y a-t-il plus de commandes à Paris qu’à Lyon ? | refus : plus, qu |

### N3, le contrôle des mots

Essayé sur les 500 requêtes de référence SQLite de BIRD Mini-Dev 2026, avec leurs schémas publiés.

| Version de `check` | Requêtes telles quelles | Colonnes renommées sans espace |
|---|---|---|
| première (ni WITH, ni alias sans AS) | 187 acceptées | 221 acceptées |
| publiée | 422 acceptées | 482 acceptées |

La première version refusait donc plus de la moitié des requêtes ordinaires. Les 18 refus restants : surtout WITH
RECURSIVE, puis quelques fonctions rares et trois `SELECT *`. Sur les 246 requêtes de Geography, la version publiée
les accepte toutes. Ce sont des requêtes de référence, pas des réponses de modèle.

## Essai de N1 sur des données publiques

Jeu Geography de text2sql-data : 877 questions, 246 formes de requête, 607 formulations. Cinq coupes au hasard en deux
moitiés. Sur la seconde moitié :

| Mesure | Cinq coupes |
|---|---|
| même formulation déjà vue, avec la bonne requête | 29 à 36 % |
| forme de requête déjà vue | 75 à 79 % |
| question la plus proche (TF-IDF), juste | 48 à 55 % |
| régression logistique, juste | 55 à 62 % |
| régression logistique, moitié la plus sûre, juste | 86 à 95 % |

Ce qui nuance la fiche : avec un seuil qui n’accepte que la moitié la plus sûre, N1 se trompe environ une fois sur
dix. Il redevient défendable, mais il faut des centaines de questions étiquetées, et ses erreurs restent muettes.

## Non testable, et pourquoi

Aucun modèle n’est appelé : la fiche ne prouve pas qu’un modèle écrit la bonne requête (lignes 9 et 15). Le modèle donné
en exemple dans l’extrait n’est pas dans le tableau de BIRD.

## Infirmé, et ce que le code fait réellement

Rien dans les phrases publiées.

## Défauts de production

Rien de marqué. Raccourci après une remarque de longueur : N3 ne retente plus, et le modèle rend du SQL nu au lieu de JSON.
Le contrôle des mots n’a pas changé de portée : taux remesurés après coup, identiques (422 et 482 sur 500). Corrigé en cours de route : en JavaScript, un catalogue sans `ignore` levait une exception. Limites
connues : PostgreSQL n’a pas été essayé, seulement SQLite ; le temps maximal d’une requête dépend du compte, l’extrait
n’en pose pas.

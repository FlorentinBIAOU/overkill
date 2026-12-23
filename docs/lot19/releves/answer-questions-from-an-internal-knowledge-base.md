# answer-questions-from-an-internal-knowledge-base — relevé

| # | Où | Affirmation | Statut | Test |
|---|---|---|---|---|
| 1 | N0 breaking_point | « prime de télétravail » rend la page Télétravail, qui ne parle d’aucune prime | démontrée | point de rupture : la page partage les mots sans répondre |
| 2 | N0 breaking_point | « vacances » ne trouve rien, « congés » trouve | démontrée | point de rupture : « vacances » ne trouve pas « congés payés » |
| 3 | N0 docstring | un passage interdit n’est ni classé, ni compté, ni mentionné | démontrée | droits : un passage interdit… (résultat égal à celui d’une base sans le document) |
| 4 | N0 docstring | document sans groupe ou sans texte signalé ; rien trouvé / pas regardé | démontrée | un document sans groupe… ; rien trouvé ne se confond pas… |
| 5 | N0 docstring | deux versions sortent avec leur date ; l’exception peut tomber au passage suivant | démontrée | deux versions… ; l’exception peut tomber… |
| 6 | N0 docstring | aucun score ne sépare de façon fiable bonne et mauvaise page | mesurée hors dépôt, plus bas | — |
| 7 | N3 breaking_point | « Oui, les stagiaires peuvent télétravailler » passe sous la phrase qui dit non ; une phrase inventée sans source passe à côté d’une citation juste ; citation inventée refusée | démontrée | point de rupture : une citation exacte… ; une phrase sans source passe… |
| 8 | N3 docstring | passage interdit absent de la consigne | démontrée | droits : un passage interdit n’entre pas dans la consigne |
| 9 | N3 docstring | citations, nombres, listes, « trente », unité changée, fragment de phrase | démontrée | une citation inventée… ; un nombre absent… ; un nombre ne se forme pas de deux autres ; un nombre coupé par la citation… ; « six » en lettres… ; les numéros d’une liste… ; un fragment… |
| 10 | N3 docstring | deux statuts, sans appel quand il n’y a rien à lire ; une phrase d’ignorance citée passe pour une réponse, sans citation elle est refusée | démontrée | « je ne sais pas » a deux statuts ; une phrase d’ignorance n’est un statut que si… |
| 11 | verdict (R4) | N0 et N3 sur les mêmes questions : N0 rend la phrase qui dit non ; N3 réunit deux pages et peut dire qu’il ne sait pas | démontrée avec un double | verdict : N0 et N3 sur la même question |
| 12 | verdict, N1, sources | proportions sur WixQA et PIAF | mesurées hors dépôt, plus bas | — |
| 13 | N2, verdict, sources | huit dixièmes contre un peu plus de sept ; réponses notées d’un peu plus de sept dixièmes à huit et demi | lues dans l’article WixQA, tableau 3 (ExpertWritten), non refaites | — |
| 14 | N0 docstring | « peut-on télétravailler ? » ne trouve pas « télétravail » | démontrée | le verbe ne trouve pas le nom |

Choix R3. Le premier geste serait LangChain ou LlamaIndex : même enchaînement, et le tutoriel LangChain ne dit rien des
droits d’accès. Les citations de Claude garantissent des renvois valides ; elles sont nommées dans l’extrait, mais lient
à un fournisseur et ne contrôlent ni les droits ni les nombres. Aucune dépendance ajoutée.

## Mesures hors dépôt

Rejouées le 23 décembre 2026 avec le code publié, en Python et en JavaScript : mêmes passages, à l’octet, sur les 1 200
recherches. N1 et les signaux : en Python seulement.

WixQA : 6 221 pages (15 515 passages ; 29 pages sans texte, signalées), somme de contrôle identique à celle du dépôt. « Bonne page » : la page que les experts ont utilisée.

| | 200 questions réelles | 200 tirées de conversations |
|---|---|---|
| N0, bonne page en premier / dans 3 / dans 5 | 62 / 99 / 117 | 47 / 84 / 97 |
| questions qui demandent plusieurs pages | 52 | 27 |
| toutes les pages utiles dans les 5 | 93 | 79 |
| N1, question préparée la plus proche, TF-IDF mots | 34 | 37 |
| N1, variante sur des morceaux de mots | 37 | 38 |
| N1, sur les 50 plus sûres | 22 | 20 |

Signaux essayés pour savoir si la première page est la bonne (0.5 = hasard, 1 = parfait) : part des mots présents 0.49 et
0.54, score 0.66 et 0.51, score par mot 0.62 et 0.60, écart avec la page suivante 0.63 et 0.64. Aucun n’est rendu.

PIAF, 800 questions en français, 163 paragraphes : réponse dans le premier passage 633 fois, dans les cinq premiers 737.
Ce résultat contredit le premier, et la fiche publie les deux : ici la question a été écrite avec le paragraphe sous les
yeux, et la base est petite.

Parité, version publiée : 405 recherches sur 15 777 passages (707 pages WixQA répétées neuf fois), résultats identiques à
l’octet ; la consigne N3 aussi, avec emoji, tabulations et fins de ligne Windows.

Latence N0 sur ces 15 777 passages, question courte médiane : 66 ms en Python, 37 ms en JavaScript. Question de mille
caractères : 541 ms et 217 ms, soit plus que la classe affichée ; la docstring le dit. N3 : non mesurée.

## Correction du 23 décembre 2026

- Article WixQA rouvert (arXiv 2505.08643, page 7, légendes sous les tableaux). Tableau 3, ExpertWritten, les questions
  réelles : rappel 0.72 à 0.73 avec BM25, 0.81 avec e5 ; exactitude 0.72 à 0.85. Tableau 4, Simulated : 0.55, 0.67, 0.63 à
  0.77 : ce sont ces valeurs que la fiche attribuait aux questions réelles. Sur le tableau 3, l’exactitude avec BM25 (jusqu’à
  0.83) dépasse le rappel : la phrase « ne comptez pas sur mieux que la recherche » n’est pas soutenue, elle est retirée. Le
  verdict reste N3 et N2 reste fermé, parce qu’il ne rédige rien ; l’avantage de l’encodeur est plus petit qu’annoncé.
- « Je ne sais pas » et la phrase sans source : pas de contrôle ajouté, une liste de tournures en manquerait. La promesse est
  réduite dans la docstring, en deux langues, et la phrase sans source entre dans le point de rupture.
- Nombres : relevés citation par citation, sans traverser une fin de ligne ni une tabulation, et exigés aussi dans le passage.
  La citation « 200 euros par an », découpée dans « 1 200 euros par an », est donc refusée ; « 1,200,000 » n’est plus lu « 1,200 ».
  Le prix : « En 2026 » est refusé sous « 01.03.2026 », refus prudent.
- Vingt-cinq réponses voisines (barème kilométrique, date, heures, téléphone, tableau, étapes, montants anglais et suisse,
  entrées de l’avis) : sorties identiques en Python et en JavaScript. Mesures WixQA, PIAF et N1 rejouées : mêmes nombres.
  Latence sur les 15 777 passages, ce jour : 45 et 23 ms ; mille caractères, 346 et 143 ms.

## Dix entrées ordinaires

Une question réelle de WixQA sur vingt. Les réponses N3 ont été écrites par l’agent rédacteur en suivant la consigne, à
partir des passages rendus : ce n’est pas une mesure de modèle.

| Question (abrégée) | Bonne page, rang dans N0 | N3 |
|---|---|---|
| accepter des paiements pendant la vérification | 3 | acceptée |
| changer un nom de domaine | absente | ne sait pas |
| ne garder qu’un moyen de paiement | absente | ne sait pas |
| dépublier mon site | 2 | refusée, puis acceptable après correction |
| limites de collection dans la boutique | absente | ne sait pas |
| courriel suspendu par le revendeur | 4 | acceptée |
| changer de prestataire de paiement | absente | ne sait pas |
| changer de modèle de site | 1 | acceptée |
| dépublier depuis l’éditeur | 1 | acceptée |
| page dynamique mal triée | 1 | acceptée |

Trouvé là : la page collait deux phrases (« Manager.Click »), et une citation juste était refusée. Les espaces ne comptent
plus. Les réponses des experts portent souvent des listes numérotées : leurs numéros sont donc mis de côté. D’où aussi
le point de rupture de N0 : la première page partage les mots et n’est pas la bonne.

## Non testable, et pourquoi

Aucun modèle n’est appelé : la fiche ne prouve pas qu’un modèle recopie bien ses citations, ni combien de réponses sont
refusées à tort.

## Signalé

- gpt-4.1-mini, donné en exemple dans tous les extraits N3 du catalogue, s’arrête le 14 janvier 2027 selon OpenAI.

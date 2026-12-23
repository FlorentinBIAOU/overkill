# answer-questions-from-an-internal-knowledge-base — relevé

| # | Où | Affirmation | Statut | Test |
|---|---|---|---|---|
| 1 | N0 breaking_point | « prime de télétravail » rend la page Télétravail, qui ne parle d’aucune prime | démontrée | point de rupture : la page partage les mots sans répondre |
| 2 | N0 breaking_point | « vacances » ne trouve rien, « congés » trouve | démontrée | point de rupture : « vacances » ne trouve pas « congés payés » |
| 3 | N0 docstring | un passage interdit n’est ni classé, ni compté, ni mentionné | démontrée | droits : un passage interdit… (résultat égal à celui d’une base sans le document) |
| 4 | N0 docstring | document sans groupe ou sans texte signalé ; rien trouvé / pas regardé | démontrée | un document sans groupe… ; rien trouvé ne se confond pas… |
| 5 | N0 docstring | deux versions sortent avec leur date ; l’exception peut tomber au passage suivant | démontrée | deux versions… ; l’exception peut tomber… |
| 6 | N0 docstring | aucun score ne sépare de façon fiable bonne et mauvaise page | mesurée hors dépôt, plus bas | — |
| 7 | N3 breaking_point | « Oui, les stagiaires peuvent télétravailler » passe sous la phrase qui dit non ; citation inventée refusée | démontrée | point de rupture : une citation exacte… |
| 8 | N3 docstring | passage interdit absent de la consigne | démontrée | droits : un passage interdit n’entre pas dans la consigne |
| 9 | N3 docstring | citations, nombres, listes, « trente », unité changée, fragment de phrase | démontrée | une citation inventée… ; un nombre absent… ; les numéros d’une liste… ; un fragment… |
| 10 | N3 docstring | deux statuts pour « je ne sais pas », sans appel quand il n’y a rien à lire | démontrée | « je ne sais pas » a deux statuts |
| 11 | verdict (R4) | N0 et N3 sur les mêmes questions : N0 rend la phrase qui dit non ; N3 réunit deux pages et peut dire qu’il ne sait pas | démontrée avec un double | verdict : N0 et N3 sur la même question |
| 12 | verdict, N1, sources | proportions sur WixQA et PIAF | mesurées hors dépôt, plus bas | — |
| 13 | N2 | deux tiers contre un peu plus de la moitié ; réponses notées entre six et huit dixièmes | lues dans l’article WixQA (tableau 3), non refaites | — |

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

REFUSÉE

# answer-questions-from-an-internal-knowledge-base — avis de relecture

## Motifs

1. **Les chiffres de l'article WixQA sont attribués au mauvais jeu de questions.** (sources, N2, verdict, deux langues)
   - Entrée : arXiv 2505.08643, page 7, tableaux 3 et 4, légendes placées sous les tableaux.
   - Obtenu : la fiche écrit « questions réelles : rappel du contexte 0.55 avec BM25 et 0.67 avec l'encodeur e5 ; exactitude de 0.63 à 0.77 ». Ces valeurs sont celles du **tableau 4, jeu Simulated** : des questions distillées par un modèle à partir de conversations. Le relevé cite le tableau 3 par erreur.
   - Attendu, pour les deux cents questions réelles (tableau 3, ExpertWritten) : rappel **0.72 à 0.73** avec BM25 et **0.81** avec e5 ; exactitude de **0.72 à 0.85**.
   - Conséquences : N2, « environ deux tiers de l'information utile, contre un peu plus de la moitié » devient environ huit dixièmes contre un peu plus de sept ; verdict, « entre six et huit dixièmes », placé juste après les « deux cents vraies questions », est faux pour ces questions. Sinon, dire que ces chiffres portent sur l'autre jeu.

2. **« Je ne sais pas » n'est pas toujours un statut, contrairement à la garantie.**
   - La docstring range « "je ne sais pas" est un statut, jamais une phrase » sous « Ce que le code garantit, quoi que réponde le modèle ».
   - Entrée : « Quel est le montant de la prime de télétravail ? », passage Télétravail ; le modèle répond `{"answer": "Je ne sais pas : les passages ne précisent pas le montant de la prime de télétravail.", "quotes": [{"passage": 1, "quote": "Le télétravail est ouvert après six mois d'ancienneté, à raison de 2 jours par semaine."}]}`.
   - Obtenu, Python et JavaScript : `status: "answered"`, avec cette phrase pour réponse. Même résultat avec « I don't know. » et « La documentation ne le précise pas. ». Sans citation, « Je ne sais pas. » lève `AnswerNotVerified` : pas un statut non plus.
   - Attendu : `not_in_passages`, ou une docstring qui dit que le statut dépend du modèle (`answer: null`) et qu'une phrase d'ignorance citée passe pour une réponse.

3. **Une phrase sans aucune source passe, et rien ne l'annonce.**
   - Entrée : « Comment marche le télétravail ? » ; réponse « Oui, 2 jours par semaine. Le matériel est fourni par la maison et une prime est versée chaque mois. », avec la seule citation sur les 2 jours.
   - Obtenu, deux langages : `answered`. La seconde phrase est inventée et ne porte aucune citation.
   - Attendu : un refus, ou la limite dite au lecteur. La fiche annonce une phrase fausse *sous sa citation* ; elle ne dit pas que le code n'exige pas une citation par affirmation, seulement une pour toute la réponse.

4. **Un nombre absent des citations peut passer** (défaut moindre, réparable).
   - Entrée : citations « Nombre de jours de congés : 15 » et « 200 euros de prime de vacances » ; réponse « La prime est de 15 200 euros. »
   - Obtenu, deux langages : `answered`. À l'inverse, la réponse juste « 15 jours, et 200 euros. » est refusée. Les citations sont jointes par un retour à la ligne, que l'expression des nombres accepte comme séparateur de milliers.
   - Attendu : refus de 15 200, acceptation de 15 et de 200, comme le garantit « chaque nombre de la réponse figure dans une des citations ».

## Ce qui a été exécuté

- Tests de la fiche : verts, Python et JavaScript. Mêmes contrôles que pour l'autre fiche : verts ; check-content signale seulement les essais de fiches non publiées.
- Vingt-trois appels sur des pages inventées (RTT, mot de passe, frais kilométriques, contacts, prime réservée), certaines en `\r\n` : sorties identiques dans les deux langages.
- Droits : la page réservée ne sort pas et n'est pas comptée (5 passages regardés sur 6) ; le filtre précède bien le classement, dans N0 et dans N3.
- Chiffres rejoués sur les fichiers laissés par le rédacteur, non retéléchargés. WixQA : 6 221 pages, 15 515 passages, 29 non indexées ; 62 / 99 / 117 et 47 / 84 / 97 ; 52 questions à plusieurs pages. N1 : 34 et 37. PIAF : 633 et 737 sur 800, 163 paragraphes. Tous conformes.
- Latence N0 sur 15 515 passages : médiane 62 ms en Python, 32 ms en JavaScript, 95e centile 115 et 56 ms ; question de mille caractères 438 ms en Python. Conforme à la classe et à la docstring.
- Sources ouvertes, conformes hors motif 1 : WixQA (MIT), PIAF (MIT), citations de Claude, OWASP, FTS5, PostgreSQL, OpenAI (14 janvier 2027), LangChain.
- Français et anglais : même contenu, erreurs des motifs comprises.
- Aucun modèle appelé : les réponses sont des doubles.

## Remarques, sans refus

- Le verdict explique l'écart entre WixQA et PIAF par la façon d'écrire les questions. La taille des bases (6 221 pages contre 163 paragraphes) et la langue changent aussi ; cela ne se devine qu'en lisant les sources.
- « Peut-on télétravailler ? » ne trouve pas la page Télétravail. La docstring dit que seuls s et x finaux sont retirés ; l'exemple parlerait plus que « vacances ».
- « Après 6 mois » est refusé quand la page écrit « six mois » : refus prudent, à prévoir.

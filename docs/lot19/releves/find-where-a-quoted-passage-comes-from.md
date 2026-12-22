# find-where-a-quoted-passage-comes-from — relevé

| # | Où | Affirmation | Statut | Test |
|---|---|---|---|---|
| 1 | N0 breaking_point | fragment d'une phrase contraire : trouvé sans écart, seul le contexte le montre | démontrée | n0 : point de rupture, l'exemple de la fiche ; fragment contraire |
| 2 | N1 unavailable_reason | TF-IDF : une phrase et son inverse ont une similarité maximale | démontrée (scikit-learn, Python) | n0 : le niveau un écarté |
| 3 | N2 breaking_point | une citation venue de nulle part reçoit trois candidats | démontrée avec le double (le cosinus est défini pour tout texte) | n2 : point de rupture |
| 4 | N0 docstring | casse, ponctuation, apostrophes, espaces, ligatures, césure ignorés ; accents et séparateurs comptent | démontrée | n0 : entrée banale, encodage, écarts listés |
| 5 | N0 docstring | trois mots sur dix au plus ; sous quatre mots, exactement | démontrée | n0 : tolérance ; moins de quatre mots |
| 6 | N0 docstring | une citation coupée par des points de suspension n'est pas cherchée, et le rapport le dit | démontrée | n0 : citation coupée |
| 7 | verdict | N0 liste les mots changés | démontrée | n0 : un chiffre changé, une négation retirée |
| 8 | N2 escalate, verdict | un encodeur réel rapproche une reformulation franche | non testable : modèle non chargé | — |
| 9 | scenario, N3 | ce qu'un modèle généraliste répond | non testable : aucun modèle exécuté | — |
| 10 | docstring N0 | RapidFuzz rend un score et des positions | lue à la source, non installé dans le dépôt | — |

## Dix entrées ordinaires

Deux documents écrits pour l'essai (extrait de conditions de vente, extrait de rapport), pas des
documents réels. Sorties de n0.py.

| # | Citation | Sortie |
|---|---|---|
| 1 | Le client dispose d’un délai de rétractation de 14 jours | found |
| 2 | « le client dispose d'un délai de rétractation de 14 jours. » | found |
| 3 | aucune réclamation n'est acceptée (coupée en fin de ligne dans la source) | found |
| 4 | … un délai de rétractation de 30 jours à compter de la livraison | altered, 30 → 14 |
| 5 | Le contrat est renouvelable par tacite reconduction | altered, « n », « pas » manquants |
| 6 | Le client dispose d’un délai […] à compter de la livraison | the quote is cut with an ellipsis: search each part on its own |
| 7 | le produit est sans danger pour les enfants (source : « Rien ne montre que… ») | found |
| 8 | Les frais s'élèvent à 12500 € hors taxes | altered, 12500 → 12 500 |
| 9 | La société de Boulogne-Billancourt a augmenté ses revenus de 3,5 % l'an dernier | no passage within the tolerance |
| 10 | relevé son chiffre d'affaires de 3.5% en 2024 | altered, 3.5 → 3,5 |

Ce qui en découle : l'entrée 7 est la sortie juste en apparence et fausse sur le sens, dite en point
de rupture. L'entrée 6 n'est pas traitée (limite de longueur de l'extrait) ; le rapport le dit.

## Non testable, et pourquoi

Qualité de l'encodeur de N2 : poids non chargés. Lecture des PDF et autres formats : l'extrait reçoit
du texte.

## Infirmé, et ce que le code fait réellement

Rien.

## Défauts de production

Aucun ouvert. Limites connues : coût en (mots des documents × mots de la citation), borné par les
plafonds (120 mots, 100 000 mots par document) ; mesuré en Python sur cette machine : 0,04 s pour
5 000 mots et une citation de 20, environ 1 s pour 100 000 mots et 30, moins de 4 s avec 120.
Écritures sans espaces (chinois, japonais, thaï) non traitées ; contexte limité à 200 caractères de
chaque côté ; une césure sur un mot composé (« porte-/feuille ») est recollée.

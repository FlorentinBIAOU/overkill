# find-where-a-quoted-passage-comes-from — relevé

| # | Où | Affirmation | Statut | Test |
|---|---|---|---|---|
| 1 | N0 breaking_point | fragment d'une phrase contraire : trouvé sans écart, seul le contexte le montre | démontrée | n0 : point de rupture, l'exemple de la fiche ; fragment contraire |
| 2 | N1 unavailable_reason | TF-IDF : une phrase et son inverse ont une similarité maximale | démontrée (scikit-learn, Python) | n0 : le niveau un écarté |
| 3 | N2 breaking_point | une citation venue de nulle part reçoit trois candidats | démontrée avec le double (le cosinus est défini pour tout texte) | n2 : point de rupture |
| 4 | N0 docstring | casse, espaces, ligatures, césure, autres signes ignorés ; accents, séparateurs et signes listés comptent | démontrée | n0 : entrée banale, encodage, un signe, un nombre ou un mot changé ; la mise en forme ne crée aucun écart |
| 4 bis | N0 docstring | un « > » en début de ligne est ignoré ; un document qui va à la ligne juste avant « > 5 » le perd | démontrée | n0 : la mise en forme… ; un document qui va à la ligne… |
| 5 | N0 docstring | trois mots sur dix au plus ; sous quatre mots, exactement | démontrée | n0 : tolérance ; moins de quatre mots |
| 6 | N0 docstring | points de suspension au bord ignorés ; au milieu, la citation n'est pas cherchée et le rapport le dit | démontrée | n0 : citation coupée ; la mise en forme… |
| 6 bis | N0 docstring | une version plus éloignée dans un autre document n'est pas signalée | démontrée | n0 : une version plus éloignée |
| 7 | verdict | N0 liste les mots, nombres et signes de calcul changés | démontrée | n0 : un chiffre changé, une négation retirée, un signe… |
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
| 6 | Le client dispose d’un délai […] à compter de la livraison | the quote has an ellipsis inside: search each part on its own |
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

Refusés à la première lecture, corrigés le 22 décembre 2026 :

1. Les signes `<`, `>`, `+`, `₹`, `¥` et le tiret demi-cadratin en guise de moins étaient ignorés : une
   citation contraire sortait « found ». Ils comptent désormais comme des mots.
2. La zone d'essai affichait un seul message pour toutes les raisons ; il y en a un par raison. Une
   citation finie par des points de suspension est maintenant cherchée.
3. Python coupait les mots hindis à leurs voyelles : les deux langages lisent tous les signes combinants.
4. N2 en JavaScript encode par lots de trente-deux ; testé avec un double, mémoire non remesurée.

Parité : 5953 tirages au hasard sur un vocabulaire piégé (signes, tirets, « > » de courriel, points de
suspension, hindi, thaï, emojis), aucun écart entre Python et JavaScript.

Citations rejouées après correction, mêmes sorties dans les deux langages (« ⏎ » : retour à la ligne) :

| Citation | Source | Sortie |
|---|---|---|
| le taux de réussite est > 5 % en 2024 | le taux de réussite est < 5 % en 2024 | altered, > → < |
| significant with p < 0.05 in both groups | significant with p > 0.05 in both groups | altered, < → > |
| une température de 5 degrés au sol | une température de –5 degrés au sol | altered, 5 → -5 |
| the balance is $1,200 at year end | the balance is -$1,200 at year end | altered, (rien) → - |
| the balance is ¥1200 at year end | the balance is ₹1200 at year end | altered, ¥ → ₹ |
| Le candidat maîtrise C++ et Python | Le candidat maîtrise C et Python | altered, ++ → (rien) |
| Le candidat maîtrise C# et Python | Le candidat maîtrise C et Python | altered, # → (rien) |
| उपयोगकर्ता को पंद्रह दिनों की अवधि मिलती है | उपयोगकर्ता को चौदह दिनों की अवधि मिलती है | altered, पंद्रह → चौदह |
| Le client dispose d’un délai de rétractation... | Le client dispose d’un délai de rétractation de 14 jours | found |
| « … dispose d’un délai de rétractation […] » | Le client dispose d’un délai de rétractation de 14 jours | found |
| un revenu > aux charges sur un an | un revenu < aux charges sur un an | altered, > → < |
| with x >= 5 the test is run | with x > 5 the test is run | altered, = → (rien) |
| if a != b the test is run | if a = b the test is run | altered, != → = |
| le seuil est ≤ 5 % en 2024 | le seuil est ≥ 5 % en 2024 | altered, ≤ → ≥ |
| p <-5 dans les deux groupes | p >-5 dans les deux groupes | altered, < → > |
| le solde est de −3,2 % sur un an | le solde est de -3,2 % sur un an | found |
| une marge de ±5 % sur un an | une marge de 5 % sur un an | altered, ± → (rien) |
| est > 5 % en 2024 selon eux | est < 5 % en 2024 selon eux | altered, > → < |
| le taux  >  5 % en 2024 ici | le taux < 5 % en 2024 ici | altered, > → < |
| > Le client dispose⏎> d’un délai de⏎> 14 jours francs | Le client dispose d’un délai de 14 jours francs | found |
| > > Le client dispose d’un⏎> > délai franc | Le client dispose d’un délai franc | found |
| >> Le client dispose d’un⏎>> délai franc | Le client dispose d’un délai franc | found |
| <<Le client dispose d’un délai franc>> | Le client dispose d’un délai franc | found |
| << Le client dispose >> d’un délai franc | Le client dispose d’un délai franc | found |
| le délai (14 jours) – hors week-end – court | le délai (14 jours) - hors week-end - court | found |
| pages 12–15 du rapport annuel complet | pages 12-15 du rapport annuel complet | found |
| pages 12 – 15 du rapport annuel | pages 12 - 15 du rapport annuel | found |
| Accueil -> Réglages -> Compte puis valider | Accueil → Réglages → Compte puis valider | found |
| Accueil => Réglages => Compte puis valider | Accueil → Réglages → Compte puis valider | found |
| Windows 11 est requis sur ce poste | Windows® 11 est requis sur ce poste | found |
| merci ❤️ de votre commande du jour | merci de votre commande du jour | found |
| Titre du texte suite du paragraphe | Titre du texte⏎==========⏎suite du paragraphe | found |
| **Le client** dispose d’un _délai_ franc | Le client dispose d’un délai franc | found |
| le taux est >5% en 2024 ici | le taux est > 5 % en 2024 ici | found |
| un délai de 14 jours à la livraison | un délai de 14 jours à la livrai-⏎  son | found |
| l`acheteur dispose d´un délai franc | l’acheteur dispose d’un délai franc | found |
| > 5 % des cas en 2024 | soit > 5 % des cas en 2024 | found |
| > 5 % des cas en 2024 | soit < 5 % des cas en 2024 | altered, > → < |
| ligne A \| ligne B \| ligne C | ligne A   ligne B   ligne C | found |
| Il hésita… puis signa le contrat | Il hésita… puis signa le contrat | the quote has an ellipsis inside: search each part on its own |
| le prix est de 1 200,50 € net | le prix est de 1 200,50 € net | found |
| 3 + 4 = 7 est exact | 3+4=7 est exact | found |
| appelez le +33 6 12 34 56 | appelez le +33 6 12 34 56 | found |
| écrit par Paul <paul@exemple.fr> hier soir | écrit par Paul <paul@exemple.fr> hier soir | found |
| > 5 % des cas en 2024 | soit < 5 % des cas en 2024 | altered, > → < |
| > 5 % des cas⏎> de 2024 ici | soit 5 % des cas de 2024 ici | found |
| environ ~5 % des cas en 2024 | environ 5 % des cas en 2024 | found |
| de - 5 degrés au sol | de 5 degrés au sol | found |
| A&B est une société de conseil | A & B est une société de conseil | found |
| 5 × 4 mètres de surface utile | 5 x 4 mètres de surface utile | altered, × → x |
| voir <https://exemple.fr> pour les détails | voir https://exemple.fr pour les détails | found |
| voir le site (exemple.fr/page?a=1) ici | voir le site (exemple.fr/page?a=1) ici | found |
| le client Boulogne–Billancourt paie tout | le client Boulogne-Billancourt paie tout | found |
| 10² mètres carrés de surface | 102 mètres carrés de surface | no passage within the tolerance |
| the policy covers $5 million only | the policy covers £5 million only | altered, $ → £ |
| une hausse de +5 % sur un an | une hausse de 5 % sur un an | altered, + → (rien) |
| price is 5 € net | price is 5€ net | found |

Restent, dits dans la docstring ou ici : une notation changée est un écart (« 5 × 4 » contre « 5 x 4 ») ;
une citation mot pour mot qui contient « … » au milieu n'est pas cherchée ; un moins séparé de son
nombre par une espace n'est pas lu. Limites connues : coût en (mots des documents × mots de la citation), borné par les
plafonds (120 mots, 100 000 mots par document) ; mesuré en Python sur cette machine : 0,04 s pour
5 000 mots et une citation de 20, environ 1 s pour 100 000 mots et 30, moins de 4 s avec 120.
Écritures sans espaces (chinois, japonais, thaï) non traitées ; contexte limité à 200 caractères de
chaque côté ; une césure sur un mot composé (« porte-/feuille ») est recollée.

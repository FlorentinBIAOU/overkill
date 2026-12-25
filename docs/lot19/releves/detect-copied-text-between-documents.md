# detect-copied-text-between-documents — relevé

| # | Où | Affirmation | Statut | Test |
|---|---|---|---|---|
| 1 | N0 breaking_point | reformulé de bout en bout ou traduit : rien ; un mot changé : la phrase ressort | démontrée, en français et en anglais | n0 : point de rupture (deux tests) |
| 2 | N0 docstring | trois mots changés d'affilée au plus, trois mots identiques ensuite ; dix mots identiques ; longest_left_out | démontrée de chaque côté du seuil | n0 : trois mots changés… ; dix mots identiques… |
| 3 | N0 docstring | un changement dans les quatre premiers mots, ou suivi de moins de trois mots identiques, reste hors du passage et de « changes » (« peut / ne peut pas annuler ») | démontrée, en français et en anglais | n0 : un changement dans les quatre premiers mots… ; une négation au bord… |
| 4 | N0 docstring | casse, apostrophes, insécables, ligatures (ﬁ, œ, æ), césures, fins de ligne Windows sans effet ; trait d'union retiré, pas remplacé par une espace ; accent changé = mot changé | démontrée | n0 : production, mise en forme ; les ligatures… ; un trait d'union retiré… ; un accent changé… |
| 5 | N0 docstring | quoted, de chaque côté, six sortes de guillemets, citation dans une citation, guillemet rouvert à chaque paragraphe ; cas où le décompte est trop bas ou trop haut | démontrée | n0 : une citation est comptée… ; une citation dans une citation ; une citation de plusieurs paragraphes ; les décomptes de guillemets faux… |
| 6 | N0 docstring | documents : une mention présente partout a un décompte élevé | démontrée | n0 : une mention commune… |
| 7 | N0 docstring | formulaires, sosies, langues sans espaces, colonnes mêlées ; passage répété : un seul endroit dans l'autre document, à chaque fois dans le vôtre | démontrée | n0 : tests du même nom |
| 8 | N0 docstring | difflib manque un paragraphe déplacé | démontrée (Python) | n0 : un paragraphe déplacé… |
| 8 bis | N0 docstring et raison rendue | cinquante places essayées par suite de quatre mots ; « partly_searched » et la raison le disent | démontrée, à 40 et 60 clauses | n0 : une phrase après soixante clauses… ; la limite de places atteinte… |
| 9 | N1 unavailable_reason | TF-IDF : un texte du même sujet passe devant le compte rendu qui contient la copie | démontrée (scikit-learn, Python) | n0 : le niveau un écarté… |
| 10 | N2 breaking_point | deux textes écrits à part reçoivent des paires, dont une plus proche qu'une vraie reformulation | démontrée avec le double ; constatée avec le vrai modèle, ci-dessous | n2 : point de rupture |
| 11 | N2 escalade | N0 manque la reformulation, N2 propose une paire | démontrée avec le double ; constatée avec le vrai modèle | n2 : la reformulation que N0 manque… |
| 12 | N3 unavailable_reason | ce qu'un modèle généraliste répondrait | non testable : aucun n'a été appelé, la fiche le dit | — |

## Dix entrées ordinaires

Vrais documents présents sur la machine, non écrits pour la fiche. Sorties de n0.py.

| # | Document lu → comparés | Sortie |
|---|---|---|
| 1 | LICENSE du dépôt → licences de zod, yaml, validator, astro | 4 passages ; avec zod, 167 mots, seule la ligne du titulaire change ; documents = 3 ou 4 |
| 2 | charte des extraits → charte des tests, charte de rédaction | 1 passage de 10 mots, « Contrat remis à toute personne, ou tout agent, qui écrit » |
| 3 | README → CONTRIBUTING | 1 passage de 21 mots, la commande d'installation |
| 4 | consigne du rédacteur → consigne du relecteur, sprint 19 | 4 passages, dont 386 mots repris du sprint (la consigne dit elle-même en être extraite) |
| 5 | article « Winnowing » en PDF, pdftotext -raw → pdftotext par défaut | 14 passages, le plus long de 3 654 mots |
| 6 | le même, pdftotext -layout (colonnes en travers) → par défaut | 555 passages courts pour un texte identique |
| 7 | fiche du modèle de N2 → fiche de sa conversion Xenova | aucun passage de dix mots |
| 8 | GPL-2 → GPL-3 | 33 passages |
| 9 | GPL-3 → Apache-2.0 | 4 passages, dont des formules juridiques d'usage de 10 mots |
| 10 | LICENSE → LICENSE-CONTENT | aucun passage de dix mots |

Ce qui en découle : l'entrée 6 est une limite réelle, écrite dans la docstring et testée ; les entrées 1, 2 et 9
montrent qu'un passage commun est souvent une formule d'usage, d'où « documents » et l'absence de taux.

## Le vrai modèle de N2, lancé à la main

paraphrase-multilingual-MiniLM-L12-v2, poids déjà en cache, hors ligne, avec l’environnement Python d’un autre projet de la machine (sentence-transformers n’est pas dans .venv-tools), avec le n2.py publié. Python seulement :
le chargement par défaut en JavaScript n'a tourné que contre un double. Textes inventés, ceux de n2.test.py et n0.test.py.

| Textes | Similarités des paires |
|---|---|
| consigne du filtre / reformulée | 0,8399 ; 0,7373 |
| consigne du filtre / traduite en anglais | 0,9415 ; 0,8365 |
| deux conseils de compostage écrits à part | 0,7991 ; 0,7978 ; 0,7342 |
| filtre / compostage | 0,4406 |

La première phrase reformulée (0,8399) reste au-dessus du compostage ; la seconde (0,7373) passe dessous. Sur un
premier jeu de textes (un bail), les deux phrases reformulées, 0,7455 et 0,4959, passaient sous le compostage
(0,7951). « Le client peut annuler… » et « Le client ne peut pas annuler… » : 0,8184.
Les conseils de compostage sont de la même main ; aucun n'a été tiré de l'autre.

## Latence mesurée (N0, cette machine)

| Mots | Python | JavaScript |
|---|---|---|
| 400 contre 400 | 2 ms | 3 ms |
| 5 000 contre 5 000 | 20 ms | 12 ms |
| 5 000 contre vingt documents de 5 000 | 229 ms | 103 ms |
| 100 000 contre 100 000 | environ 430 ms | 164 ms |

Pire cas trouvé, tableau répétitif de 96 000 mots : 1,7 s en Python. N2 : 0,56 s pour 200 phrases courtes, sur processeur.

Après correction, sur les documents du dépôt (vrai texte français), machine occupée par ailleurs (charge 2 à 3), meilleur
de cinq essais, ancien code puis nouveau : 5 000 mots contre vingt documents de 5 000, 437 puis 445 ms en Python, 147 puis
187 ms en JavaScript ; 70 000 contre 70 000, 692 puis 729 ms et 238 puis 263 ms. L'ordre de grandeur annoncé tient.
Entrées hostiles de 600 000 caractères de guillemets jamais refermés : 12,5 s au pire en Python, 3,6 s en JavaScript.

N2 sur des phrases ordinaires de 17 à 18 mots, vrai modèle, Python, quatre fils de calcul : 0,6 s pour 40 phrases, 2,4 à
2,5 s pour 200 ; de 3 à 11 s pour 200 phrases sans limiter les fils. Classe annoncée passée de « ~1 s » à « >1 s ».

## Non testable, et pourquoi

Lecture des PDF et autres formats : l'extrait reçoit du texte. Qualité de l'encodeur au-delà des textes ci-dessus.

## Infirmé, et ce que le code fait réellement

Par la première lecture, corrigé ensuite :

- « Ligatures : aucun effet » était faux pour œ et æ. Elles sont maintenant ramenées à oe et ae.
- « quoted » s'arrêtait au premier guillemet intérieur et au guillemet rouvert d'un nouveau paragraphe. Les deux sont suivis,
  jusqu'à 99 par citation. Ce qui reste faux est dit dans la docstring et testé. Contrepartie : un guillemet oublié, suivi
  d'une ligne qui commence par le même, compte maintenant trop de mots, là où il en comptait zéro.
- « Un passage répété est montré à un seul endroit » ne valait que pour l'autre document. La phrase distingue les deux côtés.
- Une phrase identique de 10 mots était perdue après 60 clauses commençant pareil. Une suite trouvée est désormais aussi
  suivie en arrière : la phrase sort. Il reste des passages perdus quand la limite est atteinte (la même phrase avec un mot
  ajouté) ; « partly_searched » et la raison le disent.
- Langues et licence de N2 : attribuées au modèle d'origine ; la fiche de la conversion, relue le 23 décembre 2026, n'en
  parle pas.

## Défauts de production

Trouvé par tirage et corrigé : un guillemet droit suivi d'une marque d'ordre des octets était lu différemment dans
les deux langages. Après correction, 12 000 tirages sur un vocabulaire piégé (césures, guillemets, hindi, thaï,
emojis, exposants), trois documents comparés à chaque fois : aucun écart entre Python et JavaScript. Les positions
sont en caractères en Python et en unités UTF-16 en JavaScript ; la docstring le dit.

Après correction : 38 textes, dont ceux de l'avis, et 22 paires de documents réels voisins (licences, chartes, consignes, avis,
fiches du dépôt) rejoués avec l'ancien et le nouveau code, dans les deux langages. Les 22 paires réelles rendent la même
chose qu'avant. Deux séries de 8 000 tirages sur un vocabulaire piégé (ligatures, guillemets de toutes sortes, paragraphes,
fins de ligne Windows, limite de places atteinte), trois documents à chaque fois sauf pour la limite : aucun écart entre
Python et JavaScript. Un écart trouvé en chemin (espaces rares après une ligne vide) a été corrigé.

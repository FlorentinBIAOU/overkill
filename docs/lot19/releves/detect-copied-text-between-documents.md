# detect-copied-text-between-documents — relevé

| # | Où | Affirmation | Statut | Test |
|---|---|---|---|---|
| 1 | N0 breaking_point | reformulé de bout en bout ou traduit : rien ; un mot changé : la phrase ressort | démontrée, en français et en anglais | n0 : point de rupture (deux tests) |
| 2 | N0 docstring | trois mots changés d'affilée au plus, trois mots identiques ensuite ; dix mots identiques ; longest_left_out | démontrée de chaque côté du seuil | n0 : trois mots changés… ; dix mots identiques… |
| 3 | N0 docstring | un changement dans les quatre premiers mots fait commencer après | démontrée | n0 : un changement dans les quatre premiers mots… |
| 4 | N0 docstring | casse, apostrophes, insécables, ligatures, césures, fins de ligne Windows sans effet ; accent changé = mot changé ; signes ignorés | démontrée | n0 : production, mise en forme ; un accent changé… |
| 5 | N0 docstring | quoted, de chaque côté ; retrait sans guillemets : zéro | démontrée | n0 : une citation est comptée… |
| 6 | N0 docstring | documents : une mention présente partout a un décompte élevé | démontrée | n0 : une mention commune… |
| 7 | N0 docstring | formulaires, sosies, langues sans espaces, colonnes mêlées, passage répété | démontrée | n0 : tests du même nom |
| 8 | N0 docstring | difflib manque un paragraphe déplacé | démontrée (Python) | n0 : un paragraphe déplacé… |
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

## Non testable, et pourquoi

Lecture des PDF et autres formats : l'extrait reçoit du texte. Qualité de l'encodeur au-delà des textes ci-dessus.

## Infirmé, et ce que le code fait réellement

Rien.

## Défauts de production

Trouvé par tirage et corrigé : un guillemet droit suivi d'une marque d'ordre des octets était lu différemment dans
les deux langages. Après correction, 12 000 tirages sur un vocabulaire piégé (césures, guillemets, hindi, thaï,
emojis, exposants), trois documents comparés à chaque fois : aucun écart entre Python et JavaScript. Les positions
sont en caractères en Python et en unités UTF-16 en JavaScript ; la docstring le dit.

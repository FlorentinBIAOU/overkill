# fix-spelling-and-grammar — relevé

| # | Où | Affirmation | Statut | Test |
|---|---|---|---|---|
| 1 | N0 breaking_point | « La place sera attribuer demain » sans remarque, « J’ai envoyer le colis » relevé | démontrée sur réponses enregistrées | point de rupture : une faute sans remarque |
| 2 | N0 breaking_point | « Kidjo » reçoit « Vidéo », plus rien quand le nom est donné | démontrée, idem | point de rupture : un nom africain… |
| 3 | N0 docstring | « a rembourser » ne reçoit que « à rembourser » | démontrée, idem | une règle peut proposer la mauvaise sortie |
| 4 | N0 docstring | une règle de grammaire porte encore sur un nom donné | démontrée | une règle de grammaire porte encore… |
| 5 | N0 docstring | texte lu en partie : erreur, pas une liste courte | démontrée | production : pas lu ne se confond pas… |
| 6 | N0, verdict, sources | proportions sur cent phrases et seize articles | mesurées hors dépôt, plus bas | — |
| 7 | N3 breaking_point | « viendrais » appliqué, « 15 000 » retenu | démontrée avec un double | point de rupture : une lettre change le sens… |
| 8 | N3 docstring | une faute laissée ne laisse pas de trace ; phrase à moitié corrigée | démontrée | une faute laissée… ; seuls les changements sans motif… |
| 9 | N3 docstring | espaces, retours à la ligne et apostrophes gardés | démontrée | espaces et apostrophes… |
| 10 | verdict (R4) | N0 et N3 sur le point de rupture de N0 | démontrée avec un double : cela montre ce qu’un modèle apporterait, pas qu’il le fait | verdict : N0 et N3… |
| 11 | N1, N2 | données de fréquence, gector-bert-fr | lues à la source, non essayées | — |

Choix R3. LanguageTool plutôt que Hunspell seul : il embarque un dictionnaire et ajoute les règles de grammaire, sans
paquet à installer côté Python ou JavaScript. Hunspell seul n’a pas été mesuré.

## Mesures hors dépôt

LanguageTool 6.6, réglages d’origine, Java 21, sans données de fréquence. Rejouées le 23 décembre 2026 avec la version
finale de `n0.py`. Parité avec `n0.js` sur les 240 mêmes réponses : aucun écart, places mises à part.

Corpus : octets 300 000 000 à 306 000 000 de `dataset_chunk_1.csv` (FrancophonIA/French_GEC), soit 14 763 paires. Gardées :
commentaire contenant orth, gramm, accord, faute, conjug ou coquille ; un ou deux mots remplacés, à trois lettres près ;
phrase de 40 à 300 caractères. Il en reste 454, mélangées (graine 19). Sur les 150 premières, 42 écartées à la main avant
toute mesure : temps ou nom changé sans faute, capitale accentuée, œ, rectifications de 1990 ; puis les cent premières.

| 112 fautes | |
|---|---|
| passage signalé | 74 |
| première proposition juste | 50 |
| juste parmi les cinq premières | 65 |
| sans remarque | 38, surtout des accords, « ou / où », « a / à », « envois / envoie » |

Sur les cent phrases corrigées : 132 signalements, dont 104 mots inconnus, 97 à majuscule. Le lot porte beaucoup de noms
chinois : cette proportion ne vaut pas pour tout texte. Seize introductions d’articles, 2 029 mots : 62 mots à majuscule
inconnus, 9 en minuscules (« fon », « baoulé »), 13 remarques de règles. « Traoré » et « Bobo » sont connus, « Diallo » non.

Latence médiane, une phrase : 741 ms en Python, 728 en JavaScript. Neuf mille caractères : 1 462 et 1 418.

## Dix entrées ordinaires

Phrases du corpus, abrégées ; sortie de N0.

| Phrase | Sortie |
|---|---|
| un champignon de la familles des… | la familles → les familles, puis la famille |
| promet le mariage a ses quatre conquêtes | a → à |
| Cao Cao accepte la rédition de Zhang Xiu | rédition → édition, puis reddition ; « Cao Cao » → « Cao » |
| les vestiges… sont encore visible | visible → visibles |
| il est obliger de rentrer | obliger → obligé |
| Elle fait parti du Groupe | parti → partie |
| Cette article traite des églises | Cette article → Cet article |
| Au-dessus se trouve les casernements | aucune remarque sur le verbe |
| L’origine du nom… n’est pas connu | aucune remarque sur l’accord |
| durant la campagne pur la primaire | pur → pure (il fallait « pour ») |

D’où le point de rupture : des fautes d’accord sans remarque, et des noms pris pour des fautes.

## Non testable, et pourquoi

Qualité de N3 : aucun modèle n’a été appelé par une API. Un essai a eu lieu avec un petit modèle jouant le rôle de l’API
dans une session d’agent ; il n’est pas retenu, car le lecteur ne peut pas le refaire, et aucun de ses résultats n’est publié.

## Signalé

- gector-bert-fr : téléchargé, jamais lancé. Le mode de permission a refusé le script de mesure ; il n’a pas été relancé.
- Un second refus a porté sur le script qui écrivait la fiche en `status: published` pour les contrôles. Elle a donc été
  écrite en `draft`, et les contrôles qui sautent les brouillons ne l’ont pas lue : à relancer à la publication.

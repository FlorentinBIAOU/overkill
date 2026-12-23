REFUSÉE

# Première lecture, 23 décembre 2026

Cinq motifs. Sauf mention contraire, Python et JavaScript rendent la même chose.

## 1. « Ligatures […] ne changent rien » est faux pour œ et æ

La docstring de N0 l'affirme dans les deux langues. Seules les ligatures typographiques (ﬁ, ﬂ) sont ramenées à leurs lettres ; en français, œ est la ligature que le lecteur a en tête.

- Entrée : « Le cœur du dispositif reste la main d’œuvre de la sœur aînée du patron », comparée à la même phrase écrite « coeur », « oeuvre », « soeur ».
- Obtenu : aucun passage, « no shared passage of min_words words », `longest_left_out` 6.
- Attendu : un passage de 15 mots, ou une docstring qui dit que œ et oe sont deux lettres différentes.
- Même échec : « Le curriculum vitæ et les ex æquo sont à joindre au dossier du candidat retenu » contre « vitae », « aequo » : aucun passage, 8.

## 2. « quoted » se trompe sur deux citations ordinaires

La docstring dit : le nombre des mots du passage placés entre guillemets. La seule exception annoncée est la citation en retrait, sans guillemets.

- Guillemets imbriqués. Entrée : `Il écrit : « Le renard dit « bonjour » puis Rincez le filtre […] en place. »`, comparée au même texte sans guillemets. Obtenu : passage de 29 mots, `here.quoted` = 1. Attendu : 29.
- Citation de deux paragraphes, guillemet rouvert au second. Entrée française : `« Le locataire […] contrat.\n« Rincez […] en place. »`. Obtenu : 24 sur 55. Attendu : 55. Entrée anglaise, `“Four score […] equal.\n\n“The supplier […] accepted.”` : 28 sur 58. Attendu : 58.
- Effet : une citation correctement signalée passe pour une reprise sans guillemets, dans la fiche dont le verdict s'appuie sur ce décompte.

## 3. « Un passage répété dans un même document est montré à un seul endroit » n'est vrai que d'un côté

- Entrée : le texte du lecteur contient deux fois la consigne du filtre (24 mots), l'autre document une fois.
- Obtenu : deux passages de 24 mots, qui renvoient au même endroit de l'autre document.
- Attendu : un seul passage selon la phrase, ou une phrase qui distingue les deux côtés. Le comportement est bon, la phrase est fausse. Le test ne couvre que la répétition dans l'autre document.

## 4. Une phrase identique est manquée, et la raison rendue dit le contraire

Seules les cinquante premières places de chaque suite de quatre mots sont essayées. Un commentaire du code dit que cela garde les textes répétitifs rapides ; rien ne dit qu'un passage peut être perdu.

- Entrée : « Le prestataire s’engage à former six agents avant juin. » (10 mots), comparée à un document de 60 clauses « Le prestataire s’engage à payer … » suivies de cette même phrase, mot pour mot.
- Obtenu : aucun passage, « no shared passage of min_words words », `longest_left_out` 8.
- Attendu : un passage de 10 mots. Témoin : avec 40 clauses au lieu de 60, il sort.
- La raison rendue est donc fausse (règle R14). Un long contrat dont les clauses commencent de la même façon suffit. Seuls les passages proches du seuil se perdent ; les plus longs commencent plus loin.

## 5. N2 en JavaScript attribue à une fiche de modèle ce qu'elle ne dit pas

- Entrée : `n2.js` écrit « Its card lists French among its languages; licence Apache-2.0 » au-dessus de `Xenova/paraphrase-multilingual-MiniLM-L12-v2`.
- Obtenu : cette fiche (README lu le 23 décembre 2026) ne porte ni liste de langues ni licence, seulement `base_model` et `library_name`. Ces deux faits sont sur la fiche de `sentence-transformers`, celle que cite `sources`.
- Attendu : attribuer langues et licence au modèle d'origine, et dire que la fiche de la conversion n'en parle pas.

## Ce qui tient

- 36 cas à moi, en français et en anglais, dont un en arabe : CRLF, césures (dont trait conditionnel), apostrophes droites et courbes, espaces insécables fines, passage déplacé, document contenu dans l'autre dans les deux sens, texte très court, formule de politesse commune (`documents` = 3). Hors des motifs ci-dessus, sorties conformes à la docstring.
- Parité : 6 000 tirages sur un vocabulaire piégé, dont 1 082 avec passage : aucun écart. Sur mes cas, `start` et `end` redonnent le texte du passage, des deux côtés.
- Aucune phrase ne laisse croire à une preuve de plagiat : ni taux ni verdict, « candidate » en N2.
- N2, vrai modèle relancé hors ligne en Python : toutes les similarités des textes de la fiche sont celles du relevé (0,8399 et 0,7373 ; 0,9415 et 0,8365 ; 0,7991, 0,7978 et 0,7342 ; 0,4406). Je n'ai pas rejoué le bail ni la paire « peut / ne peut pas ». La fiche dit clairement que le vrai modèle n'a tourné qu'en Python. Je n'ai pas pu lancer le JavaScript non plus : le paquet n'est pas installé.
- Relevé : entrées 1, 2, 3, 5, 6, 7, 8, 9 et 10 rejouées, mêmes nombres. Entrée 4 rejouée contre la seule consigne du relecteur.
- Latence de N0, machine chargée : 5 000 mots contre vingt documents de 5 000, 304 ms en Python et 103 ms en JavaScript ; 100 000 contre 100 000, 669 et 185 ms, 92 et 169 Mo de mémoire pour le processus. L'ordre de grandeur annoncé tient.
- Sources ouvertes : WCopyfind (6 mots, 2 imperfections, licence GPL), « Winnowing », difflib et la fiche du modèle d'origine disent ce qu'on leur fait dire.
- Tests de la fiche verts ; essai exécuté dans les deux langues ; français et anglais concordants ; 75 et 74 lignes utiles en N0. `check-figures`, `check-longueur-rupture`, `check-raisons`, `check-chiffres-tenus`, `check-marquages`, `check-egress`, `check-adaptateur` et `check-french` verts. `check-content` est rouge ; pour cette fiche, l'erreur visible vient du statut brouillon (essai sans fiche publiée), mais je n'ai lu que la fin de sa sortie.

## Remarques, sans refus

- `quoted` vaut aussi zéro pour `" texte "` avec des espaces à l'intérieur et pour une citation entre apostrophes droites `'…'` ; il vaut 2 sur 15 pour ‘The dogs’ bowl … served.’, où l'apostrophe finale du pluriel ferme la citation. À dire en une phrase.
- « Saint Denis en Val » et « Saint-Denis-en-Val » ne se rejoignent pas : le trait d'union est retiré, pas remplacé par une espace. « Sans les traits d'union » peut laisser croire l'inverse.
- « Le client peut annuler… » contre « Le client ne peut pas annuler… » : le passage commence à « annuler » et `changes` est vide. La règle des quatre premiers mots est annoncée ; cet exemple la rendrait parlante.
- N2 : le relevé mesure 0,56 s pour 200 phrases courtes. Sur machine chargée, j'obtiens 0,8 à 1,7 s, et 1,8 à 4,7 s pour 200 phrases de 31 mots, avec un à quatre fils de calcul ; sans limiter les fils, de 11 à 23 s. Une mesure sur phrases ordinaires, machine au repos, manque au relevé.

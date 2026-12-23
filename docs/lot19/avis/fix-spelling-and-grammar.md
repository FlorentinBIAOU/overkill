ACCEPTÉE

# Seconde lecture, 23 décembre 2026, sur la correction 970764b

ACCEPTÉE

Je n’ai revu que le motif refusé et ses effets.

- **Motif 1, levé.** Le découvert, la hausse, la température et la monnaie de mon tableau gardent votre texte et portent un motif, dans les deux langages. Le témoin tient.
- **Voisines ordinaires.** Retenus aussi : signe moins typographique, « moins 5 degrés », « > 100 » devenu « < 100 », euros devenus dollars, « F CFA » coupé, virgule décimale perdue, « entre 8h et 10h », note sur dix, montant en début de ligne après \r\n.
- **Corrections utiles bloquées.** Sur les 112 corrections humaines du corpus de Wikipédia, 11 attendent une personne, dont 4 pour le seul voisinage d’un nombre. « Il à 25 ans » et « Les 12 élève » attendent ; « 3 colis abîmé » et « En 2024, les client » sont corrigés. Le prix est faible, et la docstring l’annonce.
- **Parité.** 1 436 paires, aucun écart, places comprises.
- **Phrases touchées.** Le français et l’anglais concordent ; deux phrases et 48 mots au plus pour le point de rupture de N3. Mes trois remarques sont prises en compte. Tests verts.

## Remarque, sans refus

- La retenue s’arrête juste à côté du nombre, comme écrit : « 5 millions d’euros » devenu « 5 millions d’escudos » est appliqué, sans motif. « Dollars » serait retenu, car la moitié des lettres changent.

---

# Premier avis, 23 décembre 2026 (refus, levé ci-dessus)

REFUSÉE

N0, qui porte le verdict, a tenu partout, et ses mesures se rejouent à l’unité. Le refus porte sur un seul point : à N3, la garde sur les nombres laisse passer le signe et la monnaie, alors que la fiche dit le contraire.

## Motif 1 : un montant change et la correction est appliquée sans motif

La docstring de N3 dit « Celui qui touche un nombre […] attend une personne : il est listé avec son motif, et vos mots restent ». Le point de rupture prend un montant comme témoin de ce qui est retenu. Réponses du modèle écrites par moi ; sorties identiques en Python et en JavaScript :

| Texte | Réponse du modèle | Sortie obtenue | Motifs rendus | Sortie attendue |
|---|---|---|---|---|
| Le solde du compte est de -45 000 FCFA. | … est de 45 000 FCFA. | Le solde du compte est de 45 000 FCFA. | aucun | texte gardé, « a number changed » |
| Les ventes évoluent de +5 % en mars. | … de -5 % en mars. | Les ventes évoluent de -5 % en mars. | aucun | idem |
| Il fait -5 °C à Paris. | Il fait 5 °C à Paris. | Il fait 5 °C à Paris. | aucun | idem |
| Le loyer est de 150 € par mois. | … 150 $ par mois. | Le loyer est de 150 $ par mois. | aucun | texte gardé, avec un motif |
| témoin : Le solde est de 45 000 FCFA. | … 4 500 FCFA. | Le solde est de 45 000 FCFA. | « a number changed » | conforme |

Un découvert devient un avoir. La phrase « un changement de ponctuation l’est également » ne prévient pas de cela : un lecteur ne range ni le signe d’un nombre ni « € » dans la ponctuation. Le changement figure bien dans la liste, mais avec `review` vide, donc parmi ceux que le code dit sans risque. C’est réparable dans le code (R5) : retenir un changement qui touche un signe collé à un nombre ou un symbole de monnaie. À défaut, la docstring et le point de rupture doivent le dire, dans les deux langues.

## Ce que j’ai exécuté, et qui tient

- **Tests** : verts. Points de rupture : deux phrases, 56 mots au plus.
- **Mesures hors tests**, rejouées sur LanguageTool 6.6 déjà présent dans le dossier temporaire du rédacteur, avec une copie de son script : 112 fautes, 74 signalées, 50 et 65 ; 132 signalements sur les phrases corrigées, dont 104 mots inconnus et 97 à majuscule ; seize articles, 2 029 mots, 62, 9 et 13. Tout est identique au relevé. Je n’ai pas refait le tri à la main des cent phrases.
- **N0, dix-neuf textes à moi** (dix-sept en français, deux en anglais) : aucun écart entre Python et JavaScript. Places justes avec émojis composés, drapeaux, lettre hors du plan de base, accents décomposés, marque d’ordre des octets et \r\n.
- **Noms** : sur quatre-vingts noms et villes d’Afrique francophone, 48 sont signalés ; « la plupart » tient. Donnés dans `names`, ils ne le sont plus, apostrophe courbe comprise.
- **N3** : 521 paires, aucun écart entre les langages. Au plafond de 4 000 caractères, la comparaison prend 0,2 s en Python.
- **Latence de N0** : une phrase, 0,75 s ; 9 000 caractères, 1,5 à 1,7 s ; 19 900 caractères, 3,3 s.
- **Sources** : toutes ouvertes ; pour les deux articles, j’ai cherché dans le texte complet les nombres et les langues cités. Elles disent ce que la fiche leur fait dire. Le retrait du modèle d’exemple au 14 janvier 2027 est confirmé par la page du fournisseur.
- **N1 et N2 fermés** : la fiche dit « Nous ne l’avons pas essayé » et « Nous ne l’avons pas fait tourner ». Honnête. gector-bert-fr n’a pas été lancé, ni par le rédacteur ni par moi.
- **Verdict** : il découle des mesures et dit qu’aucun résultat ne vient d’un modèle. Le français et l’anglais concordent.

## Remarques, sans refus

- « sa première proposition était la bonne un peu moins d’une fois sur deux » : c’est 50 sur les 112 fautes. Sur les 74 signalées, c’est 50 sur 74, soit deux sur trois. La phrase se lit des deux façons ; dire « de toutes les fautes ».
- « over a hundred real sentences » peut se lire « plus de cent » ; « across a hundred » lève le doute.
- Classe « ~1 s » : juste pour un texte courant, dépassée près du plafond de 20 000 caractères.

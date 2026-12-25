ACCEPTÉE

# Seconde lecture, 23 décembre 2026, sur la correction non encore commitée

ACCEPTÉE

Je n’ai revu que les quatre motifs et leurs effets.

- **Motif 1, levé.** Sept de mes huit reproches ressortent « negative » ; « A fonctionné deux jours » ressort « unknown », ce que j’acceptais. Sans note, aucun « positive » sur 5 101 textes.
- **« Arrived without any problem » et « Cher vendeur, merci pour votre sérieux » : une prudence annoncée, pas un refus.** Le code lit bien ces mots comme des compliments, puis ne conclut pas et demande une relecture. Le point de rupture, la docstring et le verdict le disent.
- **Motif 2, levé.** La phrase dit maintenant que seuls les mots de la liste comptent et que l’absence de signalement ne confirme rien. Mes quatre exemples à cinq étoiles sont signalés.
- **Motif 3, levé.** Une réponse dans une clôture de code est lue en un appel, dans les deux langages ; prose autour, deux blocs et clôture ouverte sont refusés.
- **Motif 4, levé.** Python annonce une erreur, JavaScript une coupe silencieuse, chacun dans sa docstring. La source est citée comme lue, non exécutée.
- **Voisines ordinaires.** 101 avis à moi, dont une quarantaine de nouveaux. Sur 49 reproches, 35 sont rendus négatifs, et 35 signalés sous cinq étoiles. Ma série vise des mots proches de la liste : elle est plus favorable que les 32 avis du rédacteur.
- **Parité.** 5 101 textes, chacun sans note, à une et à cinq étoiles : aucun écart.
- **La fiche reste-t-elle utile ?** Oui. Lire la note règle le cas courant, et le verdict commence par « si vos avis portent une note ». Sans note, elle dit que N0 ne suffit pas et renvoie à N1 ou N2, à essayer chez soi. Elle ne promet plus de mesurer l’humeur sans note.
- Tests verts ; « 29 sur 32 » est tenu par un test. Le français et l’anglais concordent. L’essai lit « 4,5/5 » et « 8/10 ».

## Remarques, sans refus

- Six avis contents sur 47 ressortent négatifs sans alerte : « Zéro défaut, zéro problème », « Fini les problèmes de dos », « Le mal de dos a disparu grâce à ce coussin », « J'ai perdu cinq kilos, merci », « Ne manque pas de charme », « I can't recommend it enough ». La fiche prévient que « negative » se trompe aussi ; ajouter « zéro » et « zero » aux négations réglerait le premier.
- Au plafond de 20 000 caractères, N0 prend 13 ms en Python. La classe « <1 ms » vaut pour un avis courant.

---

# Premier avis, 23 décembre 2026 (refus, levé ci-dessus)

REFUSÉE

« La note d’abord » est une bonne réponse, et la fiche dit qu’aucun modèle n’a été appelé. Mais le repli rend positifs, sans alerte, des reproches très courants que la fiche n’annonce pas, et trois autres affirmations sont fausses.

## Motif 1 : des reproches ordinaires ressortent positifs, en silence (R2, R5)

La docstring dit qu’« une négation placée dans les trois mots qui précèdent en renverse un ». Les limites annoncées sont l’ironie, les espoirs, les comparaisons et la négation lointaine. Aucune ne couvre ces avis. Sans note, sorties identiques en Python et en JavaScript, toutes avec `review` à faux :

| Avis | Sortie obtenue | Sortie attendue |
|---|---|---|
| Produit non conforme à la commande | positive | negative |
| Article non conforme, je demande le remboursement | positive | negative |
| I cannot recommend this product | positive | negative |
| Pas mal de problèmes avec cet appareil | positive | negative |
| C'est sans doute le pire achat de l'année | positive | negative |
| Peu efficace contre les moustiques | positive | negative |
| Service client peu agréable | positive | negative |
| A fonctionné deux jours | positive | negative, ou unknown |
| Arrived without any problem | negative | positive |
| Cher vendeur, merci pour votre sérieux | negative | positive |

Les causes sont dans les listes : « non », « peu », « cannot » et « without » manquent aux négations, alors que « sans » et « not » y sont ; « pas mal de » et « sans doute » sont lus comme des négations ; « fonctionné » se confond avec « fonctionne » une fois l’accent retiré ; « cher » ouvre aussi une lettre. « Non conforme » compte le plus : c’est une formule courante de réclamation, et « conforme » est dans la liste. Le besoin affiché est de « réagir aux plus mauvais » : ces avis-là sont perdus. Corriger ce qui se corrige, et dire le reste dans la docstring ou le point de rupture.

## Motif 2 : « Quand le texte dit le contraire de la note, l’avis est signalé »

Affirmé sans réserve dans la docstring de N0, dans les deux langues. Le code ne signale que si les mots de la liste vont tous dans l’autre sens. J’ai donné cinq étoiles à 53 avis négatifs : 18 sont signalés, 35 ne le sont pas. Sur ma première série, écrite sans viser ces défauts, 16 sur 30 sont signalés.

| Entrée | Sortie obtenue | Sortie attendue d’après la phrase |
|---|---|---|
| 5 étoiles, « Doesn't work » | positive, `review` faux, « rating given by the author » | `review` vrai |
| 5 étoiles, « Escroquerie, à fuir » | idem | `review` vrai |
| 5 étoiles, « Remboursement refusé après trois mails » | idem | `review` vrai |
| 5 étoiles, « Produit non conforme à la commande » | idem | `review` vrai |

Le scénario présente ces avis comme l’un des deux cas qui restent à traiter. Le lecteur doit savoir que le signal en manque beaucoup : « quand des mots de la liste disent le contraire de la note ».

## Motif 3 : N3 refuse une réponse dans une clôture de code

`CHARTE-TESTS.md` demande qu’une réponse enveloppée dans une seule clôture soit décodée, « la refuser ferait payer un nouvel appel pour rien ».

- Entrée : « Nul ». Réponse du modèle, sur trois lignes : une ouverture de clôture `json`, puis `{"label": "negative"}`, puis la fermeture.
- Obtenu : `SentimentUnavailable` après trois appels, dans les deux langages.
- Attendu : `negative`, en un appel. Aucun test ne porte ce cas.

## Motif 4 : N2 en Python, « le modèle le couperait sans le dire »

Vrai en JavaScript, où transformers.js passe `truncation: true`. Faux en Python : le code de `TextClassificationPipeline` (version 4.57.0 et branche principale) appelle le découpeur sans troncature, et l’extrait n’en demande pas. Au-delà des 512 positions du modèle, on attend une erreur, pas une coupe. Lu dans la source, pas exécuté : transformers n’est pas installé ici. Corriger `n2.py` et la clé `n2.py` de `doc.fr.yaml`.

## Ce que j’ai exécuté, et qui tient

- **Tests** : verts. Points de rupture : deux phrases, 46 mots au plus. Essai lancé en français et en anglais, conforme.
- **Parité** : 94 avis à moi sans note, dont 64 rejoués avec six notes chacun ; aucun écart sur N0.
- **Première série, 64 avis** en français et en anglais, avec négation, mitigé, ironie et \r\n : 38 justes, 14 « unknown », 12 faux. La moitié des faux relèvent des limites annoncées. « Souvent muet » tient. Ces avis sont inventés : ce n’est pas une mesure de justesse.
- **Latence de N0** : 2 ms en Python et 1 ms en JavaScript à 20 000 caractères ; la classe tient pour un avis réel.
- **Sources** : toutes ouvertes. 59 % et 94 % en français, licences, dates et versions sont exacts.
- **Outils non lancés** : la fiche dit que VADER-fr et TextBlob-fr n’ont pas été essayés et qu’aucun modèle n’a été appelé. Je ne les ai pas installés non plus. Allociné n’est cité que comme corpus « pour essayer un niveau » ; rien ne laisse croire qu’il a servi.
- **Verdict** : N0 tient sans comparaison mesurée quand il y a une note, et la fiche renvoie aux essais du lecteur quand il n’y en a pas. Le motif 1 fragilise le repli, pas ce choix.
- Le français et l’anglais concordent, erreurs des motifs 2 et 4 comprises.

## Remarques, sans refus

- N3 : `gpt-4.1-mini` est retiré par son fournisseur le 14 janvier 2027. La fiche sur l’orthographe le dit, celle-ci non.
- N1 : une note `True` compte pour une étoile en Python et est écartée en JavaScript.
- Essai : « 4,5/5 » et « 8/10 » ne sont pas lus comme des notes ; la consigne ne montre que « 2/5 ».

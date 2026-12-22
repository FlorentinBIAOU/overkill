REFUSÉE

Première lecture, 22 décembre 2026. Toutes les personnes et tous les numéros ci-dessous sont inventés. Sorties identiques en Python et en JavaScript, sauf mention contraire.

## Motif 1 : un nom fourni part en clair s’il est court

Le verdict dit : « seuls les noms que vous fournissez sont sûrs d’être remplacés » (« only the names you supply are certain to be replaced »). C’est faux dès que le nom de famille a une ou deux lettres, ou figure dans `SMALL_WORDS`, et que le texte le cite seul.

| Entrée (N0) | `known` | Obtenu | Attendu |
|---|---|---|---|
| `Bonjour, ici M. Li, merci de rappeler Mme Li.` | `Wei Li` | texte inchangé | les deux « Li » remplacés, ou limite dite |
| `Mme Ng a appelé. Jo Ng rappellera.` | `Jo Ng` | `Mme Ng a appelé. [PERSON_1] rappellera.` | « Ng » remplacé deux fois, ou limite dite |
| `Message de M. Van, à rappeler` | `Thi Van` | texte inchangé | « Van » remplacé, ou limite dite |

Ni la fiche ni la docstring ne le disent ; seul un commentaire du code évoque les mots de trois lettres. N2 peut rattraper le nom si le modèle le voit (« Mme Li », essayé, l’est), mais ce n’est plus une certitude. Règle R2 : sortie fausse et silencieuse, sur la garantie centrale de la fiche.

## Motif 2 : le numéro de sécurité sociale annoncé n’est pas toujours vu

La docstring range « a card or social security number » parmi ce qui est remplacé.

| Entrée | Obtenu | Attendu |
|---|---|---|
| `My SSN is 123-45-6789, call me back.` | texte inchangé | `[NUMBER_1]` |
| `Mon numéro de sécu : 1 85 05 2A 006 084 36` (Corse) | texte inchangé | `[NUMBER_1]` |
| `Mon numéro de sécu : 1 85 05 78 006 084` (témoin) | `[NUMBER_1]` | `[NUMBER_1]` |

L’anglais est la version canonique : pour son lecteur, « social security number » désigne d’abord le premier format, à neuf chiffres. Le motif en demande douze.

## Motif 3 : le retour échoue avec une étiquette ordinaire

`known` « maps a value to its kind », sans contrainte dite. Le jeton n’est relu que si l’étiquette est en majuscules ASCII, sans tiret bas.

| `known` | Jeton envoyé | Après `put_back` | Attendu |
|---|---|---|---|
| `{"Acme": "company"}` | `[company_1]` | `Client [company_1]` | `Client Acme`, ou étiquette refusée |
| `{"Acme": "CUSTOMER_ID"}` | `[CUSTOMER_ID_1]` | `Client [CUSTOMER_ID_1]` | idem |
| `{"Acme": "SOCIÉTÉ"}` | `[SOCIÉTÉ_1]` | `Client [SOCIÉTÉ_1]` | idem |

Le texte remis diffère du texte de départ, alors que la docstring promet un retour exact. Le défaut se répare en quelques lignes (R5).

## Motif 4 : « un prénom rare lui échappe » minimise ce que N2 laisse passer

Vrai modèle relancé, seize messages ordinaires à moi, aucun nom fourni : N2 laisse un nom dans deux messages, dans les deux langages.

| Entrée | Python | JavaScript |
|---|---|---|
| `Je m'appelle Zoé Blanc et je souhaite changer mon adresse.` | texte inchangé | `Je m'appelle [PERSON_1] Blanc et…` |
| `salut c'est mehdi, tu peux rappeler lucie stp` | « mehdi » reste | « mehdi » reste |

Zoé Blanc et Mehdi ne sont pas des noms rares. Le verdict, dans les deux langues, doit dire qu’un nom courant peut aussi passer.

## Pour lever le refus

Remplacer les noms courts fournis, ou dire la limite et corriger la phrase du verdict ; couvrir les deux formats de numéro, ou retirer la promesse ; refuser ou accepter toute étiquette ; corriger « rare ». Mettre ces entrées dans les tests des deux langages.

## Exécuté

- `node scripts/test-snippets.mjs` : vert. L’essai, en français et en anglais : conforme à ses libellés.
- Vingt-trois entrées sur N0 dans les deux langages : sorties identiques.
- Le décompte publié, rejoué avec le vrai modèle (poids et bibliothèques déjà téléchargés par le rédacteur) : quatorze messages, N0 dix, N2 aucun, en Python comme en JavaScript. Il tient.
- Sources ouvertes : fiches des deux modèles, Transformers, Presidio, CNIL. Elles disent ce que la fiche leur fait dire.

## Remarques

- `4155550123`, `6 12 34 56 78` et le numéro espagnol `612 345 678` ne sont pas vus.
- `claire_fontaine` et `clairefontaine84` restent en clair avec « Claire Fontaine » fourni ; la docstring dit bien ne pas voir les pseudonymes.
- Le dépôt Presidio redirige maintenant vers `data-privacy-stack/presidio`.
- Il manque une espace dans la docstring de `n2.js` : « *It reads capitals ».
- Je n’ai pas rejoué l’échantillon ai4privacy du relevé.

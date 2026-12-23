# blur-faces-in-photos — relevé

Verdict N2 (YuNet puis aplat noir), `verification: stubbed`. Dans les tests, le détecteur
est un double qui lit les pixels ; **ce que YuNet trouve n'est pas testé**. L'extrait a
aussi tourné avec le vrai modèle, hors dépôt, dans les deux langages, le 22 décembre 2026 :
opencv-python-headless 5.1.0.95, @techstark/opencv-js 5.0.0-release.1, sharp 0.35.4,
pillow 12.3.0, `face_detection_yunet_2026may.onnx` (empreinte conforme au pointeur du dépôt
OpenCV Zoo). La version 2023mar a rendu les mêmes images sur les dix-neuf photos en Python.

## Photos ordinaires, vrai modèle

Dix-neuf photos de la NASA (images-assets.nasa.gov, taille « large », 1920 pixels), hors
dépôt. Règle d'usage : pas de droit d'auteur aux États-Unis en général, droit à l'image des
personnes réservé. Aucune n'est commitée. « Rectangles » compte les passages multiples.
L'état des visages est relevé à l'œil, sur les images rendues.

| Photo | Rectangles (Python = JavaScript) | À l'œil |
|---|---|---|
| 201404220012HQ, un homme devant un écran | 12 | les quatre visages couverts |
| KSC-04pd0031, réunion publique | 21 | les trois orateurs couverts, têtes de dos en partie |
| KSC-2011-1620, foule vue de très loin | 0 | aucune image rendue |
| KSC-2014-1590, quatre personnes de dos | 8 | trois têtes touchées en partie, une non |
| KSC-20260818-PH-ALS01_0001, techniciens de dos | 1 | une tête |
| NHQ202009150002, portrait, peau foncée | 6 | couvert |
| S82-32883, salle de contrôle, noir et blanc | 7 | trois couverts, **deux profils au fond découverts** |
| iss020e021811, visage en gros plan | 6 | couvert |
| iss064e044145, portrait en pied, peau foncée | 8 | couvert, plusieurs rectangles sans visage |
| iss067e359856, visage derrière un hublot | 7 | couvert |
| iss071e581260_alt, paysage sans personne | 0 | aucune image rendue |
| iss072e423916, selfie | 8 | couvert |
| iss074-s-002, sept portraits | 34 | sept couverts, un grand rectangle sans visage |
| iss074e0604606, deux visages levés | 11 | couverts |
| iss074e0789734, visage sous un casque | 4 | couvert |
| jsc2017e067273, groupe serré | 43 | visages couverts |
| jsc2025e075905_alt, groupe | 42 | visages couverts |
| jsc2026e000841, salle de contrôle | 15 | les deux visages nets couverts |
| selfie-with-astronaut-candidates, groupe | 48 | visages couverts |

Mêmes nombres dans les deux langages, coordonnées à quelques pixels près ; deux photos de
groupe rendent les rectangles dans un autre ordre. Deux portraits à peau foncée ne disent
rien d'un taux : la fiche cite une étude faite sur d'autres détecteurs.

## Ce que ces essais ont changé

- **Pleine taille seule** (selfie de 8256 pixels) : une moitié du visage reste découverte.
  D'où les deux échelles.
- **Photo couchée sans balise** : un seul sens trouve 0 rectangle sur S82-32883, trois sens
  en trouvent quatre distincts. D'où les trois sens.
- **PNG gris 16 bits** : Pillow le rendait tout blanc. Il est refusé.

## Durée mesurée (processeur seul)

Photos de 1920 pixels : 0,25 à 0,9 s en Python, 2,8 à 4,3 s en JavaScript. Photo de
45 millions de pixels : 6,2 s et 10,1 s. Classe annoncée : `>1 s`. Le coût « modéré » est
une estimation tirée de ces durées, pas une facture.

## Autres niveaux et outils

- Cascade de Haar, OpenCV 4.14.0, réglages 1.1 / 5 / 30 pixels, de face et de profil : zéro
  des deux visages levés de iss074e0604606. `CascadeClassifier` est absent du paquet 5.1.
- MediaPipe : page lue, non essayé. Aucun modèle généraliste essayé.
- Poids YuNet : MIT selon OpenCV Zoo. Code d'entraînement : BSD 3 clauses. Photos
  d'entraînement (WIDER FACE) : CC BY-NC-ND selon leur page. La fiche donne les deux faits.

## Affirmations

| Où | Affirmation | Statut | Test (les deux langages) |
|---|---|---|---|
| breaking_point | visage manqué visible, non signalé ; témoin couvert | démontrée | point de rupture |
| docstring | aplat plein, rectangle élargi | démontrée | cas nominal |
| docstring | orientation appliquée, EXIF absent | démontrée | l'orientation |
| docstring | deux échelles, trois sens | démontrée | deux échelles et trois sens |
| docstring | rien trouvé, aucune image | démontrée | aucun visage trouvé |
| docstring | JPEG et PNG seulement | démontrée | autre format |
| raisons | les cinq chaînes | démontrée | citées mot pour mot |
| appel à OpenCV | BGR, décodage des lignes | démontrée sur un double | YuNet reçoit du BGR |
| docstring | moitié d'un grand selfie, rectangles sans visage | non testable : vrai modèle | essai ci-dessus |
| scenario | un logiciel peut percer un flou | non testable : source citée | — |

## Non testable ici

Le taux de détection de YuNet, par angle, taille ou couleur de peau. La zone d'essai dans un
navigateur (`test:tryout` demande une construction du site) : ses images ont été rendues
et regardées par script.

## Infirmé, défauts

Rien ne reste marqué.

ACCEPTÉE

Première lecture, 23 décembre 2026. Codes inventés, images dessinées par mes scripts : comme le rédacteur, je n’ai essayé aucune photo réelle. `zxing-cpp` et `zxing-wasm` n’ont été ni installés ni exécutés.

## Ce que j’ai cherché à faire tomber

- **Entrées ordinaires :** une cinquantaine d’images dans les deux langages, mêmes codes, mêmes raisons et même nombre de lignes partout. Quinze rotations de 1 à 263 degrés, douze codes au hasard, barres rouges ou vertes sur fond jaune, gris 16 bits, CMJN, palette, JPEG à plusieurs images, complément à deux chiffres : tous lus.
- **Scènes de type photo :** étiquette sur fond brun, bruit, léger flou, ombre, JPEG, de 1080 x 1440 à 6000 x 8000 : toutes lues. Vingt-quatre autres, en Python, à des angles tirés au hasard : toutes lues.
- **Code faux :** 400 images dégradées au hasard (rotation, flou, bruit, tache, JPEG), en Python : 90 lues juste, 310 « non lu », **aucun numéro faux**.
- **Refus :** fichier vide, tronqué, TIFF, GIF, couleurs inversées : une raison est rendue, rien n’est deviné.
- **Fins de ligne :** sans objet, l’entrée est binaire.

## Chiffres et latence

- Barres de 3 pixels : carrés de 5 lu, de 6 non lu ; penchée de 30 degrés, lu. Conforme dans les deux langages.
- 3000 x 4000 : environ 0,8 s en Python, 0,4 s en JavaScript. 6000 x 8000 : 2 s et 0,9 s. La classe « ~1 s » tient.

## Bibliothèque non exécutée

La fiche le dit dans le verdict, dans les deux langues (« n’a pas été exécuté ici », « was not run here »), en tire la conséquence (« rien n’est affirmé sur ce qu’il lit mieux ») et le répète dans la source ZXing-C++. Pour `zxing-wasm`, la source dit seulement « README et registre npm consultés ».

## Sources, langues, verdict

- Sources ouvertes : versions 3.2.2 du 10 décembre 2026 et 3.1.9, licences, citation sur jsDelivr et mention « experimental » exactes.
- Le français et l’anglais concordent, docstring comprise.
- Le verdict découle des essais : la règle lit ou répond « non lu », et l’étiquette voisine est annoncée. L’essai figé est conforme à ses libellés.
- `node scripts/test-snippets.mjs` : vert. Contrôles de contenu : rien pour cette fiche.

## Remarques, sans gravité

- Écrire « non exécuté ici » aussi dans la source de `zxing-wasm` éviterait un doute.
- Une photo HEIC de téléphone reçoit « not a readable JPEG, PNG or WebP image » d’après la liste des formats du code (non essayé). La page pourrait nommer les formats acceptés.

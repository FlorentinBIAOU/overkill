ACCEPTÉE

## Exécuté

- `node scripts/test-snippets.mjs <id>` : vert. `check-figures`, `check-longueur-rupture`, `check-raisons`, `check-marquages`, `check-adaptateur`, `check-egress`, `check-chiffres-tenus` : verts. Zone d’essai exécutée en français et en anglais.
- Vingt vraies photos publiques (dépôt `ianare/exif-samples`), dont un iPhone, un Nokia et un Jolla, six avec un bloc GPS : toutes traitées, octets rendus identiques en Python et en JavaScript, pixels décodés identiques à l’original.
- Après passage, l’EXIF relu par Pillow est vide, ou ne contient que l’orientation (3, 6 et 8 vérifiées). Le relevé disait n’avoir essayé aucune photo de vrai téléphone : c’est fait.
- Des fichiers coupés au téléchargement : refusés avec « truncated or damaged file », jamais rendus à moitié.
- Temps : au plus quelques millisecondes pour deux mégaoctets, compatible avec la classe « ~10 ms ».
- Sources ouvertes : ExifTool, sharp, piexif, Apple, CIPA. Les citations y sont. ExifTool n’a pas été exécuté.

Le verdict découle des tests, et les deux langues disent la même chose.

## Remarques

- Aucune qui touche au résultat.

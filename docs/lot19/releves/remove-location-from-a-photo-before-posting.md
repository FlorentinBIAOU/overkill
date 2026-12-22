# remove-location-from-a-photo-before-posting — relevé

| # | Où | Affirmation (citée) | Statut | Test |
|---|---|---|---|---|
| 1 | N0 breaking_point | « L'image n'est pas regardée » (les données compressées sont recopiées) | démontrée | test_point_de_rupture_l_image_n_est_pas_regardee |
| 2 | N0 breaking_point | « un HEIC est refusé avec « not a JPEG file » » | démontrée | idem |
| 3 | N0 name, docstring | seule l'orientation est réécrite, pixels octet pour octet | démontrée | cas_nominal, les_huit_orientations |
| 4 | N0 verdict | EXIF, XMP, IPTC, commentaire, fichier collé partent ensemble | démontrée | production_les_autres_cachettes |
| 5 | N0 docstring | profil de couleur conservé | démontrée | le_profil_de_couleur |
| 6 | N0 production | vide, abîmé, EXIF illisible, UTF-16, limite de taille, hostile | démontrée | les tests du même nom |
| 7 | parité | mêmes sorties en Python et en JavaScript | démontrée | test_parite_avec_javascript |
| 8 | N0 breaking_point | « courante sur iPhone » ; verdict : ExifTool écrit le HEIC | non testable : source documentaire | — |

## Dix entrées ordinaires

Fichiers synthétiques produits par Pillow (et un onzième : photo suivie d'une vidéo),
coordonnées de la tour Eiffel. `pixels` compare les images décodées, `js` les octets
rendus par les deux langages, `gps` cherche la latitude XMP dans la sortie.

```
01-phone.jpg: ok=True o=6 removed=['EXIF'] reason=None pixels=True exif={274: 6} icc=True gps=False js=True
02-xmp.jpg: ok=True o=1 removed=['EXIF', 'XMP'] reason=None pixels=True exif={} icc=True gps=False js=True
03-progressive.jpg: ok=True o=8 removed=['EXIF'] reason=None pixels=True exif={274: 8} icc=True gps=False js=True
04-cmyk.jpg: ok=True o=3 removed=['EXIF'] reason=None pixels=True exif={274: 3} icc=True gps=False js=True
05-grey.jpg: ok=True o=1 removed=['EXIF'] reason=None pixels=True exif={} icc=True gps=False js=True
06-bare.jpg: ok=True o=1 removed=[] reason=None pixels=True exif={} icc=True gps=False js=True
07-mpo.jpg: ok=True o=6 removed=['EXIF', 'other metadata', 'data after the end of the picture'] reason=None pixels=True exif={274: 6} icc=True gps=False js=True
08-export.png: ok=False o=None removed=[] reason=not a JPEG file
09-screenshot.png: ok=False o=None removed=[] reason=not a JPEG file
10-photo.webp: ok=False o=None removed=[] reason=not a JPEG file
11-motion.jpg: ok=True o=6 removed=['EXIF', 'data after the end of the picture'] reason=None pixels=True exif={274: 6} icc=True gps=False js=True
```

Les PNG et le WebP sont refusés : une première version traitait le PNG, retiré pour tenir
le plafond de lignes (Python 73, JavaScript 75). Aucune photo d'un vrai téléphone n'a été essayée.

## Alternatives essayées

- sharp (déjà installé), réenregistrement par défaut : orientation perdue, pixels modifiés.
- Pillow, champ GPS effacé puis réenregistrement : orientation gardée, pixels modifiés ;
  le GPS du XMP reste quand on reconduit le XMP.
- ExifTool : **non exécuté** (le téléchargement pour essai a été refusé par le mode auto).
  Il est décrit d'après sa documentation, sans chiffre ni comportement mesuré.
- piexif : non essayé ; écarté sur sa page PyPI (EXIF seulement, version de 2019).

## Latence

Environ quelques millisecondes en Python pour un JPEG de cinq mégaoctets : classe « ~10 ms ».

## Non testable, et pourquoi

Ce qu'un lecteur voit dans l'image (la plaque) ; le comportement des iPhone et d'ExifTool.

## Infirmé, et ce que le code fait réellement

Rien.

## Défauts de production

Aucun ouvert. Limite assumée : la carte de gain HDR et les vidéos collées sont retirées.

## Décision du chef d'orchestre

La signature XMP est comparée à partir de son huitième octet (`ns.adobe.com/x`), sans
le préfixe `http://`, que `check-egress` prend à tort pour une adresse appelée.

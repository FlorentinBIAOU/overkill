ACCEPTÉE

## Exécuté

- `node scripts/test-snippets.mjs blur-faces-in-photos` : vert. `check-figures`, `check-longueur-rupture`, `check-raisons`, `check-marquages`, `check-adaptateur`, `check-egress`, `check-chiffres-tenus` : verts. Les cinq cas de la zone d’essai exécutés en français, images rendues regardées. L’essai dans un navigateur n’a pas été lancé.
- **Vrai modèle** (YuNet 2026may, hors dépôt), extraits du dépôt : les dix-neuf photos du relevé rejouées, mêmes nombres de rectangles en Python et en JavaScript. Sept autres photos de la NASA que la fiche n’a pas choisies : 24, 5, 6, 10, 6, 36 et 30 rectangles, identiques dans les deux langages. Écart de coordonnées : 12 pixels au plus. En Python, OpenCV 4.14 rend aussi les mêmes nombres sur les photos rejouées.
- **Affirmations rejouées** : les deux visages levés manqués par la cascade de Haar et trouvés par YuNet ; `CascadeClassifier` absent du paquet 5.1 ; la moitié d’un grand selfie découverte en pleine taille ; la photo couchée sans balise, 0 rectangle dans un sens, 10 dans trois ; deux profils découverts au fond de S82-32883.
- **Métadonnées et miniature** : photos synthétiques avec vignette EXIF, marque d’appareil, XMP, commentaire, seconde image MPO et octets ajoutés après la fin. Rien de cela ne ressort, dans aucun des deux langages ; une seule image JPEG dans la sortie. Seul le profil de couleur ressort, en Python (voir les remarques).
- **Formats** : neuf valeurs d’orientation, PNG 16 bits en couleur, palette, transparence, gris, un bit, image de 3 pixels de haut, fichiers tronqués. Aucun plantage.
- **Durée**, machine chargée (8 à 14 de charge pour 8 cœurs) : 1920 pixels, 0,45 à 0,8 s en Python et 6,7 à 28,5 s en JavaScript ; 50 millions de pixels, 8,5 s et 12 à 19 s. La classe « >1 s » tient ; les 2,8 à 4,3 s du relevé en JavaScript n’ont pas été retrouvées dans ces conditions.
- **Sources** ouvertes, sauf la page npm, remplacée par le registre : les citations y sont. L’entraînement de YuNet sur WIDER FACE est confirmé par le dépôt `libfacedetection.train`.
- **Dépôt** : aucune photo de personne, aucun poids de modèle.

La fiche dit que la détection n’a pas été mesurée, dans le verdict, la docstring et la note de l’essai. Elle n’affirme rien sur la foule ; ce qu’elle dit du profil vient de l’essai sur S82-32883. Le verdict découle des tests et des essais, et les deux langues disent la même chose.

## Remarques

1. **Peau foncée : à préciser avant publication.** Le verdict dit que l’étude de Dooley et al. « a mesuré […] davantage d’erreurs ». Le résumé le dit bien, mais l’article mesure la robustesse au bruit : les images sont dégradées artificiellement, et la détection sur l’image propre sert de vérité (figure 2 et annexe). Un visage manqué sur la photo intacte n’y compte pas comme une erreur. Proposition : « a mesuré, sur d’autres détecteurs et des photos dégradées exprès, davantage d’erreurs… », et de même en anglais et dans `sources`.
2. **Profil de couleur, écart entre langages.** Python recopie le profil ICC d’origine d’une image RGB ; JavaScript convertit en sRGB et n’en garde aucun. C’est la seule métadonnée d’origine qui ressort, et la fiche ne le dit pas.
3. **PNG avec transparence et profil Display P3.** Python jette le profil sans convertir : un rouge sRGB (234, 51, 35) ressort en (215, 68, 48), contre (233, 52, 35) en JavaScript. La docstring n’annonce ce risque que pour le CMJN, et le commentaire « only if they were RGB to begin with » est inexact pour le RGBA.
4. **JPEG légèrement abîmés.** Avec quelques octets parasites entre deux marqueurs, ou des octets altérés au milieu, Python rend une image (en partie grise dans le second cas) et JavaScript refuse le fichier. PNG gris 16 bits avec transparence : traité en Python, refusé en JavaScript.
5. **Rectangle hors cadre.** Si un détecteur rend un rectangle entièrement hors de l’image, `covered` contient un rectangle inversé et une image est rendue sans rien couvrir. Provoqué avec un double, jamais observé avec YuNet.

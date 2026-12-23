# read-a-barcode-from-a-photo — relevé

Seules des images dessinées par le code ont été essayées. Aucune photo réelle.
ZXing-C++ et zxing-wasm : dépendances refusées, rien n'a été installé ni exécuté.

| # | Où | Affirmation | Statut | Test |
|---|---|---|---|---|
| 1 | breaking_point | carrés de 5 lu, de 6 non lu, barres de 3 pixels | démontrée | point de rupture |
| 2 | breaking_point | penché de 30 degrés, lu | démontrée | point de rupture |
| 3 | escalate_when | forte perspective, code petit, reflet : non lu | démontrée | perspective, trop petit, reflet |
| 4 | escalate_when | EAN-8 non lu | démontrée | un EAN-8 n'est pas lu |
| 5 | verdict, docstring | une clé juste n'est pas le bon code | démontrée | une clé juste n'est pas le bon code |
| 6 | docstring | échange de voisins distants de cinq invisible | démontrée | la clé ne voit pas l'échange |
| 7 | N3 | ce qu'un modèle rendrait | non testable : aucun modèle appelé | — |

## Dix entrées ordinaires

Images de synthèse (Pillow), code 2001234567893, barres fines de 3 pixels sauf mention.
Entrées fabriquées pour cette fiche, faute de photos.

| Entrée | Sortie (lignes) |
|---|---|
| droite et nette | 2001234567893 (31) |
| tournée de 7 degrés | 2001234567893 (21) |
| tournée de 90 degrés | 2001234567893 (30) |
| flou gaussien, rayon 1,5 | 2001234567893 (31) |
| flou gaussien, rayon 2 | no line read a code |
| luminosité à 25 % | 2001234567893 (31) |
| luminosité à 15 % | no line read a code |
| perspective 25 % | fewer than three lines agree |
| étiquette (barres 6 px) dans une photo 3000 x 4000 | 2001234567893 (5) |
| étiquette (barres 3 px) dans une photo 3000 x 4000 | fewer than three lines agree |
| deux étiquettes nettes | lines read different codes |

## Essais de conception

- Lancé sur 700 images dégradées au hasard (EAN-13 et EAN-8 mêlés, rotation, flou, bruit,
  tache) avec la version finale : aucun code faux rendu. Script non conservé dans le dépôt ;
  chiffre non publié.
- Sans le contrôle des barres de garde, un UPC-A net était refusé (« lines read different
  codes ») : contrôle remis.
- EAN-8 retiré pour tenir la longueur.

## Latence

Photo 3000 x 4000, machine de rédaction : Python environ 0,8 à 1,6 s selon le contenu,
JavaScript environ 0,2 s. Image de 6000 x 8000 : Python environ 2 s, JavaScript 0,4 s
(mesuré avant la dernière réduction du code). Classe publiée : « ~1 s ».

## Parité

Quatre images identiques : 30, 12, 31, 30 lignes dans les deux langages. La conversion
en gris d'une image en couleur diffère (Pillow contre libvips) ; non mesuré.

## Non testable, et pourquoi

Encodages de texte (NFD, fins de ligne) : l'entrée est binaire. Surface courbe : non affirmé.

## Défauts de production

Aucun connu. Au-delà de la longueur de logique : voir le retour au chef d'orchestre.

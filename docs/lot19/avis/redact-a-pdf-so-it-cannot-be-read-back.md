ACCEPTÉE

Seconde lecture, 22 décembre 2026, limitée au point refusé et à ses effets.

## Revérifié

- Tests de la fiche : verts dans les deux langages.
- Mes deux documents d’origine, rejoués en Python et en JavaScript : le titre en tracés et la signature à la main rendent maintenant `look_at: [1]`. Ils sont aussi dans les tests des deux langages, et la signature dans l’essai, en français et en anglais.
- Le point de rupture et la docstring disent, dans les deux langues, ce qui reste non signalé (une signature en traits droits séparés) et demandent de regarder chaque page. Un test tient cette limite, et le seuil des six points de part et d’autre.
- La remarque sur l’italique est réglée : le verdict dit « en police droite », la docstring aussi parle de l’italique, et un test compare les deux polices.
- Longueur du point de rupture : contrôle vert.

## Nouvelles fausses alertes

Onze PDF, dix exportés par Chrome ou LibreOffice et un fabriqué, mêmes comptes et mêmes pages signalées dans les deux langages.

| Page | Signalée |
|---|---|
| texte seul ; tableau avec filets, trait et soulignement ; fond de couleur et bordures droites ; tableau et liste exportés par LibreOffice | non |
| liste à puces exportée par Chrome ; coin arrondi ; bordure en pointillés ; case cochée et champ | oui, sans nom caché |
| signature en courbe (deux fichiers) ; titre en tracés | oui, à raison |

Une page signalée pour rien coûte un coup d’œil, que la docstring demande de toute façon. Aucun motif de refus.

## Remarques

- De simples puces, dans un PDF fait par Chrome, suffisent à faire signaler la page. Le relevé cite le pictogramme, le coin arrondi et la courbe de graphique, pas la puce, qui est le cas le plus courant.

---

# Ancien avis, 22 décembre 2026 (première lecture) : REFUSÉE

Toutes les personnes sont inventées.

### Motif : un nom dessiné en tracés reste lisible, et le compte rendu ne signale rien

Un nom peut être sur la page sans être ni du texte ni une image : titre ou logo vectorisé, signature tracée à la souris ou au stylet dans un lecteur de PDF. L’extrait ne le voit pas, et `look_at` ne liste que les pages qui « dessinent une image ou ne portent aucun texte ».

| Entrée, terme « Marie Durand » | Obtenu, Python et JavaScript | Attendu |
|---|---|---|
| Page exportée par Chrome : « Marie Durand, notaire » en tracés, puis « Acte signé par Marie Durand le 3 mars 2026 à Lyon. » en texte | `masked: 1`, `missing: []`, `look_at: []` ; « Marie Durand, notaire » se lit en entier sur l’image rendue | page 1 dans `look_at`, ou limite dite en premier |
| « Fait par Marie Durand. Signature : » avec une annotation `/Ink`, un trait dessiné à la main | `masked: 1`, `missing: []`, `look_at: []` ; la signature reste sur l’image | idem |

La fiche laisse croire le contraire :

- le point de rupture dit qu’un nom dans une image, « comme une signature scannée », n’est pas lu « mais la page est signalée » ;
- la docstring enchaîne sur `look_at` : « a name inside a scan or a signature is not text, and nothing here can see it ». Le lecteur en déduit qu’une signature fait signaler la page.

Règles enfreintes : R2 (sortie fausse et silencieuse sur une entrée ordinaire) et danger pour le lecteur, qui envoie le fichier sur la foi d’un compte rendu vide.

**Pour lever le refus :** signaler les pages qui portent des tracés autres que des traits droits et des rectangles, ou dire clairement, dans le point de rupture et la docstring des deux langues, qu’un nom ou une signature en tracés passe sans avertissement et que chaque page se relit à l’œil. Ajouter ces deux documents aux tests des deux langages.

### Exécuté

- `node scripts/test-snippets.mjs` : vert. L’essai, en français et en anglais : conforme à ses libellés.
- Une page exportée par Chrome : titre en italique, gras, petites capitales, capitales, nom coupé sur deux lignes, texte incliné, montant. Huit occurrences sur huit noircies, montant compris, mêmes comptes en Python et en JavaScript ; le rendu, regardé, ne laisse rien dépasser.
- Trente couples de documents dans cinq polices et six tailles, pour chercher une lettre qui dépasse du cache. Aucune ne dépasse sur les rendus regardés.
- Sources ouvertes : LibreOffice, x-ray, PyMuPDF, pypdfium2, le résumé de l’article de Bland, Iyer et Levchenko, et le registre npm pour @hyzyla/pdfium. Elles disent ce que la fiche leur fait dire.
- Français et anglais disent la même chose.

### Remarques

- Le verdict dit que deux documents qui ne diffèrent que par un nom de même largeur « donnent exactement la même image ». C’est vrai en Helvetica et en Times droites, pas en italique : « Marie Durand » et « Marie Duranb », de même chasse en Helvetica-Oblique 24, donnent 189 pixels différents dans les deux langages, parce que le cache suit le bord de la dernière lettre. La docstring dit déjà que la largeur du cache renseigne ; préciser « en police droite » suffirait.
- Je n’ai pas rejoué l’essai de PyMuPDF ni la mesure de mémoire du relevé. La page npm du paquet et celle de PyPI ne se lisent pas sans navigateur.

ACCEPTÉE

## Motifs

**1. N0 rejette un texte alternatif juste, avec une raison fausse (R2, R14).** Dès que le texte est égal au nom du fichier, il est tenu pour un défaut, même s'il nomme correctement l'image. C'est le cas banal d'un mur de logos ou d'une liste de drapeaux. Python et JavaScript font la même erreur.

| Entrée | Sortie obtenue | Sortie attendue |
|---|---|---|
| `<a href="https://airbus.com"><img src="/logos/airbus.svg" alt="Airbus"></a>` | `name the link`, alt `null`, « no text, label or other image names this link or button » | `unchecked`, « Airbus » : ce texte nomme le lien |
| `<a href="/fr"><img src="/img/france.png" alt="France"></a>` | `name the link`, même raison | `unchecked`, « France » |
| `<img src="/paris.jpg" alt="Paris">` | `describe`, « the text is a file name » | `unchecked`, ou une raison qui dit seulement que le texte est égal au nom du fichier |

Témoin : `src="/img/logo-airbus.svg" alt="Airbus"` ressort bien `unchecked`. Ni la fiche ni la docstring n'annoncent ce cas. La raison « no text… names this link » est fausse aussi quand le défaut est un texte présent mais mauvais : elle ne dit pas que l'image porte un alt.

**2. Python et JavaScript divergent sur des attributs en capitales.** Le HTML ne distingue pas la casse des attributs ; les vieilles pages en portent.

Entrée : `<A HREF="/port"><IMG SRC="/port1.jpg" ALT="Le port de Sète" WIDTH="300"></A><IMG SRC="p.gif" WIDTH="1" HEIGHT="1">`
- Python : `unchecked` avec « Le port de Sète », puis `empty` (correct).
- JavaScript : `describe`, src vide, « no alternative text », pour les deux images. Le texte existe, le lien et le pixel ne sont pas vus.
- Attendu : la sortie de Python dans les deux langages.

## Vérifié sans grief

- Tests de la fiche : verts, Python et JavaScript. 26 fragments HTML choisis par moi et 15 pages publiques relues le 23 décembre : aucun écart entre langages sur ces pages.
- N3, 20 réponses simulées : clôture `json` seule, avec \n ou \r\n, décodée ; texte autour, deux blocs, clôture ouverte et contenu nul refusés.
- Verdict N3 sans modèle appelé : dit au lecteur, appuyé sur des études qualifiées de modestes. Le résumé de l'étude ASSETS 2026 a été relu par OpenAlex et Semantic Scholar (ACM répond 403) : 22,5 %, trois experts, six personnes, trente participants, consignes et article donnent les meilleurs résultats. Celui de 2024, l'essai de Buytaert (cinq photos, douze modèles), WebAIM (16,2 %, plus d'une sur quatre), W3C, norme HTML et OpenAI disent ce que la fiche leur fait dire.
- Latence N0 : page Wikipédia de 590 Ko, 48 ms en Python et 44 ms en JavaScript ; 1 000 images, 46 et 17 ms. La classe `~10 ms` est tenable. À 4 000 images : 425 et 87 ms.
- Français et anglais concordent.

## Remarques, sans refus

- Une clôture ```JSON en capitales, ou un accent grave dans le texte, fait échouer les trois appels. Une marque d'ordre des octets devant la réponse est refusée en Python et acceptée en JavaScript.
- `<img>` écrit dans `<textarea>`, `<title>` ou `<template>` : compté en Python, ignoré en JavaScript.
- « P1020304 », nom d'appareil photo, ressort `unchecked`.

## Seconde lecture

ACCEPTÉE

Lu à `df3efb7`. Code d'avant et d'après comparés sur 56 fragments et sur les 15 pages publiques de la première lecture ; aucun écart entre Python et JavaScript.

- Motif 1 levé : « Airbus », « France » et « Paris », seuls ou dans un lien, ressortent `unchecked` avec « the text is also the name of the file and was not compared with the picture ».
- Les mauvais textes restent signalés : `IMG_0412` et `DSC_8053` donnent `describe`, ou `name the link` dans un lien, avec une raison devenue juste. `banner-2`, égal à son fichier, ressort `unchecked` : le texte n'est plus rejeté, mais la raison signale l'égalité, et la docstring donne ce cas (« plage-2 »).
- Motif 2 levé : attributs en capitales ou en casse mêlée, attribut écrit deux fois, lien, bouton et pixel sont lus pareil dans les deux langages.
- Témoins tenus : `logo-airbus.svg`, légende répétée, image cachée, texte de lien, SVG compté. `img` dans `textarea`, `title` ou `template` n'est plus compté.
- Sur les pages publiques, les décisions changées sont justes ou attendues : « W3C » gardé, noms de fichiers du site de la Linux Foundation passés à `unchecked` avec leur raison.
- Docstrings et `doc.fr.yaml` disent la même chose. Tests verts.

Remarque, sans refus : « P2000 », qui peut être une référence de produit, est signalé comme nom automatique ; la docstring dit qu'un signalement est une question.

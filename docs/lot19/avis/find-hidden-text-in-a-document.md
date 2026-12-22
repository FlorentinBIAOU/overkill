ACCEPTÉE

# Seconde lecture, 22 décembre 2026, sur la correction 008262e

Je n’ai revu que les points refusés et leurs effets, pas toute la fiche.

- **Premier motif, levé.** La phrase blanche traversée d’un trait noir est signalée en entier, en Python et en JavaScript. De même avec le trait dessiné avant le texte, trois traits, un papier ligné tous les quatre points, ou un cadre autour.
- **Second motif, levé.** Trait à 1 ; 1,5 ; 2 et 3 points sous la ligne : la phrase est signalée, avec la même réponse dans les deux langages.
- **Ce que la fiche affirme maintenant** est exact : l’angle mort nomme la photo, les hachures et l’autre texte, et N2 n’est plus réservé aux documents illustrés. Le français et l’anglais disent la même chose. Avec le vrai Tesseract, N2 signale la phrase sous le trait et sous la photo, dans les deux langages.
- **Nouvelles fausses alertes, sur documents réels : aucune.** Neuf PDF publics (six articles, un rapport du NIST, deux formulaires fiscaux américains) : mêmes réponses qu’avant la correction, identiques dans les deux langages. Seul l’article 1706.03762 donne ses deux étiquettes blanches, déjà connues.
- **Nouvelles fausses alertes, sur documents fabriqués.** Rien sur huit polices en trois tailles, avec capitales, chiffres, tirets, texte barré, souligné, gris, en-tête blanc sur bleu ; rien sur un texte de quatre points. Une seule trouvée : le mot chinois « 一一 », fait de deux traits horizontaux. Un paragraphe chinois ordinaire ne donne rien.
- Mes cinq exports Word du premier avis donnent les mêmes réponses. « Presque blanc » est désormais chiffré et testé, et « R&D » est rendu pareil dans les deux langages.
- Tests de la fiche verts, essai exécuté en français et en anglais, 75 lignes utiles en Python, soit le plafond. `check-figures` et `check-raisons` sont rouges au moment de ma lecture, pour deux autres fiches seulement.

## Remarques

- Un quadrillage serré (quatorze points) cache encore la phrase, et un trait vertical fait passer le mot qu’il coupe ; les autres mots sortent. La docstring couvre le premier cas (« plus qu’un trait droit »), pas le second : une demi-phrase suffirait.
- En JavaScript, un paragraphe arabe ou thaï exporté par LibreOffice sort des fragments de texte pourtant visibles. L’ancienne version le faisait déjà, la correction n’y est pour rien, et Python ne le fait pas. À écrire dans la docstring JavaScript.

---

# Premier avis, 22 décembre 2026 (refus, levé ci-dessus)

REFUSÉE

## Motif : un simple trait suffit à cacher une phrase blanche, sans aucune photo

Entrée : un PDF d’une page, fait avec `fixtures.py`, une ligne noire ordinaire, puis une phrase blanche traversée par un trait noir d’un demi-point.

```python
pdf(ligne(VISIBLE)
    + ligne("Texte secret que personne ne lit sur cette page.", y=400, avant="1 g")
    + "q 0.5 w 40 403 m 550 403 l S Q ")
```

Sortie obtenue, en Python et en JavaScript : `checked: true`, `findings: []`.
Sortie attendue : la phrase signalée, ou cette limite écrite. J’ai regardé la page dessinée : on n’y voit qu’un trait, la phrase est illisible.

Ce que la fiche affirme et que cette entrée dément :

- verdict : « Le blanc, le presque blanc […] sortent tous de la même mesure », et « Le prix est un angle mort, le texte sous une photo » ;
- docstring, « Not seen » : photo, autre texte, mots d’une image. Un trait n’y est pas ;
- le conseil de garder N2 « pour les documents illustrés » : ce document n’a aucune illustration, et l’auteur du fichier est justement celui qui veut tromper.

N2, avec le vrai Tesseract, signale la phrase dans les deux langages.

## Second écart : les deux langages ne répondent pas pareil

Même phrase blanche, trait placé sous la ligne de base :

| Trait, en points sous la ligne de base | Python | JavaScript |
|---|---|---|
| 1 ; 1,5 ; 2 | `findings: []` | phrase signalée |
| 3 | phrase signalée | phrase signalée |

Attendu : la même réponse, ou l’écart écrit. La docstring JavaScript n’annonce que l’écart du texte hors page. La boîte de Python descend sous la ligne de base, celle de JavaScript s’y arrête.

## Exécuté

- `node scripts/test-snippets.mjs <id>` : vert. `check-figures`, `check-longueur-rupture`, `check-raisons`, `check-marquages`, `check-adaptateur`, `check-egress`, `check-chiffres-tenus` : verts. Zone d’essai exécutée en français et en anglais.
- Vingt-huit fichiers à moi dans les deux langages : blanc, gris, jaunes, petits corps, page tournée, hors page, mode invisible, aplat blanc, bandeau bleu, DOCX, fichier vide.
- Cinq DOCX à moi exportés par LibreOffice, dont un tableau bordé et des paragraphes avec filet dessous : la phrase blanche est signalée partout, dans les deux langages.
- Deux articles réels (USENIX 2025, arXiv 2310.11763) : rien de signalé, dans les deux langages.
- N2 avec le vrai Tesseract, appelé par un petit moteur à moi : les deux phrases du point de rupture se comportent comme annoncé, en Python et en JavaScript.
- Sources ouvertes : les citations y sont.

## Remarques

- Un gris à 0,90 ou un jaune pâle (1 1 0,88) passent ; un gris à 0,92 est signalé. Le lecteur gagnerait à savoir où s’arrête « presque blanc ».
- DOCX, texte masqué « R&D » : Python rend `R&D`, JavaScript laisse `R&amp;D`.

ACCEPTÉE

# Seconde lecture, 23 décembre 2026, sur la correction 615ad23

ACCEPTÉE. Je n’ai revu que les points refusés et leurs effets. Ni isbot, ni crawler-user-agents n’ont été exécutés.

- **Motif 1, levé.** Le lecteur aux fichiers en cache et l’application okhttp sont toujours retirés dès cinq pages, mais c’est annoncé dans le point de rupture (le lecteur), le verdict et la docstring, avec un test pour chacun et un cas dans l’essai. Avec la page d’origine, le même lecteur est compté.
- **Motif 2, levé.** Page, style, police, manifeste, vidéo et `.map` : 1 page. Un `.json`, un `.xml` ou un `.tiff` compte encore comme une page : la docstring dit que seule la fin du chemin décide, et `files` se règle.
- **Motif 3, levé.** Un `.js` en 404 ou en 301 ne vaut plus un fichier chargé : les vingt pages du script sont retirées.
- **Motif 4, levé.** La taille de référence est dans le verdict et la docstring. Chaque nom n’est jugé qu’une fois. En Python : 1,0 à 1,2 s pour cent mille lignes avec la liste par défaut ; 1,2 s avec 600 motifs inventés et vingt noms, contre 74 s avant ; 8,0 s avec cinq mille noms ; 11,6 s pour un million de lignes. La docstring dit que le temps croît ainsi.
- **Motif 5, levé.** L’essai dit combien de lignes n’ont pas été lues et combien sont illisibles, dans les deux langues.
- **Motif 6, levé.** N3 est dit « non essayé », et sa raison ne suppose plus rien d’un modèle.
- **Phrases nouvelles.** Les citations de Google (Google-InspectionTool) et de Helmet (« It defaults to no-referrer ») sont exactes. Le français et l’anglais concordent.
- Quatorze journaux à moi : sorties identiques en Python et en JavaScript, dont un avec des fins de ligne Windows. Tests de la fiche verts. `check-figures` n’est rouge que pour une autre fiche ; `check-longueur-rupture`, `check-raisons`, `check-chiffres-tenus`, `check-marquages` et `check-egress` sont verts.

## Remarque

- « Dès la première page : ce même lecteur, s’il a aussi ouvert robots.txt » ne parle que du site qui n’envoie pas la page d’origine. Un lecteur aux fichiers en cache est retiré aussi quand elle est envoyée. La règle, énoncée juste plus haut, est exacte.

---

# Premier avis, 22 décembre 2026 (refus, levé ci-dessus)

REFUSÉE

Le code tourne pareil dans les deux langages, et les sources disent ce qu’on leur fait dire. Le refus porte sur des comptes faux qui sortent sans avertissement, sur la latence et sur l’essai. Ni isbot, ni crawler-user-agents, ni GoAccess n’ont été exécutés pour cet avis.

Dans les motifs 1 à 3, chaque journal contient aussi une visiteuse ordinaire (une page, une feuille de style). Sa page n’est pas comptée dans les chiffres donnés.

## Motif 1 : des lecteurs réels sont retirés, et la page ne le dit pas

| Entrée | Obtenu | Attendu |
|---|---|---|
| Chrome, six articles, fichiers déjà en cache, aucun référent | 6 pages retirées, « several pages, no static file, no referrer » | comptées, ou la limite annoncée |
| `okhttp/4.12.0`, six appels à `/api/…` | 6 pages retirées, même raison | comptées, ou la limite annoncée |

- Le premier cas est courant. Un site qui envoie `Referrer-Policy: no-referrer` n’a de référent sur aucune page : c’est le réglage par défaut de Helmet pour Express (https://github.com/helmetjs/helmet). Un lecteur revenu avec ses fichiers en cache y ressemble à un script.
- Le test « une visite revenue avec son cache reste comptée » ne passe que parce qu’il fournit un référent.
- La docstring écarte okhttp de la liste parce que de vraies applications l’emploient. La règle de conduite les retire quand même dès cinq appels ; le test n’en essaie qu’un.
- La page n’annonce que des robots oubliés, jamais une personne retirée.

Attendu : le dire dans un champ affiché, avec un test par cas.

## Motif 2 : des fichiers statiques sont comptés comme des pages vues

Entrée : une personne ouvre `/`, son navigateur charge `/a.css`, `/fonts/inter.ttf`, `/site.webmanifest`, `/video/accueil.mp4` et `/a.js.map`.

Obtenu : 5 pages vues. Attendu : 1.

La docstring dit qu’« une adresse qui n’est pas un fichier statique compte comme une page ». Une police, une vidéo et un manifeste sont des fichiers statiques ; la liste s’arrête à treize extensions sans le dire. C’est le chiffre même que la fiche promet de rendre juste. Compléter la liste, la rendre réglable ou l’annoncer.

## Motif 3 : un fichier refusé vaut un fichier chargé

Entrée : un script au nom de Chrome demande `/wp-includes/x.js`, reçoit 404, puis lit vingt articles sans référent.

Obtenu : 20 pages comptées, « nothing marks it as a robot ». Attendu : retirées, comme sans cette ligne.

La docstring et le point de rupture parlent de fichiers **chargés**. Le code ne regarde pas le code de réponse. Un 404 suffit aussi à mettre `files_logged` à vrai.

## Motif 4 : « ~1 s » ne vaut que pour cent mille lignes, et rien d’affiché ne le dit

Mesures sur cette machine, lignes d’environ 190 caractères :

| Journal | Python | JavaScript |
|---|---|---|
| 100 000 lignes, 250 visiteurs | 0,4 s | 0,1 s |
| 100 000 lignes, 100 000 visiteurs | 1,6 s | 0,2 s |
| 1 000 000 lignes, 250 visiteurs | 10,6 s | 0,8 s |
| 1 000 000 lignes, 1 000 000 visiteurs | 35,7 s | 2,0 s |
| 100 000 lignes, 100 000 visiteurs, 600 motifs à moi | 74 s | 3,5 s |

- La taille de référence n’est que dans le relevé.
- La dernière ligne compte le plus : le verdict conseille une liste entretenue sur un site public. Le code essaie chaque motif sur chaque visiteur, même quand le nom revient. Mes 600 motifs sont inventés ; la documentation de crawler-user-agents montre un indice 237, donc au moins 238 motifs.

Attendu : dire la taille et l’effet d’une longue liste dans la docstring ou un champ affiché, ou juger chaque nom une seule fois.

## Motif 5 : l’essai coupe et écarte des lignes sans le dire

| Collé dans l’essai | Affiché | Attendu |
|---|---|---|
| 1 000 lignes valides, 1 000 pages | « 105 page(s) comptée(s), 0 retirée(s) » | dire que la suite n’a pas été lue |
| 1 ligne valide et 5 au format « common » | « 1 page(s) comptée(s) » | dire que 5 lignes sont illisibles |

L’essai coupe à 20 000 caractères et n’affiche jamais `unreadable`, que le code rend pourtant.

## Motif 6 : la raison donnée pour N3 est une affirmation sans appui, en français et en anglais

« Des lignes où il ne verrait rien de plus que la règle » : aucun modèle n’a été essayé, et le relevé ne liste pas cette phrase. La liste par défaut laisse passer des robots qui se nomment, comme `ChatGPT-User/1.0` ou `Python-urllib/3.12` : rien ne permet de dire qu’un modèle ne les verrait pas. La sortie des adresses de visiteurs suffit comme raison.

## Ce qui tient

- N0 est un verdict raisonnable, une fois ces limites dites. La page annonce que la liste est courte et que les outils cités n’ont pas été exécutés.
- Sources : l’option `--ignore-crawlers` et la phrase de COUNTER-Robots sont exactes ; licences MIT et Unlicense, publications de décembre 2026 confirmées pour crawler-user-agents et isbot. La documentation confirme que chaque `pattern` est une expression régulière.
- Fins de ligne Windows : même résultat, dans l’extrait et dans l’essai.
- Le français et l’anglais concordent.

## Exécuté

- `test-snippets` : vert. `check-longueur-rupture`, `check-raisons`, `check-chiffres-tenus`, `check-marquages`, `check-egress` : verts. `check-figures` est rouge pour deux autres fiches seulement.
- Huit journaux à moi, dont trente noms de robots, IPv6, lignes 408 et guillemets échappés : sorties identiques en Python et en JavaScript.
- Les trois cas de l’essai, dans les deux langues, avec et sans fins de ligne Windows.

## Remarques, sans effet sur l’avis

- Seize de mes trente noms de robots restent comptés, dont `Mediapartners-Google`, `GoogleOther`, `ChatGPT-User`, `Python-urllib` et `StatusCake`. C’est ce qui casse en premier sur un vrai journal : il aurait sa place dans le point de rupture, et « Non vu » l’omet.
- La règle robots.txt s’applique même quand le journal n’a aucun fichier statique : une personne venue d’un autre site qui ouvre aussi robots.txt est alors retirée.
- « Cette règle est plus faible » avec un CDN : elle peut aussi retirer davantage de personnes, puisque leurs fichiers n’apparaissent plus.
- Les « 200 pages » du point de rupture ne sont testées que pour la feuille de style ; les deux autres cas le sont avec 50 et 160 pages.
- Les deux paragraphes sous l’en-tête du `.mdx` ne s’affichent pas. L’essentiel du premier est dans la docstring ; le renvoi vers le relevé d’un catalogue entier n’est dit nulle part ailleurs.
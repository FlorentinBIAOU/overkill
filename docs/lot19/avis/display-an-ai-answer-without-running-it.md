ACCEPTÉE

Acceptée en seconde lecture, 22 décembre 2026 (voir la fin). Ce qui suit est la première lecture, qui refusait.

# display-an-ai-answer-without-running-it — relecture E

Suites Python et JavaScript de la fiche relancées : vertes. Contrôles du dépôt relancés : aucune
erreur sur cette fiche. Scripts de relecture hors dépôt.
Vingt fragments HTML et cinq réponses Markdown rendues par remark-gfm (déjà dans `node_modules`,
réglages d'origine, HTML brut désactivé), dans les deux langages. Toutes les sources ouvertes :
citations, versions et licences exactes.

## Motif : un nombre affiché change de valeur, sans que rien ne le dise

`sup` et `sub` ne sont pas dans la liste des balises : leur texte se colle à ce qui précède.

| Entrée | Sortie, Python et JavaScript | Attendu |
|---|---|---|
| Markdown `atteint 2024[^1] unités`, note de bas de page rendue par remark-gfm | `atteint 2024<a rel="noopener noreferrer">1</a> unités` : le lecteur lit « **20241** » | l'appel de note reste en exposant |
| `Environ 10<sup>6</sup> lignes.` | `Environ 106 lignes.` | `10<sup>6</sup>` |

Le premier cas ne demande aucune extension particulière : remark-gfm produit les notes par défaut.
Dans le second, `removed_addresses` est vide et `skipped` vaut `null`. Le verdict chiffre le prix de
la liste fermée à trois choses, « images, liens vers d'autres hôtes, alignement des tableaux » ; un
nombre altéré n'y est pas, et la docstring parle de balises retirées, pas de texte qui change de sens.
C'est une sortie fausse et silencieuse (règle R2), réparable en ajoutant `sup` et `sub`, qui ne
chargent ni n'exécutent rien (règle R5).

## Même famille, à traiter en même temps

- Une formule en MathML disparaît entière, texte compris, dans les deux langages :
  `La formule est <math>…E=mc²…</math>, avec c la vitesse.` rend `La formule est , avec c la vitesse.`
  Cela suppose une extension de rendu mathématique. À dire, au moins, dans la docstring.
- Liste de tâches rendue par remark-gfm : « fait » et « à faire » deviennent identiques. La docstring
  l'annonce, mais le relevé montre `[ ]` et `[x]` conservés, ce qui ne vaut que pour un rendu sans
  cette extension.

## Remarques

- Écart entre langages : `<video>pas de vidéo</video><audio>son</audio>`, `<title>` et `<noscript>`
  gardent leur texte en Python et le perdent en JavaScript. Sans danger.
- Un hôte accentué inscrit tel quel (`météo.example`) ne correspond jamais, même sous sa forme
  `xn--` ; le lien est retiré et listé. À dire près de `allowed_hosts`.
- La docstring JavaScript a une ligne coupée au milieu (« those lose / their link »).
- Aucun contournement trouvé : rien d'actif ni aucune adresse non autorisée n'est sorti de mes essais.
  Point de rupture, témoin et réglages d'origine des deux bibliothèques : reproduits.
- Français et anglais disent la même chose.

## Seconde lecture

ACCEPTÉE

Lecture limitée au motif de refus et à ses effets, sur la version 2d3eb70. Suites relancées : vertes.
Entrées de la première lecture rejouées, plus dix-huit fragments voisins, dans les deux langages.

- `2024[^1]` rendu par remark-gfm garde son appel en exposant ; `10<sup>6</sup>`, `10<sup>-3</sup>` et
  `CO<sub>2</sub>` sortent inchangés. Motif levé.
- Liste de tâches : « fait » et « à faire » restent distincts, cases verrouillées.
- Formule en MathML : disparaît toujours, mais la docstring le dit dans les deux langues, avec le
  remède, et le verdict cite les formules dans le prix. Même chose pour l'hôte accentué.
- Balises ajoutées, essayées avec des attributs hostiles (`input type="image"` avec `src` et
  `formaction`, `details ontoggle`, `q cite`, `div style`, `td background`) : aucune adresse et rien
  d'actif ne sort. Sorties identiques en Python et en JavaScript sur ces dix-huit fragments.

Remarque : `<title>`, `<noscript>`, `<video>` et `<audio>` gardent encore leur texte en Python et le
perdent en JavaScript. La docstring annonce les deux issues ; sans danger.

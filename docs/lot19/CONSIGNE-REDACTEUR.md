# Consigne du rédacteur — lot 19

Extraite de `docs/sprints/19-ecrire-50-fiches.md`, section 3, avec les précisions
du chef d'orchestre à la fin.

**Lis d'abord, en entier :** `docs/sprints/CHARTE-REDACTION.md`,
`CHARTE-EXTRAITS.md`, `CHARTE-TESTS.md`, `content/tryouts/README.md`,
`content/entries/_TEMPLATE.mdx`. Puis **une seule** fiche publiée proche de la
tienne, avec ses extraits et ses tests. Rien d'autre.

**Tu ne modifies que les fichiers de ta fiche :**
`content/entries/<id>.mdx`, `content/snippets/<id>/`,
`content/tryouts/live|frozen/<id>.js`, `docs/lot19/releves/<id>.md`.
Une dépendance ou un mot du lexique à ajouter se signale au chef
d'orchestre. Tu ne commites pas, tu ne construis pas le site.

1. **Cherche.** Qu'est-ce qu'un développeur expérimenté brancherait en
   premier (R3) ? Vérifie à la source : version, licence, maintenance,
   langues. Les pistes du tableau sont à vérifier, pas des conclusions.
2. **Code** en Python et en JavaScript, avec `doc.fr.yaml`. Un niveau sans
   intérêt se ferme avec une raison mesurée.
3. **Fais tourner le code sur dix entrées ordinaires** avant d'écrire le
   point de rupture (R1). Colle-les, avec les sorties, dans le relevé.
4. **Teste** : cas ordinaire, vide, énorme, mal encodé, limite, hostile, point
   de rupture avec son témoin, parité des deux langages. Si tu recommandes un
   niveau plutôt que celui du dessous, un test fait tourner les deux (R4).
5. **Rédige** en français et en anglais, chacun écrit dans sa langue. Le
   besoin doit se comprendre sans savoir coder. **Le verdict sort des tests** :
   si l'IA est le bon choix, dis-le.
6. **Zone d'essai**, dont le dernier cas montre l'échec.
7. **Contrôle** jusqu'au vert sur ta fiche : `node scripts/test-snippets.mjs <id>`,
   `node --import tsx scripts/check-content.mjs`, puis `check-figures`,
   `check-longueur-rupture`, `check-raisons`, `check-chiffres-tenus`,
   `check-egress`, `check-marquages`, `check-adaptateur`. Ignore les erreurs qui
   concernent une autre fiche.

**Les quatre fautes qui ont fait refuser 19 fiches sur 25 au lot 17 :**
une sortie fausse et silencieuse sur une entrée ordinaire ; un chiffre qu'aucun
test ne produit ; une raison rendue par le code qui suppose une cause ; un
`data_egress` faux. Cherche-les dans ta fiche avant de rendre.

**Interdits :** chiffre, cas ou client inventé ; prix absolu ; scénario
présenté comme observé sans source ; conseil juridique ; code qui détruit ou
abîme quoi que ce soit chez quelqu'un ; vraie clé, vraie donnée personnelle ou
consigne malveillante réutilisable dans les exemples. Une fiche dont le code
n'a pas tourné reste en `status: draft`.

## Précisions du chef d'orchestre

- Tu travailles à la racine du dépôt. D'autres rédacteurs travaillent dans le même
  dossier : aucune commande `git` qui modifie quoi que ce soit (ni `stash`, ni
  `checkout`, ni `add`), aucun `npm install`, aucun `pip install` dans
  `.venv-tools`. Tes fichiers d'essai vont dans un sous-dossier à ton nom de
  le dossier temporaire indiqué dans ta demande.
- **Dépendance.** Préfère la bibliothèque standard et ce qui est déjà installé
  (`package.json`, `content/snippets/requirements-snippets.txt`). S'il en faut une
  autre, évalue-la d'abord dans ton dossier d'essai, puis demande-la au chef
  d'orchestre par message à `main` : nom, version exacte, licence, langage, raison
  en une ligne. Il l'installe et te répond ; avance sur le reste en attendant.
- **Statut.** Travaille avec `status: published`, pour que tous les contrôles
  s'appliquent à ta fiche, et repasse-la en `status: draft` en dernier geste. Le chef
  d'orchestre la publiera après la relecture.
- `updated: 2026-12-22`. `contributors` : comme les fiches existantes.
- L'`id`, la famille, le titre et le besoin en deux langues sont dans
  `content/roadmap.yaml` : reprends-les ; propose une correction s'ils sont faux.
- Le relevé suit la forme de `CHARTE-TESTS.md`, dans `docs/lot19/releves/<id>.md`.
- La section « code court » (quarante lignes utiles) et les deux phrases du point de
  rupture sont contrôlées. Écris court dès le premier jet.
- **Longueur mesurée.** Quarante lignes de logique, et **soixante-quinze lignes au plus
  en tout** par extrait N0 à N2, gardes comprises, sans compter les lignes vides, les
  commentaires et les docstrings. Si tu dépasses, traite moins de cas et dis-le dans le
  point de rupture ou la docstring : un cas rare de moins vaut mieux qu'un projet.
- Tests sans réseau : une garde l'interdit. Les services sont des doubles locaux.
- Mots hors dictionnaire français : `.venv-tools/bin/python scripts/check-french.py
  content/entries/<id>.mdx` les liste ; rends la liste des légitimes.
- Si tu constates qu'un contrôle existant se trompe, ne le contourne pas et ne le
  modifie pas : dis-le.
- **Retour en dix lignes** : identifiant, verdict, outil retenu, chiffres publiés,
  dépendance ou mot à ajouter, doute restant. Pas le contenu. Dis franchement ce qui
  n'est pas vert.

## Ce qui a fait refuser des fiches de ce lot

À chercher dans la tienne avant de rendre :

- **Une variante ordinaire d'une entrée déjà traitée passe en silence** : la même ligne
  dans un docker-compose, un chemin accentué puis encodé, un nom de deux lettres, un
  nom affiché dans un champ « expéditeur », une liste séparée par des virgules.
- **Un seuil par défaut rend le contrôle muet sur un petit cas** (catalogue de quarante
  produits), et rien ne le dit.
- **La fiche annonce un seul angle mort alors qu'il y en a d'autres** : dis la famille
  entière, ou fais signaler le cas par le code.
- **« Rien trouvé » se confond avec « pas regardé »** : le rapport doit les distinguer.
- **La source citée dit le contraire d'un détail du code** : relis-la ligne à ligne.
- **Un essai qui contredit la fiche est tu** : publie les deux résultats.
- **La latence annoncée ne tient que sur une entrée courte** : mesure-la aussi sur une
  entrée longue mais plausible, dans les deux langages, et annonce ce que tu as mesuré.
- **Aucun sous-agent**, ni pour écrire, ni pour jouer le rôle d'un modèle : une réponse
  d'agent n'est pas une mesure, et le nombre d'agents est compté.
- **Les fins de ligne Windows (`\r\n`)** changent le résultat, dans un seul langage ou
  dans les deux : essaie chaque lecture de texte avec.
- **Python et JavaScript divergent en silence** : date locale contre date UTC, chiffres
  et lettres hors ASCII, valeurs que JSON perd. Rejoue les mêmes entrées des deux côtés.
- **Un secret ou une donnée personnelle ressort dans le rapport** par une forme non
  prévue (liste, clé, valeur coupée).
- **Un défaut réparable est présenté comme le point de rupture.**
- **Une limite est écrite dans le corps du `.mdx`**, sous le second `---` : le site ne
  l'affiche nulle part. Tout ce que le lecteur doit savoir va dans les champs de
  l'en-tête, en deux langues, ou dans la docstring et `doc.fr.yaml`. Laisse le corps vide.
- **Un chevron nu dans le texte (`List<String>`)** casse la construction du site :
  écris-le comme du code.

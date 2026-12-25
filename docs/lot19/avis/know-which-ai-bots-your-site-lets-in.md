ACCEPTÉE

Seconde lecture, 22 décembre 2026, limitée aux points refusés et à leurs effets.

## Revérifié

- Tests de la fiche : verts dans les deux langages.
- Motif 1 : Perplexity-User rend maintenant `may_ignore: true`, dans l’extrait et dans l’essai. La phrase de Perplexity est dans `sources`, le point de rupture et la docstring, en français et en anglais, et la citation est exacte. Le test attend les quatre noms.
- Motif 2 : `GPTBot, ClaudeBot`, `*bot` et `123` sont rendus dans `ignored`, avec la raison « User-agent name missing or not read in full », citée dans les tests. `GPTBot/1.0` n’est pas signalé. L’essai affiche le numéro des lignes non lues en entier.
- Les deux remarques sont réglées : le groupe réduit à `Crawl-delay` est dit et testé, la ligne trop longue est coupée.
- Longueur du point de rupture : contrôle vert.

## Nouvelles alertes sur de vrais fichiers

Douze sites interrogés, quatre ont rendu une page web au lieu du fichier. Rapports entiers identiques en Python et en JavaScript.

| Fichier | Lignes | Lignes dans `ignored` |
|---|---|---|
| github.com, bbc.co.uk, cdiscount.com, service-public.fr | 917, 218, 294, 16 | 0 |
| nytimes.com | 388 | 6 |
| en.wikipedia.org | 718 | 7 |
| amazon.fr | 399 | 13 |
| lemonde.fr | 1168 | 20, le plafond |

Les lignes regardées portent toutes un nom avec un chiffre, un point, une espace ou un « * » final (`MJ12bot`, `AI2Bot`, `Offline Explorer`). Elles ne sont en effet pas lues en entier : l’alerte dit vrai, et ne change la réponse d’aucun robot de la table. Aucun motif de refus.

## Remarques

- Sur une longue liste de vieux robots, ces lignes remplissent les vingt places. Essai : vingt-cinq noms avec une espace, puis `User-agent: GPTBot, ClaudeBot` ; cette dernière ligne n’est plus rendue. Le plafond est annoncé, mais rendre le nombre total, ou garder d’abord les lignes qui citent un robot de la table, éviterait de perdre la seule utile.
- La docstring pourrait dire qu’un nom contenant un chiffre est signalé ; seul le relevé le dit.

---

# Ancien avis, 22 décembre 2026 (première lecture) : REFUSÉE

Sorties identiques en Python et en JavaScript.

### Motif 1 : Perplexity-User est annoncé fermé sans réserve, contre ce qu’écrit Perplexity

La docstring dit que `may_ignore` « marks the user-triggered bots whose vendor writes that the rules may not apply ». La page de Perplexity citée dans `sources`, ouverte ce jour, écrit à propos de Perplexity-User : « Since a user requested the fetch, this fetcher generally ignores robots.txt rules. »

| Entrée | Robot | Obtenu | Attendu |
|---|---|---|---|
| `User-agent: *` puis `Disallow: /`, page `/` | Perplexity-User | `allowed: false`, `may_ignore: false` | `may_ignore: true` |
| la même (témoin) | ChatGPT-User | `allowed: false`, `may_ignore: true` | `may_ignore: true` |

C’est l’éditeur le plus net des quatre, et le seul que la table oublie. Le lecteur croit sa page fermée à ce robot. Le test `test_les_reserves_sont_celles_que_les_editeurs_ecrivent` fixe l’erreur : il attend trois noms, il en faut quatre. La ligne Perplexity de `sources` ne dit rien de cette phrase, dans une fiche dont c’est le point de rupture.

### Motif 2 : des lignes mal lues ne sont pas rendues

La docstring dit « Lines it did not read are listed », et le verdict compte cette liste parmi ce que l’extrait apporte.

| Entrée | Obtenu | Attendu |
|---|---|---|
| `User-agent: GPTBot, ClaudeBot` puis `Disallow: /` | GPTBot fermé, ClaudeBot ouvert, `ignored: []` | ligne 1 dans `ignored` |
| `User-agent: *bot` puis `Disallow: /` | tous les robots ouverts, `ignored: []` | ligne 1 dans `ignored` |
| `User-agent: 123` (déjà dans les tests, ligne 6) | absente de `ignored` | ligne 6 dans `ignored` |

Décider que ClaudeBot reste ouvert est défendable au regard de la RFC 9309. Ne pas le signaler ne l’est pas : deux noms sur une ligne est une erreur courante, et l’auteur du fichier croit avoir fermé les deux (R2).

**Pour lever le refus :** ajouter Perplexity-User à `MAY_IGNORE`, à la source et aux tests ; rendre dans `ignored` toute ligne `User-agent` dont la valeur n’est pas lue en entier (un suffixe de version comme `GPTBot/1.0` peut rester accepté), ou dire la limite. Dans les deux langages et les deux langues.

### Exécuté

- `node scripts/test-snippets.mjs` : vert. L’essai, en français et en anglais : conforme à ses libellés.
- Quatorze fichiers à moi : WordPress, jokers, `$` final, accents encodés, `%2F`, groupes partagés, Google-Extended à côté de Googlebot, règles avant tout groupe, directives inconnues. Rapports entiers identiques en Python et en JavaScript, et conformes à la RFC 9309.
- `urllib.robotparser` de Python 3.13.3 et Protego sur « tout fermer sauf /blog/ » : le premier se trompe, le second non, comme le dit le verdict. Le fichier de CPython change bien entre 3.13.13 et 3.13.14, et entre 3.14.4 et 3.14.5.
- Sources ouvertes : RFC 9309, OpenAI, Anthropic, Perplexity, Google, Apple, Meta, Amazon, Mistral, Common Crawl, CPython, PyPI et registre npm. Hors Perplexity, elles disent ce que la fiche leur fait dire. Les réserves de ChatGPT-User, meta-externalfetcher et Amzn-User sont exactes.
- Français et anglais disent la même chose.

### Remarques

- Un groupe qui ne contient que `Crawl-delay`, suivi d’un autre `User-agent`, est fusionné avec le suivant : `User-agent: GPTBot`, `Crawl-delay: 10`, puis `User-agent: *`, `Disallow: /admin` ferme /admin à GPTBot. La lecture se défend, mais elle surprend ; une phrase aiderait.
- Une ligne de la docstring est restée longue, dans les deux langages et dans la traduction (« file, while Google ignores… »).

## Relecture de l'accélération, 25 décembre 2026

ACCEPTÉE. Relu : le commit 4450fed seulement, ancienne version contre nouvelle.

- Ancien contre nouveau, dans les deux langages : 20 000 fichiers à graine fixe (vides, groupes répétés ou vides, Applebot avec et sans Googlebot, noms illisibles, accents, \r\n, marque d'ordre, chemins qui n'en sont pas, liste de chemins vide, table de robots de l'appelant avec « * », nom vide et doublon de casse). Rapports identiques.
- Python contre JavaScript : aucun écart.
- Partage : chaque robot reçoit ses propres pages, aucun objet commun dans les 20 000 rapports. La mémoire naît et meurt dans l'appel.
- Gain : 20 000 règles, 0,44 puis 0,04 s en Python, 0,11 puis 0,02 s en JavaScript ; suites, 7,4 puis 0,6 s et 1,1 puis 0,2 s.
- Tests non modifiés : 26 en Python, 25 en JavaScript.
- Longueur : 75 lignes utiles dans les deux langages (`n0.js` en comptait 76).
- `node scripts/test-snippets.mjs` sur la fiche : vert. `check-raisons`, `check-chiffres-tenus`, `check-longueur-rupture` : verts.

REFUSÉE

Première lecture, 22 décembre 2026. Sorties identiques en Python et en JavaScript.

## Motif 1 : Perplexity-User est annoncé fermé sans réserve, contre ce qu’écrit Perplexity

La docstring dit que `may_ignore` « marks the user-triggered bots whose vendor writes that the rules may not apply ». La page de Perplexity citée dans `sources`, ouverte ce jour, écrit à propos de Perplexity-User : « Since a user requested the fetch, this fetcher generally ignores robots.txt rules. »

| Entrée | Robot | Obtenu | Attendu |
|---|---|---|---|
| `User-agent: *` puis `Disallow: /`, page `/` | Perplexity-User | `allowed: false`, `may_ignore: false` | `may_ignore: true` |
| la même (témoin) | ChatGPT-User | `allowed: false`, `may_ignore: true` | `may_ignore: true` |

C’est l’éditeur le plus net des quatre, et le seul que la table oublie. Le lecteur croit sa page fermée à ce robot. Le test `test_les_reserves_sont_celles_que_les_editeurs_ecrivent` fixe l’erreur : il attend trois noms, il en faut quatre. La ligne Perplexity de `sources` ne dit rien de cette phrase, dans une fiche dont c’est le point de rupture.

## Motif 2 : des lignes mal lues ne sont pas rendues

La docstring dit « Lines it did not read are listed », et le verdict compte cette liste parmi ce que l’extrait apporte.

| Entrée | Obtenu | Attendu |
|---|---|---|
| `User-agent: GPTBot, ClaudeBot` puis `Disallow: /` | GPTBot fermé, ClaudeBot ouvert, `ignored: []` | ligne 1 dans `ignored` |
| `User-agent: *bot` puis `Disallow: /` | tous les robots ouverts, `ignored: []` | ligne 1 dans `ignored` |
| `User-agent: 123` (déjà dans les tests, ligne 6) | absente de `ignored` | ligne 6 dans `ignored` |

Décider que ClaudeBot reste ouvert est défendable au regard de la RFC 9309. Ne pas le signaler ne l’est pas : deux noms sur une ligne est une erreur courante, et l’auteur du fichier croit avoir fermé les deux (R2).

**Pour lever le refus :** ajouter Perplexity-User à `MAY_IGNORE`, à la source et aux tests ; rendre dans `ignored` toute ligne `User-agent` dont la valeur n’est pas lue en entier (un suffixe de version comme `GPTBot/1.0` peut rester accepté), ou dire la limite. Dans les deux langages et les deux langues.

## Exécuté

- `node scripts/test-snippets.mjs` : vert. L’essai, en français et en anglais : conforme à ses libellés.
- Quatorze fichiers à moi : WordPress, jokers, `$` final, accents encodés, `%2F`, groupes partagés, Google-Extended à côté de Googlebot, règles avant tout groupe, directives inconnues. Rapports entiers identiques en Python et en JavaScript, et conformes à la RFC 9309.
- `urllib.robotparser` de Python 3.13.3 et Protego sur « tout fermer sauf /blog/ » : le premier se trompe, le second non, comme le dit le verdict. Le fichier de CPython change bien entre 3.13.13 et 3.13.14, et entre 3.14.4 et 3.14.5.
- Sources ouvertes : RFC 9309, OpenAI, Anthropic, Perplexity, Google, Apple, Meta, Amazon, Mistral, Common Crawl, CPython, PyPI et registre npm. Hors Perplexity, elles disent ce que la fiche leur fait dire. Les réserves de ChatGPT-User, meta-externalfetcher et Amzn-User sont exactes.
- Français et anglais disent la même chose.

## Remarques

- Un groupe qui ne contient que `Crawl-delay`, suivi d’un autre `User-agent`, est fusionné avec le suivant : `User-agent: GPTBot`, `Crawl-delay: 10`, puis `User-agent: *`, `Disallow: /admin` ferme /admin à GPTBot. La lecture se défend, mais elle surprend ; une phrase aiderait.
- Une ligne de la docstring est restée longue, dans les deux langages et dans la traduction (« file, while Google ignores… »).

ACCEPTÉE

Seconde lecture, 22 décembre 2026, limitée aux points refusés et à leurs effets.

## Revérifié

- Tests de la fiche : verts dans les deux langages.
- Les deux cas refusés rendent maintenant 198.51.100.7 au rapport : règle et leurre encodés, règle encodée et leurre en clair. Le troisième cas et le témoin sont inchangés.
- Dix-neuf combinaisons de règle, de leurre et de ligne de journal, identiques en Python et en JavaScript : « é » écrit `\xC3\xA9` par nginx, minuscules `%c3%a9`, espace `%20`, apostrophe, « + », japonais, joker et `$` final.
- Pas de nouvelle fausse alerte : `/archives-priv%C3%A8es/` (« è ») n’est pas rapporté, et une règle qui ne couvre pas le leurre fait toujours lever. `%2F` et « / » restent distincts, comme la RFC 9309 le demande pour un caractère réservé.
- La source nginx ajoutée, ouverte : elle dit bien que les octets au-dessus de 126 sont écrits `\xXX`.
- La remarque sur `agent` est réglée : `null` en JavaScript, `None` en Python.
- La docstring le dit dans les deux langues, et les tests des deux langages portent ces cas.

## Remarques

- Un leurre contenant « $ » (`/a$b/`) n’est pas reconnu quand le journal porte `/a%24b/`. Cas rare, sans conséquence pour l’adresse proposée par la fiche.

---

# Ancien avis, 22 décembre 2026 (première lecture) : REFUSÉE

### Motif : un leurre dont l’adresse porte un accent donne un rapport vide, ou une erreur fausse

Pour un public francophone, « /archives-privées/ » est une adresse de leurre ordinaire. La RFC 9309 (2.2.2) impose d’encoder les octets hors ASCII avant de comparer : dans robots.txt, la forme encodée et la forme brute sont donc équivalentes pour un robot. Le code décode le chemin du journal, mais ni l’adresse du leurre ni les règles.

Même ligne de journal dans les trois cas : `198.51.100.7 … "GET /archives-priv%C3%A9es/ HTTP/1.1" 200 …`. Sorties identiques en Python et en JavaScript.

| robots.txt | Leurre passé à `report` | Obtenu | Attendu |
|---|---|---|---|
| `Disallow: /archives-priv%C3%A9es/` | `/archives-priv%C3%A9es/` | `visitors: []`, `unreadable: 0` | 198.51.100.7 au rapport |
| `Disallow: /archives-priv%C3%A9es/` | `/archives-privées/` | erreur « robots.txt does not forbid the decoy to: * » | 198.51.100.7 au rapport |
| `Disallow: /archives-privées/` | `/archives-privées/` | 198.51.100.7 au rapport | idem |
| `Disallow: /archives-membres/` (témoin) | `/archives-membres/` | 198.51.100.7 au rapport | idem |

- Le premier cas est le plus grave : tout est cohérent, le robot a bien demandé le leurre, et le rapport dit que personne n’est venu (R2).
- Dans le deuxième, l’erreur affirme une chose fausse : le fichier interdit bien cette adresse (R14).
- Ni la fiche ni la docstring ne demandent une adresse sans accent. Une normalisation commune du leurre, des règles et du journal règle le cas : c’est un défaut, pas une limite (R5).

**Pour lever le refus :** ramener les trois chemins à la même forme, ou refuser avec une raison exacte un leurre qui n’est pas en ASCII simple ; ajouter ces lignes aux tests des deux langages.

### Exécuté

- `node scripts/test-snippets.mjs <id>` (vert), les contrôles du dépôt (rien sur cette fiche), la zone d’essai en français et en anglais, et mes entrées dans les deux langages.
- Dix journaux à moi avec un robots.txt de type WordPress (groupe GPTBot, Allow et Disallow mêlés, IPv6, adresse interne, format à hôte virtuel, HEAD, Crawl-delay), plus les quatre cas ci-dessus. Un groupe nommé sans l’interdiction fait bien lever.
- Le lien dans Chromium : invisible et absent de l’arbre d’accessibilité, même avec « nav a{display:block} » ; « hidden » seul y redevient visible et atteignable au clavier. L’affirmation du verdict tient.
- Le chiffre publié, 200 pages sans une ligne au rapport, est rejoué par les tests.
- Sources ouvertes : RFC 9309, les deux pages de Google, MDN, Apache, fail2ban (1.1.1, août 2026, GPL 2 ou ultérieure). Elles disent ce que la fiche leur fait dire.

### Remarques

- Sur un journal au format « common », sans navigateur, Python rend `agent: None` et JavaScript `agent: undefined`, qui disparaît une fois écrit en JSON.

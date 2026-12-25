ACCEPTÉE

# Seconde lecture, 23 décembre 2026, sur la correction 625d9c3

ACCEPTÉE. Je n’ai revu que les points refusés et leurs effets.

- **Motif 1, levé.** Mes quatre lignes de 23:50 à 00:05 donnent « À vérifier, 4 cartes différentes sur ce compte », en français et en anglais, avec ou sans fins de ligne Windows.
- **Entrées voisines de l’essai.** Minuit pile et lignes en désordre : signalées. Une tentative à 22:50, ou à 23:05 exactement, sort de l’heure, comme prévu. Une tentative datée d’une heure après la commande est écartée, et le message le dit. Une adresse privée est nommée « adresse IP » dans le texte français. « 24:01 » est refusé avec le format attendu.
- **Motif 2, levé.** Montant absent, en texte, booléen ou infini, commande absente, en texte ou en liste : `not-scored` dans les deux langages, sans exception. Montants entiers ou à virgule : notés. La docstring dit que `not-scored` ne veut pas dire « honnête ».
- **Verdict.** La limite d’adresse à 7 est publiée avec les chiffres que j’avais obtenus (54, 34, 1 649 323), tenus par un test, et la fiche avertit que ce 7 ne vaut que pour cette boutique. `rules` permet de la changer, et la docstring dit ce que cela coûte.
- Le point de rupture précise « sur ce compte ». Le français et l’anglais concordent.
- Tests de la fiche verts. `check-figures` n’est rouge que pour une autre fiche ; `check-longueur-rupture`, `check-raisons`, `check-chiffres-tenus`, `check-marquages` et `check-egress` sont verts.

## Remarque

- En Python, un montant `Decimal` rend `not-scored`. C’est sans danger, mais fréquent quand le montant sort d’une base : la docstring pourrait demander un entier ou un nombre à virgule.

---

# Premier avis, 22 décembre 2026 (refus, levé ci-dessus)

REFUSÉE

Le verdict, les chiffres et les sources tiennent. Le refus porte sur deux défauts courts : l’essai de la page affirme quelque chose de faux, et N1 lève en Python là où il promet une réponse.

## Motif 1 : autour de minuit, l’essai écarte trois tentatives et annonce « 0 touchée »

Entrée, dans la zone d’essai (quatre cartes sur un compte en quinze minutes) :

```
23:50 fp_a lot77@shop.example 198.51.100.4 refusé
23:55 fp_b lot77@shop.example 198.51.100.4 refusé
23:58 fp_c lot77@shop.example 198.51.100.4 refusé
00:05 fp_d lot77@shop.example 198.51.100.4
```

| | Résultat |
|---|---|
| Obtenu | « Contrôle incomplet. Aucun compte inhabituel, mais des données sont illisibles. Sur cette commande : rien. Tentatives précédentes touchées : 0. » |
| Obtenu en anglais | « On this order: nothing. Earlier attempts affected: 0. » |
| Attendu | « À vérifier », 4 cartes sur ce compte ; à défaut, dire que trois tentatives ont été écartées |

- L’essai ne lit que l’heure : 23:50 devient une date future de plus d’une heure, et `check` l’écarte à raison (`skipped: 3`).
- Le message ne montre que `missing` et `partial`, jamais `skipped`. Il dit donc « illisible » et « rien, 0 » dans la même phrase.

Corriger les deux : le passage de minuit, et `skipped` dans le message. Un test pour chacun.

## Motif 2 : N1 promet de ne jamais lever, et lève en Python

La fonction `decide` annonce : « Never raises on an order: what cannot be scored says so » (« Never throws on an order » en JavaScript).

| Entrée | Python | JavaScript | Attendu |
|---|---|---|---|
| perte `None` / `null`, coût 500 | `TypeError` | `not-scored` | `not-scored` |
| perte `"7500"`, coût 500 | `TypeError` | `no-signal`, noté | `not-scored` dans les deux |
| commande `None` / `null` | `AttributeError` | `TypeError` | `not-scored` dans les deux |

La perte se calcule commande par commande, à partir du montant : un montant absent est un cas ordinaire, et l’exception tombe au moment du paiement. Les tests n’essaient que 0, -1 et NaN. Contrôler le type des deux montants et de la commande dans les deux langages, avec ces trois lignes en test.

## Le verdict N0 tient

- N1 refuse de s’entraîner sous cinquante fraudes : une boutique qui débute n’a que N0. La fiche dit que N1 revient moins cher, que N0 coûte ici plus que ne rien faire, et que la boutique est inventée.
- Rejoué sur quatre autres paires de graines, à 500 par acheteur dérangé : même ordre à chaque fois, N1 puis rien puis N0.
- Le conseil « relevez cette limite » est juste. Avec la limite d’adresse à 7, N0 arrête les mêmes 54 fraudes, dérange 34 acheteurs au lieu de 407, et coûte 1 649 323, donc moins que ne rien faire (1 778 123).

## Exécuté

- `test-snippets` sur la fiche : vert. `check-figures`, `check-longueur-rupture`, `check-chiffres-tenus`, `check-marquages`, `check-egress` : verts. `check-raisons` : les lignes rouges que j’ai lues visent une autre fiche. `check-content` ne reproche à celle-ci que son essai sans fiche publiée, effet du brouillon.
- N0 : dix-neuf situations à moi (fins de ligne Windows, accents, casse, IPv6, achat sans adresse e-mail, carte masquée, date en texte), sorties identiques dans les deux langages.
- N1 : cinq jeux d’entraînement à moi (très rares fraudes, classes séparées, valeurs aberrantes, colonnes constantes, moitié-moitié). Les probabilités Python et JavaScript diffèrent de moins de 0,0002.
- Les chiffres du verdict et des points de rupture sont tenus par des tests à l’égalité stricte, que j’ai relancés et relus.
- Latence N0, médiane : mille tentatives, 2,7 ms en Python et 0,7 ms en JavaScript ; dix mille, 27 et 5 ms ; cent mille, 304 et 71 ms. La classe « ~10 ms » tient jusqu’à quelques milliers, et la docstring renvoie à la base au-delà. Mille adresses e-mail de dix mille caractères : 10 à 14 ms en JavaScript. N1 : 0,11 ms en Python.
- Essai : les quatre cas, en français et en anglais, avec et sans fins de ligne Windows : mêmes réponses.
- Sources : les neuf ouvertes, citations retrouvées.
- Français et anglais concordent. Aucun conseil juridique. Lignes utiles : 71 et 61 pour N0, 34 et 65 pour N1.

## Remarques, sans effet sur l’avis

- Le résultat avec la limite à 7 mériterait d’être publié et testé : il donne au lecteur un N0 rentable sur la même boutique.
- « La même personne est signalée dès sa quatrième carte » suppose le même compte. Avec une adresse e-mail neuve à chaque carte et la même adresse réseau, le signal vient à la sixième. Préciser « sur ce compte ».
- « A full card number […] is not used » vaut de 14 à 19 chiffres. Un numéro de 12 ou 13 chiffres, ou séparé par des tirets longs, sert de clé ; il n’est jamais rendu.
- `999.999.999.999` passe pour une adresse lisible. `::ffff:5a0c:2c08`, écriture hexadécimale d’une IPv4, est dite illisible.
- L’essai français affiche les noms anglais des champs manquants (« card »).

## Relecture de l'accélération, 25 décembre 2026

ACCEPTÉE. Relu : le commit 4450fed seulement, ancienne version contre nouvelle.

- Seul `n1.test.py` change : `Remembered` garde les réponses de `predict_proba`, avec les six nombres exacts pour clé. `decide`, le seuil et les coûts tournent à chaque appel.
- Le cache ne masque rien : 16 000 appels de `decide` (8 000 commandes, deux coûts), avec et sans lui, aucun écart. L'ancienne suite, sans cache, passe avec les mêmes nombres attendus.
- Le modèle rééquilibré et ceux que les tests entraînent ne passent pas par ce cache.
- Aucun cas, aucune assertion ni aucune borne retirés : 13 tests avant, 13 après.
- Gain : 44,8 puis 10,5 s.
- `node scripts/test-snippets.mjs` sur la fiche : vert. `check-raisons`, `check-chiffres-tenus`, `check-longueur-rupture` : verts.

ACCEPTÉE

# Seconde lecture, 22 décembre 2026, sur la correction 4b7fd6f

Je n’ai revu que le point refusé et ses effets, pas toute la fiche.

- **Point refusé, levé.** Catalogues de 10, 12, 30, 40 et 49 produits ouverts en entier : `suspect: True`, en Python et en JavaScript. À 5 et 9 produits, personne n’est signalé, et la docstring le dit (« jamais sous 10 pages »).
- **Limites.** 36 pages sur 40 : signalé. 35 sur 40 : non. Conforme aux « neuf dixièmes » annoncés.
- **Visiteurs ordinaires.** 8 pages sur 40, et 45 pages dans l’ordre sur 400 : toujours pas signalés.
- **Grand catalogue, inchangé.** Journal de la NASA rejoué jusqu’au 23 août 1995 : les mêmes 6 signalés, avec les mêmes comptes, sur 28 387 visiteurs.
- **Nouvelles fausses alertes.** Un client qui regarde toute une petite boutique est signalé ; la docstring l’écrit. Pour un bureau, voir la remarque.
- Mes autres remarques sont prises en compte : les pages rouvertes souvent sont dans « Non vu », et la phrase sur une page par seconde est devenue « un robot assez lent ».
- Tests de la fiche et contrôles du dépôt verts ; sorties identiques dans les deux langages sur mes 14 journaux. Docstrings française et anglaise d’accord.

## Remarque

- Sur une petite boutique, un bureau dont les goûts sont peu concentrés est désormais souvent signalé. Simulation, 300 tirages, 20 produits, 100 vues : 213 signalés si la popularité est peu marquée, 15 si elle l’est davantage, aucun avec celle du test de la fiche. La docstring le couvre (« un regard, pas un blocage », « une équipe qui se partage le catalogue »), mais nommer le bureau à côté du client serait plus franc.

---

# Premier avis, 22 décembre 2026 (refus, levé ci-dessus)

REFUSÉE

## Motif : sous cinquante pages, un catalogue entièrement aspiré n’est jamais signalé, et rien ne le dit

Entrée : un catalogue de 40 produits, un visiteur qui ouvre les 40, une fois chacun, dans l’ordre, réglages par défaut.

```python
c = [f"/p/{i}" for i in range(40)]
find_scrapers([("a", i, page) for i, page in enumerate(c)], c)
```

Sortie obtenue, identique en Python et en JavaScript :

```
suspect: False, reason: "too few different pages to tell",
pages: 40, coverage: 100, focus: 10, order: 100
```

Sortie attendue : `suspect: True`, puisque le besoin est de repérer « celui qui les relève toutes, une par une » ; ou bien la limite écrite là où le lecteur la voit.

Même résultat à 12, 30 et 49 produits ; le signalement apparaît à 50. Avec `min_pages=50`, aucun visiteur ne peut être signalé sur un catalogue plus petit, quoi qu’il fasse. Une petite boutique est une entrée ordinaire. Ni la page, ni la docstring, ni sa liste « Not seen » n’en parlent : c’est la règle R2, une sortie fausse et silencieuse, et la règle R7, un réglage par défaut jugé en conditions réelles.

## Exécuté

- `node scripts/test-snippets.mjs <id>` : vert. `check-figures`, `check-longueur-rupture`, `check-raisons`, `check-marquages`, `check-adaptateur`, `check-egress`, `check-chiffres-tenus` : verts. Zone d’essai exécutée en français et en anglais.
- Treize journaux à moi, dans les deux langages : sorties identiques.
- Journal de la NASA téléchargé en entier et rejoué jusqu’au 23 août 1995, avec mon propre tri des pages : 6 visiteurs signalés sur 28 387, tous pour l’ordre, avec les mêmes comptes que dans le relevé (174, 170, 163, 129, 104 et 54 pages). La phrase publiée est tenue ; mon total de visiteurs diffère de quelques dizaines (28 343 au relevé), faute du même tri.
- Sources ouvertes : seuil de CrowdSec (40, 0,5 s), version 1.8.3 du 7 décembre 2026, licence MIT, RFC 6888, CNIL, Google, OWASP. Les citations y sont. CrowdSec n’a pas été exécuté.

Le point de rupture et le verdict sont tenus par les tests, et les deux langues disent la même chose.

## Remarques

- Un relevé complet de 400 pages dont 40 sont rouvertes quatre fois de plus n’est pas signalé (concentration 35 %). Un suiveur de prix peut se conduire ainsi.
- Un bureau simulé aux goûts peu concentrés (500 vues, 257 pages sur 400) est signalé. La docstring dit « en général », c’est donc couvert.
- « Un robot qui ouvre une page par seconde passe dessous » dépend de la limite choisie : cela fait soixante pages par minute.

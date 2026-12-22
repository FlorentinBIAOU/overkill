ACCEPTÉE

Acceptée en seconde lecture, 22 décembre 2026 (voir la fin). Ce qui suit est la première lecture, qui refusait.

# limit-the-addresses-an-ai-agent-can-call — relecture E

Suites Python et JavaScript de la fiche relancées : vertes. Contrôles du dépôt relancés : aucune
erreur sur cette fiche. Scripts de relecture hors dépôt.
Vingt adresses avec doubles, dix adresses IP et six vrais sites publics, dans les deux langages.
Aucun appel vers une adresse interne. Toutes les sources ouvertes : citations exactes.

## Motif : en Python, un hôte absent de la liste est appelé

La fiche promet que l'hôte « est comparé à votre liste comme un nom entier ». `_ascii()` emploie le
codec `idna` de Python (IDNA 2003), qui remplace « ß » par « ss ». Or « straße » et « strasse » sont
aujourd'hui deux noms de domaine distincts, que deux personnes peuvent détenir.

| Liste | Adresse demandée | Python | JavaScript |
|---|---|---|---|
| `straße.example` | `https://straße.example/x` | allow, **part vers `strasse.example`** | allow, part vers `xn--strae-oqa.example` |
| `straße.example` | `https://strasse.example/x` | **allow** | refuse, « the host is not on the list » |
| `strasse.example` | `https://straße.example/x` | **allow** | refuse, « the host is not on the list » |

Attendu : la même décision dans les deux langages, et jamais un appel vers un autre domaine que
celui de la liste. Le cas est peu courant en français, mais c'est la promesse centrale d'un contrôle
de sécurité, et la raison rendue (« the host is on the list and public ») est alors fausse.

Pistes : refuser en Python un nom dont la conversion change les lettres (« ß », « ς », caractères de
liaison invisibles), ou n'accepter ces noms que sous leur forme « xn-- ». Ajouter l'entrée aux deux suites.

## À corriger en même temps

Le relevé dit que le « ? » final est le seul écart entre les langages. Il y en a d'autres, sans danger :

- `/a/../b` : Python envoie `/a/../b`, JavaScript `/b` ;
- `?q="a"|b{c}` : Python envoie `%7C`, `%7B`, `%7D`, JavaScript laisse `|b{c}` ;
- `?q=l'eau` : Python envoie `l'eau`, JavaScript `l%27eau` ;
- redirection vers `\\collecte.example/b` : refusée des deux côtés, avec deux raisons différentes ;
- en-tête `Location` commençant par des espaces : Python les garde encodés, JavaScript les retire.

## Remarques

- `https://fr.wikipedia.org/wiki/Lyon` rend « failed », réponse de plus d'un million d'octets, dans
  les deux langages. Le refus est nommé, mais la fiche ne prévient pas qu'une page ordinaire l'atteint.
- Point de rupture, témoin, contrôle des adresses IP, redirections et verdict : reproduits, tenus.
- Français et anglais disent la même chose.

## Seconde lecture

ACCEPTÉE

Lecture limitée au motif de refus et à ses effets, sur la version 98def21. Suites relancées : vertes.
Les vingt adresses de la première lecture sont rejouées dans les deux langages.

- Motif levé : avec `straße.example` inscrit, `strasse.example` est refusé, et l'inverse aussi. La
  demande pour `straße.example` part vers `xn--strae-oqa.example` dans les deux langages. TLS accepte
  ce nom côté Python.
- Noms Unicode acceptés par un seul langage : aucun ne permet d'appeler un hôte absent de la liste.
  La liste et l'adresse passent par la même conversion, et la connexion va vers le nom converti,
  jamais vers le texte de départ : l'hôte joint est donc toujours l'un des noms convertis de la liste.
  Restait le risque qu'une entrée de la liste soit convertie en un autre domaine. Essai : chaque
  caractère Unicode en tête et au milieu d'un nom, plus 300 000 noms tirés au hasard. 491 639 noms
  sont acceptés par les deux langages, **aucun converti différemment**. 41 525 ne sont acceptés que
  par Python : JavaScript les juge invalides. Parmi eux, 65 donnent un nom sans accent, par exemple
  « a․b.example » (U+2024), lu `a.b.example` : il ne passe que si `a.b.example` est inscrit, et c'est
  bien lui qui est appelé.
- Les écarts d'écriture du chemin sont maintenant dans les tests, et la limite d'un million d'octets
  est dite dans la docstring, en français comme en anglais.

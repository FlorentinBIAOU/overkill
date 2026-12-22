ACCEPTÉE

Première lecture : refusée. Seconde lecture, en fin d'avis : acceptée.

# block-disposable-email-addresses — relecture J

22 décembre 2026, version d9d01bd. Suites Python et JavaScript relancées : vertes. Contrôles du dépôt :
aucune erreur propre à cette fiche. Exécuté en plus : quarante et une adresses contre la liste du dépôt
téléchargée ce jour, dans les deux langages ; le chargement de cette liste avec des fins de ligne `\n`
et `\r\n` ; les quatre cas de la zone d'essai, en français et en anglais. `mailchecker` n'a pas été exécuté.

## Motif unique : une source ne contient pas ce qu'on lui fait dire

La fiche écrit : « ivolo/disposable-email-domains, paquet npm 1.0.62 : index.json lu, non exécuté ;
anonaddy.me et anonaddy.com y figurent ».

| Fichier du paquet 1.0.62 | Entrées | anonaddy.me et anonaddy.com |
|---|---|---|
| `index.json` | 121 570 | absents |
| `wildcard.json` | 399 | présents |

Même résultat sur la branche principale du dépôt. Attendu : nommer `wildcard.json`, la liste des domaines
refusés avec leurs sous-domaines. L'argument de la fiche (« Toutes les listes ne font pas la différence »)
reste vrai ; seul le fichier cité est faux. La correction tient en un mot.

## Ce qui tient

- **Latence « <1 ms »**, meilleure mesure d'un appel :

| Entrée | Python | JavaScript |
|---|---|---|
| adresse courte | 0,001 ms | 0,003 ms |
| domaine de 126 niveaux | 0,07 ms | 0,10 ms |
| un million de caractères | 0,9 ms | 1,0 ms |

- **Fins de ligne Windows** : la liste entière en `\r\n` donne le même ensemble, dans les deux langages ;
  `x@yopmail.com\r\n` est refusée.
- **Point de rupture** et témoin reproduits. Adresses ordinaires (orange.fr, laposte.net, gmail.com,
  hotmail.co.uk, univ-lyon1.fr) : non refusées. Services connus (guerrillamail, 10minutemail, temp-mail,
  sharklasers, trashmail) : refusés.
- **« Plusieurs centaines de domaines absents »** : 945 domaines du fichier du jour manquent aux deux paquets.
- Les autres sources ont été ouvertes et disent ce que la fiche rapporte : versions, dates et licences
  des deux paquets, README, Apple, Firefox Relay, DuckDuckGo, addy.io.
- Le verdict découle des tests. Français et anglais disent la même chose.

## Remarques

- Une partie locale de plus de 121 emojis : Python rend « disposable », JavaScript « not_checked, longer than an
  address can be », car l'un compte des caractères et l'autre des unités UTF-16. Sans effet sur une vraie adresse.
- Charger la liste prend environ 13 ms en Python : une fois au démarrage, pas à chaque inscription. Une
  phrase le dirait utilement.
- `load_list` refuse une page d'erreur, mais accepte un fichier tronqué ou vide. Le fichier vide se voit
  ensuite (« the list is empty »), pas le fichier tronqué : comparer la taille à la copie précédente.
- `mailto:x@yopmail.com` est refusée comme jetable : bon résultat, sur une adresse mal écrite.

## Seconde lecture

ACCEPTÉE

22 décembre 2026, version b5882f4, limitée au point refusé et aux effets de la correction. Suites et
contrôles du dépôt relancés : verts.

- **Motif levé** : la source nomme `wildcard.json`, qui contient bien anonaddy.me et anonaddy.com dans le
  paquet 1.0.62.
- **Longueur en caractères** : les quarante et une adresses rendent le même rapport en Python et en
  JavaScript, emojis compris. C'était le seul écart de la première lecture.
- **Phrases déplacées** : le corps de la page, non affiché, est vide. Le paquet qui fige la liste, le
  téléchargement régulier et le message de confirmation sont au verdict et dans la docstring, en français
  et en anglais. Le fichier tronqué et le chargement au démarrage sont dans la docstring. Tout est exact.
- **Latence « <1 ms »** : tenue pour toute adresse de longueur permise, 0,19 ms au plus sur une machine
  chargée. Un million de caractères, refusé d'emblée, y prend 2 ms.
- Liste entière en `\r\n` : même ensemble. Zone d'essai : quatre cas conformes.

`mailchecker` n'a pas été exécuté.

# keep-dated-proof-of-your-work — relevé du rédacteur

Tests : `content/snippets/keep-dated-proof-of-your-work/n0.test.{py,js}`, 16 en Python (dont la
parité), 15 en JavaScript. L'autorité est un double qui signe pour de bon avec OpenSSL ; les preuves
de `fixtures.*` viennent d'une autorité fabriquée le 22 décembre 2026, clés effacées. Verdict N0,
`data_egress: third-party`. Aucune dépendance de paquet ; la commande `openssl` est requise.

| # | Où | Affirmation | Statut | Test |
|---|---|---|---|---|
| 1 | N0 breaking_point | un poème recopié revient « confirmed » | démontrée | point de rupture : le poème d'un autre |
| 2 | N0 breaking_point, témoin | une virgule de plus : « other-content » | démontrée | point de rupture : témoin |
| 3 | scenario | une commande fait dire 2001 à un commit ou à un fichier | démontrée | une date de commit et une date de fichier |
| 4 | regulatory, docstring | seule l'empreinte part | démontrée | aller-retour ; client par défaut |
| 5 | docstring | certificat expiré : « confirmed-as-of-then » | démontrée, avec un certificat réellement expiré | certificat expiré |
| 6 | docstring | SHA-1 : « weak-fingerprint » ; SHA-512 lue | démontrée | empreintes |
| 7 | docstring | autre racine, certificat absent, signature abîmée : « not-verified » | démontrée | sans chemin vers la racine |
| 8 | commentaire | le texte de statut n'est pas signé et ne choisit pas la date | démontrée | une date écrite hors signature |
| 9 | docstring | panne, réponse rejouée ou d'un autre fichier : aucune preuve | démontrée | sans réponse utilisable |
| 10 | docstring | réenregistrer ou recompresser change les octets | démontrée pour des octets voisins ; observée sur docx, JPEG et zip (lignes 4 à 6) | les mêmes mots dans d'autres octets |
| 11 | docstring | les racines de Debian et Ubuntu couvrent l'autorité par défaut | observée (ligne 1), non testable sans réseau | — |
| 12 | docstring | antidater avec la clé d'un certificat expiré ; révocation non recherchée | non testable : raisonnement, RFC 3161 section 4 | — |
| 13 | verdict | OpenTimestamps : attente, nœud Bitcoin | lu dans sa documentation ; attente observée avec la version 0.8.0 | — |
| 14 | N1 à N3 | raisons de fermeture | non testables : raisonnement | — |

`deterministic: true` vaut pour la vérification, à date égale. `stamp` rend une preuve différente à
chaque appel, et une preuve passe de « confirmed » à « confirmed-as-of-then » quand le certificat expire.

## Dix entrées ordinaires

Exécutées avec l'extrait Python le 22 décembre 2026, sur les vrais services DigiCert et FreeTSA, avec
des fichiers créés pour l'essai (décision, taille de la preuve en octets, durée en secondes).
Le JavaScript a été essayé une fois contre DigiCert : « stamped », puis « confirmed ».

```
1 | note texte accentuée, DigiCert | ('stamped', 6008, 4.5) {'decision': 'confirmed', 'stamped_at': '2026-12-22T21:37:59Z'}
2 | nom de fichier avec accents et espaces, FreeTSA | ('stamped', 4661, 2.59) {'decision': 'confirmed', 'stamped_at': '2026-12-22T21:38:01Z'}
3 | document .docx, copié et renommé | ('stamped', 6006, 0.67) {'decision': 'confirmed', 'stamped_at': '2026-12-22T21:38:04Z'}
4 | le même .docx rouvert et réenregistré par LibreOffice | {'decision': 'other-content', 'stamped_at': None}
5 | photo JPEG, puis recompressée | ('stamped', 6008, 0.71) {'decision': 'confirmed', 'stamped_at': '2026-12-22T21:38:06Z'} {'decision': 'other-content', 'stamped_at': None}
6 | dossier zippé, puis rezippé | ('stamped', 6007, 0.7) {'decision': 'confirmed', 'stamped_at': '2026-12-22T21:38:06Z'} {'decision': 'other-content', 'stamped_at': None}
7 | fins de ligne converties pour Windows | {'decision': 'other-content', 'stamped_at': None}
8 | un dossier | IsADirectoryError
9 | un fichier vide | ('empty-file', 0, 0.0)
10 | un poème de Verlaine recopié | ('stamped', 6007, 2.57) {'decision': 'confirmed', 'stamped_at': '2026-12-22T21:38:07Z'}
11 | preuve FreeTSA vérifiée avec les racines du système | {'decision': 'not-verified', 'stamped_at': None}
12 | autorité injoignable | ('service-not-read', 0, 0.01)
13 | page HTML enregistrée comme preuve | {'decision': 'proof-not-read', 'stamped_at': None}
```

La ligne 10 donne le point de rupture : c'est la seule réponse trompeuse. Les lignes 4 à 7 sont l'échec
le plus fréquent, mais il se voit ; il est dit dans le verdict et la docstring.
OpenTimestamps 0.8.0, même jour : `ots stamp` rend une preuve aussitôt, `ots verify` répond
« Pending confirmation in Bitcoin blockchain ».

## Limites connues

- Essayé avec OpenSSL 3.4.1 seulement. LibreSSL (macOS) non essayé.
- Un jeton nu, sans l'enveloppe de réponse (`-token_in`), n'est pas prévu.
- L'essai figé lance `openssl` à la construction du site : la commande doit y être présente. La
  documentation de l'image de Vercel liste `openssl` ; la construction n'a pas été lancée ici.
- Conditions d'usage du serveur de DigiCert : aucune trouvée sur la page consultée.

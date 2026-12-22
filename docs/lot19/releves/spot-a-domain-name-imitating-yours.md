# spot-a-domain-name-imitating-yours — relevé du rédacteur

Tests : `content/snippets/spot-a-domain-name-imitating-yours/n0.test.{py,js}`, 21 en JavaScript,
les mêmes en Python plus la table des sosies et la parité. Longueur : 75 lignes en Python,
72 en JavaScript. Latence mesurée le 22 décembre 2026 : de l'ordre de 0,02 ms par adresse
contre deux domaines, d'où ` <1 ms `.

| # | Où | Affirmation (citée) | Statut | Test |
|---|---|---|---|---|
| 1 | N0 breaking_point | ` banqve-dupont-securite.test ` ne donne aucun signal | démontrée | point de rupture : une autre lettre et un mot ajouté… |
| 2 | N0 breaking_point, témoin | ` banque-dupont-securite.test ` est signalé | démontrée | même test |
| 3 | docstring | quatre signaux | démontrée | les quatre signaux ; les quatre changements d'une lettre |
| 4 | docstring | punycode, accents, sosies, traits d'union | démontrée | les caractères sosies sont rabattus… |
| 5 | docstring | un caractère absent de la table reste à une lettre, deux non | démontrée | un seul caractère absent de la table… |
| 6 | docstring | sous cinq lettres | démontrée | sous cinq lettres… |
| 7 | docstring, verdict | un voisin honnête est signalé | démontrée | un voisin honnête à une lettre… |
| 8 | docstring | un domaine oublié est signalé | démontrée | un domaine que vous oubliez… |
| 9 | regulatory | seul le nom de domaine est comparé et rendu | démontrée | ce qui précède l'arobase… |
| 10 | risks | déterministe, aucun envoi | démontrée pour la parité ; aucun import réseau | parité ; check-egress |
| 10a | docstring | dans « Nom <adresse> », seule l'adresse est lue | démontrée | le nom affiché ne fait pas passer… |
| 10b | docstring | deux adresses, ou lien et courriel à la fois : unreadable | démontrée | deux adresses dans un texte… |
| 10c | docstring | deux changements à la fois ne donnent rien | démontrée | deux changements à la fois… |
| 10d | docstring | « marin » trouvé dans « sous-marine » | démontrée | un nom contenu dans un mot ordinaire… |
| 11 | N1, N2, N3 | raisons de fermeture | non testable : raisonnement, aucun modèle essayé | — |
| 12 | verdict | dnstwist interroge le DNS | non testable ici : lu dans son dépôt | — |

## Dix entrées ordinaires

Domaines déclarés : banque-dupont.example, axa.example. Vingt entrées fabriquées (aucun
journal réel disponible), sorties identiques dans les deux langages. Colonnes : entrée,
hôte lu, décision, raison, domaine concerné.

```
["https://www.banque-dupont.example/connexion","www.banque-dupont.example","yours","your-domain","banque-dupont.example"]
["service@banque-dupont.example","banque-dupont.example","yours","your-domain","banque-dupont.example"]
["Service Client <alerte@banque-dupont-securite.test>","banque-dupont-securite.test","suspect","contains-your-name","banque-dupont.example"]
["banquedupont.test","banquedupont.test","suspect","same-once-folded","banque-dupont.example"]
["http://banque-dupont.example.compte-verif.test/x","banque-dupont.example.compte-verif.test","suspect","same-name","banque-dupont.example"]
["banqve-dupont.test","banqve-dupont.test","suspect","one-change-away","banque-dupont.example"]
["bq-dupont.test","bq-dupont.test","no-signal","nothing-matched",null]
["dupont-banque.test","dupont-banque.test","no-signal","nothing-matched",null]
["boulangerie-martin.test","boulangerie-martin.test","no-signal","nothing-matched",null]
["mail.google.example","mail.google.example","no-signal","nothing-matched",null]
["axa-assurance.test","axa-assurance.test","suspect","contains-your-name","axa.example"]
["axe.test","axe.test","no-signal","nothing-matched",null]
["taxation.test","taxation.test","no-signal","nothing-matched",null]
["localhost",null,"unreadable","not-a-host-name",null]
["192.168.1.10","192.168.1.10","no-signal","nothing-matched",null]
["www.banque-dupont.example.","www.banque-dupont.example","yours","your-domain","banque-dupont.example"]
["BANQUE-DUP0NT.TEST:443","banque-dup0nt.test","suspect","same-once-folded","banque-dupont.example"]
["https://banque-dupont.example@evil.test/","evil.test","no-signal","nothing-matched",null]
["https://click.mailer.test/?u=banque-dupont.example","click.mailer.test","no-signal","nothing-matched",null]
["banque-dupont-immobilier.test","banque-dupont-immobilier.test","suspect","contains-your-name","banque-dupont.example"]
```

`bq-dupont` et `dupont-banque` ne sortent rien. Le point de rupture cite depuis la relecture B
un cas plus courant de la même famille : une autre lettre et un mot ajouté. Les vingt lignes
ont été rejouées après correction : inchangées.

## dnstwist, essayé puis écarté comme niveau

Version 20250130 (PyPI), Apache-2.0, dernier commit du 15 avril 2025, installé dans un
dossier d'essai, `--format list`, sans réseau. Pour banque-dupont.example (8 968 noms),
contenus : banque-dupnot, banquedupont, bamque-dupont, banque-dup0nt ; absents : le même
nom sous `.test`, banque-dupont-securite, securite-banque-dupont, bq-dupont, le nom placé
devant un autre domaine. Pour banque-dupont.com (8 966 noms), aucun remplacement par le
« a » cyrillique. Il répond à la question « quelles variantes sont enregistrées » ; en
Python seulement, et la fiche juge une adresse reçue.

## Non testable, et pourquoi

- La table des sosies contre la liste d'Unicode : confusables.txt n'est pas embarqué.
- PhishReplicant : seul le résumé a été lu ; aucun modèle publié n'a été cherché à fond.

## Infirmé, et ce que le code fait réellement

Corrigé après la relecture B : `banque-dupont.example/support <alerte@evil.test>` sortait
« yours » ; l'hôte lu est maintenant evil.test. Trouvés en cherchant les voisins, et rendus
« unreadable » : une URL complète suivie de `<adresse>`, une adresse suivie d'un commentaire,
une liste à virgules, `banque-dupont.example/support@evil.test`. Le prix : un lien sans
`https://` dont la fin contient une adresse électronique est illisible lui aussi, de même
qu'un nom affiché qui contient lui-même une adresse entre chevrons.

Corrigé avant rendu : une adresse sans `https://` contenant `?u=https://votre-domaine`
ou `<votre-domaine>` après le chemin sortait « yours ».

## Défauts de production et limites

- Punycode : Python décode avec le codec standard, JavaScript avec «node:url» (UTS #46),
  plus strict et sur une version d'Unicode plus récente. La parité est tenue sur les noms
  faits de lettres courantes ; sur du punycode tiré au hasard (écritures rares), les deux
  peuvent différer entre « unreadable » et « no-signal ».
- Les noms sans traits d'union de moins de cinq lettres (« axabank ») ne sortent rien.
- Aucune liste des suffixes publics : on donne le domaine enregistré, dont le premier
  libellé sert de nom ; `www.` est refusé, un autre sous-domaine donné à tort ne l'est pas.

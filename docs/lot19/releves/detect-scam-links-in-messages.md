# detect-scam-links-in-messages — relevé

| # | Où | Affirmation | Statut | Test |
|---|---|---|---|---|
| 1 | N0 breaking_point | page absente de la liste, lien sans particularité : aucun signal ; témoin sous « www.banque.example » signalé | démontrée | test_point_de_rupture_… |
| 2 | N0 docstring | liste, hôte et domaines parents | démontrée | test_la_liste_de_blocage |
| 3 | N0 docstring | deux signaux, cible qui n'est pas une page web, premier signal | démontrée | test_les_signaux |
| 4 | verdict | faux signalements : lien qui compte les clics, « ASP.NET » | démontrée | test_les_faux_signalements_annonces |
| 5 | N0 docstring | adresse numérique sans schéma non trouvée ; seconde adresse (chemin, requête, fragment) et raccourcisseur non signalés ; lettre collée lue dans le nom ; HTML : texte non comparé | démontrée | test_les_limites_annoncees |
| 6 | N0 docstring | rien n'est ouvert, redirections non suivies | démontrée par la garde sans réseau | — |
| 7 | N0 docstring | signe collé après l'hôte laissé hors du nom | démontrée | test_un_signe_colle_apres_l_hote_ne_cache_pas_l_hote |
| 8 | N0 docstring | « unreadable » : adresse IP non canonique, IPv6, signe avant le dernier point ; « ß » gardé ; même hôte en Python et en JavaScript | démontrée | test_meme_hote_dans_les_deux_langages |
| 9 | N1, N2, N3 unavailable_reason | raisonnement sur ce que porte une adresse | non testable : aucun jeu étiqueté, aucun modèle ici | — |

## Dix entrées ordinaires

Messages écrits pour l'essai (aucun message réel d'utilisateur n'est disponible dans le dépôt), sortie identique en Python et en JavaScript, liste `{"evil.test"}`.

```
Salut, la doc est là : https://docs.python.org/fr/3/library/re.html.
    docs.python.org no-signal nothing-matched | https://docs.python.org/fr/3/library/re.html
Regarde sur leboncoin.fr/annonces, c'est moins cher !
    leboncoin.fr no-signal nothing-matched | leboncoin.fr/annonces
[notre site](https://www.boulangerie.example/horaires) et mon mail jean.dupont@orange.fr
    www.boulangerie.example no-signal nothing-matched | https://www.boulangerie.example/horaires
La vidéo https://youtu.be/dQw4w9WgXcQ?t=43 (merci)
    youtu.be no-signal nothing-matched | https://youtu.be/dQw4w9WgXcQ?t=43
J'ai mis le fichier rapport.final.pdf, voir README.md et Node.js
    rapport.final.pdf no-signal nothing-matched | rapport.final.pdf
    readme.md no-signal nothing-matched | README.md
    node.js no-signal nothing-matched | Node.js
Partage : https://www.facebook.com/sharer/sharer.php?u=https%3A%2F%2Fblog.example%2Farticle
    www.facebook.com no-signal nothing-matched | https://www.facebook.com/sharer/sharer.php?u=https%3A%2F%2Fblog.example%2Farticle
Connexion https://app.example/login?next=https%3A%2F%2Fapp.example%2Fcompte
    app.example no-signal nothing-matched | https://app.example/login?next=https%3A%2F%2Fapp.example%2Fcompte
Article https://fr.wikipedia.org/wiki/Paris_(homonymie) e.g. ici
    fr.wikipedia.org no-signal nothing-matched | https://fr.wikipedia.org/wiki/Paris_(homonymie)
Appelez [le 01 23 45 67 89](tel:+33123456789) ou écrivez à [contact](mailto:a@b.example)
Résultat: 3.14, prix 12,50 €, à Boulogne-Billancourt.Merci
    boulogne-billancourt.merci no-signal nothing-matched | Boulogne-Billancourt.Merci
Lien pisté [www.boutique.example](https://click.newsletter.test/t/abc123)
    click.newsletter.test suspect text-shows-another-site | https://click.newsletter.test/t/abc123
https://web.archive.org/web/2020/http://old.example/
    web.archive.org no-signal nothing-matched | https://web.archive.org/web/2020/http://old.example/
http://bank.example@evil.test/x <a href='http://192.168.1.1/a'>ici</a> bit.ly/abc
    evil.test blocked on-your-blocklist | http://bank.example@evil.test/x
    192.168.1.1 no-signal nothing-matched | http://192.168.1.1/a
    bit.ly no-signal nothing-matched | bit.ly/abc
```

Ce qui en découle : un lien qui compte les clics est signalé (dit dans le verdict) ; un bouton de partage ne l'est pas, la seconde adresse n'étant pas lue ; « README.md », « Node.js » et « Boulogne-Billancourt.Merci » sortent comme des liens sans signal.

## Outil standard (R3)

Une liste de blocage publique. Phishing.Database (MIT, mise à jour affichée du 21 décembre 2026) se charge en ensemble de noms d'hôtes. Google Safe Browsing est réservé à l'usage non commercial, Web Risk est le service payant. URLhaus ne couvre pas l'hameçonnage. PhishTank affiche l'inscription suspendue. OpenPhish : flux gratuit à usage commercial « limité ».

## Non testable, et pourquoi

La couverture d'une liste publique sur des liens réels : aucun lien frauduleux réel n'est ouvert ni recopié.

## Infirmé, et ce que le code fait réellement

Rien.

## Défauts de production

Trouvés par la relecture D du 22 décembre 2026 et corrigés, entrées de l'avis ajoutées aux deux suites :

- une apostrophe courbe, un tiret demi-cadratin ou un emoji collé après l'hôte entrait dans le nom, et un hôte listé sortait « no-signal » ;
- Python lisait « ß » comme « ss », et ne lisait pas les adresses IP comme JavaScript. Une IP qui n'est pas en quatre nombres décimaux simples sort maintenant « unreadable » dans les deux ;
- une adresse sans schéma collée à des points, une barre ou un tiret n'était pas relevée ;
- trouvé en corrigeant : dans « https://ok.test/a,https://evil.test/b », la seconde adresse passait inaperçue.

Écart restant entre les deux langages : sur 40 000 adresses tirées de fragments hostiles, 23 diffèrent. Ce sont surtout des noms « xn-- » mal formés, qu'aucun navigateur n'ouvre : JavaScript les dit le plus souvent illisibles, Python en laisse passer quelques-uns en « no-signal ».

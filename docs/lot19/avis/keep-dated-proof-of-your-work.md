ACCEPTÉE

# Avis du relecteur G, 22 décembre 2026

Je n’ai trouvé aucune date fausse, aucune confirmation à tort, ni aucun écart entre les deux langages.

## Exécuté

- `test-snippets` sur la fiche : vert. `check-figures`, `check-longueur-rupture`, `check-chiffres-tenus`, `check-egress`, `check-marquages`, `check-adaptateur` : verts. `check-raisons` est rouge pour une autre fiche. `check-content` ne reproche à celle-ci que son essai sans fiche publiée, effet du brouillon.
- Vrais services, avec la seule empreinte d’un fichier texte créé pour l’occasion : DigiCert en Python et en JavaScript, FreeTSA en Python. « stamped » à chaque fois. Les preuves enregistrées sont relues « confirmed », avec la même date dans les deux langages.
- Six fichiers à moi (texte accentué, MIDI, CSV, image, un seul octet, zip), datés par une autorité locale à moi, qui écrit des millisecondes. Tous « confirmed » ; avec un octet de plus, tous « other-content ». JavaScript relancé sous le fuseau de Tokyo : mêmes réponses.
- Fichier et preuve intervertis : « proof-not-read ». Preuve FreeTSA avec les racines du système : « not-verified ». Adresse qui rend une erreur 404 : « service-not-read ». Racine absente à la vérification : exception, comme écrit.
- Les racines d’Ubuntu couvrent bien l’autorité par défaut. `touch -d 2001-01-01` change bien la date d’un fichier.
- Essai exécuté en français et en anglais, avec OpenSSL 3.4.1.
- Sources ouvertes : RFC 3161, OpenSSL, DigiCert (quinze mois), FreeTSA (mars 2026), OpenTimestamps, PyPI, les deux pages de l’INPI, git. Les citations y sont. OpenTimestamps n’a pas été exécuté.
- Le français et l’anglais disent la même chose.

## Remarques

- `stamp` avec un certificat racine introuvable envoie quand même l’empreinte, puis rend `reply-not-verified` et jette la preuve reçue. Vérifié dans les deux langages avec `nope.pem`. Rien n’est confirmé à tort, mais le lecteur croira que la réponse est mauvaise, alors que son chemin l’est, par exemple sur un système sans `/etc/ssl/certs/ca-certificates.crt`. `check_proof` lève dans ce cas ; `stamp` gagnerait à lire la racine avant l’appel.
- « Une date ne pèse que si quelqu’un d’autre que vous l’a posée » se lit comme une règle sur la valeur d’une preuve. « Ne se vérifie que si » dirait le fait technique sans ce risque.
- `escalate_when` propose e-Soleau quand on conteste l’auteur. La page de l’INPI le soutient (« vous identifie comme l’auteur »), mais un dépôt fait après la contestation ne date rien d’antérieur, et rien n’indique qu’il écarte un texte recopié. Une demi-phrase suffirait.
- `deterministic: true` vaut pour la vérification à date égale ; `stamp` rend une preuve différente à chaque appel. Seul le relevé le dit.
- Le relevé note que les conditions d’usage du serveur de DigiCert n’ont pas été trouvées. Je ne les ai pas vues non plus sur la page citée. La fiche ne le dit pas.

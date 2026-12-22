REFUSÉE

# Seconde lecture, 22 décembre 2026, sur la correction 1555e3c

Je n’ai revu que les points refusés et leurs effets, pas toute la fiche.

## Motif : la correction crée une fausse alerte sur un lien honnête

Le texte affiché et la cible sont identiques. Sorties identiques en Python et en JavaScript.

| Entrée | Avant la correction | Maintenant | Attendu |
|---|---|---|---|
| `[github.com/nom/nom.github.io](https://github.com/nom/nom.github.io)` | `no-signal` | `suspect`, `text-shows-another-site` | `no-signal` |
| `[fr.trustpilot.com/review/boutique.fr](https://fr.trustpilot.com/review/boutique.fr)` | `no-signal` | `suspect`, `text-shows-another-site` | `no-signal` |
| `[web.archive.org/web/2020/old.example](https://web.archive.org/web/2020/old.example)` | `no-signal` | `suspect`, `text-shows-another-site` | `no-signal` |
| `[https://whois.com/whois/orange.fr](https://whois.com/whois/orange.fr)` (témoin, avec `https://`) | `no-signal` | `no-signal` | conforme |

Pour relever `voir/evil.test`, `NAME` accepte désormais un nom après une barre oblique. `SHOWN` utilise le même `NAME`, mais ne lit pas le chemin d’une adresse affichée sans `https://` : le dernier morceau du chemin est donc pris pour un second site. La raison rendue est fausse, puisque le texte montre bien le site où mène le lien (R14), et ni la docstring ni le verdict n’annoncent ce cas. Il suffit que `SHOWN` consomme le chemin, comme `BARE` le fait déjà : la même adresse hors Markdown sort `no-signal`.

## Revérifié

- **Motif 1, levé.** `‘https://evil.test’`, `https://evil.test’`, `https://evil.test–merci`, et aussi le tiret cadratin, l’emoji, `:443’` et `’:80/a` : hôte `evil.test`, `blocked`, dans les deux langages.
- **Motif 2, levé.** `straße.test` donne `xn--strae-oqa.test`, `blocked`, dans les deux. `192.168.001.001`, `3232235777` et `0xC0A80101` sortent `unreadable` dans les deux, et la docstring dit de retenir ces liens. `192.168.1.1`, avec ou sans port, reste `blocked`.
- **Remarque sur les adresses collées, prise en compte** : `attend...evil.test/suivi`, `voir/evil.test` et `-evil.test` sont bloqués. Les adresses de courriel ne sont toujours pas prises pour des liens.
- **Écarts entre langages** : aucun sur près de quarante mille textes tirés au hasard à partir de morceaux d’adresses et de ponctuation, ni sur mes quatre-vingts entrées écrites à la main.
- **Noms accentués ou non latins** (français, allemand, russe, arabe, japonais, thaï) : toujours lus.
- Tests de la fiche verts. `check-figures` et `check-raisons` restent rouges dans le dépôt, sans viser cette fiche. Docstring et verdict modifiés disent la même chose en français et en anglais.

## Remarques

- Les chemins de fichiers sont maintenant relevés comme des liens sans signal : `src/main.py`, `/home/moi/notes.md`. La docstring le dit déjà pour `README.md`.
- Un nom à emoji ou à point médian catalan (`i❤.test`, `l·l.test`) sort `unreadable` : annoncé pour l’emoji, et prudent.

---

# Premier avis, 22 décembre 2026 (les deux motifs sont levés ci-dessus)

REFUSÉE

## Motif 1 : un hôte de la liste de blocage passe en « no-signal »

Liste : `{"evil.test"}`. Sorties identiques en Python et en JavaScript.

| Entrée | Sortie obtenue | Sortie attendue |
|---|---|---|
| `Va voir ‘https://evil.test’ vite` | hôte `evil.xn--test-y96a`, `no-signal`, `nothing-matched` | hôte `evil.test`, `blocked` |
| `https://evil.test’` | idem | idem |
| `https://evil.test–merci` (tiret demi-cadratin) | hôte `evil.xn--testmerci-t89d`, `no-signal` | `blocked`, au pire `unreadable` |
| `https://evil.test` seul, ou entre « » (témoins) | `blocked` | conforme |

Le code retire « », “ ” et l’apostrophe droite, mais pas ‘ ’, que des claviers de téléphone et des traitements de texte posent d’office. L’apostrophe est prise pour une lettre du nom, l’hôte rendu n’existe pas, et la réponse est la plus rassurante des quatre. Il suffit d’ajouter un signe après l’adresse pour échapper à la liste, alors que le verdict dit « bloquez sur la liste ». Rien dans la page ne l’annonce. C’est réparable (R2, R5).

## Motif 2 : Python et JavaScript ne lisent pas le même hôte

Liste : `{"xn--strae-oqa.test", "192.168.1.1"}`.

| Entrée | Python | JavaScript | Attendu |
|---|---|---|---|
| `http://straße.test/login` | hôte `strasse.test`, `no-signal` | hôte `xn--strae-oqa.test`, `blocked` | `blocked` dans les deux |
| `http://192.168.001.001/` | hôte `192.168.001.001`, `no-signal` | hôte `192.168.1.1`, `blocked` | la même réponse dans les deux |
| `http://3232235777/a` | hôte `3232235777`, `no-signal` | hôte `192.168.1.1`, `blocked` | la même réponse dans les deux |

La fonction `parse` de Python se présente comme lisant l’adresse « as a browser reads it ». C’est faux pour `ß` : elle nomme un autre domaine que celui où mène le lien. La docstring annonce qu’un nombre écrit à la place d’un nom n’est pas vu ; c’est vrai en Python, faux en JavaScript.

## Exécuté

- `node scripts/test-snippets.mjs <id>` : vert. `check-figures`, `check-raisons` et `check-content` sont rouges dans le dépôt, mais aucune ligne ne vise cette fiche ; les autres contrôles de contenu sont verts. Zone d’essai exécutée en français et en anglais.
- Plus de soixante-dix messages à moi, dans les deux langages : ponctuation collée, Markdown, ports, identifiants avant « @ », barres inverses, accents. Hors des cas ci-dessus et de `faß.test`, même cause, sorties identiques.
- Point de rupture et témoin rejoués, exacts dans les deux langues.
- Sources ouvertes : Phishing.Database (MIT, mise à jour du 21 décembre 2026), Safe Browsing, URLhaus, norme URL, OWASP. Elles disent ce qu’on leur fait dire. Aucun lien frauduleux réel n’a été ouvert.

Le français et l’anglais disent la même chose.

## Remarques

- Sans `https://`, une adresse collée à un point, une barre ou un tiret n’est pas relevée du tout : `Votre colis attend...evil.test/suivi`, `voir/evil.test`, `-evil.test` rendent une liste vide. Avec une espace après les points, elle est bloquée. À corriger au passage, ou à dire dans la docstring.
- `https://evil.test|` (tableau) et une adresse entre accents graves sortent `unreadable` : prudent.

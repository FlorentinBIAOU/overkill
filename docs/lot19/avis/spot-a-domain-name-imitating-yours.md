ACCEPTÉE

# Seconde lecture, 22 décembre 2026, sur la correction 62afbd0

Je n’ai revu que le point refusé et ses effets, pas toute la fiche.

- **Point refusé, levé**, en Python et en JavaScript :
  - `banque-dupont.example/support <alerte@evil.test>` : hôte `evil.test`, `no-signal` ;
  - `https://banque-dupont.example/aide <alerte@evil.test>` : `unreadable` ;
  - `Service A/B <alerte@banque-dupont.test>` : `suspect`, `same-name`.
- **Recherche d’un autre contournement.** 60 000 textes tirés au hasard, faits de votre domaine et de signes de ponctuation, tous terminés par une adresse chez `evil.test` : aucun texte finissant par `<a@evil.test>` ne sort `yours`. Cinq autres sortent `yours` ; ils commencent par `https://banque-dupont.example`, avec l’arobase plus loin dans le lien. Aucun écart entre les deux langages.
- **Adresses ordinaires, toujours lues** : `Dupont, Marie <…>`, avec ou sans guillemets, `Achats/Ventes, Lyon <…>`, `C# & Co <…>`, `Une question ? <…>`, liens avec virgule, avec `/@marie`, avec identifiant et mot de passe.
- **Nouveaux refus de lire** : un lien sans `https://` qui contient une adresse (`site.test/?mail=a@b.test`, `site.test/@marie.durand`), et deux adresses dans un même texte. La docstring l’annonce, et la réponse est `unreadable`, jamais un accord. Aucune nouvelle fausse alerte trouvée.
- **Point de rupture réécrit** sur `banqve-dupont-securite.test` : rejoué, exact, témoin compris, et identique en français et en anglais. L’essai montre ce cas et celui de l’expéditeur, dans les deux langues.
- Mes deux remarques sont prises en compte dans la docstring. Tests de la fiche et contrôles du dépôt verts ; 75 lignes utiles en Python, soit le plafond.

## Remarque

- `A > B <a@banqve-dupont.test>` et `mailto:…?subject=Devis, svp` sortent `unreadable` alors qu’une seule adresse y figure. C’est rare et prudent.

---

# Premier avis, 22 décembre 2026 (refus, levé ci-dessus)

REFUSÉE

## Motif : un expéditeur frauduleux peut se faire déclarer « yours »

Domaine déclaré : `banque-dupont.example`. La fiche accepte la forme « Nom <adresse> », et ses tests l’exercent.

| Entrée | Sortie obtenue, Python et JavaScript | Sortie attendue |
|---|---|---|
| `banque-dupont.example/support <alerte@evil.test>` | `yours`, `your-domain`, hôte `banque-dupont.example` | hôte `evil.test`, `no-signal` ; au pire `unreadable` |
| `https://banque-dupont.example/aide <alerte@evil.test>` | `yours`, `your-domain` | idem |
| `banque-dupont.example <alerte@evil.test>` (témoin, sans barre) | hôte `evil.test`, `no-signal` | conforme |

Le nom affiché est écrit par l’expéditeur : une barre oblique suffit pour que l’adresse réelle ne soit plus lue. La réponse n’est pas un doute, c’est « C’est chez vous », la plus rassurante des quatre, et c’est l’usage annoncé (« a mail log »). Cela contredit aussi la règle écrite dans le code : ce qui précède le dernier « @ » n’est pas le site. Le relevé dit avoir corrigé un cas voisin ; celui-ci reste, à cause de la condition `"/" not in text` avant la lecture des chevrons.

La même condition rend illisible une adresse banale : `Service A/B <alerte@banque-dupont.test>` donne `unreadable`, au lieu de `suspect`, `same-name`.

## Exécuté

- `node scripts/test-snippets.mjs <id>` : vert. `check-figures`, `check-longueur-rupture`, `check-raisons`, `check-marquages`, `check-adaptateur`, `check-egress`, `check-chiffres-tenus` : verts. Zone d’essai exécutée en français et en anglais.
- Trente-huit adresses à moi, dans les deux langages : sorties identiques. `paypa1`, `rnicrosoft`, `0range`, `am-eli`, `micros0ft-support` sont signalés comme annoncé.
- Point de rupture et témoin rejoués, dans l’essai et dans les tests.
- Sources ouvertes : UTS #39 version 18.0.0, Chromium, dnstwist, PhishReplicant. Elles disent ce qu’on leur fait dire. dnstwist n’a pas été exécuté : le contenu de sa liste n’a donc pas été rejoué.

Le français et l’anglais disent la même chose.

## Remarques

- Deux changements à la fois ne donnent aucun signal : `banqve-dupont-securite.test`, `paypai-login.test`, `banque.dupont.test`, `banque-clupont.test`. Le point de rupture les couvre de justesse (« n’écrit pas votre nom ») ; une lettre changée plus un mot ajouté est courant et mériterait d’être cité.
- Un nom court contenu dans un mot courant est signalé : `caramelise.test` pour `ameli.example`.

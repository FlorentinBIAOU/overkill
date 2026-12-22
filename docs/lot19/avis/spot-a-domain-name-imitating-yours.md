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

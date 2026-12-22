ACCEPTÉE

# Relecture D, 22 décembre 2026

## Exécuté

- `node scripts/test-snippets.mjs <id>` : vert. `check-figures`, `check-raisons` et `check-content` sont rouges dans le dépôt, mais aucune ligne ne vise cette fiche ; les autres contrôles de contenu sont verts. Zone d’essai exécutée en français et en anglais.
- Vingt-cinq demandes à moi, dans un dossier jetable supprimé ensuite, dans les deux langages : décisions, raisons et contenus identiques.
  - Autorisées : chemins ordinaires, nom avec espaces, chemin absolu dans le dossier, lien interne, lien qui revient dans le dossier, `../projet/src/main.py`, fichier qui n’est pas en UTF-8 (octets rendus intacts).
  - Refusées : lien vers le fichier voisin, lien vers un lien, dossier lié à `/etc`, `retour/../secret.txt`, dossier voisin au nom plus long, lien physique, `/etc/passwd`, `/proc/self/environ` par un lien, `/dev/null`, `..`, `/`, `file:///etc/passwd`.
  - Aucune lecture hors du dossier obtenue.
- Point de rupture et témoin rejoués, dans l’essai et dans les tests : le script lancé lit bien le fichier voisin, la fonction refuse le même chemin.
- Sources ouvertes : les deux avis sur le serveur de fichiers MCP, Python `os.path`, Node 22 (permissions et fs), permissions de Claude Code, openat2, bubblewrap. Les phrases citées y sont.

La course entre le contrôle et l’ouverture, annoncée dans la docstring, n’a pas été essayée, ni Windows et macOS. Le verdict découle des tests. Le français et l’anglais disent la même chose.

## Remarque

- La note de l’essai précise en français que la raison affichée est celle de l’extrait, en anglais ; la version anglaise ne parle pas de cette raison. Sans conséquence.

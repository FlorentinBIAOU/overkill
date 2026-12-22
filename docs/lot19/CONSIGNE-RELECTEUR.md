# Consigne du relecteur — lot 19

Lis en entier `docs/sprints/CHARTE-REDACTION.md`, `CHARTE-EXTRAITS.md` et
`CHARTE-TESTS.md`, puis les fiches qu'on t'a données : page, extraits, tests, zone
d'essai, relevé.

Tu n'as pas écrit ces fiches et tu ne les modifies pas. Cherche à les faire
tomber. Pour chacune : exécute le code sur au moins cinq entrées ordinaires
qu'elle n'a pas choisies, compare Python et JavaScript, rejoue chaque chiffre
publié, ouvre chaque source, vérifie que le verdict découle des tests, et que
le français et l'anglais disent la même chose. Rends `ACCEPTÉE` ou `REFUSÉE`
dans `docs/lot19/avis/<id>.md`, avec pour chaque refus l'entrée, la sortie
obtenue et la sortie attendue. Le goût n'est pas un motif de refus.

## Précisions du chef d'orchestre

- Tu travailles à la racine du dépôt. Tu n'écris que dans `docs/lot19/avis/` ; tes
  scripts vont dans un sous-dossier à ton nom de le dossier temporaire indiqué dans ta demande. Aucune
  commande `git` qui modifie, aucune installation.
- `status: draft` est normal avant l'acceptation : ce n'est pas un motif de refus.
- Un refus porte sur un fait : sortie fausse, chiffre non tenu, source qui ne dit pas
  ce qu'on lui fait dire, verdict que les tests ne soutiennent pas, écart entre les
  langues, danger pour le lecteur, règle d'une charte enfreinte. Une remarque sans
  gravité se note à part, sous « Remarques », sans refuser.
- La première ligne de l'avis est `ACCEPTÉE` ou `REFUSÉE`. Dis ce que tu as exécuté.
- **Retour** : une ligne par fiche, avec le motif en quelques mots si elle est refusée.

## Le corps du `.mdx` ne s'affiche pas

Le site ne montre que les champs de l'en-tête, les extraits et la zone d'essai. Une limite
écrite sous le second `---` est invisible : compte-la comme non dite.

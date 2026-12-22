ACCEPTÉE

## Exécuté

- `node scripts/test-snippets.mjs <id>` : vert. `check-figures`, `check-longueur-rupture`, `check-raisons`, `check-marquages`, `check-adaptateur`, `check-egress`, `check-chiffres-tenus` : verts. Zone d’essai exécutée en français et en anglais.
- Quarante-quatre noms à moi, lus sur les vrais registres le 22 décembre 2026 (vingt sur npm, vingt-quatre sur PyPI), puis les mêmes réponses données aux deux langages : sorties identiques. Exemples : `expres` et `typescipt` à relire, `axois` et `crossenv` sans rien à installer, `reqeusts` inconnu de PyPI, `panda` proche de `pandas`, `langchain-community` archivé ou déprécié.
- Le client par défaut de JavaScript, sans double, sur cinq noms de la fiche : `express`, `react-codeshift`, `jwt`, `fitz`, `huggingface-cli`. Dates, âges et nombres de versions sont ceux que la fiche et l’essai donnent.
- Étude USENIX ouverte en entier : 2,23 millions, 440 445 (19,7 %), 43 % répétés dix fois, 13,4 % à une ou deux lettres, trois modèles sur quatre au-dessus de 75 %, biais de CodeLlama. Tout y est.
- Les autres sources répondent et disent ce qu’on leur fait dire, dont `min-release-age` chez npm et `--uploaded-prior-to` chez pip.

Le verdict découle des tests, et les deux langues disent la même chose.

## Remarques

- Sur ma connexion, lente, sept lectures npm sur vingt et une lecture PyPI sur vingt-quatre sont revenues en `registry-not-read`. La réponse reste prudente, mais seul le relevé parle de ce cas : une phrase dans la docstring aiderait.
- La phrase « pip install pyjwt » est sur la page d’installation de PyJWT, pas sur la page d’usage donnée en lien.
- La seule version de `react-codeshift` se décrit comme une réservation du nom contre la confusion de dépendances. La phrase de la fiche reste exacte.

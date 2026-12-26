# Remplacement de `gpt-4.1-mini` par `gpt-6-luna`

Mission du 25 décembre 2026, branche `remplacer-gpt-4-1-mini`. OpenAI arrête `gpt-4.1-mini` le 14 janvier 2027.

**L'appel réel n'a pas été essayé.** Aucune clé OpenAI n'a été utilisée. Les tests remplacent le fournisseur par un double local : ils prouvent la requête envoyée, pas la réponse de Luna.

## Ce qu'OpenAI écrit (pages lues le 25 décembre 2026)

| Point | Ce que dit la page |
|---|---|
| [Fiche de Luna](https://developers.openai.com/api/docs/models/gpt-6-luna) | Effort de raisonnement : `none`, `low`, `medium` (par défaut), `high`, `xhigh`, `max`. Chat Completions accepté, texte et image en entrée. 922 000 jetons en entrée au plus, 128 000 en sortie. |
| [Guide de GPT-6](https://developers.openai.com/api/docs/guides/latest-model/gpt-6-astra) | « When reasoning effort is not `none`, remove `temperature`, `top_p`, and `top_logprobs`. » |
| [Tarifs](https://developers.openai.com/api/docs/pricing) | Luna coûte quatre fois moins que l'ancien modèle en entrée, et un peu plus de trois fois moins en sortie. Au-delà de 272 000 jetons en entrée, la requête entière passe à un tarif plus élevé : deux fois pour l'entrée, une fois et demie pour la sortie. |

Il faut donc envoyer `reasoning_effort="none"` pour garder `temperature`. OpenAI n'écrit pas mot pour mot que Luna accepte `temperature` avec `none` : la phrase du guide le laisse entendre, seul un appel réel le confirmera.

**Kits cités.** `openai` 3.14.0 en Python et 7.15.0 en JavaScript ont été installés et appelés avec un transport local. Les deux connaissent la valeur `none` et envoient `temperature` et `reasoning_effort` tels quels.

## Ce qui a changé

- **24 fiches de `main`** : nouvel identifiant et `reasoning_effort` dans les extraits Python et JavaScript. Chaque test de l'adaptateur vérifie maintenant ce paramètre.
- **Fiche 42 (CV)** : même changement sur `lot19-cinquante-fiches`. Elle reste en brouillon.
- **`summarise-a-long-document`** : le plafond passe de 1 000 000 à 900 000 caractères, car Luna accepte moins de jetons en entrée. L'ancien commentaire affirmait qu'un jeton couvre toujours au moins un caractère ; c'est faux pour les emoji, la phrase est corrigée.
- **`turn-a-question-into-a-database-query`** : la source disait que le modèle d'exemple ne figurait pas au banc d'essai BIRD Mini-Dev. Luna y figure, avec 54 % de réponses justes. La fiche le dit. La source ne précise pas l'effort de raisonnement utilisé : avec `none`, le résultat peut être différent.
- **Images** : OpenAI ne publie pas encore les règles de taille propres à Luna. Celles de `gpt-5.6-luna` refuseraient une page A4 numérisée à 600 points par pouce, que l'ancien modèle réduisait. À vérifier lors du premier appel réel.
- **`answer-questions-from-an-internal-knowledge-base`** : la source sur l'arrêt est retirée.
- **Les 5 fiches de verdict N3** citent le guide d'OpenAI qui justifie `reasoning_effort`.
- **Latences** : inchangées. Ce sont des classes (« ~1 s », « >1 s »), et OpenAI ne publie pas de durée pour Luna.
- **Mesures** : aucune mesure publiée n'avait été faite avec `gpt-4.1-mini`.

## Pastilles de coût du niveau N3

La charte définit « modéré » comme la dizaine d'euros par million d'appels, et « élevé » comme la centaine ou plus. J'ai refait le calcul avec les tarifs de Luna, la longueur réelle des consignes et un texte ordinaire. La limite est placée vers 30, à mi-chemin entre 10 et 100 en ordre de grandeur. Ce sont des estimations, elles ne sont pas publiées.

| Fiche | Avant | Après | Estimation par million d'appels |
|---|---|---|---|
| `convert-messy-csv-to-clean-data` | élevé | modéré | environ 25 |
| `detect-language-of-text` | élevé | modéré | environ 25 |
| `detect-spam-in-contact-form` | élevé | modéré | environ 25 |
| `extract-dates-from-text` | élevé | modéré | environ 30 |
| `gauge-the-sentiment-of-a-customer-review` | élevé | modéré | environ 20 |
| `mask-personal-data-in-chat` | élevé | modéré | environ 20 |
| `moderate-user-comments` | élevé | modéré | environ 25 |
| `parse-address-into-fields` | élevé | modéré | environ 30 |
| `route-support-tickets` | élevé | modéré | environ 30 |
| `translate-interface-strings` | élevé | modéré | environ 15 |
| `extract-product-data-from-a-shop-page` | modéré | élevé | 90 à 170 : la page envoyée fait jusqu'à 6 000 caractères ; la pastille était déjà trop basse |
| `extract-structured-data-from-a-resume` (brouillon) | modéré | élevé | environ 150, même raison |

Deux fiches proches de la limite ne changent pas :

- `write-product-descriptions` reste « élevé » : environ 30 avec le petit produit du test, 60 à 70 avec une description et un dossier plus fournis.
- `extract-the-latest-reply-from-an-email-thread` reste « modéré » : de 27 à 56 selon la longueur du fil.

Les autres restent « élevé », parfois de peu, sauf `extract-amounts-and-currencies-from-text`, déjà « modéré ». L'exemple de la page d'accueil, qui reprend `mask-personal-data-in-chat`, passe aussi à « modéré ».

## Trois défauts

1. **`mask-personal-data-in-chat`** : « le 01/02/2026 14:30 » reste intact. Le défaut touchait aussi l'extrait Python ; les deux sont corrigés, avec un test chacun. Sans heure derrière la date, « 01/02/2026 14 » reste masqué : mieux vaut masquer à tort que laisser passer un numéro. Restent masquées à tort, comme avant : « 14.30 », « 14 heures », une date écrite avec des espaces, et une date placée juste après une heure en « :00 ».
2. **Pastille de coût sur les pages anglaises** : « négligeable », « modéré » et « élevé » deviennent « Negligible cost », « Moderate cost » et « High cost », les mots de la page de méthode. Des libellés existaient, mais leur clé était écrite sans accent. Les pages françaises ne changent pas : elles affichent toujours « modéré » et « élevé », alors que des libellés « Coûteux » et « Cher » avaient été prévus.
3. **Images de partage** : refaites en dernier. Neuf fichiers étaient périmés, pour trois fiches : `extract-fields-from-invoice`, `parse-address-into-fields` et, en anglais, `mask-personal-data-in-chat`.

## Relecture

Un relecteur neuf a d'abord refusé : le tarif de sortie augmente lui aussi au-delà de 272 000 jetons, et l'extrait n'en disait rien. Il a accepté après correction. Il a retiré `reasoning_effort` des 48 extraits, un par un : le test échoue 48 fois sur 48. Pour le masquage, 60 000 textes tirés au hasard donnent le même résultat en Python et en JavaScript.

**Test de durée.** Un test ancien de `mask-personal-data-in-chat` (JavaScript) échouait parfois, en local et une fois sur la CI de cette branche. Il chronomètre maintenant le meilleur de cinq essais au lieu d'un seul. Les deux seuils n'ont pas bougé. Sur cent lancements : un échec avant, aucun après.

## État final

- Contrôle complet en local : réussi. CI de la branche (`ee166fb`) : verte. Fusion dans `main` : `2008c55`, CI verte en 22 min 53 s.
- En ligne : les 24 fiches ouvertes en français et en anglais, soit 48 pages. Toutes affichent `gpt-6-luna` et `reasoning_effort`, aucune ne garde l'ancien modèle ni un coût en français sur une page anglaise. Les neuf images servies sont les nouvelles.
- La fiche 42 est corrigée sur `lot19-cinquante-fiches` (`4c34357`) et n'est pas publiée.

## À décider

1. Essayer un appel réel à Luna avec `temperature` et `reasoning_effort="none"`, avant le 14 janvier 2027 si possible.

## Suite du 26 décembre 2026

- **`turn-a-question-into-a-database-query` passe à `gpt-6.1-sol`** : 88 % sur BIRD Mini-Dev (SQLite), contre 54 % pour Luna. La page ne dit pas avec quel effort de raisonnement.
- **Réglages** : ce modèle refuse `none` et raisonne toujours ; il ne faut donc plus envoyer `temperature`. L'extrait envoie `reasoning_effort="medium"`, la valeur par défaut d'OpenAI, écrite pour qu'on puisse la changer.
- **Coût** : vingt fois le tarif de Luna, en entrée comme en sortie, plus les jetons de raisonnement, facturés en sortie. J'estime la dépense à plusieurs milliers d'euros par million de questions, sans l'avoir mesurée : la pastille reste « élevé », la plus haute de la charte.
- **Arctic-Text2SQL** : la fiche ne dit plus qu'il fait « plus d'erreurs » que N3, car BIRD-test et BIRD Mini-Dev sont deux jeux différents.
- **Pages françaises** : « modéré » et « élevé » restent, sur décision. Les libellés « Coûteux » et « Cher » avaient déjà quitté `src/i18n/fr.ts` avec la correction de la pastille ; il n'y avait plus rien à retirer.
- **Appel réel** : toujours pas essayé, faute de clé.

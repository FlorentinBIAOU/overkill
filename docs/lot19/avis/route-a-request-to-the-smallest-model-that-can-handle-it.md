REFUSÉE

Première lecture, 22 décembre 2026. Le code est juste. C’est la justification du verdict qui ne tient pas.

## Le verdict N0 tient-il ?

Pas tel qu’il est défendu. J’ai rejoué l’essai sur MMLU avec cinq autres coupes, puis avec moins de réponses notées. N0 et N1 reçoivent toujours les mêmes réponses. Coût moyen par question, erreurs payées :

| Réponses notées par modèle | Prix d’une erreur | Tout au petit | Tout au gros | N0 | N1 |
|---|---|---|---|---|---|
| 7 021 | 20 | 7,43 | 23,90 | 7,63 | 7,43 |
| 7 021 | 50 | 17,06 | 29,75 | 17,87 | 17,12 |
| 7 021 | 100 | 33,13 | 39,50 | 35,71 | 31,89 |
| 7 021 | 200 | 65,25 | 59,00 | 57,18 | 56,59 |
| 7 021 | 500 | 161,63 | 117,51 | 114,40 | 116,34 |
| 1 140 | 100 | 33,13 | 39,50 | 38,49 | 32,22 |
| 570 | 20 | 7,43 | 23,90 | 9,94 | 7,62 |
| 570 | 50 | 17,06 | 29,75 | 25,87 | 17,28 |
| 570 | 100 | 33,13 | 39,50 | 39,01 | 32,25 |
| 570 | 200 | 65,25 | 59,00 | 58,22 | 58,88 |
| 570 | 500 | 161,63 | 117,51 | 117,14 | 117,47 |

## Motif 1 : l’argument des sept mille réponses est faux

La fiche écrit que N1 « avait pour cela environ sept mille réponses notées par modèle, que peu d’équipes possèdent ». Le lecteur comprend que N0 s’en passe et que N1 perd son avantage avec peu de données.

- N0 avait exactement les mêmes sept mille réponses.
- Avec 570 réponses par modèle, l’avantage de N1 grandit pour les prix 20, 50 et 100 : à 100, l’écart passe de 3,82 à 6,76. Avec dix exemples par matière, la table envoie presque tout au gros modèle.
- N0 ne passe devant qu’à 200 et 500, et de peu.

Règle R4 : la fiche reproche à N1 un besoin que le niveau recommandé partage.

## Motif 2 : « tout au petit modèle » bat N0, et la fiche le tait

À 20, 50 et 100, envoyer tout au petit modèle coûte moins cher que la table recommandée, à toutes les tailles essayées. Cent est justement le prix du point de rupture, des « 20 matières » du verdict et de l’essai. Le relevé le dit (« “tout au petit” l’est aussi quand une erreur coûte 100 ou moins ») ; la page ne le dit pas. C’est la première question d’un lecteur : faut-il seulement aiguiller ? Règles R2 et R4.

## Motif 3 : « quatre prix d’erreur sur cinq » n’est dans aucun test

Le relevé l’écrit, ligne 11 : « mesurée hors dépôt ». La règle R12 demande une égalité stricte dans un test ou un ordre de grandeur, et T4 demande le test comparatif du verdict avec ses nombres. Le contrôle ne le voit pas parce que le nombre est en lettres. Le seul test où N1 et N0 se rencontrent porte sur des essais fabriqués, et N1 y gagne. « Un peu moins cher » est aussi faible : à 100, l’écart est d’environ un dixième.

## Motif 4 : le « 4 » du verdict compte une matière mal notée

| Entrée | Obtenu | Attendu |
|---|---|---|
| table MMLU, erreur à 200 | politique, marketing, religions et `high_school_mathematics` au petit modèle | 3 matières, ou l’anomalie dite |

En mathématiques, le gros modèle n’aurait que 8 bonnes réponses sur 270. Le relevé y voit « sans doute un défaut de lecture des réponses ». Cette matière est l’une des 4 à 200, et l’une des 20 à 100. La page publie les deux nombres sans le dire.

## Pour lever le refus

N0 peut rester le verdict, mais pour ce qui est démontré : il se lit, il se vérifie ligne à ligne, il ne se laisse pas dévier par le texte de la demande, il n’est jamais plus cher que « tout au gros » dans ces essais, et il passe devant quand l’erreur coûte cher. Il faut alors :

1. retirer l’argument des sept mille réponses, ou dire que N0 les avait aussi ;
2. dire que sous un certain prix d’erreur, « tout au petit » suffit et coûte moins ;
3. mettre la comparaison N0, N1 et « tout au petit » dans un test, ou l’écrire sans décompte ;
4. écarter la matière mal notée, ou la signaler.

Si l’auteur préfère juger sur le coût seul, ses propres données désignent N1 ou « tout au petit », pas N0.

## Exécuté

- `node scripts/test-snippets.mjs` : vert. Contrôles relancés sur une copie où la fiche est publiée : aucun problème pour elle.
- 48 demandes, dont 40 vraies questions, sur N0 et N1 dans les deux langages : mêmes choix, mêmes raisons, mêmes chances à trois décimales.
- Comptes de MMLU refaits : 57 matières, 234 et 216 en marketing, 776 sur 1 534 en droit, 20 et 4 matières. Trois fichiers retéléchargés, identiques à ceux du rédacteur.
- Sources ouvertes : RouteLLM (dernier changement en août 2024, clé OpenAI, routeur recommandé), LiteLLM (score par défaut, quinze jetons, listes en anglais), jeu de données, scikit-learn, trois articles. Elles disent ce que la fiche leur fait dire.
- L’essai est conforme à ses libellés.
- Non rejoué : l’essai sur les demandes ouvertes (`gpt4_dataset`), qui n’est cité que dans la docstring et le relevé.

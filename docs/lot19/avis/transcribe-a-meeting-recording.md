ACCEPTÉE

# transcribe-a-meeting-recording — avis de relecture

Deux affirmations publiées ne correspondent pas à ce que le relevé mesure. Le code, lui, a tenu.

## Motifs

1. **N1, `unavailable_reason` : « plus vite » / « faster », sans mesure.**
   - Entrée : la phrase « sur nos réunions de synthèse il fait aussi bien que Whisper, plus vite ».
   - Obtenu : le relevé compare les mots faux de Vosk et de Whisper, mais son tableau de latence ne porte que N0 et N2. Aucun temps de Vosk n'est écrit, dans le relevé ni ailleurs dans `docs/` ou `content/`. La ligne 10 des affirmations renvoie pourtant la « comparaison avec Vosk » au « relevé ci-dessus ».
   - Attendu : le temps de Vosk et celui de Whisper sur le même son, au relevé ; sinon retirer « plus vite » dans les deux langues.

2. **Verdict : « les lignes sans doute gardaient encore des mots faux, environ deux fois moins que les autres ».**
   - Entrée : la section « Vraies voix, phrases lues » du relevé.
   - Obtenu : la mesure porte sur des clips, « avec au moins un doute » (201 sur 1 168) contre « sans doute » (80 sur 1 040). Une ligne sans doute placée dans un clip douteux est comptée avec les douteuses. Rien n'est mesuré par ligne.
   - Attendu : parler d'enregistrements (« les phrases dont aucune ligne ne portait de doute »), ou mesurer par ligne. Même correction en anglais (« lines without a doubt »).

## Ce qui a été exécuté

- Tests de la fiche : verts, Python et JavaScript. Contrôles check-figures, longueur-rupture, raisons, chiffres-tenus, marquages, adaptateur, egress : verts. check-content signale seulement que l'essai vise une fiche non publiée, normal pour un brouillon.
- N0, treize entrées, sorties identiques dans les deux langages : forme Zoom (« Awa Diop: … ») en `\r\n`, Teams avec identifiants et réplique sur deux lignes, nom « Diop, Awa (Externe) », SRT avec couleur et position, SRT sans ligne vide, ligne vide dans une réplique, ligne vide après l'heure, entités HTML, sous-titres à mots datés, heure à un chiffre, texte sans heures, deux voix par réplique, heures sans millisecondes. 4 000 répliques en `\r\n` : 18 ms en JavaScript.
- N2, six entrées, **vrai ffmpeg et double pour whisper-cli** : m4a stéréo avec un silence, mp3 muet, faux mp4, deux heures de son, réponses datées après la fin du son. whisper-cli, les modèles et Vosk ne sont pas sur cette machine : ce que le moteur entend n'a pas été rejoué, seulement comparé au relevé.
- Chiffres vérifiés contre le relevé : Vosk 378 contre 281, soit environ un tiers de plus ; une heure en 768 et 806 s ; Amara.org sur le silence sans détection de voix, rien avec.
- Sources ouvertes, conformes : Teams, Graph, Zoom, whisper.cpp 1.9.6, fiche des modèles Whisper, Barański, Koenecke (1 %), AfricaNLP 2026 (Whisper small, 50 % puis 10 %), Vosk, npm (0.3.39, 24 mai 2022), OpenAI (25 Mo, arrêt le 26 février 2027). FLEURS et Piper : pages joignables, licences non relues.
- Accents d'Afrique : une seule affirmation, celle de l'étude citée, avec sa réserve. Rien sans source.
- Français et anglais : même contenu, erreurs des motifs comprises.

## Remarques, sans refus

- N0 : `<font color="#ffffff">Bonjour</font>` et `{\an8}` d'un SRT restent dans le texte ; `&#39;` et `&quot;` aussi. Aucun export de réunion trouvé qui en écrive.
- N0 : une ligne vide au milieu d'une balise de voix fait perdre la suite de la réplique sans avertissement. La norme WebVTT ferme bien la réplique à cet endroit.
- N0 : un nom écrit dans l'identifiant de la réplique (`1 "Awa Diop" (1234567)`) disparaît, speaker vide. Je n'ai pas pu confirmer par une source qu'un outil courant écrit cette forme.
- La docstring cite Zoom parmi les outils qui donnent souvent le nom ; des sites tiers montrent ses exports avec le nom dans le texte, donc `speaker` vide. Le cas est annoncé, sans dire que c'est celui de Zoom.
- N2, Python : si le moteur date une ligne plus de dix secondes après la fin du son (lignes 5–39,5 s puis 50,5–52 s, son de 40 s), `ValueError: max() iterable argument is empty` ; JavaScript rend `sound: false`. Entrée fabriquée, mais les deux langages divergent.

## Seconde lecture

ACCEPTÉE. Les motifs ci-dessus sont ceux de la première lecture ; ils sont levés.

- **Motif 1, levé.** « Plus vite » est retiré dans les deux langues, et la fiche dit que les temps n'ont pas été comparés. « Modèle plus petit » s'appuie sur la page de Vosk (41 Mo). « Plus lentement » est aussi retiré de la docstring N2.
- **Motif 2, levé.** Le verdict parle des enregistrements dont aucune ligne ne portait de doute, « en proportion » / « at about half the rate » : 80 sur 1 040 contre 201 sur 1 168. Français, anglais et relevé d'accord.
- **Exports SRT.** Neuf textes, sorties identiques en Python et en JavaScript : couleur, police, position, `&#39;` et `&quot;` nettoyés ; `{rires}` et `a < b` gardés. Nom dans le numéro de réplique et mots après une ligne vide : pertes désormais annoncées.
- **Ligne datée après la fin du son.** Python ne lève plus ; les deux langages rendent la même chose. Six essais avec le vrai ffmpeg et un double de whisper-cli : seule l'adresse mémoire citée dans un message d'erreur de ffmpeg diffère.
- Tests de la fiche : verts. Contrôles : verts, sauf check-figures, dont le seul signalement vise `fix-spelling-and-grammar/n3.js` (un `$1` de remplacement), hors de cette fiche.

Remarque, sans refus : les balises en capitales (`<FONT COLOR=red>`) et `&apos;` restent dans le texte.

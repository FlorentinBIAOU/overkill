# transcribe-a-meeting-recording — relevé

Verdict N2 (Whisper par whisper.cpp), `verification: stubbed` : dans les tests, ffmpeg et
whisper-cli sont un double local qui écrit le son et la réponse. N0 est `executed`. Les
deux extraits ont aussi tourné avec les vrais outils, hors dépôt, les 22 et 23 décembre 2026 :
whisper.cpp 1.9.6 compilé des sources, `ggml-small-q5_1.bin`, `ggml-silero-v6.2.0.bin`,
ffmpeg 7.1.1, huit cœurs, sans carte graphique, machine partagée avec d'autres travaux.
Aucun son ni modèle n'est commité.

## Sons d'essai

Voix de synthèse Piper 1.9.2 : siwis (CC BY 4.0) pour « A », upmc, seconde voix (CC BY-SA 4.0), pour « B ». Aucun
enregistrement de réunion réelle. Texte de référence de la réunion : « Bonjour à tous, merci
d'être là. On commence par le point sur le budget. / Le budget est tenu. Il reste douze mille
euros pour le dernier trimestre. / Très bien. Et la livraison du quatorze mars, est-ce qu'elle
tient toujours ? / Non, le fournisseur a demandé une semaine de plus. Je propose le vingt et un
mars. / D'accord, on retient le vingt et un mars. Qui prévient le client ? / Je m'en occupe
demain matin. »

Mots faux sur mots attendus. « 12 000 » pour « douze mille » compte comme faux, ce qui
pénalise Whisper et pas Vosk : lire les écarts, pas les taux.

## Dix entrées ordinaires (onze), modèle small

| Son | Whisper sans détection de voix | L'extrait N2 | Vosk small fr 0.22 |
|---|---|---|---|
| réunion nette, 28 s | 8/77 | 7/77 | 2/77 |
| 60 s de silence au milieu | 55/77, « Sous-titres réalisés par la communauté d'Amara.org », puis des répliques répétées | 9/77, trou signalé sans son | 2/77 |
| idem, léger bruit de fond | 19/77, « [Bruits de la foule] » | 9/77, une ligne de 60 s avec doute | 2/77 |
| 40 s de silence seul | « Sous-titres réalisés… » deux fois | rien, trou sans son | rien |
| 40 s de bruit seul | « (...) » | rien, trou avec son | rien |
| voix cinquante fois plus faible | 8/77 | 7/77 | 2/77 |
| bruit fort | 7/77 | 7/77 | 4/77, « deux mille euros » pour « douze mille » |
| noms : Aïssatou Diallo, Thiès, Yao Kouassi, Bouaké, BCEAO | 21/35 | 18/35, trois lignes sur trois avec doute | 16/35 |
| deux personnes à la fois | 17/77 | 19/77, **la phrase de B absente, aucun doute** | 19/77 |
| 30 s de musique d'attente | 8/77, « (musique) » | 8/77, trou avec son | 3/77 |
| « On valide ? / Oui. / Très bien, c'est noté. » | 1/8 | 1/8, « Oui » absent, doute | 1/8 |

Avec une seule voix (siwis), sans détection de voix, le silence de 60 s a fait perdre toute la
seconde moitié de la réunion, date retenue comprise (37/77) ; et « une semaine de puce » est
sorti pour « de plus », sûreté moyenne 0,95, donc sans doute.

Avec `names` (« Réunion avec Kossi, Adjoa, Aïssatou Diallo… BCEAO, francs CFA. ») : 12/35 sur les
noms. Kossi, Adjoa et Bouaké justes, « Aïssa to Diallo », et « l'ABC au » pour la BCEAO
**sans doute** : l'indication rend aussi le moteur plus sûr de ses erreurs. La docstring le dit.
Un premier essai avec `-mc 0`, contre les boucles, annulait l'indication : option retirée.

Modèle large-v3-turbo-q5_0 : meilleur sur les noms (16/35) et sur « Oui » (0/8), « Kossi » juste,
mais « à l'Abissi » pour la BCEAO sans doute, et la phrase « Le budget est tenu » perdue quand
les deux voix se couvrent. Même point de rupture.

Autres fichiers : vidéo MP4 et MP3 lus ; vidéo sans piste son, fichier texte et liste de lecture
.m3u8 vers une adresse : `TranscriptionFailed`, avec le message de ffmpeg. Trois passages du même
son sur la même machine rendent la même sortie.

## Vraies voix, phrases lues

FLEURS, français, jeu de test (CC BY 4.0) : les quatre-vingts premiers clips dont ni la référence ni
la sortie de Whisper ne contiennent de chiffre. Vosk : 378 mots faux sur 2 208. L'extrait N2 : 281 sur 2 208.
Clips avec au moins une ligne portant un doute : 201 mots faux sur 1 168 ; clips dont aucune ligne n'en porte : 80 sur
1 040. Le compte est par enregistrement ; rien n'a été mesuré par ligne. Ce sont des phrases lues, pas une réunion.

Le corpus African Accented French (OpenSLR 57, Apache 2.0) a été envisagé : la partie téléchargée ne
portait pas les textes de référence, aucune mesure. Sur ces accents, la fiche ne cite que l'étude
d'AfricaNLP 2026.

## Latence

| Niveau | Entrée | JavaScript | Python |
|---|---|---|---|
| N0 | 1 500 répliques | 3 à 9 ms | 7 ms |
| N2 | 28 s de son | 7 s | 7 s |
| N2 | 1 h de son (3 623 s) | 768 s | 806 s, avec `names` |

L'heure est la même réunion répétée 110 fois : en Python, avec `names`, 54 lignes sur 253 portent
« same text as the line before », ce qui est exact ici ; en JavaScript, 683 lignes, aucun doute.

Le temps de Vosk et celui du modèle large-v3-turbo n'ont pas été relevés : la fiche ne dit plus « plus vite » pour l'un ni
« plus lentement » pour l'autre. Les outils de ces essais ne sont plus sur la machine, rien n'a été remesuré.

## Correction du 23 décembre 2026

- N1 : « plus vite » retiré ; le modèle est dit plus petit, d'après la page de Vosk (41 Mo, contre plus de cent pour le fichier Whisper employé). Verdict : « les lignes sans
  doute » devient « les enregistrements dont aucune ligne ne portait de doute ».
- N2 : une ligne datée après la fin du son faisait lever Python et rendait « sans son » en JavaScript. Le trou s'arrête
  maintenant à la fin du son, dans les deux langages.
- N0 : couleur, position, `&quot;` et `&#39;` d'un SRT retirés ou lus. Nom dans le numéro de réplique et mots après une ligne
  vide : dits dans la docstring.
- Zoom : aucun exemple officiel trouvé ; trois sites tiers montrent le nom dans le texte (hellonod.app, meetwave.io,
  laxis.com, consultés ce jour). La docstring parle des « exemples que nous avons trouvés ».
- Dix-sept textes pour N0, et huit essais de N2 avec le vrai ffmpeg et un double de whisper-cli (m4a, mp3 muet) : sorties
  identiques dans les deux langages.

## Affirmations

| # | Où | Affirmation (citée) | Statut | Test |
|---|---|---|---|---|
| 1 | N0 breaking_point | « le code répond qu'il ne contient aucune ligne datée » | démontrée, avec témoin | test_point_de_rupture_sans_transcription…, test_point_de_rupture_temoin_lexport… |
| 2 | N0 docstring | un nom écrit dans le texte reste dans le texte ; SRT ; mots mal entendus ; répétitions ; nom dans le numéro ; mots après une ligne vide | démontrée | tests du même nom |
| 3 | N0 production | vide, `\r\n`, `\r`, BOM, NFD, emoji, 30 000 répliques, balises jamais fermées | démontrée | test_production_* |
| 4 | N2 breaking_point | la phrase disparaît, sans doute ni passage signalé | la sortie rejouée est celle relevée ; le code ne signale rien : démontré. Que le moteur la perde : relevé ci-dessus | test_point_de_rupture_deux_personnes… |
| 5 | N2 breaking_point | témoin : des noms mal entendus portent un doute | démontrée, sûreté relevée | test_point_de_rupture_temoin_des_mots… |
| 6 | N2 docstring | trois doutes, seuils ; trous avec ou sans son ; trous courts tus | démontrée, de part et d'autre de chaque seuil | tests du même nom |
| 7 | N2 commentaire | whisper-cli peut échouer et sortir avec zéro | relevé (fichier de détection de voix absent) ; traitement démontré | test_production_reponse_absente_ou_illisible |
| 8 | N2 production | muet, vide, fichier absent, commande absente ou en échec, octets mal encodés, ligne datée après la fin, deux heures | démontrée | test_production_* |
| 9 | verdict | sans export N0 ne rend rien et N2 un texte ; avec export seul N0 rend les noms | démontrée | test_verdict_* |
| 10 | verdict | Amara.org sur un silence, quart d'heure par heure, mots faux comparés à ceux de Vosk, enregistrements sans doute | relevé ci-dessus, hors tests | — |
| 11 | N2 commentaire | une liste de lecture ne va chercher aucune adresse | option transmise : démontrée ; refus constaté avec ffmpeg | test_lance_ffmpeg_puis_whisper… |

## Non testable, et pourquoi

Ce que le moteur entend : il n'est pas dans les tests. Les bruits d'une vraie salle, un accent, un
débit rapide n'ont pas été mesurés.

## Infirmé, et ce que le code fait réellement

Une première version signalait les lignes posées sur un silence. Avec la détection de voix, ce cas
ne s'est jamais produit : contrôle retiré, remplacé par la sûreté du moteur, qui a servi.

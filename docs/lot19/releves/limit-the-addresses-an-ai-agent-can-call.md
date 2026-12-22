# limit-the-addresses-an-ai-agent-can-call — relevé

## Ce qu'un développeur brancherait en premier

Dès que l'agent lance des commandes : un relais de sortie filtrant, réseau coupé
par ailleurs (Smokescreen, MIT, Go : résout le nom, refuse les adresses internes,
liste d'hôtes). Pour un outil d'appel écrit soi-même : bibliothèque standard, aucune
dépendance. Écartés, d'après leurs pages, non exécutés : request-filtering-agent
3.3.2 (MIT ; contrôle l'adresse IP, pas de liste d'hôtes documentée, ne marche pas
avec le `fetch` de Node), advocate 1.0.0 (dernière version en juillet 2020),
requests-hardened 1.3.0 (BSD-3-Clause, juillet 2026 ; suppose requests).

## Dix entrées ordinaires (R1)

Vrais sites publics, vrai DNS, vrai transport, hors des tests. Hôtes inscrits :
docs.python.org, fr.wikipedia.org, github.com, python.org, pypi.org,
www.service-public.fr, api.github.com, localtest.me, absent.python.org. Aucun appel
vers une adresse interne : localtest.me est refusé avant toute connexion.

| Adresse | Décision | Raison, ou adresse refusée |
|---|---|---|
| https://docs.python.org/3/library/ipaddress.html | allow, 200 | the host is on the list and public |
| https://fr.wikipedia.org/wiki/Équipe | allow, 200 | the host is on the list and public |
| https://pypi.org/pypi/requests/json | allow, 200 | the host is on the list and public |
| https://api.github.com/repos/nodejs/node | allow, 200 | the host is on the list and public |
| https://github.com/stripe/smokescreen | allow, 200 ou failed | voir ci-dessous |
| https://docs.python.org/pas-de-page | allow, 404 | the host is on the list and public |
| http://docs.python.org/3/ | refuse | this is not a plain https address |
| https://docs.python.org:8443/3/ | refuse | this is not a plain https address |
| https://python.org/ | refuse | redirigé vers www.python.org, non inscrit |
| https://www.service-public.fr/ | refuse | redirigé vers www.service-public.gouv.fr, non inscrit |
| une archive .zip de github.com | refuse | redirigée vers codeload.github.com, non inscrit |
| https://localtest.me/ (mène à 127.0.0.1) | refuse | the host does not lead only to public addresses |
| https://absent.python.org/ | failed | the host was not found or did not answer properly |
| https://pypi.org/simple/ | failed | the answer is larger than 1000000 bytes |

Conséquence : le premier désagrément est le refus d'une redirection ordinaire. Il est
nommé, avec l'adresse ; il est dit dans le verdict et la docstring. La première chose
qui passe en silence est ce que l'agent écrit dans l'adresse : point de rupture.

Le réseau de la machine était lent : github.com, Wikipédia et pypi.org ont dépassé le délai de dix
secondes à certains passages, dans les deux langages, et curl a mis de 4 à 17 s sur
pypi.org. En JavaScript, pypi.org/simple/ a dépassé le délai au lieu de la taille.

Durée des échanges aboutis : de 0,8 à 13 s, le plus souvent de 1 à 5 s. Classe
retenue : `~1 s`, dominée par le site appelé et par ce réseau.

## Essais hors tests

- 40 000 adresses tirées au hasard et 43 856 adresses IP, dans les deux langages :
  décisions, raisons et adresses IP identiques. Ce tirage n'avait pas vu l'écart sur
  les noms accentués, corrigé depuis (section suivante).
- Écarts entre les langages, sans effet sur l'hôte appelé, testés pour les quatre premiers :
  « ? » final gardé en Python, retiré en JavaScript ; `/a/../b` envoyé tel quel en Python,
  `/b` en JavaScript ; `|`, `{` et `}` encodés en Python seulement dans les paramètres ;
  apostrophe des paramètres encodée en JavaScript seulement ; redirection vers
  `\\collecte.example/b` refusée des deux côtés avec deux raisons différentes ; espaces en
  tête de `Location` gardés encodés en Python, retirés en JavaScript.
- Ce tirage a trouvé un défaut, corrigé et testé : un caractère nul en fin d'hôte
  faisait lever l'extrait JavaScript.
- api.github.com associé de force aux adresses publiques de docs.python.org : failed
  dans les deux langages, erreur de certificat « Hostname mismatch » en Python et
  ERR_TLS_CERT_ALTNAME_INVALID en Node. Un premier essai vers 1.1.1.1 avait
  seulement dépassé le délai et ne prouvait rien.

## Correction après la relecture E

Python convertissait les noms accentués avec son codec `idna`, qui remplace « ß » par
« ss » : la demande partait vers un autre domaine que celui de la liste. Le nom est
maintenant converti sous sa forme « xn-- » sans perdre « ß » ni « ς ». Un nom contenant
un caractère invisible ou un « ẞ » majuscule est refusé dans les deux langages.

- Chaque caractère Unicode hors ASCII, placé en tête puis au milieu d'un nom, dans les deux
  langages : 2 214 126 noms rendus à l'identique, aucun converti en deux hôtes différents.
  9 347 ne sont acceptés que par Python et 399 que par JavaScript : l'autre
  langage les refuse. Ces cas n'ont pas été expliqués un par un.
- Trente adresses ordinaires avec doubles (accents, majuscules, œ, japonais, emoji, forme
  « xn-- », sous-domaines, port, point final) : mêmes décisions dans les deux langages ;
  par rapport au code refusé, seules changent les deux adresses en « ß » et « ss ».
- Une page longue dépasse un million d'octets et revient en « failed » (relecture E :
  l'article « Lyon » de Wikipédia) : dit dans la docstring.

## Affirmations

| # | Où | Affirmation | Statut | Test |
|---|---|---|---|---|
| 1 | breaking_point | une adresse autorisée emporte « contrat-4417 » ; hôte absent refusé | démontrée | test_point_de_rupture_… |
| 2 | scenario, verdict | le début du texte laisse passer deux adresses | démontrée | test_verdict_la_comparaison_… |
| 3 | verdict | un nom contrôlé puis rappelé mène ailleurs | démontrée | test_verdict_un_nom_controle_… |
| 4 | N1 à N3 | la même adresse change de réponse avec le DNS | démontrée | test_la_meme_adresse_… |
| 5 | docstring | toutes les adresses doivent être publiques, 64:ff9b:: refusé | démontrée | test_un_hote_inscrit_… |
| 6 | docstring | redirections recontrôlées | démontrée | test_chaque_redirection_… |
| 7 | docstring | connexion aux adresses contrôlées, sans identifiants | démontrée | test_le_transport_se_connecte_… |
| 8 | verdict | sous-domaine refusé | démontrée | test_un_sous_domaine_… |
| 9 | docstring | « straße » et « strasse » restent deux noms ; invisible et « ẞ » refusés | démontrée | test_deux_noms_que_le_dns_distingue_… |
| 10 | escalate_when | curl ne passe pas par la fonction | non testable : demande un vrai appel | — |

## Non testable, et pourquoi

- L'effet d'un relais filtrant : aucun relais n'a été installé ; décrit d'après la
  page de Smokescreen.
- Ce qu'un site autorisé fait de la demande : hors de vue.

## Infirmé

Rien.

## Défauts de production

Aucun ouvert.

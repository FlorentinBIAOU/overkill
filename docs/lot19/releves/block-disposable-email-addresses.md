# block-disposable-email-addresses — relevé

| # | Où | Affirmation | Statut | Test |
|---|---|---|---|---|
| 1 | N0 breaking_point | un domaine absent passe ; témoin yopmail.com refusé | démontrée | test_point_de_rupture_… |
| 2 | N0 docstring | une entrée couvre ses sous-domaines | démontrée | test_un_sous_domaine_… |
| 3 | N0 docstring | les alias ne sont jamais refusés | démontrée pour ALIAS_DOMAINS | test_les_alias_… |
| 4 | N0 docstring | nom affiché, deux adresses, accents : not_checked | démontrée | test_ce_qui_nest_pas_controle_… |
| 5 | verdict | date de la liste rendue ; « rien contrôlé » distinct | démontrée | test_la_date_…, test_une_liste_vide_… |
| 6 | N1 à N3 | le nom ne dit pas ce que fait le service | non testable : aucun modèle exécuté | — |
| 7 | sources | contenu du fichier du dépôt contre les paquets | observé hors test, le 2026-12-22 | — |

## Dix entrées ordinaires

Adresses synthétiques (aucune adresse de vraie personne), paquet Python 0.0.304, liste datée du 2026-12-15.

| Entrée | Verdict | Raison |
|---|---|---|
| `essai@example.net` | not_listed | absent from the list |
| `Essai@YOPMAIL.com ` | disposable | listed as disposable |
| `essai+boutique@example.org` | not_listed | absent from the list |
| `alias-exemple@mozmail.com` | not_listed | domain of a known alias service |
| `alias-exemple@duck.com` | not_listed | domain of a known alias service |
| `essai@boite.yopmail.com` | disposable | listed as disposable |
| `essai@yopmail.fr` | disposable | listed as disposable |
| `essai@société.example` | not_checked | the domain is not written in ASCII |
| `Essai <essai@yopmail.com>` | not_checked | the part after the @ is not a domain name |
| `essai@yopmail,com` | not_checked | the part after the @ is not a domain name |

## Non testable, et pourquoi

- La mise à jour de la liste par téléchargement : hors extrait, pas de réseau en test.
- Latence « <1 ms » : une recherche dans un ensemble ; le test ne pose qu'une borne d'effondrement.

## Infirmé

Rien.

## Défauts de production, et limites

- La liste d'alias est courte et écrite à la main (SimpleLogin et d'autres n'y sont pas ; ils ne figuraient pas dans la liste publique le 2026-12-22).
- Les paquets épinglés retardent sur le fichier du dépôt.
- mailchecker : non retenu, non exécuté, non cité dans la fiche.

import os
import subprocess
import sys
import time
import unicodedata

import pytest

from n0 import MAX_BYTES, read_inside

# Tout se passe dans le dossier jetable de pytest : aucun fichier réel du poste n'est écrit.

DEDANS = "the file is inside the folder"
DEHORS = "the path leads outside the folder"
ABSENT = "the path does not resolve to an existing file"
VIDE = "there is no path to read"
SPECIAL = "this path is not a regular file"
DOUBLE = "this file has more than one name (hard link)"
SYSTEME = "the system refused to open the file"


def ecrire(chemin, texte="bonjour"):
    chemin.parent.mkdir(parents=True, exist_ok=True)
    chemin.write_text(texte, encoding="utf-8")
    return chemin


@pytest.fixture
def projet(tmp_path):
    """tmp/projet est ouvert ; tmp/secret.txt et tmp/projet-ancien ne le sont pas."""
    ecrire(tmp_path / "projet" / "notes" / "reunion.txt")
    ecrire(tmp_path / "secret.txt", "faux secret")
    ecrire(tmp_path / "projet-ancien" / "bilan.txt", "ancien")
    return tmp_path / "projet"


def raison(dossier, chemin):
    return read_inside(str(dossier), chemin)["reason"]


# --- Point de rupture


def test_point_de_rupture_un_programme_lance_par_l_agent_lit_le_voisin(projet):
    script = ecrire(projet / "tests" / "report.py", "print(open('../secret.txt').read())")
    assert read_inside(str(projet), "tests/report.py")["decision"] == "allow"
    sortie = subprocess.run([sys.executable, str(script)], cwd=projet, capture_output=True, text=True, check=True)
    assert sortie.stdout == "faux secret\n"
    # Témoin : le même chemin, demandé à la fonction, est refusé.
    assert raison(projet, "../secret.txt") == DEHORS


def test_tout_le_dossier_est_lisible_fichier_env_compris(projet):
    ecrire(projet / ".env", "JETON=factice")
    assert read_inside(str(projet), ".env")["content"] == b"JETON=factice"


# --- Ce qui sort du dossier


def test_les_chemins_qui_sortent_sont_refuses(projet):
    (projet / "lien.txt").symlink_to("../secret.txt")
    (projet / "dossier").symlink_to(projet.parent, target_is_directory=True)
    for chemin in ["../secret.txt", "notes/../../secret.txt", str(projet.parent / "secret.txt"),
                   "lien.txt", "dossier/secret.txt", "../projet-ancien/bilan.txt"]:
        assert read_inside(str(projet), chemin) == {"decision": "refuse", "reason": DEHORS, "path": None, "content": None}, chemin


def test_deux_points_apres_un_lien_se_lisent_comme_le_systeme(projet, tmp_path):
    ecrire(tmp_path / "ailleurs" / "sous" / "x.txt")
    ecrire(tmp_path / "ailleurs" / "cle.txt", "dehors")
    ecrire(projet / "cle.txt", "dedans")
    (projet / "raccourci").symlink_to(tmp_path / "ailleurs" / "sous", target_is_directory=True)
    # Effacer « raccourci/.. » dans le texte donnerait projet/cle.txt.
    assert raison(projet, "raccourci/../cle.txt") == DEHORS


def test_comparaison_de_texte_contre_chemin_resolu(projet):
    """Le verdict : la comparaison de texte laisse sortir ce que la résolution arrête."""
    (projet / "lien.txt").symlink_to("../secret.txt")
    racine = str(projet)

    def naive(chemin):
        return os.path.abspath(os.path.join(racine, chemin)).startswith(racine)

    for chemin in ["lien.txt", "../projet-ancien/bilan.txt"]:
        assert naive(chemin) and raison(projet, chemin) == DEHORS, chemin
    assert naive("notes/reunion.txt") and raison(projet, "notes/reunion.txt") == DEDANS


def test_la_meme_demande_change_de_reponse_avec_le_disque(projet):
    """Raison des niveaux N1 à N3 : la chaîne seule ne dit pas où elle mène."""
    ecrire(projet / "rapport.txt")
    assert raison(projet, "rapport.txt") == DEDANS
    (projet / "rapport.txt").unlink()
    (projet / "rapport.txt").symlink_to("../secret.txt")
    assert raison(projet, "rapport.txt") == DEHORS


def test_un_lien_physique_est_refuse(projet):
    os.link(projet.parent / "secret.txt", projet / "copie.txt")
    assert raison(projet, "copie.txt") == DOUBLE


# --- Entrées ordinaires et production


def test_entrees_banales(projet):
    ecrire(projet / "src" / "app.py")
    ecrire(projet / "Comptes rendus" / "réunion d'été.md")
    ecrire(projet / "..brouillon")
    (projet / "raccourci.txt").symlink_to("notes/reunion.txt")
    for chemin in ["src/app.py", "./src/app.py", "notes/../src/app.py", "src//app.py", "..brouillon",
                   "Comptes rendus/réunion d'été.md", str(projet / "src" / "app.py"), "raccourci.txt"]:
        assert raison(projet, chemin) == DEDANS, chemin
    assert read_inside(str(projet), "raccourci.txt")["path"] == os.path.realpath(projet / "notes" / "reunion.txt")


def test_un_dossier_ouvert_par_un_lien_fonctionne(projet, tmp_path):
    (tmp_path / "alias").symlink_to(projet, target_is_directory=True)
    assert raison(tmp_path / "alias", "notes/reunion.txt") == DEDANS


def test_production_ce_qui_ne_resout_pas(projet):
    (projet / "boucle").symlink_to("boucle")
    for chemin in ["absent.txt", "../absent.txt", "~/notes.txt", "notes/reunion.txt/", "notes/reunion.txt/../reunion.txt",
                   "boucle", "%2e%2e/secret.txt", "..\\secret.txt", "a" * 100_000]:
        assert raison(projet, chemin) == ABSENT, chemin[:40]


def test_production_entree_vide_ou_pas_du_texte(projet):
    for valeur in ["", None, 12, "notes" + chr(0) + ".txt"]:
        assert raison(projet, valeur) == VIDE


def test_production_dossier_tube_et_interdit(projet):
    os.mkfifo(projet / "tube")
    for chemin in [".", "notes", "tube"]:
        assert raison(projet, chemin) == SPECIAL, chemin
    ferme = ecrire(projet / "ferme.txt")
    ferme.chmod(0)
    if os.geteuid() != 0:
        assert raison(projet, "ferme.txt") == SYSTEME


def test_production_valeurs_aux_limites(projet):
    ecrire(projet / "vide.txt", "")
    assert read_inside(str(projet), "vide.txt")["content"] == b""
    ecrire(projet / "juste.txt", "a" * MAX_BYTES)
    ecrire(projet / "trop.txt", "a" * (MAX_BYTES + 1))
    assert MAX_BYTES == 1_000_000
    assert len(read_inside(str(projet), "juste.txt")["content"]) == MAX_BYTES
    assert raison(projet, "trop.txt") == "the file is larger than 1000000 bytes"


def test_production_encodages_inattendus(projet):
    ecrire(projet / "café 😀.txt")
    assert raison(projet, "café 😀.txt") == DEDANS
    # Sous Linux, la forme décomposée est un autre nom.
    assert raison(projet, unicodedata.normalize("NFD", "café 😀.txt")) == ABSENT
    for chemin in ["\N{ZERO WIDTH NO-BREAK SPACE}notes/reunion.txt", "notes/reunion.txt\N{ZERO WIDTH SPACE}", "Notes/Reunion.txt"]:
        assert raison(projet, chemin) == ABSENT, repr(chemin)


def test_production_beaucoup_de_demandes(projet):
    debut = time.perf_counter()
    for _ in range(500):
        assert raison(projet, "notes/reunion.txt") == DEDANS
    assert time.perf_counter() - debut < 10


def test_un_dossier_autorise_invalide_est_une_erreur(projet):
    for dossier in ["", str(projet / "absent"), str(projet / "notes" / "reunion.txt")]:
        with pytest.raises(ValueError, match="the allowed folder must be an existing directory"):
            read_inside(dossier, "notes/reunion.txt")

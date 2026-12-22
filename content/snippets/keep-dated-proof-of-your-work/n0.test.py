import hashlib
import json
import os
import subprocess
import time
import unicodedata
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

import pytest

from fixtures import AUTRE_RACINE, NOTE, POEME, PREUVES, RACINE
from n0 import check_proof, stamp

DATE = "2026-12-22T21:37:22Z"
CONFIG = """
[req]
distinguished_name = dn
prompt = no
[dn]
CN = Autorite d'essai
[leaf]
extendedKeyUsage = critical,timeStamping
[tsa]
default_tsa = t
[t]
serial = {0}/serial
default_policy = 1.2.3.4
digests = sha256
signer_digest = sha256
ess_cert_id_alg = sha256
"""


def deposer(dossier, contenu, preuve=PREUVES["note"], racine=RACINE, nom="travail.txt"):
    chemins = [dossier / nom, dossier / "preuve.tsr", dossier / "racine.pem"]
    chemins[0].write_bytes(contenu if isinstance(contenu, bytes) else contenu.encode())
    chemins[1].write_bytes(preuve)
    chemins[2].write_text(racine)
    return chemins


def verifier(dossier, *args, **kwargs):
    rapport = check_proof(*deposer(dossier, *args, **kwargs))
    return rapport["decision"], rapport["stamped_at"]


@pytest.fixture
def autorite(tmp_path):
    """Double de l'autorité : une vraie signature RFC 3161, faite sur place avec OpenSSL."""
    dossier = tmp_path / "autorite"
    dossier.mkdir()
    (dossier / "c.cnf").write_text(CONFIG.format(dossier))
    cle, certificat, config = dossier / "cle.pem", dossier / "certificat.pem", dossier / "c.cnf"
    subprocess.run(["openssl", "req", "-x509", "-newkey", "ec", "-pkeyopt", "ec_paramgen_curve:P-256", "-nodes",
                    "-keyout", cle, "-out", certificat, "-days", "2", "-config", config, "-extensions", "leaf"],
                   check=True, capture_output=True)

    def repondre(url, demande):
        repondre.demandes.append((url, demande))
        (dossier / "q").write_bytes(demande)
        subprocess.run(["openssl", "ts", "-reply", "-queryfile", dossier / "q", "-signer", certificat, "-inkey", cle,
                        "-config", config, "-out", dossier / "r"], check=True, capture_output=True)
        return (dossier / "r").read_bytes()

    repondre.demandes, repondre.racine = [], certificat
    return repondre


def test_point_de_rupture_le_poeme_d_un_autre_est_confirme(tmp_path):
    """Un poème de Verlaine recopié reçoit la même preuve que votre propre texte."""
    assert verifier(tmp_path, POEME, PREUVES["poeme"]) == ("confirmed", DATE)
    assert verifier(tmp_path, NOTE, PREUVES["note"]) == ("confirmed", DATE)


def test_point_de_rupture_temoin_une_virgule_de_plus_est_refusee(tmp_path):
    assert verifier(tmp_path, POEME.replace("violons", "violons,"), PREUVES["poeme"]) == ("other-content", None)


def test_une_date_de_commit_et_une_date_de_fichier_se_choisissent(tmp_path):
    """scenario : les deux dates s'écrivent en une commande."""
    choisie = "2001-01-01T00:00:00+00:00"
    env = {**os.environ, "GIT_AUTHOR_DATE": choisie, "GIT_COMMITTER_DATE": choisie,
           "GIT_CONFIG_GLOBAL": os.devnull, "GIT_CONFIG_NOSYSTEM": "1"}
    git = ["git", "-C", tmp_path, "-c", "user.name=Essai", "-c", "user.email=essai@example.com"]
    subprocess.run([*git, "init", "-q"], check=True, env=env)
    subprocess.run([*git, "commit", "-q", "--allow-empty", "-m", "essai"], check=True, env=env)
    lu = subprocess.run([*git, "log", "-1", "--format=%at %ct"], check=True, env=env, capture_output=True, text=True)
    assert lu.stdout.strip() == "978307200 978307200"
    fichier = tmp_path / "note.txt"
    fichier.write_text(NOTE)
    os.utime(fichier, (978307200, 978307200))
    assert fichier.stat().st_mtime == 978307200


def test_aller_retour_seule_l_empreinte_part(tmp_path, autorite):
    travail = tmp_path / "Été, projet secret.txt"
    travail.write_text(NOTE)
    avant = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    rapport = stamp(travail, autorite.racine, "https://autorite.example.com/tsr", autorite)
    assert rapport["decision"] == "stamped"
    (tmp_path / "p.tsr").write_bytes(rapport["proof"])
    relu = check_proof(travail, tmp_path / "p.tsr", autorite.racine)
    assert relu["decision"] == "confirmed"
    assert avant <= relu["stamped_at"] <= datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    [(url, demande)] = autorite.demandes
    assert url == "https://autorite.example.com/tsr"
    assert hashlib.sha256(NOTE.encode()).digest() in demande
    assert b"secret" not in demande and "réunion".encode() not in demande
    assert len(demande) < 100  # l'empreinte et un numéro tiré au hasard, rien de plus


def test_certificat_expire_confirme_a_la_date_de_la_preuve(tmp_path):
    assert verifier(tmp_path, NOTE, PREUVES["expiree"]) == ("confirmed-as-of-then", DATE)
    assert verifier(tmp_path, POEME, PREUVES["expiree"]) == ("other-content", None)


def test_empreintes_sha512_lue_et_sha1_refusee(tmp_path):
    assert verifier(tmp_path, NOTE, PREUVES["sha512"]) == ("confirmed", DATE)
    assert verifier(tmp_path, POEME, PREUVES["sha512"]) == ("other-content", None)
    assert verifier(tmp_path, NOTE, PREUVES["sha1"]) == ("weak-fingerprint", None)


def test_sans_chemin_vers_la_racine_rien_n_est_confirme(tmp_path):
    assert verifier(tmp_path, NOTE, racine=AUTRE_RACINE) == ("not-verified", None)
    assert verifier(tmp_path, POEME, racine=AUTRE_RACINE) == ("not-verified", None)
    assert verifier(tmp_path, NOTE, racine="pas un certificat") == ("not-verified", None)
    assert verifier(tmp_path, NOTE, PREUVES["sansCertificat"]) == ("not-verified", None)
    abimee = PREUVES["note"][:-1] + bytes([PREUVES["note"][-1] ^ 1])
    assert verifier(tmp_path, NOTE, abimee) == ("not-verified", None)


def test_production_une_date_ecrite_hors_signature_n_est_pas_rendue(tmp_path):
    """Le texte de statut d'une réponse n'est pas signé : il ne choisit ni la date, ni l'algorithme."""
    def seq(balise, corps):
        assert len(corps) < 128
        return bytes([balise, len(corps)]) + corps
    texte = b"x\nTime stamp: Jan  1 00:00:00 2001 GMT\nHash Algorithm: md5\n"
    statut = seq(0x30, bytes([2, 1, 0]) + seq(0x30, seq(0x0C, texte)))
    honnete = PREUVES["note"]
    assert honnete[:2] == bytes([0x30, 0x82]) and honnete[4:9] == bytes([0x30, 3, 2, 1, 0])
    corps = statut + honnete[9:]
    forgee = bytes([0x30, 0x82]) + len(corps).to_bytes(2, "big") + corps
    assert verifier(tmp_path, NOTE, forgee) == ("confirmed", DATE)


def test_production_preuve_illisible(tmp_path):
    for octets in (b"", b"<html>503 Service Unavailable</html>", bytes([0x30, 0x82, 255, 255]) * 50, PREUVES["note"][:200]):
        assert verifier(tmp_path, NOTE, octets) == ("proof-not-read", None)


def test_production_vide_absent_ou_dossier(tmp_path, autorite):
    vide = tmp_path / "vide.txt"
    vide.write_bytes(b"")
    assert stamp(vide, autorite.racine, send=autorite) == {"decision": "empty-file", "proof": None}
    assert autorite.demandes == []
    assert verifier(tmp_path, b"") == ("other-content", None)
    chemins = deposer(tmp_path, NOTE)
    for rang in range(3):
        for mauvais in (tmp_path / "absent", tmp_path):
            with pytest.raises(OSError):
                check_proof(*[mauvais if i == rang else c for i, c in enumerate(chemins)])
    for mauvais in (tmp_path / "absent", tmp_path):
        with pytest.raises(OSError):
            stamp(mauvais, autorite.racine, send=autorite)


def test_sans_reponse_utilisable_pas_de_preuve(tmp_path, autorite):
    travail = tmp_path / "travail.txt"
    travail.write_text(NOTE)

    def panne(url, demande):
        raise TimeoutError("l'autorité ne répond pas")

    assert stamp(travail, autorite.racine, send=panne) == {"decision": "service-not-read", "proof": None}
    refus = {"decision": "reply-not-verified", "proof": None}
    ancienne = stamp(travail, autorite.racine, send=autorite)["proof"]
    racine = tmp_path / "racine.pem"
    racine.write_text(RACINE)
    assert stamp(travail, autorite.racine, send=lambda url, demande: ancienne) == refus  # rejouée
    assert stamp(travail, racine, send=lambda url, demande: PREUVES["poeme"]) == refus  # autre fichier
    assert stamp(travail, racine, send=autorite) == refus  # autre racine
    assert stamp(travail, autorite.racine, send=lambda url, demande: b"<html>") == refus
    assert stamp(travail, autorite.racine, send=lambda url, demande: b"") == refus


def test_production_les_memes_mots_dans_d_autres_octets(tmp_path):
    """Réenregistrer peut changer les octets : la preuve ne couvre plus le fichier."""
    for contenu in (NOTE + "\n", chr(0xFEFF) + NOTE, unicodedata.normalize("NFD", NOTE), NOTE.encode("cp1252")):
        assert verifier(tmp_path, contenu) == ("other-content", None)


def test_production_noms_de_fichier(tmp_path):
    for nom in ("Été à la plage.txt", unicodedata.normalize("NFD", "Élan.txt"), "logo 🚀 final.txt", "-data", "a;b $(c).txt"):
        assert verifier(tmp_path, NOTE, nom=nom) == ("confirmed", DATE)


def test_production_gros_fichier(tmp_path, autorite):
    debut = time.monotonic()
    travail = tmp_path / "video.bin"
    travail.write_bytes(bytes(60_000_000))
    assert stamp(travail, autorite.racine, send=autorite)["decision"] == "stamped"
    assert len(autorite.demandes[0][1]) < 100
    assert verifier(tmp_path, bytes(60_000_000)) == ("other-content", None)
    assert time.monotonic() - debut < 30


def test_le_client_par_defaut_envoie_la_demande_et_rien_d_autre(tmp_path, autorite, monkeypatch):
    vus = []

    class Reponse:
        def __init__(self, octets):
            self.octets = octets

        def __enter__(self):
            return self

        def __exit__(self, *_):
            return False

        def read(self):
            return self.octets

    def ouvrir(demande, timeout):
        vus.append((demande.full_url, demande.get_method(), demande.get_header("Content-type"), timeout))
        return Reponse(autorite("", demande.data))

    monkeypatch.setattr(urllib.request, "urlopen", ouvrir)
    travail = tmp_path / "travail.txt"
    travail.write_text(NOTE)
    assert stamp(travail, autorite.racine)["decision"] == "stamped"
    assert vus == [("http://timestamp.digicert.com", "POST", "application/timestamp-query", 20)]


def test_parite_avec_javascript(tmp_path):
    cas = [(c, p, r) for c in (NOTE, POEME) for p in PREUVES for r in (RACINE, AUTRE_RACINE)]
    chemins, attendus = [], []
    for rang, (contenu, preuve, racine) in enumerate(cas):
        dossier = tmp_path / str(rang)
        dossier.mkdir()
        chemins.append([str(c) for c in deposer(dossier, contenu, PREUVES[preuve], racine)])
        attendus.append(list(check_proof(*chemins[-1]).values()))
    script = ("const { checkProof } = await import(process.argv[1]);"
              "console.log(JSON.stringify(JSON.parse(process.argv[2]).map((c) => Object.values(checkProof(...c)))));")
    module = (Path(__file__).parent / "n0.js").as_uri()
    sortie = subprocess.run(["node", "--input-type=module", "-e", script, module, json.dumps(chemins)],
                            check=True, capture_output=True, text=True)
    assert json.loads(sortie.stdout) == attendus

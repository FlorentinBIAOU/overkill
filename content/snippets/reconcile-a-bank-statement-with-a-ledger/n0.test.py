import json
import shutil
import subprocess
import time
import unicodedata
from pathlib import Path

import pytest

from n0 import cents, reconcile

ICI = Path(__file__).parent


def L(cle, montant, jour=10, **autres):
    return {"id": cle, "date": f"2026-11-{jour:02d}", "amount": montant, **autres}


def statuts(resultat):
    return [o["status"] for o in resultat["operations"]]


def seul(op, ecritures, **reglages):
    return reconcile([op], ecritures, **reglages)["operations"][0]


# Dix lignes d'un mois ordinaire, toutes inventées.
RELEVE = [
    L("B1", "1 200,00", 3, label="VIR SEPA DUPONT SARL FACTURE F-2026-0142"),
    L("B2", "-89,90", 4, label="PRLV SEPA ORANGE SA"),
    L("B3", "540.00", 5, label="VIR MARTIN"),
    L("B4", "-12,50", 6, label="FRAIS TENUE DE COMPTE"),
    L("B5", "780,00", 9, label="REMISE CHEQUES 4471"),
    L("B6", "-1.450,00", 10, label="VIR LOYER NOVEMBRE"),
    L("B7", "300,00", 12, label="VIR BOULANGERIE DU PARC"),
    L("B8", "65,00", 30, label="CB 29/11 CAFE"),
    L("B9", "1188,00", 17, label="VIR DURAND"),
    L("B10", "12,500", 18, label="VIR"),
]
JOURNAL = [
    L("E1", "1200.00", 2, ref="F-2026-0142"), L("E2", "-89.90", 3), L("E3", "540.00", 5),
    L("E4", "260.00", 9), L("E5", "520.00", 9), L("E6", "-1450.00", 10),
    L("E7", "300.00", 12), L("E8", "300.00", 12), L("E9", "65.00", 10), L("E10", "1200.00", 17),
]


def test_production_dix_lignes_ordinaires():
    r = reconcile(RELEVE, JOURNAL)
    assert statuts(r) == [
        "matched_by_reference", "matched_by_amount", "matched_by_amount", "unmatched", "proposed",
        "matched_by_amount", "ambiguous", "unmatched", "unmatched"]
    assert r["operations"][4]["entries"] == [["E4", "E5"]]
    assert r["operations"][6]["entries"] == [["E7"], ["E8"]]
    assert r["open_entries"] == ["E4", "E5", "E7", "E8", "E9", "E10"]
    assert r["rejected"] == [{"side": "statement", "row": 9}]


def test_point_de_rupture_le_montant_ne_dit_pas_qui_a_paye():
    """La facture Dupont manque : le virement de Dupont prend l'écriture Martin."""
    virement = L("B", "120,00", label="VIR DUPONT F-2026-0041")
    martin = L("MARTIN", "120.00", 8, ref="F-2026-0042")
    faux = seul(virement, [martin])
    assert (faux["status"], faux["entries"]) == ("matched_by_amount", [["MARTIN"]])
    # Témoin : la facture Dupont saisie, la référence citée désigne la bonne.
    juste = seul(virement, [martin, L("DUPONT", "120.00", 9, ref="F-2026-0041")])
    assert (juste["status"], juste["entries"]) == ("matched_by_reference", [["DUPONT"]])


def test_deux_lignes_identiques_ne_sont_jamais_tranchees():
    """Rien à apprendre : les deux écritures portent la même information."""
    r = reconcile([L("B1", "49,00"), L("B2", "49,00")], [L("E1", "49.00"), L("E2", "49.00")])
    assert statuts(r) == ["ambiguous", "ambiguous"]
    assert r["open_entries"] == ["E1", "E2"]
    r = reconcile([L("B1", "49,00"), L("B2", "49,00")], [L("E1", "49.00")])
    assert [(o["status"], o["entries"], o["rivals"]) for o in r["operations"]] == [
        ("contested", [["E1"]], ["B2"]), ("contested", [["E1"]], ["B1"])]
    assert r["open_entries"] == ["E1"]


def test_reference():
    deux = [L("E1", "120.00", ref="F-2026-0041"), L("E2", "120.00", ref="F-2026-0042")]
    assert seul(L("B", "120", label="VIR f 2026 0042."), deux)["entries"] == [["E2"]]
    # Un montant qui ne colle pas à la facture citée : à revoir, même si un autre colle.
    autre = [L("E1", "500.00", ref="F-2026-0041"), L("E2", "120.00")]
    o = seul(L("B", "120", label="ACOMPTE F-2026-0041"), autre)
    assert (o["status"], o["entries"]) == ("review", [])
    # Deux factures citées, le montant d'une seule : pas d'appariement.
    assert seul(L("B", "120", label="F-2026-0041 F-2026-0042"),
                [L("E1", "120.00", ref="F-2026-0041"), L("E2", "80.00", ref="F-2026-0042")])["status"] == "review"
    # Deux factures citées qui font la somme : un groupe à confirmer.
    o = seul(L("B", "200", label="F-2026-0041 F-2026-0042"),
             [L("E1", "120.00", ref="F-2026-0041"), L("E2", "80.00", ref="F-2026-0042"), L("E3", "80.00")])
    assert (o["status"], o["entries"]) == ("proposed", [["E1", "E2"]])
    # La référence d'abord : elle libère l'autre ligne du même montant.
    r = reconcile([L("B1", "120", label="VIR"), L("B2", "120", label="F-2026-0041")], deux)
    assert statuts(r) == ["matched_by_amount", "matched_by_reference"]


def test_une_reference_citee_reserve_son_ecriture():
    r = reconcile([L("B1", "120", label="VIR"), L("B2", "90", label="F-2026-0041")],
                  [L("E", "120.00", ref="F-2026-0041")])
    assert statuts(r) == ["unmatched", "review"]
    assert r["open_entries"] == ["E"]


def test_limite_reference_trop_courte_ou_ecrite_autrement():
    deux = [L("E1", "120.00", ref="A12"), L("E2", "120.00", ref="A123")]
    assert seul(L("B", "120", label="A12"), deux)["status"] == "ambiguous"
    assert seul(L("B", "120", label="A123"), deux)["status"] == "matched_by_reference"
    deux = [L("E1", "120.00", ref="F-2026-0142"), L("E2", "120.00")]
    assert seul(L("B", "120", label="F20260142"), deux)["status"] == "ambiguous"


def test_limite_fenetre_de_cinq_jours():
    op = L("B", "65,00", 15)
    assert seul(op, [L("E", "65.00", 10)])["status"] == "matched_by_amount"
    assert seul(op, [L("E", "65.00", 20)])["status"] == "matched_by_amount"
    assert seul(op, [L("E", "65.00", 9)])["status"] == "unmatched"
    assert seul(op, [L("E", "65.00", 9)], window_days=6)["status"] == "matched_by_amount"
    # La fenêtre passe d'un mois à l'autre.
    octobre = {"id": "E", "date": "2026-10-30", "amount": "65.00"}
    assert seul(L("B", "65,00", 4), [octobre])["status"] == "matched_by_amount"
    assert seul(L("B", "65,00", 5), [octobre])["status"] == "unmatched"


def test_signe_et_devise():
    assert seul(L("B", "-65,00"), [L("E", "65.00")])["status"] == "unmatched"
    assert seul(L("B", "65,00", currency="EUR"), [L("E", "65.00")])["status"] == "unmatched"
    assert seul(L("B", "65,00", currency="eur "), [L("E", "65.00", currency="EUR")])["status"] == "matched_by_amount"


def test_groupes_de_deux_a_quatre():
    dix = [L(f"E{i}", "10.00") for i in range(5)]
    assert seul(L("B", "40"), dix[:4])["status"] == "proposed"
    assert seul(L("B", "50"), dix)["status"] == "unmatched"  # cinq écritures : pas cherché au-delà de quatre
    o = seul(L("B", "20"), dix)
    assert (o["status"], len(o["entries"])) == ("ambiguous", 10)
    # Un seul montant exact suffit : les groupes ne sont pas essayés.
    o = seul(L("B", "30"), [L("E1", "30.00"), L("E2", "10.00"), L("E3", "20.00")])
    assert (o["status"], o["entries"]) == ("matched_by_amount", [["E1"]])
    # Trois versements pour une écriture : pas cherché.
    r = reconcile([L("B1", "100"), L("B2", "200")], [L("E", "300.00")])
    assert statuts(r) == ["unmatched", "unmatched"]


def test_groupe_dont_une_ecriture_sert_ailleurs():
    """« An exact amount outranks a group » : la paire exacte reste, la rivale est nommée des deux côtés."""
    r = reconcile([L("B1", "300,00", label="VIR MARTIN"), L("B2", "500,00", label="VIR INCONNU")],
                  [L("E1", "300.00"), L("E2", "200.00")])
    assert r["operations"] == [
        {"id": "B1", "status": "matched_by_amount", "entries": [["E1"]], "rivals": ["B2"]},
        {"id": "B2", "status": "contested", "entries": [["E1", "E2"]], "rivals": ["B1"]}]
    assert r["open_entries"] == ["E2"]
    # Témoin : sans l'opération de 500, plus de rivale.
    assert seul(L("B1", "300,00"), [L("E1", "300.00"), L("E2", "200.00")])["rivals"] == []
    # Deux groupes qui se partagent une écriture : aucun ne passe devant.
    r = reconcile([L("B1", "30"), L("B2", "50")], [L("E1", "10.00"), L("E2", "20.00"), L("E3", "40.00")])
    assert [(o["status"], o["rivals"]) for o in r["operations"]] == [("contested", ["B2"]), ("contested", ["B1"])]
    # Plusieurs groupes possibles : la rivale est nommée aussi.
    r = reconcile([L("B1", "10"), L("B2", "30")], [L("E1", "10.00"), L("E2", "20.00"), L("E3", "20.00")])
    assert [(o["status"], o["rivals"]) for o in r["operations"]] == [("matched_by_amount", ["B2"]), ("ambiguous", ["B1"])]


def test_la_meme_reference_citee_deux_fois_est_disputee():
    """Une opération importée deux fois, une seule facture : la rivale dit pourquoi rien n'est apparié."""
    r = reconcile([L("B1", "300,00", label="F-2026-0001"), L("B2", "300,00", label="F-2026-0001")],
                  [L("E1", "300.00", ref="F-2026-0001")])
    assert [(o["status"], o["entries"], o["rivals"]) for o in r["operations"]] == [
        ("contested", [["E1"]], ["B2"]), ("contested", [["E1"]], ["B1"])]


def test_limite_un_virement_net_d_un_avoir_ou_d_une_commission_n_est_pas_cherche():
    """« a group never mixes signs » ; témoin : le même groupe sans avoir est proposé."""
    avoir = [L("E1", "1000.00", ref="F-1001"), L("E2", "-100.00", ref="AV-1001")]
    assert seul(L("B", "900,00", label="VIR DUPONT"), avoir)["status"] == "unmatched"
    assert seul(L("B", "900,00", label="VIR DUPONT F-1001 AV-1001"), avoir)["status"] == "review"
    remise = [L("E1", "100.00"), L("E2", "50.00"), L("E3", "30.00"), L("E4", "-4.20")]
    assert seul(L("B", "175,80", label="REMISE CB"), remise)["status"] == "unmatched"
    assert seul(L("B", "180,00", label="REMISE CB"), remise)["status"] == "proposed"
    # Deux sorties d'argent se groupent comme deux entrées.
    assert seul(L("B", "-30"), [L("E1", "-10.00"), L("E2", "-20.00")])["status"] == "proposed"


def test_limite_une_facture_payee_a_trente_jours():
    """« an invoice paid at 30 days is out of it […] Reported, not matched »."""
    facture = [{"id": "E", "date": "2026-10-11", "amount": "120.00", "ref": "F-2026-0041"}]
    assert seul(L("B", "120", label="VIR F-2026-0041"), facture)["status"] == "review"
    assert seul(L("B", "120", label="VIR"), facture)["status"] == "unmatched"
    assert seul(L("B", "120", label="VIR F-2026-0041"), facture, window_days=30)["status"] == "matched_by_reference"


def test_limite_trente_ecritures_puis_non_cherche():
    trente = [L(f"E{i}", "1.00") for i in range(30)]
    assert seul(L("B", "1000"), trente)["status"] == "unmatched"
    assert seul(L("B", "1000"), trente + [L("X", "1.00")])["status"] == "not_searched"


def test_limite_budget_d_essais():
    """2 000 000 d'essais par appel : au-delà, « pas cherché », jamais « rien trouvé »."""
    trente = [L(f"E{i}", "1.00") for i in range(30)]  # 31 900 groupes à essayer
    r = reconcile([L(f"B{i}", "1000") for i in range(70)], trente)
    assert statuts(r) == ["unmatched"] * 62 + ["not_searched"] * 8


@pytest.mark.parametrize("texte,attendu", [
    ("1234.56", 123456), ("1 234,56", 123456), ("1\N{NO-BREAK SPACE}234,56", 123456),
    ("1\N{NARROW NO-BREAK SPACE}234,56", 123456), ("1.234,56", 123456), ("1,234.56", 123456),
    ("1'234.50", 123450), ("\N{MINUS SIGN}12,50", -1250), ("+7", 700), (" 7,5\r\n", 750),
    ("0,10", 10), ("999999999999,99", 99999999999999), ("1000000000000", None),
    ("12,500", None), ("1.234", None), ("1,234", None), ("12,00 €", None), ("", None),
    ("١٢", None), ("1e3", None), ("(12,00)", None), (12.5, None), (12, None), (None, None),
])
def test_montants_exacts(texte, attendu):
    assert cents(texte) == attendu


def test_production_aucun_flottant():
    assert seul(L("B", "0,30"), [L("E1", "0.10"), L("E2", "0.20")])["status"] == "proposed"


def test_production_entrees_illisibles_les_autres_passent():
    r = reconcile([None, L("B", "1"), L("B", "1"), {"id": "C", "date": "2026-02-30", "amount": "1"},
                   {"id": "F", "date": "03/11/2026", "amount": "1"}, {"id": "G", "date": "2026-11-10\r", "amount": "1"}],
                  [L("E", "1.00")])
    assert statuts(r) == ["matched_by_amount"]
    assert [x["row"] for x in r["rejected"]] == [0, 2, 3, 4, 5]


def test_production_doublons():
    """Une ligne importée deux fois, d'un côté ou de l'autre : signalée, jamais tranchée."""
    r = reconcile([L("B", "49,00")], [L("E1", "49.00"), L("E2", "49.00")])
    assert (statuts(r), r["operations"][0]["entries"]) == (["ambiguous"], [["E1"], ["E2"]])
    assert statuts(reconcile([L("B1", "49"), L("B2", "49")], [L("E", "49")])) == ["contested", "contested"]


def test_production_fins_de_ligne_windows():
    deux = [L("E1", "120.00\r\n", ref="F-2026-0041\r"), L("E2", "120.00", ref="F-2026-0042\r", currency="\r\n")]
    o = seul(L("B", "120,00\r\n", label="VIR F-2026-0042\r\n", currency="\r"), deux)
    assert (o["status"], o["entries"]) == ("matched_by_reference", [["E2"]])


def test_production_vide():
    assert reconcile([], []) == {"operations": [], "open_entries": [], "rejected": []}
    assert seul(L("B", "0"), [])["status"] == "unmatched"


def test_production_accents_decomposes():
    libelle = unicodedata.normalize("NFD", "Règlement F-2026-0142 reçu")
    assert seul(L("B", "1", label=libelle), [L("E", "1", ref="F-2026-0142")])["status"] == "matched_by_reference"


def test_production_volume():
    """Cinq mille lignes par côté : une entrée longue mais plausible."""
    releve = [L(f"B{i}", f"{i + 1},00", 1 + i % 28, label=f"VIR F-{i:05d}") for i in range(5000)]
    journal = [L(f"E{i}", f"{i + 1}.00", 1 + i % 28, ref=f"F-{i:05d}") for i in range(5000)]
    debut = time.perf_counter()
    assert statuts(reconcile(releve, journal)) == ["matched_by_reference"] * 5000
    # Le pire : toutes les lignes identiques, vingt réponses listées au plus.
    r = reconcile([L(f"B{i}", "1") for i in range(5000)], [L(f"E{i}", "1") for i in range(5000)])
    assert len(r["operations"][0]["entries"]) == 20
    assert r["operations"][0]["rivals"] == [f"B{i}" for i in range(1, 21)]
    assert r["operations"][4999]["rivals"] == [f"B{i}" for i in range(20)]
    assert time.perf_counter() - debut < 90


def test_parite_javascript():
    if not shutil.which("node"):
        pytest.skip("node absent")
    releve = RELEVE + [L("P1", "30", label="F-2026-0900"), L("P2", "-5,00\r\n"), L("P3", "20", currency="chf"),
                       L("P4", "30"), L("P5", "10,00", 9), L("P6", "560,00", 7), L("P7", "10,00", 9)]
    journal = JOURNAL + [L("Q1", "10.00"), L("Q2", "20.00"), L("Q3", "5.00"), None, L("Q1", "1")]
    code = ("import {reconcile} from './n0.js';let t='';process.stdin.on('data',d=>t+=d);"
            "process.stdin.on('end',()=>{const [a,b]=JSON.parse(t);console.log(JSON.stringify(reconcile(a,b)));});")
    sortie = subprocess.run(["node", "--input-type=module", "-e", code], cwd=ICI, capture_output=True,
                            text=True, check=True, input=json.dumps([releve, journal])).stdout
    assert json.loads(sortie) == reconcile(releve, journal)

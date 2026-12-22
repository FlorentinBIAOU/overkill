import time

from n0 import header_kinds, scan_table, value_kinds


def one(header, *cells):
    return scan_table([header], [[cell] for cell in cells])[0]


def found(header, *cells):
    return [(f["kind"], f["source"], f["cells"]) for f in one(header, *cells)["findings"]]


def test_point_de_rupture_des_noms_sous_suivi_par_ne_sont_pas_signales():
    """« Suivi par » plein de noms : rien. Témoin : les mêmes sous « Nom » sont signalés."""
    column = one("Suivi par", "Claire Fontaine", "Karim Benali")
    assert column["findings"] == []
    assert "name" in column["header_only"]
    assert found("Nom", "Claire Fontaine", "Karim Benali") == [("name", "header", 0)]


def test_ce_qui_n_est_vu_que_par_l_en_tete():
    column = one("Commentaire", "allergie aux noix", "née le 3 mai 1985", "12 rue des Lilas, Nantes")
    assert column["findings"] == []
    assert column["header_only"] == ["name", "address", "birth date", "identity document", "health"]
    assert found("Allergies", "noix") == [("health", "header", 0)]
    assert found("Date de naissance", "03/05/1985") == [("birth date", "header", 0)]
    assert found("Adresse", "12 rue des Lilas") == [("address", "header", 0)]
    assert found("N° passeport", "12AB34567") == [("identity document", "header", 0)]


def test_les_valeurs_parlent_sans_en_tete():
    assert found("A", "claire@example.org", "payé") == [("email", "values", 1)]
    assert found("B", "06 12 34 56 78", "+33 (0)6 12 34 56 78", "0470/12.34.56", "07700 900123") == [("phone", "values", 4)]
    assert found("C", "FR76 3000 6000 0112 3456 7890 189", "fr76-3000-6000-0112-3456-7890-189") == [("iban", "values", 2)]
    assert found("D", "2 85 05 78 006 084 41", "190017512345655") == [("social security number", "values", 2)]
    assert found("E", "4111 1111 1111 1111") == [("payment card", "values", 1)]
    assert found("F", "192.168.1.10") == [("ip address", "values", 1)]


def test_un_texte_libre_est_lu_au_dedans():
    cell = "rappeler au 06 12 34 56 78 ou lea@example.com, IBAN DE89 3704 0044 0532 0130 00 merci"
    assert value_kinds(cell) == {"email", "phone", "iban"}


def test_les_cles_de_controle_ecartent_les_numeros_faux():
    assert value_kinds("FR76 3000 6000 0112 3456 7890 188") == set()
    assert value_kinds("4111 1111 1111 1112") == set()
    assert value_kinds("2 85 05 78 006 084 42") == set()
    assert value_kinds("1 85 05 2A 006 084 " + f"{97 - 1850519006084 % 97:02d}") == {"social security number"}


def test_un_numero_saisi_comme_nombre_perd_son_zero():
    assert found("Contact", 612345678) == []
    assert found("Tél", 612345678) == [("phone", "header", 0)]


def test_les_numeros_nationaux_sans_zero_sont_manques():
    for number in ("(555) 010-4477", "612 34 56 78", "333 123 4567"):
        assert value_kinds(number) == set(), number


def test_la_carte_et_l_ip_acceptent_des_numeros_qui_n_en_sont_pas():
    assert found("N° commande", "2026-000123456788") == [("payment card", "values", 1)]
    assert found("Version", "1.2.3.4") == [("ip address", "values", 1)]


def test_une_liste_de_prenoms_signale_aussi_des_produits():
    """La raison de N1 : une liste de prénoms ne distingue pas un produit d'une personne."""
    first_names = {"louis", "victoria", "billy", "claire"}
    products = ["Chaise Louis", "Lampe Victoria", "Étagère Billy"]
    assert sum(bool(first_names & set(cell.lower().split())) for cell in products) == 3
    assert "ramel" not in first_names


def test_les_en_tetes_ordinaires():
    for header in ("Nom", "NOM", "Prénom", "Nom/Prénom", "nom_client", "firstName", "﻿Nom"):
        assert header_kinds(header) == ["name"], header
    assert header_kinds("Adresse e-mail") == ["email"]
    assert header_kinds("Adresse IP") == ["ip address"]
    assert header_kinds("N° Sécu") == ["social security number"]
    assert header_kinds("Nom du produit") == []
    assert header_kinds("Montant") == []


def test_production_entree_banale():
    headers = ["Nom", "Courriel", "Ville", "Montant", "Statut"]
    rows = [["Claire Fontaine", "claire@example.org", "Boulogne-Billancourt", "12,500", "payé"]]
    report = scan_table(headers, rows)
    assert [[f["kind"] for f in c["findings"]] for c in report] == [["name"], ["email"], [], [], []]


def test_production_entree_vide():
    assert scan_table([], []) == []
    assert scan_table(["A"], []) [0]["filled"] == 0
    assert one("A", "", None, "  ")["filled"] == 0
    assert scan_table(["A", "B"], [["x"]])[1]["filled"] == 0


def test_production_encodage():
    assert value_kinds("06 12 34 56 78") == {"phone"}
    assert value_kinds("cla​ire@example.org") == {"email"}
    assert value_kinds("０６ １２ ３４ ５６ ７８") == {"phone"}
    assert value_kinds("léa@exemple.fr") == {"email"}
    assert value_kinds("😀 claire@example.org") == {"email"}


def test_production_valeurs_aux_limites():
    assert value_kinds("01234567") == set()
    assert value_kinds("012345678") == {"phone"}
    assert value_kinds("01/02/2024 10:30") == set()


def test_production_grand_volume_et_entrees_hostiles():
    start = time.time()
    rows = [["Claire", "claire@example.org", "FR76 3000 6000 0112 3456 7890 189"]] * 20000
    assert scan_table(["Nom", "Mail", "IBAN"], rows)[2]["findings"][0]["cells"] == 20000
    for text in ("a" * 200000, "0 " * 100000, "1-" * 100000, "a." * 100000 + "@", "FR76 " * 20000, "a@" * 50000, "4" * 200000):
        assert value_kinds(text) == set()
    assert time.time() - start < 60

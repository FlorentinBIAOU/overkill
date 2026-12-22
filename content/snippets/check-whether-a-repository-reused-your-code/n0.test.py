import datetime
import re
import time
import unicodedata

import pytest

import n0
from n0 import K, MAX_CHARS, MIN_SIGNS, find_reuse, fingerprints, tokenize

# La fonction de l'auteur, puis la même avec d'autres noms, nombres, textes et
# commentaires, sans points-virgules et avec d'autres guillemets.
MINE = """\
// Shipping cost for a basket.
export function shippingCost(basket, country) {
  let weight = 0;
  for (const item of basket.items) {
    if (item.virtual) continue;
    weight += item.grams * item.quantity;
  }
  const rate = country === 'FR' ? 0.004 : 0.011;
  const cost = Math.max(490, Math.round(weight * rate));
  return basket.total > 6000 ? 0 : cost;
}
"""
RENAMED = """\
export function deliveryFee(cart, destination) {
  let mass = 0   // grams
  for (const line of cart.lines) {
    if (line.digital) continue
    mass += line.weight * line.count
  }
  const factor = destination === "France" ? 0.005 : 0.012
  const fee = Math.max(500, Math.round(mass * factor))
  return cart.amount > 5000 ? 0 : fee
}
"""
# Même calcul et mêmes noms, mais la boucle est devenue filter puis reduce.
REWRITTEN = """\
export function shippingCost(basket, country) {
  const weight = basket.items
    .filter((item) => !item.virtual)
    .reduce((sum, item) => sum + item.grams * item.quantity, 0);
  if (basket.total > 6000) return 0;
  const rate = country === 'FR' ? 0.004 : 0.011;
  return Math.max(490, Math.round(weight * rate));
}
"""
# Écrite pour le même besoin, sans partir de la première.
UNRELATED = """\
export function computeShipping(order, zone) {
  let price = zone === 'home' ? 500 : 900;
  const grams = order.products.map((p) => p.weight * p.qty).reduce((a, b) => a + b, 0);
  if (grams > 1000) {
    price += Math.ceil((grams - 1000) / 500) * 150;
  }
  return order.subtotal >= 6000 ? 0 : price;
}
"""
PY_MINE = """\
def late_invoices(invoices, today):
    \"\"\"Total owed per client, thirty days after the due date.\"\"\"
    totals = {}
    for invoice in invoices:
        age = (today - invoice["due"]).days
        if invoice["paid"] or age <= 30:
            continue
        client = invoice["client"]
        totals[client] = totals.get(client, 0) + invoice["amount"]
    return sorted(totals.items(), key=lambda pair: -pair[1])
"""
PY_RENAMED = """\
# overdue bills
def overdue(bills, now):
    result = {}
    for bill in bills:
        delay = (now - bill["deadline"]).days
        if bill["settled"] or delay <= 45:
            continue
        buyer = bill["buyer"]
        result[buyer] = result.get(buyer, 0) + bill["sum"]
    return sorted(result.items(), key=lambda entry: -entry[1])
"""
# Deux projets sans lien, compilés par TypeScript : la forme vient du compilateur.
# Relevé dans les paquets ajv et zod, abrégé.
GENERATED_A = """\
Object.defineProperty(exports, "KeywordCxt", { enumerable: true, get: function () { return validate_1.KeywordCxt; } });
var codegen_1 = require("./compile/codegen");
Object.defineProperty(exports, "_", { enumerable: true, get: function () { return codegen_1._; } });
"""
GENERATED_B = """\
Object.defineProperty(exports, "parse", { enumerable: true, get: function () { return parse_js_1.parse; } });
var errors_js_1 = require("./errors.cjs");
Object.defineProperty(exports, "config", { enumerable: true, get: function () { return errors_js_1.config; } });
"""

RIEN = {"passages": [], "skipped": []}
ENTIERE = {"passages": [{"mine": "mine.js:2-11", "suspect": "other.js:1-10", "tokens": 78}], "skipped": []}


def compare(mine, suspect, known=None):
    return find_reuse({"mine.js": mine}, {"other.js": suspect}, known)


# --- Point de rupture -------------------------------------------------------


def test_point_de_rupture_la_boucle_reecrite_avec_filter_et_reduce_ne_donne_aucun_passage():
    assert compare(MINE, REWRITTEN) == RIEN


def test_point_de_rupture_la_meme_reecriture_en_python_echappe_aussi():
    """La boucle Python devenue des compréhensions : mêmes totaux, aucun passage."""
    reecrit = '''\
def late_invoices(invoices, today):
    late = [i for i in invoices if not i["paid"] and (today - i["due"]).days > 30]
    clients = dict.fromkeys(i["client"] for i in late)
    totals = {c: sum(i["amount"] for i in late if i["client"] == c) for c in clients}
    return sorted(totals.items(), key=lambda pair: -pair[1])
'''
    jour = datetime.date(2026, 3, 1)
    factures = [
        {"due": datetime.date(2026, 1, 5), "paid": False, "client": "Dupont", "amount": 120},
        {"due": datetime.date(2026, 1, 9), "paid": False, "client": "Martin", "amount": 300},
        {"due": datetime.date(2026, 1, 9), "paid": True, "client": "Martin", "amount": 50},
        {"due": datetime.date(2026, 2, 20), "paid": False, "client": "Dupont", "amount": 80},
    ]
    resultats = []
    for code in (PY_MINE, reecrit):
        espace = {}
        exec(code, espace)
        resultats.append(espace["late_invoices"](factures, jour))
    assert resultats == [[("Martin", 300), ("Dupont", 120)]] * 2
    assert find_reuse({"a.py": PY_MINE}, {"b.py": reecrit}) == RIEN


def test_point_de_rupture_temoin_la_fonction_aux_noms_changes_ressort_en_entier():
    assert len(tokenize("mine.js", MINE)) == 78
    assert compare(MINE, RENAMED) == ENTIERE


# --- Autres affirmations ------------------------------------------------------


def test_scenario_apres_renommage_aucune_ligne_de_code_ne_se_retrouve_mot_pour_mot():
    def lignes(code):
        return {ligne.strip() for ligne in code.split("\n") if re.search(r"\w", ligne)}

    assert lignes(MINE) & lignes(RENAMED) == set()


def test_un_besoin_commun_ne_suffit_pas_une_fonction_ecrite_a_part_ne_ressort_pas():
    assert len(tokenize("a.js", UNRELATED)) > K
    assert compare(MINE, UNRELATED) == RIEN


def test_le_meme_controle_en_python_docstring_et_commentaire_compris():
    assert find_reuse({"a.py": PY_MINE}, {"b.py": PY_RENAMED}) == {
        "passages": [{"mine": "a.py:1-10", "suspect": "b.py:2-10", "tokens": 81}], "skipped": []}


def test_les_noms_comptent_par_leur_ordre():
    """« total = total + price » se lit comme « sum = sum + cost », pas comme « a = b + c »."""
    def forme(code):
        return fingerprints(tokenize("a.js", code + " if (x) { return [1] } else { y(z) } " * 3))[0]

    assert forme("total = total + price;") == forme("sum = sum + cost;")
    assert forme("total = total + price;") != forme("a = b + c;")


def test_ce_qui_vient_du_meme_generateur_ressort_et_known_le_retire():
    trouve = compare(GENERATED_A, GENERATED_B)["passages"]
    assert [p["tokens"] for p in trouve] == [53]
    assert compare(GENERATED_A, GENERATED_B, {"tsc.js": GENERATED_A}) == RIEN
    # Le reste du dépôt compte toujours.
    reste = compare(GENERATED_A + MINE, GENERATED_B + RENAMED, {"tsc.js": GENERATED_A})
    assert [p["tokens"] for p in reste["passages"]] == [117]


def test_le_code_traduit_dans_un_autre_langage_ne_ressort_pas():
    traduit = '''\
def shipping_cost(basket, country):
    weight = 0
    for item in basket.items:
        if item.virtual:
            continue
        weight += item.grams * item.quantity
    rate = 0.004 if country == "FR" else 0.011
    cost = max(490, round(weight * rate))
    return 0 if basket.total > 6000 else cost
'''
    assert find_reuse({"mine.js": MINE}, {"other.py": traduit}) == RIEN


def test_une_table_de_donnees_a_trop_peu_de_signes_differents():
    def table(n):
        return "const t = [" + ", ".join(f"[{i * n}, 'x{i}']" for i in range(100)) + "];"

    assert compare(table(3), table(7)) == RIEN


def test_le_passage_le_plus_long_vient_en_premier():
    passages = compare(MINE + GENERATED_A, GENERATED_B + " class Z {} " + RENAMED)["passages"]
    longueurs = [p["tokens"] for p in passages]
    assert len(longueurs) > 1
    assert longueurs == sorted(longueurs, reverse=True)


def test_les_extensions_lues_et_les_autres_rendues_dans_skipped():
    for e in ("js", "mjs", "cjs", "jsx", "ts", "tsx", "java", "go", "JS"):
        assert find_reuse({f"a.{e}": MINE}, {f"b.{e}": RENAMED})["passages"][0]["tokens"] == 78, e
    assert find_reuse({"a.rb": MINE}, {"b.css": "a {}", "LICENSE": "MIT"}, {"c.vue": ""}) == {
        "passages": [], "skipped": ["a.rb", "b.css", "LICENSE", "c.vue"]}


def test_rien_ne_sort_du_processus():
    with open(n0.__file__, encoding="utf-8") as fichier:
        assert re.findall(r"^(?:import|from) .*", fichier.read(), re.MULTILINE) == ["import re"]


# --- Production ---------------------------------------------------------------


def test_production_entrees_vides():
    assert find_reuse({}, {}) == RIEN
    assert compare("", "") == RIEN
    assert compare(MINE, "") == RIEN


def test_production_seuil_de_quarante_jetons():
    assert K == 40

    def code(n):
        return "if (a) { b = [c] } " + "d " * (n - 11)

    assert len(tokenize("a.js", code(40))) == 40
    assert compare(code(40), code(40))["passages"][0]["tokens"] == 40
    assert compare(code(39), code(39)) == RIEN


def test_production_seuil_de_six_signes_differents():
    assert MIN_SIGNS == 6
    cinq, six = (signes + "d " * 40 for signes in ("( ) { } = ", "( ) { } = + "))
    assert compare(cinq, cinq) == RIEN
    assert len(compare(six, six)["passages"]) == 1


def test_production_plafond_de_taille_par_cote():
    juste = " " * MAX_CHARS
    assert compare(juste, juste) == RIEN
    message = "^more than 5000000 characters on one side: compare one folder at a time$"
    for groupes in ((juste + " ", ""), ("", juste + " "), ("", "", {"k.js": juste + " "})):
        with pytest.raises(ValueError, match=message):
            compare(*groupes)


def test_production_encodages_inattendus():
    # Marque d'ordre, fins de ligne Windows, espaces insécables, accents décomposés et emoji dans les textes.
    autre = RENAMED.replace("// grams", "// poids 😀").replace('"France"', unicodedata.normalize("NFD", '"Réunion"'))
    autre = "\N{ZERO WIDTH NO-BREAK SPACE}" + autre.replace("\n", "\r\n").replace("  ", "\N{NO-BREAK SPACE} ")
    assert compare(MINE, autre) == ENTIERE
    assert compare(MINE, RENAMED.replace("mass", "été")) == ENTIERE


def test_production_depots_enormes_ou_hostiles_terminent():
    debut = time.monotonic()
    assert compare(MINE * 500, RENAMED * 500)["passages"][0]["tokens"] == 39000
    for motif in ('"\\"', "'\\'", "`\\`", "/*", '"""', "'''", "\\", "a", "("):
        hostile = motif * 60_000
        find_reuse({"a.js": hostile, "a.py": hostile}, {"b.js": hostile, "b.py": hostile})
    assert time.monotonic() - debut < 60

from email.message import Message
from importlib import metadata

from n0 import check_licences, read_installed

OK = ["MIT", "Apache-2.0", "BSD-2-Clause", "BSD-3-Clause", "ISC", "MIT-CMU"]


def reason(licence, accepted=OK, aliases=None):
    report = check_licences([{"name": "lib", "version": "1.0.0", "licence": licence}], accepted, aliases)
    return report["flagged"][0]["reason"] if report["flagged"] else "accepted"


class Dist:
    def __init__(self, name, fields):
        self.version, self.metadata = "1.0.0", Message()
        self.metadata["Name"] = name
        for key, value in fields:
            self.metadata[key] = value


def test_cas_nominal():
    report = check_licences([{"name": "click", "version": "8.5.0", "licence": "BSD-3-Clause"},
                             {"name": "tld", "version": "0.13.2", "licence": "MPL-1.1 OR GPL-2.0-only OR LGPL-2.1-or-later"}], OK)
    assert report == {"decision": "to-review", "checked": 2, "flagged": [
        {"name": "tld", "version": "0.13.2", "licence": "MPL-1.1 OR GPL-2.0-only OR LGPL-2.1-or-later",
         "reason": "not-in-the-accepted-list"}]}
    assert check_licences([{"licence": "MIT"}], OK)["decision"] == "all-accepted"


def test_entrees_ordinaires_des_metadonnees():
    assert reason("Apache-2.0 OR BSD-3-Clause") == "accepted"
    assert reason("Apache-2.0 AND CNRI-Python") == "not-in-the-accepted-list"
    assert reason("(MPL-2.0 OR Apache-2.0)") == "accepted"
    assert reason("MIT or MPL-2.0") == "accepted"
    assert reason("BSD") == "not-in-the-accepted-list"
    assert reason("BSD 3-Clause License") == "not-an-spdx-expression"
    assert reason("Apache License, Version 2.0") == "not-an-spdx-expression"
    assert reason("SEE LICENSE IN LICENSE") == "not-an-spdx-expression"
    assert reason("MIT/Apache-2.0") == "not-an-spdx-expression"
    assert reason("UNLICENSED") == "not-in-the-accepted-list"


def test_scenario_un_mot_change_la_reponse():
    assert reason("MIT OR Apache-2.0", ["MIT"]) == "accepted"
    assert reason("MIT AND Apache-2.0", ["MIT"]) == "not-in-the-accepted-list"


def test_et_avant_ou_et_parentheses():
    assert reason("MIT OR GPL-3.0-only AND AGPL-3.0-only") == "accepted"
    assert reason("(MIT OR GPL-3.0-only) AND AGPL-3.0-only") == "not-in-the-accepted-list"
    assert reason("mit and isc") == "accepted"


def test_exception_et_version_ulterieure_exigent_la_ligne_exacte():
    with_exception = "GPL-2.0-only WITH Classpath-exception-2.0"
    assert reason(with_exception, ["GPL-2.0-only"]) == "not-in-the-accepted-list"
    assert reason(with_exception, [with_exception]) == "accepted"
    assert reason("Apache-2.0+") == "not-in-the-accepted-list"
    assert reason("Apache-2.0+", ["Apache-2.0+"]) == "accepted"


def test_alias_ecrit_par_l_equipe():
    assert reason("MIT License") == "not-an-spdx-expression"
    assert reason("MIT License", aliases={"mit license": "MIT"}) == "accepted"
    assert reason("", aliases={"": "MIT"}) == "no-licence-found"


def test_alias_d_une_version_verifiee():
    """numpy, pandas et scipy déclarent un texte entier : la clé est « nom@version »."""
    installed = read_installed([metadata.distribution("numpy"), metadata.distribution("scipy")])
    whole = "BSD 3-Clause License\r\n\r\nCopyright (c) 2008-2011\r\n" + "Redistribution and use. " * 2_000
    packages = installed + [{"name": "pandas", "version": "3.0.5", "licence": whole}]
    before = check_licences(packages, OK)
    assert [(f["name"], f["reason"]) for f in before["flagged"]] == [
        (name, "not-an-spdx-expression") for name in ("numpy", "scipy", "pandas")]
    # Le texte rendu par le rapport, recopié comme clé, ne règle rien.
    assert check_licences(packages, OK, {f["licence"]: "BSD-3-Clause" for f in before["flagged"]}) == before
    checked = {f"{f['name']}@{f['version']}": "BSD-3-Clause" for f in before["flagged"]}
    assert check_licences(packages, OK, checked)["decision"] == "all-accepted"
    assert check_licences(packages, ["MIT"], checked)["flagged"][0]["reason"] == "not-in-the-accepted-list"
    later = [{**packages[2], "version": "3.0.6"}]
    assert check_licences(later, OK, checked)["flagged"][0]["reason"] == "not-an-spdx-expression"


def test_alias_de_version_ne_couvre_ni_une_expression_lisible_ni_une_absence():
    checked = {"lib@1.0.0": "MIT"}
    assert reason("Dual License", aliases=checked) == "accepted"
    assert reason("Dual License", aliases={" Lib@1.0.0 ": "MIT"}) == "accepted"
    assert reason("GPL-3.0-only", aliases=checked) == "not-in-the-accepted-list"
    assert reason("", aliases=checked) == "no-licence-found"


def test_texte_coupe_dans_le_rapport():
    def shown(licence):
        return check_licences([{"licence": licence}], OK)["flagged"][0]["licence"]
    assert shown("é" * 80) == "é" * 80
    assert shown("👍" * 81) == "👍" * 80 + "…"
    assert shown("Dual\r\n  License") == "Dual License"


def test_production_vide():
    assert check_licences([], OK) == {"decision": "nothing-checked", "checked": 0, "flagged": []}
    for licence in (None, "", "   ", "UNKNOWN", "NOASSERTION"):
        assert reason(licence) == "no-licence-found"
    assert reason("MIT", accepted=[]) == "not-in-the-accepted-list"


def test_production_grand_volume_et_entrees_hostiles():
    many = [{"name": str(i), "licence": "MIT OR ISC"} for i in range(50_000)]
    assert check_licences(many, OK)["decision"] == "all-accepted"
    assert reason("(" * 100_000) == "not-an-spdx-expression"
    assert reason("(" * 200) == "not-an-spdx-expression"
    for broken in ("MIT OR", "OR MIT", "MIT ISC", "(MIT", "MIT)", "MIT WITH", "MIT Or ISC", "GPL-3.0 OR Apache 2.0"):
        assert reason(broken) == "not-an-spdx-expression", broken


def test_production_valeurs_aux_limites():
    expression = "MIT OR " + "A" * 193
    assert len(expression) == 200 and reason(expression) == "accepted"
    assert reason(expression + "A") == "not-an-spdx-expression"


def test_production_encodage():
    assert reason("\u00a0MIT\u00a0") == "accepted"
    assert reason("\ufeffMIT") == "accepted"
    assert reason("Apache License\r\n Version 2.0", aliases={"Apache License\nVersion 2.0": "Apache-2.0"}) == "accepted"
    assert reason("M\u200bIT") == "not-an-spdx-expression"
    assert reason("Licence propriétaire 🔒") == "not-an-spdx-expression"


def test_lecture_de_l_environnement():
    found = read_installed([
        Dist("a", [("License-Expression", "MIT")]),
        Dist("b", [("License", "UNKNOWN"), ("Classifier", "License :: OSI Approved :: MIT License")]),
        Dist("c", [("Classifier", "License :: OSI Approved :: BSD License"),
                   ("Classifier", "License :: OSI Approved :: Apache Software License")]),
        Dist("d", []),
    ])
    assert [p["licence"] for p in found] == ["MIT", "MIT License", "BSD License / Apache Software License", ""]
    assert read_installed([]) == []
    both = Dist("e", [("License", "LGPLv3"), ("Classifier", "License :: OSI Approved :: GNU General Public License v3 (GPLv3)")])
    assert read_installed([both])[0]["licence"] == "LGPLv3"  # the classifier is not read
    assert any(p["name"].lower() == "pytest" for p in read_installed())


def test_point_de_rupture_le_code_embarque_sous_d_autres_termes_passe():
    pillow = metadata.distribution("pillow")
    assert pillow.metadata["License-Expression"] == "MIT-CMU"
    text = next(f for f in pillow.files if f.name == "LICENSE" and "licenses" in f.parts).read_text()
    assert "FREETYPE2" in text and "The FreeType License" in text
    assert check_licences(read_installed([pillow]), ["MIT-CMU"])["decision"] == "all-accepted"
    assert reason("FTL", ["MIT-CMU"]) == "not-in-the-accepted-list"  # witness

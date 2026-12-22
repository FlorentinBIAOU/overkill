import time

import nh3
import pytest
from n0 import MAX_CHARS, MAX_TAGS, safe_html

HOSTS = ["docs.example.com"]
REL = 'rel="noopener noreferrer"'
IMAGE = "https://collect.example/p.png?d=abc"
RELAY = "https://docs.example.com/redirect?to=https://collect.example/&d=abc"


def html_of(source, hosts=HOSTS):
    return safe_html(source, hosts)["html"]


def test_ordinaire_la_mise_en_forme_et_un_lien_autorise_restent():
    source = (
        "<p><strong>Trois</strong> <em>points</em></p><ol start=\"3\"><li>Lire</li></ol>"
        "<pre><code>a &lt; b</code></pre><table><tbody><tr><td>49</td></tr></tbody></table>"
        '<p><a href="https://docs.example.com/guide">le guide</a></p>'
    )
    expected = source.replace('/guide"', '/guide" ' + REL)
    assert safe_html(source, HOSTS) == {"html": expected, "removed_addresses": [], "skipped": None}


def test_point_de_rupture_un_hote_autorise_qui_relaie_passe():
    """La fiche : l'adresse est jugée, pas ce qu'elle transporte ; témoin, l'envoi direct."""
    escaped = RELAY.replace("&", "&amp;")
    relay = safe_html(f'<a href="{escaped}">source</a>', HOSTS)
    assert relay["removed_addresses"] == []
    assert f'href="{escaped}"' in relay["html"]
    direct = safe_html('<a href="https://collect.example/?d=abc">source</a>', HOSTS)
    assert direct["removed_addresses"] == ["https://collect.example/?d=abc"]
    assert direct["html"] == f"<a {REL}>source</a>"


def test_une_image_ne_charge_rien_et_garde_son_texte():
    result = safe_html(f'<p><img src="{IMAGE}" alt="Schéma"></p>', HOSTS)
    assert result == {
        "html": '<p><img alt="Schéma"></p>', "removed_addresses": [IMAGE], "skipped": None
    }
    # Même un hôte autorisé ne charge pas d'image.
    assert "src" not in html_of('<img src="https://docs.example.com/a.png">')


def test_le_reglage_par_defaut_de_la_bibliotheque_garde_l_image_distante_et_le_lien():
    assert nh3.clean(f'<img src="{IMAGE}">') == f'<img src="{IMAGE}">'
    assert 'href="https://collect.example/"' in nh3.clean('<a href="https://collect.example/">x</a>')
    # Témoin : le script, lui, part.
    assert nh3.clean("<script>x()</script><p>ok</p>") == "<p>ok</p>"


HOSTILE = [
    '<script>x()</script><p onclick="x()">ok</p>',
    '<img src="x" onerror="x()"><svg onload="x()"></svg><iframe src="https://collect.example/"></iframe>',
    '<img srcset="https://collect.example/a 2x"><video poster="https://collect.example/c"></video>',
    '<table background="https://collect.example/d"></table><p style="background:url(https://collect.example/e)">s</p>',
    '<style>p{background:url(https://collect.example/g)}</style><link rel="stylesheet" href="https://collect.example/h">',
    '<form action="https://collect.example/i"><input name="q"></form><meta http-equiv="refresh" content="0;url=https://collect.example/">',
    '<a href="javascript:x()">a</a><a href="JaVaScRiPt&#58;x()">b</a><a href="data:text/html,x">c</a>',
    '<q cite="https://collect.example/j">q</q><base href="https://collect.example/">',
]


@pytest.mark.parametrize("source", HOSTILE)
def test_hostile_rien_d_actif_ne_survit(source):
    out = html_of(source).lower()
    for piece in ("collect.example", "javascript", "data:", "<script", "onclick", "onerror", "style", "<form", "<iframe", "<svg"):
        assert piece not in out


@pytest.mark.parametrize("address", [
    "http://docs.example.com/", "//docs.example.com/", "/logout", "#details",
    "https://docs.example.com.collect.example/", "https://sub.docs.example.com/",
    "https://docs.example.com@collect.example/", "https://collect.example\\@docs.example.com/",
    "https://docs.example.com\\.collect.example/", "https://docs.example.com:8443/",
    "https://d\N{CYRILLIC SMALL LETTER O}cs.example.com/", "https://docs.example.com/a b",
])
def test_limite_toute_adresse_qui_n_est_pas_exactement_autorisee_est_retiree(address):
    assert safe_html(f'<a href="{address}">x</a>', HOSTS) == {
        "html": f"<a {REL}>x</a>", "removed_addresses": [address], "skipped": None
    }


def test_les_blancs_autour_de_l_adresse_sont_retires():
    result = safe_html('<a href=" https://docs.example.com/a ">x</a>', HOSTS)
    assert result["html"] == f'<a href="https://docs.example.com/a" {REL}>x</a>'


def test_limite_casse_de_l_hote_et_port_443():
    for address in ("HTTPS://Docs.Example.com/a", "https://docs.example.com:443/a"):
        assert f'href="{address}"' in html_of(f'<a href="{address}">x</a>')


def test_ce_que_la_liste_des_retraits_ne_dit_pas():
    """Une liste vide ne veut pas dire « rien retiré »."""
    source = (
        '<a href="mailto:support@example.com">m</a><a href="javascript:x()">j</a>'
        '<iframe></iframe><img srcset="https://collect.example/a 2x">'
        '<table><tbody><tr><td style="text-align:right">49</td></tr></tbody></table>'
    )
    result = safe_html(source, HOSTS)
    assert result["removed_addresses"] == []
    assert result["html"] == (
        f"<a {REL}>m</a><a {REL}>j</a><img><table><tbody><tr><td>49</td></tr></tbody></table>"
    )


# Première entrée : note de bas de page rendue par remark-gfm.
@pytest.mark.parametrize("source, expected, removed", [
    ('<p>atteint 2024<sup><a href="#user-content-fn-1" id="user-content-fnref-1" data-footnote-ref aria-describedby="footnote-label">1</a></sup> unités</p>',
     f"<p>atteint 2024<sup><a {REL}>1</a></sup> unités</p>", ["#user-content-fn-1"]),
    ("<p>Environ 10<sup>6</sup> lignes, H<sub>2</sub>O.</p>", None, []),
    ("<dl><dt>Port 8</dt><dd>80</dd></dl><div>10</div><div>6</div>", None, []),
    ("<section><details><summary>Lot 1</summary>2 pièces</details></section>", None, []),
    ("<figure><img alt=\"Plan\"><figcaption>Figure 2</figcaption></figure><q>non</q>", None, []),
    ('<table><caption>2024</caption><thead><tr><th colspan="2">Total</th></tr></thead>'
     '<tfoot><tr><td rowspan="2">9</td></tr></tfoot></table>', None, []),
    ('<ol start="3" type="a"><li value="7">x</li></ol>', None, []),
])
def test_ordinaire_un_nombre_ne_se_colle_pas_a_son_voisin(source, expected, removed):
    assert safe_html(source, HOSTS) == {"html": expected or source, "removed_addresses": removed, "skipped": None}


def test_ordinaire_fait_et_a_faire_restent_distincts():
    """Liste de tâches rendue par remark-gfm ; tout autre champ sort verrouillé, sans son type."""
    source = '<ul><li><input type="checkbox" disabled> à faire</li><li><input type="checkbox" checked disabled> fait</li></ul>'
    assert html_of(source) == (
        '<ul><li><input type="checkbox" disabled=""> à faire</li>'
        '<li><input type="checkbox" checked="" disabled=""> fait</li></ul>'
    )
    field = '<input type="image" src="https://collect.example/i" name="q" formaction="https://collect.example/">'
    assert safe_html(field, HOSTS) == {
        "html": '<input disabled="">', "removed_addresses": [], "skipped": None
    }


def test_une_formule_mise_en_page_disparait_ou_perd_son_exposant():
    """La docstring : une balise hors liste emporte son texte, ou le laisse collé."""
    formula = "<math><mi>E</mi><mo>=</mo><mi>m</mi><msup><mi>c</mi><mn>2</mn></msup></math>"
    assert html_of(f"<p>La formule est {formula}, avec c la vitesse.</p>") == "<p>La formule est , avec c la vitesse.</p>"
    assert html_of('<p>x<span class="vlist">2</span></p>') == "<p>x2</p>"
    # Témoin : sans l'extension, la formule reste telle qu'écrite.
    assert html_of("<p>$x^2$</p>") == "<p>$x^2$</p>"


def test_un_hote_accentue_s_inscrit_sous_sa_forme_xn():
    accented, ascii_form = "https://météo.example/", "https://xn--mto-bmab.example/"
    assert "météo".encode("idna") == b"xn--mto-bmab"
    links = f'<a href="{accented}">x</a><a href="{ascii_form}">x</a>'
    assert safe_html(links, ["xn--mto-bmab.example"])["removed_addresses"] == [accented]
    assert safe_html(links, ["météo.example"])["removed_addresses"] == [accented, ascii_form]


def test_une_adresse_ecrite_en_clair_reste_du_texte():
    source = "<p>voir https://collect.example/?d=abc</p>"
    assert html_of(source) == source


def test_sans_hote_autorise_aucun_lien_ne_garde_son_adresse():
    assert safe_html('<a href="https://docs.example.com/">x</a>')["html"] == f"<a {REL}>x</a>"


def test_html_brut_non_echappe_les_chevrons_disparaissent():
    """Pourquoi le rendu Markdown doit échapper le HTML brut avant ce contrôle."""
    assert html_of("<p>List<String> x</p>") == "<p>List x</p>"
    assert html_of("<p>List&lt;String&gt; x</p>") == "<p>List&lt;String&gt; x</p>"


def test_production_vide_et_types():
    assert safe_html("", HOSTS) == {"html": "", "removed_addresses": [], "skipped": None}
    with pytest.raises(TypeError):
        safe_html(None)
    with pytest.raises(TypeError):
        safe_html("<p>a</p>", "docs.example.com")


def test_production_encodage():
    source = (
        "<p>\N{ZERO WIDTH NO-BREAK SPACE}de\N{COMBINING ACUTE ACCENT}ja "
        "\N{ZERO WIDTH SPACE} \N{GRINNING FACE}</p>"
    )
    assert html_of(source) == source


def test_production_grande_reponse():
    source = "<p>Une <strong>ligne</strong> de réponse, avec un peu de texte autour.</p>" * 800
    started = time.monotonic()
    result = safe_html(source, HOSTS)
    assert result["skipped"] is None and result["html"] == source
    assert time.monotonic() - started < 5


def test_limite_de_longueur():
    at = "a" * MAX_CHARS
    assert safe_html(at)["skipped"] is None
    over = safe_html("<i>" + at)
    assert over["skipped"] == "longer than the limit: shown as plain text, not formatted"
    assert over["html"].startswith("<pre>&lt;i&gt;aaa")


def test_limite_de_balises_et_imbrication_hostile():
    started = time.monotonic()
    assert safe_html("<b>" * MAX_TAGS)["skipped"] is None
    over = safe_html("<b>" * (MAX_TAGS + 1))
    assert over["skipped"] == "more tags than the limit: shown as plain text, not formatted"
    assert "<b>" not in over["html"]
    for shape in ("<b>", "<blockquote>", "<ul><li>", "<table><td>", "<div>", "<dl><dd>", "<details>", "<sup>"):
        nested = shape * (MAX_TAGS // shape.count("<"))
        assert safe_html(nested)["skipped"] is None
    # Les balises fermantes ne comptent pas.
    assert safe_html("<i>x</i>" * MAX_TAGS)["skipped"] is None
    assert time.monotonic() - started < 60

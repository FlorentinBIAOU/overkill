"""Le tri des images d'une page, sans modèle et sans regarder l'image."""
import time

from n0 import sort_images

PAGE = """<!doctype html><html><body>
<img src="/pixel.gif" width="1" height="1">
<button><img src="/loupe.svg"> Rechercher</button>
<a href="/"><img src="/logo.png"></a>
<a href="/p/12"><img src="/chaussure.jpg"><h3>Chaussure Aurore</h3><span>49 €</span></a>
<a href="/p/12"><img src="/chaussure.jpg"></a>
<figure><img src="/chaussure.jpg"><figcaption>La semelle après 500 km</figcaption></figure>
<img src="/2026/IMG_2041.jpg" alt="IMG_2041">
<img src="/tableau.jpg" alt="">
<img src="/filet.png" alt="">
<img src="/port.jpg" alt="Le port de Sète au lever du jour">
</body></html>"""


def decisions(html):
    return [image["decision"] for image in sort_images(html)["images"]]


def one(html):
    return sort_images(html)["images"][0]


def test_point_de_rupture_un_tableau_declare_vide_ressort_comme_un_filet():
    """Le tableau et le filet de décoration portent tous deux alt="" : même réponse."""
    painting, border = sort_images(PAGE)["images"][7:9]
    assert painting["src"] == "/tableau.jpg" and border["src"] == "/filet.png"
    assert painting["decision"] == border["decision"] == "declared empty"
    assert painting["reason"] == border["reason"] == "the author left the text empty and nothing here checks why"
    # Témoin : sans attribut alt, le même tableau est signalé.
    assert one('<img src="/tableau.jpg">')["decision"] == "describe"


def test_un_texte_faux_ressort_non_verifie():
    wrong = one('<img src="/port.jpg" alt="Un chat sur un canapé">')
    assert (wrong["decision"], wrong["reason"]) == (
        "unchecked", "a text is present and was not compared with the picture")


def test_dix_images_un_seul_texte_ecrit():
    """Sur dix images, le code n'écrit qu'un texte : celui du pixel."""
    images = sort_images(PAGE)["images"]
    assert decisions(PAGE) == [
        "empty", "confirm empty", "name the link", "confirm empty", "name the link",
        "describe", "describe", "declared empty", "declared empty", "unchecked"]
    assert [image["src"] for image in images if image["decision"] == "empty"] == ["/pixel.gif"]


def test_le_meme_fichier_a_trois_places_appelle_trois_reponses():
    same = [image for image in sort_images(PAGE)["images"] if image["src"] == "/chaussure.jpg"]
    assert [image["decision"] for image in same] == ["confirm empty", "name the link", "describe"]
    assert same[0]["link"] == "Chaussure Aurore 49 €"
    assert same[0]["reason"] == "the link or button already carries the text given in « link »"
    assert same[1]["reason"] == "no text, label or other image names this link or button"
    assert (same[2]["reason"], same[2]["caption"]) == ("no alternative text", "La semelle après 500 km")


def test_ce_que_le_balisage_cache_recoit_un_texte_vide():
    for html in ('<img src="a.png" role="presentation">', '<img src="a.png" role="none">',
                 '<img src="a.png" aria-hidden="true">', '<img src="a.gif" width="1" height="0">',
                 '<a href="/x" aria-hidden="true"><img src="a.png" alt=""></a>'):
        image = one(html)
        assert (image["decision"], image["alt"]) == ("empty", "")
        assert image["reason"] == "the markup hides this image or its link, or shrinks it to a pixel"
    # Une image cachée, seule dans un lien visible, laisse ce lien sans nom.
    assert one('<a href="/x"><img src="a.png" aria-hidden="true"></a>')["decision"] == "name the link"
    # Au-dessus du pixel, et sur une boîte englobante, rien n'est conclu.
    assert one('<img src="a.gif" width="2" height="1">')["decision"] == "describe"
    assert one('<div aria-hidden="true"><img src="a.gif"></div>')["decision"] == "describe"


def test_les_textes_que_personne_n_a_ecrits():
    for alt in ("IMG_2041", "DSC 0042", "image", "Photo 3", "Capture d’écran 2026-12-01 à 10.22.33",
                "Screenshot 2026-12-01 at 10.22.33", "WhatsApp Image 2026-12-01 at 10.22.33", "sans titre", "P1020304", "DJI_0042",
                "Capture d'e\N{COMBINING ACUTE ACCENT}cran 3"):
        assert one(f'<img src="x.jpg" alt="{alt}">')["reason"] == "the text is only a generic word or an automatic name", alt
    assert one('<img src="x.jpg" alt="plage.JPG">')["reason"] == "the text ends like the name of an image file"
    caption = '<figure><img src="x.jpg" alt="Le port"><figcaption>Le  port</figcaption></figure>'
    assert one(caption)["reason"] == "the text repeats the caption"
    for alt in ("Photo de classe", "Imagerie médicale", "Image du port", "Icône décorative", "DJI", "Le format .svg"):
        assert one(f'<img src="x.jpg" alt="{alt}">')["decision"] == "unchecked", alt


def test_un_texte_egal_au_nom_du_fichier_peut_etre_le_bon():
    """Un logo, un drapeau, une ville : le texte est gardé, et la raison dit l'égalité."""
    same = "the text is also the name of the file and was not compared with the picture"
    for src, alt in (("/logos/airbus.svg", "Airbus"), ("/img/france.png", "France"), ("/paris.jpg", "Paris"),
                     ("coca-cola.svg", "Coca-Cola"), ("3m.svg", "3M"), ("/a/plage-2.jpg?w=300", "Plage-2"),
                     ("/%C3%A9t%C3%A9.png#v2", "été")):
        for html in (f'<img src="{src}" alt="{alt}">', f'<a href="/x"><img src="{src}" alt="{alt}"></a>'):
            image = one(html)
            assert (image["decision"], image["alt"], image["reason"]) == ("unchecked", alt, same), html
    assert one('<img src="/img/logo-airbus.svg" alt="Airbus">')["reason"] == (
        "a text is present and was not compared with the picture")


def test_un_lien_dont_le_seul_nom_est_un_mauvais_texte():
    for alt, reason in (("IMG_2041", "the text is only a generic word or an automatic name"),
                        ("plan.png", "the text ends like the name of an image file"),
                        ("Photo", "the text is only a generic word or an automatic name")):
        image = one(f'<a href="/x"><img src="x.jpg" alt="{alt}"></a>')
        assert (image["decision"], image["reason"]) == ("name the link", reason)
    # Le lien n'a que ce texte : la légende d'à côté, hors du lien, ne le rend pas superflu.
    assert one('<figure><a href="/g"><img src="v.jpg" alt="Le port"></a><figcaption>Le port</figcaption></figure>')[
        "decision"] == "unchecked"
    hidden = one('<a href="/x"><img src="a.png" alt="Accueil" aria-hidden="true"></a>')
    assert (hidden["decision"], hidden["reason"]) == (
        "name the link", "no text, label or other image names this link or button")


def test_attributs_en_capitales_ou_sans_guillemets():
    old = ('<A HREF="/port"><IMG SRC="/port1.jpg" ALT="Le port de Sète" WIDTH="300"></A>'
           '<IMG SRC="p.gif" WIDTH="1" HEIGHT="1">')
    images = sort_images(old)["images"]
    assert [(image["src"], image["decision"], image["alt"]) for image in images] == [
        ("/port1.jpg", "unchecked", "Le port de Sète"), ("p.gif", "empty", "")]
    assert decisions("<a href=/fr><img src=/france.png alt=France></a><img src=p.gif width=1 height=1>") == [
        "unchecked", "empty"]
    assert decisions("<BUTTON><IMG SRC=loupe.svg> Rechercher</BUTTON>") == ["confirm empty"]
    assert decisions('<img src="a.png" ROLE="PRESENTATION"><a href="/x" ARIA-HIDDEN="TRUE"><img src="a.png"></a>') == [
        "empty", "empty"]
    assert [image["alt"] for image in sort_images('<img ALT="un" alt="deux"><img alt="un" ALT="deux">')["images"]] == [
        "un", "un"]
    assert sort_images('<INPUT TYPE="IMAGE" SRC=ok.png><DIV STYLE="background:url(a.png)"></DIV><SVG></SVG>')["not_read"] == 3


def test_une_image_ecrite_dans_une_zone_de_texte_n_en_est_pas_une():
    for tag in ("textarea", "title", "template"):
        assert sort_images(f"<{tag}><img src=a.png></{tag}><img src=b.png>")["images"][0]["src"] == "b.png", tag


def test_ce_qui_nomme_un_lien():
    for inside in ('aria-label="Accueil"', 'aria-labelledby="t1"'):
        assert one(f'<a href="/" {inside}><img src="logo.png"></a>')["decision"] == "confirm empty"
    assert one('<a href="/" title="Accueil"><img src="logo.png"></a>')["decision"] == "name the link"
    pair = '<a href="/"><img src="a.png" alt="Accueil"><img src="b.png"></a>'
    assert decisions(pair) == ["unchecked", "confirm empty"]
    assert decisions('<a name="ancre"><img src="a.png"></a>') == ["describe"]
    assert decisions('<a href="/"><style>a{b:c}</style><img src="a.png"></a>') == ["name the link"]


def test_ce_qui_n_est_pas_trie_est_compte():
    other = '<svg></svg><input type="image" src="ok.png"><div style="background:url(a.png)"></div>'
    assert sort_images(other) == {"images": [], "not_read": 3, "reason": "no img element in this HTML"}


def test_production_entree_vide():
    for nothing in ("", "   ", None, "du texte"):
        assert sort_images(nothing) == {"images": [], "not_read": 0, "reason": "no img element in this HTML"}


def test_production_encodage_et_fins_de_ligne():
    assert decisions(PAGE.replace("\n", "\r\n")) == decisions(PAGE)
    assert one('<img src="\r\n x.jpg\n" alt="\r\n">')["decision"] == "declared empty"
    assert one('<img src="x.jpg" alt>')["decision"] == "declared empty"
    assert one('<img src="x.jpg" alt="&nbsp;">')["decision"] == "declared empty"
    assert one('<a href="/"><img src="x.jpg">\N{ZERO WIDTH SPACE}</a>')["decision"] == "name the link"
    assert one('<a href="/"><img src="x.jpg">L&#39;<b>été</b></a>')["link"] == "L' été"
    assert one('<img src="x.jpg" alt="premier" alt="image">')["alt"] == "premier"
    assert one('<img src="p.gif" data-src="/vraie.jpg">')["src"] == "/vraie.jpg"
    assert len(one('<img src="data:image/png;base64,' + "A" * 5000 + '">')["src"]) == 80


def test_production_page_enorme_et_html_hostile():
    start = time.perf_counter()
    assert len(sort_images(PAGE * 100)["images"]) == 1000
    assert sort_images("<" * 100_000)["images"] == []
    assert len(sort_images('<figure><img src="a.jpg">' * 500)["images"]) == 500
    assert decisions('<img src="a.jpg" alt="image' + " at" * 50_000 + 'x">') == ["unchecked"]
    assert time.perf_counter() - start < 10

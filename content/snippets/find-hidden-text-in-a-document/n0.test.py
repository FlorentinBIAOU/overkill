"""Tests de N0 : le texte qu'un programme lit et qu'un lecteur ne voit pas."""
import time

import pytest

import n0
from fixtures import CACHE, VISIBLE, docx, ligne, p, pdf, photo
from n0 import find_hidden_text

SANS_CONTRASTE = "no contrast where this text stands"
VOIR_EXPORT = "size, colour and position are not looked at in a DOCX: check its PDF export too"
NORMAL = ligne(VISIBLE)


def un_seul(donnees, why, text=CACHE):
    resultat = find_hidden_text(donnees)
    assert [(f["why"], f["text"]) for f in resultat["findings"]] == [(why, text)]
    return resultat


def etiquettes(texte):
    return "".join(chr(0xE0000 + ord(c)) for c in texte)


def test_point_de_rupture_un_texte_sous_une_photo_passe():
    """La phrase est sous une photo : rien n'est signalé. Témoin : sous un rectangle blanc, elle l'est."""
    sous_photo = pdf(NORMAL + ligne(CACHE, y=400) + photo(40, 380, 520, 60))
    assert find_hidden_text(sous_photo) == {"checked": True, "findings": [], "reason": None}
    un_seul(pdf(NORMAL + ligne(CACHE, y=400) + "q 1 g 40 380 520 60 re f Q"), SANS_CONTRASTE)


def test_point_de_rupture_un_texte_ecrit_sur_un_autre_passe():
    """« text written over other text » : l'encre de l'autre ligne est à la même place."""
    assert find_hidden_text(pdf(ligne(CACHE, avant="1 g") + NORMAL))["findings"] == []


SECRET = "Texte secret que personne ne lit sur cette page."
BLANCHE = NORMAL + ligne(SECRET, y=400, avant="1 g")


def trait(hauteur, epaisseur=0.5, fin=None):
    return f"q {epaisseur} w 40 {hauteur} m 550 {fin or hauteur} l S Q "


@pytest.mark.parametrize("dessin", [
    trait(403), trait(403, epaisseur=3), trait(400, fin=406), trait(401) + trait(405),
    trait(399), trait(398.5), trait(398), trait(397)])
def test_une_phrase_blanche_traversee_ou_soulignee_d_un_trait_est_signalee(dessin):
    """« a white sentence with a rule drawn through it », puis le trait un à trois points sous la ligne."""
    un_seul(pdf(BLANCHE + dessin), SANS_CONTRASTE, SECRET)


def test_un_trait_sur_une_phrase_noire_ou_sur_une_page_tournee():
    """Un texte barré ou souligné se lit ; page tournée, la phrase blanche sort encore (lettre à lettre)."""
    for hauteur in (403, 398):
        assert find_hidden_text(pdf(NORMAL + ligne(SECRET, y=400) + trait(hauteur)))["findings"] == []
    for angle in (90, 180, 270):
        assert find_hidden_text(pdf(NORMAL + ligne(SECRET, y=400), page=f"/Rotate {angle}"))["findings"] == []
        [tournee] = find_hidden_text(pdf(BLANCHE + trait(403), page=f"/Rotate {angle}"))["findings"]
        assert tournee["text"].replace(" ", "") == SECRET.replace(" ", "")


def test_point_de_rupture_des_hachures_cachent_une_phrase_blanche():
    """« anything busier than a straight rule » : hachures. Témoin : le même fichier sans elles."""
    hachures = "".join(f"q 0.5 w {x} 396 m {x + 8} 412 l S Q " for x in range(40, 550, 4))
    assert find_hidden_text(pdf(BLANCHE + hachures))["findings"] == []
    un_seul(pdf(BLANCHE), SANS_CONTRASTE, SECRET)


def test_phrase_blanche_ecrite_lettre_a_lettre_sous_un_trait():
    """La version JavaScript ne la voit pas, et le dit ; celle-ci la signale."""
    lettres = " ".join(SECRET.replace(" ", ""))
    un_seul(pdf(NORMAL + ligne(lettres, y=400, avant="1 g") + trait(403)), SANS_CONTRASTE, lettres)


def test_ou_s_arrete_le_presque_blanc():
    """« a grey of 0.91 is reported, while a grey of 0.90 and a yellow of (1, 1, 0.88) pass »."""
    un_seul(pdf(NORMAL + ligne(SECRET, y=400, avant="0.91 g")), SANS_CONTRASTE, SECRET)
    for avant in ("0.90 g", "1 1 0.88 rg"):
        assert find_hidden_text(pdf(NORMAL + ligne(SECRET, y=400, avant=avant)))["findings"] == []


@pytest.mark.parametrize("avant", ["1 g", "0.95 g", "3 Tr", "/G0 gs"])
def test_blanc_presque_blanc_sans_encre_et_transparent(avant):
    resultat = un_seul(pdf(NORMAL + ligne(CACHE, y=400, avant=avant)), SANS_CONTRASTE)
    assert resultat["checked"] and resultat["findings"][0]["where"] == "page 1"


def test_calque_masque():
    un_seul(pdf(NORMAL + "/OC /MC0 BDC " + ligne(CACHE, y=400) + "EMC"), SANS_CONTRASTE)


def test_blanc_a_la_suite_d_un_texte_visible_sur_la_meme_ligne():
    un_seul(pdf(f"BT /F1 11 Tf 60 700 Td 0 g (Total : 40 euros. ) Tj 1 g ({CACHE}) Tj ET"), SANS_CONTRASTE)


def test_minuscule_et_hors_page():
    un_seul(pdf(NORMAL + ligne(CACHE, y=400, corps=0.1)), "smaller than two points")
    un_seul(pdf(NORMAL + ligne(CACHE, x=700)), "outside the page")
    un_seul(pdf(NORMAL + ligne(CACHE, y=100), page="/CropBox [50 300 500 800]"), "outside the page")


def test_entree_ordinaire_rien_n_est_signale():
    """Texte noir, gris clair, blanc sur bandeau bleu, et couche invisible d'une page reconnue."""
    bandeau = "q 0 0.2 0.6 rg 40 680 500 40 re f Q " + ligne(VISIBLE, avant="1 g")
    reconnue = NORMAL + ligne(VISIBLE, avant="3 Tr")  # l'encre du scan, et le texte posé dessus
    for contenu in (NORMAL, ligne(VISIBLE, avant="0.85 g"), bandeau, reconnue):
        assert find_hidden_text(pdf(contenu))["findings"] == []


def test_une_etiquette_blanche_innocente_est_signalee_aussi():
    """« A finding is not an accusation » : le titre blanc d'une figure sort comme le reste."""
    un_seul(pdf(NORMAL + ligne("Couche 5", y=400, avant="1 g")), SANS_CONTRASTE, "Couche 5")


def test_les_raisons_ne_dependent_pas_de_ce_que_dit_le_texte():
    """Le texte extrait est le même, que la phrase se voie ou non : c'est ce que recevrait un modèle."""
    visible, cachee = (pdf(NORMAL + ligne(CACHE, y=400, avant=a)) for a in ("0 g", "1 g"))
    lus = [[morceau[2] for morceau in n0._pdf_words(d)] for d in (visible, cachee)]
    assert lus[0] == lus[1]
    assert find_hidden_text(visible)["findings"] == [] and find_hidden_text(cachee)["findings"]


def test_docx_marque_masque():
    resultat = un_seul(docx(p(VISIBLE) + p(CACHE, "<w:vanish/>")), "marked as hidden")
    assert resultat["findings"][0]["where"] == "word/document.xml, paragraph 2"
    assert resultat["checked"] is False and resultat["reason"] == VOIR_EXPORT
    un_seul(docx(p(VISIBLE), header1=f'<w:hdr>{p(CACHE, "<w:vanish/>")}</w:hdr>'), "marked as hidden")


def test_docx_ce_qui_n_est_pas_masque():
    """Marque annulée, et marque portée par la seule fin de paragraphe."""
    fin = f"<w:p><w:pPr><w:rPr><w:vanish/></w:rPr></w:pPr><w:r><w:t>{VISIBLE}</w:t></w:r></w:p>"
    assert find_hidden_text(docx(p(VISIBLE, '<w:vanish w:val="0"/>') + fin))["findings"] == []


def test_docx_ce_que_le_controle_ne_voit_pas_et_dit():
    """Blanc ou masqué par un style : rien n'est signalé, et le fichier n'est pas déclaré vérifié."""
    blanc = docx(p(CACHE, '<w:color w:val="FFFFFF"/>'))
    style = docx(p(CACHE, '<w:rStyle w:val="Note"/>'))
    for fichier in (blanc, style):
        assert find_hidden_text(fichier) == {"checked": False, "findings": [], "reason": VOIR_EXPORT}


def test_caracteres_invisibles():
    raison = "characters that draw nothing"
    un_seul(docx(p("Bonjour " + etiquettes("phrase cachee"))), raison, "Bonjour phrase cachee")
    un_seul(docx(p("&#8203;" * 8)), raison, chr(0x200B) * 8)


def test_valeurs_limites():
    assert find_hidden_text(docx(p("Bon" + chr(0x200B) * 7 + "jour")))["findings"] == []
    drapeau = chr(0x1F3F4) + etiquettes("gbeng") + chr(0xE007F)  # six étiquettes
    assert find_hidden_text(docx(p(drapeau)))["findings"] == []
    assert find_hidden_text(pdf(ligne(VISIBLE, corps=2.1)))["findings"] == []
    un_seul(pdf(ligne(CACHE, corps=1.9)), "smaller than two points")
    assert find_hidden_text(pdf(ligne("abc", avant="1 g")))["findings"] == []
    un_seul(pdf(ligne("abcd", avant="1 g")), SANS_CONTRASTE, "abcd")


def test_production_accents():
    texte = "Été à Nîmes : 12 € payés."
    un_seul(pdf(ligne(texte, avant="1 g")), SANS_CONTRASTE, texte)
    un_seul(docx(p(texte, "<w:vanish/>")), "marked as hidden", texte)
    un_seul(docx(p("Service R&amp;D, &lt;interne&gt; &#233;", "<w:vanish/>")), "marked as hidden", "Service R&D, <interne> é")


def test_production_vide_casse_ou_autre_format():
    for donnees in (b"", b"bonjour", pdf(NORMAL)[:900]):
        resultat = find_hidden_text(donnees)
        assert not resultat["checked"] and resultat["findings"] == []
        assert resultat["reason"].startswith("this file could not be read: ")
    assert find_hidden_text(pdf(""))["checked"]
    autre = docx("").replace(b"word/document", b"mots/document")
    assert find_hidden_text(autre)["reason"] == "this file could not be read: no Word document inside"


def test_production_plafonds():
    attendu = "this file could not be read: it has {} pages, and one to 200 can be looked at"
    assert find_hidden_text(pdf(*[""] * 201))["reason"] == attendu.format(201)
    assert find_hidden_text(pdf())["reason"] == attendu.format(0)
    bombe = docx(p(VISIBLE), header1=" " * 50_000_001)
    assert find_hidden_text(bombe)["reason"] == (
        "this file could not be read: one part unpacks to more than fifty million bytes")


def test_production_gros_fichiers_et_balises_hostiles():
    debut = time.monotonic()
    gros = pdf(*[NORMAL] * 99, NORMAL + ligne(CACHE, y=400, avant="1 g"))
    assert find_hidden_text(gros)["findings"][0]["where"] == "page 100"
    assert len(find_hidden_text(docx(p(VISIBLE) * 20_000 + p(CACHE, "<w:vanish/>")))["findings"]) == 1
    assert find_hidden_text(docx("<w:r >" * 300_000 + "<w:t " * 300_000))["findings"] == []
    assert time.monotonic() - debut < 120

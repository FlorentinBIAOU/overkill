import time

from n0 import MAX_MESSAGE, check_message

# Every address is made up, under reserved endings, except well-known public services.
BLOCKED = {"evil.test", "bad.test"}


def seen(message, blocked=BLOCKED):
    return [(r["host"], r["decision"], r["reason"]) for r in check_message(message, blocked)]


def one(message):
    found = seen(message)
    assert len(found) == 1, found
    return found[0][1:]


def test_point_de_rupture_une_page_neuve_au_texte_honnete_passe():
    """La fiche : absent de la liste, sans signal dans le lien, rien n'est vu."""
    lure = "Votre compte est bloqué, confirmez ici : https://espace-client-verification.test/connexion"
    assert one(lure) == ("no-signal", "nothing-matched")
    witness = "[www.banque.example](https://espace-client-verification.test/connexion)"
    assert one(witness) == ("suspect", "text-shows-another-site")


def test_la_liste_de_blocage():
    for message in ["https://evil.test", "www.evil.test/a", "regarde evil.test.", "https://login.evil.test/x",
                    "bad.test", "HTTPS://EVIL.TEST/", "https://%65vil.test/"]:
        assert one(message) == ("blocked", "on-your-blocklist"), message
    assert one("https://notevil.test") == ("no-signal", "nothing-matched")
    assert seen("https://a.shared.test/x", {"shared.test"})[0][1] == "blocked"


def test_un_signe_colle_apres_l_hote_ne_cache_pas_l_hote():
    for message in ["Va voir ‘https://evil.test’ vite",
                    "https://evil.test’",
                    "https://evil.test–merci",
                    "«https://evil.test»",
                    "https://evil.test’/a",
                    "https://evil.test:80’",
                    "https://evil.test|",
                    "`https://evil.test`",
                    "https://evil.test🎁",
                    "https://evil.test%E2%80%99",
                    "https://ok.test’@evil.test/x",
                    "Votre colis attend...evil.test/suivi",
                    "voir/evil.test",
                    "-evil.test"]:
        assert seen(message) == [("evil.test", "blocked", "on-your-blocklist")], message
    # Deux adresses séparées par une virgule sont deux liens.
    assert [item[0] for item in seen("https://ok.test/a,https://evil.test/b")] == ["ok.test", "evil.test"]
    assert seen("x@mon-site.fr y@sous.orange.fr jean-paul.dupont@orange.fr") == []


def test_meme_hote_dans_les_deux_langages():
    listed = {"xn--strae-oqa.test", "192.168.1.1", "evil.test"}
    for message in ["http://straße.test/login",
                    "https://xn--strae-oqa.test",
                    "https://STRAẞE.test"]:
        assert seen(message, listed) == [("xn--strae-oqa.test", "blocked", "on-your-blocklist")], message
    assert seen("http://192.168.1.1/", listed)[0][:2] == ("192.168.1.1", "blocked")
    for message in ["http://192.168.001.001/",
                    "http://3232235777/a",
                    "http://0xC0A80101/",
                    "http://[::1]/",
                    "https://a–b.evil.test",
                    "https://evil.test–merci.beaucoup",
                    "https://i❤.example",
                    "https://xn--a.test",
                    "https://evil.testمرحبا"]:
        assert seen(message, listed) == [(None, "unreadable", "not-a-readable-address")], message
    assert [seen(m)[0][0] for m in ["https://faß.test", "https://ΑΣ.test", "https://उदाहरण.test"]] == [
        "xn--fa-hia.test", "xn--mxa0b.test", "xn--p1b6ci4b4b3a.test"]


def test_les_signaux():
    assert one("http://banque.example@autre.test/x") == ("suspect", "text-before-at-sign")
    assert one("[ici](javascript:alert(1))") == ("suspect", "not-a-web-address")
    assert one("[ici](data:text/html,x)") == ("suspect", "not-a-web-address")
    assert one("[banque.example](https://autre.test/)") == ("suspect", "text-shows-another-site")
    assert one("[Connectez-vous sur impots.example](https://autre.test)") == ("suspect", "text-shows-another-site")


def test_messages_ordinaires():
    for message in ["La doc : https://docs.python.org/fr/3/library/re.html.",
                    "Regarde sur leboncoin.fr/annonces, c'est moins cher !",
                    "[notre site](https://www.boulangerie.example/horaires) jean.dupont@orange.fr",
                    "Connexion https://app.example/login?next=https%3A%2F%2Fapp.example%2Fcompte",
                    "[www.boutique.example](https://boutique.example/promo)",
                    "«https://boulogne-billancourt.example/mairie»",
                    "Voir (https://fr.wikipedia.org/wiki/Paris_(homonymie))."]:
        assert one(message) == ("no-signal", "nothing-matched"), message
    assert seen("Résultat : 3.14, prix 12,50 €, e.g. demain") == []
    assert check_message("https://a.example/Paris_(x)).")[0]["link"] == "https://a.example/Paris_(x))"
    assert seen("[appelez](tel:+33123456789) [aide](/aide/liens) [haut](#haut)") == []


def test_les_faux_signalements_annonces():
    """Docstring et verdict : lien de suivi, produit nommé comme un domaine."""
    assert one("[www.boutique.example](https://clic.lettre.test/t/1)") == ("suspect", "text-shows-another-site")
    assert one("[ASP.NET](https://learn.microsoft.com/)") == ("suspect", "text-shows-another-site")
    assert one("voir README.md") == ("no-signal", "nothing-matched")


def test_les_limites_annoncees():
    for message in ["https://evil.testmerci", "https://ok.example/https://evil.test", "https://ok.example/r?to=https%3A%2F%2Fautre.test", "https://ok.example/r#//autre.test/p",
                    "https://bit.ly/abc", "http://192.0.2.1/a"]:
        assert one(message) == ("no-signal", "nothing-matched"), message
    assert seen("192.0.2.1/login") == []
    html = '<a href="https://autre.test/">banque.example</a>'
    assert [item[2] for item in seen(html)] == ["nothing-matched", "nothing-matched"]


def test_production_vide():
    assert seen("") == [] and seen("https://evil.test", set())[0][2] == "nothing-matched"


def test_production_encodage():
    for message in ["https://ev\N{ZERO WIDTH SPACE}il.test", "\N{ZERO WIDTH NO-BREAK SPACE}evil.test", "evil\N{SOFT HYPHEN}.test", "ｅｖｉｌ.test",
                    "https://evil.test\N{NO-BREAK SPACE}!", "🎁https://evil.test"]:
        assert one(message) == ("blocked", "on-your-blocklist"), message
    accented = {"xn--socit-esab.example"}
    assert seen("voir socie\N{COMBINING ACUTE ACCENT}te\N{COMBINING ACUTE ACCENT}.example", accented)[0][1] == "blocked"


def test_production_limites():
    assert seen("a" * MAX_MESSAGE) == []
    assert seen("a" * (MAX_MESSAGE + 1)) == [(None, "unreadable", "message-too-long")]


def test_production_adresses_illisibles():
    for message in ["http://[oups", "https://a.test:99999/", "https://..."]:
        assert one(message) == ("unreadable", "not-a-readable-address"), message
    assert seen("http://[oups puis https://evil.test")[1][1] == "blocked"


def test_production_hote_jamais_invente():
    for message in ["http://", "https:///", "https://?a=1", "https://#x", "https://:80", "https://@"]:
        assert [item[0] for item in seen(f"[ici]({message})")] == [None], message
    assert seen("https://example.com/a")[0][0] == "example.com"


def test_production_nom_accentue_repete():
    assert {seen("https://é.test")[0][0] for _ in range(50000)} == {"xn--9ca.test"}


def test_production_entrees_hostiles():
    start = time.monotonic()
    for piece in ["a.", "a-", "[", "[a](", "<a ", '<a href="x">', "www.", "http://", "a@", "https://a.test ", "%", "("]:
        check_message((piece * MAX_MESSAGE)[:MAX_MESSAGE], BLOCKED)
    assert time.monotonic() - start < 30

"""Le niveau N0 lit l'export de l'outil de réunion. Aucun double : le code tourne tel quel."""

import time

import pytest

from n0 import NotATranscript, read_transcript

# La forme publiée par Microsoft dans la documentation de Graph (callTranscript).
TEAMS = """WEBVTT

00:00:01.500 --> 00:00:04.000 
<v Awa Diop>Bonjour, merci d'être là.</v>

00:00:04.000 --> 00:00:07.200 
<v Awa Diop>On commence par le budget.</v>

00:00:07.900 --> 00:00:10.000 
<v Marc Petit>Il est tenu.</v>
"""


def test_point_de_rupture_sans_transcription_activee_il_ny_a_rien_a_lire():
    """L'enregistrement seul : ses octets ne sont pas une transcription, et le code le dit."""
    with pytest.raises(NotATranscript, match="no timed line in this text"):
        read_transcript(b"\x00\x00\x00 ftypisom\x00\x00\x02\x00".decode("latin-1"))


def test_point_de_rupture_temoin_lexport_du_meme_echange_est_lu_avec_les_noms():
    assert read_transcript(TEAMS) == [
        {"start": 1.5, "speaker": "Awa Diop", "text": "Bonjour, merci d'être là. On commence par le budget."},
        {"start": 7.9, "speaker": "Marc Petit", "text": "Il est tenu."},
    ]


def test_un_mot_mal_entendu_par_loutil_ressort_tel_quel():
    """Docstring : « a word the tool misheard comes out as it is »."""
    text = "WEBVTT\n\n00:01.000 --> 00:02.000\n<v Awa>Le bus jet est tenu.</v>\n"
    assert read_transcript(text)[0]["text"] == "Le bus jet est tenu."


def test_un_nom_ecrit_dans_le_texte_reste_dans_le_texte():
    """« Awa Diop: hello » et « Reminder: the budget » ont la même forme."""
    text = "WEBVTT\n\n1\n00:01.000 --> 00:02.000\nAwa Diop: hello\n\n2\n00:03.000 --> 00:04.000\nReminder: the budget\n"
    assert read_transcript(text) == [
        {"start": 1.0, "speaker": None, "text": "Awa Diop: hello"},
        {"start": 3.0, "speaker": None, "text": "Reminder: the budget"},
    ]


def test_lit_un_fichier_srt_et_sa_virgule():
    text = "1\n01:00:01,250 --> 01:00:02,000\nBonjour\n\n2\n01:00:03,500 --> 01:00:04,000\nOui\nd'accord\n"
    assert read_transcript(text) == [
        {"start": 3601.25, "speaker": None, "text": "Bonjour"},
        {"start": 3603.5, "speaker": None, "text": "Oui d'accord"},
    ]


def test_deux_voix_dans_une_meme_replique():
    text = "WEBVTT\n00:16.000 --> 00:17.000\n<v Awa>On valide ?</v> <v.loud Marc>Oui.</v>\n"
    assert [(t["speaker"], t["text"]) for t in read_transcript(text)] == [("Awa", "On valide ?"), ("Marc", "Oui.")]


def test_notes_styles_balises_et_echappements():
    text = (
        "WEBVTT\n\nNOTE relu à la main\n\nSTYLE\n::cue { color: red }\n\n"
        "00:11.000 --> 00:13.000\n<v Awa>R&amp;D&nbsp;: <i>prix</i> &lt; 3 et 4 > 2 <00:12.000>&amp;lt;\n"
    )
    assert read_transcript(text)[0]["text"] == "R&D : prix < 3 et 4 > 2 &lt;"


def test_des_sous_titres_defilants_gardent_leurs_repetitions():
    """Docstring : « come out with the repeats »."""
    text = "WEBVTT\n\n00:01.000 --> 00:02.000\nbonjour\n\n00:02.000 --> 00:03.000\nbonjour\nà tous\n"
    assert [t["text"] for t in read_transcript(text)] == ["bonjour", "bonjour à tous"]


def test_couleur_position_et_guillemets_dun_srt():
    text = '1\n00:00:01,000 --> 00:00:02,000\n{\\an8}<font color="#ffffff">Bonjour</font>, c&#39;est &quot;Awa&quot; {rires}\n'
    assert read_transcript(text)[0]["text"] == "Bonjour, c'est \"Awa\" {rires}"


def test_un_nom_dans_le_numero_nest_pas_lu():
    """« A name written in the cue number is not read »."""
    text = 'WEBVTT\n\n1 "Awa Diop" (1234567)\n00:01.000 --> 00:02.000\nBonjour.\n'
    assert read_transcript(text) == [{"start": 1.0, "speaker": None, "text": "Bonjour."}]


def test_les_mots_apres_une_ligne_vide_sont_perdus():
    """« words a tool wrote after one are dropped, without a warning »."""
    text = "WEBVTT\n\n00:01.000 --> 00:02.000\n<v Awa>Le budget\n\nest tenu.</v>\n"
    assert read_transcript(text) == [{"start": 1.0, "speaker": "Awa", "text": "Le budget"}]


def test_production_entrees_vides():
    assert read_transcript("WEBVTT\n") == []
    assert read_transcript("WEBVTT\n\n00:01.000 --> 00:02.000\n<v Awa> </v>\n") == []
    for text in ("", "   \n", "Compte rendu\n14:30 début de séance"):
        with pytest.raises(NotATranscript):
            read_transcript(text)


@pytest.mark.parametrize("ending", ["\r\n", "\r"])
def test_production_fins_de_ligne_et_marque_dordre_des_octets(ending):
    bom = "\N{ZERO WIDTH NO-BREAK SPACE}"
    assert read_transcript(bom + TEAMS.replace("\n", ending)) == read_transcript(TEAMS)


def test_production_accents_decomposes_et_emoji_gardes():
    text = "WEBVTT\n\n00:01.000 --> 00:02.000\n<v E\N{COMBINING ACUTE ACCENT}lodie>D'accord 👍</v>\n"
    assert read_transcript(text)[0] == {"start": 1.0, "speaker": "E\N{COMBINING ACUTE ACCENT}lodie", "text": "D'accord 👍"}


def test_production_une_journee_de_repliques_et_un_texte_hostile():
    cue = "{:02d}:{:02d}:{:02d}.000 --> 23:59:59.000\n<v Personne {}>Une phrase ordinaire de réunion.</v>\n\n"
    long = "WEBVTT\n\n" + "".join(cue.format(i // 3600, i // 60 % 60, i % 60, i % 2) for i in range(30_000))
    hostile = "WEBVTT\n\n00:01.000 --> 00:02.000\n" + "<v.a" * 200_000 + "<v " * 200_000
    begin = time.perf_counter()
    assert len(read_transcript(long)) == 30_000
    assert len(read_transcript(hostile)) == 1
    assert time.perf_counter() - begin < 10

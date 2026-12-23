"""
ffmpeg et whisper-cli sont remplacés par un double local : il écrit le son et la
réponse que le test lui donne, à la forme de whisper.cpp 1.9.6.

Ce que ces tests prouvent : les commandes lancées, la lecture de la réponse, les
doutes, les silences signalés, les pannes. Ce qu'ils ne prouvent pas : que le
moteur entend juste. Les vrais essais sont dans le relevé de la fiche.
"""

import array
import json
import os
import subprocess
import time
import wave

import pytest

import n2
from n2 import TranscriptionFailed, transcribe


def line(start, end, text, sure=0.95):
    tokens = [{"text": "[_BEG_]", "p": 0.01}, {"text": " mot", "p": sure}, {"text": ".", "p": sure}]
    return {"offsets": {"from": int(start * 1000), "to": int(end * 1000)}, "text": " " + text, "tokens": tokens}


class FakeCommands:
    """sound : une liste de (secondes, amplitude) ; said : les lignes du moteur."""

    def __init__(self, said=(), sound=((5, 9000),), raw=None, fail=None, absent=None):
        self.said, self.sound, self.raw, self.fail, self.absent = said, sound, raw, fail, absent
        self.calls, self.folder = [], None

    def __call__(self, command, **options):
        self.calls.append(command)
        assert options == {"capture_output": True, "text": True, "errors": "replace"}
        if command[0] == self.absent:
            raise FileNotFoundError(command[0])
        if command[0] == self.fail:
            return subprocess.CompletedProcess(command, 1, "", "Invalid data found\n")
        if command[0] == "ffmpeg":
            self.folder = os.path.dirname(command[-1])
            with wave.open(command[-1], "wb") as out:
                out.setnchannels(1)
                out.setsampwidth(2)
                out.setframerate(16_000)
                for seconds, level in self.sound:
                    out.writeframes(array.array("h", [level, -level] * int(seconds * 8_000)).tobytes())
        elif self.raw != "":
            path = command[command.index("-of") + 1] + ".json"
            with open(path, "wb") as out:
                out.write(self.raw or json.dumps({"transcription": list(self.said)}).encode())
        return subprocess.CompletedProcess(command, 0, "", "failed to process audio")


@pytest.fixture
def recording(tmp_path):
    path = tmp_path / "réunion du 14.mp4"
    path.write_bytes(b"...")
    return path


def texts(result):
    return [(item["text"], item["doubt"]) for item in result["lines"]]


# --- Point de rupture ---------------------------------------------------------


def test_point_de_rupture_deux_personnes_a_la_fois_une_phrase_disparait_sans_doute(recording):
    """Réponse relevée sur un son de synthèse où Marc parle du budget en même temps qu'Awa salue."""
    heard = FakeCommands(
        [line(0.1, 2.1, "Bonjour à tous. Merci d'être là."), line(2.1, 4.1, "On commence par le point sur le budget."),
         line(4.1, 8.9, "Très bien. Et la livraison du 14 mars, est-ce qu'elle tient toujours ?")],
        sound=[(9, 9000)],
    )  # fmt: skip
    result = transcribe(recording, "fr", run=heard)
    assert "euros" not in " ".join(item["text"] for item in result["lines"])
    assert [item["doubt"] for item in result["lines"]] == [None, None, None]
    assert result["gaps"] == []


def test_point_de_rupture_temoin_des_mots_mal_surs_portent_un_doute(recording):
    """Réponse relevée sur « Il faut relancer Aïssatou Diallo à Thiès et Yao Kouassi à Bouaké »."""
    heard = FakeCommands([line(0, 4, "Il faut relancer Aisa Tudi al-Oadi et Yaoukwashi a boiqué.", 0.56)])
    assert texts(transcribe(recording, "fr", run=heard))[0][1] == "the engine was unsure of these words"


def test_une_erreur_sure_delle_ne_porte_aucun_doute(recording):
    """Docstring : un doute absent ne dit pas que la ligne est juste. Relevé : « de puce » pour « de plus »."""
    heard = FakeCommands([line(0, 4, "Non, le fournisseur a demandé une semaine de puce.", 0.95)])
    assert texts(transcribe(recording, "fr", run=heard)) == [("Non, le fournisseur a demandé une semaine de puce.", None)]


# --- Les commandes ------------------------------------------------------------


def test_lance_ffmpeg_puis_whisper_avec_la_langue_et_la_detection_de_voix(recording):
    fake = FakeCommands([line(0, 2, "Bonjour.")])
    transcribe(recording, "fr", models="/m", run=fake)
    ffmpeg, whisper = fake.calls
    assert ffmpeg == [
        "ffmpeg", "-nostdin", "-v", "error", "-protocol_whitelist", "file", "-i", str(recording.resolve()), "-vn",
        "-ac", "1", "-ar", "16000", "-c:a", "pcm_s16le", "-bitexact", f"{fake.folder}/sound.wav",
    ]  # fmt: skip
    assert whisper == [
        "whisper-cli", "-m", "/m/ggml-small-q5_1.bin", "-l", "fr", "--vad", "-vm", "/m/ggml-silero-v6.2.0.bin",
        "-ojf", "-of", f"{fake.folder}/text", "-f", f"{fake.folder}/sound.wav",
    ]  # fmt: skip


def test_les_noms_attendus_accompagnent_toute_la_reunion(recording):
    fake = FakeCommands([line(0, 2, "Bonjour.")])
    transcribe(recording, "fr", names="Kossi, Adjoa, BCEAO.", run=fake)
    at = fake.calls[1].index("--prompt")
    assert fake.calls[1][at : at + 3] == ["--prompt", "Kossi, Adjoa, BCEAO.", "--carry-initial-prompt"]


def test_le_son_et_le_texte_temporaires_sont_effaces_meme_apres_une_panne(recording):
    for fake in (FakeCommands([line(0, 2, "Bonjour.")]), FakeCommands(raw="")):
        try:
            transcribe(recording, "fr", run=fake)
        except TranscriptionFailed:
            pass
        assert fake.folder and not os.path.exists(fake.folder)


# --- Doutes et silences -------------------------------------------------------


def test_le_doute_au_seuil_et_de_part_et_dautre(recording):
    heard = FakeCommands([line(0, 1, "a", 0.8499), line(1, 2, "b", 0.85), line(2, 3, "c", 0.8501)])
    assert [d is None for _, d in texts(transcribe(recording, "fr", run=heard))] == [False, True, True]
    assert n2.SURE == 0.85


def test_une_ligne_repetee_porte_un_doute(recording):
    heard = FakeCommands([line(0, 1, "Merci."), line(1, 2, "Merci."), line(2, 3, "Bien."), line(3, 4, "Merci.")])
    assert [d for _, d in texts(transcribe(recording, "fr", run=heard))] == [None, "same text as the line before", None, None]


def test_une_ligne_de_plus_de_trente_secondes_porte_un_doute(recording):
    """Relevé : « Non, le fournisseur… » daté de 14 s à 81 s, par-dessus une minute de silence."""
    heard = FakeCommands([line(0, 30, "a"), line(30, 60.01, "b")], sound=[(61, 9000)])
    assert [d for _, d in texts(transcribe(recording, "fr", run=heard))] == [None, "longer than Whisper hears at once"]


def test_un_long_silence_et_un_long_bruit_sans_texte_se_distinguent(recording):
    sound = [(5, 9000), (20, 0), (5, 9000), (20, 400), (5, 9000)]
    heard = FakeCommands([line(0, 5, "a"), line(25, 30, "b"), line(50, 55, "c")], sound)
    assert transcribe(recording, "fr", run=heard)["gaps"] == [
        {"start": 5.0, "end": 25.0, "sound": False},
        {"start": 30.0, "end": 50.0, "sound": True},
    ]


def test_le_son_dun_trou_se_juge_au_seuil_et_sans_ses_bords(recording):
    for level, expected in ((329, False), (330, True)):
        assert transcribe(recording, "fr", run=FakeCommands([], [(12, level)]))["gaps"][0]["sound"] is expected
    edges = FakeCommands([line(0, 5, "a"), line(17, 20, "b")], [(5.9, 9000), (10.2, 0), (4, 9000)])
    assert transcribe(recording, "fr", run=edges)["gaps"] == [{"start": 5.0, "end": 17.0, "sound": False}]


def test_un_trou_de_moins_de_dix_secondes_nest_pas_signale(recording):
    """Docstring : « a few skipped words between two lines are not listed »."""
    heard = FakeCommands([line(0, 1, "a"), line(10.9, 12, "b")], [(12, 9000)])
    assert transcribe(recording, "fr", run=heard)["gaps"] == []


# --- Production ---------------------------------------------------------------


def test_production_un_enregistrement_muet_nest_pas_un_enregistrement_inaudible(recording):
    silent = transcribe(recording, "fr", run=FakeCommands([], [(40, 0)]))
    assert silent == {"seconds": 40.0, "lines": [], "gaps": [{"start": 0.0, "end": 40.0, "sound": False}]}
    assert transcribe(recording, "fr", run=FakeCommands([], [(40, 900)]))["gaps"][0]["sound"] is True


def test_production_son_vide_et_ligne_vide(recording):
    assert transcribe(recording, "fr", run=FakeCommands([], [])) == {"seconds": 0.0, "lines": [], "gaps": []}
    assert transcribe(recording, "fr", run=FakeCommands([line(0, 5, "  ")]))["lines"] == []


def test_production_fichier_absent(tmp_path):
    fake = FakeCommands()
    with pytest.raises(FileNotFoundError):
        transcribe(tmp_path / "absent.mp3", "fr", run=fake)
    assert fake.calls == []


@pytest.mark.parametrize("command", ["ffmpeg", "whisper-cli"])
def test_production_commande_absente_ou_en_echec(recording, command):
    with pytest.raises(TranscriptionFailed, match=f"{command} is not installed"):
        transcribe(recording, "fr", run=FakeCommands(absent=command))
    with pytest.raises(TranscriptionFailed, match=f"{command} failed: Invalid data found"):
        transcribe(recording, "fr", run=FakeCommands(fail=command))


@pytest.mark.parametrize("raw", ["", b"", b"{", b"[]", b'{"result": {}}'])
def test_production_reponse_absente_ou_illisible(recording, raw):
    """whisper-cli sort avec zéro quand le fichier de détection de voix manque."""
    with pytest.raises(TranscriptionFailed, match="whisper-cli left no transcript: failed to process audio"):
        transcribe(recording, "fr", run=FakeCommands(raw=raw or (b" " if raw == b"" else "")))


def test_production_octets_mal_encodes_accents_et_emoji(recording):
    raw = json.dumps({"transcription": [line(0, 2, "D'accord, à Thiès 👍 @")]}, ensure_ascii=False).encode()
    result = transcribe(recording, "fr", run=FakeCommands(raw=raw.replace(b"@", b"\xf0\x9f")))
    assert result["lines"][0]["text"] == "D'accord, à Thiès 👍 \N{REPLACEMENT CHARACTER}"


def test_production_une_ligne_datee_apres_la_fin_du_son(recording):
    heard = [line(5, 39.5, "a"), line(50.5, 52, "b")]
    result = transcribe(recording, "fr", run=FakeCommands(heard, [(40, 9000)]))
    assert ([item["text"] for item in result["lines"]], result["gaps"]) == (["a", "b"], [])
    late = transcribe(recording, "fr", run=FakeCommands([line(0, 20, "a"), line(50.5, 52, "b")], [(40, 9000)]))
    assert late["gaps"] == [{"start": 20.0, "end": 40.0, "sound": True}]


def test_production_deux_heures_de_reunion(recording):
    said = [line(i * 2, i * 2 + 2, f"Phrase {i}.") for i in range(3_600)]
    begin = time.perf_counter()
    result = transcribe(recording, "fr", run=FakeCommands(said, [(7_200, 9000)]))
    assert (len(result["lines"]), result["seconds"], result["gaps"]) == (3_600, 7_200.0, [])
    assert time.perf_counter() - begin < 60


# --- R4 : le niveau recommandé et celui du dessous --------------------------------


def test_verdict_sans_export_le_niveau_du_dessous_ne_rend_rien_et_celui_ci_rend_un_texte(recording):
    from n0 import NotATranscript, read_transcript

    with pytest.raises(NotATranscript):
        read_transcript(recording.read_text())
    assert texts(transcribe(recording, "fr", run=FakeCommands([line(0, 2, "Bonjour.")]))) == [("Bonjour.", None)]


def test_verdict_avec_un_export_seul_le_niveau_du_dessous_rend_les_noms(recording):
    from n0 import read_transcript

    export = "WEBVTT\n\n00:00.100 --> 00:02.100\n<v Awa>Bonjour.\n\n00:00.100 --> 00:04.100\n<v Marc>Le budget est tenu.\n"
    assert [turn["speaker"] for turn in read_transcript(export)] == ["Awa", "Marc"]
    result = transcribe(recording, "fr", run=FakeCommands([line(0, 2, "Bonjour.")]))
    assert set(result["lines"][0]) == {"start", "end", "text", "doubt"}

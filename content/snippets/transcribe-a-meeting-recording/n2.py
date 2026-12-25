"""
Transcribe a recording with Whisper, on your own machine.

Rung N2. When nobody asked the meeting tool for a transcript, something has to
listen. whisper.cpp runs OpenAI's open Whisper weights as a plain command, with
no key and no upload. ffmpeg turns whatever was recorded, video included, into
the sound the engine reads. Both have to be installed, and the two model files
(MODEL and VAD) downloaded once into the models folder.

Whisper can write words nobody said, mostly where nobody speaks: --vad cuts the
silences out before the engine sees them. Then a line comes back with a doubt,
for a person to listen to, when the engine was unsure of its words, when it
repeats the line before, or when it lasts longer than Whisper hears at once.
A doubt of None does not mean the line is right, only that none of these showed.

"names" is a sentence holding the people, places and acronyms you expect. The
engine leans on it to spell them. It still gets some wrong, and may then be surer
of a wrong line. A larger model file can replace MODEL: the one we tried
spelled names a little better, and we did not time it.

Speech can also be skipped. "gaps" lists the long stretches with no line, and
says whether there was sound in them. Sound can be music or a fan: only
listening tells. A few skipped words between two lines are not listed. Times are
approximate: a line said after a silence can be dated to its start.

The language is asked for because whisper-cli assumes English when not told. No
speaker names come out, and SURE was set on a handful of synthetic lines: set
yours on a meeting you have typed out.
"""

import json
import subprocess
import tempfile
import wave
from array import array
from pathlib import Path

MODEL = "ggml-small-q5_1.bin"
VAD = "ggml-silero-v6.2.0.bin"
RATE = 16_000  # samples a second, the rate Whisper was trained on
WINDOW = 30  # seconds: what Whisper hears at once
SURE = 0.85  # mean probability of a line's tokens, as the engine reports it
QUIET = 330  # one percent of full scale: a gap that never passes it is silent
LONG_GAP = 10  # seconds without a line worth pointing at


class TranscriptionFailed(RuntimeError):
    """A command failed, or left no transcript behind."""


def transcribe(recording, language, names="", models="models", run=subprocess.run):
    """Lines with their times and doubts, and the long gaps between them."""
    recording = Path(recording).resolve(strict=True)
    with tempfile.TemporaryDirectory() as folder:
        sound, out = f"{folder}/sound.wav", f"{folder}/text"
        # Files only: a playlist dressed up as a recording must not fetch an address.
        _call(run, "ffmpeg", "-nostdin", "-v", "error", "-protocol_whitelist", "file", "-i", str(recording),
              "-vn", "-ac", "1", "-ar", str(RATE), "-c:a", "pcm_s16le", "-bitexact", sound)  # fmt: skip
        hint = ["--prompt", names, "--carry-initial-prompt"] if names else []
        told = _call(run, "whisper-cli", "-m", f"{models}/{MODEL}", "-l", language, "--vad", "-vm", f"{models}/{VAD}",
                     *hint, "-ojf", "-of", out, "-f", sound)  # fmt: skip
        try:
            said = json.loads(Path(out + ".json").read_text("utf-8", errors="replace"))["transcription"]
        except (OSError, ValueError, KeyError, TypeError) as error:
            # whisper-cli can fail and still exit with zero, on a missing VAD file for one.
            raise TranscriptionFailed(f"whisper-cli left no transcript: {told}") from error
        with wave.open(sound) as audio:
            samples = array("h", audio.readframes(audio.getnframes()))
    return _check(said, samples)


def _call(run, *command):
    try:
        result = run(list(command), capture_output=True, text=True, errors="replace")
    except FileNotFoundError as error:
        raise TranscriptionFailed(f"{command[0]} is not installed") from error
    told = result.stderr.strip()[-500:]
    if result.returncode:
        raise TranscriptionFailed(f"{command[0]} failed: {told}")
    return told


def _check(said, samples):
    """Give each line its doubt, and list the long stretches that got no line."""
    lines, gaps, heard, seconds = [], [], 0.0, len(samples) / RATE
    for piece in [*said, None]:  # None stands for the end of the recording
        start = piece["offsets"]["from"] / 1000 if piece else seconds
        until = min(start, seconds)  # the engine can date a line after the end of the sound
        if until - heard >= LONG_GAP:
            # Times are approximate: a second on each side may hold the lines around.
            part = samples[int((heard + 1) * RATE) : int((until - 1) * RATE)]
            gaps.append({"start": heard, "end": until, "sound": max(max(part), -min(part)) >= QUIET})
        if piece and (text := piece["text"].strip()):
            heard = piece["offsets"]["to"] / 1000
            doubt = _doubt(piece, text, heard - start, lines[-1]["text"] if lines else None)
            lines.append({"start": start, "end": heard, "text": text, "doubt": doubt})
    return {"seconds": seconds, "lines": lines, "gaps": gaps}


def _doubt(piece, text, lasts, before):
    sure = [token["p"] for token in piece["tokens"] if not token["text"].startswith("[_")]  # [_ marks times
    if sum(sure) < SURE * len(sure):
        return "the engine was unsure of these words"
    if text == before:
        return "same text as the line before"
    return "longer than Whisper hears at once" if lasts > WINDOW else None

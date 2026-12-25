"""
Read the transcript the meeting tool already wrote.

Rung N0. Teams, Zoom and the like can transcribe a meeting themselves, and
export the result as a WebVTT file: timings, text, and often the name of whoever
spoke, which is the hardest thing to get back from a recording. Ask for that
file before you look for an engine.

What comes back is a list of turns: the second it starts at, the speaker, the
text. Cues that follow each other under the same name are joined. SRT files,
which write the same thing with a comma in the timings, are read too.

A name is only taken from a voice tag, <v Awa Diop>. A tool that writes
« Awa Diop: hello » in the text, as Zoom does in the samples we found, keeps it in
the text, and speaker is None: « Reminder: the budget » has the same shape, and
guessing would invent a person. A name written in the cue number is not read.

This reads what the tool wrote, it does not check it: a word the tool misheard
comes out as it is. Subtitles that repeat each line while they scroll, as some
video platforms make them, come out with the repeats. A blank line ends a cue, as
the format says: words a tool wrote after one are dropped, without a warning.
"""

import re

TIMING = re.compile(r"\s*(?:(\d+):)?(\d{1,2}):(\d{1,2})[.,](\d{1,3})\s*-->", re.ASCII)
VOICE = re.compile(r"<v(?:\.[^\s<>]*)?[ \t]+([^<>]*)>")
TAG = re.compile(r"</?(?:v|c|i|b|u|ruby|rt|lang|font)(?:[.\s][^<>]*)?>|<\d[\d:.]*>|\{\\[^{}]*\}", re.ASCII)
ENTITIES = {"&lt;": "<", "&gt;": ">", "&nbsp;": " ", "&lrm;": "", "&rlm;": "", "&amp;": "&", "&quot;": '"', "&#39;": "'"}


class NotATranscript(ValueError):
    """The text holds no timed line: a recording, a page, an empty export."""


def read_transcript(text):
    """The turns of a WebVTT or SRT transcript. [] when the export holds no spoken line."""
    text = text.removeprefix("\N{ZERO WIDTH NO-BREAK SPACE}").replace("\r\n", "\n").replace("\r", "\n")
    cues, current = [], None
    for line in text.split("\n"):
        # A timing opens a cue, a blank line closes it. Whatever sits outside,
        # the header, cue numbers, notes and styles, is not speech.
        if timing := TIMING.match(line):
            hours, minutes, seconds, fraction = timing.groups()
            start = int(hours or 0) * 3600 + int(minutes) * 60 + int(seconds) + float(f"0.{fraction}")
            current = []
            cues.append((start, current))
        elif not line.strip():
            current = None
        elif current is not None:
            current.append(line)
    if not cues and not text.startswith("WEBVTT"):
        raise NotATranscript("no timed line in this text")

    turns = []
    for start, lines in cues:
        # One cue may hold several voices: split gives text, name, text, name, text.
        parts = VOICE.split(" ".join(lines))
        for speaker, said in zip(["", *parts[1::2]], parts[::2]):
            _add(turns, start, _clean(speaker) or None, _clean(said))
    return turns


def _add(turns, start, speaker, said):
    """Join a cue to the turn before when the same named person goes on."""
    if said and speaker and turns and turns[-1]["speaker"] == speaker:
        turns[-1]["text"] += " " + said
    elif said:
        turns.append({"start": start, "speaker": speaker, "text": said})


def _clean(text):
    """Tags out, the usual escapes read, spaces squeezed."""
    text = re.sub(r"&(?:lt|gt|nbsp|lrm|rlm|amp|quot|#39);", lambda m: ENTITIES[m[0]], TAG.sub("", text))
    return " ".join(text.split())

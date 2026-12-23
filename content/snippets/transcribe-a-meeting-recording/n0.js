/**
 * Read the transcript the meeting tool already wrote.
 *
 * Rung N0. Teams, Zoom and the like can transcribe a meeting themselves, and
 * export the result as a WebVTT file: timings, text, and often the name of
 * whoever spoke, which is the hardest thing to get back from a recording. Ask
 * for that file before you look for an engine.
 *
 * What comes back is a list of turns: the second it starts at, the speaker, the
 * text. Cues that follow each other under the same name are joined. SRT files,
 * which write the same thing with a comma in the timings, are read too.
 *
 * A name is only taken from a voice tag, <v Awa Diop>. A tool that writes
 * « Awa Diop: hello » in the text, as Zoom does in the samples we found, keeps it
 * in the text, and speaker is null: « Reminder: the budget » has the same shape, and
 * guessing would invent a person. A name written in the cue number is not read.
 *
 * This reads what the tool wrote, it does not check it: a word the tool misheard
 * comes out as it is. Subtitles that repeat each line while they scroll, as some
 * video platforms make them, come out with the repeats. A blank line ends a cue, as
 * the format says: words a tool wrote after one are dropped, without a warning.
 */

const TIMING = /^\s*(?:(\d+):)?(\d{1,2}):(\d{1,2})[.,](\d{1,3})\s*-->/;
const VOICE = /<v(?:\.[^\s<>]*)?[ \t]+([^<>]*)>/;
const TAG = /<\/?(?:v|c|i|b|u|ruby|rt|lang|font)(?:[.\s][^<>]*)?>|<\d[\d:.]*>|\{\\[^{}]*\}/g;
const ENTITIES = { '&lt;': '<', '&gt;': '>', '&nbsp;': ' ', '&lrm;': '', '&rlm;': '', '&amp;': '&', '&quot;': '"', '&#39;': "'" };

/** The text holds no timed line: a recording, a page, an empty export. */
export class NotATranscript extends Error {}

/** The turns of a WebVTT or SRT transcript. [] when the export holds no spoken line. */
export function readTranscript(raw) {
  const text = raw.replace(/^\u{FEFF}/u, '').replace(/\r\n?/g, '\n');
  const cues = [];
  let current = null;
  for (const line of text.split('\n')) {
    // A timing opens a cue, a blank line closes it. Whatever sits outside, the
    // header, cue numbers, notes and styles, is not speech.
    const timing = TIMING.exec(line);
    if (timing) {
      const [, hours, minutes, seconds, fraction] = timing;
      const start = Number(hours ?? 0) * 3600 + Number(minutes) * 60 + Number(seconds) + Number('0.' + fraction);
      current = [];
      cues.push([start, current]);
    } else if (!line.trim()) current = null;
    else current?.push(line);
  }
  if (!cues.length && !text.startsWith('WEBVTT')) throw new NotATranscript('no timed line in this text');

  const turns = [];
  for (const [start, lines] of cues) {
    // One cue may hold several voices: split gives text, name, text, name, text.
    const parts = ['', ...lines.join(' ').split(VOICE)];
    for (let i = 0; i < parts.length; i += 2) add(turns, start, clean(parts[i]) || null, clean(parts[i + 1]));
  }
  return turns;
}

/** Join a cue to the turn before when the same named person goes on. */
function add(turns, start, speaker, said) {
  if (said && speaker && turns.at(-1)?.speaker === speaker) turns.at(-1).text += ' ' + said;
  else if (said) turns.push({ start, speaker, text: said });
}

/** Tags out, the usual escapes read, spaces squeezed. */
function clean(text) {
  const plain = text.replace(TAG, '').replace(/&(?:lt|gt|nbsp|lrm|rlm|amp|quot|#39);/g, (entity) => ENTITIES[entity]);
  return plain.split(/\s+/).filter(Boolean).join(' ');
}

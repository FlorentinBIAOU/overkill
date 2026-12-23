/**
 * Transcribe a recording with Whisper, on your own machine.
 *
 * Rung N2. When nobody asked the meeting tool for a transcript, something has to
 * listen. whisper.cpp runs OpenAI's open Whisper weights as a plain command, with
 * no key and no upload. ffmpeg turns whatever was recorded, video included, into
 * the sound the engine reads. Both have to be installed, and the two model files
 * (MODEL and VAD) downloaded once into the models folder.
 *
 * Whisper can write words nobody said, mostly where nobody speaks: --vad cuts the
 * silences out before the engine sees them. Then a line comes back with a doubt,
 * for a person to listen to, when the engine was unsure of its words, when it
 * repeats the line before, or when it lasts longer than Whisper hears at once.
 * A doubt of null does not mean the line is right, only that none of these showed.
 *
 * "names" is a sentence holding the people, places and acronyms you expect. The
 * engine leans on it to spell them. It still gets some wrong, and may then be surer
 * of a wrong line. A larger model file can replace MODEL: the one we tried
 * spelled names a little better, and we did not time it.
 *
 * Speech can also be skipped. "gaps" lists the long stretches with no line, and
 * says whether there was sound in them. Sound can be music or a fan: only
 * listening tells. A few skipped words between two lines are not listed. Times are
 * approximate: a line said after a silence can be dated to its start.
 *
 * The language is asked for because whisper-cli assumes English when not told. No
 * speaker names come out, and SURE was set on a handful of synthetic lines: set
 * yours on a meeting you have typed out.
 */
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, realpath, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

export const MODEL = 'ggml-small-q5_1.bin';
export const VAD = 'ggml-silero-v6.2.0.bin';
const RATE = 16_000; // samples a second, the rate Whisper was trained on
const WINDOW = 30; // seconds: what Whisper hears at once
const SURE = 0.85; // mean probability of a line's tokens, as the engine reports it
const QUIET = 330; // one percent of full scale: a gap that never passes it is silent
const LONG_GAP = 10; // seconds without a line worth pointing at

/** A command failed, or left no transcript behind. */
export class TranscriptionFailed extends Error {}

/** Lines with their times and doubts, and the long gaps between them. */
export async function transcribe(recording, language, { names = '', models = 'models', run = promisify(execFile) } = {}) {
  const source = await realpath(recording);
  const folder = await mkdtemp(join(tmpdir(), 'meeting-'));
  const [sound, out] = [join(folder, 'sound.wav'), join(folder, 'text')];
  try {
    // Files only: a playlist dressed up as a recording must not fetch an address.
    await call(run, 'ffmpeg', '-nostdin', '-v', 'error', '-protocol_whitelist', 'file', '-i', source,
      '-vn', '-ac', '1', '-ar', String(RATE), '-c:a', 'pcm_s16le', '-bitexact', sound);
    const hint = names ? ['--prompt', names, '--carry-initial-prompt'] : [];
    const told = await call(run, 'whisper-cli', '-m', join(models, MODEL), '-l', language, '--vad', '-vm', join(models, VAD),
      ...hint, '-ojf', '-of', out, '-f', sound);
    const said = await readFile(out + '.json', 'utf8').then((text) => JSON.parse(text).transcription).catch(() => null);
    // whisper-cli can fail and still exit with zero, on a missing VAD file for one.
    if (!said) throw new TranscriptionFailed('whisper-cli left no transcript: ' + told);
    const wav = await readFile(sound);
    return check(said, new Int16Array(wav.buffer, wav.byteOffset + 44, (wav.length - 44) >> 1)); // after the header
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}

async function call(run, command, ...args) {
  try {
    return (await run(command, args, { maxBuffer: 2 ** 28 })).stderr.trim().slice(-500);
  } catch (error) {
    if (error.code === 'ENOENT') throw new TranscriptionFailed(command + ' is not installed');
    throw new TranscriptionFailed(command + ' failed: ' + String(error.stderr ?? error).trim().slice(-500));
  }
}

/** Give each line its doubt, and list the long stretches that got no line. */
function check(said, samples) {
  const [lines, gaps, seconds] = [[], [], samples.length / RATE];
  let heard = 0;
  for (const piece of [...said, null]) { // null stands for the end of the recording
    const start = piece ? piece.offsets.from / 1000 : seconds;
    const until = Math.min(start, seconds); // the engine can date a line after the end of the sound
    if (until - heard >= LONG_GAP) {
      // Times are approximate: a second on each side may hold the lines around.
      const part = samples.subarray(Math.trunc((heard + 1) * RATE), Math.trunc((until - 1) * RATE));
      gaps.push({ start: heard, end: until, sound: part.some((sample) => Math.abs(sample) >= QUIET) });
    }
    const text = piece?.text.trim();
    if (!text) continue;
    heard = piece.offsets.to / 1000;
    lines.push({ start, end: heard, text, doubt: doubtOf(piece, text, heard - start, lines.at(-1)?.text) });
  }
  return { seconds, lines, gaps };
}

function doubtOf(piece, text, lasts, before) {
  const sure = piece.tokens.filter((token) => !token.text.startsWith('[_')).map((token) => token.p); // [_ marks times
  if (sure.reduce((sum, p) => sum + p, 0) < SURE * sure.length) return 'the engine was unsure of these words';
  if (text === before) return 'same text as the line before';
  return lasts > WINDOW ? 'longer than Whisper hears at once' : null;
}

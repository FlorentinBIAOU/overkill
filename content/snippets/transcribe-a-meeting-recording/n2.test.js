/**
 * ffmpeg et whisper-cli sont remplacés par un double local : il écrit le son et
 * la réponse que le test lui donne, à la forme de whisper.cpp 1.9.6.
 *
 * Ce que ces tests prouvent : les commandes lancées, la lecture de la réponse,
 * les doutes, les silences signalés, les pannes. Ce qu'ils ne prouvent pas : que
 * le moteur entend juste. Les vrais essais sont dans le relevé de la fiche.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { NotATranscript, readTranscript } from './n0.js';
import { TranscriptionFailed, transcribe } from './n2.js';
import essai from '../../tryouts/frozen/transcribe-a-meeting-recording.js';

const dossier = mkdtempSync(join(tmpdir(), 'essai-'));
const recording = join(dossier, 'réunion du 14.mp4');
writeFileSync(recording, '...');
test.after(() => rmSync(dossier, { recursive: true }));

function line(start, end, text, sure = 0.95) {
  const tokens = [{ text: '[_BEG_]', p: 0.01 }, { text: ' mot', p: sure }, { text: '.', p: sure }];
  return { offsets: { from: Math.round(start * 1000), to: Math.round(end * 1000) }, text: ' ' + text, tokens };
}

/** sound : une liste de [secondes, amplitude] ; said : les lignes du moteur. */
function fakeCommands(said = [], sound = [[5, 9000]], { raw, fail, absent } = {}) {
  const run = async (command, args, options) => {
    run.calls.push([command, ...args]);
    assert.deepEqual(options, { maxBuffer: 2 ** 28 });
    if (command === absent) throw Object.assign(new Error('spawn'), { code: 'ENOENT' });
    if (command === fail) throw Object.assign(new Error('exit'), { code: 1, stderr: 'Invalid data found\n' });
    if (command === 'ffmpeg') {
      run.folder = dirname(args.at(-1));
      const samples = new Int16Array(sound.reduce((sum, [seconds]) => sum + Math.trunc(seconds * 8_000) * 2, 0));
      let at = 0;
      for (const [seconds, level] of sound) {
        const end = at + Math.trunc(seconds * 8_000) * 2;
        for (; at < end; at += 1) samples[at] = at % 2 ? -level : level;
      }
      writeFileSync(args.at(-1), Buffer.concat([Buffer.alloc(44), Buffer.from(samples.buffer)]));
    } else if (raw !== null) {
      writeFileSync(args[args.indexOf('-of') + 1] + '.json', raw ?? JSON.stringify({ transcription: said }));
    }
    return { stdout: '', stderr: 'failed to process audio' };
  };
  run.calls = [];
  return run;
}

const doubts = (result) => result.lines.map((item) => item.doubt);

// --- Point de rupture ---------------------------------------------------------

test('point de rupture : deux personnes à la fois, une phrase disparaît sans doute', async () => {
  // Réponse relevée sur un son de synthèse où Marc parle du budget en même temps qu'Awa salue.
  const run = fakeCommands([
    line(0.1, 2.1, "Bonjour à tous. Merci d'être là."), line(2.1, 4.1, 'On commence par le point sur le budget.'),
    line(4.1, 8.9, "Très bien. Et la livraison du 14 mars, est-ce qu'elle tient toujours ?"),
  ], [[9, 9000]]);
  const result = await transcribe(recording, 'fr', { run });
  assert.ok(!result.lines.some((item) => item.text.includes('euros')));
  assert.deepEqual(doubts(result), [null, null, null]);
  assert.deepEqual(result.gaps, []);
});

test('point de rupture : témoin, des mots mal sûrs portent un doute', async () => {
  // Réponse relevée sur « Il faut relancer Aïssatou Diallo à Thiès et Yao Kouassi à Bouaké ».
  const run = fakeCommands([line(0, 4, 'Il faut relancer Aisa Tudi al-Oadi et Yaoukwashi a boiqué.', 0.56)]);
  assert.deepEqual(doubts(await transcribe(recording, 'fr', { run })), ['the engine was unsure of these words']);
});

test('une erreur sûre d’elle ne porte aucun doute', async () => {
  // Docstring : un doute absent ne dit pas que la ligne est juste. Relevé : « de puce » pour « de plus ».
  const run = fakeCommands([line(0, 4, 'Non, le fournisseur a demandé une semaine de puce.', 0.95)]);
  assert.deepEqual(doubts(await transcribe(recording, 'fr', { run })), [null]);
});

// --- Les commandes ------------------------------------------------------------

test('lance ffmpeg puis whisper, avec la langue et la détection de voix', async () => {
  const run = fakeCommands([line(0, 2, 'Bonjour.')]);
  await transcribe(recording, 'fr', { models: '/m', run });
  assert.deepEqual(run.calls, [
    ['ffmpeg', '-nostdin', '-v', 'error', '-protocol_whitelist', 'file', '-i', realpathSync(recording), '-vn',
      '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', '-bitexact', join(run.folder, 'sound.wav')],
    ['whisper-cli', '-m', '/m/ggml-small-q5_1.bin', '-l', 'fr', '--vad', '-vm', '/m/ggml-silero-v6.2.0.bin',
      '-ojf', '-of', join(run.folder, 'text'), '-f', join(run.folder, 'sound.wav')],
  ]);
});

test('les noms attendus accompagnent toute la réunion', async () => {
  const run = fakeCommands([line(0, 2, 'Bonjour.')]);
  await transcribe(recording, 'fr', { names: 'Kossi, Adjoa, BCEAO.', run });
  const at = run.calls[1].indexOf('--prompt');
  assert.deepEqual(run.calls[1].slice(at, at + 3), ['--prompt', 'Kossi, Adjoa, BCEAO.', '--carry-initial-prompt']);
});

test('le son et le texte temporaires sont effacés, même après une panne', async () => {
  const ok = fakeCommands([line(0, 2, 'Bonjour.')]);
  await transcribe(recording, 'fr', { run: ok });
  const ko = fakeCommands([], undefined, { raw: null });
  await assert.rejects(transcribe(recording, 'fr', { run: ko }), TranscriptionFailed);
  for (const run of [ok, ko]) assert.ok(run.folder && !existsSync(run.folder));
});

// --- Doutes et silences -------------------------------------------------------

test('le doute, au seuil et de part et d’autre', async () => {
  const run = fakeCommands([line(0, 1, 'a', 0.8499), line(1, 2, 'b', 0.85), line(2, 3, 'c', 0.8501)]);
  assert.deepEqual(doubts(await transcribe(recording, 'fr', { run })).map((d) => d === null), [false, true, true]);
});

test('une ligne répétée porte un doute', async () => {
  const run = fakeCommands([line(0, 1, 'Merci.'), line(1, 2, 'Merci.'), line(2, 3, 'Bien.'), line(3, 4, 'Merci.')]);
  assert.deepEqual(doubts(await transcribe(recording, 'fr', { run })), [null, 'same text as the line before', null, null]);
});

test('une ligne de plus de trente secondes porte un doute', async () => {
  // Relevé : « Non, le fournisseur… » daté de 14 s à 81 s, par-dessus une minute de silence.
  const run = fakeCommands([line(0, 30, 'a'), line(30, 60.01, 'b')], [[61, 9000]]);
  assert.deepEqual(doubts(await transcribe(recording, 'fr', { run })), [null, 'longer than Whisper hears at once']);
});

test('un long silence et un long bruit sans texte se distinguent', async () => {
  const sound = [[5, 9000], [20, 0], [5, 9000], [20, 400], [5, 9000]];
  const run = fakeCommands([line(0, 5, 'a'), line(25, 30, 'b'), line(50, 55, 'c')], sound);
  assert.deepEqual((await transcribe(recording, 'fr', { run })).gaps, [
    { start: 5, end: 25, sound: false },
    { start: 30, end: 50, sound: true },
  ]);
});

test('le son d’un trou se juge au seuil et sans ses bords', async () => {
  for (const [level, expected] of [[329, false], [330, true]]) {
    const result = await transcribe(recording, 'fr', { run: fakeCommands([], [[12, level]]) });
    assert.equal(result.gaps[0].sound, expected);
  }
  const edges = fakeCommands([line(0, 5, 'a'), line(17, 20, 'b')], [[5.9, 9000], [10.2, 0], [4, 9000]]);
  assert.deepEqual((await transcribe(recording, 'fr', { run: edges })).gaps, [{ start: 5, end: 17, sound: false }]);
});

test('un trou de moins de dix secondes n’est pas signalé', async () => {
  // Docstring : « a few skipped words between two lines are not listed ».
  const run = fakeCommands([line(0, 1, 'a'), line(10.9, 12, 'b')], [[12, 9000]]);
  assert.deepEqual((await transcribe(recording, 'fr', { run })).gaps, []);
});

// --- Production ---------------------------------------------------------------

test('production : un enregistrement muet n’est pas un enregistrement inaudible', async () => {
  const silent = await transcribe(recording, 'fr', { run: fakeCommands([], [[40, 0]]) });
  assert.deepEqual(silent, { seconds: 40, lines: [], gaps: [{ start: 0, end: 40, sound: false }] });
  const noisy = await transcribe(recording, 'fr', { run: fakeCommands([], [[40, 900]]) });
  assert.equal(noisy.gaps[0].sound, true);
});

test('production : son vide et ligne vide', async () => {
  assert.deepEqual(await transcribe(recording, 'fr', { run: fakeCommands([], []) }), { seconds: 0, lines: [], gaps: [] });
  assert.deepEqual((await transcribe(recording, 'fr', { run: fakeCommands([line(0, 5, '  ')]) })).lines, []);
});

test('production : fichier absent', async () => {
  const run = fakeCommands();
  await assert.rejects(transcribe(join(dossier, 'absent.mp3'), 'fr', { run }), { code: 'ENOENT' });
  assert.deepEqual(run.calls, []);
});

test('production : commande absente ou en échec', async () => {
  for (const command of ['ffmpeg', 'whisper-cli']) {
    const absent = fakeCommands([], undefined, { absent: command });
    await assert.rejects(transcribe(recording, 'fr', { run: absent }), { message: command + ' is not installed' });
    const fail = fakeCommands([], undefined, { fail: command });
    await assert.rejects(transcribe(recording, 'fr', { run: fail }), { message: command + ' failed: Invalid data found' });
  }
});

test('production : réponse absente ou illisible', async () => {
  // whisper-cli sort avec zéro quand le fichier de détection de voix manque.
  for (const raw of [null, '', '{', '[]', '{"result": {}}']) {
    await assert.rejects(transcribe(recording, 'fr', { run: fakeCommands([], undefined, { raw }) }), (error) => {
      assert.ok(error instanceof TranscriptionFailed);
      assert.equal(error.message, 'whisper-cli left no transcript: failed to process audio');
      return true;
    });
  }
});

test('production : octets mal encodés, accents et emoji', async () => {
  const good = Buffer.from(JSON.stringify({ transcription: [line(0, 2, "D'accord, à Thiès 👍 @")] }));
  const at = good.indexOf('@');
  const raw = Buffer.concat([good.subarray(0, at), Buffer.from([0xf0, 0x9f]), good.subarray(at + 1)]);
  const result = await transcribe(recording, 'fr', { run: fakeCommands([], undefined, { raw }) });
  assert.equal(result.lines[0].text, "D'accord, à Thiès 👍 \u{FFFD}");
});

test('production : une ligne datée après la fin du son', async () => {
  const run = fakeCommands([line(5, 39.5, 'a'), line(50.5, 52, 'b')], [[40, 9000]]);
  const result = await transcribe(recording, 'fr', { run });
  assert.deepEqual([result.lines.map((item) => item.text), result.gaps], [['a', 'b'], []]);
  const late = fakeCommands([line(0, 20, 'a'), line(50.5, 52, 'b')], [[40, 9000]]);
  assert.deepEqual((await transcribe(recording, 'fr', { run: late })).gaps, [{ start: 20, end: 40, sound: true }]);
});

test('production : deux heures de réunion', async () => {
  const said = Array.from({ length: 3_600 }, (_, i) => line(i * 2, i * 2 + 2, 'Phrase ' + i + '.'));
  const begin = performance.now();
  const result = await transcribe(recording, 'fr', { run: fakeCommands(said, [[7_200, 9000]]) });
  assert.deepEqual([result.lines.length, result.seconds, result.gaps], [3_600, 7_200, []]);
  assert.ok(performance.now() - begin < 60_000);
});

// --- R4 : le niveau recommandé et celui du dessous --------------------------------

test('verdict : sans export, le niveau du dessous ne rend rien et celui-ci rend un texte', async () => {
  assert.throws(() => readTranscript(readFileSync(recording, 'latin1')), NotATranscript);
  const run = fakeCommands([line(0, 2, 'Bonjour.')]);
  assert.deepEqual((await transcribe(recording, 'fr', { run })).lines.map((item) => item.text), ['Bonjour.']);
});

test('verdict : avec un export, seul le niveau du dessous rend les noms', async () => {
  const vtt = 'WEBVTT\n\n00:00.100 --> 00:02.100\n<v Awa>Bonjour.\n\n00:00.100 --> 00:04.100\n<v Marc>Le budget est tenu.\n';
  assert.deepEqual(readTranscript(vtt).map((turn) => turn.speaker), ['Awa', 'Marc']);
  const result = await transcribe(recording, 'fr', { run: fakeCommands([line(0, 2, 'Bonjour.')]) });
  assert.deepEqual(Object.keys(result.lines[0]), ['start', 'end', 'text', 'doubt']);
});

// --- L'essai de la page ---------------------------------------------------------

test('l’essai rend ce que ses cas annoncent', async () => {
  for (const lang of ['fr', 'en']) {
    const rows = [];
    for (const cas of essai.cases) {
      const input = typeof cas.input === 'string' ? cas.input : cas.input[lang];
      rows.push((await essai.run(input, lang, cas)).rows.rows.map((row) => (row[2].caught ? 1 : 0)));
    }
    assert.deepEqual(rows, [[0, 0, 0], [0, 1, 0], [1], [0, 0, 1], [0, 0]]);
    assert.ok(essai.cases.at(-1).fails);
  }
});

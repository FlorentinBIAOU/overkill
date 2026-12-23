/** Le niveau N0 lit l'export de l'outil de réunion. Aucun double : le code tourne tel quel. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { NotATranscript, readTranscript } from './n0.js';

// La forme publiée par Microsoft dans la documentation de Graph (callTranscript).
const TEAMS = `WEBVTT

00:00:01.500 --> 00:00:04.000 
<v Awa Diop>Bonjour, merci d'être là.</v>

00:00:04.000 --> 00:00:07.200 
<v Awa Diop>On commence par le budget.</v>

00:00:07.900 --> 00:00:10.000 
<v Marc Petit>Il est tenu.</v>
`;

test('point de rupture : sans transcription activée, il n’y a rien à lire', () => {
  // L'enregistrement seul : ses octets ne sont pas une transcription, et le code le dit.
  assert.throws(() => readTranscript('\x00\x00\x00 ftypisom\x00\x00\x02\x00'), (error) => {
    assert.ok(error instanceof NotATranscript);
    assert.equal(error.message, 'no timed line in this text');
    return true;
  });
});

test('point de rupture : témoin, l’export du même échange est lu avec les noms', () => {
  assert.deepEqual(readTranscript(TEAMS), [
    { start: 1.5, speaker: 'Awa Diop', text: "Bonjour, merci d'être là. On commence par le budget." },
    { start: 7.9, speaker: 'Marc Petit', text: 'Il est tenu.' },
  ]);
});

test('un mot mal entendu par l’outil ressort tel quel', () => {
  // Docstring : « a word the tool misheard comes out as it is ».
  const text = 'WEBVTT\n\n00:01.000 --> 00:02.000\n<v Awa>Le bus jet est tenu.</v>\n';
  assert.equal(readTranscript(text)[0].text, 'Le bus jet est tenu.');
});

test('un nom écrit dans le texte reste dans le texte', () => {
  // « Awa Diop: hello » et « Reminder: the budget » ont la même forme.
  const text = 'WEBVTT\n\n1\n00:01.000 --> 00:02.000\nAwa Diop: hello\n\n2\n00:03.000 --> 00:04.000\nReminder: the budget\n';
  assert.deepEqual(readTranscript(text), [
    { start: 1, speaker: null, text: 'Awa Diop: hello' },
    { start: 3, speaker: null, text: 'Reminder: the budget' },
  ]);
});

test('lit un fichier SRT et sa virgule', () => {
  const text = "1\n01:00:01,250 --> 01:00:02,000\nBonjour\n\n2\n01:00:03,500 --> 01:00:04,000\nOui\nd'accord\n";
  assert.deepEqual(readTranscript(text), [
    { start: 3601.25, speaker: null, text: 'Bonjour' },
    { start: 3603.5, speaker: null, text: "Oui d'accord" },
  ]);
});

test('deux voix dans une même réplique', () => {
  const text = 'WEBVTT\n00:16.000 --> 00:17.000\n<v Awa>On valide ?</v> <v.loud Marc>Oui.</v>\n';
  assert.deepEqual(readTranscript(text).map((t) => [t.speaker, t.text]), [['Awa', 'On valide ?'], ['Marc', 'Oui.']]);
});

test('notes, styles, balises et échappements', () => {
  const text = 'WEBVTT\n\nNOTE relu à la main\n\nSTYLE\n::cue { color: red }\n\n'
    + '00:11.000 --> 00:13.000\n<v Awa>R&amp;D&nbsp;: <i>prix</i> &lt; 3 et 4 > 2 <00:12.000>&amp;lt;\n';
  assert.equal(readTranscript(text)[0].text, 'R&D : prix < 3 et 4 > 2 &lt;');
});

test('des sous-titres défilants gardent leurs répétitions', () => {
  // Docstring : « come out with the repeats ».
  const text = 'WEBVTT\n\n00:01.000 --> 00:02.000\nbonjour\n\n00:02.000 --> 00:03.000\nbonjour\nà tous\n';
  assert.deepEqual(readTranscript(text).map((t) => t.text), ['bonjour', 'bonjour à tous']);
});

test('couleur, position et guillemets d’un SRT', () => {
  const text = '1\n00:00:01,000 --> 00:00:02,000\n{\\an8}<font color="#ffffff">Bonjour</font>, c&#39;est &quot;Awa&quot; {rires}\n';
  assert.equal(readTranscript(text)[0].text, 'Bonjour, c\'est "Awa" {rires}');
});

test('un nom dans le numéro n’est pas lu', () => {
  // « A name written in the cue number is not read ».
  const text = 'WEBVTT\n\n1 "Awa Diop" (1234567)\n00:01.000 --> 00:02.000\nBonjour.\n';
  assert.deepEqual(readTranscript(text), [{ start: 1, speaker: null, text: 'Bonjour.' }]);
});

test('les mots après une ligne vide sont perdus', () => {
  // « words a tool wrote after one are dropped, without a warning ».
  const text = 'WEBVTT\n\n00:01.000 --> 00:02.000\n<v Awa>Le budget\n\nest tenu.</v>\n';
  assert.deepEqual(readTranscript(text), [{ start: 1, speaker: 'Awa', text: 'Le budget' }]);
});

test('production : entrées vides', () => {
  assert.deepEqual(readTranscript('WEBVTT\n'), []);
  assert.deepEqual(readTranscript('WEBVTT\n\n00:01.000 --> 00:02.000\n<v Awa> </v>\n'), []);
  for (const text of ['', '   \n', 'Compte rendu\n14:30 début de séance']) {
    assert.throws(() => readTranscript(text), NotATranscript);
  }
});

test('production : fins de ligne et marque d’ordre des octets', () => {
  for (const ending of ['\r\n', '\r']) {
    assert.deepEqual(readTranscript('\u{FEFF}' + TEAMS.replaceAll('\n', ending)), readTranscript(TEAMS));
  }
});

test('production : accents décomposés et emoji gardés', () => {
  const text = 'WEBVTT\n\n00:01.000 --> 00:02.000\n<v E\u{301}lodie>D\'accord 👍</v>\n';
  assert.deepEqual(readTranscript(text)[0], { start: 1, speaker: 'E\u{301}lodie', text: "D'accord 👍" });
});

test('production : une journée de répliques et un texte hostile', () => {
  const two = (n) => String(n).padStart(2, '0');
  let long = 'WEBVTT\n\n';
  for (let i = 0; i < 30_000; i += 1) {
    long += two(Math.floor(i / 3600)) + ':' + two(Math.floor(i / 60) % 60) + ':' + two(i % 60)
      + '.000 --> 23:59:59.000\n<v Personne ' + (i % 2) + '>Une phrase ordinaire de réunion.</v>\n\n';
  }
  const hostile = 'WEBVTT\n\n00:01.000 --> 00:02.000\n' + '<v.a'.repeat(200_000) + '<v '.repeat(200_000);
  const begin = performance.now();
  assert.equal(readTranscript(long).length, 30_000);
  assert.equal(readTranscript(hostile).length, 1);
  assert.ok(performance.now() - begin < 10_000);
});

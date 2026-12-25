/**
 * Essai figé — transcrire l'enregistrement d'une réunion.
 *
 * ffmpeg et whisper-cli ne tournent pas dans un navigateur, ni à la construction
 * du site : un double local écrit le son et la réponse du moteur. Les textes en
 * français sont ceux que whisper.cpp 1.9.6 a rendus, modèle small, sur des voix de
 * synthèse ; ceux en anglais en sont l'équivalent. Voir le relevé de la fiche.
 * Les doutes et les silences signalés, eux, sont calculés ici par l'extrait.
 */
import { writeFile } from 'node:fs/promises';
import { transcribe } from '../../snippets/transcribe-a-meeting-recording/n2.js';

/** « début fin sûreté texte », une ligne par réplique ; quiet : l'intervalle sans son. */
function fake(input, { seconds, quiet = [0, 0] }) {
  const transcription = input.split('\n').map((row) => {
    const [, start, end, p, text] = /^(\S+) (\S+) (\S+) (.*)$/.exec(row);
    return { offsets: { from: start * 1000, to: end * 1000 }, text, tokens: [{ text, p: Number(p) }] };
  });
  return async (command, args) => {
    if (command === 'ffmpeg') {
      const samples = Int16Array.from({ length: seconds * 16_000 }, (_, i) => (
        i >= quiet[0] * 16_000 && i < quiet[1] * 16_000 ? 0 : 9000));
      await writeFile(args.at(-1), Buffer.concat([Buffer.alloc(44), Buffer.from(samples.buffer)]));
    } else {
      await writeFile(args[args.indexOf('-of') + 1] + '.json', JSON.stringify({ transcription }));
    }
    return { stderr: '' };
  };
}

const T = {
  fr: {
    columns: ['Début', 'Texte rendu', 'Doute'],
    'the engine was unsure of these words': 'le moteur n’était pas sûr de ces mots',
    'same text as the line before': 'même texte que la ligne d’avant',
    'longer than Whisper hears at once': 'plus long que ce que Whisper entend d’un coup',
    none: 'aucun',
    silent: (a, b) => `de ${a} s à ${b} s, aucun texte et aucun son`,
    sound: (a, b) => `de ${a} s à ${b} s, du son mais aucun texte : à écouter`,
    noGap: 'Aucun long passage sans texte.',
  },
  en: {
    columns: ['Start', 'Text returned', 'Doubt'],
    'the engine was unsure of these words': 'the engine was unsure of these words',
    'same text as the line before': 'same text as the line before',
    'longer than Whisper hears at once': 'longer than Whisper hears at once',
    none: 'none',
    silent: (a, b) => `from ${a} s to ${b} s, no text and no sound`,
    sound: (a, b) => `from ${a} s to ${b} s, sound but no text: listen to it`,
    noGap: 'No long stretch without text.',
  },
};

export default {
  level: 'N2',

  note: {
    fr: 'Le moteur est remplacé par un double local, qui rend les textes relevés sur nos essais avec des voix de synthèse. Chaque ligne saisie donne le début, la fin, la sûreté moyenne du moteur et le texte. Les doutes et les silences sont calculés par l’extrait.',
    en: 'The engine is replaced by a local double, which returns the texts observed in our trials with synthetic voices, put into English. Each input line gives the start, the end, the engine’s mean certainty and the text. The doubts and silences are computed by the snippet.',
  },

  async run(input, lang, cas) {
    const t = T[lang];
    // Any existing path will do: the double never opens it.
    const { lines, gaps } = await transcribe('.', lang, { run: fake(input, cas.simulate) });
    return {
      rows: {
        columns: t.columns,
        rows: lines.map(({ start, text, doubt }) => [
          `${start.toLocaleString(lang)} s`, text, { v: doubt ? t[doubt] : t.none, caught: Boolean(doubt) },
        ]),
      },
      note: gaps.map((gap) => t[gap.sound ? 'sound' : 'silent'](gap.start.toLocaleString(lang), gap.end.toLocaleString(lang))).join(' ; ') || t.noGap,
    };
  },

  cases: [
    {
      label: { fr: 'Une réunion, puis une minute de pause', en: 'A meeting, then a minute’s break' },
      input: {
        fr: '0.1 4.22 0.93 Bonjour à tous, merci d’être là, on commence par le point sur le budget.\n10.32 14.24 0.95 Très bien, et la livraison du 14 mars, est-ce qu’elle tient toujours ?\n75.16 80.38 0.94 Non, le fournisseur a demandé une semaine de plus, je propose le 21 mars.',
        en: '0.1 4.22 0.93 Hello everyone, thank you for being here, let us start with the budget.\n10.32 14.24 0.95 Very good, and the delivery on 14 March, is it still on?\n75.16 80.38 0.94 No, the supplier asked for one more week, I suggest 21 March.',
      },
      simulate: { seconds: 81, quiet: [15, 75] },
    },
    {
      label: { fr: 'Un moteur qui se répète', en: 'An engine repeating itself' },
      input: {
        fr: '0.1 3 0.95 Je m’en occupe demain matin.\n3 5 0.95 Je m’en occupe demain matin.\n5 7 0.95 D’accord.',
        en: '0.1 3 0.95 I will see to it tomorrow morning.\n3 5 0.95 I will see to it tomorrow morning.\n5 7 0.95 All right.',
      },
      simulate: { seconds: 7 },
    },
    {
      label: { fr: 'Des noms que le moteur ne connaît pas', en: 'Names the engine does not know' },
      input: {
        fr: '7.88 10.96 0.56 Il faut relancer Aisa Tudi al-Oadi et Yaoukwashi a boiqué.',
        en: '7.88 10.96 0.56 We need to chase Aisa Tudi al-Oadi and Yaoukwashi a boiqué.',
      },
      simulate: { seconds: 12 },
    },
    {
      label: { fr: 'Une ligne étirée sur un silence', en: 'A line stretched over a silence' },
      input: {
        fr: '0.1 4.22 0.93 Bonjour à tous, merci d’être là, on commence par le point sur le budget.\n9.59 14.24 0.95 Très bien, et la livraison du 14 mars, est-ce qu’elle tient toujours ?\n14.24 81.21 0.94 Non, le fournisseur a demandé une semaine de plus, je propose le 21 mars.',
        en: '0.1 4.22 0.93 Hello everyone, thank you for being here, let us start with the budget.\n9.59 14.24 0.95 Very good, and the delivery on 14 March, is it still on?\n14.24 81.21 0.94 No, the supplier asked for one more week, I suggest 21 March.',
      },
      simulate: { seconds: 82, quiet: [15, 75] },
    },
    {
      label: { fr: 'Deux personnes parlent en même temps', en: 'Two people talking at once' },
      input: {
        fr: '0.1 2.1 0.95 Bonjour à tous. Merci d’être là.\n2.1 4.1 0.95 On commence par le point sur le budget.',
        en: '0.1 2.1 0.95 Hello everyone. Thank you for being here.\n2.1 4.1 0.95 Let us start with the budget.',
      },
      simulate: { seconds: 5 },
      fails: true,
      why: {
        fr: 'Pendant qu’Awa salue, Marc dit : « Le budget est tenu. Il reste douze mille euros pour le dernier trimestre. » Sa phrase n’apparaît nulle part, et rien ne le signale. Un micro par personne, transcrit à part, évite le mélange.',
        en: 'While Awa says hello, Marc says: “The budget is on track. There are twelve thousand euros left for the last quarter.” His sentence appears nowhere, and nothing says so. One microphone per person, transcribed separately, avoids the mix.',
      },
    },
  ],
};

import { findTraces } from '../../snippets/detect-ai-generated-text/n0.js';

const TEXTES = {
  fr: {
    trace: 'Une trace d’assistant',
    link: 'Seulement un lien marqué',
    quoted: 'Une trace, mais citée',
    none: 'Aucune trace connue',
    unread: 'Rien à lire',
    colonnes: ['Famille', 'Relevé', 'Entre guillemets'],
    oui: 'oui',
    non: 'non',
    note: 'Ce résultat ne dit pas qui a écrit le texte.',
  },
  en: {
    trace: 'A trace of an assistant',
    link: 'Only a tagged link',
    quoted: 'A trace, but quoted',
    none: 'No known trace',
    unread: 'Nothing to read',
    colonnes: ['Kind', 'Found', 'Quoted'],
    oui: 'yes',
    non: 'no',
    note: 'This result does not say who wrote the text.',
  },
};

export default {
  level: 'N0',

  note: {
    fr: 'Le texte reste dans votre navigateur. La raison affichée est celle de l’extrait, en anglais.',
    en: 'The text stays in your browser.',
  },

  run(input, lang) {
    const textes = TEXTES[lang];
    const { status, reason, traces } = findTraces(input);
    const rendu = { verdict: { label: textes[status], detail: reason }, note: textes.note };
    if (traces.length) {
      const rows = traces.map((t) => [t.kind, { v: t.found, caught: true }, t.quoted ? textes.oui : textes.non]);
      rendu.rows = { columns: textes.colonnes, rows };
    }
    return rendu;
  },

  cases: [
    {
      label: { fr: 'L’assistant se nomme', en: 'The assistant names itself' },
      input: {
        fr: 'Merci pour votre question. En tant que modèle de langage, je ne peux pas donner d’avis sur ce restaurant, mais le service y est souvent décrit comme rapide.',
        en: 'Thank you for your question. As an AI language model, I cannot give an opinion on this restaurant, but the service is often described as quick.',
      },
    },
    {
      label: { fr: 'Un lien trouvé par ChatGPT', en: 'A link found by ChatGPT' },
      input: {
        fr: 'J’ai rédigé la note moi-même, à partir de cette page : https://example.com/rapport?utm_source=chatgpt.com',
        en: 'I wrote the memo myself, from this page: https://example.com/report?utm_source=chatgpt.com',
      },
    },
    {
      label: { fr: 'Un article qui cite une réponse', en: 'An article quoting an answer' },
      input: {
        fr: 'L’avis publié commençait par « En tant que modèle de langage, je ne peux pas donner d’avis », et personne ne l’avait relu.',
        en: 'The published review opened with “As an AI language model, I cannot give an opinion”, and nobody had read it over.',
      },
    },
    {
      label: { fr: 'La même réponse, copiée proprement', en: 'The same answer, copied cleanly' },
      input: {
        fr: 'Je n’ai pas de préférences ou d’opinions personnelles. Le service y est souvent décrit comme rapide.',
        en: 'I have no personal preferences or opinions. The service is often described as quick.',
      },
      fails: true,
      why: {
        fr: 'Il manque les mots où l’assistant se nommait : plus rien ne distingue ce texte de celui d’une personne. C’est le cas de la plupart des textes de machine.',
        en: 'The words where the assistant named itself are gone: nothing separates this text from a person’s. Most machine-written text is like this.',
      },
    },
  ],
};

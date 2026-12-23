/**
 * Essai interactif — personnaliser un envoi en nombre.
 *
 * Le vrai extrait, importé tel quel. La saisie est un petit tableau : une ligne
 * de titres, puis une ligne par destinataire, cases séparées par « ; ». Le
 * gabarit est fixe. Rien n'est envoyé.
 */
import { prepare } from '../../snippets/personalise-a-mass-mailing/n0.js';

const T = {
  fr: {
    columns: ['Ligne', 'Message prêt', 'À voir'],
    subject: 'Votre rendez-vous', text: 'Bonjour {{prénom}}, voici votre rendez-vous du {{date}}.', names: ['prénom'],
    held: '(retenu)', ready: (n, h) => `${n} prêt(s), ${h} retenu(s). Rien n’est envoyé.`,
  },
  en: {
    columns: ['Row', 'Message ready', 'To check'],
    subject: 'Your appointment', text: 'Hello {{first_name}}, here is your appointment on {{date}}.', names: ['first_name'],
    held: '(held)', ready: (n, h) => `${n} ready, ${h} held. Nothing is sent.`,
  },
};

function table(input) {
  const [titles = [], ...lines] = input.split('\n').filter((l) => l.trim()).map((l) => l.split(';'));
  return lines.map((cells) => ({
    ...Object.fromEntries(titles.map((title, i) => [title.trim(), cells[i] ?? ''])),
    ...(cells.length > titles.length ? { __parsed_extra: cells.slice(titles.length) } : {}),
  }));
}

export default {
  level: 'N0',

  note: {
    fr: 'Gabarit : « Bonjour {{prénom}}, voici votre rendez-vous du {{date}}. » Les raisons sont celles que le code renvoie, en anglais.',
    en: 'Template: “Hello {{first_name}}, here is your appointment on {{date}}.” The reasons are the ones the code returns.',
  },

  run(input, lang) {
    const t = T[lang];
    const { ready, held } = prepare(table(input), { subject: t.subject, text: t.text, names: t.names });
    const rows = [
      ...ready.map((m) => [m.row, m.text, m.warnings.join(', ')]),
      ...held.map((h) => [h.row, t.held, { v: h.reason, caught: true }]),
    ].sort((a, b) => a[0] - b[0]);
    return { rows: { columns: t.columns, rows }, note: t.ready(ready.length, held.length) };
  },

  cases: [
    {
      label: { fr: 'Un tableau ordinaire', en: 'An ordinary table' },
      input: {
        fr: 'email;prénom;date\ncamille.roux@example.com;Camille;3 mars\nli.na@example.com;Li;4 mars',
        en: 'email;first_name;date\ncamille.roux@example.com;Camille;3 March\nli.na@example.com;Li;4 March',
      },
    },
    {
      label: { fr: 'Case vide, capitales, adresse répétée', en: 'Empty cell, capitals, repeated address' },
      input: {
        fr: 'email;prénom;date\nnoe@example.com;;5 mars\njean@example.com;JEAN;6 mars\nines@example.com;Inès;7 mars\nINES@example.com;Inès;8 mars',
        en: 'email;first_name;date\nnoe@example.com;;5 March\njean@example.com;JEAN;6 March\nines@example.com;Inès;7 March\nINES@example.com;Inès;8 March',
      },
    },
    {
      label: { fr: 'Une raison sociale en prénom', en: 'A business name as a first name' },
      input: {
        fr: 'email;prénom;date\ncontact@example.com;Boulangerie Martin;9 mars',
        en: 'email;first_name;date\ncontact@example.com;Martin Bakery Ltd;9 March',
      },
      fails: true,
      why: {
        fr: 'La case est remplie et bien formée : le message part en saluant une entreprise comme une personne. Le code ne sait pas ce que la valeur désigne.',
        en: 'The cell is filled and well formed: the message greets a business as if it were a person. The code does not know what the value refers to.',
      },
    },
  ],
};

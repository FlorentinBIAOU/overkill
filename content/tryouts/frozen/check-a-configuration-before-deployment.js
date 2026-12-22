import { checkConfig } from '../../snippets/check-a-configuration-before-deployment/n0.js';

const COLUMNS = { fr: ['Ligne', 'Réglage attendu', 'Raison'], en: ['Line', 'Expected setting', 'Reason'] };
const TEXTS = {
  fr: { ok: 'Rien de la liste trouvé', ko: 'À corriger ou à confirmer', unread: 'Non lu ou non vérifié :' },
  en: { ok: 'Nothing on the list found', ko: 'To fix or confirm', unread: 'Not read or not checked:' },
};

export default {
  level: 'N0',

  note: {
    fr: 'Les raisons sont celles que rend l’extrait, en anglais. Rien n’est recopié du fichier : seul DATABASE_URL, le réglage attendu, est nommé. La ligne 0 désigne le fichier entier.',
    en: 'Nothing is copied from the file: only DATABASE_URL, the expected setting, is named. Line 0 means the whole file.',
  },

  run(input, lang) {
    const { ok, findings, skipped } = checkConfig(input, ['DATABASE_URL']);
    const result = { verdict: { label: TEXTS[lang][ok ? 'ok' : 'ko'], detail: String(findings.length) } };
    if (findings.length) {
      result.rows = { columns: COLUMNS[lang], rows: findings.map((f) => [String(f.line), f.key || '—', { v: f.reason, caught: true }]) };
    }
    if (skipped.length) result.note = TEXTS[lang].unread + ' ' + skipped.map((s) => (lang === 'fr' ? 'ligne ' : 'line ') + s.line + ' (' + s.reason + ')').join(', ');
    return result;
  },

  cases: [
    {
      label: { fr: 'Un fichier prêt', en: 'A file that is ready' },
      input: 'DEBUG=false\nDATABASE_URL=postgres://shop:Vq8rTz2mLp@db.internal/shop\nCORS_ORIGINS=https://boutique.fr',
    },
    {
      label: { fr: 'Le fichier du poste de développement', en: 'The file from the developer’s machine' },
      input: 'DEBUG=true\nDATABASE_URL=postgres://shop:Vq8rTz2mLp@localhost/shop\nSECRET_KEY=changeme\nCORS_ORIGINS=*',
    },
    {
      label: { fr: 'Un docker-compose', en: 'A docker-compose file' },
      input: 'services:\n  web:\n    environment:\n      - DEBUG=1\n      - DATABASE_URL=$' + '{DATABASE_URL}\n      - NODE_TLS_REJECT_UNAUTHORIZED=0',
    },
    {
      label: { fr: 'Du JSON, et un réglage attendu qui manque', en: 'JSON, with an expected setting missing' },
      input: '{\n  "env": "development",\n  "cors": {"origin": true},\n  "session": {"secret": ""}\n}',
    },
    {
      label: { fr: 'Des valeurs fausses qui ont l’air ordinaires', en: 'Wrong values that look ordinary' },
      input: 'DATABASE_URL=postgres://shop:Vq8rTz2mLp@db-old.internal/shop\nREALTIME_DB_ENC_KEY=supabaserealtime\nSHOW_ERRORS=true',
      fails: true,
      why: {
        fr: 'L’ancienne base, un mot de passe d’exemple hors liste et un interrupteur au nom inconnu ont la forme de réglages ordinaires.',
        en: 'The old database, an example password outside the list and a switch with an unknown name all look like ordinary settings.',
      },
    },
  ],
};

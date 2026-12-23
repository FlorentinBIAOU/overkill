import { check } from '../../snippets/detect-fraudulent-payment-attempts/n0.js';

/** « 10:02 fp_a1 awa@shop.example 203.0.113.7 refusé » : une tentative par ligne. */
const DAY = 86_400; // seconds
const LINE = /^([01]?\d|2[0-3]):([0-5]\d)\s+(\S+)\s+(\S+)\s+(\S+)(?:\s+(refus|declin|accept|ok)\S*)?$/i;

function read(line) {
  const found = LINE.exec(line);
  if (!found) return null;
  const [, hours, minutes, card, email, ip, outcome = ''] = found;
  return { at: Number(hours) * 3600 + Number(minutes) * 60, card, email, ip, declined: /refus|declin/i.test(outcome) };
}

const RULES = {
  'cards-per-account': { fr: 'cartes différentes sur ce compte', en: 'different cards on this account' },
  'accounts-per-card': { fr: 'comptes différents sur cette carte', en: 'different accounts on this card' },
  'declines-per-card': { fr: 'refus sur cette carte', en: 'declines on this card' },
  'declined-cards-per-ip': { fr: 'cartes refusées depuis cette adresse', en: 'declined cards from this address' },
};
const FIELDS = {
  card: { fr: 'empreinte de carte', en: 'card fingerprint' },
  email: { fr: 'adresse e-mail', en: 'email' },
  ip: { fr: 'adresse IP', en: 'IP address' },
};
const STATUS = {
  verify: { fr: 'À vérifier', en: 'To verify' },
  incomplete: { fr: 'Contrôle incomplet', en: 'Incomplete check' },
  'no-signal': { fr: 'Aucun signal', en: 'No signal' },
};
const TEXT = {
  fr: {
    signal: (s) => `${s.count} ${RULES[s.rule].fr} (limite : ${s.limit})`,
    read: (n) => `Tentatives précédentes lues dans l’heure : ${n}. Aucun compte inhabituel.`,
    unread: 'Rien d’inhabituel n’a été compté, mais tout n’a pas pu l’être.',
    missing: (names) => `Inutilisable sur cette commande : ${names}.`,
    partial: (n) => `Tentatives précédentes à qui il manque une donnée utilisable : ${n}.`,
    skipped: (n) => `Tentatives écartées, datées d’une heure ou plus après la commande : ${n}.`,
    format: 'Une tentative par ligne : heure, empreinte de carte, adresse e-mail, adresse IP, puis « refusé » si la banque a refusé. La dernière ligne est la commande à payer.',
  },
  en: {
    signal: (s) => `${s.count} ${RULES[s.rule].en} (limit: ${s.limit})`,
    read: (n) => `Earlier attempts read in the last hour: ${n}. No unusual count.`,
    unread: 'Nothing unusual was counted, but not everything could be.',
    missing: (names) => `Unusable on this order: ${names}.`,
    partial: (n) => `Earlier attempts lacking a usable value: ${n}.`,
    skipped: (n) => `Attempts set aside, dated an hour or more after the order: ${n}.`,
    format: 'One attempt per line: time, card fingerprint, email, IP address, then "declined" if the bank said no. The last line is the order about to be paid.',
  },
};

export default {
  level: 'N0',

  note: {
    fr: 'Commandes et empreintes de carte inventées. La dernière ligne est la commande qui va être payée, les autres sont les tentatives précédentes. Une heure qui dépasse celle de la commande de plus de douze heures est lue comme celle de la veille.',
    en: 'Invented orders and card fingerprints. The last line is the order about to be paid, the others are the earlier attempts. A time more than twelve hours past that of the order is read as the day before.',
  },

  run(input, lang) {
    const t = TEXT[lang];
    const lines = input.split('\n').map((line) => line.trim()).filter(Boolean).map(read);
    if (!lines.length || lines.includes(null)) return { error: t.format };
    const order = lines.at(-1);
    // The lines carry no date: 23:50 before an order at 00:05 was the day before.
    const attempts = lines.slice(0, -1).map((a) => (a.at - order.at > DAY / 2 ? { ...a, at: a.at - DAY } : a));
    const result = check(order, attempts, order.at);
    const skipped = result.skipped ? t.skipped(result.skipped) : '';
    const detail = {
      verify: () => [result.signals.map(t.signal).join(' ; '), skipped].filter(Boolean).join('. '),
      incomplete: () => [
        t.unread,
        result.missing.length ? t.missing(result.missing.map((name) => FIELDS[name][lang]).join(', ')) : '',
        result.partial ? t.partial(result.partial) : '',
        skipped,
      ].filter(Boolean).join(' '),
      'no-signal': () => t.read(result.read),
    }[result.status]();
    return { verdict: { label: STATUS[result.status][lang], detail } };
  },

  cases: [
    {
      label: { fr: 'Quatre cartes sur un même compte en six minutes', en: 'Four cards on one account in six minutes' },
      input: {
        fr: '10:02 fp_a1 lot77@shop.example 198.51.100.4 refusé\n10:04 fp_b2 lot77@shop.example 198.51.100.4 refusé\n10:06 fp_c3 lot77@shop.example 198.51.100.4 refusé\n10:08 fp_d4 lot77@shop.example 198.51.100.4',
        en: '10:02 fp_a1 lot77@shop.example 198.51.100.4 declined\n10:04 fp_b2 lot77@shop.example 198.51.100.4 declined\n10:06 fp_c3 lot77@shop.example 198.51.100.4 declined\n10:08 fp_d4 lot77@shop.example 198.51.100.4',
      },
    },
    {
      label: { fr: 'Une cliente qui se trompe trois fois de code', en: 'A buyer who mistypes her code three times' },
      input: {
        fr: '10:02 fp_awa awa@shop.example 203.0.113.7 refusé\n10:03 fp_awa awa@shop.example 203.0.113.7 refusé\n10:05 fp_awa awa@shop.example 203.0.113.7 refusé\n10:06 fp_awa awa@shop.example 203.0.113.7',
        en: '10:02 fp_awa awa@shop.example 203.0.113.7 declined\n10:03 fp_awa awa@shop.example 203.0.113.7 declined\n10:05 fp_awa awa@shop.example 203.0.113.7 declined\n10:06 fp_awa awa@shop.example 203.0.113.7',
      },
    },
    {
      label: { fr: 'Le même compte déguisé par des « +1 », « +2 »', en: 'One account disguised with "+1", "+2"' },
      input: '10:02 fp_a1 lot77+1@shop.example 198.51.100.4\n10:04 fp_b2 lot77+2@shop.example 198.51.100.5\n10:06 fp_c3 LOT77+3@shop.example 198.51.100.6\n10:08 fp_d4 lot77@shop.example 198.51.100.7',
    },
    {
      label: { fr: 'Une carte volée, acceptée du premier coup', en: 'A stolen card that works first time' },
      input: '10:08 fp_e5 lot78@shop.example 198.51.100.4',
      fails: true,
      why: {
        fr: 'Une seule carte, un seul compte, aucun refus : il n’y a rien à compter. Un nouveau client qui achète un cadeau donne une ligne de la même forme.',
        en: 'One card, one account, no decline: there is nothing to count. A new customer buying a gift leaves a line of the same shape.',
      },
    },
  ],
};

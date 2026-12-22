/**
 * Live tryout: who gets to try a password?
 *
 * Each line is "account address", with "x8" to repeat it and "ok" when the
 * last try has the right password. "client1..40" and "192.0.2.1..40" stand for
 * forty values. The real snippet judges every attempt, one second apart.
 */
import { LoginGuard } from '../../snippets/block-abusive-login-attempts/n0.js';

const T = {
  fr: {
    columns: ['Ligne', 'Essais admis', 'Vérifications demandées', 'Refus', 'Dernier motif'],
    reasons: {
      'under every limit': 'sous toutes les limites',
      'address not read, account count only': 'adresse illisible, seul le compte est compté',
      'no account name': 'pas de nom de compte',
      'too many failures from this device or address on this account': 'trop d’échecs depuis cette adresse sur ce compte',
      'too many different accounts failed from this address': 'trop de comptes différents en échec depuis cette adresse',
      'too many failures on this account': 'trop d’échecs sur ce compte : vérification demandée',
    },
    label: (ok, total) => `${ok} essai(s) admis sur ${total}`,
    unread: 'Une ligne par série : un compte, une espace, une adresse.',
  },
  en: {
    columns: ['Line', 'Attempts let through', 'Challenges', 'Refusals', 'Last reason'],
    reasons: {
      'under every limit': 'under every limit',
      'address not read, account count only': 'address not read, account count only',
      'no account name': 'no account name',
      'too many failures from this device or address on this account': 'too many failures from this address on this account',
      'too many different accounts failed from this address': 'too many different accounts failed from this address',
      'too many failures on this account': 'too many failures on this account: challenge asked',
    },
    label: (ok, total) => `${ok} of ${total} attempt(s) let through`,
    unread: 'One line per series: an account, a space, an address.',
  },
};

const RANGE = /([0-9]{1,3})[.][.]([0-9]{1,3})/;
const nth = (text, i) => text.replace(RANGE, (_, from) => String(Number(from) + i));
const span = (text) => {
  const found = RANGE.exec(text);
  return found ? Math.max(1, Number(found[2]) - Number(found[1]) + 1) : 1;
};

export default {
  level: 'N0',
  note: {
    fr: 'Une ligne par série : compte, adresse, puis « x8 » pour répéter et « ok » si le mot de passe est bon. « client1..40 » vaut quarante comptes. Les essais se suivent d’une seconde.',
    en: 'One line per series: account, address, then “x8” to repeat and “ok” if the password is right. “client1..40” stands for forty accounts. Attempts are one second apart.',
  },
  run(input, lang) {
    const t = T[lang];
    const guard = new LoginGuard();
    const rows = [];
    let now = 0;
    let through = 0;
    for (const line of input.slice(0, 2000).split('\n').slice(0, 20)) {
      const [account, address, ...rest] = line.trim().split(' ').filter(Boolean);
      if (!address) continue;
      const repeat = rest.find((word) => word.startsWith('x'));
      const times = Math.min(200, Math.max(span(account), span(address), Number(repeat?.slice(1)) || 1));
      const count = { allow: 0, challenge: 0, block: 0 };
      let last;
      for (let i = 0; i < times; i += 1) {
        const name = nth(account, i);
        const place = nth(address, i);
        last = guard.attempt(name, place, { now: (now += 1) });
        count[last.action] += 1;
        if (rest.includes('ok') && i === times - 1 && last.action === 'allow') guard.succeeded(name, place);
      }
      through += count.allow;
      const refused = count.block + count.challenge;
      rows.push([line.trim(), String(count.allow), String(count.challenge), String(count.block), { v: t.reasons[last.reason], caught: refused > 0 }]);
    }
    if (rows.length === 0) return { error: t.unread };
    const total = rows.reduce((sum, row) => sum + Number(row[1]) + Number(row[2]) + Number(row[3]), 0);
    return { verdict: { label: t.label(through, total), detail: '' }, rows: { columns: t.columns, rows } };
  },
  cases: [
    {
      label: { fr: 'Un utilisateur distrait', en: 'A forgetful user' },
      input: 'marie@exemple.fr 203.0.113.4 x3\nmarie@exemple.fr 203.0.113.4 ok',
    },
    {
      label: { fr: 'Un tiers s’acharne, la titulaire entre quand même', en: 'A stranger hammers, the owner still gets in' },
      input: 'marie@exemple.fr 192.0.2.66 x50\nmarie@exemple.fr 203.0.113.4 ok',
    },
    {
      label: { fr: 'Une adresse, quarante comptes', en: 'One address, forty accounts' },
      input: 'client1..40@exemple.fr 198.51.100.7',
    },
    {
      label: { fr: 'Quarante comptes, quarante adresses', en: 'Forty accounts, forty addresses' },
      input: 'client1..40@exemple.fr 192.0.2.1..40',
      fails: true,
      why: {
        fr: 'Les quarante essais passent : chaque compte et chaque adresse n’en a qu’un, comme une simple faute de frappe.',
        en: 'All forty attempts get through: each account and each address has only one, like a plain typo.',
      },
    },
  ],
};

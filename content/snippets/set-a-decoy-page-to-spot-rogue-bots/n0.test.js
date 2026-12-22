// Tests de n0 : page leurre et lecture du journal d'accès.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DECOY_LINK, MAXIMUM_LINE, openGroups, report } from './n0.js';

const LEURRE = '/members-archive/';
const REGLES = 'User-agent: *\nDisallow: /members-archive/\n';
const NAVIGATEUR = 'Mozilla/5.0 (X11; Linux x86_64) Firefox/140.0';

const ligne = (adresse, cible, agent = 'ExampleBot/1.0', referent = '-') =>
  `${adresse} - - [22/Dec/2026:10:00:00 +0100] "GET ${cible} HTTP/1.1" 200 512 "${referent}" "${agent}"`;
const adresses = (rapport) => rapport.visitors.map((v) => v.address);
const VIDE = { visitors: [], skipped: [], unreadable: 0 };

test('point de rupture : un aspirateur qui suit le plan du site reste invisible', () => {
  const pages = Array.from({ length: 200 }, (_, i) => ligne('203.0.113.66', `/produits/${i}`));
  assert.deepEqual(report(pages, REGLES, LEURRE), VIDE);
  assert.deepEqual(adresses(report([...pages, ligne('203.0.113.66', LEURRE)], REGLES, LEURRE)), ['203.0.113.66']);
});

test('un robot qui demande le leurre est rapporté', () => {
  assert.deepEqual(report([ligne('203.0.113.9', LEURRE, 'python-requests/2.32')], REGLES, LEURRE).visitors, [{
    address: '203.0.113.9', hits: 1, first: '22/Dec/2026:10:00:00 +0100',
    agent: 'python-requests/2.32', read_rules: false,
  }]);
});

test('read_rules dit si la même adresse a demandé robots.txt', () => {
  const lignes = [ligne('198.51.100.4', '/robots.txt'), ligne('198.51.100.4', LEURRE)];
  assert.equal(report(lignes, REGLES, LEURRE).visitors[0].read_rules, true);
  assert.deepEqual(report(lignes.slice(0, 1), REGLES, LEURRE).visitors, []);
});

test('une personne curieuse est au rapport comme un robot', () => {
  assert.deepEqual(adresses(report([ligne('203.0.113.20', LEURRE, NAVIGATEUR)], REGLES, LEURRE)), ['203.0.113.20']);
});

test('une image posée sur un autre site fait rapporter ses visiteurs', () => {
  const lignes = [31, 32, 33].map((i) => ligne(`203.0.113.${i}`, LEURRE, NAVIGATEUR, 'https://forum.example.org/'));
  assert.equal(report(lignes, REGLES, LEURRE).visitors.length, 3);
});

test('une adresse partagée ne fait qu’une entrée', () => {
  const [visiteur, ...reste] = report([ligne('203.0.113.40', LEURRE, 'A'), ligne('203.0.113.40', LEURRE, 'B')], REGLES, LEURRE).visitors;
  assert.deepEqual([visiteur.hits, visiteur.agent, reste], [2, 'A', []]);
});

test('une adresse interne est écartée avec sa raison', () => {
  for (const adresse of ['127.0.0.1', '10.1.2.3', '172.31.0.1', '192.168.1.9', '169.254.0.2',
    '100.64.0.1', '::1', 'fd00::5', 'fe80::1', '::ffff:10.0.0.1']) {
    const rapport = report([ligne(adresse, LEURRE)], REGLES, LEURRE);
    assert.deepEqual(rapport.visitors, [], adresse);
    assert.equal(rapport.skipped[0].reason, 'internal network address', adresse);
  }
});

test('les autres adresses restent au rapport', () => {
  for (const adresse of ['172.32.0.1', '100.128.0.1', '2001:db8::1f', 'crawler.example.net']) {
    assert.deepEqual(adresses(report([ligne(adresse, LEURRE)], REGLES, LEURRE)), [adresse]);
  }
});

test('les formes du même chemin sont reconnues', () => {
  for (const cible of ['/members-archive/?p=2', '/members-archive/a.html', '/members%2Darchive/',
    '/members-archive/#x']) {
    assert.deepEqual(adresses(report([ligne('203.0.113.9', cible)], REGLES, LEURRE)), ['203.0.113.9'], cible);
  }
});

test('ce que robots.txt n’interdit pas n’est pas rapporté', () => {
  for (const cible of ['/members-archive', '/produits/?ref=/members-archive/',
    '/search?u=http://x/members-archive/', '/Members-Archive/', 'http://www.example.com/members-archive/']) {
    assert.deepEqual(report([ligne('203.0.113.9', cible)], REGLES, LEURRE).visitors, [], cible);
  }
});

const [BRUT, ENCODE] = ['/archives-privées/', '/archives-priv%C3%A9es/'];

test('une adresse accentuée se reconnaît sous toutes ses écritures', () => {
  const minuscules = '/archives-priv%c3%a9es/';
  for (const regle of [BRUT, ENCODE, minuscules, '/archives-priv*es/$']) {
    for (const leurre of [BRUT, ENCODE, minuscules]) {
      for (const cible of [BRUT, ENCODE, minuscules, '/archives-priv\\xC3\\xA9es/', '/archives-priv\\xc3\\xa9es/?p=2']) {
        const rapport = report([ligne('198.51.100.7', cible)], `User-agent: *\nDisallow: ${regle}\n`, leurre);
        assert.deepEqual([adresses(rapport), rapport.unreadable], [['198.51.100.7'], 0], [regle, leurre, cible].join(' '));
      }
    }
  }
});

test('une autre adresse accentuée n’est ni interdite ni rapportée', () => {
  const regles = `User-agent: *\nDisallow: ${ENCODE}\n`;
  for (const cible of ['/archives-priv%C3%A8es/', '/archives-privees/', '/archives-priv%E9es/', '/archives-priv%C3%A9es%2F']) {
    assert.deepEqual(report([ligne('198.51.100.7', cible)], regles, BRUT).visitors, [], cible);
  }
  assert.deepEqual(openGroups(regles, '/archives-privèes/'), ['*']);
});

test('la longueur d’une règle ne dépend pas de son écriture', () => {
  for (const [allow, disallow] of [[BRUT, ENCODE], [ENCODE, BRUT]]) {
    assert.deepEqual(openGroups(`User-agent: *\nAllow: ${allow}\nDisallow: ${disallow}`, BRUT), ['*']);
  }
});

test('un journal sans navigateur rend un agent nul', () => {
  const brut = `203.0.113.9 - - [22/Dec/2026:10:00:00 +0100] "GET ${LEURRE} HTTP/1.1" 200 512`;
  assert.equal(report([brut], REGLES, LEURRE).visitors[0].agent, null);
});

test('un groupe nommé sans l’interdiction fait refuser le rapport', () => {
  const regles = `${REGLES}\nUser-agent: Googlebot\nAllow: /\n`;
  assert.deepEqual(openGroups(regles, LEURRE), ['googlebot']);
  assert.throws(() => report([], regles, LEURRE), /robots\.txt does not forbid the decoy to: googlebot/);
  assert.deepEqual(openGroups(`${regles}Disallow: /members-archive/\n`, LEURRE), []);
});

test('des agents qui se suivent partagent le groupe', () => {
  assert.deepEqual(openGroups('User-agent: a\nUser-agent: *\nDisallow: /members-archive/', LEURRE), []);
});

test('la règle la plus longue l’emporte et Allow gagne l’égalité', () => {
  const cas = [
    ['User-agent: *\nDisallow:', ['*']],
    ['User-agent: *\nDisallow: /members-archive/\nAllow: /members-archive/', ['*']],
    ['User-agent: *\nDisallow: /\nAllow: /members', ['*']],
    ['User-agent: *\nAllow: /\nDisallow: /members-archive/', []],
    ['User-agent: *\nDisallow: /*archive/', []],
    ['User-agent: *\nDisallow: /members-archive/$', []],
    ['user-agent:*\r\ndisallow: /members # leurre\r\n', []],
  ];
  for (const [regles, ouverts] of cas) assert.deepEqual(openGroups(regles, LEURRE), ouverts, regles);
});

test('sans groupe pour tous, le rapport est refusé', () => {
  for (const regles of ['', 'User-agent: Googlebot\nDisallow: /members-archive/']) {
    assert.throws(() => report([], regles, LEURRE), /robots\.txt does not forbid the decoy to: \*/);
  }
});

test('un leurre qui n’est pas un chemin sous la racine est refusé', () => {
  for (const leurre of ['', '/', 'members-archive/', '/members-archive/?p=1', '/members-archive/#a']) {
    assert.throws(() => report([], REGLES, leurre), /the decoy must be a path below the root, such as \/members-archive\//);
  }
});

test('le lien est caché au rendu, au clavier, et marqué nofollow', () => {
  assert.equal(DECOY_LINK, '<a href="/members-archive/" rel="nofollow" hidden style="display:none">'
    + 'Trap for automated programs, do not follow</a>');
});

test('production : entrée vide', () => {
  assert.deepEqual(report([], REGLES, LEURRE), VIDE);
  assert.deepEqual(report(['', '   \n'], REGLES, LEURRE), VIDE);
});

test('production : encodage inattendu', () => {
  const bom = String.fromCharCode(0xfeff);
  const lignes = [bom + ligne('203.0.113.9', LEURRE, 'Robot é 🤖'), ligne('203.0.113.9', '/%ff%zz'), String.fromCharCode(0, 1)];
  const rapport = report(lignes, bom + REGLES, LEURRE);
  assert.equal(rapport.visitors[0].agent, 'Robot é 🤖');
  assert.equal(rapport.unreadable, 1);
});

test('production : requête qui n’est pas du HTTP', () => {
  const brut = '203.0.113.30 - - [22/Dec/2026:10:00:00 +0100] "\\x16\\x03\\x01" 400 157 "-" "-"';
  assert.deepEqual(report([brut], REGLES, LEURRE), VIDE);
});

test('production : guillemets échappés et champs en plus', () => {
  const brut = `${ligne('203.0.113.9', LEURRE, 'a \\"b\\" c')} "198.51.100.1" 0.004`;
  assert.deepEqual(report([brut], REGLES, LEURRE).visitors[0].agent, 'a \\"b\\" c');
});

test('production : limite de longueur de ligne', () => {
  const base = ligne('203.0.113.9', LEURRE, '');
  const juste = ligne('203.0.113.9', LEURRE, 'a'.repeat(MAXIMUM_LINE - base.length));
  assert.equal(report([juste], REGLES, LEURRE).unreadable, 0);
  assert.equal(report([`${juste}a`], REGLES, LEURRE).unreadable, 1);
});

test('production : gros journal et lignes hostiles', () => {
  const journal = Array.from({ length: 100000 }, (_, i) =>
    ligne(`203.0.${i % 200}.${i % 250}`, i % 10 === 0 ? LEURRE : '/p'));
  const hostiles = [];
  for (let i = 0; i < 200; i += 1) hostiles.push(`a b c [${']'.repeat(16000)}`, `1 - - [x] "${'\\'.repeat(16001)}`);
  const debut = performance.now();
  assert.equal(report([...journal, ...hostiles], REGLES, LEURRE).unreadable, 400);
  assert.ok(performance.now() - debut < 20000);
});

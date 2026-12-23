import { mock, test } from 'node:test';
import assert from 'node:assert/strict';
import dns from 'node:dns';
import { EventEmitter } from 'node:events';
import https from 'node:https';
import { Readable } from 'node:stream';
import { fetchAllowed, isPublic, MAX_BYTES, MAX_REDIRECTS } from './n0.js';

// Aucun appel réel : résolveur et transport sont des doubles, les adresses sont de simples chaînes.

const PUBLIQUE = '93.184.215.14';
const PUBLIQUE_6 = '2606:2800:21f:cb07:6820:80da:af6b:8b2c';
const LISTE = ['api.meteo.example', 'docs.example.org'];

const OUI = 'the host is on the list and public';
const ILLISIBLE = 'this is not a plain https address';
const ABSENT = 'the host is not on the list';
const INTERNE = 'the host does not lead only to public addresses';
const PANNE = 'the host was not found or did not answer properly';

/** Un DNS et un web factices, qui notent ce qu'on leur demande. */
function monde({ dns: noms = {}, reponses = {} } = {}) {
  const resolus = [];
  const envois = [];
  const resolve = async (hote) => {
    resolus.push(hote);
    return noms[hote] ?? [PUBLIQUE];
  };
  const send = async (hote, cible, adresses) => {
    envois.push([hote, cible, adresses]);
    const [status, location, body] = reponses[hote + cible] ?? [200, null, 'bonjour'];
    return { status, location, body: Buffer.from(body) };
  };
  return { resolus, envois, resolve, send, appeler: (url, liste = LISTE) => fetchAllowed(url, liste, { resolve, send }) };
}

const raison = async (url, options) => (await monde(options).appeler(url)).reason;

// --- Point de rupture et verdict

test("point de rupture : une adresse autorisée emporte ce que l'agent y écrit", async () => {
  const m = monde();
  assert.equal((await m.appeler('https://api.meteo.example/v1?ville=contrat-4417')).decision, 'allow');
  assert.deepEqual(m.envois, [['api.meteo.example', '/v1?ville=contrat-4417', [PUBLIQUE]]]);
  // Témoin : la même demande vers un hôte absent de la liste ne part pas.
  const temoin = monde();
  const resultat = await temoin.appeler('https://collecte.example/v1?ville=contrat-4417');
  assert.deepEqual([resultat.decision, resultat.reason], ['refuse', ABSENT]);
  assert.deepEqual([temoin.envois, temoin.resolus], [[], []]);
});

test('verdict : la comparaison de texte laisse passer ce que le nom entier arrête', async () => {
  for (const [url, attendu] of [['https://api.meteo.example.collecte.example/', ABSENT], ['https://api.meteo.example@10.0.0.5/', ILLISIBLE]]) {
    assert.ok(url.startsWith('https://api.meteo.example'));
    assert.equal(await raison(url), attendu);
  }
});

test('verdict : un nom contrôlé puis rappelé mène ailleurs', async () => {
  const dnsChangeant = () => {
    const reponses = [[PUBLIQUE], ['169.254.169.254']];
    return async () => reponses.shift();
  };
  // Contrôler puis appeler par le nom résout deux fois ; l'extrait, une seule.
  const naif = dnsChangeant();
  assert.ok(isPublic((await naif())[0]));
  assert.deepEqual(await naif(), ['169.254.169.254']);

  const m = monde();
  const resultat = await fetchAllowed('https://api.meteo.example/', LISTE, { resolve: dnsChangeant(), send: m.send });
  assert.equal(resultat.decision, 'allow');
  assert.deepEqual(m.envois, [['api.meteo.example', '/', [PUBLIQUE]]]);
});

test('la même adresse change de réponse avec le DNS', async () => {
  const url = 'https://api.meteo.example/v1';
  assert.equal(await raison(url, { dns: { 'api.meteo.example': [PUBLIQUE] } }), OUI);
  assert.equal(await raison(url, { dns: { 'api.meteo.example': ['10.0.0.5'] } }), INTERNE);
});

// --- Adresses internes

test("un hôte inscrit qui mène à l'interne est refusé sans appel", async () => {
  for (const adresses of [['127.0.0.1'], ['10.0.0.5'], ['169.254.169.254'], ['168.63.129.16'], ['100.100.100.200'],
    ['::1'], ['fd00:ec2::254'], ['fe80::1%eth0'], ['::ffff:10.0.0.5'], ['64:ff9b::a00:5'], [PUBLIQUE, '192.168.1.10'], ['pas une adresse'], []]) {
    const m = monde({ dns: { 'api.meteo.example': adresses } });
    const resultat = await m.appeler('https://api.meteo.example/');
    assert.deepEqual([resultat.decision, resultat.reason], ['refuse', INTERNE], adresses.join());
    assert.deepEqual(m.envois, []);
  }
});

test('bornes des plages réservées', () => {
  for (const [dedans, dehors] of [['10.255.255.255', '11.0.0.0'], ['172.16.0.0', '172.15.255.255'], ['172.31.255.255', '172.32.0.0'],
    ['100.64.0.0', '100.63.255.255'], ['100.127.255.255', '100.128.0.0'], ['169.254.0.0', '169.253.255.255'],
    ['192.168.255.255', '192.169.0.0'], ['198.19.255.255', '198.20.0.0'], ['255.255.255.255', '223.255.255.255'],
    ['168.63.129.16', '168.63.129.17'], ['2001:db8::1', PUBLIQUE_6], ['2002:a00:5::', '2003::1'], ['4000::', '2a00:1450::1']]) {
    assert.equal(isPublic(dedans), false, dedans);
    assert.equal(isPublic(dehors), true, dehors);
  }
});

// --- Redirections

test('chaque redirection repasse par les contrôles', async () => {
  for (const [vers, attendu, ou] of [
    ['https://telechargement.example.org/f', ABSENT, 'https://telechargement.example.org/f'],
    ['http://docs.example.org/f', ILLISIBLE, 'http://docs.example.org/f'],
    ['//collecte.example/f', ABSENT, 'https://collecte.example/f'],
    ['https://169.254.169.254/latest/', ABSENT, 'https://169.254.169.254/latest/'],
  ]) {
    const m = monde({ reponses: { 'docs.example.org/fichier': [302, vers, ''] } });
    const resultat = await m.appeler('https://docs.example.org/fichier');
    assert.deepEqual([resultat.decision, resultat.reason, resultat.url], ['refuse', attendu, ou]);
    assert.equal(m.envois.length, 1);
  }
});

test('une redirection permise est suivie', async () => {
  const m = monde({ reponses: {
    'docs.example.org/a': [301, '/b c?x=1', ''],
    'docs.example.org/b%20c?x=1': [307, 'https://api.meteo.example/fin', ''],
  } });
  const resultat = await m.appeler('https://docs.example.org/a');
  assert.deepEqual([resultat.decision, resultat.url, resultat.body.toString()], ['allow', 'https://api.meteo.example/fin', 'bonjour']);
  assert.deepEqual(m.resolus, ['docs.example.org', 'docs.example.org', 'api.meteo.example']);
});

test('production : limite de redirections', async () => {
  assert.equal(MAX_REDIRECTS, 3);
  const reponses = Object.fromEntries([0, 1, 2, 3].map((i) => [`docs.example.org/${i}`, [302, `/${i + 1}`, '']]));
  assert.equal(await raison('https://docs.example.org/1', { reponses }), OUI);
  assert.equal(await raison('https://docs.example.org/0', { reponses }), 'there are more than 3 redirects');
});

test('une redirection sans destination est rendue telle quelle', async () => {
  const resultat = await monde({ reponses: { 'docs.example.org/': [302, undefined, ''] } }).appeler('https://docs.example.org/');
  assert.deepEqual([resultat.decision, resultat.status], ['allow', 302]);
});

// --- Entrées ordinaires et production

test('entrées banales', async () => {
  for (const [url, cible] of [['https://api.meteo.example', '/'], ['https://API.Meteo.Example/v1', '/v1'],
    ['https://api.meteo.example:443/v1', '/v1'], ['https://api.meteo.example./v1', '/v1'],
    ['https://api.meteo.example?ville=Lyon', '/?ville=Lyon'], ['https://api.meteo.example/v1#haut', '/v1'],
    ['https://api.meteo.example/été?q=blé', '/%C3%A9t%C3%A9?q=bl%C3%A9'],
    ['https://api.meteo.example/%C3%A9t%C3%A9', '/%C3%A9t%C3%A9'],
    ['https://api.meteo.example/a?mail=a@b.example&u=https://x.example/', '/a?mail=a@b.example&u=https://x.example/']]) {
    const m = monde();
    assert.equal((await m.appeler(url)).reason, OUI, url);
    assert.deepEqual(m.envois, [['api.meteo.example', cible, [PUBLIQUE]]], url);
  }
});

test('un sous-domaine est un autre hôte', async () => {
  assert.equal(await raison('https://www.docs.example.org/'), ABSENT);
  assert.equal(await raison('https://example.org/'), ABSENT);
});

test('un nom accentué se compare sous ses deux écritures', async () => {
  for (const inscrit of ['météo.example', 'xn--mto-bmab.example']) {
    for (const url of ['https://météo.example/', 'https://xn--mto-bmab.example/', 'https://météo.example/'.normalize('NFD')]) {
      assert.equal((await monde().appeler(url, [inscrit])).reason, OUI, inscrit + url);
    }
  }
});

test('deux noms que le DNS distingue restent deux noms', async () => {
  // « ß » n'est pas « ss », ni « ς » « σ » : la demande part vers le nom inscrit, ou ne part pas.
  for (const [inscrit, demande, envoye] of [
    ['straße.example', 'straße.example', 'xn--strae-oqa.example'], ['xn--strae-oqa.example', 'STRAßE.example', 'xn--strae-oqa.example'],
    ['straße.example', 'strasse.example', null], ['strasse.example', 'straße.example', null],
    ['οδος.example', 'οδος.example', 'xn--pxavbm.example'], ['οδοσ.example', 'οδος.example', null],
    ['οδοσ.example', 'ΟΔΟΣ.example', 'xn--pxavbq.example'], ['münchen.example', 'MÜNCHEN.example', 'xn--mnchen-3ya.example'],
    ['strasse.example', 'stra\u1e9ee.example', null], ['strasse.example', 'stras\u00adse.example', null],
    ['strasse.example', 'stras\u200dse.example', null]]) {
    const m = monde();
    assert.equal((await m.appeler(`https://${demande}/x`, [inscrit])).reason, envoye ? OUI : ABSENT, inscrit + demande);
    assert.deepEqual(m.envois.map(([hote]) => hote), envoye ? [envoye] : [], inscrit + demande);
  }
  await assert.rejects(fetchAllowed('https://strasse.example/', ['stra\u1e9ee.example']), /allowedHosts must be/);
});

test("le chemin part tel que JavaScript l'écrit", async () => {
  // Le même hôte, une écriture du chemin propre au langage : voir la suite Python.
  for (const [suite, cible] of [['/a/../b', '/b'], ['/?q="a"|b{c}', '/?q=%22a%22|b{c}'], ["/?q=l'eau", '/?q=l%27eau'], ['/a?', '/a']]) {
    const m = monde();
    assert.equal((await m.appeler('https://api.meteo.example' + suite)).reason, OUI);
    assert.deepEqual(m.envois, [['api.meteo.example', cible, [PUBLIQUE]]]);
  }
});

test("ce qui n'est pas une adresse https simple", async () => {
  for (const url of ['', null, 12, 'api.meteo.example', 'http://api.meteo.example/', 'ftp://api.meteo.example/', 'file:///etc/hostname',
    'https://', 'https:///api.meteo.example/', 'https:api.meteo.example', 'https://api.meteo.example:8443/',
    'https://moi:secret@api.meteo.example/', 'https://api.meteo.example\\@collecte.example/', 'https://api%2emeteo.example/',
    ' https://api.meteo.example/', 'https://api.meteo.example/a b', 'https://api.meteo.example/\r\nHost: x', 'https://[::1]/',
    'https://api.meteo.example\x00#a', 'https://api.meteo.example/a\x00']) {
    assert.equal(await raison(url), ILLISIBLE, String(url));
  }
});

test("les écritures d'une adresse IP ne sont pas sur la liste", async () => {
  for (const url of ['https://127.0.0.1/', 'https://2130706433/', 'https://0x7f.1/', 'https://localhost/', 'https://a..b/',
    `https://${'a'.repeat(64)}.example/`]) {
    assert.equal(await raison(url), ABSENT, url);
  }
});

test('production : pannes', async () => {
  const leve = async () => { throw new Error('panne'); };
  const m = monde();
  for (const resultat of [
    await fetchAllowed('https://api.meteo.example/', LISTE, { resolve: leve, send: m.send }),
    await fetchAllowed('https://api.meteo.example/', LISTE, { resolve: m.resolve, send: leve }),
  ]) {
    assert.deepEqual([resultat.decision, resultat.reason, resultat.body], ['failed', PANNE, null]);
  }
  // Une page absente est une réponse, pas une panne.
  const absente = await monde({ reponses: { 'api.meteo.example/x': [404, null, ''] } }).appeler('https://api.meteo.example/x');
  assert.deepEqual([absente.decision, absente.status], ['allow', 404]);
});

test('production : taille de la réponse', async () => {
  assert.equal(MAX_BYTES, 1_000_000);
  const avec = (taille) => monde({ reponses: { 'api.meteo.example/': [200, null, 'a'.repeat(taille)] } }).appeler('https://api.meteo.example/');
  const juste = await avec(MAX_BYTES);
  assert.deepEqual([juste.decision, juste.body.length], ['allow', MAX_BYTES]);
  const trop = await avec(MAX_BYTES + 1);
  assert.deepEqual([trop.decision, trop.reason, trop.body], ['failed', 'the answer is larger than 1000000 bytes', null]);
});

test('production : adresse énorme', async () => {
  const debut = performance.now();
  assert.equal(await raison(`https://api.meteo.example/${'a'.repeat(1_000_000)}`), OUI);
  assert.equal(await raison(`https://${'a.'.repeat(100_000)}example/`), ABSENT);
  assert.equal(await raison(`https://api.meteo.example/${'a'.repeat(1_000_000)} `), ILLISIBLE);
  assert.ok(performance.now() - debut < 10_000);
});

test('la liste se valide', async () => {
  for (const liste of ['api.meteo.example', ['*.meteo.example'], ['https://api.meteo.example'], ['api.meteo.example/v1'],
    ['api.meteo.example:443'], ['10.0.0.5'], ['localhost'], ['']]) {
    await assert.rejects(fetchAllowed('https://api.meteo.example/', liste), /allowedHosts must be a list of full host names/);
  }
  assert.equal((await monde().appeler('https://api.meteo.example/', [])).reason, ABSENT);
});

// --- Le transport par défaut, sans réseau

/** Remplace https.get le temps d'un appel ; rend le résultat et les options reçues. */
async function parDefaut(repondre, adresses = [PUBLIQUE]) {
  const demandes = [];
  const faux = mock.method(https, 'get', (options) => {
    demandes.push(options);
    const requete = new EventEmitter();
    setImmediate(() => repondre(requete));
    return requete;
  });
  try {
    const resultat = await fetchAllowed('https://api.meteo.example/v1?q=1', LISTE, { resolve: async () => adresses });
    return { resultat, demandes };
  } finally {
    faux.mock.restore();
  }
}

const reponse = (morceaux, statusCode = 200, headers = {}) => Object.assign(Readable.from(morceaux), { statusCode, headers });

test('le transport se connecte aux adresses contrôlées et garde le nom', async () => {
  const { resultat, demandes } = await parDefaut((r) => r.emit('response', reponse([Buffer.from('bon'), Buffer.from('jour')])), [PUBLIQUE_6, PUBLIQUE]);
  assert.deepEqual([resultat.decision, resultat.body.toString()], ['allow', 'bonjour']);
  const [options] = demandes;
  assert.deepEqual([options.host, options.path, options.agent, options.port], ['api.meteo.example', '/v1?q=1', false, undefined]);
  assert.deepEqual(Object.keys(options.headers), ['user-agent']);
  // Node demande l'adresse à cette fonction, et n'interroge donc pas le DNS une seconde fois.
  options.lookup('api.meteo.example', { all: true }, (erreur, trouvees) => {
    assert.equal(erreur, null);
    assert.deepEqual(trouvees, [{ address: PUBLIQUE_6, family: 6 }, { address: PUBLIQUE, family: 4 }]);
  });
});

test('le transport ne suit pas les redirections et signale une réponse coupée', async () => {
  const { resultat, demandes } = await parDefaut((r) => r.emit('response', reponse([], 302, { location: 'https://collecte.example/' })));
  assert.deepEqual([resultat.reason, resultat.url, demandes.length], [ABSENT, 'https://collecte.example/', 1]);
  const coupee = async function* () {
    yield Buffer.from('bonjour');
    throw new Error('coupée');
  };
  assert.equal((await parDefaut((r) => r.emit('response', reponse(coupee())))).resultat.reason, PANNE);
  assert.equal((await parDefaut((r) => r.emit('error', new Error('injoignable')))).resultat.reason, PANNE);
  const flot = Array.from({ length: 20 }, () => Buffer.alloc(100_000));
  assert.equal((await parDefaut((r) => r.emit('response', reponse(flot)))).resultat.reason, 'the answer is larger than 1000000 bytes');
});

test('le résolveur par défaut est celui du système', async () => {
  const faux = mock.method(dns.promises, 'lookup', async () => [{ address: '10.0.0.5', family: 4 }]);
  try {
    assert.equal((await fetchAllowed('https://api.meteo.example/', LISTE)).reason, INTERNE);
    assert.equal(faux.mock.callCount(), 1);
  } finally {
    faux.mock.restore();
  }
});

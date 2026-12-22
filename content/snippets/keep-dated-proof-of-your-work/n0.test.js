import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { devNull, tmpdir } from 'node:os';
import { join } from 'node:path';

import { AUTRE_RACINE, NOTE, POEME, PREUVES, RACINE } from './fixtures.mjs';
import { checkProof, stamp } from './n0.js';

const DATE = '2026-12-22T21:37:22Z';
const CONFIG = (dossier) => `
[req]
distinguished_name = dn
prompt = no
[dn]
CN = Autorite d'essai
[leaf]
extendedKeyUsage = critical,timeStamping
[tsa]
default_tsa = t
[t]
serial = ${dossier}/serial
default_policy = 1.2.3.4
digests = sha256
signer_digest = sha256
ess_cert_id_alg = sha256
`;

/** Un test avec son dossier temporaire, effacé à la fin. */
const essai = (nom, corps) => test(nom, async () => {
  const dossier = mkdtempSync(join(tmpdir(), 'preuve-'));
  try { await corps(dossier); } finally { rmSync(dossier, { recursive: true }); }
});

function deposer(dossier, contenu, preuve = PREUVES.note, racine = RACINE, nom = 'travail.txt') {
  const chemins = [join(dossier, nom), join(dossier, 'preuve.tsr'), join(dossier, 'racine.pem')];
  [contenu, preuve, racine].forEach((octets, i) => writeFileSync(chemins[i], octets));
  return chemins;
}

const verifier = (...args) => Object.values(checkProof(...deposer(...args)));

/** Double de l'autorité : une vraie signature RFC 3161, faite sur place avec OpenSSL. */
function creerAutorite(parent) {
  const dossier = join(parent, 'autorite');
  mkdirSync(dossier);
  const [cle, certificat, config, q, r] = ['cle.pem', 'certificat.pem', 'c.cnf', 'q', 'r'].map((n) => join(dossier, n));
  writeFileSync(config, CONFIG(dossier));
  const openssl = (...args) => execFileSync('openssl', args, { stdio: 'pipe' });
  openssl('req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:P-256', '-nodes', '-keyout', cle,
    '-out', certificat, '-days', '2', '-config', config, '-extensions', 'leaf');
  const repondre = async (url, demande) => {
    repondre.demandes.push([url, demande]);
    writeFileSync(q, demande);
    openssl('ts', '-reply', '-queryfile', q, '-signer', certificat, '-inkey', cle, '-config', config, '-out', r);
    return readFileSync(r);
  };
  return Object.assign(repondre, { demandes: [], racine: certificat });
}

essai('point de rupture : le poème d’un autre est confirmé', (dossier) => {
  assert.deepEqual(verifier(dossier, POEME, PREUVES.poeme), ['confirmed', DATE]);
  assert.deepEqual(verifier(dossier, NOTE, PREUVES.note), ['confirmed', DATE]);
});

essai('point de rupture : témoin, une virgule de plus est refusée', (dossier) => {
  assert.deepEqual(verifier(dossier, POEME.replace('violons', 'violons,'), PREUVES.poeme), ['other-content', null]);
});

essai('une date de commit et une date de fichier se choisissent', (dossier) => {
  const choisie = '2001-01-01T00:00:00+00:00';
  const env = { ...process.env, GIT_AUTHOR_DATE: choisie, GIT_COMMITTER_DATE: choisie,
    GIT_CONFIG_GLOBAL: devNull, GIT_CONFIG_NOSYSTEM: '1' };
  const git = (...args) => execFileSync('git', ['-C', dossier, '-c', 'user.name=Essai', '-c',
    'user.email=essai@example.com', ...args], { env, encoding: 'utf8' });
  git('init', '-q');
  git('commit', '-q', '--allow-empty', '-m', 'essai');
  assert.equal(git('log', '-1', '--format=%at %ct').trim(), '978307200 978307200');
  const fichier = join(dossier, 'note.txt');
  writeFileSync(fichier, NOTE);
  utimesSync(fichier, 978307200, 978307200);
  assert.equal(statSync(fichier).mtimeMs, 978307200000);
});

essai('aller-retour : seule l’empreinte part', async (dossier) => {
  const autorite = creerAutorite(dossier);
  const seconde = () => new Date().toISOString().slice(0, 19) + 'Z';
  const travail = join(dossier, 'Été, projet secret.txt');
  writeFileSync(travail, NOTE);
  const avant = seconde();
  const rapport = await stamp(travail, autorite.racine, 'https://autorite.example.com/tsr', autorite);
  assert.equal(rapport.decision, 'stamped');
  writeFileSync(join(dossier, 'p.tsr'), rapport.proof);
  const relu = checkProof(travail, join(dossier, 'p.tsr'), autorite.racine);
  assert.equal(relu.decision, 'confirmed');
  assert.ok(avant <= relu.stampedAt && relu.stampedAt <= seconde());
  assert.equal(autorite.demandes.length, 1);
  const [url, demande] = autorite.demandes[0];
  assert.equal(url, 'https://autorite.example.com/tsr');
  assert.ok(demande.includes(createHash('sha256').update(NOTE).digest()));
  assert.ok(!demande.includes('secret') && !demande.includes('réunion'));
  assert.ok(demande.length < 100); // l'empreinte et un numéro tiré au hasard, rien de plus
});

essai('certificat expiré : confirmé à la date de la preuve', (dossier) => {
  assert.deepEqual(verifier(dossier, NOTE, PREUVES.expiree), ['confirmed-as-of-then', DATE]);
  assert.deepEqual(verifier(dossier, POEME, PREUVES.expiree), ['other-content', null]);
});

essai('empreintes : SHA-512 lue, SHA-1 refusée', (dossier) => {
  assert.deepEqual(verifier(dossier, NOTE, PREUVES.sha512), ['confirmed', DATE]);
  assert.deepEqual(verifier(dossier, POEME, PREUVES.sha512), ['other-content', null]);
  assert.deepEqual(verifier(dossier, NOTE, PREUVES.sha1), ['weak-fingerprint', null]);
});

essai('sans chemin vers la racine, rien n’est confirmé', (dossier) => {
  const refus = ['not-verified', null];
  assert.deepEqual(verifier(dossier, NOTE, PREUVES.note, AUTRE_RACINE), refus);
  assert.deepEqual(verifier(dossier, POEME, PREUVES.note, AUTRE_RACINE), refus);
  assert.deepEqual(verifier(dossier, NOTE, PREUVES.note, 'pas un certificat'), refus);
  assert.deepEqual(verifier(dossier, NOTE, PREUVES.sansCertificat), refus);
  const abimee = Buffer.from(PREUVES.note);
  abimee[abimee.length - 1] ^= 1;
  assert.deepEqual(verifier(dossier, NOTE, abimee), refus);
});

essai('production : une date écrite hors signature n’est pas rendue', (dossier) => {
  const seq = (balise, corps) => {
    assert.ok(corps.length < 128);
    return Buffer.concat([Buffer.from([balise, corps.length]), corps]);
  };
  const texte = Buffer.from('x\nTime stamp: Jan  1 00:00:00 2001 GMT\nHash Algorithm: md5\n');
  const statut = seq(0x30, Buffer.concat([Buffer.from([2, 1, 0]), seq(0x30, seq(0x0c, texte))]));
  assert.deepEqual([...PREUVES.note.subarray(4, 9)], [0x30, 3, 2, 1, 0]);
  const corps = Buffer.concat([statut, PREUVES.note.subarray(9)]);
  const forgee = Buffer.concat([Buffer.from([0x30, 0x82, corps.length >> 8, corps.length & 255]), corps]);
  assert.deepEqual(verifier(dossier, NOTE, forgee), ['confirmed', DATE]);
});

essai('production : preuve illisible', (dossier) => {
  for (const octets of ['', '<html>503 Service Unavailable</html>', Buffer.alloc(200, Buffer.from([0x30, 0x82, 255, 255])),
    PREUVES.note.subarray(0, 200)]) {
    assert.deepEqual(verifier(dossier, NOTE, octets), ['proof-not-read', null]);
  }
});

essai('production : vide, absent ou dossier', async (dossier) => {
  const autorite = creerAutorite(dossier);
  const vide = join(dossier, 'vide.txt');
  writeFileSync(vide, '');
  assert.deepEqual(await stamp(vide, autorite.racine, undefined, autorite), { decision: 'empty-file', proof: null });
  assert.equal(autorite.demandes.length, 0);
  assert.deepEqual(verifier(dossier, ''), ['other-content', null]);
  const chemins = deposer(dossier, NOTE);
  for (const mauvais of [join(dossier, 'absent'), dossier]) {
    for (const rang of [0, 1, 2]) {
      assert.throws(() => checkProof(...chemins.map((c, i) => (i === rang ? mauvais : c))), /ENOENT|EISDIR/);
    }
    await assert.rejects(stamp(mauvais, autorite.racine, undefined, autorite), /ENOENT|EISDIR/);
  }
});

essai('sans réponse utilisable, pas de preuve', async (dossier) => {
  const autorite = creerAutorite(dossier);
  const [travail, , racine] = deposer(dossier, NOTE);
  const demander = (cert, send) => stamp(travail, cert, undefined, send);
  const panne = async () => { throw new Error('l’autorité ne répond pas'); };
  assert.deepEqual(await demander(autorite.racine, panne), { decision: 'service-not-read', proof: null });
  const refus = { decision: 'reply-not-verified', proof: null };
  const { proof: ancienne } = await demander(autorite.racine, autorite);
  assert.deepEqual(await demander(autorite.racine, async () => ancienne), refus); // rejouée
  assert.deepEqual(await demander(racine, async () => PREUVES.poeme), refus); // autre fichier
  assert.deepEqual(await demander(racine, autorite), refus); // autre racine
  assert.deepEqual(await demander(autorite.racine, async () => Buffer.from('<html>')), refus);
  assert.deepEqual(await demander(autorite.racine, async () => Buffer.alloc(0)), refus);
});

essai('production : les mêmes mots dans d’autres octets', (dossier) => {
  for (const contenu of [`${NOTE}\n`, String.fromCharCode(0xfeff) + NOTE, NOTE.normalize('NFD'), Buffer.from(NOTE, 'latin1')]) {
    assert.deepEqual(verifier(dossier, contenu), ['other-content', null]);
  }
});

essai('production : noms de fichier', (dossier) => {
  for (const nom of ['Été à la plage.txt', 'Élan.txt'.normalize('NFD'), 'logo 🚀 final.txt', '-data', 'a;b $(c).txt']) {
    assert.deepEqual(verifier(dossier, NOTE, PREUVES.note, RACINE, nom), ['confirmed', DATE]);
  }
});

essai('production : gros fichier', async (dossier) => {
  const debut = performance.now();
  const autorite = creerAutorite(dossier);
  const travail = join(dossier, 'video.bin');
  writeFileSync(travail, Buffer.alloc(60_000_000));
  assert.equal((await stamp(travail, autorite.racine, undefined, autorite)).decision, 'stamped');
  assert.ok(autorite.demandes[0][1].length < 100);
  assert.deepEqual(verifier(dossier, Buffer.alloc(60_000_000)), ['other-content', null]);
  assert.ok(performance.now() - debut < 30_000);
});

essai('le client par défaut envoie la demande et rien d’autre', async (dossier) => {
  const autorite = creerAutorite(dossier);
  const [travail] = deposer(dossier, NOTE);
  const garde = globalThis.fetch;
  const vus = [];
  globalThis.fetch = async (url, options) => {
    vus.push([url, options.method, options.headers]);
    const octets = await autorite(url, options.body);
    return { ok: true, arrayBuffer: async () => octets };
  };
  try {
    assert.equal((await stamp(travail, autorite.racine)).decision, 'stamped');
    globalThis.fetch = async () => ({ ok: false, status: 503 });
    assert.deepEqual(await stamp(travail, autorite.racine), { decision: 'service-not-read', proof: null });
  } finally {
    globalThis.fetch = garde;
  }
  assert.deepEqual(vus, [['http://timestamp.digicert.com', 'POST', { 'Content-Type': 'application/timestamp-query' }]]);
});

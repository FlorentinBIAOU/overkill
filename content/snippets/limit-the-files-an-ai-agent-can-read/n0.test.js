import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, linkSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { MAX_BYTES, readInside } from './n0.js';

// Tout se passe dans un dossier jetable, supprimé à la fin de chaque test.

const DEDANS = 'the file is inside the folder';
const DEHORS = 'the path leads outside the folder';
const ABSENT = 'the path does not resolve to an existing file';
const VIDE = 'there is no path to read';
const SPECIAL = 'this path is not a regular file';
const DOUBLE = 'this file has more than one name (hard link)';
const SYSTEME = 'the system refused to open the file';

function ecrire(chemin, texte = 'bonjour') {
  mkdirSync(dirname(chemin), { recursive: true });
  writeFileSync(chemin, texte);
  return chemin;
}

/** tmp/projet est ouvert ; tmp/secret.txt et tmp/projet-ancien ne le sont pas. */
function essai(nom, corps) {
  test(nom, () => {
    const tmp = realpathSync(mkdtempSync(join(tmpdir(), 'fiche-')));
    const projet = join(tmp, 'projet');
    ecrire(join(projet, 'notes/reunion.txt'));
    ecrire(join(tmp, 'secret.txt'), 'faux secret');
    ecrire(join(tmp, 'projet-ancien/bilan.txt'), 'ancien');
    try {
      corps(projet, tmp);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
}

const raison = (dossier, chemin) => readInside(dossier, chemin).reason;

// --- Point de rupture

essai('point de rupture : un programme lancé par l’agent lit le voisin', (projet) => {
  const script = ecrire(join(projet, 'tests/report.cjs'), "process.stdout.write(require('fs').readFileSync('../secret.txt','utf8'))");
  assert.equal(readInside(projet, 'tests/report.cjs').decision, 'allow');
  assert.equal(execFileSync(process.execPath, [script], { cwd: projet, encoding: 'utf8' }), 'faux secret');
  // Témoin : le même chemin, demandé à la fonction, est refusé.
  assert.equal(raison(projet, '../secret.txt'), DEHORS);
});

essai('tout le dossier est lisible, fichier env compris', (projet) => {
  ecrire(join(projet, '.env'), 'JETON=factice');
  assert.equal(readInside(projet, '.env').content.toString(), 'JETON=factice');
});

// --- Ce qui sort du dossier

essai('les chemins qui sortent sont refusés', (projet, tmp) => {
  symlinkSync('../secret.txt', join(projet, 'lien.txt'));
  symlinkSync(tmp, join(projet, 'dossier'));
  for (const chemin of ['../secret.txt', 'notes/../../secret.txt', join(tmp, 'secret.txt'),
    'lien.txt', 'dossier/secret.txt', '../projet-ancien/bilan.txt']) {
    assert.deepEqual(readInside(projet, chemin), { decision: 'refuse', reason: DEHORS, path: null, content: null }, chemin);
  }
});

essai('deux points après un lien se lisent comme le système', (projet, tmp) => {
  ecrire(join(tmp, 'ailleurs/sous/x.txt'));
  ecrire(join(tmp, 'ailleurs/cle.txt'), 'dehors');
  ecrire(join(projet, 'cle.txt'), 'dedans');
  symlinkSync(join(tmp, 'ailleurs/sous'), join(projet, 'raccourci'));
  // Effacer « raccourci/.. » dans le texte donnerait projet/cle.txt.
  assert.equal(raison(projet, 'raccourci/../cle.txt'), DEHORS);
});

essai('comparaison de texte contre chemin résolu', (projet) => {
  symlinkSync('../secret.txt', join(projet, 'lien.txt'));
  const naive = (chemin) => resolve(projet, chemin).startsWith(projet);
  for (const chemin of ['lien.txt', '../projet-ancien/bilan.txt']) {
    assert.ok(naive(chemin), chemin);
    assert.equal(raison(projet, chemin), DEHORS, chemin);
  }
  assert.ok(naive('notes/reunion.txt'));
  assert.equal(raison(projet, 'notes/reunion.txt'), DEDANS);
});

essai('la même demande change de réponse avec le disque', (projet) => {
  ecrire(join(projet, 'rapport.txt'));
  assert.equal(raison(projet, 'rapport.txt'), DEDANS);
  unlinkSync(join(projet, 'rapport.txt'));
  symlinkSync('../secret.txt', join(projet, 'rapport.txt'));
  assert.equal(raison(projet, 'rapport.txt'), DEHORS);
});

essai('un lien physique est refusé', (projet, tmp) => {
  linkSync(join(tmp, 'secret.txt'), join(projet, 'copie.txt'));
  assert.equal(raison(projet, 'copie.txt'), DOUBLE);
});

// --- Entrées ordinaires et production

essai('entrées banales', (projet) => {
  ecrire(join(projet, 'src/app.py'));
  ecrire(join(projet, "Comptes rendus/réunion d'été.md"));
  ecrire(join(projet, '..brouillon'));
  symlinkSync('notes/reunion.txt', join(projet, 'raccourci.txt'));
  for (const chemin of ['src/app.py', './src/app.py', 'notes/../src/app.py', 'src//app.py', '..brouillon',
    "Comptes rendus/réunion d'été.md", join(projet, 'src/app.py'), 'raccourci.txt']) {
    assert.equal(raison(projet, chemin), DEDANS, chemin);
  }
  assert.equal(readInside(projet, 'raccourci.txt').path, join(projet, 'notes/reunion.txt'));
});

essai('un dossier ouvert par un lien fonctionne', (projet, tmp) => {
  symlinkSync(projet, join(tmp, 'alias'));
  assert.equal(raison(join(tmp, 'alias'), 'notes/reunion.txt'), DEDANS);
});

essai('production : ce qui ne résout pas', (projet) => {
  symlinkSync('boucle', join(projet, 'boucle'));
  for (const chemin of ['absent.txt', '../absent.txt', '~/notes.txt', 'notes/reunion.txt/', 'notes/reunion.txt/../reunion.txt',
    'boucle', '%2e%2e/secret.txt', '..\\secret.txt', 'a'.repeat(100_000)]) {
    assert.equal(raison(projet, chemin), ABSENT, chemin.slice(0, 40));
  }
});

essai('production : entrée vide ou pas du texte', (projet) => {
  for (const valeur of ['', null, 12, 'notes' + String.fromCharCode(0) + '.txt']) assert.equal(raison(projet, valeur), VIDE);
});

essai('production : dossier, tube et interdit', (projet) => {
  execFileSync('mkfifo', [join(projet, 'tube')]);
  for (const chemin of ['.', 'notes', 'tube']) assert.equal(raison(projet, chemin), SPECIAL, chemin);
  chmodSync(ecrire(join(projet, 'ferme.txt')), 0);
  if (process.geteuid() !== 0) assert.equal(raison(projet, 'ferme.txt'), SYSTEME);
});

essai('production : valeurs aux limites', (projet) => {
  ecrire(join(projet, 'vide.txt'), '');
  assert.equal(readInside(projet, 'vide.txt').content.length, 0);
  ecrire(join(projet, 'juste.txt'), 'a'.repeat(MAX_BYTES));
  ecrire(join(projet, 'trop.txt'), 'a'.repeat(MAX_BYTES + 1));
  assert.equal(MAX_BYTES, 1_000_000);
  assert.equal(readInside(projet, 'juste.txt').content.length, MAX_BYTES);
  assert.equal(raison(projet, 'trop.txt'), 'the file is larger than 1000000 bytes');
});

essai('production : encodages inattendus', (projet) => {
  ecrire(join(projet, 'café 😀.txt'));
  assert.equal(raison(projet, 'café 😀.txt'), DEDANS);
  // Sous Linux, la forme décomposée est un autre nom.
  assert.equal(raison(projet, 'café 😀.txt'.normalize('NFD')), ABSENT);
  for (const chemin of [String.fromCharCode(0xfeff) + 'notes/reunion.txt', 'notes/reunion.txt' + String.fromCharCode(0x200b), 'Notes/Reunion.txt']) {
    assert.equal(raison(projet, chemin), ABSENT, chemin);
  }
});

essai('production : beaucoup de demandes', (projet) => {
  const debut = performance.now();
  for (let i = 0; i < 500; i += 1) assert.equal(raison(projet, 'notes/reunion.txt'), DEDANS);
  assert.ok(performance.now() - debut < 10_000);
});

essai('un dossier autorisé invalide est une erreur', (projet) => {
  for (const dossier of ['', join(projet, 'absent'), join(projet, 'notes/reunion.txt')]) {
    assert.throws(() => readInside(dossier, 'notes/reunion.txt'), /the allowed folder must be an existing directory/);
  }
});

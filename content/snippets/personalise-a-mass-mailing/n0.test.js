import { test } from 'node:test';
import assert from 'node:assert/strict';
import { prepare } from './n0.js';

const SUJET = '{{prénom}}, votre reçu';
const TEXTE = 'Bonjour {{prénom}},\nVotre reçu de {{montant}} à {{ville}}.';
const NOMS = ['prénom', 'nom'];
const ligne = (plus = {}) => ({
  email: 'camille.roux@example.com', 'prénom': 'Camille', nom: 'Roux',
  ville: 'Boulogne-Billancourt', montant: '12,50 €', ...plus,
});
const envoi = (lignes, options = {}) => prepare(lignes, { subject: SUJET, text: TEXTE, names: NOMS, ...options });
const raisons = (lignes, options) => envoi(lignes, options).held.map((h) => h.reason);
const un = (plus) => envoi([ligne(plus)]).ready[0];
const car = (n) => String.fromCodePoint(n);

test('entrée banale', () => {
  const message = un();
  assert.equal(message.to, 'camille.roux@example.com');
  assert.equal(message.subject, 'Camille, votre reçu');
  assert.equal(message.text, 'Bonjour Camille,\nVotre reçu de 12,50 € à Boulogne-Billancourt.');
  assert.deepEqual(message.warnings, []);
  assert.equal('html' in message, false);
});

test('point de rupture : une raison sociale dans la colonne prénom', () => {
  const societe = un({ 'prénom': 'Boulangerie Martin' });
  assert.ok(societe.text.startsWith('Bonjour Boulangerie Martin,'));
  assert.deepEqual(societe.warnings, []);
  assert.ok(un({ 'prénom': 'M. Paul' }).text.startsWith('Bonjour M. Paul,'));
  assert.deepEqual(raisons([ligne({ 'prénom': '' })]), ['no usable value: prénom']);
});

test('un champ vide est retenu', () => {
  for (const vide of ['', '   ', null, undefined, '-', '?', car(0x200b), car(0xa0), '#N/A', 'NULL', 'n/a', '#REF!']) {
    assert.deepEqual(raisons([ligne({ 'prénom': vide })]), ['no usable value: prénom']);
  }
});

test('le repli vaut pour une case vide, jamais pour une colonne absente', () => {
  const fallbacks = { 'prénom': 'à vous' };
  const message = envoi([ligne({ 'prénom': '' })], { fallbacks }).ready[0];
  assert.ok(message.text.startsWith('Bonjour à vous,'));
  assert.deepEqual(message.warnings, ['fallback used: prénom']);
  const { 'prénom': _, ...sans } = ligne();
  assert.deepEqual(raisons([sans], { fallbacks }), ['no column: prénom']);
});

test('les autres raisons', () => {
  assert.deepEqual(raisons([ligne({ email: '' })]), ['not a single email address']);
  assert.deepEqual(raisons([{ 'prénom': 'Li' }]), ['no column: email']);
  assert.deepEqual(raisons([Object.fromEntries(Object.keys(ligne()).map((k) => [k, '']))]), ['empty row']);
  assert.deepEqual(raisons([ligne({ __parsed_extra: ['12'] })]), ['more cells than columns']);
  assert.deepEqual(raisons([ligne({ montant: 12.5 })]), ['value is not text: montant']);
});

test('une adresse unique et nue', () => {
  for (const email of [
    'marie@example.com, luc@example.com', 'marie@example.com;luc@example.com',
    'Camille <camille@example.com>', 'camille@example', 'camille@example.com.',
    'camille@exa' + car(0x200b) + 'mple.com', 'a@example.com\nBcc: b@example.com', 'email',
    'a..b@example.com', '.a@example.com', 'a@b@example.com',
  ]) {
    assert.deepEqual(raisons([ligne({ email })]), ['not a single email address'], email);
  }
});

test('une adresse présente deux fois retient les deux lignes', () => {
  const resultat = envoi([ligne(), ligne({ email: ' Camille.Roux@Example.com ', 'prénom': 'Luc' }), ligne({ email: 'li@example.com' })]);
  assert.deepEqual(resultat.ready.map((m) => m.row), [3]);
  assert.deepEqual(resultat.held, [
    { row: 1, reason: 'address on several rows' },
    { row: 2, reason: 'address on several rows' },
  ]);
});

test('un texte mal décodé est retenu', () => {
  for (const casse of ['InÃ¨s', 'Ren' + car(0xfffd), 'Lâ€™Aigle', 'Ã‰lodie', 'LÃ¦titia', 'LÅ“titia', 'CÅ“ur', 'Å’uvre',
    'Nicol' + car(0xc3) + car(0xa0), 'NicolÃ', 'IonuÈ›', 'Nguyá»…n', 'ÐœÐ°Ñ€Ð¸Ñ', 'IneÌ€s', 'Ren√©', 'Ren├®', 'ÄŒapek',
    'Ren' + car(0xd83d)]) {
    assert.deepEqual(raisons([ligne({ 'prénom': casse })]), ['wrongly decoded value: prénom']);
  }
});

test('les noms bien décodés passent', () => {
  for (const nom of ['SÃO', 'Åsa', 'Älva', 'Ângela', 'CAFÉ®', '«Été»', '“Été”', 'McÉvoy', 'Đặng', 'Ионут', '張偉', 'Lætitia',
    'Œuvre', 'Nicolà', 'ÇA…', 'RenÈ']) {
    assert.ok(un({ 'prénom': nom }).text.startsWith(`Bonjour ${nom},`), nom);
  }
});

test("les accents et le fichier venu d'Excel", () => {
  const nfd = 'Ines' + car(0x300);
  assert.ok(un({ 'prénom': nfd }).text.startsWith('Bonjour ' + nfd.normalize('NFC')));
  assert.deepEqual(un({ 'prénom': 'SÃO' }).warnings, ['all capitals or all lower case: prénom']);
  const bom = { [car(0xfeff) + 'email']: 'li@example.com', 'prénom ': 'Li\r\n', nom: 'Na', ville: 'Lyon', montant: '3 €' };
  assert.equal(envoi([bom], { subject: SUJET + '\r\n' }).ready[0].subject, 'Li, votre reçu');
});

test('capitales et particules signalées sans être recasées', () => {
  const message = envoi([ligne({ 'prénom': 'JEAN', nom: 'de la tour' })], { text: '{{prénom}} {{nom}}, {{ville}} {{montant}}' }).ready[0];
  assert.ok(message.text.startsWith('JEAN de la tour,'));
  assert.deepEqual(message.warnings, ['all capitals or all lower case: prénom', 'all capitals or all lower case: nom']);
  for (const intact of ['de La Tour', 'McDonald', 'L', '张伟']) {
    assert.deepEqual(un({ 'prénom': intact }).warnings, []);
  }
});

test("le HTML est échappé et le texte ne l'est pas", () => {
  const message = envoi([ligne({ 'prénom': '<b>Zoé & "Lu"\'' })], { html: '<p>Bonjour {{prénom}}</p>' }).ready[0];
  assert.equal(message.html, '<p>Bonjour &lt;b&gt;Zoé &amp; &quot;Lu&quot;&#x27;</p>');
  assert.ok(message.text.startsWith('Bonjour <b>Zoé & '));
});

test('un champ en tête de lien doit être une adresse web', () => {
  const html = '<a href="{{lien}}">Mon reçu</a>';
  assert.deepEqual(raisons([ligne({ lien: 'javascript:alert(1)' })], { html }), ['link is not http(s): lien']);
  assert.deepEqual(raisons([ligne({ lien: 'https://example.com/r/1' })], { html }), []);
  const script = envoi([ligne({ 'prénom': 'alert(1)' })], { html: '<a onclick={{prénom}}>x</a>' }).ready[0];
  assert.equal(script.html, '<a onclick=alert(1)>x</a>');
});

test("pas de saut de ligne dans l'objet", () => {
  for (const saut of ['\n', '\r', '\t', car(0x2028), car(0x85)]) {
    assert.deepEqual(raisons([ligne({ 'prénom': 'Li' + saut + 'Bcc: x@example.com' })]), ['line break or control character in subject']);
  }
  assert.ok(un({ ville: 'Lyon\r\nCedex 3' }).text.endsWith('à Lyon\nCedex 3.'));
});

test('les erreurs de tableur, en français et en anglais, sont retenues', () => {
  for (const erreur of ['#VALEUR!', '#VALEUR !', `#VALEUR${car(0xa0)}!`, '#NOM?', '#NOMBRE!', '#NUL!', '#NUM!', '#REF!', '#DIV/0!',
    '#N/A', '#N/D', '#PROPAGATION!', '#CHAMP!', '#BLOQUÉ!', '#VALUE!', '#NAME?', '#NULL!', '#SPILL!',
    '#CALC!', '#ERROR!', '#GETTING_DATA', 'Err:502', 'Err :508', '#######', 'NaN', '(vide)',
    '#EPARS!', '#CONNEXION !', '#OCCUPÉ!', '#INCONNU!', '#CHARGEMENT_DONNEES', '#FIELD!', '#BLOCKED!',
    '#CONNECT!', '#BUSY!', '#UNKNOWN!', '#EXTERNAL!', '#PYTHON!', '#TIMEOUT!', '#RÉF !', '#ADDIN?', '#MACRO ?',
    '#FMT', '#ERREUR!', '#NOM !', 'Loading...', ' #valeur! ', '#n/a']) {
    assert.deepEqual(raisons([ligne({ ville: erreur })]), ['no usable value: ville'], erreur);
    assert.deepEqual(raisons([ligne({ 'prénom': erreur })]), ['no usable value: prénom'], erreur);
  }
  for (const valeur of ['N° 3', '#1', 'C#', 'Bâtiment #12', 'Blank', 'Vide']) {
    assert.deepEqual(raisons([ligne({ ville: valeur })]), [], valeur);
  }
});

test('une référence qui commence par un dièse part telle quelle', () => {
  for (const valeur of ['#1042', '#A-1042', '#merci', '#CMD_2026_001', '#ORD_1042', '#NOEL2026!', '#cmd_2026_001', '#Merci !', '#Paris2026?',
    '#WERT!', '#REF_12', '#NUM_1042', '#NOMADE!', '#VALEURS!', '#REF', '#FMT_2', 'Lot #N/A', 'Commande #CMD_2026_001']) {
    for (const fallbacks of [{}, { ville: 'votre ville' }]) {
      const resultat = envoi([ligne({ ville: valeur })], { fallbacks });
      assert.deepEqual(resultat.held, [], valeur);
      assert.ok(resultat.ready[0].text.endsWith(`à ${valeur}.`), valeur);
      assert.deepEqual(resultat.ready[0].warnings, []);
    }
  }
  const erreur = envoi([ligne({ ville: '#VALEUR!' })], { fallbacks: { ville: 'votre ville' } }).ready[0];
  assert.deepEqual([erreur.text.slice(-14), erreur.warnings], ['à votre ville.', ['fallback used: ville']]);
});

const lienAvec = (html, plus) => envoi([ligne(plus)], { html }).ready[0].html;

test('un numéro garde son plus dans un lien tel, et là seulement', () => {
  const numero = '+33612345678';
  assert.equal(lienAvec('<a href="tel:{{tél}}">{{tél}}</a>', { tél: numero }), '<a href="tel:+33612345678">+33612345678</a>');
  for (const debut of ["<a href='tel:", '<a href=tel:', '<a href = " TEL:', '<a href="sms:']) {
    assert.equal(lienAvec(debut + '{{tél}}', { tél: numero }), debut + numero);
  }
  assert.equal(lienAvec('<a href="tel:+{{pays}}{{tél}}">', { pays: '33', tél: '612345678' }), '<a href="tel:+33612345678">');
  assert.equal(lienAvec('<a href="tel:{{tél}}">', { tél: '+33 6 12"><b>&' }), '<a href="tel:+33%206%2012%22%3E%3Cb%3E%26">');
  // Partout ailleurs dans une adresse, un « + » se lirait comme une espace : il reste encodé.
  for (const debut of ['https://example.com/?t=', 'sms:0612345678?body=', 'mailto:a@example.com?subject=', '/tel:', 'https://wa.me/']) {
    assert.equal(lienAvec(`<a href="${debut}{{tél}}">`, { tél: numero }), `<a href="${debut}%2B33612345678">`);
  }
  assert.equal(lienAvec('<a title="tel:{{nom}}">', { nom: 'A & +B' }), '<a title="tel:A &amp; +B">');
});

test('une valeur dans un lien est encodée', () => {
  let html = '<a href="https://example.com/rdv?nom={{prénom}}&amp;ref=12">x</a>';
  let message = envoi([ligne({ 'prénom': 'Dupont & Fils' })], { html }).ready[0];
  assert.equal(message.html, '<a href="https://example.com/rdv?nom=Dupont%20%26%20Fils&amp;ref=12">x</a>');
  html = "<a href='/x?n={{ prénom }}&v={{ville}}'>{{prénom}}</a> <a href=/y?n={{prénom}}>y</a>";
  message = envoi([ligne({ 'prénom': "L'été (1*)!", ville: 'a/b@c' })], { html }).ready[0];
  const code = 'L%27%C3%A9t%C3%A9%20%281%2A%29%21';
  assert.equal(message.html, `<a href='/x?n=${code}&v=a/b@c'>L&#x27;été (1*)!</a> <a href=/y?n=${code}>y</a>`);
  message = envoi([ligne({ 'prénom': 'A & B' })], { text: 'https://example.com/?n={{prénom}} pour {{prénom}}' }).ready[0];
  assert.equal(message.text, 'https://example.com/?n=A%20%26%20B pour A & B');
  message = envoi([ligne({ lien: 'https://example.com/r?a=1&b=2' })], { html: '<a href="{{lien}}">{{lien}}</a>' }).ready[0];
  assert.equal(message.html, '<a href="https://example.com/r?a=1&amp;b=2">https://example.com/r?a=1&amp;b=2</a>');
  // Un morceau d'adresse avec son propre « ? » est encodé aussi : la docstring demande un lien entier.
  message = envoi([ligne({ bout: 'recu?id=1' })], { html: '<a href="https://example.com/{{bout}}">x</a>' }).ready[0];
  assert.ok(message.html.includes('example.com/recu%3Fid%3D1'));
});

test("un nom avec un point d'interrogation est retenu", () => {
  assert.deepEqual(raisons([ligne({ 'prénom': 'Ren?e' })]), ['question mark in a name: prénom']);
  assert.deepEqual(raisons([ligne({ ville: 'Où ?' })]), []);
});

test('les prénoms Nan et None ne sont pas des marqueurs', () => {
  for (const prenom of ['Nan', 'None', 'Na']) assert.ok(un({ 'prénom': prenom }).text.startsWith(`Bonjour ${prenom},`));
});

test('un gabarit illisible est refusé, le CSS passe', () => {
  for (const text of ['Bonjour {prénom},', 'Bonjour {{prénom | upper}},', 'Bonjour {{prénom},', 'Bonjour {{}},', 'Bonjour {{{prénom}}},']) {
    assert.throws(() => envoi([ligne()], { text }), /unreadable placeholder in template/);
  }
  const css = '<style>@media print{p{color: red}}</style>';
  assert.equal(envoi([ligne()], { html: css }).ready[0].html, css);
});

test('le verdict : un seul texte à relire pour mille destinataires', () => {
  const lignes = Array.from({ length: 1000 }, (_, i) =>
    ligne({ email: `p${i}@example.com`, 'prénom': `Prenom${i}`, ville: `Ville${i}`, montant: `${i} €` }));
  const motifs = new Set(envoi(lignes).ready.map((message, i) =>
    ['prénom', 'montant', 'ville'].reduce((texte, champ) => texte.replace(lignes[i][champ], '_'), message.text)));
  assert.equal(motifs.size, 1);
});

test('production : vide, énorme et hostile', () => {
  assert.deepEqual(envoi([]), { ready: [], held: [] });
  const lignes = Array.from({ length: 100_000 }, (_, i) => ligne({ email: `p${i}@example.com` }));
  lignes.push(ligne({ email: 'a@' + 'a.'.repeat(100_000) + '@' }), ligne({ 'prénom': 'a' + ' '.repeat(200_000) + 'b' + '{'.repeat(200_000) }));
  const debut = performance.now();
  const resultat = envoi(lignes);
  assert.ok(performance.now() - debut < 30_000);
  assert.equal(resultat.ready.length + resultat.held.length, lignes.length);
});

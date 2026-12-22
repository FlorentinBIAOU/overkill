import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAX_DOCUMENT_WORDS, MAX_QUOTE_WORDS, findSource } from './n0.js';

const CGV = 'Article 4. Le client dispose d’un délai de rétractation de 14 jours à compter de la livraison. '
  + 'Passé ce délai, aucune réclama-\ntion n’est acceptée.\nArticle 5. Le contrat n’est pas renouvelable '
  + 'par tacite reconduction. Les frais s’élèvent à 12 500 € hors taxes.';
const RAPPORT = 'Rien ne montre que le produit est sans danger pour les enfants. La société de Boulogne-Billancourt '
  + 'a relevé son chiffre d’affaires de 3,5 % en 2024, selon le rapport annuel.';
const DOCS = [{ id: 'cgv', text: CGV }, { id: 'rapport', text: RAPPORT }];

function one(quote, docs = DOCS) {
  const report = findSource(quote, docs);
  assert.equal(report.matches.length, 1, JSON.stringify(report));
  return report.matches[0];
}
const pairs = (match) => match.differences.map((d) => [d.quoted, d.source]);
const diffs = (quote, docs) => pairs(one(quote, docs));
const reason = (quote, docs = DOCS) => findSource(quote, docs).reason;

test('entrée banale', () => {
  for (const [quote, doc, status] of [
    ['Le client dispose d’un délai de rétractation de 14 jours', 'cgv', 'found'],
    ['« le client dispose d\'un délai de rétractation de 14 jours. »', 'cgv', 'found'],
    ['aucune réclamation n\'est acceptée', 'cgv', 'found'],
  ]) {
    const match = one(quote);
    assert.deepEqual([match.id, match.status], [doc, status], quote);
  }
});

test('point de rupture : un fragment tiré d’une phrase qui dit le contraire', () => {
  const match = one('le produit est sans danger pour les enfants');
  assert.deepEqual([match.status, match.differences], ['found', []]);
  assert.ok(match.context.includes('Rien ne montre que le produit'));
  assert.ok(one('Rien ne montre que le produit est sans danger pour les enfants').passage.startsWith('Rien ne'));
});

test('contexte de deux cents caractères', () => {
  const docs = [{ id: 'd', text: `${'a '.repeat(300)}voici le passage cherché ${'b '.repeat(300)}` }];
  const match = one('voici le passage cherché', docs);
  assert.equal(match.context.length, match.passage.length + 400);
});

test('production : vide', () => {
  assert.equal(reason(''), 'the quote holds no word');
  assert.equal(reason('… […] ...'), 'the quote holds no word');
  assert.equal(reason('un passage à chercher', []), 'no document was searched');
  const report = findSource('un passage à chercher', [{ id: 'scan', text: ' \n ' }]);
  assert.deepEqual([report.empty, report.searched, report.reason], [['scan'], 0, 'no document was searched']);
});

test('production : limites de taille', () => {
  assert.equal(MAX_QUOTE_WORDS, 120);
  assert.equal(reason('mot '.repeat(121)), 'quote longer than 120 words: search it in parts');
  assert.equal(reason('mot '.repeat(120)), 'no passage within the tolerance');
  const huge = { id: 'gros', text: 'x '.repeat(MAX_DOCUMENT_WORDS + 1) };
  const report = findSource('un passage à chercher', [huge, ...DOCS]);
  assert.deepEqual([report.too_large, report.searched], [['gros'], 2]);
});

test('production : encodage inattendu', () => {
  const quote = '\u{feff}LE CLIENT\u{a0}dispose d\'un délai de rétrac\xadtation 🚚'.normalize('NFD');
  assert.equal(one(quote).status, 'found');
  const docs = [{ id: 'd', text: 'La ﬁche dé\u{200b}crit le proﬁl complet' }];
  assert.equal(one('la fiche décrit le profil complet', docs).status, 'found');
});

test('entrée banale : un chiffre changé', () => {
  const quote = 'Le client dispose d\'un délai de rétractation de 30 jours à compter de la livraison';
  assert.equal(one(quote).status, 'altered');
  assert.deepEqual(diffs(quote), [['30', '14']]);
});

test('une négation retirée, des nombres, des signes et des accents écrits autrement', () => {
  assert.deepEqual(diffs('Le contrat est renouvelable par tacite reconduction'), [['', 'n'], ['', 'pas']]);
  assert.deepEqual(diffs('Les frais s\'élèvent à 12500 € hors taxes'), [['12500', '12 500']]);
  assert.deepEqual(diffs('relevé son chiffre d\'affaires de 3.5 % en 2024'), [['3.5', '3,5']]);
  const docs = [{ id: 'd', text: 'La marge est de -5 % sur la côte nord' }];
  assert.deepEqual(diffs('La marge est de 5 % sur la côte nord', docs), [['5', '-5']]);
  assert.deepEqual(diffs('La marge est de -5 % sur la cote nord', docs), [['cote', 'côte']]);
});

test('point de rupture : la même idée dite autrement n’est pas trouvée', () => {
  const report = findSource('L\'acheteur peut annuler sa commande pendant deux semaines après réception', DOCS);
  assert.deepEqual([report.matches, report.reason, report.searched], [[], 'no passage within the tolerance', 2]);
});

test('la tolérance, la longueur minimale, la version la plus proche', () => {
  const docs = [{ id: 'd', text: 'un deux trois quatre cinq six sept huit neuf dix' }];
  assert.equal(one('un deux A B C six sept huit neuf dix', docs).edits, 3);
  assert.deepEqual(findSource('un deux A B C D sept huit neuf dix', docs).matches, []);
  assert.deepEqual(findSource('de 30 jours', DOCS).matches, []);
  assert.equal(one('de rétractation de 30 jours').edits, 1);
  const two = [{ id: 'v1', text: 'le délai est de 30 jours ouvrés' }, { id: 'v2', text: 'le délai est de 14 jours ouvrés' }];
  assert.deepEqual(findSource('le délai est de 14 jours ouvrés', two).matches.map((m) => m.id), ['v2']);
});

test('point de rupture : l’exemple de la fiche', () => {
  const docs = [{ id: 'd', text: 'Rien ne montre que le produit est sans danger.' }];
  assert.equal(one('le produit est sans danger', docs).status, 'found');
});

test('une citation coupée par des points de suspension est signalée', () => {
  for (const quote of ['Le client dispose d’un délai […] à compter de la livraison', 'le délai ... la livraison']) {
    const report = findSource(quote, DOCS);
    assert.equal(report.reason, 'the quote has an ellipsis inside: search each part on its own');
    assert.deepEqual([report.matches, report.searched], [[], 0]);
  }
  assert.equal(one('Le client dispose d’un délai').status, 'found');
  assert.equal(one('à compter de la livraison').status, 'found');
});

test('moins de quatre mots, nombres entiers, première occurrence', () => {
  assert.equal(reason('de 30 jours'), 'a quote of fewer than four words is only searched word for word');
  assert.equal(one('de rétractation de 30 jours').edits, 1);
  assert.deepEqual(findSource('4 jours', DOCS).matches, []);
  assert.equal(one('de \u{2212}5 %', [{ id: 'd', text: 'La marge est de -5 %' }]).status, 'found');
  const docs = [{ id: 'a', text: 'le délai est de 14 jours. Le délai est de 14 jours !' }, { id: 'b', text: 'Le délai est de 14 jours.' }];
  assert.deepEqual(findSource('le délai est de 14 jours', docs).matches.map((m) => [m.id, m.passage]), [['a', 'le délai est de 14 jours'], ['b', 'Le délai est de 14 jours']]);
});

test('le niveau un écarté : N0 ne rend pas une phrase pour son inverse', () => {
  assert.equal(reason('Le fournisseur paie le client.', [{ id: 'd', text: 'Le client paie le fournisseur.' }]), 'no passage within the tolerance');
});

test('un signe, un nombre ou un mot changé est listé', () => {
  for (const [quote, text, quoted, source] of [
    ["le taux de réussite est > 5 % en 2024", "le taux de réussite est < 5 % en 2024", ">", "<"],
    ["significant with p < 0.05 in both groups", "significant with p > 0.05 in both groups", "<", ">"],
    ["une température de 5 degrés au sol", "une température de –5 degrés au sol", "5", "-5"],
    ["the balance is $1,200 at year end", "the balance is -$1,200 at year end", "", "-"],
    ["the balance is ¥1200 at year end", "the balance is ₹1200 at year end", "¥", "₹"],
    ["Le candidat maîtrise C++ et Python", "Le candidat maîtrise C et Python", "++", ""],
    ["Le candidat maîtrise C# et Python", "Le candidat maîtrise C et Python", "#", ""],
    ["उपयोगकर्ता को पंद्रह दिनों की अवधि मिलती है", "उपयोगकर्ता को चौदह दिनों की अवधि मिलती है", "पंद्रह", "चौदह"],
    ["un revenu > aux charges sur un an", "un revenu < aux charges sur un an", ">", "<"],
    ["with x >= 5 the test is run", "with x > 5 the test is run", "=", ""],
    ["if a != b the test is run", "if a = b the test is run", "!=", "="],
    ["le seuil est ≤ 5 % en 2024", "le seuil est ≥ 5 % en 2024", "≤", "≥"],
    ["p <-5 dans les deux groupes", "p >-5 dans les deux groupes", "<", ">"],
    ["une marge de ±5 % sur un an", "une marge de 5 % sur un an", "±", ""],
    ["le taux  >  5 % en 2024 ici", "le taux < 5 % en 2024 ici", ">", "<"],
    ["> 5 % des cas en 2024", "soit < 5 % des cas en 2024", ">", "<"],
  ]) {
    assert.deepEqual(diffs(quote, [{ id: 'd', text }]), [[quoted, source]], quote);
  }
});

test('entrée banale : la mise en forme ne crée aucun écart', () => {
  for (const [quote, text] of [
    ["Le client dispose d’un délai de rétractation...", "Le client dispose d’un délai de rétractation de 14 jours"],
    ["« … dispose d’un délai de rétractation […] »", "Le client dispose d’un délai de rétractation de 14 jours"],
    ["le solde est de −3,2 % sur un an", "le solde est de -3,2 % sur un an"],
    ["> Le client dispose\n> d’un délai de\n> 14 jours francs", "Le client dispose d’un délai de 14 jours francs"],
    ["> > Le client dispose d’un\n> > délai franc", "Le client dispose d’un délai franc"],
    [">> Le client dispose d’un\r\n>> délai franc", "Le client dispose d’un délai franc"],
    ["<<Le client dispose d’un délai franc>>", "Le client dispose d’un délai franc"],
    ["<< Le client dispose >> d’un délai franc", "Le client dispose d’un délai franc"],
    ["le délai (14 jours) – hors week-end – court", "le délai (14 jours) - hors week-end - court"],
    ["pages 12–15 du rapport annuel complet", "pages 12-15 du rapport annuel complet"],
    ["Accueil -> Réglages -> Compte puis valider", "Accueil → Réglages → Compte puis valider"],
    ["Accueil => Réglages => Compte puis valider", "Accueil → Réglages → Compte puis valider"],
    ["Windows 11 est requis sur ce poste", "Windows® 11 est requis sur ce poste"],
    ["merci ❤️ de votre commande du jour", "merci de votre commande du jour"],
    ["Titre du texte suite du paragraphe", "Titre du texte\n==========\nsuite du paragraphe"],
    ["**Le client** dispose d’un _délai_ franc", "Le client dispose d’un délai franc"],
    ["le taux est >5% en 2024 ici", "le taux est > 5 % en 2024 ici"],
    ["un délai de 14 jours à la livraison", "un délai de 14 jours à la livrai-\r\n  son"],
    ["l`acheteur dispose d´un délai franc", "l’acheteur dispose d’un délai franc"],
    ["> 5 % des cas en 2024", "soit > 5 % des cas en 2024"],
    ["3 + 4 = 7 est exact", "3+4=7 est exact"],
    ["appelez le +33 6 12 34 56", "appelez le +33 6 12 34 56"],
    ["écrit par Paul <paul@exemple.fr> hier soir", "écrit par Paul <paul@exemple.fr> hier soir"],
    ["> 5 % des cas\n> de 2024 ici", "soit 5 % des cas de 2024 ici"],
    ["environ ~5 % des cas en 2024", "environ 5 % des cas en 2024"],
    ["de - 5 degrés au sol", "de 5 degrés au sol"],
    ["A&B est une société de conseil", "A & B est une société de conseil"],
    ["voir <https://exemple.fr> pour les détails", "voir https://exemple.fr pour les détails"],
  ]) {
    assert.deepEqual(diffs(quote, [{ id: 'd', text }]), [], quote);
  }
});

test('un document qui va à la ligne juste avant « > 5 » perd ce signe', () => {
  assert.deepEqual(diffs('le taux est > 5 % en 2024', [{ id: 'd', text: 'le taux est\n> 5 % en 2024' }]), [['>', '']]);
});

test('une version plus éloignée, ailleurs, n’est pas signalée', () => {
  const docs = [{ id: 'a', text: 'le délai est de 14 jours ouvrés' }, { id: 'b', text: 'le délai est de 30 jours ouvrés' }];
  assert.deepEqual(findSource('le délai est de 14 jours ouvrés', docs).matches.map((m) => m.id), ['a']);
});

test('production : grand volume et entrée hostile', () => {
  assert.equal(MAX_DOCUMENT_WORDS, 100_000);
  const text = 'le client dispose de la livraison et du délai. '.repeat(10_000);
  const started = Date.now();
  findSource('le client dispose de la livraison et du délai. '.repeat(3), [{ id: 'd', text }]);
  findSource('['.repeat(100_000) + ' '.repeat(100_000) + '(..'.repeat(10_000), DOCS);
  findSource('a-'.repeat(50), [{ id: 'd', text: 'a-\n'.repeat(100_000) }]);
  assert.ok(Date.now() - started < 30_000);
});

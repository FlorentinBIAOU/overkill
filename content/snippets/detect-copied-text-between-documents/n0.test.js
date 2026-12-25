import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAX_DOCUMENT_WORDS, sharedPassages } from './n0.js';

const FILTRE = "Rincez le filtre à l’eau claire une fois par semaine, puis laissez-le sécher à l’air libre avant de le remettre en place. Ne branchez jamais l’appareil tant que le filtre est humide.";
const AVIS = 'Ce document est fourni à titre d’information et ne remplace pas la notice du fabricant.';
const HUGO = 'Demain, dès l’aube, à l’heure où blanchit la campagne, je partirai. Vois-tu, je sais que tu m’attends.';
const COMPOST = "Pour réussir son compost, il faut remuer le tas régulièrement afin de l’aérer. Le marc de café et les épluchures vont dedans. Évitez la viande, qui fait venir les rongeurs.";
const docs = (others) => others.map((text, n) => ({ id: `d${n + 1}`, text }));
const report = (text, ...others) => sharedPassages(text, docs(others));

function one(text, ...others) {
  const { passages } = report(text, ...others);
  assert.equal(passages.length, 1, JSON.stringify(passages));
  return passages[0];
}
const changes = (text, other) => one(text, other).changes.map((c) => [c.here, c.there]);

test('entrée banale : un paragraphe repris, avec sa place des deux côtés', () => {
  const other = `Bonjour à tous. ${FILTRE} Bonne journée.`;
  const found = one(FILTRE, other);
  assert.deepEqual([found.id, found.words, found.changes, found.documents], ['d1', 35, [], 1]);
  assert.deepEqual(found.here, { start: 0, end: FILTRE.length - 1, text: FILTRE.slice(0, -1), quoted: 0 });
  assert.deepEqual([found.there.start, found.there.text], [16, FILTRE.slice(0, -1)]);
  assert.equal(other.slice(found.there.start, found.there.end), FILTRE.slice(0, -1));
});

test('entrée banale : quelques mots changés, ajoutés ou retirés', () => {
  const other = 'Rincez le filtre à l’eau tiède une fois par semaine, puis laissez-le bien sécher à l’air libre avant de le remettre en place. Ne branchez jamais tant que le filtre est humide.';
  assert.deepEqual(changes(FILTRE, other), [['claire', 'tiède'], ['', 'bien'], ['l appareil', '']]);
});

test('point de rupture : un passage reformulé de bout en bout, ou traduit', () => {
  const phrase = 'Rincez le filtre à l’eau claire une fois par semaine';
  for (const other of [
    "Chaque semaine, passez le filtre sous le robinet et attendez qu’il soit sec pour le remonter. Un appareil dont le filtre est mouillé doit rester débranché.",
    "Rinse the filter under clear water once a week, then let it dry in the open air before putting it back in place. Never plug the device in while the filter is damp.",
  ]) {
    for (const text of [phrase, FILTRE]) {
      const found = report(text, other);
      assert.deepEqual([found.passages, found.reason, found.compared], [[], 'no shared passage of min_words words', ['d1']]);
    }
  }
  assert.deepEqual(changes(phrase, phrase.replace('claire', 'tiède')), [['claire', 'tiède']]);
});

test('point de rupture : l’exemple anglais', () => {
  const phrase = 'Rinse the filter under clear water once a week and let it dry';
  assert.deepEqual(report(phrase, 'Every week, hold the filter under the tap and wait until it is dry before you refit it').passages, []);
  assert.deepEqual(changes(phrase, phrase.replace('clear', 'warm')), [['clear', 'warm']]);
});

test('une citation est comptée entre guillemets de chaque côté', () => {
  for (const [before, after] of ['«»', '“”', '„“', '""', '‘’']) {
    const found = one(`Le poète écrit : ${before}${HUGO}${after} La suite parle d’autre chose.`, `${HUGO} Voilà ce que je voulais dire.`);
    assert.deepEqual([found.words, found.here.quoted, found.there.quoted], [20, 20, 0], before);
  }
  assert.equal(one(`Le poète écrit :\n\n    ${HUGO}`, HUGO).here.quoted, 0);
  assert.equal(one(`Un écran de 27" et ${HUGO} puis un de 24" en plus`, HUGO).here.quoted, 0);
});

test('une mention commune se voit au nombre de documents', () => {
  const others = ['Le devis porte sur la toiture.', 'La facture concerne deux fenêtres.', FILTRE].map((rest) => `${AVIS} ${rest}`);
  const { passages } = report(`${AVIS} Voici nos conseils du mois. ${FILTRE}`, ...others);
  assert.deepEqual(passages.map((p) => [p.id, p.words, p.documents]), [['d1', 16, 3], ['d2', 16, 3], ['d3', 16, 3], ['d3', 35, 1]]);
});

test('un paragraphe déplacé est vu', () => {
  const [first, second] = FILTRE.split('. ');
  assert.deepEqual(report(FILTRE, `${second} ${first}.`).passages.map((p) => p.words), [24, 11]);
});

test('dix mots identiques au moins, et le plus long écarté', () => {
  const text = 'un deux trois quatre cinq six sept huit neuf dix onze';
  const nine = 'un deux trois quatre cinq six sept huit neuf A B C D';
  assert.equal(one(text, 'un deux trois quatre cinq six sept huit neuf dix A B C D').words, 10);
  assert.deepEqual([report(text, nine).passages, report(text, nine).longest_left_out], [[], 9]);
  assert.equal(sharedPassages(text, docs([nine]), { min_words: 9 }).passages[0].words, 9);
  assert.equal(report(text, 'un deux trois A B C D E F G H').longest_left_out, 0);
  for (const least of [3, NaN]) assert.throws(() => sharedPassages(text, docs([text]), { min_words: least }), /min_words must be at least 4/);
});

test('trois mots changés à la suite, quatre non, et trois mots identiques après', () => {
  const base = (middle) => `a b c d e f g h i j ${middle} k l m n o p q r s t`;
  assert.deepEqual(changes(base('x y z'), base('u v w')), [['x y z', 'u v w']]);
  assert.deepEqual(report(base('x y z w'), base('1 2 3 4')).passages.map((p) => p.words), [10, 10]);
  assert.equal(one('a b c d e f g h i j x k l', 'a b c d e f g h i j y k l').words, 10);
});

test('un changement dans les quatre premiers mots fait commencer après', () => {
  assert.ok(one(FILTRE, FILTRE.replace('Rincez le filtre', 'Rincez ce filtre')).here.text.startsWith('filtre à l’eau'));
});

test('un accent changé est un mot changé, pas un signe', () => {
  assert.deepEqual(changes(FILTRE, FILTRE.replace('sécher', 'secher')), [['sécher', 'secher']]);
  assert.deepEqual(changes('la marge est de -5 % sur la côte nord cette année', 'la marge est de 5 % sur la côte nord cette année'), []);
  assert.deepEqual(changes('la marge est de 1,5 point sur la côte nord cette année', 'la marge est de 15 points sur la côte nord cette année'), [['1,5 point', '15 points']]);
});

test('production : mise en forme, encodage et césures', () => {
  const other = '\u{feff}RINCEZ le ﬁltre à l\'eau\xa0claire une fois\r\npar se-\r\nmaine , puis laissez - le sé\xadcher à l´air li\xad\r\nbre avant de le re\u{200b}mettre en place 🚚';
  for (const form of ['NFC', 'NFD']) {
    const found = one(FILTRE.normalize(form), other);
    assert.deepEqual([found.words, found.changes], [23, [{ here: 'laissezle', there: 'laissez le' }]]);
  }
  assert.deepEqual(changes('la mairie de Boulogne-Billancourt ouvre ses portes au public le lundi matin', 'la mairie de Boulogne-\nBillancourt ouvre ses portes au public le lundi matin'), []);
});

test('un en-tête de page au milieu', () => {
  assert.deepEqual(changes(FILTRE, FILTRE.replace('laissez-le', 'laissez-le\nNotice – Page 3\n')), [['', 'notice page 3']]);
});

test('ce qui n’est pas trouvé, dans la docstring', () => {
  assert.deepEqual(report(FILTRE, FILTRE.replaceAll('e', '\u{435}')).passages, []);
  const [here, there] = [FILTRE.split(' '), COMPOST.split(' ')];
  const mixed = [0, 5, 10, 15, 20, 25, 30].map((i) => [...here.slice(i, i + 5), ...there.slice(i, i + 5)].join(' ')).join('\n');
  assert.deepEqual(report(FILTRE, mixed).passages, []);
  const chinese = '我们每周用清水冲洗过滤器一次'.repeat(3);
  assert.equal(report(chinese, chinese).reason, 'the document has fewer words than min_words');
});

test('deux formulaires remplis se ressemblent par leurs intitulés', () => {
  const form = (a, b, c) => `Nom et prénom du client : ${a} Adresse de livraison : ${b} Date de la commande : ${c} Signature du client`;
  assert.equal(one(form('Diallo', 'Lyon', 'lundi'), form('Martin', 'Lille', 'mardi')).words, 15);
});

test('un passage répété : montré une fois dans l’autre document, à chaque fois dans le vôtre', () => {
  const twice = `${FILTRE} Entre les deux. ${FILTRE}`;
  assert.equal(one(FILTRE, twice).there.start, 0);
  assert.deepEqual(report(twice, FILTRE).passages.map((p) => [p.words, p.here.start, p.there.start]), [[35, 0, 0], [35, FILTRE.length + 17, 0]]);
});

test('les ligatures ne changent rien', () => {
  for (const [text, other] of [
    ['Le cœur du dispositif reste la main d’œuvre de la sœur aînée du patron', 'Le coeur du dispositif reste la main d’oeuvre de la soeur aînée du patron'],
    ['Le curriculum vitæ et les ex æquo sont à joindre au dossier du candidat retenu', 'Le curriculum vitae et les ex aequo sont à joindre au dossier du candidat retenu'],
    ['LES ŒUVRES DU MUSÉE SONT VISIBLES CHAQUE JOUR DE LA SEMAINE EN ÉTÉ', 'Les oeuvres du musée sont visibles chaque jour de la semaine en été'],
    ['Il oﬀre un eﬃcace ﬂux de ﬁltres pour la maison de ses parents', 'Il offre un efficace flux de filtres pour la maison de ses parents'],
  ]) {
    for (const [a, b] of [[text, other], [other, text]]) assert.deepEqual([one(a, b).here.text, one(a, b).changes], [a, []]);
  }
});

test('un trait d’union retiré n’est pas une espace', () => {
  const rest = ' accueille le marché de Noël tous les jours de la semaine';
  assert.equal(one(`Saint-Denis${rest}`, `Saint Denis${rest}`).here.text, rest.trim());
});

const MARKS = ['«»', '‹›', '“”', '„“', '""', '‘’'];

test('une citation dans une citation', () => {
  for (const [opening, closing] of MARKS) {
    const quoted = `Le renard dit ${opening}bonjour${closing} puis ${FILTRE}`;
    const found = one(`Il écrit : ${opening}${quoted}${closing} Fin.`, `Le renard dit bonjour puis ${FILTRE}`);
    assert.deepEqual([found.words, found.here.quoted, found.there.quoted], [40, 40, 0], opening);
  }
});

test('une citation de plusieurs paragraphes', () => {
  for (const [opening, closing] of MARKS) {
    for (const lineBreak of ['\n', '\n\n', '\r\n\r\n', '\n\n    ']) {
      const text = `${opening}${FILTRE}${lineBreak}${opening}${AVIS}${lineBreak}${opening}${HUGO}${closing}`;
      assert.equal(one(text, `${FILTRE} ${AVIS} ${HUGO}`).here.quoted, 71, opening);
    }
  }
  assert.equal(one(`«${FILTRE}\n\n${AVIS}»`, `${FILTRE} ${AVIS}`).here.quoted, 51);
  assert.equal(one(`« Oubli.\n\n${FILTRE}\n\n« Bonjour »`, FILTRE).here.quoted, 0);
});

test('les décomptes de guillemets faux annoncés dans la docstring', () => {
  const dogs = 'The dogs’ bowl must be washed every single day before the food is served.';
  for (const [text, other, quoted] of [
    [`'${FILTRE}'`, FILTRE, 0], [`" ${FILTRE} "`, FILTRE, 0], [`‘${dogs}’`, dogs, 2],
    [`« ${FILTRE}\n\n${AVIS}\n\n« ${HUGO} »`, `${FILTRE} ${AVIS} ${HUGO}`, 20],
    [`« Oubli. ${FILTRE}\n« Bonjour »`, FILTRE, 35],
  ]) assert.equal(one(text, other).here.quoted, quoted, text);
});

const clauses = (count, end) => `${Array.from({ length: count }, (_, i) => `Le prestataire s’engage à payer la facture numéro ${i} sous trente jours.`).join(' ')} ${end}`;

test('une phrase après soixante clauses qui commencent pareil', () => {
  const phrase = 'Le prestataire s’engage à former six agents avant juin.';
  for (const [count, partly] of [[40, []], [60, ['d1']]]) {
    const found = report(phrase, clauses(count, phrase));
    assert.deepEqual(found.passages.map((p) => [p.words, p.there.text]), [[10, phrase.slice(0, -1)]]);
    assert.deepEqual([found.partly_searched, found.reason], [partly, '']);
  }
});

test('la limite de places atteinte se lit dans la raison', () => {
  const phrase = 'Le prestataire s’engage à former six agents avant juin.';
  const changed = phrase.replace('à former', 'à bien former');
  assert.deepEqual(changes(changed, clauses(40, phrase)), [['bien', '']]);
  const found = report(changed, clauses(60, phrase), FILTRE);
  assert.deepEqual([found.passages, found.compared, found.partly_searched], [[], ['d1', 'd2'], ['d1']]);
  assert.equal(found.reason, 'no shared passage of min_words words, but not every place was tried');
  assert.equal(found.longest_left_out, 5);
});

test('une négation au bord du passage n’est pas dans changes', () => {
  let end = 'annuler la commande sans frais dans les dix jours qui suivent';
  let found = one(`Le client peut ${end}`, `Le client ne peut pas ${end}`);
  assert.deepEqual([found.here.text, found.changes], [end, []]);
  end = 'cancel the order free of charge within the next ten days';
  found = one(`You may ${end}`, `You may not ${end}`);
  assert.deepEqual([found.here.text, found.changes], [end, []]);
  const start = 'Après examen du dossier par la commission la demande du client';
  assert.deepEqual(one(`${start} est acceptée`, `${start} n’est pas acceptée`).changes, []);
});

test('rien trouvé n’est pas « pas regardé »', () => {
  assert.equal(report('', FILTRE).reason, 'the document has fewer words than min_words');
  assert.equal(report(FILTRE).reason, 'no other document was compared');
  const found = report(FILTRE, '', 'Merci pour votre commande.', COMPOST);
  assert.deepEqual([found.too_short, found.compared, found.reason], [['d1', 'd2'], ['d3'], 'no shared passage of min_words words']);
  assert.equal(report(FILTRE, 'Merci.').reason, 'no other document was compared');
});

test('production : limites de taille', () => {
  const huge = 'mot '.repeat(MAX_DOCUMENT_WORDS);
  assert.equal(MAX_DOCUMENT_WORDS, 100_000);
  assert.equal(report(`${huge}mot`, FILTRE).reason, 'the document has more than 100,000 words');
  const found = report(FILTRE, `${huge}mot`, FILTRE);
  assert.deepEqual([found.too_large, found.compared, found.passages.length], [['d1'], ['d2'], 1]);
  assert.equal(report(huge, huge).passages[0].words, MAX_DOCUMENT_WORDS);
});

test('production : grand volume et entrée hostile', () => {
  const started = Date.now();
  const table = Array.from({ length: 12_000 }, (_, i) => `le total du mois x${i} y${i} z${i} w${i}`).join(' ');
  assert.equal(report(table, table.replaceAll('x', 'a').replaceAll('y', 'b').replaceAll('z', 'c').replaceAll('w', 'd')).longest_left_out, 4);
  for (const piece of ['«', '" ', '‘’', '\n«', '\n« a « b » ', '\n"a', '-\n', 'a-  ', '\xad', '1.']) report(piece.repeat(100_000), `${piece}mot `.repeat(50_000));
  assert.ok(Date.now() - started < 100_000);
});

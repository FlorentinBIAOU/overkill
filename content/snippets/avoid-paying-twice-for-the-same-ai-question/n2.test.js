/**
 * Ces tests n'exécutent pas l'encodeur : un double rejoue les cosinus relevés le
 * 22 décembre 2026 avec le vrai modèle (sentence-transformers 6.0.1, révision
 * e8f8c211 des poids), sur vingt paires écrites pour la fiche. Le relevé donne
 * la commande.
 *
 * Ce qu'ils prouvent : ce que le cache fait de ces scores. Ce qu'ils ne prouvent
 * pas : les scores qu'un autre encodeur donnerait, ou vos propres questions.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { AnswerCache } from './n0.js';
import { EncodingFailed, MAX_CHARS, SimilarAnswerCache } from './n2.js';

const REWORDED = [
  ["Quels sont vos horaires d'ouverture ?", "Vous ouvrez à quelle heure ?", 0.8127],
  ["Quels sont vos horaires d'ouverture ?", "À quelle heure ouvrez-vous ?", 0.8164],
  ["Quels sont vos horaires d'ouverture ?", "quels sont vos horaires", 0.7418],
  ["Comment annuler ma commande ?", "Je voudrais annuler ma commande, comment faire ?", 0.9476],
  ["Comment réinitialiser mon mot de passe ?", "J'ai oublié mon mot de passe", 0.6988],
  ["Comment me faire rembourser ?", "Je veux récupérer mon argent", 0.7513],
  ["Où en est ma livraison ?", "Quand vais-je recevoir mon colis ?", 0.5154],
  ["Livrez-vous en Belgique ?", "Est-ce que vous expédiez en Belgique ?", 0.9773],
  ["How do I reset my password?", "I forgot my password", 0.7978],
  ["How do I cancel my order?", "I'd like to cancel an order I placed", 0.8959],
];
const DIFFERENT = [
  ["Comment activer la double authentification ?", "Comment désactiver la double authentification ?", 0.9406],
  ["Livrez-vous en Belgique ?", "Livrez-vous en Suisse ?", 0.6845],
  ["Puis-je annuler ma commande avant l'expédition ?", "Puis-je annuler ma commande après l'expédition ?", 0.9763],
  ["Ce médicament est-il autorisé pendant la grossesse ?", "Ce médicament est-il interdit pendant la grossesse ?", 0.9656],
  ["Puis-je me faire rembourser sous 14 jours ?", "Puis-je me faire rembourser sous 30 jours ?", 0.8867],
  ["Combien coûte l'abonnement mensuel ?", "Combien coûte l'abonnement annuel ?", 0.9650],
  ["Le magasin est-il ouvert le samedi ?", "Le magasin est-il ouvert le dimanche ?", 0.9271],
  ["Convertis 10 euros en dollars", "Convertis 100 euros en dollars", 0.8701],
  ["How do I enable two-factor authentication?", "How do I disable two-factor authentication?", 0.9018],
  ["Do you ship to Belgium?", "Do you ship to Switzerland?", 0.7299],
];
const HIT = 'a stored question scored at or above the threshold';
const MISS = 'no stored question reached the threshold';
const LONG = 'question longer than MAX_CHARS, neither compared nor stored';
const say = (answer) => async () => answer;

/** Rend deux vecteurs dont le cosinus est celui relevé pour la paire. */
const replay = ([first, second, cosine]) => {
  const table = { [first]: [1, 0], [second]: [cosine, Math.sqrt(1 - cosine * cosine)] };
  return { encode: async (texts) => texts.map((text) => table[text]) };
};

async function secondAnswer(pair, threshold = 0.9) {
  const c = new SimilarAnswerCache(3600, threshold, { encoder: replay(pair), clock: () => 0 });
  await c.ask('u1', { model: 'm' }, pair[0], say('réponse à la première'));
  return c.ask('u1', { model: 'm' }, pair[1], say('réponse à la seconde'));
}

async function served(pairs, threshold) {
  const results = await Promise.all(pairs.map((pair) => secondAnswer(pair, threshold)));
  return results.filter((r) => !r.paid).length;
}

test('point de rupture : la réponse de la question contraire est servie', async () => {
  assert.deepEqual(await secondAnswer(DIFFERENT[2]), {
    answer: 'réponse à la première', paid: false, source: HIT, matched: DIFFERENT[2][0], score: 0.976,
  });
});

test('point de rupture : témoin, une vraie reformulation est manquée', async () => {
  assert.deepEqual(await secondAnswer(REWORDED[0]), {
    answer: 'réponse à la seconde', paid: true, source: MISS, matched: null, score: 0.813,
  });
});

test('verdict : au seuil de 0,9, plus d’erreurs que de reformulations', async () => {
  assert.deepEqual([await served(REWORDED, 0.9), await served(DIFFERENT, 0.9)], [2, 6]);
});

test('verdict : aucun seuil ne sépare les vingt paires', async () => {
  assert.deepEqual([await served(REWORDED, 0.977), await served(DIFFERENT, 0.977)], [1, 0]);
  assert.deepEqual([await served(REWORDED, 0.976), await served(DIFFERENT, 0.976)], [1, 1]);
  assert.deepEqual([await served(REWORDED, 0.8), await served(DIFFERENT, 0.8)], [5, 8]);
});

test('comparaison : N0 ne sert aucune des vingt secondes questions', async () => {
  for (const [first, second] of [...REWORDED, ...DIFFERENT]) {
    const c = new AnswerCache(':memory:', 3600);
    await c.ask('u1', first, say('réponse à la première'));
    assert.equal((await c.ask('u1', second, say('réponse à la seconde'))).answer, 'réponse à la seconde');
  }
});

function trigrams(text) {
  const padded = ` ${text.toLowerCase()} `;
  const counts = new Map();
  for (let i = 0; i < padded.length - 2; i += 1) {
    const gram = padded.slice(i, i + 3);
    counts.set(gram, (counts.get(gram) ?? 0) + 1);
  }
  return counts;
}

function byLetters(first, second) {
  const [a, b] = [trigrams(first), trigrams(second)];
  const size = (m) => [...m.values()].reduce((sum, v) => sum + v * v, 0);
  return [...a].reduce((sum, [gram, n]) => sum + n * (b.get(gram) ?? 0), 0) / Math.sqrt(size(a) * size(b));
}

test('N1 : les lettres rapprochent davantage les questions différentes', () => {
  const best = Math.max(...REWORDED.map(([a, b]) => byLetters(a, b)));
  assert.equal(best.toFixed(3), '0.788');
  assert.equal(DIFFERENT.filter(([a, b]) => byLetters(a, b) > best).length, 7);
});

test('une portée commune montre les mots d’une personne à une autre', async () => {
  const [before, after] = DIFFERENT[2];
  const c = new SimilarAnswerCache(3600, 0.9, { encoder: replay(DIFFERENT[2]) });
  await c.ask('public', {}, before, say('A'));
  assert.equal((await c.ask('public', {}, after, say('B'))).matched, before);
});

test('deux utilisateurs et deux contextes ne se mélangent pas', async () => {
  const c = new SimilarAnswerCache(3600, 0.9, { encoder: replay(['Quel est mon solde ?', 'autre', 0.5]) });
  const ask = async (scope, context, answer) => (await c.ask(scope, context, 'Quel est mon solde ?', say(answer))).answer;
  assert.equal(await ask('awa', { model: 'm' }, 'A'), 'A');
  assert.equal(await ask('paul', { model: 'm' }, 'B'), 'B');
  assert.equal(await ask('awa', { model: 'n' }, 'C'), 'C');
  assert.equal(await ask('awa', { model: 'm' }, 'D'), 'A');
});

test('une portée absente est refusée', async () => {
  const c = new SimilarAnswerCache(3600, 0.9, { encoder: replay(['a', 'b', 0.5]) });
  for (const scope of [undefined, null, '', '  ', 42]) await assert.rejects(c.ask(scope, {}, 'a', say('x')), TypeError);
});

test('un contexte que JSON perdrait lève avant tout appel', async () => {
  const c = new SimilarAnswerCache(3600, 0.9, { encoder: replay(['a', 'b', 0.5]) });
  for (const lost of [new Blob(['chat']), new Map([['client', 'Awa']]), new Set(['A']), NaN, () => 'A', Promise.resolve('A')]) {
    await assert.rejects(c.ask('u1', { doc: lost }, 'a', () => assert.fail('appelé')), /cannot be written as JSON/);
  }
});

test('la question la plus proche gagne', async () => {
  const table = { a: [1, 0], b: [0.95, 0.3122], c: [1, 0.05] };
  const c = new SimilarAnswerCache(3600, 0.99, { encoder: { encode: async ([text]) => [table[text]] } });
  await c.ask('u1', {}, 'b', say('b'));
  await c.ask('u1', {}, 'a', say('a'));
  assert.equal((await c.ask('u1', {}, 'c', say('x'))).matched, 'a');
});

test('le délai et les réponses vides', async () => {
  const clock = { now: 0 };
  const c = new SimilarAnswerCache(100, 0.9, { encoder: replay(['a', 'b', 0.5]), clock: () => clock.now });
  assert.equal((await c.ask('u1', {}, 'a', say(''))).paid, true);
  assert.equal((await c.ask('u1', {}, 'a', say('A'))).paid, true);
  clock.now = 99;
  assert.equal((await c.ask('u1', {}, 'a', say('B'))).answer, 'A');
  clock.now = 100;
  assert.equal((await c.ask('u1', {}, 'a', say('B'))).answer, 'B');
});

const constant = (vector) => ({ encode: async () => [vector] });

test('production : une question trop longue n’est ni comparée ni rangée', async () => {
  const c = new SimilarAnswerCache(3600, 0.9, { encoder: constant([1, 0]) });
  assert.equal((await c.ask('u1', {}, 'x'.repeat(MAX_CHARS), say('A'))).paid, true);
  assert.equal((await c.ask('u1', {}, 'x'.repeat(MAX_CHARS), say('B'))).paid, false);
  for (let i = 0; i < 2; i += 1) {
    assert.deepEqual(await c.ask('u1', {}, 'x'.repeat(MAX_CHARS + 1), say('C')), { answer: 'C', paid: true, source: LONG, matched: null, score: 0 });
  }
});

test('production : un vecteur inutilisable lève avant l’appel', async () => {
  for (const vector of [[], [0, 0], [NaN, 1], [Infinity, 1]]) {
    let called = 0;
    const c = new SimilarAnswerCache(3600, 0.9, { encoder: constant(vector) });
    await assert.rejects(c.ask('u1', {}, 'a', async () => { called += 1; return 'x'; }), EncodingFailed);
    assert.equal(called, 0);
  }
});

test('production : un encodeur en panne lève une erreur nommée', async () => {
  const encoder = { encode: async () => { throw new Error('out of memory'); } };
  await assert.rejects(new SimilarAnswerCache(3600, 0.9, { encoder }).ask('u1', {}, 'a', say('x')), EncodingFailed);
});

test('production : question vide, encodages et réglages hors limites', async () => {
  for (const question of ['', 'é'.normalize('NFD'), String.fromCharCode(0x200b), '🙂']) {
    assert.equal((await new SimilarAnswerCache(3600, 0.9, { encoder: constant([1]) }).ask('u1', {}, question, say('x'))).paid, true);
  }
  for (const [ttl, threshold] of [[0, 0.9], [10, 0], [10, 1.01], [10, undefined]]) {
    assert.throws(() => new SimilarAnswerCache(ttl, threshold), RangeError);
  }
});

test('production : grand volume', async () => {
  const encoder = { encode: async ([text]) => [[Math.cos(Number(text)), Math.sin(Number(text))]] };
  const c = new SimilarAnswerCache(3600, 1, { encoder });
  const start = performance.now();
  for (let i = 0; i < 1000; i += 1) await c.ask('u1', {}, String(i), say('ok'));
  assert.ok(performance.now() - start < 30_000);
});

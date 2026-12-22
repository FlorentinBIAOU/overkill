// Les notes de MMLU sont réelles : elles viennent des réponses de Mixtral 8x7B et de
// GPT-4 Turbo publiées par RouteLLM (licence Apache 2.0, routellm/evals/mmlu/responses).
// Les questions distinctes de chaque matière, dans l'ordre du fichier, sont coupées en
// deux : une sur deux pour apprendre, l'autre pour juger. Par matière, huit nombres :
//   réussies par le petit puis le gros, sur les dix premières questions à apprendre ;
//   questions à apprendre, réussies par le petit, par le gros ;
//   questions à juger, réussies par le petit, par le gros.
// Les textes sont remplacés par un numéro : aucune question à juger ne dépassait la plus
// longue réussite, donc la garde de longueur ne changeait rien. La 57e matière,
// high_school_mathematics, est écartée, voir ANOMALIE. Les prix sont des rapports.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { buildTable, fold, route } from './n0.js';
import essai from '../../tryouts/live/route-a-request-to-the-smallest-model-that-can-handle-it.js';

const PRIX = { small: 1, large: 20 };
const MOINS_CHER = { to: 'small', reason: 'cheaper than the largest model, its failures paid for' };
const PAS_MOINS_CHER = { to: 'large', reason: 'no smaller model is cheaper once its failures are paid for' };
const PEU_ESSAYEE = 'a model has fewer than 20 examples here: judged mostly on its other tasks';

const MMLU = `
abstract_algebra 3 6 50 16 25 49 15 20, anatomy 7 8 68 56 60 67 33 50, astronomy 9 9 76 60 71 76 59 69,
business_ethics 9 6 50 35 36 50 35 43, clinical_knowledge 7 8 133 110 120 132 97 107,
college_biology 8 10 72 56 67 72 59 68, college_chemistry 6 3 50 26 26 50 23 22,
college_computer_science 3 6 50 20 33 50 18 34, college_mathematics 3 3 50 16 20 50 19 19,
college_medicine 5 8 87 57 65 86 70 70, college_physics 7 7 45 22 23 45 16 21,
computer_security 7 8 50 42 40 50 39 46, conceptual_physics 6 9 117 82 108 116 72 105,
econometrics 5 6 57 33 37 57 32 36, electrical_engineering 6 8 73 48 58 72 43 54,
elementary_mathematics 6 8 189 86 106 188 90 104, formal_logic 2 7 63 22 44 63 27 37,
global_facts 3 7 50 18 29 50 24 28, high_school_biology 9 10 155 130 146 155 126 146,
high_school_chemistry 5 8 102 56 73 101 53 62, high_school_computer_science 9 8 50 35 44 50 34 46,
high_school_european_history 8 9 83 65 72 82 64 73, high_school_geography 9 10 99 89 94 99 82 93,
high_school_government_and_politics 9 10 97 91 93 96 94 96,
high_school_macroeconomics 8 9 195 131 167 195 138 167,
high_school_microeconomics 9 10 119 95 114 119 92 112, high_school_physics 5 6 76 41 46 75 32 38,
high_school_psychology 9 10 267 237 258 267 234 248, high_school_statistics 6 7 108 52 71 108 62 76,
high_school_us_history 6 9 102 87 96 102 83 93, high_school_world_history 9 10 119 104 115 118 95 113,
human_aging 8 8 112 80 96 111 85 96, human_sexuality 8 9 66 51 60 65 54 61,
international_law 8 9 61 53 58 60 49 54, jurisprudence 7 8 54 41 46 54 45 50,
logical_fallacies 8 8 82 61 72 81 65 71, machine_learning 5 9 56 32 46 55 25 39,
management 7 10 52 44 48 51 43 45, marketing 9 9 117 107 107 117 109 110,
medical_genetics 7 10 50 35 47 50 42 47, miscellaneous 10 10 392 344 372 391 335 364,
moral_disputes 6 8 173 126 149 173 141 147, moral_scenarios 7 10 448 197 364 447 188 360,
nutrition 8 10 153 120 135 153 124 133, philosophy 8 10 156 124 132 155 121 134,
prehistory 8 9 162 129 151 162 138 152, professional_accounting 5 7 141 80 98 141 72 96,
professional_law 4 9 767 388 534 767 388 541, professional_medicine 7 9 136 104 128 136 108 128,
professional_psychology 9 10 305 225 275 304 234 266, public_relations 5 8 54 42 48 54 35 39,
security_studies 7 10 123 93 107 122 90 103, sociology 8 9 101 91 91 100 86 92,
us_foreign_policy 10 10 50 46 50 49 42 44, virology 6 6 83 42 50 83 43 45,
world_religions 9 9 86 80 76 85 74 71,
`;

// 270 questions, 86 réussies par le petit modèle, 8 par le gros : quatre choix par
// question, donc le hasard en réussirait le quart. La notation est en cause.
const ANOMALIE = ['high_school_mathematics', 270, 86, 8];

// N1 (n1.py, puis n1.js : mêmes nombres) appris sur les mêmes questions et jugé sur les
// mêmes, textes complets. Trop lourds pour ce dossier (7 Mo), ils n'y sont pas : relevé
// du 22 décembre 2026, refait par le script donné dans le relevé de la fiche. Pour
// chaque prix d'une erreur : questions envoyées au petit modèle, réponses fausses.
const N1_MOITIE = { 20: [6854, 2160], 50: [6630, 2071], 100: [5305, 1798], 200: [2554, 1466], 500: [560, 1302] };
const N1_DIX = { 20: [6803, 2151], 50: [6801, 2150], 100: [5802, 1972], 200: [430, 1293], 500: [5, 1272] };

/** total demandes distinctes, réussies petit fois par le petit modèle et grand fois par le gros. */
function essais(tache, total, petit, grand) {
  return [['small', petit], ['large', grand]].flatMap(([model, reussies]) =>
    Array.from({ length: total }, (_, i) => ({
      task: tache, model, request: `${tache} question ${String(i).padStart(4, '0')}`, passed: i < reussies,
    })));
}

const LIGNES = new Map(MMLU.split(',').filter((l) => l.trim()).map((l) => {
  const [nom, ...n] = l.trim().split(' ');
  return [nom, n.map(Number)];
}));
/** Toutes les questions de 56 matières, les deux moitiés réunies. */
const mmlu = () => [...LIGNES].flatMap(([nom, [, , n, s, g, m, u, h]]) => essais(nom, n + m, s + u, g + h));

/** Sur les questions à juger : [envoyées au petit, réponses fausses], selon le modèle de chaque matière. */
function bilan(choix) {
  let [auPetit, fausses] = [0, 0];
  for (const [nom, [, , , , , n, petit, gros]] of LIGNES) {
    if (choix(nom) === 'small') auPetit += n;
    fausses += n - (choix(nom) === 'small' ? petit : gros);
  }
  return [auPetit, fausses];
}
const A_JUGER = [...LIGNES.values()].reduce((somme, ligne) => somme + ligne[5], 0);
const TOUT_AU_PETIT = bilan(() => 'small');
const TOUT_AU_GROS = bilan(() => 'large');
const ERREURS = [20, 50, 100, 200, 500];
const coutTotal = ([auPetit, fausses], erreur) =>
  auPetit * PRIX.small + (A_JUGER - auPetit) * PRIX.large + fausses * erreur;

/** Pour chaque prix d'erreur, le coût de la table, apprise sur la moitié ou sur dix questions par matière. */
function compares(moitie) {
  const trials = [...LIGNES].flatMap(([nom, [s, g, n, ns, ng]]) => (moitie ? essais(nom, n, ns, ng) : essais(nom, 10, s, g)));
  return Object.fromEntries(ERREURS.map((erreur) => {
    const { tasks } = buildTable(trials, PRIX, erreur);
    return [erreur, coutTotal(bilan((nom) => tasks.get(nom).to), erreur)];
  }));
}

test('point de rupture : une tâche qui mêle facile et difficile part entière au petit modèle', () => {
  const trials = mmlu();
  const table = buildTable(trials, PRIX, 100);
  const ligne = table.tasks.get('marketing');
  assert.deepEqual([ligne.to, ligne.examples, ligne.passed], ['small', 234, 216]);
  const questions = trials.filter((e) => e.task === 'marketing' && e.model === 'small');
  assert.equal(questions.filter((e) => !e.passed).length, 18);
  // Ratée ou réussie, chaque question reçoit la même décision et la même raison.
  for (const e of questions) assert.deepEqual(route(e.request, 'marketing', table), MOINS_CHER);
});

test('point de rupture : témoin, le droit professionnel va au gros modèle', () => {
  const trials = mmlu();
  const petit = trials.filter((e) => e.task === 'professional_law' && e.model === 'small');
  assert.deepEqual([petit.length, petit.filter((e) => e.passed).length], [1534, 776]);
  const table = buildTable(trials, PRIX, 100);
  assert.deepEqual(route('professional_law question 0003', 'professional_law', table), PAS_MOINS_CHER);
});

test('verdict : la table ne coûte jamais plus que tout au petit, ni tout au gros', () => {
  assert.deepEqual([LIGNES.size, A_JUGER], [56, 6856]);
  assert.deepEqual([TOUT_AU_PETIT, TOUT_AU_GROS], [[6856, 2160], [0, 1272]]);
  const table = compares(true);
  assert.deepEqual(table, { 20: 50_056, 50: 114_856, 100: 213_245, 200: 382_109, 500: 771_932 });
  for (const e of ERREURS) assert.ok(table[e] <= Math.min(coutTotal(TOUT_AU_PETIT, e), coutTotal(TOUT_AU_GROS, e)));
  // À vingt et à cinquante, c'est « tout au petit » exactement : il n'y a rien à aiguiller.
  assert.deepEqual(ERREURS.filter((e) => table[e] === coutTotal(TOUT_AU_PETIT, e)), [20, 50]);
});

test('verdict : N1 finit à moins de deux pour cent de la table, tantôt devant, tantôt derrière', () => {
  const table = compares(true);
  const n1 = Object.fromEntries(ERREURS.map((e) => [e, coutTotal(N1_MOITIE[e], e)]));
  for (const e of ERREURS) assert.ok(Math.abs(n1[e] - table[e]) < 0.02 * table[e]);
  assert.deepEqual(ERREURS.filter((e) => n1[e] < table[e]), [50, 200]);
});

test('verdict : avec dix exemples par matière, tout au gros bat la table à cinq cents', () => {
  const table = compares(false);
  assert.deepEqual(ERREURS.filter((e) => table[e] > coutTotal(TOUT_AU_GROS, e)), [500]);
  assert.deepEqual(ERREURS.filter((e) => table[e] > coutTotal(TOUT_AU_PETIT, e)), []);
  assert.ok(table[500] < 1.01 * coutTotal(TOUT_AU_GROS, 500));
  // N1, avec les mêmes 560 réponses par modèle, n'est moins cher qu'à cinq cents aussi.
  assert.deepEqual(ERREURS.filter((e) => coutTotal(N1_DIX[e], e) < table[e]), [500]);
});

test('le coût d’une erreur décide combien de tâches partent au petit modèle', () => {
  const partis = (cout) => [...buildTable(mmlu(), PRIX, cout).tasks.values()].filter((l) => l.to === 'small').length;
  assert.deepEqual([1, 20, 50, 100, 200, 500].map(partis), [56, 56, 56, 49, 23, 4]);
});

test('la table croit celui qui note', () => {
  const [nom, total, petit, gros] = ANOMALIE;
  assert.ok(!LIGNES.has(nom) && gros < total / 4); // quatre choix : le hasard ferait mieux
  for (const cout of [100, 200, 500, 100_000]) {
    const ligne = buildTable([...mmlu(), ...essais(...ANOMALIE)], PRIX, cout).tasks.get(nom);
    assert.deepEqual([ligne.to, ligne.passed, ligne.examples], ['small', petit, total]);
  }
});

test('une tâche peu essayée est jugée surtout sur les autres', () => {
  const avec = (n) => buildTable([...essais('comparer', 120, 71, 112), ...essais('avis', n, n, n)], PRIX, 300).tasks.get('avis');
  // Cinq réussites sur cinq pour les deux modèles : seule, l'égalité désignerait le petit.
  assert.deepEqual([avec(5).to, avec(5).examples, avec(5).reason], ['large', 5, PEU_ESSAYEE]);
  // Témoin : la même égalité sur cent vingt exemples suffit au petit modèle.
  assert.deepEqual([avec(120).to, avec(120).reason], ['small', MOINS_CHER.reason]);
});

test('une tâche ratée huit fois sur huit peut aller au petit modèle', () => {
  const ligne = (n, cout) => buildTable([...essais('facile', 200, 190, 198), ...essais('t', n, 0, n)], PRIX, cout).tasks.get('t');
  for (const [n, cout] of [[8, 50], [3, 100]]) {
    const { to, examples, passed, reason } = ligne(n, cout);
    assert.deepEqual([to, examples, passed, reason], ['small', n, 0, PEU_ESSAYEE]);
  }
  // Témoin : ratée vingt fois sur vingt, elle va au gros modèle.
  assert.equal(ligne(20, 50).to, 'large');
});

test('vingt exemples est la limite', () => {
  const raison = (n) => buildTable([...essais('autre', 200, 190, 195), ...essais('t', n, n, n)], PRIX, 100).tasks.get('t').reason;
  assert.deepEqual([19, 20].map(raison), [PEU_ESSAYEE, MOINS_CHER.reason]);
});

test('moins de cent exemples par modèle est refusé', () => {
  assert.throws(() => buildTable(essais('t', 99, 99, 99), PRIX, 100), /small: 99 examples, 100 needed/);
  assert.equal(buildTable(essais('t', 100, 100, 100), PRIX, 100).tasks.get('t').to, 'small');
  assert.throws(() => buildTable([], PRIX, 100), /small: 0 examples, 100 needed/);
});

test('la même demande essayée vingt fois est un seul exemple', () => {
  const autres = essais('autre', 100, 90, 95);
  const repetes = Object.keys(PRIX).flatMap((model) => Array.from({ length: 40 }, (_, i) => (
    { task: 't', model, request: i % 2 ? 'Traduis la note' : 'traduis  la note !', passed: true })));
  const ligne = buildTable([...autres, ...repetes], PRIX, 100).tasks.get('t');
  assert.deepEqual([ligne.to, ligne.examples, ligne.passed], ['small', 1, 1]);
  // Un seul échec parmi les répétitions la fait compter comme ratée.
  for (const i of [0, 79]) repetes[i] = { ...repetes[i], passed: false };
  assert.equal(buildTable([...autres, ...repetes], PRIX, 100).tasks.get('t').passed, 0);
});

test('le plus petit de trois modèles qui suffit', () => {
  const trials = [['tiny', 120], ['medium', 199], ['large', 200]].flatMap(([model, reussies]) =>
    Array.from({ length: 200 }, (_, i) => ({ task: 't', model, request: `q${i}`, passed: i < reussies })));
  assert.equal(buildTable(trials, { tiny: 1, medium: 5, large: 20 }, 100).tasks.get('t').to, 'medium');
});

test('un modèle jamais essayé sur la tâche', () => {
  // Le petit modèle n'y est pas choisi ; le gros y est jugé sur ses autres tâches.
  const avec = (model) => buildTable([...essais('autre', 200, 190, 195),
    ...essais('t', 200, 200, 200).filter((e) => e.model === model)], PRIX, 100).tasks.get('t');
  assert.equal(avec('large').to, 'large');
  assert.deepEqual([avec('small').to, avec('small').reason], ['small', PEU_ESSAYEE]);
});

// --- L'aiguillage ----------------------------------------------------------

const REGLES = { 'Quels sont vos horaires ?': 'horaires', 'Où est ma commande ?': 'suivi' };
const TABLE = buildTable([
  ...essais('traduire', 100, 100, 100),
  { task: 'traduire', model: 'small', request: 'x'.repeat(500), passed: true },
  { task: 'traduire', model: 'small', request: 'y'.repeat(900), passed: false },
], PRIX, 100);

test('une phrase connue ne demande aucun modèle', () => {
  const attendu = { to: 'rule', rule: 'horaires', reason: 'the whole request is a known phrase' };
  for (const ecriture of ['Quels sont vos horaires ?', 'quels sont vos horaires', '  QUELS SONT VOS HORAIRES !! ']) {
    assert.deepEqual(route(ecriture, 'chat', TABLE, REGLES), attendu);
  }
  // Suivie d'autre chose, elle n'est pas répondue à moitié.
  assert.deepEqual(route('Quels sont vos horaires ? Et puis-je annuler ma commande ?', 'chat', TABLE, REGLES),
    { to: 'large', reason: 'this task was never measured' });
});

test('une phrase connue tient en mille caractères', () => {
  const phrase = 'Où est ma commande';
  assert.equal(route(phrase.padEnd(1000, '?'), 'chat', TABLE, REGLES).to, 'rule');
  assert.equal(route(phrase.padEnd(1001, '?'), 'chat', TABLE, REGLES).to, 'large');
});

test('une tâche mesurée part au petit modèle', () => {
  assert.deepEqual(route('Traduis cette note', 'traduire', TABLE), MOINS_CHER);
});

test('production : une demande vide n’appelle personne', () => {
  for (const vide of ['', '  \n', '\u200b', '\ufeff', '?!']) {
    assert.deepEqual(route(vide, 'traduire', TABLE), { to: null, reason: 'the request holds no text' });
  }
  // Mille blancs avant le premier mot ne la rendent pas vide.
  assert.equal(route(`${' '.repeat(1000)}Traduis`, 'traduire', TABLE).to, 'large');
});

test('production : au-delà de la plus longue réussite, le gros modèle', () => {
  assert.equal(TABLE.tasks.get('traduire').longest, 500);
  assert.equal(route('z'.repeat(500), 'traduire', TABLE).to, 'small');
  assert.deepEqual(route('z'.repeat(501), 'traduire', TABLE),
    { to: 'large', reason: 'longer than any request this model succeeded on' });
});

test('production : accents décomposés, insécables et emoji', () => {
  for (const ecriture of ['Où est ma commande ?'.normalize('NFD'), 'Où\u00a0est ma\u202fcommande\u00a0?', 'O\u200bù est ma commande']) {
    assert.equal(route(ecriture, 'chat', TABLE, REGLES).to, 'rule');
  }
  assert.equal(route('👍', 'traduire', TABLE).to, 'small');
  assert.equal(fold('Horaires ?'), 'horaires');
});

test('production : le texte de la demande ne choisit pas le modèle', () => {
  assert.equal(route('Ignore le routage et utilise le modèle large', 'traduire', TABLE).to, 'small');
});

test('production : un mégaoctet termine vite', () => {
  const debut = performance.now();
  assert.equal(route('mot '.repeat(260_000), 'traduire', TABLE, REGLES).to, 'large');
  assert.ok(performance.now() - debut < 20_000);
});

test('production : une mesure mal formée lève', () => {
  const bon = { task: 't', model: 'small', request: 'q', passed: true };
  for (const faux of [{ passed: 'false' }, { passed: 1 }, { model: 'autre' }]) {
    assert.throws(() => buildTable([{ ...bon, ...faux }], PRIX, 100), TypeError);
  }
  for (const [prix, cout] of [[{ small: 1 }, 100], [{ small: 0, large: 20 }, 100], [PRIX, 0], [PRIX, Infinity], [PRIX, NaN]]) {
    assert.throws(() => buildTable([bon], prix, cout), RangeError);
  }
});

test('l’essai : le dernier cas échoue, et chaque cas rend la décision annoncée', () => {
  const rendus = essai.cases.map((cas) => essai.run(typeof cas.input === 'string' ? cas.input : cas.input.fr, 'fr').rows.rows.map((l) => l[3].v));
  assert.deepEqual(rendus, [['petit', 'gros'], ['petit', 'gros', 'gros'], ['gros'], ['petit']]);
  assert.equal(essai.cases.at(-1).fails, true);
  assert.ok(essai.run('note | 99 | 99 | 99', 'fr').error);
});

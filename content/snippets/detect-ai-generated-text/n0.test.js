import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findTraces, peopleAmongFlagged } from './n0.js';

const TRACE = 'the text carries wording or codes known from AI assistants';
const LIEN = 'a link carries the tag of an AI assistant, which says nothing about the writing';
const CITE = 'every trace found is inside a quotation';
const RIEN = 'no known trace, which says nothing about who wrote the text';
const VIDE = 'there is no text to read';

// Le texte, la famille de trace, ce qui est relevé. Les codes suivent les
// exemples de Wikipédia, les phrases celles de réponses d'assistants.
const TRACES = [
    ["En tant qu'IA, je n'ai pas de préférences ou d'opinions personnelles.", "self-reference", "En tant qu'IA, je n'ai"],
    ["En tant que modèle de langage développé par OpenAI, je ne peux pas vous aider.", "self-reference", "En tant que modèle de langage développé par OpenAI, je ne peux"],
    ["En tant qu’intelligence artificielle, je n’ai pas accès à vos données.", "self-reference", "En tant qu’intelligence artificielle, je n’ai"],
    ["En tant que modèle linguistique, je n'ai pas accès à Internet.", "self-reference", "En tant que modèle linguistique, je n'ai"],
    ["Je suis désolé, mais je suis un grand modèle de langage.", "self-reference", "je suis un grand modèle de langage"],
    ["Voici ce que je savais à ma dernière mise à jour de connaissances.", "self-reference", "ma dernière mise à jour de connaissances"],
    ["Désolé, mes connaissances ont été coupées en 2021.", "self-reference", "mes connaissances ont été coupées"],
    ["As an AI language model, I can't directly add content.", "self-reference", "As an AI language model, I"],
    ["As a large language model, I do not have opinions.", "self-reference", "As a large language model, I"],
    ["I’m an AI assistant and cannot sign this.", "self-reference", "I’m an AI assistant"],
    ["As of my last knowledge update in January 2022, nothing changed.", "self-reference", "As of my last knowledge update"],
    ["My knowledge cutoff prevents me from answering.", "self-reference", "My knowledge cutoff"],
    ["Les Sial sont un clan :contentReference[oaicite:20]{index=20}.", "markup", ":contentReference[oaicite:20]{index=20}"],
    ["Une hausse de 16,9 % [oai_citation:1‡en.wikipedia.org](x).", "markup", "[oai_citation:1"],
    ["The school opened in 1966. citeturn0search1", "markup", "citeturn0search1"],
    ["(2018).]({“attribution”:{“attributableIndex”:“3795-0”}})", "markup", "{“attribution”:{“attributableIndex"],
    ["The agency employs 100 people[cite: 19, 20, 21].", "markup", "[cite: 19, 20, 21]"],
    ["The album[span_2](start_span) came out in 1986.", "markup", "[span_2](start_span)"],
    ["Pakistan's scene <grok-card data-id=e8ff4f>", "markup", "<grok-card "],
    ["Safety and commerce【85†L261-269】.", "markup", "【85†L261-269】"],
    ["Its effects are still debated.[attached_file:1]", "markup", "[attached_file:1]"],
    [":::écriture{variante=\"document\" id=\"28471\"}", "markup", "écriture{variante=\""],
    ["https://example.com/luke-littler?utm_source=chatgpt.com", "link", "?utm_source=chatgpt.com"],
    ["https://example.com/a?p=1&utm_source=openai", "link", "&utm_source=openai"],
    ["https://example.com/a?referrer=grok.com", "link", "?referrer=grok.com"],
];

// Des phrases que des personnes écrivent tous les jours.
const ORDINAIRES = [
    "Bonjour, je vous remercie de votre retour et reste à votre disposition.",
    "Bien sûr ! Voici mon adresse, à très vite.",
    "Certainly! Here is the invoice you asked for.",
    "Ce module — le plus long — est essentiel ; de plus, il est important de le relire.",
    "Cordialement, [Votre nom]",
    "As an AI researcher, I work on speech.",
    "As an AI engineer in Lyon, I build tools.",
    "GPT-4, as an AI language model, has limits.",
    "En tant qu'assistant de direction, je ne peux pas signer.",
    "En tant qu'ingénieur IA, je ne peux pas valider ce plan.",
    "En tant qu'IA générative, ChatGPT rédige des textes.",
    "Un modèle de langage est un modèle statistique.",
    "Depuis ma dernière mise à jour en janvier, le téléphone redémarre.",
    "https://example.com/a?utm_source=newsletter",
    "https://example.com/a?utm_source=openai-blog",
    "Je me présente : traductrice, je apprends le français depuis deux ans.",
    "See the notes [1] and [2], and [web:site].",
];

const CITATIONS = [
    "Il a reçu « En tant que modèle de langage, je ne peux pas répondre » et l'a transmis.",
    "The article opens with “As an AI language model, I cannot” and nobody noticed.",
    "She read \"As an AI language model, I cannot\" aloud.",
    "The reviewer found ‘As an AI language model, I cannot’ in it.",
    "> As an AI language model, I cannot answer.",
    "Cherchez `contentReference[oaicite:2]` dans la page.",
];

const releve = (texte) => findTraces(texte).traces.map((t) => [t.kind, t.found]);

test('point de rupture : retirer la phrase suffit', () => {
  const propre = "Je n'ai pas de préférences ou d'opinions personnelles.";
  assert.deepEqual(findTraces(propre), { status: 'none', reason: RIEN, traces: [] });
});

test('point de rupture : témoin, la phrase complète est repérée', () => {
  const texte = "En tant qu'IA, je n'ai pas de préférences ou d'opinions personnelles.";
  assert.deepEqual(findTraces(texte), {
    status: 'trace',
    reason: TRACE,
    traces: [{ kind: 'self-reference', found: "En tant qu'IA, je n'ai", context: texte, quoted: false }],
  });
});

test('verdict : les taux publiés par OpenAI', () => {
  // 26 % reconnus, 9 % signalés à tort, un texte de machine sur dix : 76 %.
  assert.equal(Math.round(peopleAmongFlagged(0.1, 0.26, 0.09) * 100), 76);
});

test('les copies du TOEFL', () => {
  // 61,22 % de copies signalées à tort : même en repérant tout, 85 % d'alertes fausses.
  assert.equal(Math.round(peopleAmongFlagged(0.1, 1, 0.6122) * 100), 85);
});

test('part des alertes aux limites', () => {
  assert.equal(peopleAmongFlagged(0, 1, 0.5), 1);
  assert.equal(peopleAmongFlagged(1, 1, 0.5), 0);
  assert.equal(peopleAmongFlagged(0.5, 1, 0), 0);
  assert.equal(peopleAmongFlagged(0.5, 0, 0), null);
  assert.equal(peopleAmongFlagged(0.5, 0.2, 0.2), 0.5);
  for (const mauvais of [[26, 0.5, 0.5], [0.5, -0.1, 0.5], [0.5, 0.5, NaN]]) {
    assert.throws(() => peopleAmongFlagged(...mauvais), RangeError);
  }
});

test('chaque trace connue est relevée', () => {
  for (const [texte, famille, extrait] of TRACES) {
    assert.deepEqual(releve(texte), [[famille, extrait]]);
    const { status, reason } = findTraces(texte);
    assert.deepEqual([status, reason], famille === 'link' ? ['link', LIEN] : ['trace', TRACE]);
  }
});

test('une phrase ordinaire ne déclenche rien', () => {
  for (const texte of ORDINAIRES) assert.deepEqual(findTraces(texte), { status: 'none', reason: RIEN, traces: [] }, texte);
});

test('une citation est dite citation', () => {
  for (const texte of CITATIONS) {
    const { status, reason, traces } = findTraces(texte);
    assert.deepEqual([status, reason, traces.map((t) => t.quoted)], ['quoted', CITE, [true]], texte);
  }
});

test('limite : une citation sans marque passe pour une trace', () => {
  assert.equal(findTraces("Il répond qu'en tant qu'IA, je ne peux rien signer.").status, 'trace');
});

test('un lien dans un attribut HTML reste un lien', () => {
  assert.equal(findTraces('<a href="https://example.com/?utm_source=chatgpt.com">x</a>').status, 'link');
});

test('une trace hors citation l’emporte', () => {
  const texte = '« As an AI language model, I cannot »\nVoir :contentReference[oaicite:0]{index=0}';
  assert.equal(findTraces(texte).status, 'trace');
  assert.deepEqual(findTraces(texte).traces.map((t) => t.quoted), [false, true]);
});

test('production : entrée vide ou illisible', () => {
  for (const vide of ['', '  \n', null, undefined, 12]) {
    assert.deepEqual(findTraces(vide), { status: 'unread', reason: VIDE, traces: [] });
  }
});

test('production : encodage inattendu', () => {
  const texte = 'en tant que\xa0MODÈLE de lan\xadgage, je\u{202f}ne peux pas 👍'.normalize('NFD');
  assert.deepEqual(releve(`\u{feff}${texte}`), [['self-reference', 'en tant que MODÈLE de langage, je ne peux']]);
});

test('production : très grande entrée', () => {
  const debut = performance.now();
  assert.equal(findTraces('Une phrase banale, sans rien de particulier. '.repeat(40_000)).status, 'none');
  assert.equal(findTraces("en tant qu'IA ".repeat(60_000)).status, 'none');
  assert.equal(findTraces('turn' + '0'.repeat(500_000)).status, 'none');
  assert.equal(findTraces('[cite: 1] « '.repeat(20_000)).traces.length, 20_000);
  assert.ok(performance.now() - debut < 20_000);
});

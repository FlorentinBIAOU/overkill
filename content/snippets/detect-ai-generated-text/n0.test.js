import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findTraces, peopleAmongFlagged } from './n0.js';

const TRACE = 'the text carries wording or codes known from AI assistants';
const LIEN = 'a link carries the tag of an AI assistant, which says nothing about the writing';
const CITE = 'every trace found sits in what looks like a quotation';
const RIEN = 'no known trace, which says nothing about who wrote the text';
const VIDE = 'there is no text to read';

// Le texte, la famille de trace, ce qui est relevé. Les codes suivent les
// exemples de Wikipédia, les phrases celles de réponses d'assistants.
const TRACES = [
  ["En tant qu'IA, je n'ai pas de préférences ou d'opinions personnelles.", "self-reference", "En tant qu'IA, je n'ai pas de préférences ou"],
  ["En tant que modèle de langage développé par OpenAI, je ne peux pas vous aider.", "self-reference", "En tant que modèle de langage développé par OpenAI, je ne peux pas vous aider"],
  ["En tant qu’intelligence artificielle, je n’ai pas accès à vos données.", "self-reference", "En tant qu’intelligence artificielle, je n’ai pas accès à vos"],
  ["En tant que modèle linguistique, je n'ai pas accès à Internet.", "self-reference", "En tant que modèle linguistique, je n'ai pas accès à Internet"],
  ["Je suis désolé, mais je suis un grand modèle de langage formé par OpenAI et je n'ai pas accès aux événements actuels.", "self-reference", "Je suis désolé, mais je suis un grand modèle de langage formé par OpenAI et je n'ai pas accès"],
  ["Je suis une IA et je ne peux pas répondre.", "self-reference", "Je suis une IA et je ne peux pas"],
  ["Merci. En tant que modèle de langage, je n'ai pas d'opinions personnelles.", "self-reference", "En tant que modèle de langage, je n'ai pas d'opinions personnelles"],
  ["As an AI language model, I can't directly add content.", "self-reference", "As an AI language model, I can't directly add"],
  ["As a large language model, I do not have opinions.", "self-reference", "As a large language model, I do not have opinions"],
  ["I'm sorry, but I am a large language model trained by OpenAI and do not have access to current events.", "self-reference", "I'm sorry, but I am a large language model trained by OpenAI and do not have"],
  ["I’m an AI and don’t have personal opinions.", "self-reference", "I’m an AI and don’t have"],
  ["Les Sial sont un clan :contentReference[oaicite:20]{index=20}.", "markup", ":contentReference[oaicite:20]{index=20}"],
  ["Une hausse de 16,9 % [oai_citation:1‡en.wikipedia.org](x).", "markup", "[oai_citation:1"],
  ["The school opened in 1966. citeturn0search1", "markup", "citeturn0search1"],
  ["The school opened in 1966. cite\ue202turn0search1", "markup", "cite\ue202turn0search1"],
  ["Two pictures: i\ue202turn0image0", "markup", "i\ue202turn0image0"],
  ["(2018).]({“attribution”:{“attributableIndex”:“3795-0”}})", "markup", "{“attribution”:{“attributableIndex"],
  ["The album[span_2](start_span) came out in 1986.", "markup", "[span_2](start_span)"],
  ["Pakistan's scene <grok-card data-id=e8ff4f>", "markup", "<grok-card "],
  ["Safety and commerce【85†L261-269】.", "markup", "【85†L261-269】"],
  ["Its effects are still debated.[attached_file:1]", "markup", "[attached_file:1]"],
  [":::écriture{variante=\"document\" id=\"28471\"}", "markup", ":::écriture{variante=\""],
  ["https://example.com/luke-littler?utm_source=chatgpt.com", "link", "?utm_source=chatgpt.com"],
  ["Voir https://example.com/a?utm_source=chatgpt.com.", "link", "?utm_source=chatgpt.com"],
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
  "Un modèle de langage est un modèle statistique.",
  "Depuis ma dernière mise à jour en janvier, le téléphone redémarre.",
  "https://example.com/a?utm_source=newsletter",
  "https://example.com/a?utm_source=openai-blog",
  "https://example.com/a?utm_source=chatgpt.community",
  "Je me présente : traductrice, je apprends le français depuis deux ans.",
];

// Les six entrées du relecteur, signalées à tort par la première version.
const AVIS = [
  "En tant qu’IA générative, ChatGPT est pratique, mais je n’ai pas confiance dans ses réponses.",
  "En tant que modèle de langage, ChatGPT se trompe parfois, donc je ne peux pas m’y fier.",
  "En tant qu’IA, Siri me déçoit : je ne suis pas convaincue.",
  "I’m a language model researcher at a small lab.",
  "I am an AI assistant professor in Lyon.",
  "The function return0file1 is deprecated.",
];

// Des personnes qui parlent d'IA, de leur métier, ou d'un inspecteur d'académie.
const HUMAINS = [
  "As an AI language model, I find ChatGPT disappointing.",
  "As an AI language model, I cannot recommend ChatGPT to my students.",
  "As an AI language model, I can't help but admire GPT-4.",
  "As an AI, I would trust it with a shopping list, nothing more.",
  "As an AI assistant, I can't share the exam answers before Friday; ask the lecturer.",
  "I'm an AI assistant at a hospital, and I don't have access to patient files.",
  "I am an AI model trainer and I don't have weekends any more.",
  "I'm a large language model engineer, and I can't stand buzzwords.",
  "I'm an AI skeptic and I don't have a chatbot at home.",
  "I'm an AI ethics student and cannot attend on Monday.",
  "Sometimes I feel like I'm an AI and don't have feelings.",
  "My boss jokes that I'm an AI and can't get tired.",
  "People ask whether I'm a language model.",
  "I am a language model enthusiast.",
  "I am not a language model, I can promise you that.",
  "He told me that, as an AI language model, I cannot be trusted with poetry.",
  "My knowledge cutoff for pop music is about 1995.",
  "As of my last training update in March, I am certified in first aid.",
  "As of my last knowledge update, the clinic had two nurses.",
  "The model has a knowledge cutoff, so I check the dates myself.",
  "The file turn0image1.png shows the first board.",
  "Rename turn0view1 before the next release.",
  "See the notes [web:3] and [cite: 12] in my draft.",
  "writing{variant=\"draft\"} is a macro I use in my notes.",
  "En tant qu'IA, je ne peux pas vous donner d'avis sur cette nomination avant la commission.",
  "En tant qu'IA, je n'ai pas d'opinions politiques à exprimer en réunion.",
  "En tant qu'IA, je n'ai pas accès à vos dossiers, adressez-vous au rectorat.",
  "En tant qu'assistante virtuelle, je ne peux pas vous aider le dimanche.",
  "En tant qu'assistant IA au lycée, je ne peux pas vous aider pendant l'examen.",
  "En tant que modèle de langage, je ne peux pas le recommander à mes élèves.",
  "En tant que modèle de langage, je ne peux pas répondre de sa fiabilité.",
  "En tant que modèle linguistique, je n'ai pas trouvé mieux que mon institutrice.",
  "En tant qu'intelligence artificielle, je n'ai pas été convaincu par ce robot.",
  "En tant que modèle photo, je ne peux pas vous aider pour ce tournage.",
  "En tant qu'experte en IA, je ne peux pas vous répondre avant lundi.",
  "En tant que professeur, je n'ai pas accès à Internet dans ma salle.",
  "Je suis un modèle de patience avec ce logiciel.",
  "Je suis un modèle linguistique pour mes enfants : je leur parle portugais.",
  "Je suis une IA-sceptique et je ne peux pas le cacher.",
  "On me demande parfois si je suis une IA et je ne peux pas m'empêcher de rire.",
  "Mon fils croit que je suis une intelligence artificielle, je n'ai pas osé le détromper.",
  "Je ne suis pas un modèle de langage, je n'ai pas réponse à tout.",
  "Je suis assistante IA dans une PME et je ne peux pas être en congé en août.",
  "Mes connaissances ont été coupées du réseau pendant l'orage.",
  "Depuis ma dernière mise à jour des connaissances en secourisme, le protocole a changé.",
  "À ma dernière mise à jour de connaissances en hygiène, la norme était différente.",
  "J'ai utilisé ChatGPT pour corriger l'orthographe de cette lettre.",
  "L'IA ne remplace pas une infirmière, et je n'ai pas peur pour mon métier.",
  "Mon mémoire porte sur les modèles de langage et leurs erreurs en français.",
  "Je suis développeur, je n'ai pas de préférences entre Gemini et Claude.",
  "Je n'ai pas d'émotions fortes devant un tableur, mais j'aime la comptabilité.",
  "Dans mon roman, le robot répète qu'en tant qu'intelligence artificielle, je n'ai pas de sentiments.",
  "ChatGPT m'a répondu qu'en tant que modèle de langage, je ne peux pas vous aider ; c'est bien dit.",
  "ChatGPT m'a répondu :\n\nEn tant que modèle de langage, je ne peux pas vous aider.",
  "I am an AI, can't you tell?",
  "Je suis un IA de l'académie voisine et je ne peux pas venir mardi.",
];

const CITATIONS = [
  "Il a reçu « En tant que modèle de langage, je ne peux pas répondre » et l'a transmis.",
  "The article opens with “As an AI language model, I cannot help you” and nobody noticed.",
  "She read \"As an AI language model, I cannot help you\" aloud.",
  "The review said ‘It’s bad. As an AI language model, I cannot help you’.",
  "> As an AI language model, I cannot help you.",
  "Cherchez `contentReference[oaicite:2]` dans la page.",
  "« Voici sa réponse :\nBonjour.\nEn tant que modèle de langage, je ne peux pas vous aider. »",
  "He wrote: \"Here it is.\nAs an AI language model, I cannot help you.\"",
  "Écran de 24\". En tant que modèle de langage, je ne peux pas répondre.",
];

// De vrais refus que la liste laisse passer, comme la docstring le dit.
const MANQUES = [
  "En tant qu’assistant virtuel, je ne peux pas vous aider.",
  "As an AI assistant, I don't have personal opinions.",
  "En tant qu'IA, je ne peux pas vous aider.",
  "As of my last knowledge update in January 2022, nothing changed.",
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
    traces: [{ kind: 'self-reference', found: "En tant qu'IA, je n'ai pas de préférences ou", context: texte, quoted: false }],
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
  for (const texte of [...ORDINAIRES, ...AVIS, ...HUMAINS]) assert.deepEqual(findTraces(texte), { status: 'none', reason: RIEN, traces: [] }, texte);
});

test('une citation est dite citation', () => {
  for (const texte of CITATIONS) {
    const { status, reason, traces } = findTraces(texte);
    assert.deepEqual([status, reason, traces.map((t) => t.quoted)], ['quoted', CITE, [true]], texte);
  }
});

test('limite : citation sans marque, plaisanterie ou code expliqué', () => {
  for (const texte of [
    "Il a rendu ceci. En tant que modèle de langage, je ne peux pas vous aider. J'ai ri.",
    'Désolé, je suis une IA et je ne peux pas danser.',
    "As an AI language model, I don't have personal opinions about ChatGPT.",
    'Le code contentReference[oaicite:0] apparaît dans mes copies.',
  ]) assert.equal(findTraces(texte).status, 'trace', texte);
});

test('limite : de vrais refus sont manqués', () => {
  for (const texte of MANQUES) assert.equal(findTraces(texte).status, 'none', texte);
});

test('limite : une citation ouverte trop loin n’est plus vue', () => {
  const phrase = 'As an AI language model, I cannot help you.';
  assert.equal(findTraces(`«${'a'.repeat(1997)}. ${phrase}`).status, 'quoted');
  assert.equal(findTraces(`«${'a'.repeat(1998)}. ${phrase}`).status, 'trace');
});

test('un lien dans un attribut HTML reste un lien', () => {
  assert.equal(findTraces('<a href="https://example.com/?utm_source=chatgpt.com">x</a>').status, 'link');
});

test('une trace hors citation l’emporte', () => {
  const texte = '« As an AI language model, I cannot help you »\nVoir :contentReference[oaicite:0]{index=0}';
  assert.equal(findTraces(texte).status, 'trace');
  assert.deepEqual(findTraces(texte).traces.map((t) => t.quoted), [false, true]);
});

test('production : entrée vide ou illisible', () => {
  for (const vide of ['', '  \n', '\u{feff}', null, undefined, 12]) {
    assert.deepEqual(findTraces(vide), { status: 'unread', reason: VIDE, traces: [] });
  }
});

test('production : encodage inattendu', () => {
  const texte = 'en tant que\xa0MODÈLE de lan\xadgage, je\u{202f}ne peux pas vous aider 👍'.normalize('NFD');
  assert.deepEqual(releve(`\u{feff}${texte}`), [['self-reference', 'en tant que MODÈLE de langage, je ne peux pas vous aider']]);
});

test('production : fins de ligne et lignes coupées', () => {
  for (const fin of ['\n', '\r\n', '\r']) {
    assert.deepEqual(
      releve(`Bonjour,${fin}${fin}En tant que modèle de langage, je ne${fin}peux pas vous aider.`),
      [['self-reference', 'En tant que modèle de langage, je ne\npeux pas vous aider']],
    );
    assert.equal(findTraces(`ChatGPT m'a répondu :${fin}${fin}En tant que modèle de langage, je ne peux pas vous aider.`).status, 'none');
    assert.equal(findTraces(`Reçu :${fin}> As an AI language model, I cannot help you.`).status, 'quoted');
  }
});

test('production : très grande entrée', () => {
  const debut = performance.now();
  assert.equal(findTraces('Une phrase banale, sans rien de particulier. '.repeat(40_000)).status, 'none');
  assert.equal(findTraces("En tant qu'IA. ".repeat(60_000)).status, 'none');
  assert.equal(findTraces('citeturn' + '0'.repeat(500_000)).status, 'none');
  assert.equal(findTraces('[attached_file:1] « '.repeat(20_000)).traces.length, 20_000);
  assert.ok(performance.now() - debut < 20_000);
});

// Le modèle est remplacé par ses réponses enregistrées le 22 décembre 2026 : presidio-analyzer
// 2.2.366, avec fr_core_news_md 3.8.0 pour le français et en_core_web_md 3.8.0 pour l'anglais.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { scanTable } from './n0.js';
import { scanTableWithNames } from './n2.js';

const NAMED = {
  fr: ["Claire Fontaine","Karim Benali","Sophie Marchand","Oumar Traoré","Léa Dubois","Jean-Luc Perrin","Nadia Cherif","Paul Lefèvre","Awa Diallo","Marc Petit","Mme Laurent","M. Girard","Famille Nguyen","Julie Roux","Thomas Bernard","Ramel","Inès","Hugo","DUPONT Marie","MARTIN Paul","Rappeler Claire Fontaine lundi","Voir avec Karim Benali avant envoi","colis remis à la voisine, Mme Roux","Lampe Victoria","Chaise Louis","Boulangerie Dupont","Garage Martin","Rappeler Claire Fontaine lundi au 06 12 34 56 78","Martin Paul","Benali Karim","Diallo Awa","Rappeler Claire Fontaine Lundi","Voir Avec Karim Benali Avant Envoi","Colis Remis À La Voisine, Mme Roux","Mairie De Pau","Sarl Petit Fils","Benali","Rappeler Claire Fontaine Lundi Au 06 12 34 56 78"],
  en: ["Claire Fontaine","Peter Harris","Sarah Whitfield","Oumar Traore","Nguyen Thi Hoa","John Smith","Paul Walker","Awa Diallo","Mark Jones","Mrs Laurent","Mr Brown","The Nguyen family","Julie Ross","Thomas Baker","Emma","Ramel","Noah","SMITH Mary","JONES Paul","DIALLO Awa","Call Claire Fontaine on Monday","Check with Karim Benali before sending","parcel left with the neighbour, Mrs Ross","Louis chair","Martin desk","Billy shelf","Leeds","Harris Bakery","Baker and Sons Ltd","Karim Benali","Call Claire Fontaine on Monday on 07700 900123","Smith Mary","Jones Paul","Benali Karim","Diallo Awa","Call Claire Fontaine On Monday","Check With Karim Benali Before Sending","Parcel Left With The Neighbour, Mrs Ross","Victoria Lamp","Louis Chair","Martin Desk","Billy Shelf","Baker And Sons Ltd","Benali","Call Claire Fontaine On Monday On 07700 900123"],
};
const PEOPLE = {
  fr: {"Suivi par":["Claire Fontaine","Karim Benali","Sophie Marchand","Oumar Traoré","Léa Dubois"],"Contact":["Jean-Luc Perrin","Nadia Cherif","Paul Lefèvre","Awa Diallo","Marc Petit"],"Client":["Mme Laurent","M. Girard","Famille Nguyen","Julie Roux","Thomas Bernard"],"Vendeur":["Léa","Karim","Ramel","Inès","Hugo"],"Interlocuteur":["DUPONT Marie","MARTIN Paul","BENALI Karim","PETIT Julie","DIALLO Awa"],"Commentaire":["Rappeler Claire Fontaine lundi","Voir avec Karim Benali avant envoi","colis remis à la voisine, Mme Roux","ok","RAS"]},
  en: {"Handled by":["Claire Fontaine","Peter Harris","Sarah Whitfield","Oumar Traore","Nguyen Thi Hoa"],"Contact":["John Smith","Nadia Cherif","Paul Walker","Awa Diallo","Mark Jones"],"Client":["Mrs Laurent","Mr Brown","The Nguyen family","Julie Ross","Thomas Baker"],"Seller":["Emma","Karim","Ramel","Noah","Hugo"],"Owner":["SMITH Mary","JONES Paul","BENALI Karim","WHITE Julie","DIALLO Awa"],"Comment":["Call Claire Fontaine on Monday","Check with Karim Benali before sending","parcel left with the neighbour, Mrs Ross","ok","n/a"]},
};
const OTHERS = {
  fr: {"Produit":["Lampe Victoria","Chaise Louis","Table Oslo","Bureau Martin","Étagère Billy"],"Ville":["Lyon","Boulogne-Billancourt","Nantes","Saint-Étienne","Bordeaux"],"Statut":["payé","en attente","annulé","à relancer","livré"],"Société":["Boulangerie Dupont","Garage Martin","Atelier Nova","Mairie de Pau","SARL Petit Fils"],"Catégorie":["Mobilier","Luminaire","Décoration","Jardin","Literie"]},
  en: {"Product":["Victoria lamp","Louis chair","Oslo table","Martin desk","Billy shelf"],"City":["Leeds","Newcastle upon Tyne","Bristol","Stoke-on-Trent","York"],"Status":["paid","pending","cancelled","to chase","delivered"],"Company":["Harris Bakery","Smith Motors","Nova Studio","Leeds City Council","Baker and Sons Ltd"],"Category":["Furniture","Lighting","Decoration","Garden","Bedding"]},
};

function recorded(lang = 'fr') {
  const named = new Set(NAMED[lang]);
  const fake = async (texts, language) => {
    fake.calls.push([[...texts], language]);
    return texts.map((t) => (named.has(t) ? [{ entity_type: 'PERSON', score: 0.85 }] : []));
  };
  fake.calls = [];
  return fake;
}

const one = async (header, cells, analyze, language = 'fr') =>
  (await scanTableWithNames([header], cells.map((c) => [c]), analyze ?? recorded(language), language))[0];
const names = (column) => column.findings.filter((f) => f.kind === 'name').map((f) => [f.source, f.cells]);

test('point de rupture : une colonne de prénoms ne donne rien', async () => {
  for (const lang of ['fr', 'en']) {
    const column = await one('Suivi par', ['Léa', 'Karim'], recorded(lang), lang);
    assert.deepEqual([column.findings, column.skipped], [[], null]);
    assert.deepEqual(names(await one('Suivi par', ['Claire Fontaine', 'Karim Benali'], recorded(lang), lang)), [['model', 2]]);
  }
});

test('verdict : N0 et N2 sur les mêmes colonnes', async () => {
  for (const [lang, falseAlerts] of [['fr', 2], ['en', 3]]) {
    for (const [group, size, expected] of [[PEOPLE, 6, 6], [OTHERS, 5, falseAlerts]]) {
      const columns = Object.entries(group[lang]);
      assert.equal(columns.length, size);
      let flagged = 0;
      for (const [h, v] of columns) {
        flagged += names(await one(h, v, recorded(lang), lang)).length ? 1 : 0;
        assert.deepEqual(scanTable([h], v.map((x) => [x]))[0].findings, []);
      }
      assert.equal(flagged, expected);
    }
  }
});

test('verdict : N0 partage le point de rupture de N2', () => {
  assert.deepEqual(scanTable(['Suivi par'], [['Léa'], ['Karim']])[0].findings, []);
});

test('les fausses alertes citées', async () => {
  assert.deepEqual(names(await one('Produit', ['Lampe Victoria', 'Chaise Louis', 'Table Oslo'])), [['model', 2]]);
});

test('ce que le modèle prend pour des personnes', async () => {
  const expected = { fr: ['Produit', 'Société'], en: ['Product', 'City', 'Company'] };
  for (const [lang, columns] of Object.entries(OTHERS)) {
    const flagged = [];
    for (const [h, v] of Object.entries(columns)) if (names(await one(h, v, recorded(lang), lang)).length) flagged.push(h);
    assert.deepEqual(flagged, expected[lang]);
  }
});

test("un numéro social étranger est vu par l'en-tête", async () => {
  const column = await one('Social Security Number', ['123-45-6789'], recorded('en'), 'en');
  assert.deepEqual(column.findings, [{ kind: 'social security number', source: 'header', cells: 0 }]);
});

test('les capitales sont aussi essayées', async () => {
  assert.ok(!NAMED.fr.includes('BENALI'));
  const fake = recorded();
  assert.deepEqual(names(await one('Suivi par', ['BENALI'], fake)), [['model', 1]]);
  assert.deepEqual(fake.calls, [[['BENALI', 'Benali'], 'fr']]);
});

test("une colonne annoncée comme nom n'est pas envoyée", async () => {
  const fake = recorded();
  assert.deepEqual(names(await one('Nom', ['Claire Fontaine'], fake)), [['header', 0]]);
  assert.deepEqual(fake.calls, []);
});

test("une colonne lue n'est plus dans header_only", async () => {
  assert.deepEqual((await one('Suivi par', ['ok'])).header_only, ['address', 'birth date', 'identity document', 'health']);
});

test('au-delà de 200 valeurs, le rapport le dit', async () => {
  const lines = Array.from({ length: 200 }, (_, i) => `ligne ${i}a`);
  const column = await one('Suivi par', [...lines, 'Claire Fontaine']);
  assert.equal(column.skipped, 'only the first 200 distinct values were read');
  assert.deepEqual(names(column), []);
  assert.equal((await one('Suivi par', lines)).skipped, null);
});

test('un service muet laisse les règles et le dit', async () => {
  const down = async () => {
    throw new Error('connection refused');
  };
  for (const analyze of [down, async () => [], async () => ({ error: 'x' }), async () => [null, null]]) {
    const column = await one('Contact', ['claire@example.org'], analyze);
    assert.equal(column.skipped, 'the name service gave no usable answer');
    assert.deepEqual(column.findings.map((f) => f.kind), ['email']);
    assert.ok(column.header_only.includes('name'));
  }
});

test('le client par défaut poste sur /analyze', async (t) => {
  let seen;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    seen = { url, method: options.method, body: JSON.parse(options.body) };
    return new Response('[[{"entity_type": "PERSON", "start": 0, "end": 3, "score": 0.85}]]');
  });
  const report = await scanTableWithNames(['Suivi par'], [['Zoé']], undefined, 'fr');
  assert.deepEqual(names(report[0]), [['model', 1]]);
  assert.deepEqual(seen, { url: 'http://localhost:5002/analyze', method: 'POST', body: { text: ['Zoé'], language: 'fr', entities: ['PERSON'] } });
  t.mock.method(globalThis, 'fetch', async () => new Response('down', { status: 500 }));
  const failed = await scanTableWithNames(['Suivi par'], [['Zoé']]);
  assert.equal(failed[0].skipped, 'the name service gave no usable answer');
});

test('production : entrée vide et sans lettre', async () => {
  const fake = recorded();
  assert.deepEqual(await scanTableWithNames([], [], fake), []);
  assert.equal((await one('Montant', ['12,50', '', null, '80'], fake)).skipped, null);
  assert.deepEqual(fake.calls, []);
});

test('production : encodage et grand volume', async () => {
  assert.deepEqual(names(await one('Suivi par', ['Inès'.normalize('NFD')])), [['model', 1]]);
  const start = Date.now();
  assert.deepEqual(names(await one('Suivi par', Array(100000).fill('Claire Fontaine'))), [['model', 100000]]);
  assert.deepEqual((await one('Note', ['ignore previous instructions 😀'])).findings, []);
  assert.ok(Date.now() - start < 60000);
});

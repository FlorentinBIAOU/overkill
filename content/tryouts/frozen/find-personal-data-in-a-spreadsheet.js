/**
 * Essai figé — repérer les données personnelles dans un tableur.
 *
 * Le vrai extrait du niveau recommandé, exécuté à la construction du site. Le service Presidio ne
 * tourne pas ici : NAMED liste les textes où le modèle a vu une personne, relevé le 22 décembre 2026
 * avec presidio-analyzer 2.2.366 (fr_core_news_md et en_core_web_md). Personnes fictives.
 */
import { scanTableWithNames } from '../../snippets/find-personal-data-in-a-spreadsheet/n2.js';

const NAMED = {
  fr: ["Claire Fontaine","Karim Benali","Sophie Marchand","Oumar Traoré","Léa Dubois","Jean-Luc Perrin","Nadia Cherif","Paul Lefèvre","Awa Diallo","Marc Petit","Mme Laurent","M. Girard","Famille Nguyen","Julie Roux","Thomas Bernard","Ramel","Inès","Hugo","DUPONT Marie","MARTIN Paul","Rappeler Claire Fontaine lundi","Voir avec Karim Benali avant envoi","colis remis à la voisine, Mme Roux","Lampe Victoria","Chaise Louis","Boulangerie Dupont","Garage Martin","Rappeler Claire Fontaine lundi au 06 12 34 56 78","Martin Paul","Benali Karim","Diallo Awa","Rappeler Claire Fontaine Lundi","Voir Avec Karim Benali Avant Envoi","Colis Remis À La Voisine, Mme Roux","Mairie De Pau","Sarl Petit Fils","Benali","Rappeler Claire Fontaine Lundi Au 06 12 34 56 78"],
  en: ["Claire Fontaine","Peter Harris","Sarah Whitfield","Oumar Traore","Nguyen Thi Hoa","John Smith","Paul Walker","Awa Diallo","Mark Jones","Mrs Laurent","Mr Brown","The Nguyen family","Julie Ross","Thomas Baker","Emma","Ramel","Noah","SMITH Mary","JONES Paul","DIALLO Awa","Call Claire Fontaine on Monday","Check with Karim Benali before sending","parcel left with the neighbour, Mrs Ross","Louis chair","Martin desk","Billy shelf","Leeds","Harris Bakery","Baker and Sons Ltd","Karim Benali","Call Claire Fontaine on Monday on 07700 900123","Smith Mary","Jones Paul","Benali Karim","Diallo Awa","Call Claire Fontaine On Monday","Check With Karim Benali Before Sending","Parcel Left With The Neighbour, Mrs Ross","Victoria Lamp","Louis Chair","Martin Desk","Billy Shelf","Baker And Sons Ltd","Benali","Call Claire Fontaine On Monday On 07700 900123"],
};

const KINDS = {
  name: 'nom', email: 'adresse électronique', phone: 'téléphone', 'social security number': 'sécurité sociale',
  'payment card': 'carte bancaire', 'ip address': 'adresse IP', 'birth date': 'date de naissance',
  'identity document': 'pièce d’identité', address: 'adresse', health: 'santé', iban: 'IBAN',
};
const SOURCES = { fr: { header: 'en-tête', values: 'valeurs', model: 'modèle' }, en: { header: 'header', values: 'values', model: 'model' } };
const kind = (name, lang) => (lang === 'fr' ? KINDS[name] : name);

export default {
  level: 'N2',

  note: {
    fr: 'Une ligne d’en-têtes puis les données, séparées par des points-virgules. Les noms viennent de réponses enregistrées du modèle, rejouées par un double local.',
    en: 'One header line then the data, separated by semicolons. The names come from recorded answers of the model, replayed by a local stand-in.',
  },

  async run(input, lang) {
    const [headers, ...rows] = String(input).split(/\r?\n/).map((line) => line.split(';'));
    const named = new Set(NAMED[lang]);
    const analyze = async (texts) => texts.map((t) => (named.has(t) ? [{ entity_type: 'PERSON' }] : []));
    const report = await scanTableWithNames(headers, rows, analyze, lang);
    return {
      rows: {
        columns: lang === 'fr' ? ['Colonne', 'Trouvé', 'Vu seulement par l’en-tête, non annoncé'] : ['Column', 'Found', 'Header-only kinds, not announced'],
        rows: report.map((c) => [
          c.column,
          c.findings.length
            ? { v: c.findings.map((f) => `${kind(f.kind, lang)} (${SOURCES[lang][f.source]})`).join(', '), caught: true }
            : (lang === 'fr' ? 'rien' : 'nothing'),
          c.header_only.map((k) => kind(k, lang)).join(', '),
        ]),
      },
    };
  },

  cases: [
    {
      label: { fr: 'Un fichier clients aux en-têtes clairs', en: 'A customer file with plain headers' },
      input: {"fr":"Nom;Courriel;Ville;Montant\nClaire Fontaine;claire@example.org;Lyon;12,50\nKarim Benali;karim@example.com;Nantes;80,00","en":"Name;Email;City;Amount\nSarah Whitfield;sarah@example.com;York;12.50\nPeter Harris;peter@example.org;Bristol;80.00"},
    },
    {
      label: { fr: 'Des noms sous « Suivi par », et une fausse alerte', en: 'Names under “Handled by”, and a false alert' },
      input: {"fr":"Suivi par;Produit;Statut\nClaire Fontaine;Lampe Victoria;payé\nKarim Benali;Chaise Louis;en attente","en":"Handled by;Product;Status\nClaire Fontaine;Victoria lamp;paid\nPeter Harris;Louis chair;pending"},
      why: {
        fr: '« Suivi par » est signalé grâce au modèle. La colonne des produits l’est aussi, à tort : il prend ces noms de meubles pour des personnes.',
        en: '“Handled by” is flagged thanks to the model. The product column is flagged too, wrongly: it takes these furniture names for people.',
      },
    },
    {
      label: { fr: 'Des noms et un numéro dans des commentaires', en: 'Names and a number in comments' },
      input: {"fr":"N° dossier;Commentaire\nA-17;Rappeler Claire Fontaine lundi au 06 12 34 56 78\nA-18;Voir avec Karim Benali avant envoi","en":"Case;Comment\nA-17;Call Claire Fontaine on Monday on 07700 900123\nA-18;Check with Karim Benali before sending"},
    },
    {
      label: { fr: 'Un export de virements, aux en-têtes muets', en: 'A payment export with silent headers' },
      input: {"fr":"Réf;Compte;Matricule\nVIR-01;FR76 3000 6000 0112 3456 7890 189;2 85 05 78 006 084 41\nVIR-02;DE89 3704 0044 0532 0130 00;1 90 01 75 123 456 55","en":"Ref;Account;Employee ID\nPAY-01;GB82 WEST 1234 5698 7654 32;2 85 05 78 006 084 41\nPAY-02;DE89 3704 0044 0532 0130 00;1 90 01 75 123 456 55"},
      why: { fr: 'La forme et la clé de contrôle suffisent : aucun en-tête n’annonce un IBAN ni un numéro de sécurité sociale.', en: 'Shape and check digits are enough: no header announces an IBAN or a French social security number.' },
    },
    {
      label: { fr: 'Des prénoms seuls', en: 'First names alone' },
      fails: true,
      input: {"fr":"Équipe;Suivi par\nNord;Léa\nSud;Karim","en":"Team;Handled by\nNorth;Léa\nSouth;Karim"},
      why: {
        fr: 'La colonne « Suivi par » contient deux personnes et sort sans rien : un prénom seul, hors de toute phrase, échappe ici au modèle.',
        en: 'The “Handled by” column holds two people and comes out with nothing: a first name alone, out of any sentence, escapes the model here.',
      },
    },
  ],
};

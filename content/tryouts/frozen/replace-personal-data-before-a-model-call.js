/**
 * Essai figé — remplacer les données personnelles avant un appel de modèle.
 *
 * Le vrai extrait du niveau recommandé, exécuté à la construction du site. Le modèle de reconnaissance
 * de noms pèse trop lourd pour le navigateur : TOKENS porte ce qu'il a rendu pour chacun des cas, relevé
 * le 22 décembre 2026 avec Xenova/bert-base-multilingual-cased-ner-hrl. Personnes et numéros fictifs.
 */
import { putBack, swapOutWithModel } from '../../snippets/replace-personal-data-before-a-model-call/n2.js';

// Par texte lu : [étiquette, rang du jeton, jeton]. Chaque texte est lu deux fois, la seconde avec des capitales.
const TOKENS = {
  "Bonjour, je suis Claire Fontaine, ma fille Léa n'a pas reçu son colis. Répondez à claire@example.org ou au 06 12 34 56 78.": [["B-PER",7,"Claire"],["I-PER",8,"Fontaine"],["B-PER",12,"L"],["I-PER",13,"##éa"]],
  "Bonjour, Je Suis Claire Fontaine, Ma Fille Léa N'A Pas Reçu Son Colis. Répondez À Claire@Example.Org Ou Au 06 12 34 56 78.": [["B-ORG",8,"Claire"],["B-PER",14,"L"],["I-PER",15,"##éa"]],
  "Hello, I am Sarah Whitfield, my son Noah never got his parcel. Write to sarah@example.com or call 07700 900123.": [["B-PER",5,"Sarah"],["I-PER",6,"W"],["I-PER",7,"##hit"],["I-PER",8,"##field"],["B-PER",12,"Noah"]],
  "Hello, I Am Sarah Whitfield, My Son Noah Never Got His Parcel. Write To Sarah@Example.Com Or Call 07700 900123.": [["B-PER",5,"Sarah"],["I-PER",6,"W"],["I-PER",7,"##hit"],["I-PER",8,"##field"],["B-PER",12,"Noah"],["B-PER",22,"Sarah"]],
  "bonjour c'est karim benali, mon numéro est le 06 12 34 56 78 et ma soeur Léa a la même adresse": [["B-PER",25,"L"],["I-PER",26,"##éa"]],
  "Bonjour C'Est Karim Benali, Mon Numéro Est Le 06 12 34 56 78 Et Ma Soeur Léa A La Même Adresse": [["B-PER",7,"Karim"],["I-PER",8,"Ben"],["I-PER",9,"##ali"]],
  "hi, this is sarah whitfield, my number is 07700 900123 and my son Noah lives at the same address": [["B-PER",23,"Noah"]],
  "Hi, This Is Sarah Whitfield, My Number Is 07700 900123 And My Son Noah Lives At The Same Address": [["B-PER",5,"Sarah"],["I-PER",6,"W"],["I-PER",7,"##hit"],["I-PER",8,"##field"],["B-PER",22,"Noah"]],
  "Oumar Traoré doit rappeler Sophie Marchand. Si Oumar Traoré est absent, voir avec Jean-Luc.": [["B-PER",1,"Ou"],["I-PER",2,"##mar"],["I-PER",3,"Tra"],["I-PER",4,"##or"],["I-PER",5,"##é"],["B-PER",9,"Sophie"],["I-PER",10,"March"],["I-PER",11,"##and"],["B-PER",14,"Ou"],["I-PER",15,"##mar"],["I-PER",16,"Tra"],["I-PER",17,"##or"],["I-PER",18,"##é"],["B-PER",24,"Jean"],["I-PER",25,"-"],["I-PER",26,"Luc"]],
  "Oumar Traoré Doit Rappeler Sophie Marchand. Si Oumar Traoré Est Absent, Voir Avec Jean-Luc.": [["B-PER",1,"Ou"],["I-PER",2,"##mar"],["I-PER",3,"Tra"],["I-PER",4,"##or"],["I-PER",5,"##é"],["B-PER",10,"Sophie"],["I-PER",11,"March"],["I-PER",12,"##and"],["B-PER",15,"Ou"],["I-PER",16,"##mar"],["I-PER",17,"Tra"],["I-PER",18,"##or"],["I-PER",19,"##é"],["B-PER",27,"Jean"],["I-PER",28,"-"],["I-PER",29,"Luc"]],
  "Peter Harris must call Sophie Marchand back. If Peter Harris is away, ask Jean-Luc.": [["B-PER",1,"Peter"],["I-PER",2,"Harris"],["B-PER",5,"Sophie"],["I-PER",6,"March"],["I-PER",7,"##and"],["B-PER",11,"Peter"],["I-PER",12,"Harris"],["B-PER",17,"Jean"],["I-PER",18,"-"],["I-PER",19,"Luc"]],
  "Peter Harris Must Call Sophie Marchand Back. If Peter Harris Is Away, Ask Jean-Luc.": [["B-PER",1,"Peter"],["I-PER",2,"Harris"],["B-PER",5,"Sophie"],["I-PER",6,"March"],["I-PER",7,"##and"],["B-PER",11,"Peter"],["I-PER",12,"Harris"],["B-PER",17,"Jean"],["I-PER",18,"-"],["I-PER",19,"Luc"]],
  "Virement de Nguyen Thi Hoa depuis FR76 3000 6000 0112 3456 7890 189, reçu à Lyon.": [["B-PER",4,"Nguyen"],["I-PER",5,"Th"],["I-PER",6,"##i"],["I-PER",7,"Hoa"],["B-LOC",24,"Lyon"]],
  "Virement De Nguyen Thi Hoa Depuis Fr76 3000 6000 0112 3456 7890 189, Reçu À Lyon.": [["B-PER",4,"Nguyen"],["I-PER",5,"Th"],["I-PER",6,"##i"],["I-PER",7,"Hoa"],["B-LOC",25,"Lyon"]],
  "Transfer from Nguyen Thi Hoa, account FR76 3000 6000 0112 3456 7890 189, received in Leeds.": [["B-PER",3,"Nguyen"],["I-PER",4,"Th"],["I-PER",5,"##i"],["I-PER",6,"Hoa"],["B-LOC",24,"Leeds"]],
  "Transfer From Nguyen Thi Hoa, Account Fr76 3000 6000 0112 3456 7890 189, Received In Leeds.": [["B-PER",3,"Nguyen"],["I-PER",4,"Th"],["I-PER",5,"##i"],["I-PER",6,"Hoa"],["B-LOC",26,"Leeds"]],
  "Bonjour Ramel. Pouvez-vous me communiquer vos notes ?": [],
  "Bonjour Ramel. Pouvez-Vous Me Communiquer Vos Notes ?": [],
  "Hello Ramel, could you send me your notes?": [],
  "Hello Ramel, Could You Send Me Your Notes?": []
};

const model = async (window) => TOKENS[window].map(([entity, index, word]) => ({ entity, index, word }));

export default {
  level: 'N2',

  note: {
    fr: 'Le texte affiché à droite est celui qui partirait chez le fournisseur. Les noms viennent de réponses enregistrées du modèle, rejouées ici par un double local.',
    en: 'The text on the right is the one that would go to the provider. The names come from recorded answers of the model, replayed here by a local stand-in.',
  },

  async run(input, lang) {
    const [safe, vault] = await swapOutWithModel(input, { model });
    const exact = putBack(safe, vault).text === input;
    const note = {
      fr: exact ? 'Les valeurs remises à la place des jetons redonnent le texte de départ, au caractère près.' : 'Le texte remis diffère du texte de départ.',
      en: exact ? 'Putting the values back in place of the tokens gives the original text, character for character.' : 'The restored text differs from the original.',
    };
    return { output: safe, diff: true, note: note[lang] };
  },

  cases: [
    {
      label: { fr: 'Un client écrit pour sa fille', en: 'A customer writes about her son' },
      input: { fr: "Bonjour, je suis Claire Fontaine, ma fille Léa n'a pas reçu son colis. Répondez à claire@example.org ou au 06 12 34 56 78.", en: "Hello, I am Sarah Whitfield, my son Noah never got his parcel. Write to sarah@example.com or call 07700 900123." },
    },
    {
      label: { fr: 'Le même genre de message, sans majuscules', en: 'The same kind of message, without capitals' },
      input: { fr: "bonjour c'est karim benali, mon numéro est le 06 12 34 56 78 et ma soeur Léa a la même adresse", en: "hi, this is sarah whitfield, my number is 07700 900123 and my son Noah lives at the same address" },
    },
    {
      label: { fr: 'Un nom cité deux fois garde son jeton', en: 'A name used twice keeps its token' },
      input: { fr: "Oumar Traoré doit rappeler Sophie Marchand. Si Oumar Traoré est absent, voir avec Jean-Luc.", en: "Peter Harris must call Sophie Marchand back. If Peter Harris is away, ask Jean-Luc." },
    },
    {
      label: { fr: 'Un virement, avec IBAN et ville', en: 'A transfer, with an IBAN and a city' },
      input: { fr: "Virement de Nguyen Thi Hoa depuis FR76 3000 6000 0112 3456 7890 189, reçu à Lyon.", en: "Transfer from Nguyen Thi Hoa, account FR76 3000 6000 0112 3456 7890 189, received in Leeds." },
    },
    {
      label: { fr: 'Un prénom que le modèle ne connaît pas', en: 'A first name the model does not know' },
      fails: true,
      input: { fr: "Bonjour Ramel. Pouvez-vous me communiquer vos notes ?", en: "Hello Ramel, could you send me your notes?" },
      why: {
        fr: 'Ramel part en clair, et rien ne le signale : le modèle n’y a pas vu un nom. Fourni dans la liste des noms connus, il serait remplacé.',
        en: 'Ramel goes out in clear, and nothing says so: the model did not see a name there. Passed in the list of known names, it would be replaced.',
      },
    },
  ],
};

/**
 * Le niveau N2, jumeau de n2.test.py. Le modèle est remplacé par un double local qui rejoue ses réponses.
 *
 * RECORDED porte ce que Xenova/bert-base-multilingual-cased-ner-hrl (q8) a rendu le 22 décembre 2026
 * (@huggingface/transformers 4.3.2), pour chaque fenêtre lue. Personnes fictives.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import essai from '../../tryouts/frozen/replace-personal-data-before-a-model-call.js';
import { putBack, swapOut } from './n0.js';
import * as n2 from './n2.js';

const { MAX_CHARACTERS, MODEL, NameNotLocated, findNames, swapOutWithModel } = n2;

const RECORDED = {
  "Je M'Appelle Zoé Blanc Et Je Souhaite Changer Mon Adresse.": [],
  "Je m'appelle Zoé Blanc et je souhaite changer mon adresse.": [["B-PER",5,"Zo"]],
  "Salut C'Est Mehdi, Tu Peux Rappeler Lucie Stp": [["B-PER",14,"Lucie"],["I-PER",15,"St"],["I-PER",16,"##p"]],
  "salut c'est mehdi, tu peux rappeler lucie stp": [],
  "Bonjour, Je Suis Claire Fontaine, Ma Commande N'Est Toujours Pas Arrivée. Vous Pouvez Me Joindre Au 06 12 34 56 78.": [],
  "Bonjour, je suis Claire Fontaine, ma commande n'est toujours pas arrivée. Vous pouvez me joindre au 06 12 34 56 78.": [["B-PER",7,"Claire"],["I-PER",8,"Fontaine"]],
  "Bonjour, Je Vous Écris Pour Ma Fille Léa, Qui N'A Pas Reçu Son Colis. Cordialement, Claire Fontaine": [["B-PER",14,"L"],["I-PER",15,"##éa"],["B-PER",32,"Claire"],["I-PER",33,"Fontaine"]],
  "Bonjour, je vous écris pour ma fille Léa, qui n'a pas reçu son colis. Cordialement, Claire Fontaine": [["B-PER",12,"L"],["I-PER",13,"##éa"],["B-PER",29,"Claire"],["I-PER",30,"Fontaine"]],
  "Merci De Livrer Chez Ma Voisine Mme Lemoine, Au 12 Rue Victor Hugo, 69002 Lyon.": [["B-PER",13,"Le"],["I-PER",14,"##moin"],["I-PER",15,"##e"],["B-LOC",19,"Rue"],["I-LOC",20,"Victor"],["I-LOC",21,"Hugo"],["B-LOC",25,"Lyon"]],
  "Merci de livrer chez ma voisine Mme Lemoine, au 12 rue Victor Hugo, 69002 Lyon.": [["B-PER",11,"Le"],["I-PER",12,"##moin"],["I-PER",13,"##e"],["B-LOC",17,"rue"],["I-LOC",18,"Victor"],["I-LOC",19,"Hugo"],["B-LOC",23,"Lyon"]],
  "Bonjour C'Est Karim Benali, J'Ai Changé D'Adresse Mail : Karim.Benali@Example.Org": [["B-PER",7,"Karim"],["I-PER",8,"Ben"],["I-PER",9,"##ali"],["B-PER",22,"Karim"],["I-PER",24,"Ben"],["I-PER",25,"##ali"]],
  "bonjour c'est karim benali, j'ai changé d'adresse mail : karim.benali@example.org": [],
  "Suite À Mon Échange Avec Thomas De Votre Service, Je Souhaite Annuler L'Abonnement.": [["B-PER",8,"Thomas"]],
  "Suite à mon échange avec Thomas de votre service, je souhaite annuler l'abonnement.": [["B-PER",6,"Thomas"]],
  "Le Chèque Est Au Nom De Dupont-Moreau Jean-Baptiste, Merci De Corriger.": [["B-PER",8,"Dupont"],["B-PER",10,"Moreau"],["B-PER",11,"Jean"],["I-PER",12,"-"],["I-PER",13,"Baptiste"]],
  "Le chèque est au nom de DUPONT-MOREAU Jean-Baptiste, merci de corriger.": [["B-PER",17,"Jean"],["I-PER",18,"-"],["I-PER",19,"Baptiste"]],
  "Mon Mari Oumar Traoré Passera Chercher La Commande Jeudi, Est-Ce Possible ?": [["B-PER",3,"Ou"],["B-PER",5,"Tra"]],
  "Mon mari Oumar Traoré passera chercher la commande jeudi, est-ce possible ?": [["B-PER",3,"Ou"],["I-PER",4,"##mar"],["I-PER",5,"Tra"],["I-PER",6,"##or"],["I-PER",7,"##é"]],
  "Pierre A Posé Une Pierre Rose Dans Le Jardin De Rose.": [["B-PER",1,"Pierre"],["B-PER",6,"Pierre"]],
  "Pierre a posé une pierre rose dans le jardin de Rose.": [["B-PER",1,"Pierre"],["B-PER",12,"Rose"]],
  "Je Vous Transfère Le Message De Nguyen Thi Hoa, Elle Attend Votre Réponse Avant Vendredi.": [["B-PER",9,"Nguyen"],["I-PER",10,"Th"],["I-PER",11,"##i"],["I-PER",12,"Hoa"]],
  "Je vous transfère le message de Nguyen Thi Hoa, elle attend votre réponse avant vendredi.": [["B-PER",8,"Nguyen"],["I-PER",9,"Th"],["I-PER",10,"##i"],["I-PER",11,"Hoa"]],
  "Le Dr Marchand M'A Prescrit Un Arrêt Jusqu'Au 14 Mars, À Transmettre À Sophie Aux Rh.": [["B-PER",3,"March"],["I-PER",4,"##and"],["B-LOC",25,"Sophie"]],
  "Le Dr Marchand m'a prescrit un arrêt jusqu'au 14 mars, à transmettre à Sophie aux RH.": [["B-PER",3,"March"],["I-PER",4,"##and"],["B-PER",23,"Sophie"]],
  "Rappeler M. Petit Au Sujet De La Facture 2026-0417, Il N'A Pas Payé.": [["B-PER",3,"M"],["I-PER",4,"."],["I-PER",5,"Petit"]],
  "Rappeler M. Petit au sujet de la facture 2026-0417, il n'a pas payé.": [["B-PER",3,"M"],["I-PER",4,"."],["I-PER",5,"Petit"]],
  "Hello, My Name Is Sarah Whitfield And My Son Noah Left His Jacket At Your Leeds Store.": [["B-PER",6,"Sarah"],["I-PER",7,"W"],["I-PER",8,"##hit"],["I-PER",9,"##field"],["B-PER",13,"Noah"],["B-ORG",20,"Leeds"],["I-LOC",21,"Store"]],
  "Hello, my name is Sarah Whitfield and my son Noah left his jacket at your Leeds store.": [["B-PER",6,"Sarah"],["I-PER",7,"W"],["I-PER",8,"##hit"],["I-PER",9,"##field"],["B-PER",13,"Noah"],["B-LOC",20,"Leeds"]],
  "Salut, Tu Peux Dire À Fatou Et À Jean-Luc Que La Réunion Est Décalée ?": [["B-PER",10,"Fat"],["B-PER",14,"Jean"],["I-PER",15,"-"],["I-PER",16,"Luc"],["B-LOC",19,"Réunion"]],
  "Salut, tu peux dire à Fatou et à Jean-Luc que la réunion est décalée ?": [["B-PER",9,"Fat"],["I-PER",10,"##ou"],["B-PER",13,"Jean"],["I-PER",14,"-"],["I-PER",15,"Luc"]],
  "Signé : K. Benali, Gérant De La Sarl Boulangerie Martin": [["B-PER",4,"K"],["I-PER",5,"."],["I-PER",6,"Ben"],["I-PER",7,"##ali"],["B-LOC",13,"Sar"],["I-ORG",14,"##l"],["B-ORG",15,"Bou"],["I-ORG",16,"##langer"],["I-ORG",17,"##ie"],["I-ORG",18,"Martin"]],
  "Signé : K. Benali, gérant de la SARL Boulangerie Martin": [["B-PER",4,"K"],["I-PER",5,"."],["I-PER",6,"Ben"],["I-PER",7,"##ali"],["B-ORG",13,"SAR"],["I-ORG",14,"##L"],["I-ORG",15,"Bou"],["I-ORG",16,"##langer"],["I-ORG",17,"##ie"],["I-ORG",18,"Martin"]],
  "Bonjour Ramel. Pouvez-Vous Me Communiquer Vos Notes ?": [],
  "Bonjour Ramel. Pouvez-vous me communiquer vos notes ?": [],
  "Bonjour Karim. Pouvez-Vous Me Communiquer Vos Notes ?": [["B-PER",4,"Karim"]],
  "Bonjour Karim. Pouvez-vous me communiquer vos notes ?": [["B-PER",4,"Karim"]],
  "Hello Ramel, Could You Send Me Your Notes?": [],
  "Hello Ramel, could you send me your notes?": [],
  "Hello Karim, Could You Send Me Your Notes?": [["B-PER",2,"Karim"]],
  "Hello Karim, could you send me your notes?": [["B-PER",2,"Karim"]],
  "Bonjour, Ici Evica Tepedino, Je Cherche Un Document Sur Bordeaux.": [["B-PER",7,"E"],["B-PER",9,"Te"],["I-PER",10,"##ped"],["I-PER",11,"##ino"],["B-LOC",19,"Bordeaux"]],
  "Bonjour, ici Evica Tepedino, je cherche un document sur Bordeaux.": [["B-PER",6,"E"],["B-PER",7,"##vica"],["I-PER",8,"Te"],["I-PER",9,"##ped"],["I-PER",10,"##ino"],["B-LOC",17,"Bordeaux"]],
  "Bonjour C'Est Karim Benali, Mon Numéro Est Le 06 12 34 56 78 Et Ma Soeur Léa A La Même Adresse": [["B-PER",7,"Karim"],["I-PER",8,"Ben"],["I-PER",9,"##ali"]],
  "bonjour c'est karim benali, mon numéro est le 06 12 34 56 78 et ma soeur Léa a la même adresse": [["B-PER",25,"L"],["I-PER",26,"##éa"]],
  "Hi, This Is Sarah Whitfield, My Number Is 07700 900123 And My Son Noah Lives At The Same Address": [["B-PER",5,"Sarah"],["I-PER",6,"W"],["I-PER",7,"##hit"],["I-PER",8,"##field"],["B-PER",22,"Noah"]],
  "hi, this is sarah whitfield, my number is 07700 900123 and my son Noah lives at the same address": [["B-PER",23,"Noah"]],
  "Bonjour, Je Suis Claire Fontaine, Ma Fille Léa N'A Pas Reçu Son Colis. Répondez À Claire@Example.Org Ou Au 06 12 34 56 78.": [["B-ORG",8,"Claire"],["B-PER",14,"L"],["I-PER",15,"##éa"]],
  "Bonjour, je suis Claire Fontaine, ma fille Léa n'a pas reçu son colis. Répondez à claire@example.org ou au 06 12 34 56 78.": [["B-PER",7,"Claire"],["I-PER",8,"Fontaine"],["B-PER",12,"L"],["I-PER",13,"##éa"]],
  "Hello, I Am Sarah Whitfield, My Son Noah Never Got His Parcel. Write To Sarah@Example.Com Or Call 07700 900123.": [["B-PER",5,"Sarah"],["I-PER",6,"W"],["I-PER",7,"##hit"],["I-PER",8,"##field"],["B-PER",12,"Noah"],["B-PER",22,"Sarah"]],
  "Hello, I am Sarah Whitfield, my son Noah never got his parcel. Write to sarah@example.com or call 07700 900123.": [["B-PER",5,"Sarah"],["I-PER",6,"W"],["I-PER",7,"##hit"],["I-PER",8,"##field"],["B-PER",12,"Noah"]],
  "Oumar Traoré Doit Rappeler Sophie Marchand. Si Oumar Traoré Est Absent, Voir Avec Jean-Luc.": [["B-PER",1,"Ou"],["I-PER",2,"##mar"],["I-PER",3,"Tra"],["I-PER",4,"##or"],["I-PER",5,"##é"],["B-PER",10,"Sophie"],["I-PER",11,"March"],["I-PER",12,"##and"],["B-PER",15,"Ou"],["I-PER",16,"##mar"],["I-PER",17,"Tra"],["I-PER",18,"##or"],["I-PER",19,"##é"],["B-PER",27,"Jean"],["I-PER",28,"-"],["I-PER",29,"Luc"]],
  "Oumar Traoré doit rappeler Sophie Marchand. Si Oumar Traoré est absent, voir avec Jean-Luc.": [["B-PER",1,"Ou"],["I-PER",2,"##mar"],["I-PER",3,"Tra"],["I-PER",4,"##or"],["I-PER",5,"##é"],["B-PER",9,"Sophie"],["I-PER",10,"March"],["I-PER",11,"##and"],["B-PER",14,"Ou"],["I-PER",15,"##mar"],["I-PER",16,"Tra"],["I-PER",17,"##or"],["I-PER",18,"##é"],["B-PER",24,"Jean"],["I-PER",25,"-"],["I-PER",26,"Luc"]],
  "Peter Harris Must Call Sophie Marchand Back. If Peter Harris Is Away, Ask Jean-Luc.": [["B-PER",1,"Peter"],["I-PER",2,"Harris"],["B-PER",5,"Sophie"],["I-PER",6,"March"],["I-PER",7,"##and"],["B-PER",11,"Peter"],["I-PER",12,"Harris"],["B-PER",17,"Jean"],["I-PER",18,"-"],["I-PER",19,"Luc"]],
  "Peter Harris must call Sophie Marchand back. If Peter Harris is away, ask Jean-Luc.": [["B-PER",1,"Peter"],["I-PER",2,"Harris"],["B-PER",5,"Sophie"],["I-PER",6,"March"],["I-PER",7,"##and"],["B-PER",11,"Peter"],["I-PER",12,"Harris"],["B-PER",17,"Jean"],["I-PER",18,"-"],["I-PER",19,"Luc"]],
  "Virement De Nguyen Thi Hoa Depuis Fr76 3000 6000 0112 3456 7890 189, Reçu À Lyon.": [["B-PER",4,"Nguyen"],["I-PER",5,"Th"],["I-PER",6,"##i"],["I-PER",7,"Hoa"],["B-LOC",25,"Lyon"]],
  "Virement de Nguyen Thi Hoa depuis FR76 3000 6000 0112 3456 7890 189, reçu à Lyon.": [["B-PER",4,"Nguyen"],["I-PER",5,"Th"],["I-PER",6,"##i"],["I-PER",7,"Hoa"],["B-LOC",24,"Lyon"]],
  "Transfer From Nguyen Thi Hoa, Account Fr76 3000 6000 0112 3456 7890 189, Received In Leeds.": [["B-PER",3,"Nguyen"],["I-PER",4,"Th"],["I-PER",5,"##i"],["I-PER",6,"Hoa"],["B-LOC",26,"Leeds"]],
  "Transfer from Nguyen Thi Hoa, account FR76 3000 6000 0112 3456 7890 189, received in Leeds.": [["B-PER",3,"Nguyen"],["I-PER",4,"Th"],["I-PER",5,"##i"],["I-PER",6,"Hoa"],["B-LOC",24,"Leeds"]]
};

// [message, nom de l'expéditeur s'il est connu, noms présents] : messages écrits pour cette fiche.
const MESSAGES = [
    ["Bonjour, je suis Claire Fontaine, ma commande n'est toujours pas arrivée. Vous pouvez me joindre au 06 12 34 56 78.","Claire Fontaine",["Claire Fontaine"]],
    ["Bonjour, je vous écris pour ma fille Léa, qui n'a pas reçu son colis. Cordialement, Claire Fontaine","Claire Fontaine",["Léa","Claire Fontaine"]],
    ["Merci de livrer chez ma voisine Mme Lemoine, au 12 rue Victor Hugo, 69002 Lyon.",null,["Lemoine"]],
    ["bonjour c'est karim benali, j'ai changé d'adresse mail : karim.benali@example.org","Karim Benali",["karim benali"]],
    ["Suite à mon échange avec Thomas de votre service, je souhaite annuler l'abonnement.",null,["Thomas"]],
    ["Le chèque est au nom de DUPONT-MOREAU Jean-Baptiste, merci de corriger.","Jean-Baptiste Dupont-Moreau",["DUPONT-MOREAU Jean-Baptiste"]],
    ["Mon mari Oumar Traoré passera chercher la commande jeudi, est-ce possible ?",null,["Oumar Traoré"]],
    ["Pierre a posé une pierre rose dans le jardin de Rose.",null,["Pierre","Rose"]],
    ["Je vous transfère le message de Nguyen Thi Hoa, elle attend votre réponse avant vendredi.",null,["Nguyen Thi Hoa"]],
    ["Le Dr Marchand m'a prescrit un arrêt jusqu'au 14 mars, à transmettre à Sophie aux RH.",null,["Marchand","Sophie"]],
    ["Rappeler M. Petit au sujet de la facture 2026-0417, il n'a pas payé.",null,["Petit"]],
    ["Hello, my name is Sarah Whitfield and my son Noah left his jacket at your Leeds store.","Sarah Whitfield",["Sarah Whitfield","Noah"]],
    ["Salut, tu peux dire à Fatou et à Jean-Luc que la réunion est décalée ?",null,["Fatou","Jean-Luc"]],
    ["Signé : K. Benali, gérant de la SARL Boulangerie Martin","K. Benali",["K. Benali"]],
];

// Le chargement par défaut importe le paquet, absent d'ici : un crochet le remplace par un double.
const FAKE = 'export const pipeline = (...args) => globalThis.__pipeline(...args);';
register(`data:text/javascript,${encodeURIComponent(`export async function resolve(specifier, context, next) {
  if (specifier === '@huggingface/transformers') {
    return { url: 'data:text/javascript,' + encodeURIComponent(${JSON.stringify(FAKE)}), shortCircuit: true };
  }
  return next(specifier, context);
}`)}`);

const tok = (entity, index, word) => ({ entity, index, word });
const recorded = async (window) => RECORDED[window].map((token) => tok(...token));

function leaks(safe, names) {
  const words = names.flatMap((name) => name.match(/[\p{L}\p{N}]+/gu)).filter((word) => word.length > 2);
  return words.some((word) => new RegExp(`(?<![\\p{L}\\p{N}_])${word}(?![\\p{L}\\p{N}_])`, 'u').test(safe));
}

test('point de rupture : un prénom que le modèle ne reconnaît pas part en clair', async () => {
  const missed = 'Bonjour Ramel. Pouvez-vous me communiquer vos notes ?';
  assert.deepEqual(await swapOutWithModel(missed, { model: recorded }), [missed, {}]);
  assert.equal((await swapOutWithModel(missed.replace('Ramel', 'Karim'), { model: recorded }))[0], 'Bonjour [PERSON_1]. Pouvez-vous me communiquer vos notes ?');
  const english = 'Hello Ramel, could you send me your notes?';
  assert.deepEqual(await swapOutWithModel(english, { model: recorded }), [english, {}]);
  assert.equal((await swapOutWithModel(english.replace('Ramel', 'Karim'), { model: recorded }))[0], 'Hello [PERSON_1], could you send me your notes?');
});

test('verdict : n0 et n2 sur le point de rupture de n2', async () => {
  const text = 'Bonjour Ramel. Pouvez-vous me communiquer vos notes ?';
  const known = { Ramel: 'PERSON' };
  assert.equal(swapOut(text)[0], text);
  assert.equal(swapOut(text, known)[0], text.replace('Ramel', '[PERSON_1]'));
  assert.equal((await swapOutWithModel(text, { known, model: recorded }))[0], text.replace('Ramel', '[PERSON_1]'));
});

test('verdict : un nom courant peut aussi échapper au modèle', async () => {
  // Trouvés à la relecture. Le modèle converti, quantifié, voit « Zoé » et pas « Blanc » ; l'original ne voit ni l'un ni l'autre.
  const [zoe, mehdi] = ["Je m'appelle Zoé Blanc et je souhaite changer mon adresse.", "salut c'est mehdi, tu peux rappeler lucie stp"];
  const [run, person] = [async (text, known) => (await swapOutWithModel(text, { known, model: recorded }))[0], 'PERSON'];
  assert.equal(await run(zoe), "Je m'appelle [PERSON_1] Blanc et je souhaite changer mon adresse.");
  assert.equal(await run(mehdi), "salut c'est mehdi, tu peux rappeler [PERSON_1]");
  assert.equal(await run(zoe, { 'Zoé Blanc': person }), "Je m'appelle [PERSON_1] et je souhaite changer mon adresse.");
  assert.equal(await run(mehdi, { Mehdi: person }), "salut c'est [PERSON_1], tu peux rappeler [PERSON_2]");
});

test('verdict : sur quatorze messages ordinaires', async () => {
  const left = { n0: 0, n2: 0 };
  for (const [text, sender, names] of MESSAGES) {
    const known = sender ? { [sender]: 'PERSON' } : {};
    left.n0 += leaks(swapOut(text, known)[0], names);
    const [safe, vault] = await swapOutWithModel(text, { known, model: recorded });
    left.n2 += leaks(safe, names);
    assert.equal(putBack(safe, vault).text, text);
  }
  assert.equal(MESSAGES.length, 14);
  assert.deepEqual(left, { n0: 10, n2: 0 });
});

test('un texte tout en minuscules est lu une seconde fois avec des capitales', async () => {
  const text = "bonjour c'est karim benali, mon numéro est le 06 12 34 56 78 et ma soeur Léa a la même adresse";
  assert.ok(!JSON.stringify(RECORDED[text]).includes('karim'));
  assert.equal((await swapOutWithModel(text, { model: recorded }))[0],
    "bonjour c'est [PERSON_1], mon numéro est le [PHONE_1] et ma soeur [PERSON_2] a la même adresse");
});

test("les morceaux d'un nom sont joints puis élargis au mot", async () => {
  assert.deepEqual(await findNames('ici Evica', async () => [tok('B-PER', 2, 'E'), tok('B-PER', 3, '##vica')]), { Evica: 'PERSON' });
  assert.deepEqual(await findNames('ici Noris', async () => [tok('B-PER', 2, 'Nor')]), { Noris: 'PERSON' });
  assert.deepEqual(await findNames('ici Annagret', async (w) => (w.includes('ici') ? [tok('I-ORG', 4, '##gret')] : [])), { Annagret: 'ORG' });
  assert.deepEqual(await findNames('Karim et Noah', async () => [tok('B-PER', 1, 'Karim'), tok('I-PER', 3, 'Noah')]), { Karim: 'PERSON', Noah: 'PERSON' });
});

test('un nom étiqueté et introuvable lève au lieu de partir', async () => {
  await assert.rejects(() => swapOutWithModel('bonjour', { model: async () => [tok('B-PER', 1, '[UNK]')] }), (error) => (
    error instanceof NameNotLocated && error.message === 'a PERSON was labelled and cannot be found in the text'));
});

test('les trois étiquettes sont remplacées et les autres ignorées', async () => {
  const model = async (w) => (w.includes('mardi') ? [tok('B-LOC', 1, 'Lyon'), tok('B-ORG', 3, 'Acme'), tok('B-DATE', 5, 'mardi')] : []);
  assert.equal((await swapOutWithModel('Lyon, Acme, mardi', { model }))[0], '[PLACE_1], [ORG_1], mardi');
});

test('un téléphone de huit chiffres groupés est remplacé ici aussi', async () => {
  for (const [text, expected] of [
    ["Bonjour, je suis à Lomé, rappelez-moi au 90 12 34 56. Merci", "Bonjour, je suis à Lomé, rappelez-moi au [PHONE_1]. Merci"],
    ["Tél. 76 12 34 56 (Bamako)", "Tél. [PHONE_1] (Bamako)"],
    ["Nom : Koffi. Note : 90 12 34 56, rappeler le soir", "Nom : Koffi. Note : [PHONE_1], rappeler le soir"],
    ["Notes: 20 12 34 56, call after 6pm", "Notes: [PHONE_1], call after 6pm"],
    ["Note : 90 12 34 56 est mon nouveau numéro", "Note : [PHONE_1] est mon nouveau numéro"],
    ["Tél : 70 12 34 56 / 78 65 43 21", "Tél : [PHONE_1] / [PHONE_2]"],
    ["Tunis : 20 123 456", "Tunis : [PHONE_1]"],
    ["My number is 20 12 34 56, I live in Copenhagen", "My number is [PHONE_1], I live in Copenhagen"],
    ["Call me on 8123 4567 tomorrow", "Call me on [PHONE_1] tomorrow"],
    ["+228 90 12 34 56", "[PHONE_1]"],
    ["Sénégal 77 123 45 67", "Sénégal [NUMBER_1]"],
  ]) {
    const [safe, vault] = await n2.swapOutWithModel(text, { model: async () => [] });
    assert.equal(safe, expected);
    assert.equal(putBack(safe, vault).text, text);
  }
});

test("production : la fin d'un long texte est lue", async () => {
  const seen = [];
  const model = async (window) => {
    seen.push(window.length);
    return /\bKarim\b/.test(window) ? [tok('B-PER', 1, 'Karim')] : [];
  };
  for (const position of [0, 398, 498, 9_000]) {
    const text = `${'x'.repeat(Math.max(position - 1, 0))}${position ? ' ' : ''}Karim${' fin'.repeat(200)}`;
    assert.equal((await swapOutWithModel(text, { model }))[0], text.replace('Karim', '[PERSON_1]'));
  }
  assert.equal(Math.max(...seen), 500);
});

test('production : vide et plafond', async () => {
  const calls = [];
  const model = async (window) => { calls.push(window); return []; };
  assert.deepEqual(await swapOutWithModel('', { model }), ['', {}]);
  assert.deepEqual(await swapOutWithModel(' \n', { model }), [' \n', {}]);
  await assert.rejects(() => swapOutWithModel('x'.repeat(MAX_CHARACTERS + 1), { model }), /20000/);
  assert.equal(calls.length, 0);
  assert.deepEqual((await swapOutWithModel('x'.repeat(MAX_CHARACTERS), { model }))[1], {});
  assert.equal(calls.length, 100); // cinquante fenêtres, deux lectures chacune
});

test('production : accents décomposés et emoji', async () => {
  const text = '🙂 ma fille Le\u{301}a 🙂';
  const model = async (window) => (window.includes('Léa') ? [tok('B-PER', 4, 'Léa')] : []);
  const [safe, vault] = await swapOutWithModel(text, { model });
  assert.equal(safe, '🙂 ma fille [PERSON_1] 🙂');
  assert.equal(putBack(safe, vault).text, text);
});

test('production : le coffre reçu est prolongé', async () => {
  const vault = { '[PERSON_1]': 'Léa' };
  assert.deepEqual(await swapOutWithModel('Karim', { vault, model: async () => [tok('B-PER', 1, 'Karim')] }),
    ['[PERSON_2]', { '[PERSON_1]': 'Léa', '[PERSON_2]': 'Karim' }]);
});

test('production : sans modèle, le vrai pipeline est construit', async () => {
  const built = [];
  globalThis.__pipeline = async (...args) => {
    built.push(args);
    return async () => [tok('B-PER', 1, 'Karim')];
  };
  assert.equal((await swapOutWithModel('Karim'))[0], '[PERSON_1]');
  assert.deepEqual(built, [['token-classification', MODEL, { dtype: 'q8' }]]);
  assert.equal(MODEL, 'Xenova/bert-base-multilingual-cased-ner-hrl');
  assert.equal(n2.putBack, putBack);
});

test('production : une panne du modèle remonte', async () => {
  await assert.rejects(() => swapOutWithModel('Karim', { model: async () => { throw new Error('out of memory'); } }), /out of memory/);
});

test('essai : les cas ordinaires ne laissent aucun nom, le dernier laisse Ramel', async () => {
  for (const cas of essai.cases) {
    for (const lang of ['fr', 'en']) {
      const { output } = await essai.run(cas.input[lang], lang, cas);
      assert.equal(/Ramel/.test(output), cas.fails === true);
      assert.doesNotMatch(output, /Claire|Léa|Karim|Benali|Sarah|Whitfield|Noah|Oumar|Peter|Nguyen/i);
    }
  }
  assert.equal(essai.cases.at(-1).fails, true);
});

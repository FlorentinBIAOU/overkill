/**
 * Essai figé — les fautes relevées par LanguageTool, sur votre propre serveur.
 *
 * Le serveur n'est pas appelé à la construction du site : ses réponses, celles de
 * la version 6.6, ont été enregistrées et sont recopiées ici. Le reste est calculé
 * par l'extrait : les places, les propositions, et les noms mis de côté.
 */
import { check } from '../../snippets/fix-spelling-and-grammar/n0.js';

// [texte, [[place, longueur, règle, type, propositions, message]]]
const RECORDED = new Map([
  ["Les clientes est satisfait.",[[13,3,"ACCORD_SUJET_VERBE","uncategorized",["sont"],"Le verbe devrait être à la 3ᵉ personne du pluriel."],[17,9,"ETRE_VPPA_OU_ADJ","uncategorized",["satisfaite"],"Vérifiez l’accord en genre et en nombre de « satisfait », le féminin semble plus probable."]]],
  ["Koffi N'Guessan habite à Abomey-Calavi.",[[0,5,"FR_SPELLING_RULE","misspelling",["Bouffi","Coffin","Kiffis","Sofi","Kiffa"],"Faute de frappe possible trouvée."],[8,7,"FR_SPELLING_RULE","misspelling",["Gaussan"],"Faute de frappe possible trouvée."],[25,6,"FR_SPELLING_RULE","misspelling",["Abîme-y","Atomes","Arômes","Atome","Abdomen"],"Faute de frappe possible trouvée."],[32,6,"FR_SPELLING_RULE","misspelling",["Calvi","Calai"],"Faute de frappe possible trouvée."]]],
  ["Je viendrais demain à 10 h.",[[3,9,"COND_VS_FUTUR","uncategorized",["viendrai"],"Vérifiez si le verbe « viendrais » ne devrait pas être au futur plutôt qu’au conditionnel."]]],
  ["Le client a rembourser 150 000 FCFA.",[[10,12,"A_INFINITIF","uncategorized",["à rembourser"],"La préposition « à » est généralement placée avant un verbe à l’infinitif."]]],
  ["La place sera attribuer demain.",[]],
]);

const post = async ({ text }) => ({
  matches: RECORDED.get(text).map(([offset, length, id, issueType, values, message]) => ({
    offset, length, message, rule: { id, issueType }, replacements: values.map((value) => ({ value })) })),
});

const T = {
  fr: {
    columns: ['Passage', 'Propositions', 'Motif'], none: 'Aucune remarque', some: (n) => `${n} passage${n > 1 ? 's' : ''} à regarder`,
    unknown: 'mot absent du dictionnaire', rule: 'règle de grammaire',
    names: (names) => `Noms donnés à l’extrait : ${names.join(', ')}.`,
  },
  en: {
    columns: ['Passage', 'Offers', 'Why'], none: 'No remark', some: (n) => `${n} passage${n > 1 ? 's' : ''} to look at`,
    unknown: 'word missing from the dictionary', rule: 'grammar rule',
    names: (names) => `Names given to the snippet: ${names.join(', ')}.`,
  },
};

export default {
  level: 'N0',
  note: {
    fr: 'Les réponses de LanguageTool 6.6 ont été enregistrées, puis rejouées ici. Les phrases sont en français, la langue vérifiée.',
    en: 'The replies of LanguageTool 6.6 were recorded, then replayed here. The sentences are in French, the language being checked.',
  },
  async run(input, lang, cas = {}) {
    const t = T[lang];
    const { found } = await check(input, 'fr', { names: cas.names ?? [], post });
    const note = cas.names ? { note: t.names(cas.names) } : {};
    if (!found.length) return { verdict: { label: t.none }, ...note };
    return {
      verdict: { label: t.some(found.length) },
      rows: {
        columns: t.columns,
        rows: found.map((m) => [{ v: m.before, caught: true }, m.choices.slice(0, 3).join(', '), m.unknown_word ? t.unknown : t.rule]),
      },
      ...note,
    };
  },
  cases: [
    { label: { fr: 'Deux accords manqués', en: 'Two missed agreements' }, input: 'Les clientes est satisfait.' },
    { label: { fr: 'Un futur ou un conditionnel', en: 'A future or a conditional' }, input: 'Je viendrais demain à 10 h.' },
    {
      label: { fr: 'Des noms ouest-africains, sans liste', en: 'West African names, with no list' },
      input: "Koffi N'Guessan habite à Abomey-Calavi.",
    },
    {
      label: { fr: 'Les mêmes, avec la liste de noms', en: 'The same ones, with the list of names' },
      input: "Koffi N'Guessan habite à Abomey-Calavi.",
      names: ["Koffi N'Guessan", 'Abomey-Calavi'],
    },
    {
      label: { fr: 'Une proposition qui change le sens', en: 'An offer that changes the meaning' },
      input: 'Le client a rembourser 150 000 FCFA.',
      fails: true,
      why: {
        fr: 'La phrase voulait dire « a remboursé ». La seule proposition, « à rembourser », fait du client celui à qui l’on doit l’argent. C’est pour cela que l’extrait ne corrige rien d’office.',
        en: 'The sentence meant “a remboursé” (has paid back). The only offer, “à rembourser” (to be refunded), makes the client the one who is owed the money. This is why the snippet corrects nothing on its own.',
      },
    },
    {
      label: { fr: 'Une faute que rien ne signale', en: 'A mistake nothing flags' },
      input: 'La place sera attribuer demain.',
      fails: true,
      why: {
        fr: 'Il fallait « attribuée ». Aucune règle ne s’est déclenchée : une liste vide ne veut pas dire que le texte est juste.',
        en: 'It should read “attribuée”. No rule fired: an empty list does not mean that the text is right.',
      },
    },
  ],
};

/**
 * Essai interactif : repérer une table ouverte à tous.
 *
 * Le vrai extrait du niveau recommandé, importé tel quel. Les exports sont
 * réduits à quelques instructions, dans la forme que pg_dump leur donne.
 */
import { findOpen } from '../../snippets/find-a-database-table-open-to-everyone/n0.js';

const HEAD = "SELECT pg_catalog.set_config('search_path', '', false);\n\n";
const secured = (table, policy) => `CREATE TABLE public.${table} (
    id integer,
    chat_id integer,
    user_id uuid
);
ALTER TABLE public.${table} ENABLE ROW LEVEL SECURITY;
CREATE POLICY "read" ON public.${table} FOR SELECT USING (${policy});
GRANT ALL ON TABLE public.${table} TO anon;
`;

const TEXTS = {
  fr: {
    columns: ['Objet', 'Raison', 'Ce que le visiteur peut faire'],
    none: { label: 'Rien de signalé', detail: 'Aucune ouverture reconnue, ce qui ne prouve pas que tout est fermé.' },
    error: 'Texte refusé : ce n’est pas un export pg_dump complet. Gardez la ligne set_config du début, et fermez les guillemets et les commentaires.',
  },
  en: {
    columns: ['Object', 'Reason', 'What the visitor can do'],
    none: { label: 'Nothing reported', detail: 'No opening recognised, which does not prove that everything is closed.' },
    error: 'Text refused: this is not a complete pg_dump output. Keep the set_config line at the top, and close quotes and comments.',
  },
};

export default {
  level: 'N0',

  note: {
    fr: 'Aucune base n’est interrogée : le code lit le texte. Le visiteur est le rôle « anon », celui d’une personne non connectée chez Supabase.',
    en: 'No database is queried: the code reads the text. The visitor is the “anon” role, someone who has not signed in on Supabase.',
  },

  run(text, lang) {
    const texts = TEXTS[lang];
    let hits;
    try {
      hits = findOpen(text);
    } catch {
      return { error: texts.error };
    }
    if (hits.length === 0) return { verdict: texts.none };
    return { rows: { columns: texts.columns, rows: hits.map((h) => [{ v: h.object, caught: true }, h.rule, h.verbs.join(', ')]) } };
  },

  cases: [
    {
      label: { fr: 'Une table de commandes sans sécurité par ligne', en: 'An orders table without row level security' },
      input: HEAD + 'CREATE TABLE public.orders (\n    id integer,\n    email text\n);\nGRANT ALL ON TABLE public.orders TO anon;\n',
    },
    {
      label: { fr: 'Une condition qui semble protéger', en: 'A condition that looks protective' },
      input: HEAD + secured('notes', '(user_id IS NOT NULL)'),
    },
    {
      label: { fr: 'Une table fermée, une vue qui la contourne', en: 'A closed table, and a view that goes around it' },
      input: HEAD + secured('notes', '(auth.uid() = user_id)')
        + '\nCREATE VIEW public.recent_notes AS\n SELECT id FROM public.notes;\nGRANT SELECT ON TABLE public.recent_notes TO anon;\n',
    },
    {
      label: { fr: 'Des messages ouverts par la seconde moitié d’une condition', en: 'Messages opened by the second half of a condition' },
      input: HEAD + secured('messages', "((auth.uid() = user_id) OR (chat_id IN ( SELECT chats.id\n   FROM public.chats\n  WHERE (chats.sharing <> 'private'::text))))"),
      fails: true,
      why: {
        fr: 'Rien n’est signalé : la condition nomme le visiteur, le code la tient pour fermée. La partie après OR laisse pourtant lire les messages des conversations partagées.',
        en: 'Nothing is reported: the condition names the visitor, so the code takes it as closed. Yet the part after OR lets anyone read the messages of shared chats.',
      },
    },
  ],
};

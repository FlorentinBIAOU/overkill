import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findOpen, MAX_CHARS, MAX_STATEMENT } from './n0.js';

// The statements below keep the wording of pg_dump 17: qualified names, conditions in parentheses.
const HEAD = "SELECT pg_catalog.set_config('search_path', '', false);\n";
const SHARED = "(chat_id IN ( SELECT chats.id\n   FROM public.chats\n  WHERE (chats.sharing <> 'private'::text)))";
const ALL = 'SELECT INSERT UPDATE DELETE';

function table(name, policies = [], { privilege = 'ALL', role = 'anon' } = {}) {
  let text = `CREATE TABLE public.${name} (\n    id integer,\n    user_id uuid\n);\n`;
  if (policies.length) text += `ALTER TABLE public.${name} ENABLE ROW LEVEL SECURITY;\n`;
  policies.forEach((policy, i) => { text += `CREATE POLICY p${i} ON public.${name} ${policy};\n`; });
  return text + `GRANT ${privilege} ON TABLE public.${name} TO ${role};\n`;
}
const found = (text, ...options) => findOpen(HEAD + text, ...options).map((r) => [r.object, r.rule, r.verbs.join(' ')]);
const judged = (...policies) => found(table('t', policies)).map(([, rule, verbs]) => [rule, verbs]);

test('point de rupture : une condition qui nomme le visiteur et laisse passer tout le monde', () => {
  assert.deepEqual(judged(`FOR SELECT USING (((auth.uid() = user_id) OR ${SHARED}))`), []);
  assert.deepEqual(judged(`FOR SELECT USING (${SHARED})`), [['condition-to-read', 'SELECT']]);
});

test('une table sans sécurité par ligne est ouverte', () => {
  assert.deepEqual(found(table('orders')), [['public.orders', 'no-row-security', ALL]]);
  assert.deepEqual(findOpen(HEAD + table('orders', [], { privilege: 'SELECT' })),
    [{ object: 'public.orders', rule: 'no-row-security', verbs: ['SELECT'] }]);
});

test('une table fermée ne ressort pas', () => {
  assert.deepEqual(found('CREATE TABLE public.t (id integer);\nALTER TABLE public.t ENABLE ROW LEVEL SECURITY;\nGRANT ALL ON TABLE public.t TO anon;'), []);
  assert.deepEqual(found('CREATE TABLE public.t (id integer);\n' + table('u', [], { role: 'authenticated' })), []);
});

test('une condition toujours vraie', () => {
  assert.deepEqual(judged('FOR SELECT USING (true)'), [['always-true-policy', 'SELECT']]);
  assert.deepEqual(judged('FOR INSERT TO anon, authenticated WITH CHECK ((1 = 1))'), [['always-true-policy', 'INSERT']]);
  assert.deepEqual(judged('USING (true)'), [['always-true-policy', ALL]]);
  assert.deepEqual(judged('USING ((auth.uid() = user_id)) WITH CHECK (true)'), [['always-true-policy', 'INSERT']]);
});

test('une condition qui ne demande pas qui appelle', () => {
  const clock = "((published_at <= now()) AND (status = ANY (ARRAY['a b'::text, 'live'::text])))";
  for (const condition of ['(user_id IS NULL)', "(sharing <> 'private'::text)", clock,
    '((auth.uid() = user_id) OR (user_id IS NULL))']) {
    assert.deepEqual(judged(`FOR SELECT USING (${condition})`), [['condition-ignores-caller', 'SELECT']], condition);
  }
});

test('une condition que le code ne sait pas juger', () => {
  assert.deepEqual(judged("FOR DELETE USING (public.authorize('channels.delete'::public.app_permission))"),
    [['condition-to-read', 'DELETE']]);
});

test('entrées ordinaires : des conditions qui nomment le visiteur', () => {
  for (const condition of ['(auth.uid() = user_id)', "(auth.role() = 'authenticated'::text)", '(owner = CURRENT_USER)',
    '(team_id IN ( SELECT m.team_id FROM public.members m WHERE (m.user_id = auth.uid())))',
    "((tenant)::text = current_setting('app.tenant'::text))", 'false']) {
    assert.deepEqual(judged(`USING (${condition})`), [], condition);
  }
});

test("une politique sans condition n'ouvre rien", () => {
  assert.deepEqual(judged('FOR SELECT', 'FOR INSERT'), []);
});

test('une politique restrictive referme', () => {
  assert.deepEqual(judged('USING (true)', 'AS RESTRICTIVE USING ((auth.uid() IS NOT NULL))'), []);
  assert.deepEqual(judged('USING (true)', 'AS RESTRICTIVE USING ((user_id IS NULL))'), [['condition-ignores-caller', ALL]]);
  assert.deepEqual(judged('USING (true)', 'AS RESTRICTIVE FOR DELETE USING (false)'), [['always-true-policy', 'SELECT INSERT UPDATE']]);
});

test('le visiteur est un paramètre', () => {
  const text = table('t', ['TO authenticated USING (true)'], { role: 'authenticated' });
  assert.deepEqual(found(text), []);
  assert.deepEqual(found(text, 'authenticated'), [['public.t', 'always-true-policy', ALL]]);
  const hidden = 'CREATE TABLE private.x (id integer);\nGRANT SELECT ON TABLE private.x TO PUBLIC;\n';
  assert.deepEqual(found(hidden), []);
  assert.deepEqual(found(hidden, 'anon', 'private'), [['private.x', 'no-row-security', 'SELECT']]);
});

test('les privilèges accordés et retirés', () => {
  const rule = 'no-row-security';
  assert.deepEqual(found(table('t', [], { privilege: 'SELECT(id),UPDATE(id)' })), [['public.t', rule, 'SELECT UPDATE']]);
  assert.deepEqual(found(table('t') + 'REVOKE DELETE ON TABLE public.t FROM anon;'), [['public.t', rule, 'SELECT INSERT UPDATE']]);
  assert.deepEqual(found(table('t', [], { role: 'PUBLIC', privilege: 'SELECT' })), [['public.t', rule, 'SELECT']]);
});

test('une vue contourne, sauf avec security_invoker', () => {
  const view = (options) => `CREATE VIEW public.v${options} AS\n SELECT id FROM public.notes;\nGRANT SELECT ON TABLE public.v TO anon;\n`;
  const leak = [['public.v', 'owner-rights', 'SELECT']];
  assert.deepEqual(found(view('')), leak);
  assert.deepEqual(found(view(' WITH (security_invoker=off)')), leak);
  assert.deepEqual(found(view(" WITH (security_invoker='true')")), []);
  assert.deepEqual(found(view(' WITH (security_invoker=on)')), []);
});

test("une vue matérialisée n'a pas de sécurité par ligne", () => {
  assert.deepEqual(found('CREATE MATERIALIZED VIEW public.mv AS\n SELECT 1\n  WITH NO DATA;\nGRANT ALL ON TABLE public.mv TO anon;\n'),
    [['public.mv', 'no-row-security', 'SELECT']]);
});

test('une fonction SECURITY DEFINER est appelable par défaut', () => {
  const fn = (signature, returns = 'integer', mode = 'SECURITY DEFINER') =>
    `CREATE FUNCTION public.f(${signature}) RETURNS ${returns}\n    LANGUAGE sql ${mode}\n    AS $$ select 1; $$;\n`;
  const other = 'CREATE FUNCTION public.other() RETURNS integer\n    LANGUAGE sql\n    AS $$ select 1; $$;\n'
    + 'GRANT ALL ON FUNCTION public.other() TO anon;\n';
  const opened = [['public.f(a integer, t text)', 'owner-rights', 'EXECUTE']];
  const text = fn("a integer DEFAULT round(1.5), t text DEFAULT 'a;b, c'::text");
  assert.deepEqual(found(other + text), opened);
  const revoked = 'REVOKE ALL ON FUNCTION public.f(a integer, t text) FROM PUBLIC;\n';
  assert.deepEqual(found(other + text + revoked), []);
  // Revoking from PUBLIC is not enough when the role holds the privilege by name.
  assert.deepEqual(found(text + revoked + 'GRANT ALL ON FUNCTION public.f(a integer, t text) TO anon;'), opened);
  assert.deepEqual(found(other + fn('', 'trigger')), []);
  assert.deepEqual(found(other + fn('', 'integer', 'STABLE')), []);
});

test("ce qui n'est pas suivi est dit", () => {
  const grant = 'GRANT SELECT ON TABLE public.elsewhere TO anon';
  assert.deepEqual(found(grant + ';'), [[grant, 'not-read', '']]);
  const policy = (note) => `CREATE POLICY p0 ON public.t FOR SELECT USING ((note = ${note}))`;
  const text = 'CREATE TABLE public.t (id integer);\nALTER TABLE public.t ENABLE ROW LEVEL SECURITY;\nGRANT SELECT ON TABLE public.t TO anon;\n';
  for (const [size, rule] of [[MAX_STATEMENT, 'condition-ignores-caller'], [MAX_STATEMENT + 1, 'not-read']]) {
    assert.deepEqual(found(text + policy('x'.repeat(size - policy('').length)) + ';').map((r) => r[1]), [rule]);
  }
});

test('un export sans privilèges est signalé', () => {
  assert.deepEqual(found('CREATE TABLE public.t (id integer);\n'), [['*', 'no-privilege-in-dump', '']]);
});

test('des migrations sont refusées', () => {
  assert.throws(() => findOpen('create table orders (id int);\nalter table orders enable row level security;'), /not a pg_dump output/);
});

test("l'export de Supabase se lit pareil", () => {
  const text = 'CREATE TABLE IF NOT EXISTS "public"."orders" (\n    "id" integer\n);\n'
    + 'ALTER TABLE "public"."orders" ENABLE ROW LEVEL SECURITY;\n'
    + 'CREATE POLICY "Enable read; for all ON users" ON "public"."orders" FOR SELECT TO "anon" USING (("id" IS NOT NULL));\n'
    + 'CREATE OR REPLACE VIEW "public"."v" WITH ("security_invoker"=\'on\') AS\n SELECT 1;\n'
    + 'GRANT ALL ON TABLE "public"."orders" TO "anon";\nGRANT ALL ON TABLE "public"."v" TO "anon";\n';
  assert.deepEqual(found(text), [['public.orders', 'condition-ignores-caller', 'SELECT']]);
});

test('production : entrée vide', () => {
  for (const text of ['', ' \n', HEAD]) assert.deepEqual(findOpen(text), []);
});

test('production : limite de taille', () => {
  assert.deepEqual(findOpen(HEAD + ' '.repeat(MAX_CHARS - HEAD.length)), []);
  assert.throws(() => findOpen(HEAD + ' '.repeat(MAX_CHARS - HEAD.length + 1)), /dump too large/);
});

test("production : un texte dans un commentaire ou un corps n'est pas lu", () => {
  const fake = 'CREATE TABLE public.fake (id integer); GRANT ALL ON TABLE public.fake TO anon;';
  const text = `-- ${fake}\n/* ${fake} */\nCOMMENT ON TABLE public.t IS 'it''s; ${fake}';\n`
    + `CREATE FUNCTION public.g() RETURNS void\n    LANGUAGE plpgsql\n    AS $_$ begin ${fake} end $_$;\n`
    + `COPY public.t (id) FROM stdin;\nl'été; ${fake}\n\\.\n`;
  assert.deepEqual(found(text + table('t')), [['public.t', 'no-row-security', ALL]]);
});

test('production : un export coupé est refusé', () => {
  for (const tail of ["COMMENT ON TABLE public.t IS 'cut", 'GRANT ALL ON TABLE "cut', '/* cut', 'AS $$ cut',
    'COPY public.t (id) FROM stdin;\n1\n']) {
    assert.throws(() => findOpen(HEAD + table('t') + tail), /a quote or a comment is never closed: the dump is cut short/);
  }
});

test('production : encodages inattendus', () => {
  const [accent, nbsp, bom] = [0x301, 0xa0, 0xfeff].map((code) => String.fromCharCode(code));
  for (const name of ['"Café 🔑"', `"e${accent}te"`, '"User"', `"a${nbsp}b"`]) {
    assert.deepEqual(found(table(name)), [[`public.${name}`, 'no-row-security', ALL]]);
  }
  assert.equal(findOpen(bom + (HEAD + table('t')).replaceAll('\n', '\r\n'))[0].object, 'public.t');
});

test('production : entrée énorme et hostile', () => {
  const start = performance.now();
  const many = Array.from({ length: 5_000 }, (_, i) => table(`t${i}`, ['USING (true)'])).join('');
  assert.equal(findOpen(HEAD + many).length, 5_000);
  const n = 100_000;
  for (const text of ['GRANT SELECT ON TABLE '.repeat(n), 'CREATE FUNCTION a.b(' + ' DEFAULT ('.repeat(n), 'ALTER TABLE '.repeat(n),
    'COPY a\n'.repeat(n), '$a$'.repeat(n), '/* '.repeat(n) + '*/',
    ('CREATE POLICY p ON a.b USING (' + ') WITH CHECK ('.repeat(330) + ';').repeat(50)]) findOpen(HEAD + text);
  assert.ok(performance.now() - start < 60_000);
});

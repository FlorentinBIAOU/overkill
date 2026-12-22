/**
 * Find a database table left open to everyone, by reading a dump of its schema.
 *
 * Rung N0. Deterministic, no dependency: it reads a text and opens no connection.
 *
 * Give it the output of pg_dump --schema-only, or of supabase db dump: it says
 * what is in force. Migrations do not. They leave out a table created from a
 * dashboard and the privileges the host grants by default, so a text that is not a
 * dump is refused. Keep the privileges in it: with --no-privileges, every table
 * looks closed.
 *
 * It lists what a visitor who has not signed in can reach, and why:
 *
 * - no-row-security: the visitor holds the privilege and row level security (RLS)
 *   is off. A materialized view lands here too: it cannot have RLS.
 * - always-true-policy: a policy says true, or 1 = 1.
 * - condition-ignores-caller: a policy compares columns with fixed values or with
 *   the clock. It never asks who is calling: every visitor gets the same rows.
 * - condition-to-read: the condition calls a function or a subquery and does not
 *   name the caller. This code cannot tell: read it.
 * - owner-rights: a view without security_invoker, or a SECURITY DEFINER function.
 *   Both run with the rights of their owner, not those of the visitor.
 * - not-read: a policy or a privilege this code could not follow.
 * - no-privilege-in-dump: the dump holds no GRANT at all. Either nobody but the
 *   owner was given anything, or the privileges were left out of it.
 *
 * A line is a question, not a fault: a price list is meant to be read. A condition
 * that names the caller (auth.uid(), current_user) is taken as closed, even when
 * another part of it lets everyone in; only a plain list of OR is split.
 *
 * The visitor is the role anon, as on Supabase; run it again for "authenticated"
 * if anyone can sign up, or name the role your site connects with. For a view, the
 * verbs are those granted; a view over a join refuses writes. Not looked at: what a
 * function does, a role that inherits from another (pg_dump does not say), a role
 * that owns the table or bypasses RLS, access to the schema itself, and TRUNCATE.
 */

export const [MAX_CHARS, MAX_STATEMENT] = [20_000_000, 5_000];
const VERBS = ['SELECT', 'INSERT', 'UPDATE', 'DELETE'];
const RULES = [null, 'condition-to-read', 'condition-ignores-caller', 'always-true-policy'];

// Comments, COPY data, function bodies, strings, quoted names; then one left unclosed.
const OPAQUE = new RegExp(
  String.raw`--[^\n]*|/\*[\s\S]*?\*/|^COPY [^\n;]+ FROM stdin;[\s\S]*?^\\\.|`
  + String.raw`\$((?:[A-Za-z_]\w*)?)\$[\s\S]*?\$\1\$|\bE'(?:\\[\s\S]|[^'\\])*'|'[^']*'|`
  + String.raw`"[^"]*"|(^COPY [^\n;]+ FROM stdin;|/\*|['"]|\$(?:[A-Za-z_]\w*)?\$)[\s\S]*`, 'gm');
const NAME = String.raw`((?:"[^"]+"|[^\s",();])+)`;
const CREATE = new RegExp('^CREATE (?:OR REPLACE )?(?:UNLOGGED |FOREIGN )?(TABLE|VIEW|MATERIALIZED VIEW|FUNCTION|PROCEDURE) '
  + String.raw`(?:IF NOT EXISTS )?${NAME}(?:\((.*?)\) (?=RETURNS |LANGUAGE ))?(.*)$`);
const ENABLE = new RegExp(`^ALTER TABLE (?:ONLY )?${NAME} ENABLE ROW LEVEL SECURITY$`);
const POLICY = new RegExp(
  String.raw`^CREATE POLICY (?:(?:"[^"]+")+|\S+) ON ${NAME}( AS RESTRICTIVE)?(?: FOR (SELECT|INSERT|UPDATE|DELETE))?`
  + String.raw`(?: TO ([^()]+?))?(?: USING \((.*?)\))?(?: WITH CHECK \((.*)\))?$`);
const GRANT = new RegExp(
  String.raw`^(GRANT|REVOKE) (.+?) ON (?:TABLE|FUNCTION|PROCEDURE) ${NAME}(\(.*\))? (?:TO|FROM) (.+?)(?: WITH GRANT OPTION)?$`);
const TO_FOLLOW = /^(?:CREATE POLICY |ALTER TABLE .* ENABLE ROW LEVEL |(?:GRANT|REVOKE) .*? ON (?:TABLE|FUNCTION|PROCEDURE) )/;
const TRUE = /^[( ]*(?:true|1 = 1)[) ]*$/;
// It names the caller, or it is "false": taken as closed.
const CALLER = /\bauth\.\w|\bcurrent_setting\(|\b(?:CURRENT_USER|CURRENT_ROLE|SESSION_USER|USER)\b|^[( ]*false[) ]*$/;
// A call to a function this code does not know, or a subquery: only a person can tell.
const LOOKUP = /(?<![\w"])(?!(?:IN|AND|OR|NOT|ANY|ALL|COALESCE|now|lower|upper) ?\()[\w"]+ ?\(|\bSELECT\b/;

function clean(text, tag, unclosed) {
  if (unclosed) throw new Error('a quote or a comment is never closed: the dump is cut short');
  if (text[0] === '"') return /^"[a-z_][a-z0-9_]*"$/.test(text) ? text.slice(1, -1) : text.replaceAll(';', ',');
  return /^'[a-z0-9]*'$/.test(text) ? text : '-/C'.includes(text[0]) ? ' ' : " '' ";
}

/** How open a condition is: the index of its rule in RULES. */
function level(condition) {
  if (condition.includes(' OR ') && !/ AND |SELECT/.test(condition)) return Math.max(...condition.split(' OR ').map(level));
  if (!condition || CALLER.test(condition)) return 0;
  return TRUE.test(condition) ? 3 : LOOKUP.test(condition) ? 1 : 2;
}

function create(kind, isFunction, rest) {
  // A trigger function cannot be called on its own: PostgreSQL refuses.
  const byOwner = isFunction ? rest.includes('SECURITY DEFINER') && !rest.includes('RETURNS trigger')
    : !/security_invoker='?(?:true|on|yes|1)/.test(rest.split(' AS ')[0]);
  return { allow: {}, restrict: {}, verbs: isFunction ? ['EXECUTE'] : kind === 'MATERIALIZED VIEW' ? ['SELECT'] : VERBS,
    rule: /TABLE|MAT/.test(kind) ? 'no-row-security' : byOwner ? 'owner-rights' : null,
    grants: new Set(isFunction ? ['PUBLIC EXECUTE'] : []) };
}

function addPolicy(item, restrictive, command, using = '', check = using) {
  const [read, write] = [level(using), level(check)];
  const levels = { SELECT: read, INSERT: write, UPDATE: Math.min(read, write), DELETE: read };
  const [known, combine, start] = restrictive ? [item.restrict, Math.min, 3] : [item.allow, Math.max, 0];
  for (const verb of command ? [command] : VERBS) known[verb] = combine(known[verb] ?? start, levels[verb]);
}

/** [{object, rule, verbs}] for everything the visitor can reach in this schema. */
export function findOpen(dump, visitor = 'anon', schema = 'public') {
  if (dump.length > MAX_CHARS) throw new RangeError('dump too large: dump one schema at a time');
  if (dump.trim() && !dump.includes("set_config('search_path', ''")) throw new Error('not a pg_dump output');
  const [objects, found, roles] = [new Map(), new Map(), [visitor, 'PUBLIC']];
  for (const text of dump.replace(OPAQUE, clean).split(';').map((statement) => statement.replace(/[ \t\r\n]+/g, ' ').trim())) {
    const made = CREATE.exec(text);
    if (made) {
      const args = made[3] === undefined ? '' : `(${made[3].replace(/ DEFAULT (?:[^,()]|\([^()]*\))*/g, '')})`;
      objects.set(made[2] + args, create(made[1], args !== '', made[4]));
    } else if (TO_FOLLOW.test(text)) {
      const [rls, policy, grant] = [ENABLE, POLICY, GRANT].map((p) => (text.length > MAX_STATEMENT ? null : p.exec(text)));
      const item = objects.get(rls?.[1] ?? policy?.[1] ?? (grant && grant[3] + (grant[4] ?? '')));
      if (!item) found.set(text, { object: text.slice(0, 80), rule: 'not-read', verbs: [] });
      else if (rls) item.rule = 'policies';
      else if (policy && !(policy[4] ?? 'PUBLIC').split(', ').some((role) => roles.includes(role))) continue;
      else if (policy) addPolicy(item, policy[2], policy[3], policy[5], policy[6]);
      else {
        const verbs = grant[2].includes('ALL') ? item.verbs : grant[2].replace(/\(.*?\)/g, '').split(',');
        const pairs = grant[5].split(', ').flatMap((role) => verbs.map((verb) => `${role} ${verb.trim()}`));
        for (const pair of pairs) item.grants[grant[1] === 'GRANT' ? 'add' : 'delete'](pair);
      }
    }
  }
  if (objects.size && !dump.includes('GRANT ')) found.set('*', { object: '*', rule: 'no-privilege-in-dump', verbs: [] });
  for (const [name, item] of objects) for (const verb of name.startsWith(`${schema}.`) ? item.verbs : []) {
    const rule = item.rule === 'policies' ? RULES[Math.min(item.allow[verb] ?? 0, item.restrict[verb] ?? 3)] : item.rule;
    if (!rule || !roles.some((role) => item.grants.has(`${role} ${verb}`))) continue;
    found.set(name + rule, { object: name, rule, verbs: [...(found.get(name + rule)?.verbs ?? []), verb] });
  }
  return [...found.values()];
}

"""
Find a database table left open to everyone, by reading a dump of its schema.

Rung N0. Deterministic, standard library only: it reads a text and opens no
connection.

Give it the output of pg_dump --schema-only, or of supabase db dump: it says
what is in force. Migrations do not. They leave out a table created from a
dashboard and the privileges the host grants by default, so a text that is not a
dump is refused. Keep the privileges in it: with --no-privileges, every table
looks closed.

It lists what a visitor who has not signed in can reach, and why:

- no-row-security: the visitor holds the privilege and row level security (RLS)
  is off. A materialized view lands here too: it cannot have RLS.
- always-true-policy: a policy says true, or 1 = 1.
- condition-ignores-caller: a policy compares columns with fixed values or with
  the clock. It never asks who is calling: every visitor gets the same rows.
- condition-to-read: the condition calls a function or a subquery and does not
  name the caller. This code cannot tell: read it.
- owner-rights: a view without security_invoker, or a SECURITY DEFINER function.
  Both run with the rights of their owner, not those of the visitor.
- not-read: a policy or a privilege this code could not follow.
- no-privilege-in-dump: the dump holds no GRANT at all. Either nobody but the
  owner was given anything, or the privileges were left out of it.

A line is a question, not a fault: a price list is meant to be read. A condition
that names the caller (auth.uid(), current_user) is taken as closed, even when
another part of it lets everyone in; only a plain list of OR is split.

The visitor is the role anon, as on Supabase; run it again for "authenticated"
if anyone can sign up, or name the role your site connects with. For a view, the
verbs are those granted; a view over a join refuses writes. Not looked at: what a
function does, a role that inherits from another (pg_dump does not say), a role
that owns the table or bypasses RLS, access to the schema itself, and TRUNCATE.
"""

import re

MAX_CHARS, MAX_STATEMENT = 20_000_000, 5_000
VERBS = ("SELECT", "INSERT", "UPDATE", "DELETE", "EXECUTE")
RULES = (None, "condition-to-read", "condition-ignores-caller", "always-true-policy")

# Comments, COPY data, function bodies, strings, quoted names; then one left unclosed.
OPAQUE = re.compile(
    r"--[^\n]*|/\*[\s\S]*?\*/|^COPY [^\n;]+ FROM stdin;[\s\S]*?^\\\.|"
    r"\$((?:[A-Za-z_]\w*)?)\$[\s\S]*?\$\1\$|\bE'(?:\\[\s\S]|[^'\\])*'|'[^']*'|"
    r'"[^"]*"|(^COPY [^\n;]+ FROM stdin;|/\*|[\'"]|\$(?:[A-Za-z_]\w*)?\$)[\s\S]*', re.M)
NAME = r'((?:"[^"]+"|[^\s",();])+)'
CREATE = re.compile(
    r"CREATE (?:OR REPLACE )?(?:UNLOGGED |FOREIGN )?(TABLE|VIEW|MATERIALIZED VIEW|FUNCTION|PROCEDURE) "
    rf"(?:IF NOT EXISTS )?{NAME}(?:\((.*?)\) (?=RETURNS |LANGUAGE ))?(.*)")
ENABLE = re.compile(rf"ALTER TABLE (?:ONLY )?{NAME} ENABLE ROW LEVEL SECURITY")
POLICY = re.compile(
    rf'CREATE POLICY (?:(?:"[^"]+")+|\S+) ON {NAME}( AS RESTRICTIVE)?(?: FOR (SELECT|INSERT|UPDATE|DELETE))?'
    r"(?: TO ([^()]+?))?(?: USING \((.*?)\))?(?: WITH CHECK \((.*)\))?")
GRANT = re.compile(
    rf"(GRANT|REVOKE) (.+?) ON (?:TABLE|FUNCTION|PROCEDURE) {NAME}(\(.*\))? (?:TO|FROM) (.+?)(?: WITH GRANT OPTION)?")
TO_FOLLOW = re.compile(r"CREATE POLICY |ALTER TABLE .* ENABLE ROW LEVEL |(?:GRANT|REVOKE) .*? ON (?:TABLE|FUNCTION|PROCEDURE) ")
TRUE = re.compile(r"[( ]*(?:true|1 = 1)[) ]*")
# It names the caller, or it is "false": taken as closed.
CALLER = re.compile(r"\bauth\.\w|\bcurrent_setting\(|\b(?:CURRENT_USER|CURRENT_ROLE|SESSION_USER|USER)\b|^[( ]*false[) ]*$")
# A call to a function this code does not know, or a subquery: only a person can tell.
LOOKUP = re.compile(r'(?<![\w"])(?!(?:IN|AND|OR|NOT|ANY|ALL|COALESCE|now|lower|upper) ?\()[\w"]+ ?\(|\bSELECT\b')


def _clean(match):
    if match[2]:
        raise ValueError("a quote or a comment is never closed: the dump is cut short")
    if match[0][0] == '"':
        return match[0][1:-1] if re.fullmatch('"[a-z_][a-z0-9_]*"', match[0]) else match[0].replace(";", ",")
    return match[0] if re.fullmatch("'[a-z0-9]*'", match[0]) else " " if match[0][0] in "-/C" else " '' "


def _level(text):
    """How open a condition is: the index of its rule in RULES."""
    if " OR " in text and not re.search(" AND |SELECT", text):
        return max(_level(part) for part in text.split(" OR "))
    return 0 if not text or CALLER.search(text) else 3 if TRUE.fullmatch(text) else 1 if LOOKUP.search(text) else 2


def _create(kind, is_function, rest):
    # A trigger function cannot be called on its own: PostgreSQL refuses.
    by_owner = "SECURITY DEFINER" in rest and "RETURNS trigger" not in rest if is_function else not re.search(
        "security_invoker='?(?:true|on|yes|1)", rest.split(" AS ")[0])
    return {"verbs": VERBS[4:] if is_function else VERBS[:1] if kind == "MATERIALIZED VIEW" else VERBS[:4],
            "rule": "no-row-security" if "TABLE" in kind or "MAT" in kind else "owner-rights" if by_owner else None,
            "allow": {}, "restrict": {}, "grants": {("PUBLIC", "EXECUTE")} if is_function else set()}


def _add_policy(item, restrictive, command, using, check):
    read, write = _level(using or ""), _level((using if check is None else check) or "")
    levels = {"SELECT": read, "INSERT": write, "UPDATE": min(read, write), "DELETE": read}
    known, combine, start = (item["restrict"], min, 3) if restrictive else (item["allow"], max, 0)
    known.update({verb: combine(known.get(verb, start), levels[verb]) for verb in ([command] if command else levels)})


def find_open(dump, visitor="anon", schema="public"):
    """[{object, rule, verbs}] for everything the visitor can reach in this schema."""
    if len(dump) > MAX_CHARS:
        raise ValueError("dump too large: dump one schema at a time")
    if dump.strip() and "set_config('search_path', ''" not in dump:
        raise ValueError("not a pg_dump output")
    objects, found = {}, {}
    for text in (re.sub(r"[ \t\r\n]+", " ", statement).strip() for statement in OPAQUE.sub(_clean, dump).split(";")):
        if m := CREATE.fullmatch(text):
            args = "" if m[3] is None else "(" + re.sub(r" DEFAULT (?:[^,()]|\([^()]*\))*", "", m[3]) + ")"
            objects[m[2] + args] = _create(m[1], args != "", m[4])
        elif TO_FOLLOW.match(text):
            rls, policy, grant = (len(text) <= MAX_STATEMENT and p.fullmatch(text) for p in (ENABLE, POLICY, GRANT))
            item = objects.get(rls[1] if rls else policy[1] if policy else grant[3] + (grant[4] or "") if grant else None)
            if item is None:
                found[text, "not-read"] = []
            elif rls:
                item["rule"] = "policies"
            elif policy and {visitor, "PUBLIC"} & set((policy[4] or "PUBLIC").split(", ")):
                _add_policy(item, policy[2], policy[3], policy[5], policy[6])
            elif grant:
                verbs = item["verbs"] if "ALL" in grant[2] else re.sub(r"\(.*?\)", "", grant[2]).split(",")
                pairs = {(role, verb.strip()) for role in grant[5].split(", ") for verb in verbs}
                item["grants"] = item["grants"] | pairs if grant[1] == "GRANT" else item["grants"] - pairs
    if objects and "GRANT " not in dump:
        found["*", "no-privilege-in-dump"] = []
    for name, item in objects.items():
        for verb in item["verbs"] if name.startswith(schema + ".") else ():
            level = min(item["allow"].get(verb, 0), item["restrict"].get(verb, 3))
            rule = RULES[level] if item["rule"] == "policies" else item["rule"]
            if rule and {(visitor, verb), ("PUBLIC", verb)} & item["grants"]:
                found.setdefault((name, rule), []).append(verb)
    return [{"object": name if verbs else name[:80], "rule": rule, "verbs": verbs} for (name, rule), verbs in found.items()]

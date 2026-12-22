/**
 * Find credentials left in source code: published formats, then variable names,
 * over every commit.
 *
 * Rung N0. Deterministic, no dependency, nothing leaves the machine.
 *
 * Two rules. A key whose issuer gave it a recognisable shape (AWS, GitHub,
 * Stripe live, Slack, Google, a PEM private key, a password inside a URL) is
 * found wherever it is. A value with no such shape is found only when the name
 * in front of it says what it is: password, pass, secret, token, API key, Bearer.
 * There is no entropy threshold: a password chosen by a person is less random than
 * many harmless strings. That second rule reads one line at a time, in .env, YAML,
 * docker-compose, Dockerfile, shell and source code.
 *
 * It does not report a value shorter than six characters, one holding a space or a
 * quote, one that calls a variable ("${...}"), an unquoted one with a bracket or no
 * digit in it, or a call argument with no digit. Nor does it see a name that goes on after the word (DB_PASSWORD_PROD), a value
 * separated from its name by a space only ("--password value", "ENV NAME value"),
 * glued to a short option ("mysql -pvalue"), set between XML tags, or held in a
 * field of its own (Kubernetes: "name: DB_PASSWORD", then "value: ...").
 *
 * Deleting a key in a new commit does not remove it from the repository, so
 * `scanHistory` reads the output of HISTORY_COMMAND, not the files of today.
 * Commit messages are not read. Past MAX_CHARS it throws, and you scan by commit
 * range. A dedicated tool (Gitleaks,
 * detect-secrets) knows far more formats than this: what is here is the
 * mechanism, in a size you can read and adjust.
 *
 * An empty result means these rules saw nothing, not that there is nothing. A
 * key that was pushed is to be revoked: removing the line is not enough.
 */

export const HISTORY_COMMAND =
  'git -c core.quotePath=false log -p -m --all --no-color --no-ext-diff ' +
  '--no-textconv --text --src-prefix=a/ --dst-prefix=b/';
export const MAX_CHARS = 20_000_000;

const FORMATS = [
  ['aws-access-key-id', /(?<![A-Z0-9])(?:AKIA|ASIA)[A-Z0-9]{16}(?![A-Z0-9])/g],
  ['github-token', /gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{60,}/g],
  ['stripe-live-key', /[sr]k_live_[A-Za-z0-9]{24,}/g],
  ['slack-token', /xox[baprs]-[A-Za-z0-9-]{10,}/g],
  ['google-api-key', /AIza[A-Za-z0-9_-]{35}/g],
  ['private-key', /-----BEGIN [A-Z ]{0,30}PRIVATE KEY-----/g],
  ['password-in-url', /:\/\/[^/\s:@'"]{0,80}:([^/\s@'"]{3,200})@/g],
];

const NAME = '(?:password|passwd|pwd|(?<![a-z])pass|secret|token|api[_-]?key|access[_-]?key|mot_?de_?passe|mdp)(?:[_-]?key)?';
const [QUOTE, STOP, BRACKETS] = ['["\'`]', '\\s"\'`', '(){}\\[\\]'];
// Without a quoted name = "value" to rely on, a digit is what sets a password apart from a variable name.
const withDigit = (stop) => `(?=[^${stop}0-9]{0,200}[0-9])([^${stop}]{6,200})`;
const NAMED = [
  // A quoted value: password = "…", "api_key": "…", 'secret' => '…'
  String.raw`${NAME}${QUOTE}?\]?\s*(?::\s*[A-Za-z]{1,20}\s*=|=>|:=|={1,3}|:)\s*${QUOTE}([^${STOP}]{6,200})${QUOTE}`,
  // The first two arguments of a call: define('DB_PASSWORD', '…')
  String.raw`\(\s*${QUOTE}[A-Za-z0-9_.-]{0,60}?${NAME}${QUOTE}\s*,\s*${QUOTE}${withDigit(STOP)}${QUOTE}`,
  // A whole line, name = value or name: value, with an optional comment after it.
  String.raw`^\s*(?:-\s+|export\s+)?[A-Za-z0-9_.-]{0,60}?${NAME}\s*[:=]\s*${withDigit(STOP + BRACKETS)}(?:\s*$|\s+(?:#|//))`,
  // NAME=value anywhere: Dockerfile, command line, connection string. Not f(token=t1, …).
  String.raw`${NAME}=(?!=)${withDigit(`${STOP + BRACKETS};`)}(?<!,)(?=[\s;"'\x60]|$)`,
  String.raw`(?<![a-z])Bearer\s+(?=[^\s0-9]{0,200}[0-9])([A-Za-z0-9._~+/=-]{20,200})`,
].map((pattern) => new RegExp(pattern, 'gi'));
// A reference to a value kept elsewhere is not the value.
const REFERENCE = /^(?:.*\$\{.*\}.*|\$[A-Z_][A-Z0-9_]*|\{\{.*\}\}|<.*>)$/;

/** [rule, value] for each credential these rules see in one line. */
export function scanLine(text) {
  // Byte order mark, and the NULs or replacement marks of a UTF-16 file read as bytes.
  const line = [0, 0xfeff, 0xfffd].reduce((t, code) => t.replaceAll(String.fromCharCode(code), ''), text);
  const found = FORMATS.flatMap(([rule, p]) => [...line.matchAll(p)].map((m) => [rule, m[1] ?? m[0]]));
  for (const pattern of NAMED) {
    for (const [, value] of line.matchAll(pattern)) {
      if (!found.some(([, seen]) => seen.includes(value) || value.includes(seen))) found.push(['named-value', value]);
    }
  }
  return found.filter(([, value]) => !REFERENCE.test(value));
}

// The report quotes three characters, so that it does not leak the value again.
const report = (line, number, where = {}) =>
  scanLine(line).map(([rule, value]) => ({ ...where, line: number, rule, startsWith: value.slice(0, 3) }));

function lines(text) {
  if (text.length > MAX_CHARS) throw new RangeError('input too large: scan it in several parts');
  return text.split('\n');
}

/** Scan the content of one file. */
export function scan(text) {
  return lines(text).flatMap((line, i) => report(line, i + 1));
}

/** Scan the lines added by each commit, from the output of HISTORY_COMMAND. */
export function scanHistory(log) {
  const hits = [];
  let commit = null;
  let path = null;
  let number = 0;
  let inHunk = false;
  for (const line of lines(log)) {
    if (line.startsWith('commit ') || line.startsWith('diff ')) {
      if (line.startsWith('commit ')) commit = line.split(' ')[1];
      inHunk = false;
    } else if (line.startsWith('@@ ')) {
      number = Number.parseInt(line.split('+')[1], 10);
      inHunk = true;
    } else if (!inHunk) {
      if (line.startsWith('+++ b/')) path = line.slice(6).replace(/[\t\r]+$/, '');
    } else if (line.startsWith('+')) {
      hits.push(...report(line.slice(1).replace(/\r$/, ''), number, { commit, path }));
      number += 1;
    } else if (line.startsWith(' ')) {
      number += 1;
    }
  }
  return hits;
}

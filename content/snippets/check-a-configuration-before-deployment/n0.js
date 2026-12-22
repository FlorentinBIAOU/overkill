/**
 * Check a configuration file before it goes to production.
 *
 * Rung N0. Give it the text of a .env or INI file, or of a YAML or JSON file, plus
 * the names of the settings you expect. It reports absent and empty settings,
 * example values left in, guessable secrets, debug or development settings, a
 * CORS or host list open to all, certificate checks turned off, addresses of this
 * machine, and a variable given twice with two values. A Compose environment list
 * and a Kubernetes "name/value" pair are read as variables.
 *
 * The report gives key names and line numbers, never a value. A secret written
 * where a key name belongs would be copied. What it did not read is listed under
 * "skipped": values set outside the file, lines it does not understand, the end of
 * a file after a quote left open, and a file that does not parse.
 *
 * "ok" means that none of these was found, not that the file is right. It knows
 * nothing of your servers: a wrong database name passes. A dangerous switch under
 * a name it does not know passes too. It does not read code. A file
 * whose first setting has "=" is read line by line, without sections; any other
 * goes to the YAML parser, where a key written twice keeps its last value, and
 * where keys such as "on" and "off" stay words (YAML 1.2; the Python version,
 * on YAML 1.1, turns them into True and False). It reads a file, not the variables that
 * the server adds or replaces.
 */

import { parseAllDocuments } from 'yaml';

const PAIR = /^(?:export\s+|ENV\s+)?([A-Za-z_][\w.-]{0,63})\s*=(.*)$/s;
const LINE = /^[ \t]*(?:[#;[].*|(?:(?:export|ENV)[ \t]+)?(?<key>[A-Za-z_][\w.-]{0,63})[ \t]*=[ \t]*(?:"(?<double>[^"]*)"|'(?<single>[^']*)'|(?<bare>[^\n]*)).*|(?<other>\S.*))?$/gm;
const WEAK = '(password|secret|admin|root|postgres|123456|test|qwerty|azerty)';
const PLACEHOLDER = /change[-_ ]?(me|this)|replace[-_ ]?(me|this)|<[a-z _-]+>|^your[-_ ]|your[-_ ](api|secret|key|token|password)|insecure|x{6,}|^(todo|fixme|x{3,}|dummy|placeholder)$|(^|[/@.])example\.(com|org|net)\b/;

// Why this setting should not go to production, or null.
function reasonFor(key, value) {
  const split = key.replace(/[a-z0-9](?=[A-Z])/g, '$&_').toLowerCase();
  const words = new Set(split.split(/[^\p{L}\p{N}]+/u));
  const [leaf, v] = [split.split('.').at(-1).replace(/^_+|_+$/g, '').split(/[_-]+/), value.trim().toLowerCase()];
  const items = v.split(',').map((item) => item.replace(/^[ "'[\]]+|[ "'[\]]+$/g, ''));
  const [word, last] = [(...names) => names.some((name) => words.has(name)), (...names) => names.some((name) => leaf.includes(name))];
  const [cors, on, off] = [word('cors', 'origin', 'origins'), ['true', '1', 'yes', 'on'].includes(v), ['false', '0', 'no', 'off'].includes(v)];
  return [
    ['empty value', ['', 'null', '~', 'none'].includes(v) && !word('volumes', 'networks')],
    ['example value left in', PLACEHOLDER.test(v)],
    ['guessable secret', (last('password', 'passwd', 'pwd', 'secret', 'token', 'key') && new RegExp('^' + WEAK + '$').test(v)) || new RegExp('://[^/@:]*:' + WEAK + '@').test(v)],
    ['debug or development setting is on', (last('debug') && (on || (leaf.join() === 'debug' && !off && v !== 'none' && !/^\D?\d+\./.test(v)))) || (last('env', 'environment', 'mode') && ['dev', 'development', 'debug'].includes(v)) || (word('level') && ['debug', 'trace'].includes(v))],
    ['open to every origin or host', ((cors || (word('allowed') && word('hosts'))) && items.includes('*')) || (cors && (word('all') || leaf.at(-1) === 'origin') && on)],
    ['certificate check is off', (word('verify', 'unauthorized') && word('ssl', 'tls', 'reject') && off) || (word('sslmode', 'url') && /(^|sslmode=)disable\b/.test(v))],
    ['address of this machine', items.some((item) => /(^|\/\/|@)(localhost|127\.0\.0\.1)([:/?]|$)/.test(item))],
  ].find(([, hit]) => hit)?.[0] ?? null;
}

// Yields [key, line, value] for every setting of a parsed YAML or JSON document.
function* flatten(node, path = '') {
  if (node instanceof Map && typeof node.get('name') === 'string' && node.has('value')) [node, path] = [node.get('value'), node.get('name')]; // Kubernetes
  if (node instanceof Map && node.size) for (const [key, child] of node) yield* flatten(child, (path + '.' + key).replace(/^\.+/, ''));
  else if (Array.isArray(node) && node.length) {
    for (const child of node) { // "- DEBUG=true" in a Compose file
      const pair = typeof child === 'string' ? PAIR.exec(child) : null;
      yield* pair ? [[pair[1], 0, pair[2]]] : flatten(child, path);
    }
  } else yield [path, 0, node === null ? '' : typeof node === 'string' ? node : JSON.stringify(node instanceof Map ? {} : node)];
}

function* readLines(text, note) {
  let [number, end] = [1, 0];
  for (const line of text.matchAll(LINE)) {
    [number, end] = [number + text.slice(end, line.index).split('\n').length - 1, line.index];
    const { key, double, single, bare, other } = line.groups;
    const value = double ?? single ?? (bare ?? '').split(/(?:^|\s)#/)[0].trim();
    if (other) note('', number, 'line not read');
    else if (bare && '"\''.includes(bare[0])) return note('', number, 'a quote is never closed: the end was not read');
    else if (key) yield [key, number, value];
  }
}

function* readDocuments(text) {
  for (const doc of parseAllDocuments(text, { merge: true, uniqueKeys: false })) {
    if (doc.errors.length + doc.warnings.length) throw new Error('unreadable document');
    const data = doc.toJS({ mapAsMap: true });
    if (data?.size || (Array.isArray(data) && data.length)) yield* flatten(data);
  }
}

/**
 * "required" lists the setting names you expect.
 *
 * Returns {ok, checked, findings, skipped}; each item of the two lists is
 * {key, line, reason}. Line 0 means "no line" (YAML, JSON, absent key).
 */
export function checkConfig(input, required = []) {
  const [settings, findings, skipped, seen] = [[], [], [], new Map()];
  const note = (key, line, reason, found = skipped) => found.push({ key, line, reason });
  const text = input.replace(/^\u{FEFF}+/u, '');
  const lines = /^(?:[ \t\r]*(?:[#;].*)?\n)*[ \t]*(\[[\w .-]+\]|(?:export |ENV )?[A-Za-z_][\w.-]*[ \t]*=)/.test(text);
  try {
    for (const setting of lines ? readLines(text, note) : readDocuments(text)) {
      if (settings.length < 10_000) settings.push(setting);
      else { note('', 0, 'too many settings: the end was not read', findings); break; }
    }
  } catch { note('', 0, 'not valid YAML or JSON'); }
  for (const [key, line, raw] of settings) {
    const value = raw.replace(/^\$\{\w+:?-(.*)\}$/, (_, kept) => kept); // the default of a "$VAR:-default" is checked
    const outside = /^\$\{?\w+(:?\?[^}]*)?\}?$/.test(value);
    let reason = outside ? null : reasonFor(key, value);
    if (outside) note(key, line, 'value set outside this file');
    if (lines && /^[^a-z]*[A-Z][^a-z]*$/.test(key) && (seen.get(key) ?? seen.set(key, value).get(key)) !== value) reason = 'set twice with different values';
    if (reason) note(key, line, reason, findings);
  }
  const absent = required.filter((name) => !settings.some(([key]) => key === name || key.endsWith('.' + name)));
  for (const name of absent) note(name, 0, 'expected setting is absent', findings);
  if (!settings.length) note('', 0, 'no setting read', findings);
  if (!required.length) note('', 0, 'no expected setting given: absences not checked');
  return { ok: !findings.length, checked: settings.length, findings, skipped };
}

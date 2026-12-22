/**
 * Check a configuration file before it goes to production.
 *
 * Rung N0. Give it the text of a .env or INI file, or of a YAML or JSON file, plus
 * the names of the settings you expect. It reports expected settings it did not
 * find, empty values, example values left in, common secrets such as "admin" or
 * "secret1234", debug or development settings, a CORS or host list open to all,
 * certificate checks turned off, addresses of this machine, and a .env variable in
 * capitals given twice with two values. In YAML, a Compose "environment" or "args"
 * list and a Kubernetes "name/value" pair are read as variables.
 *
 * The report copies nothing from the file. Each item gives a line number, and a key
 * only when it is one of the names you passed; otherwise the key is empty. A JSON
 * file written on one line therefore says "line 1" each time.
 *
 * What it did not read or not fully check is under "skipped": a value set or
 * resolved elsewhere (${VAR}, valueFrom, env_file, a custom YAML tag), a line it
 * does not understand, the end of a file after a quote or a key block left open, a
 * file that does not parse. In ${VAR:-default}, the default is checked.
 *
 * "ok" means that none of these was found, not that the file is right. It knows
 * nothing of your servers: a wrong database name passes. An example password outside
 * its word list, a dangerous switch under a name it does not know, and a connection
 * without encryption (DB_SSL=false) pass too. It does not read code, nor the
 * variables that the server adds or replaces. A file whose first setting has "=" is
 * read line by line, without its sections. Past MAX_SETTINGS, the rest is not read,
 * and the report says so.
 */

import { LineCounter, Scalar, isAlias, isMap, isScalar, isSeq, parseAllDocuments } from 'yaml';

export const MAX_SETTINGS = 2_000;
const FIRST = /^(?:[ \t]*(?:[#;].*)?\n)*[ \t]*(\[[\w .-]+\]|(?:export |ENV )?[A-Za-z_][\w.-]*[ \t]*=)/;
const LINE = /^[ \t]*(?:[#;[].*|(?:(?:export|ENV)[ \t]+)?(?<key>[A-Za-z_][\w.-]*)[ \t]*=[ \t]*(?:"(?<double>[^"]*)"|'(?<single>[^']*)'|(?<bare>[^\n]*)).*|(?<other>\S.*))?$/gm;
const ELSEWHERE = /^\$\w+$|\$\{+[^}]*\}+|\{\{[^}]*\}\}|%env\([^)]*\)%/g; // "$VAR", "${VAR}", "{{ var }}", "%env(VAR)%"
const WEAK = '(password|passw0rd|p@ssw0rd|secret|admin|root|postgres|test|qwerty|azerty|123456)[_@.-]?[0-9]{0,8}!?';
const EXAMPLE = /change[-_ ]?(me|this)|replace[-_ ]?(me|this)|<[a-z _-]+>|^your[-_ ]|your[-_ ](api|secret|key|token|password)|insecure|x{6,}|^(todo|fixme|x{3,}|dummy|placeholder)$|(^|[/@.])example\.(com|org|net)\b/;

// "db.sslMode" gives db, ssl, mode.
const wordsOf = (key) => key.replace(/[a-z0-9](?=[A-Z])/g, '$&_').toLowerCase().match(/[^._/ -]+/g) ?? [];

// Why this setting should not go to production, or undefined.
function reasonFor(key, value) {
  const [words, leaf, v] = [wordsOf(key), wordsOf(key.slice(key.lastIndexOf('.') + 1)), value.trim().toLowerCase()];
  const [word, last, is] = [(...names) => names.some((name) => words.includes(name)), (...names) => names.some((name) => leaf.includes(name)), (...values) => values.includes(v)];
  const [on, off, cors] = [is('true', '1', 'yes', 'on'), is('false', '0', 'no', 'off'), word('cors', 'origin', 'origins')];
  return [
    ['empty value', is('', 'null', '~') && !word('volumes', 'networks', 'groups')],
    ['example value left in', EXAMPLE.test(v)],
    ['guessable secret', ((last('password', 'passwd', 'pwd', 'pass', 'passphrase', 'secret', 'token') || (last('key') && last('api', 'app', 'auth', 'access', 'private', 'jwt', 'encryption'))) && !last('name', 'file') && new RegExp('^' + WEAK + '$').test(v)) || new RegExp('://[^/@:]*:' + WEAK + '@').test(v)],
    ['debug or development setting is on', ((leaf.join() === 'enabled' ? word : last)('debug') && !last('no', 'disable') && on) || (leaf.join() === 'debug' && v && !off && !/^([[{$]|[^0-9]?[0-9])/.test(v)) || (last('env', 'environment', 'mode') && is('dev', 'development', 'debug')) || (last('env', 'environment') && is('local', 'test', 'testing')) || (word('level') && is('debug', 'trace'))],
    ['open to every origin or host', ((cors || (word('allowed') && word('hosts'))) && /(^|[,\s"'[])\*($|[,\s"'\]])/.test(v)) || (cors && (word('all') || leaf.at(-1) === 'origin') && on)],
    ['certificate check is off', (word('verify', 'unauthorized') && word('ssl', 'tls', 'reject') && (word('no', 'skip') ? on : off)) || v.includes('sslmode=disable') || (leaf.join('').endsWith('sslmode') && is('disable'))],
    ['address of this machine', !word('no', 'healthcheck', 'ports', 'bind', 'listen') && /(^|\/\/|@|,)[ "'[]*(localhost|127\.0\.0\.1|::1)([:/?,"'\] ]|$)/.test(v)],
  ].find(([, hit]) => hit)?.[0];
}

// Yields [key, line, value] for each YAML setting; null means "set or resolved elsewhere".
function* walk(item, path, doc, lineAt) {
  const node = isAlias(item) ? item.resolve(doc) : item;
  // An alias that names no anchor has no node: reading its range throws.
  const [line, last] = [lineAt((item && node.range)?.[0] ?? 0), path.slice(path.lastIndexOf('.') + 1)];
  const unset = ('.' + path).includes('.environment.') && (!node || (isScalar(node) && node.value === null)); // "environment: {DB_PASSWORD: }"
  if (['env_file', 'envFrom', 'valueFrom'].includes(last) || /^![^!]/.test(node?.tag ?? '') || unset) yield [path.replace(/\.valueFrom$/, ''), line, null];
  else if (isMap(node) && node.items.length) {
    const name = node.get('name', true); // a Kubernetes variable has "name", and "value" or "valueFrom"
    if (isScalar(name) && node.has('value')) yield* walk(node.get('value', true), name.source, doc, lineAt);
    else if (isScalar(name) && node.has('valueFrom')) yield [name.source, line, null];
    // "<<" merges another block; a "{{ template }}" has no plain key.
    else for (const { key, value } of node.items) yield* walk(value ?? Object.assign(new Scalar(null), { range: key.range }), key?.source === '<<' ? path : (path + '.' + (key?.source ?? 'valueFrom')).replace(/^\.+/, ''), doc, lineAt);
  } else if (isSeq(node) && node.items.length) {
    for (const child of node.items) { // "- DEBUG=true" in a Compose file
      const variable = isScalar(child) && (last === 'environment' || (last === 'args' && child.source.includes('='))) ? /^([^=]*)(?:=(.*))?$/s.exec(child.source) : null;
      yield* variable ? [[variable[1].trim(), lineAt(child.range[0]), variable[2] ?? null]] : walk(child, path, doc, lineAt);
    }
  } else yield [path, line, node?.items ? '[]' : node?.source ?? ''];
}

function* readLines(text, note, number = 1, end = 0) {
  for (const line of text.matchAll(LINE)) {
    [number, end] = [number + text.slice(end, line.index).split('\n').length - 1, line.index];
    const { key, double, single, bare, other } = line.groups;
    const value = double ?? single ?? (bare ?? '').split(/(?:^|\s)#/)[0].trim();
    if (other) note('', number, 'line not read');
    else if (bare && (/^["']/.test(bare) || (bare.includes('-----BEGIN') && !bare.includes('-----END')))) return note('', number, 'a quote or a key block is left open: the end was not read');
    else if (key) yield [key, number, value];
  }
}

function* readDocuments(text, lines = new LineCounter()) {
  const docs = parseAllDocuments(text, { uniqueKeys: false, lineCounter: lines });
  if (docs.some((doc) => doc.errors.length)) throw new Error('unreadable document');
  for (const doc of docs) for (const found of walk(doc.contents, '', doc, (offset) => lines.linePos(offset).line)) if (found[0]) yield found;
}

/**
 * "required" lists the setting names you expect; with an empty list, absences
 * are not checked.
 *
 * Returns {ok, checked, findings, skipped}; each item of the two lists is
 * {key, line, reason}. Line 0 means the whole file.
 */
export function checkConfig(input, required) {
  const [findings, skipped, seen] = [[], [], new Map()];
  const asks = (key) => (name) => ('.' + key).endsWith('.' + name);
  const note = (key, line, reason, found = skipped) => { found.push({ key: required.find(asks(key)) ?? '', line, reason }); };
  const text = input.replace(/^\u{FEFF}+/u, '').replace(/\r\n?/g, '\n');
  const byLine = FIRST.test(text);
  let settings = [];
  try { settings = (byLine ? readLines(text, note) : readDocuments(text)).take(MAX_SETTINGS + 1).toArray(); } catch { note('', 0, 'not valid YAML or JSON'); }
  if (settings.length > MAX_SETTINGS) { settings.pop(); note('', 0, 'too many settings: the end was not read', findings); }
  for (let [key, line, value] of settings) {
    // "${VAR:-default}" becomes its default; one default can hold another.
    for (let i = 0; value && i < 9; i += 1) value = value.replace(/\$\{[A-Za-z_][A-Za-z0-9_]*:?-([^${}]+)\}/g, (_, kept) => kept);
    const checked = value === null ? '$' : value.replace(ELSEWHERE, () => '$');
    if (checked !== value) note(key, line, 'not fully checked: the value is set or resolved elsewhere');
    const twice = byLine && /^[^a-z]*[A-Z][^a-z]*$/.test(key) && (seen.get(key) ?? seen.set(key, value).get(key)) !== value && !('\n' + text).includes('\n[');
    const reason = twice ? 'set twice with different values' : reasonFor(key, checked);
    if (reason) note(key, line, reason, findings);
  }
  for (const name of required) if (!settings.some(([key]) => asks(key)(name))) findings.push({ key: name, line: 0, reason: 'expected setting not found in what was read' });
  if (!settings.length) note('', 0, 'no setting read', findings);
  return { ok: !findings.length, checked: settings.length, findings, skipped };
}

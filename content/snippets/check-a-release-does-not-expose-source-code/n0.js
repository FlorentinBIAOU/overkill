/**
 * List what a release would expose, by reading the files that are about to go out.
 *
 * Rung N0. Point it at what really leaves: the built site folder, or the package
 * after unpacking it ("npm pack" then "tar -xzf", or an unzipped wheel). Reading
 * the source repository proves nothing: the build decides what goes out.
 *
 * It reports version control folders, environment files, files with a source
 * extension such as ".ts", and source maps, told apart by their content rather
 * than their name. A map with "sourcesContent" carries the original files word for
 * word; one without it still lists their names. Base64 maps written inside a ".js"
 * or ".css" file are decoded too. A file it did not read (too large, a link, no
 * permission) is reported, never passed over.
 *
 * An empty list means that none of these was found, not that nothing secret goes
 * out. It does not search for keys or passwords, and does not judge a readable
 * ".js" or ".py" file. It does not report backup copies or open archives. It does
 * not see links to a map stored elsewhere, nor a map a bundler wrote inside an
 * "eval" string. It does not decode an index map ("sections") or a map behind the
 * ")]}'" prefix: those are reported only when the file name ends in ".map". A
 * ".ts" video segment is reported as a source file.
 */

import { lstatSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const SOURCE = /\.(?:tsx?|jsx|mts|cts|vue|svelte|astro|coffee|scss|less)$/;
const DECLARATIONS = /\.d\.(?:ts|mts|cts)$/;
const TEMPLATES = /\.(?:example|sample|template)$/;
const VCS = new Set(['.git', '.hg', '.svn']);
export const MAX_BYTES = 20_000_000;

// What a source map carries, or null if these bytes are not one.
function mapReason(bytes) {
  const text = new TextDecoder().decode(bytes).trimStart();
  let doc = null;
  try { if (text.startsWith('{')) doc = JSON.parse(text); } catch { return null; }
  if (!Array.isArray(doc?.sources) || !('mappings' in doc)) return null;
  const carried = doc.sourcesContent?.some?.((c) => typeof c === 'string' && c.trim());
  return carried ? 'source map carrying original source' : 'source map without original source';
}

// Read the last "sourceMappingURL=data:" comment that ends a line.
function inlineReason(data) {
  for (const line of new TextDecoder().decode(data).split('\n').reverse()) {
    const at = line.lastIndexOf('sourceMappingURL=data:');
    const url = line.slice(at).trim().replace(/\*\/$/, '').trim();
    if (at < 0 || !/(?:\/\/|\/\*)#$/.test(line.slice(0, at).trimEnd()) || /[ "'`]/.test(url)) continue;
    const unread = 'inline source map that could not be read';
    try {
      return mapReason(Uint8Array.from(atob(url.split(';base64,')[1]), (c) => c.charCodeAt(0))) ?? unread;
    } catch {
      return unread; // not base64
    }
  }
  return null;
}

function reasonFor(name, data) {
  const env = name === '.env' || name.endsWith('.env') || (name.startsWith('.env.') && !TEMPLATES.test(name));
  if (env) return 'environment file';
  if (SOURCE.test(name) && !DECLARATIONS.test(name)) return 'source file, by its extension';
  if (data === null) return 'content not checked';
  const map = mapReason(data) ?? (name.endsWith('.map') ? 'map file that is not a readable source map' : null);
  return map ?? (/\.(?:js|mjs|cjs|css)$/.test(name) ? inlineReason(data) : null);
}

/**
 * "files" is a list of [path, content] pairs: a Uint8Array, or null if not read.
 *
 * Return { ok, checked, findings }, each finding being { path, reason }.
 */
export function inspectRelease(files) {
  const list = [...files];
  const found = new Map(list.length ? [] : [['', 'no file to check']]);
  for (const [path, data] of list) {
    const parts = path.split('/');
    const folder = parts.findIndex((part) => VCS.has(part.toLowerCase()));
    const reason = folder < 0 ? reasonFor(parts.at(-1).toLowerCase(), data) : 'version control data';
    // A version control folder is reported once, not once per file inside.
    if (reason) found.set(folder < 0 ? path : parts.slice(0, folder + 1).join('/'), reason);
  }
  const findings = [...found.keys()].sort().map((path) => ({ path, reason: found.get(path) }));
  return { ok: findings.length === 0, checked: list.length, findings };
}

// A link, a pipe, a file too large or closed to us: null, so it gets reported.
function read(path, maxBytes) {
  try {
    const info = lstatSync(path);
    return info.isFile() && info.size <= maxBytes ? readFileSync(path) : null;
  } catch {
    return null;
  }
}

/** Read a built folder or an unpacked package, then inspect it. Writes nothing. */
export function inspectDirectory(root, maxBytes = MAX_BYTES) {
  const files = [];
  const walk = (prefix) => {
    let entries = [];
    try { entries = readdirSync(join(root, prefix), { withFileTypes: true }); }
    catch { files.push([prefix.slice(0, -1) || '.', null]); }
    for (const entry of entries) {
      const path = prefix + entry.name;
      if (!entry.isDirectory()) files.push([path, read(join(root, path), maxBytes)]);
      else if (VCS.has(entry.name.toLowerCase())) files.push([`${path}/`, null]);
      else walk(`${path}/`);
    }
  };
  walk('');
  return inspectRelease(files);
}

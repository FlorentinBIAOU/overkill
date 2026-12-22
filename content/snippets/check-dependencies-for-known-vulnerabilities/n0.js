/**
 * Ask OSV whether the versions a project pins have a published vulnerability.
 *
 * Rung N0. The list is read from the file that fixes the versions, a
 * requirements.txt written with `==` or an npm package-lock.json (lockfileVersion 2
 * or 3), and sent to OSV.dev, which gathers the advisories of GitHub, PyPA and
 * others. No version is compared here: each ecosystem orders them its own way, 4.2.9
 * comes before 4.2.28 although text sorts it after, and OSV applies the right order.
 *
 * "Nothing found" and "not looked at" are kept apart. A line that does not pin one
 * version with `==`, a local folder, a file that cannot be read, a service that does
 * not answer: each is listed in `skipped`, and the decision is then never
 * "none-reported". An advisory already found is kept. For a requirements.txt,
 * `skipped` gives the number of the line where the requirement starts.
 *
 * In a package-lock.json, an npm registry is recognised by the shape of the address,
 * ending in name/-/name-version.tgz, whatever the host. Any other address is listed as
 * "address-not-recognised": that covers git, an archive from GitLab or GitHub, and also
 * a registry with addresses of its own, such as GitHub Packages. Look those up by hand.
 * An entry with no address at all is checked under its name.
 *
 * An empty answer from OSV is not proof of anything. It is the same for a version
 * without a published flaw, for a name OSV has no record of, and for a fork
 * published under another name: `pillow-simd` comes back empty where `pillow` at
 * the same version does not. Code copied into your repository, and libraries
 * installed by the operating system, are not in these files at all.
 *
 * `ids` are advisory identifiers, not a count of flaws: one flaw often carries a
 * GHSA and a PYSEC entry. Read each at https://osv.dev/vulnerability/ followed by
 * the identifier, which also says which versions fix it. For that in bulk, for
 * yarn, pnpm or Poetry files and for ignore lists, install a tool: osv-scanner,
 * pip-audit or npm audit.
 *
 * The names and versions leave your machine, internal package names included.
 */

export const BATCH = 1000; // OSV refuses a larger request
export const MAX_PAGES = 10;

const PIN = /^([A-Za-z0-9][A-Za-z0-9._-]*)\s*(?:\[[^\]]*\]\s*)?==\s*([A-Za-z0-9.+!_-]+)(?:\s*;.*|(?:\s+--hash=\S+)+)?$/;
// The address of an npm registry archive: .../name/-/name-1.2.3.tgz, the name with or without its @scope.
const TARBALL = /^https?:\/\/[^?#]*?\/((?:@[^/?#]+\/)?[^/?#]+)\/-\/(?:@[^/?#]+\/)?([^/?#]+)\.tgz(?:[?#].*)?$/;
// A version OSV can order. Anything else would be compared as who knows what.
const VERSION = {
  PyPI: /^v?(\d+!)?\d+(\.\d+)*([._-]?(a|b|c|rc|alpha|beta|pre|preview|post|dev)[._-]?\d*)*(\+[a-z0-9.]+)?$/i,
  npm: /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?(\+[0-9A-Za-z.-]+)?$/,
};

async function postJson(queries) {
  const response = await fetch('https://api.osv.dev/v1/querybatch', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ queries }), signal: AbortSignal.timeout(20_000) });
  if (!response.ok) throw new Error(`OSV answered ${response.status}`);
  return response.json();
}

function readRequirements(text) {
  const [packages, skipped] = [[], []];
  let following = 1;
  // A backslash carries on to the next line (pip-compile hashes), except in a comment line, as in pip.
  for (const block of text.replace(/^[ \t]*#.*/gm, '').split(/(?<!\\)(?<!\\\r)\n/)) {
    const [number, line] = [following, block.replace(/\\\r?\n/g, ' ').replace(/(^|\s)#.*/, '').trim()];
    following += block.split('\n').length;
    const pin = PIN.exec(line);
    if (pin) packages.push(['PyPI', pin[1], pin[2]]);
    // the line itself may hold a password in a URL: only its number
    else if (line) skipped.push({ entry: `line ${number}`, reason: 'not-an-exact-pin' });
  }
  return [packages, skipped];
}

function readPackageLock(text) {
  const [packages, skipped] = [[], []];
  let entries;
  try { entries = JSON.parse(text).packages; } catch { entries = null; }
  if (!entries || typeof entries !== 'object') return [[], [{ entry: 'file', reason: 'file-not-read' }]];
  for (const [path, entry] of Object.entries(entries).filter(([key]) => key)) { // "" is the project itself
    const [name, version] = [entry?.name || path.split('node_modules/').at(-1), entry?.version || ''].map(String);
    const address = String(entry?.resolved || '').replace(/%2f/gi, '/').replaceAll('%40', '@');
    const [, owner, archive] = TARBALL.exec(address) ?? [];
    const recognised = owner === name && archive === `${name.split('/').at(-1)}-${version}`;
    if (!path.includes('node_modules/') || entry?.link) skipped.push({ entry: path, reason: 'local-folder' });
    else if (address && !recognised) skipped.push({ entry: path, reason: 'address-not-recognised' });
    else packages.push(['npm', name, version]);
  }
  return [packages, skipped];
}

export async function checkDependencies(input, fetchBatch = postJson) {
  const text = String(input).replace(/^\u{feff}/u, '');
  const [packages, skipped] = (/^[ \t\r\n]*\{/.test(text) ? readPackageLock : readRequirements)(text);
  const skip = ([, name, version], reason) => skipped.push({ entry: `${name} ${version}`.trim(), reason });
  let [queue, found, checked] = [[], new Map(), 0];
  for (const key of new Map(packages.map((p) => [p.join(' '), p])).values()) {
    if (VERSION[key[0]].test(key[2])) queue.push([key, { package: { ecosystem: key[0], name: key[1] }, version: key[2] }, 1]);
    else skip(key, 'version-not-readable');
  }

  while (queue.length) {
    const chunk = queue.splice(0, BATCH);
    let pages;
    try {
      const { results } = await fetchBatch(chunk.map(([, query]) => query));
      if (results.length !== chunk.length) throw new Error('one answer per question expected');
      pages = results.map((r) => [(r.vulns ?? []).map((v) => v.id), r.next_page_token]);
    } catch { // an outage is never a clean result
      for (const [key] of chunk) skip(key, 'service-not-read');
      continue;
    }
    chunk.forEach(([key, query, page], i) => {
      const [ids, token] = pages[i];
      found.set(key, [...(found.get(key) ?? []), ...ids]);
      if (!token) checked += 1;
      else if (page < MAX_PAGES) queue.push([key, { ...query, page_token: token }, page + 1]);
      else skip(key, 'answer-incomplete');
    });
  }

  const affected = [...found].filter(([, ids]) => ids.length).map(([[, name, version], ids]) => ({ name, version, ids }));
  if (!packages.length && !skipped.length) skipped.push({ entry: 'file', reason: 'no-package-read' });
  const decision = affected.length ? 'affected' : skipped.length ? 'incomplete' : 'none-reported';
  return { decision, checked, affected, skipped };
}

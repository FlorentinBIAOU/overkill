/**
 * Look a suggested package up in its registry before anyone installs it.
 *
 * Rung N0. An assistant can name a package that does not exist, and the command
 * it writes looks like any other. Existence settles half of the question: npm
 * and PyPI are the authority on what they hold, and both answer without an
 * account. It settles only half, because anybody can publish an invented name
 * once models are known to repeat it. So this reads what a registry records and
 * a newcomer cannot backdate: the day of the first release still on offer, the
 * number of releases, and whether the project was withdrawn or deprecated.
 *
 * The first release is taken from the releases that can still be installed, not
 * from npm's `created` field, which outlives an unpublished package. When npm has
 * put an empty version in the place of a package it removed, as it did for
 * `crossenv` in 2017, there is nothing to install.
 *
 * A name one keystroke away from a package you already use is sent to a person
 * as well. That catches `loadsh`, and few invented names: in the USENIX study
 * most were nowhere near a real one. It also questions `preact` if you use
 * `react`.
 *
 * What this does not do is read the package. "no-objection" means that none of
 * these checks fired, not that the code is safe or that it is the library you
 * meant. It does not look at the age of the latest version either: pip, uv and
 * recent versions of npm have a setting for that, and it covers dependencies
 * too.
 */

// Under ninety days, or under three releases, a person looks. Neither number
// comes from a standard: they are where a young, honest package pays with one
// human glance. Raise them if your assistant never searches the web.
export const MIN_AGE_DAYS = 90;
export const MIN_RELEASES = 3;
export const MAX_NAME = 214; // npm's own limit, applied to both

// A bare name, nothing else. `react@18`, `uvicorn[standard]`, a URL or an
// option is refused rather than trimmed: the part removed is a part unchecked.
const NAME = {
  npm: /^(?:@[A-Za-z0-9][A-Za-z0-9._~-]*\/)?[A-Za-z0-9][A-Za-z0-9._~-]*$/,
  pypi: /^[A-Za-z0-9](?:[A-Za-z0-9._-]*[A-Za-z0-9])?$/,
};
const URLS = { npm: 'https://registry.npmjs.org/{}', pypi: 'https://pypi.org/simple/{}/' };
const ACCEPT = { npm: 'application/json', pypi: 'application/vnd.pypi.simple.v1+json' };

/** The registry's answer, or null when it says the name is unknown. */
async function fetchJson(url, accept) {
  const response = await fetch(url, { headers: { Accept: accept }, signal: AbortSignal.timeout(10_000) });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`registry answered ${response.status}`);
  return response.json();
}

// What npm publishes in the place of a package it removed. When it is the latest
// version, that is what an install would fetch: nothing.
const PLACEHOLDER = /^0\.0\.\d+-security/;

function readNpm(document) {
  // An answer without a name is not a package document.
  if (typeof document.name !== 'string') throw new TypeError('not a package document');
  const versions = document.versions ?? {};
  const latest = document['dist-tags']?.latest ?? '';
  const dates = PLACEHOLDER.test(latest) ? [] : Object.keys(versions).map((v) => document.time[v]);
  return [dates, dates.length, Boolean(versions[latest]?.deprecated)];
}

function readPypi(document) {
  // A yanked file is one pip ignores unless its exact version is asked for.
  const dates = document.files.filter((f) => !f.yanked).map((f) => f['upload-time']);
  const status = document['project-status']?.status;
  return [dates, document.versions.length, ['archived', 'deprecated'].includes(status)];
}

/** PyPI ignores case and separators, npm does not. */
const canonical = (name, registry) => (registry === 'pypi' ? name.toLowerCase().replace(/[-_.]+/g, '-') : name);

/** Lower case, no separators: `@babel/core` and `babel-core` come out equal. */
const squash = (name) => name.toLowerCase().replace(/[-_.@/]/g, '');

/** Equal, or one letter added, dropped, changed, or swapped with the next. */
export function oneSlipApart(a, b) {
  while (a && b && a[0] === b[0]) [a, b] = [a.slice(1), b.slice(1)];
  while (a && b && a.at(-1) === b.at(-1)) [a, b] = [a.slice(0, -1), b.slice(0, -1)];
  return Math.max(a.length, b.length) <= 1 || (a.length === 2 && a === [...b].reverse().join(''));
}

function nearestKnown(name, registry, known) {
  if (known.some((other) => canonical(other, registry) === canonical(name, registry))) return null;
  // Under five letters everything is close to everything: `next` and `nuxt`.
  const short = squash(name);
  return known.find((other) => Math.min(short.length, squash(other).length) >= 5
    && oneSlipApart(short, squash(other))) ?? null;
}

/** Whole calendar days in UTC, NaN when either date cannot be read. */
const daysBetween = (from, to) => (Date.parse(to.slice(0, 10)) - Date.parse(from.slice(0, 10))) / 86_400_000;

/**
 * Say whether a suggested name can be installed without a second look.
 *
 * `decision` is "missing" (nothing to install under that name), "unchecked"
 * (the name or the registry could not be read), "review" (a person looks first)
 * or "no-objection". Only the last one lets an automated install go on.
 *
 * `known` is the list of packages you already use, from your lock file. Pass an
 * empty list to skip the comparison: it is never skipped without you.
 */
export async function checkPackage(name, registry, known, { today = new Date().toISOString(), fetchDocument = fetchJson } = {}) {
  if (!Object.hasOwn(NAME, registry) || !Array.isArray(known) || Number.isNaN(daysBetween(today, today))) {
    throw new RangeError('registry is npm or pypi, known is a list of names, today is a date');
  }
  if (typeof name !== 'string' || name.length > MAX_NAME || !NAME[registry].test(name)) {
    return report('unchecked', ['not-a-bare-package-name']);
  }

  let dates, first, age, releases, deprecated;
  try {
    const path = canonical(name, registry).replace('/', '%2F');
    const document = await fetchDocument(URLS[registry].replace('{}', path), ACCEPT[registry]);
    if (document === null) return report('missing', ['not-in-registry']);
    [dates, releases, deprecated] = registry === 'npm' ? readNpm(document) : readPypi(document);
    if (!dates.length) return report('missing', ['no-release-to-install']);
    first = dates.sort()[0].slice(0, 10);
    age = daysBetween(first, today);
    if (dates.includes(undefined) || Number.isNaN(age)) throw new TypeError('a release without a date');
  } catch { // an outage is never an approval
    return report('unchecked', ['registry-not-read']);
  }

  const near = nearestKnown(name, registry, known);
  const checks = {
    'first-release-recent': age < MIN_AGE_DAYS,
    'few-releases': releases < MIN_RELEASES,
    'deprecated-or-archived': deprecated,
    'close-to-known-name': near !== null,
  };
  const reasons = Object.keys(checks).filter((reason) => checks[reason]);
  return report(reasons.length ? 'review' : 'no-objection', reasons, first, age, releases, near);
}

function report(decision, reasons, firstRelease = null, ageDays = null, releases = null, near = null) {
  return { decision, reasons, firstRelease, ageDays, releases, near };
}

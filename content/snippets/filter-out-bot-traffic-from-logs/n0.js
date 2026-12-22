/**
 * Take the robot traffic out of an access log before counting page views.
 *
 * Level N0. A visitor is one address with one user agent. It is removed when its
 * name is on a list, or for what it did: no name sent, only HEAD requests,
 * robots.txt asked for and no static file loaded, or five pages or more with no
 * static file loaded and no referrer. This is for a statistic: nothing is blocked,
 * and an impostor claiming to be a search engine is a robot here too. No dependency.
 *
 * `log` is the text of a log in the "combined" format of Apache and nginx.
 *
 * It also removes some people. From five pages: a reader whose browser kept the
 * files in its cache, if your site sends no referrer (Referrer-Policy:
 * no-referrer); an app calling your API with GET, even through a library such as
 * okhttp, which is left off the list because real apps use it. From one page: that
 * same reader, if they also opened robots.txt. Every visitor comes with its
 * reason: read the removed ones before trusting the total.
 *
 * Robots it counts: a name missing from the list, or a browser's name, when the
 * robot loads a file, sends a referrer, or reads fewer than five pages.
 *
 * The default list is short. Pass `agents`, a list of regular expressions matched
 * ignoring case, to use a maintained one instead (the "pattern" fields of
 * crawler-user-agents, for instance; that list was not run here).
 *
 * A page is a GET answered 200 or 304 whose path does not end like a static file.
 * The ending alone decides: a PDF, a feed or an API call counts as a page, and a
 * page called /wiki/node.js does not. Pass `files`, lower-case endings, to change
 * that. A file counts as loaded when the server answered 200, 206 or 304, not when
 * it was missing or moved.
 *
 * The caller's part: keep the static files in the log. When none was loaded, the
 * rule on five pages is not applied and `filesLogged` says so; the rule on
 * robots.txt still is. If a CDN serves most of them, the readers whose files went
 * there can be removed like the ones above.
 *
 * The time taken grows with the number of lines, and with the number of different
 * names times the length of `agents`. The speed class on the page is for about a
 * hundred thousand lines and the default list. The whole text sits in memory: pass
 * a bigger log one day at a time.
 */
const LINE = /^([^ ]+) [^ ]+ [^ ]+ \[[^\]]*\] "([A-Z]+) ([^ "]+)[^"]*" ([0-9]{3}) [^ ]+ "((?:[^"\\]|\\.)*)" "((?:[^"\\]|\\.)*)"/;
export const AGENTS = [
  '(?<!cu)bot', 'crawl', 'spider', 'slurp', 'facebookexternalhit', '^whatsapp/',
  'headlesschrome', '^curl/', '^wget/', 'python-requests', 'python-httpx', 'aiohttp',
  'go-http-client', 'libwww', 'scrapy', 'uptime', 'healthchecker', 'kube-probe', 'zgrab',
  '^java/', 'feedly', 'zabbix', 'python-urllib', 'googleother', 'mediapartners-google',
  'chatgpt-user', 'statuscake',
];
export const FILES = [
  '.css', '.js', '.mjs', '.map', '.wasm', '.webmanifest', '/manifest.json',
  '.png', '.jpg', '.jpeg', '.gif', '.svg', '.webp', '.avif', '.bmp', '.ico',
  '.woff', '.woff2', '.ttf', '.otf', '.eot',
  '.mp4', '.m4v', '.mov', '.webm', '.ogv', '.mp3', '.m4a', '.ogg', '.wav', '.vtt',
];
const SILENT = 5; // pages with no file and no referrer before a visitor is removed
const LONGEST = 16000; // characters; a longer line is reported, not read
const BOM = String.fromCharCode(0xfeff);

export function splitTraffic(log, { agents = AGENTS, files = FILES } = {}) {
  const known = agents.map((pattern) => new RegExp(pattern, 'i'));
  const visitors = new Map();
  let unreadable = 0;
  let filesLogged = false;
  for (const line of (log.startsWith(BOM) ? log.slice(1) : log).split('\n')) {
    if (line === '' || line === '\r') continue;
    const match = line.length <= LONGEST ? LINE.exec(line) : null;
    if (!match) {
      unreadable += 1;
      continue;
    }
    const [, address, method, target, status, referrer, agent] = match;
    const key = JSON.stringify([address, agent]);
    if (!visitors.has(key)) {
      visitors.set(key, { address, agent, pages: 0, files: 0, heads: 0, requests: 0, robots: false, referred: false });
    }
    const seen = visitors.get(key);
    seen.requests += 1;
    if (method === 'HEAD') seen.heads += 1;
    seen.referred ||= referrer !== '' && referrer !== '-';
    const path = target.split('?')[0].split('#')[0].toLowerCase();
    if (path === '/robots.txt') seen.robots = true;
    else if (method !== 'GET' || !['200', '206', '304'].includes(status)) continue; // missing, moved or refused: nothing was loaded
    else if (files.some((ending) => path.endsWith(ending))) {
      seen.files += 1;
      filesLogged = true;
    } else if (status !== '206') seen.pages += 1;
  }
  // Each different name is compared with the list once, however many visitors share it.
  const names = new Set([...visitors.values()].map((seen) => seen.agent));
  const listed = new Set([...names].filter((name) => known.some((pattern) => pattern.test(name))));
  const rows = [...visitors.values()].map((seen) => {
    const reason = why(seen, listed, filesLogged);
    return { address: seen.address, agent: seen.agent, pages: seen.pages,
      robot: reason !== null, reason: reason ?? 'nothing marks it as a robot' };
  });
  const total = (robot) => rows.filter((r) => r.robot === robot).reduce((sum, r) => sum + r.pages, 0);
  return { pages: { kept: total(false), removed: total(true) }, visitors: rows, unreadable, filesLogged };
}

function why(seen, listed, filesLogged) {
  if (seen.agent === '' || seen.agent === '-') return 'sends no user agent';
  if (listed.has(seen.agent)) return 'name on the list of robots';
  if (seen.heads === seen.requests) return 'only HEAD requests';
  if (seen.files) return null;
  if (seen.robots) return 'asked for robots.txt and loaded no static file';
  if (filesLogged && seen.pages >= SILENT && !seen.referred) return 'several pages, no static file loaded, no referrer';
  return null;
}

/**
 * Take the robot traffic out of an access log before counting page views.
 *
 * Level N0. A visitor is one address with one user agent. It is removed when its
 * name is on a list, or when its behaviour is not a browser's: no name at all,
 * only HEAD requests, robots.txt read and nothing to display loaded, or several
 * pages with no style sheet, script or image and no referrer. This is for a
 * statistic: nothing is blocked, and an impostor claiming to be a search engine
 * is a robot here too. No dependency.
 *
 * `log` is the text of a log in the "combined" format of Apache and nginx.
 *
 * The default list is short. Pass `agents`, a list of regular expressions matched
 * ignoring case, to use a maintained one instead (the "pattern" fields of
 * crawler-user-agents, for instance; that list was not run here). HTTP libraries
 * that real apps also use, such as okhttp, are not on the default list.
 *
 * The caller's part: keep the static files in the log. When it holds none, the
 * rule on pages without files is not applied and `filesLogged` says so. If a CDN
 * serves them elsewhere while a few still reach this log, that rule is weaker.
 * A path that is not a static file counts as a page, an API call included.
 *
 * Not seen: a robot that gives a browser's name and loads the files, or sends a
 * referrer, or reads fewer than five pages per address.
 */
const LINE = /^([^ ]+) [^ ]+ [^ ]+ \[[^\]]*\] "([A-Z]+) ([^ "]+)[^"]*" ([0-9]{3}) [^ ]+ "((?:[^"\\]|\\.)*)" "((?:[^"\\]|\\.)*)"/;
export const AGENTS = [
  '(?<!cu)bot', 'crawl', 'spider', 'slurp', 'facebookexternalhit', '^whatsapp/',
  'headlesschrome', '^curl/', '^wget/', 'python-requests', 'python-httpx', 'aiohttp',
  'go-http-client', 'libwww', 'scrapy', 'uptime', 'healthchecker', 'kube-probe', 'zgrab',
  '^java/', 'feedly', 'zabbix',
];
const FILES = /\.(css|js|mjs|png|jpg|jpeg|gif|svg|webp|avif|ico|woff|woff2)$/;
const SILENT = 5; // pages with no file and no referrer before behaviour counts
const LONGEST = 16000; // characters; a longer line is reported, not read
const BOM = String.fromCharCode(0xfeff);

export function splitTraffic(log, { agents = AGENTS } = {}) {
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
    const path = target.split('?')[0].split('#')[0].toLowerCase();
    if (path === '/robots.txt') seen.robots = true;
    else if (FILES.test(path)) {
      seen.files += 1;
      filesLogged = true;
    } else if (method === 'GET' && (status === '200' || status === '304')) {
      seen.pages += 1;
      seen.referred ||= referrer !== '' && referrer !== '-';
    }
  }
  const rows = [...visitors.values()].map((seen) => {
    const reason = why(seen, known, filesLogged);
    return { address: seen.address, agent: seen.agent, pages: seen.pages,
      robot: reason !== null, reason: reason ?? 'nothing marks it as a robot' };
  });
  const total = (robot) => rows.filter((r) => r.robot === robot).reduce((sum, r) => sum + r.pages, 0);
  return { pages: { kept: total(false), removed: total(true) }, visitors: rows, unreadable, filesLogged };
}

function why(seen, known, filesLogged) {
  if (seen.agent === '' || seen.agent === '-') return 'sends no user agent';
  if (known.some((pattern) => pattern.test(seen.agent))) return 'name on the list of robots';
  if (seen.heads === seen.requests) return 'only HEAD requests';
  if (seen.files) return null;
  if (seen.robots) return 'read robots.txt and loaded no static file';
  if (filesLogged && seen.pages >= SILENT && !seen.referred) return 'several pages, no static file, no referrer';
  return null;
}

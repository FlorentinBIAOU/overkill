/**
 * Say which AI bots a robots.txt file lets in, page by page.
 *
 * Rung N0. Give it the text of the file served at "/robots.txt" and the paths you
 * care about. It reads the groups and the priorities of RFC 9309: the groups that
 * name a bot are merged, "*" applies only to a bot that no group names, the longest
 * matching rule wins and Allow wins a tie. Applebot, when not named, follows the
 * Googlebot group, as Apple writes.
 *
 * The bot names come from each vendor's documentation, read on 2026-12-22. A bot
 * missing from the table is not reported: pass your own table. "may_ignore" marks
 * the user-triggered bots whose vendor writes that the rules may not apply, or that
 * the bot generally ignores them.
 *
 * It fetches nothing. It does not know the HTTP status of the file, your firewall,
 * your CDN, or whether a visitor is the bot it claims to be. A robots.txt file
 * belongs to one host: check each subdomain with its own file. It reads the whole
 * file, while Google ignores what follows the first 500 KiB. Amzn-SearchBot is not
 * in the table: Amazon says that, when not named, it follows the rules given to
 * other search bots. Training preferences ("Content-Usage" lines,
 * "__usage_ai-training" groups) are not evaluated.
 * 
 * Lines it did not read in full are listed, twenty at most. "User-agent: GPTBot,
 * ClaudeBot" is one: only GPTBot is read there, each bot needs its own line. A group
 * that holds nothing but Crawl-delay is merged with the group that follows it.
 */

// Read in each vendor's documentation on 2026-12-22. "control" names fetch
// nothing: they only say how pages fetched by another crawler may be used.
const USES = {
  training: 'GPTBot ClaudeBot meta-externalagent Amazonbot MistralAI-Training',
  search: 'OAI-SearchBot Claude-SearchBot PerplexityBot Applebot meta-webindexer MistralAI-Index',
  user: 'ChatGPT-User Claude-User Perplexity-User meta-externalfetcher Amzn-User MistralAI-User',
  control: 'Google-Extended Applebot-Extended', dataset: 'CCBot',
};
export const BOTS = Object.fromEntries(Object.entries(USES).flatMap(([use, names]) => names.split(' ').map((bot) => [bot, use])));
const MAY_IGNORE = ['ChatGPT-User', 'Perplexity-User', 'meta-externalfetcher', 'Amzn-User'];

/** Write a path one way only, so that "é" and "%c3%a9" compare equal. */
function normalise(value) {
  const encode = (c) => [...new TextEncoder().encode(c)].map((b) => '%' + b.toString(16).toUpperCase().padStart(2, '0')).join('');
  return value.replace(/%([0-9A-Fa-f]{2})|[^!-~]/gu, (match, hex) => {
    if (hex === undefined) return encode(match);
    const char = String.fromCharCode(parseInt(hex, 16));
    return /[A-Za-z0-9._~-]/.test(char) ? char : '%' + hex.toUpperCase();
  });
}

/** "*" is any run of characters, a final "$" is the end. No backtracking. */
function matches(pattern, path) {
  // NUL, which no normalised path holds, stands for the end of the path.
  const [head, ...parts] = (pattern.endsWith('$') ? pattern.slice(0, -1) + '\0' : pattern).split('*');
  const target = path + '\0';
  if (!target.startsWith(head)) return false; // the first piece is anchored
  let position = head.length;
  for (const part of parts) {
    const found = target.indexOf(part, position);
    if (found < 0) return false;
    position = found + part.length;
  }
  return true;
}

function parse(text) {
  const [groups, ignored] = [new Map(), []];
  let [agents, inRules] = [[], false];
  text.split(/\r\n|\r|\n/).forEach((raw, index) => {
    const line = raw.split('#')[0].trim();
    const colon = line.indexOf(':');
    const field = colon < 0 ? '' : line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();
    let reason = null;
    if (field === 'user-agent') {
      if (inRules) [agents, inRules] = [[], false];
      const token = value.match(/^(?:\*(?!\S)|[A-Za-z_-]+)/)?.[0].toLowerCase();
      agents.push(token ?? '');
      if (!groups.has(agents.at(-1))) groups.set(agents.at(-1), []);
      if (!/^(\*|[A-Za-z_-]+(\/[A-Za-z0-9._-]*)?)$/.test(value)) reason = 'User-agent name missing or not read in full';
    } else if (field === 'allow' || field === 'disallow') {
      inRules = true;
      if (!agents.length) reason = 'rule before any User-agent';
      else if (value && !'/*'.includes(value[0])) reason = 'path does not start with / or *';
      else if (value) {
        const rule = [normalise(value), field === 'allow', (field === 'allow' ? 'Allow: ' : 'Disallow: ') + value];
        for (const agent of agents) groups.get(agent).push(rule);
      }
    } else if (line && field !== 'sitemap' && field !== 'crawl-delay') reason = 'line not understood';
    if (reason && ignored.length < 20) ignored.push({ line: index + 1, reason });
  });
  return { groups, ignored };
}

function decide(rules, path) {
  const refusal = { path, allowed: null, rule: null, reason: 'not a path: it must start with /' };
  if (typeof path !== 'string' || !path.startsWith('/')) return refusal;
  const target = normalise(path.split('#')[0]);
  const found = target === '/robots.txt' ? [] : rules.filter(([pattern]) => matches(pattern, target));
  const [, allow, rule] = found.sort((a, b) => b[0].length - a[0].length || b[1] - a[1])[0] ?? [null, true, null];
  return { path, allowed: allow, rule };
}

/** Return { bots, warnings, ignored } for one robots.txt file. */
export function auditRobots(input, paths = ['/'], bots = BOTS) {
  const text = input.startsWith(String.fromCharCode(0xfeff)) ? input.slice(1) : input;
  if (text.trimStart().startsWith('<')) return { bots: [], warnings: ['this is a web page, not a rules file'], ignored: [] };
  const [{ groups, ignored }, decided] = [parse(text), new Map()]; // the bots of one group get the same answers
  const report = Object.entries(bots).map(([bot, use]) => {
    const key = [bot.toLowerCase(), bot === 'Applebot' ? 'googlebot' : '*'].find((k) => groups.has(k)) ?? '*';
    if (!decided.has(key)) decided.set(key, paths.map((path) => decide(groups.get(key) ?? [], path)));
    return { bot, use, group: groups.has(key) ? key : null, may_ignore: MAY_IGNORE.includes(bot), pages: decided.get(key).map((page) => ({ ...page })) };
  });
  return { bots: report, warnings: [], ignored };
}

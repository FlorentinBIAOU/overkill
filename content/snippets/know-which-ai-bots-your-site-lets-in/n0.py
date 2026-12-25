"""
Say which AI bots a robots.txt file lets in, page by page.

Rung N0. Give it the text of the file served at "/robots.txt" and the paths you
care about. It reads the groups and the priorities of RFC 9309: the groups that
name a bot are merged, "*" applies only to a bot that no group names, the longest
matching rule wins and Allow wins a tie. Applebot, when not named, follows the
Googlebot group, as Apple writes.

The bot names come from each vendor's documentation, read on 2026-12-22. A bot
missing from the table is not reported: pass your own table. "may_ignore" marks
the user-triggered bots whose vendor writes that the rules may not apply, or that
the bot generally ignores them.

It fetches nothing. It does not know the HTTP status of the file, your firewall,
your CDN, or whether a visitor is the bot it claims to be. A robots.txt file
belongs to one host: check each subdomain with its own file. It reads the whole
file, while Google ignores what follows the first 500 KiB. Amzn-SearchBot is not
in the table: Amazon says that, when not named, it follows the rules given to
other search bots. Training preferences ("Content-Usage" lines,
"__usage_ai-training" groups) are not evaluated.

Lines it did not read in full are listed, twenty at most. "User-agent: GPTBot,
ClaudeBot" is one: only GPTBot is read there, each bot needs its own line. A group
that holds nothing but Crawl-delay is merged with the group that follows it.
"""

import re

# Read in each vendor's documentation on 2026-12-22. "control" names fetch
# nothing: they only say how pages fetched by another crawler may be used.
USES = {
    "training": "GPTBot ClaudeBot meta-externalagent Amazonbot MistralAI-Training",
    "search": "OAI-SearchBot Claude-SearchBot PerplexityBot Applebot meta-webindexer MistralAI-Index",
    "user": "ChatGPT-User Claude-User Perplexity-User meta-externalfetcher Amzn-User MistralAI-User",
    "control": "Google-Extended Applebot-Extended", "dataset": "CCBot",
}
BOTS = {bot: use for use, names in USES.items() for bot in names.split()}
MAY_IGNORE = ("ChatGPT-User", "Perplexity-User", "meta-externalfetcher", "Amzn-User")


def _normalise(value):
    """Write a path one way only, so that "é" and "%c3%a9" compare equal."""
    def fix(match):
        if match[1] is None:
            return "".join("%%%02X" % byte for byte in match[0].encode("utf-8", "replace"))
        char = chr(int(match[1], 16))
        return char if re.fullmatch(r"[A-Za-z0-9._~-]", char) else "%" + match[1].upper()
    return re.sub(r"%([0-9A-Fa-f]{2})|[^!-~]", fix, value)


def _matches(pattern, path):
    """"*" is any run of characters, a final "$" is the end. No backtracking."""
    # A character no normalised path holds stands for the end of the path.
    head, *parts = re.sub(r"\$\Z", chr(0), pattern).split("*")
    path += chr(0)
    if not path.startswith(head):
        return False
    position = len(head)
    for part in parts:
        found = path.find(part, position)
        if found < 0:
            return False
        position = found + len(part)
    return True


def _parse(text):
    groups, ignored, agents, in_rules = {}, [], [], False
    for number, raw in enumerate(re.split(r"\r\n|\r|\n", text), 1):
        line = raw.split("#")[0].strip()
        field, colon, value = (part.strip() for part in line.partition(":"))
        field, reason = field.lower() if colon else "", None
        if field == "user-agent":
            if in_rules:
                agents, in_rules = [], False
            token = re.match(r"\*(?!\S)|[A-Za-z_-]+", value)
            agents.append(token[0].lower() if token else "")
            groups.setdefault(agents[-1], [])
            if not re.fullmatch(r"\*|[A-Za-z_-]+(/[A-Za-z0-9._-]*)?", value):
                reason = "User-agent name missing or not read in full"
        elif field in ("allow", "disallow"):
            in_rules = True
            if not agents:
                reason = "rule before any User-agent"
            elif value and value[0] not in "/*":
                reason = "path does not start with / or *"
            elif value:
                for agent in agents:
                    groups[agent].append((_normalise(value), field == "allow", field.title() + ": " + value))
        elif line and field not in ("sitemap", "crawl-delay"):
            reason = "line not understood"
        if reason and len(ignored) < 20:
            ignored.append({"line": number, "reason": reason})
    return groups, ignored


def _decide(rules, path):
    if not isinstance(path, str) or not path.startswith("/"):
        return {"path": path, "allowed": None, "rule": None, "reason": "not a path: it must start with /"}
    target = _normalise(path.split("#")[0])
    found = [] if target == "/robots.txt" else [r for r in rules if _matches(r[0], target)]
    _, allow, rule = max(found, key=lambda r: (len(r[0]), r[1]), default=(None, True, None))
    return {"path": path, "allowed": allow, "rule": rule}


def audit_robots(text, paths=("/",), bots=BOTS):
    """Return {"bots", "warnings", "ignored"} for one robots.txt file."""
    text = text.removeprefix(chr(0xFEFF))  # byte order mark
    if text.lstrip().startswith("<"):
        return {"bots": [], "warnings": ["this is a web page, not a rules file"], "ignored": []}
    (groups, ignored), report, decided = _parse(text), [], {}
    for bot, use in bots.items():
        key = next((k for k in (bot.lower(), "googlebot" if bot == "Applebot" else "*") if k in groups), "*")
        if key not in decided:  # the bots of one group get the same answers
            decided[key] = [_decide(groups.get(key, []), path) for path in paths]
        report.append({"bot": bot, "use": use, "group": key if key in groups else None, "may_ignore": bot in MAY_IGNORE,
                       "pages": [dict(page) for page in decided[key]]})
    return {"bots": report, "warnings": [], "ignored": ignored}

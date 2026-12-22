"""Take the robot traffic out of an access log before counting page views.

Level N0. A visitor is one address with one user agent. It is removed when its
name is on a list, or when its behaviour is not a browser's: no name at all,
only HEAD requests, robots.txt read and nothing to display loaded, or several
pages with no style sheet, script or image and no referrer. This is for a
statistic: nothing is blocked, and an impostor claiming to be a search engine
is a robot here too. Python standard library only.

`log` is the text of a log in the "combined" format of Apache and nginx.

The default list is short. Pass `agents`, a list of regular expressions matched
ignoring case, to use a maintained one instead (the "pattern" fields of
crawler-user-agents, for instance; that list was not run here). HTTP libraries
that real apps also use, such as okhttp, are not on the default list.

The caller's part: keep the static files in the log. When it holds none, the
rule on pages without files is not applied and `files_logged` says so. If a CDN
serves them elsewhere while a few still reach this log, that rule is weaker.
A path that is not a static file counts as a page, an API call included.

Not seen: a robot that gives a browser's name and loads the files, or sends a
referrer, or reads fewer than five pages per address.
"""

import re

LINE = re.compile(
    r'^([^ ]+) [^ ]+ [^ ]+ \[[^\]]*\] "([A-Z]+) ([^ "]+)[^"]*" ([0-9]{3}) [^ ]+'
    r' "((?:[^"\\]|\\.)*)" "((?:[^"\\]|\\.)*)"'
)
AGENTS = [
    r"(?<!cu)bot", r"crawl", r"spider", r"slurp", r"facebookexternalhit", r"^whatsapp/",
    r"headlesschrome", r"^curl/", r"^wget/", r"python-requests", r"python-httpx", r"aiohttp",
    r"go-http-client", r"libwww", r"scrapy", r"uptime", r"healthchecker", r"kube-probe", r"zgrab",
    r"^java/", r"feedly", r"zabbix",
]
FILES = (".css", ".js", ".mjs", ".png", ".jpg", ".jpeg", ".gif", ".svg", ".webp", ".avif",
         ".ico", ".woff", ".woff2")
SILENT = 5  # pages with no file and no referrer before behaviour counts
LONGEST = 16_000  # characters; a longer line is reported, not read


def split_traffic(log, agents=AGENTS):
    known = [re.compile(pattern, re.IGNORECASE | re.ASCII) for pattern in agents]
    visitors, unreadable, files_logged = {}, 0, False
    for line in log.removeprefix(chr(0xFEFF)).split("\n"):
        if line in ("", "\r"):
            continue
        match = LINE.match(line) if len(line) <= LONGEST else None
        if not match:
            unreadable += 1
            continue
        address, method, target, status, referrer, agent = match.groups()
        seen = visitors.setdefault((address, agent), {
            "pages": 0, "files": 0, "heads": 0, "requests": 0, "robots": False, "referred": False})
        seen["requests"] += 1
        seen["heads"] += method == "HEAD"
        path = target.split("?")[0].split("#")[0].lower()
        if path == "/robots.txt":
            seen["robots"] = True
        elif path.endswith(FILES):
            seen["files"] += 1
            files_logged = True
        elif method == "GET" and status in ("200", "304"):
            seen["pages"] += 1
            seen["referred"] = seen["referred"] or referrer not in ("", "-")
    rows = []
    for (address, agent), seen in visitors.items():
        reason = _why(agent, seen, known, files_logged)
        rows.append({"address": address, "agent": agent, "pages": seen["pages"],
                     "robot": reason is not None, "reason": reason or "nothing marks it as a robot"})
    pages = {"kept": sum(r["pages"] for r in rows if not r["robot"]),
             "removed": sum(r["pages"] for r in rows if r["robot"])}
    return {"pages": pages, "visitors": rows, "unreadable": unreadable, "files_logged": files_logged}


def _why(agent, seen, known, files_logged):
    if agent in ("", "-"):
        return "sends no user agent"
    if any(pattern.search(agent) for pattern in known):
        return "name on the list of robots"
    if seen["heads"] == seen["requests"]:
        return "only HEAD requests"
    if seen["files"]:
        return None
    if seen["robots"]:
        return "read robots.txt and loaded no static file"
    if files_logged and seen["pages"] >= SILENT and not seen["referred"]:
        return "several pages, no static file, no referrer"
    return None

"""Take the robot traffic out of an access log before counting page views.

Level N0. A visitor is one address with one user agent. It is removed when its
name is on a list, or for what it did: no name sent, only HEAD requests,
robots.txt asked for and no static file loaded, or five pages or more with no
static file loaded and no referrer. This is for a statistic: nothing is blocked,
and an impostor claiming to be a search engine is a robot here too. No dependency.

`log` is the text of a log in the "combined" format of Apache and nginx.

It also removes some people. From five pages: a reader whose browser kept the
files in its cache, if your site sends no referrer (Referrer-Policy:
no-referrer); an app calling your API with GET, even through a library such as
okhttp, which is left off the list because real apps use it. From one page: that
same reader, if they also opened robots.txt. Every visitor comes with its
reason: read the removed ones before trusting the total.

Robots it counts: a name missing from the list, or a browser's name, when the
robot loads a file, sends a referrer, or reads fewer than five pages.

The default list is short. Pass `agents`, a list of regular expressions matched
ignoring case, to use a maintained one instead (the "pattern" fields of
crawler-user-agents, for instance; that list was not run here).

A page is a GET answered 200 or 304 whose path does not end like a static file.
The ending alone decides: a PDF, a feed or an API call counts as a page, and a
page called /wiki/node.js does not. Pass `files`, lower-case endings, to change
that. A file counts as loaded when the server answered 200, 206 or 304, not when
it was missing or moved.

The caller's part: keep the static files in the log. When none was loaded, the
rule on five pages is not applied and `files_logged` says so; the rule on
robots.txt still is. If a CDN serves most of them, the readers whose files went
there can be removed like the ones above.

The time taken grows with the number of lines, and with the number of different
names times the length of `agents`. The speed class on the page is for about a
hundred thousand lines and the default list. The whole text sits in memory: pass
a bigger log one day at a time.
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
    r"^java/", r"feedly", r"zabbix", r"python-urllib", r"googleother", r"mediapartners-google",
    r"chatgpt-user", r"statuscake",
]
FILES = (
    ".css", ".js", ".mjs", ".map", ".wasm", ".webmanifest", "/manifest.json",
    ".png", ".jpg", ".jpeg", ".gif", ".svg", ".webp", ".avif", ".bmp", ".ico",
    ".woff", ".woff2", ".ttf", ".otf", ".eot",
    ".mp4", ".m4v", ".mov", ".webm", ".ogv", ".mp3", ".m4a", ".ogg", ".wav", ".vtt",
)
SILENT = 5  # pages with no file and no referrer before a visitor is removed
LONGEST = 16_000  # characters; a longer line is reported, not read


def split_traffic(log, agents=AGENTS, files=FILES):
    known, endings = [re.compile(p, re.IGNORECASE | re.ASCII) for p in agents], tuple(files)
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
        seen["referred"] = seen["referred"] or referrer not in ("", "-")
        path = target.split("?")[0].split("#")[0].lower()
        if path == "/robots.txt":
            seen["robots"] = True
        elif method != "GET" or status not in ("200", "206", "304"):
            continue  # missing, moved or refused: nothing was loaded
        elif path.endswith(endings):
            seen["files"] += 1
            files_logged = True
        elif status != "206":
            seen["pages"] += 1
    # Each different name is compared with the list once, however many visitors share it.
    listed = {name: any(p.search(name) for p in known) for name in {agent for _, agent in visitors}}
    rows = []
    for (address, agent), seen in visitors.items():
        reason = _why(agent, seen, listed[agent], files_logged)
        rows.append({"address": address, "agent": agent, "pages": seen["pages"],
                     "robot": reason is not None, "reason": reason or "nothing marks it as a robot"})
    pages = {"kept": sum(r["pages"] for r in rows if not r["robot"]),
             "removed": sum(r["pages"] for r in rows if r["robot"])}
    return {"pages": pages, "visitors": rows, "unreadable": unreadable, "files_logged": files_logged}


def _why(agent, seen, listed, files_logged):
    if agent in ("", "-"):
        return "sends no user agent"
    if listed:
        return "name on the list of robots"
    if seen["heads"] == seen["requests"]:
        return "only HEAD requests"
    if seen["files"]:
        return None
    if seen["robots"]:
        return "asked for robots.txt and loaded no static file"
    if files_logged and seen["pages"] >= SILENT and not seen["referred"]:
        return "several pages, no static file loaded, no referrer"
    return None

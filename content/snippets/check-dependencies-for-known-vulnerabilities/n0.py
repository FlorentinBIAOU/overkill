"""
Ask OSV whether the versions a project pins have a published vulnerability.

Rung N0. The list is read from the file that fixes the versions, a
requirements.txt written with `==` or an npm package-lock.json, and sent to
OSV.dev, which gathers the advisories of GitHub, PyPA and others. No version is
compared here: each ecosystem orders them its own way, 4.2.9 comes before 4.2.28
although text sorts it after, and OSV applies the right order on its side.

"Nothing found" and "not looked at" are kept apart. A line that does not pin one
version, a package installed from git or a folder, a file that cannot be read,
a service that does not answer: each is listed in `skipped`, and the decision is
then never "none-reported". An advisory already found is kept.

An empty answer from OSV is not proof of anything. It is the same for a version
without a published flaw, for a name OSV has no record of, and for a fork
published under another name: `pillow-simd` comes back empty where `pillow` at
the same version does not. Code copied into your repository, and libraries
installed by the operating system, are not in these files at all.

`ids` are advisory identifiers, not a count of flaws: one flaw often carries a
GHSA and a PYSEC entry. Read each at https://osv.dev/vulnerability/ followed by
the identifier, which also says which versions fix it. For that in bulk, for
yarn, pnpm or Poetry files and for ignore lists, install a tool: osv-scanner,
pip-audit or npm audit.

The names and versions leave your machine, internal package names included.
"""
import json
import re
import urllib.request

BATCH, MAX_PAGES = 1000, 10  # OSV refuses a request of more than a thousand

PIN = re.compile(r"^([A-Za-z0-9][A-Za-z0-9._-]*)\s*(?:\[[^\]]*\]\s*)?==\s*([A-Za-z0-9.+!_-]+)"
                 r"(?:\s*;.*|(?:\s+--hash=\S+)+)?$")
# A version OSV can order. Anything else would be compared as who knows what.
VERSION = {"PyPI": re.compile(r"^v?(\d+!)?\d+(\.\d+)*([._-]?(a|b|c|rc|alpha|beta|pre|preview|post|dev)"
                              r"[._-]?\d*)*(\+[a-z0-9.]+)?$", re.I),
           "npm": re.compile(r"^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?(\+[0-9A-Za-z.-]+)?$")}


def post_json(queries):
    request = urllib.request.Request("https://api.osv.dev/v1/querybatch", json.dumps({"queries": queries}).encode(),
                                     {"Content-Type": "application/json"})
    with urllib.request.urlopen(request, timeout=20) as response:
        return json.load(response)


def read_requirements(text):
    packages, skipped = [], []
    joined = re.sub(r"\\\r?\n", " ", text)  # pip-compile puts hashes on the next lines
    for number, line in enumerate(joined.split("\n"), 1):
        line = re.sub(r"(^|\s)#.*", "", line).strip()
        pin = PIN.match(line)
        if pin:
            packages.append(("PyPI", pin[1], pin[2]))
        elif line:  # the line itself may hold a password in a URL: only its number
            skipped.append({"entry": f"entry {number}", "reason": "not-an-exact-pin"})
    return packages, skipped


def read_package_lock(text):
    packages, skipped = [], []
    try:
        entries = json.loads(text)["packages"].items()
    except (ValueError, KeyError, TypeError, AttributeError, RecursionError):
        return [], [{"entry": "file", "reason": "file-not-read"}]
    for path, entry in entries:
        entry = entry if isinstance(entry, dict) else {}
        source = str(entry.get("resolved") or "")
        # A registry tarball has "/-/" in its address; git and folders do not. "" is the project.
        if path and ("node_modules/" not in path or entry.get("link") or (source and "/-/" not in source)):
            skipped.append({"entry": path, "reason": "not-from-a-registry"})
        elif path:
            name = str(entry.get("name") or path.rsplit("node_modules/", 1)[1])
            packages.append(("npm", name, str(entry.get("version") or "")))
    return packages, skipped


def check_dependencies(text, fetch=post_json):
    text = str(text).lstrip(chr(0xFEFF) + " \t\r\n")
    packages, skipped = (read_package_lock if text.startswith("{") else read_requirements)(text)
    queue, found, checked = [], {}, 0

    def skip(key, reason):
        skipped.append({"entry": f"{key[1]} {key[2]}".strip(), "reason": reason})

    for key in dict.fromkeys(packages):
        if VERSION[key[0]].match(key[2]):
            queue.append((key, {"package": {"ecosystem": key[0], "name": key[1]}, "version": key[2]}, 1))
        else:
            skip(key, "version-not-readable")

    while queue:
        chunk, queue = queue[:BATCH], queue[BATCH:]
        try:
            results = fetch([query for _, query, _ in chunk])["results"]
            if len(results) != len(chunk):
                raise ValueError("one answer per question expected")
            pages = [([v["id"] for v in r.get("vulns", [])], r.get("next_page_token")) for r in results]
        except Exception:  # an outage is never a clean result
            for key, _, _ in chunk:
                skip(key, "service-not-read")
            continue
        for (key, query, page), (ids, token) in zip(chunk, pages):
            found.setdefault(key, []).extend(ids)
            if not token:
                checked += 1
            elif page < MAX_PAGES:
                queue.append((key, {**query, "page_token": token}, page + 1))
            else:
                skip(key, "answer-incomplete")

    affected = [{"name": key[1], "version": key[2], "ids": ids} for key, ids in found.items() if ids]
    if not packages and not skipped:
        skipped.append({"entry": "file", "reason": "no-package-read"})
    decision = "affected" if affected else "incomplete" if skipped else "none-reported"
    return {"decision": decision, "checked": checked, "affected": affected, "skipped": skipped}

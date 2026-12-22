"""
Ask OSV whether the versions a project pins have a published vulnerability.

Rung N0. The list is read from the file that fixes the versions, a
requirements.txt written with `==` or an npm package-lock.json (lockfileVersion 2
or 3), and sent to OSV.dev, which gathers the advisories of GitHub, PyPA and
others. No version is compared here: each ecosystem orders them its own way, 4.2.9
comes before 4.2.28 although text sorts it after, and OSV applies the right order.

"Nothing found" and "not looked at" are kept apart. A line that does not pin one
version with `==`, a local folder, a file that cannot be read, a service that does
not answer: each is listed in `skipped`, and the decision is then never
"none-reported". An advisory already found is kept. For a requirements.txt,
`skipped` gives the number of the line where the requirement starts.

In a package-lock.json, an npm registry is recognised by the shape of the address,
ending in name/-/name-version.tgz, whatever the host. Any other address is listed as
"address-not-recognised": that covers git, an archive from GitLab or GitHub, and also
a registry with addresses of its own, such as GitHub Packages. Look those up by hand.
An entry with no address at all is checked under its name.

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
# The address of an npm registry archive: .../name/-/name-1.2.3.tgz, the name with or without its @scope.
TARBALL = re.compile(r"https?://[^?#]*?/((?:@[^/?#]+/)?[^/?#]+)/-/(?:@[^/?#]+/)?([^/?#]+)\.tgz(?:[?#].*)?")
# A version OSV can order. Anything else would be compared as who knows what.
VERSION = {"PyPI": re.compile(r"^v?(\d+!)?\d+(\.\d+)*([._-]?([abc]|rc|alpha|beta|pre(view)?|post|dev)[._-]?\d*)*(\+[a-z0-9.]+)?$", re.I),
           "npm": re.compile(r"^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?(\+[0-9A-Za-z.-]+)?$")}


def post_json(queries):
    request = urllib.request.Request("https://api.osv.dev/v1/querybatch", json.dumps({"queries": queries}).encode(),
                                     {"Content-Type": "application/json"})
    with urllib.request.urlopen(request, timeout=20) as response:
        return json.load(response)


def read_requirements(text):
    packages, skipped, following = [], [], 1
    # A backslash carries on to the next line (pip-compile hashes), except in a comment line, as in pip.
    for block in re.split(r"(?<!\\)(?<!\\\r)\n", re.sub(r"(?m)^[ \t]*#.*", "", text)):
        number, following = following, following + block.count("\n") + 1
        line = re.sub(r"(^|\s)#.*", "", re.sub(r"\\\r?\n", " ", block)).strip()
        pin = PIN.match(line)
        if pin:
            packages.append(("PyPI", pin[1], pin[2]))
        elif line:  # the line itself may hold a password in a URL: only its number
            skipped.append({"entry": f"line {number}", "reason": "not-an-exact-pin"})
    return packages, skipped


def read_package_lock(text):
    packages, skipped = [], []
    try:
        entries = [(p, e if isinstance(e, dict) else {}) for p, e in json.loads(text)["packages"].items() if p]
    except (ValueError, KeyError, TypeError, AttributeError, RecursionError):
        return [], [{"entry": "file", "reason": "file-not-read"}]
    for path, entry in entries:  # the project itself, under the path "", is left out above
        name, version = str(entry.get("name") or path.rsplit("node_modules/", 1)[-1]), str(entry.get("version") or "")
        address = re.sub("%2f", "/", str(entry.get("resolved") or ""), flags=re.I).replace("%40", "@")
        tarball = TARBALL.fullmatch(address)
        if "node_modules/" not in path or entry.get("link"):
            skipped.append({"entry": path, "reason": "local-folder"})
        elif address and not (tarball and tarball.groups() == (name, f"{name.rsplit('/', 1)[-1]}-{version}")):
            skipped.append({"entry": path, "reason": "address-not-recognised"})
        else:
            packages.append(("npm", name, version))
    return packages, skipped


def check_dependencies(text, fetch=post_json):
    text = str(text).removeprefix(chr(0xFEFF))
    packages, skipped = (read_package_lock if re.match(r"[ \t\r\n]*\{", text) else read_requirements)(text)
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
            pages = [(*asked, [v["id"] for v in r.get("vulns", [])], r.get("next_page_token"))
                     for asked, r in zip(chunk, results, strict=True)]  # one answer per question, or it fails
        except Exception:  # an outage is never a clean result
            for key, _, _ in chunk:
                skip(key, "service-not-read")
            continue
        for key, query, page, ids, token in pages:
            found.setdefault(key, []).extend(ids)
            if not token:
                checked += 1
            elif page < MAX_PAGES:
                queue.append((key, {**query, "page_token": token}, page + 1))
            else:
                skip(key, "answer-incomplete")

    affected = [{"name": key[1], "version": key[2], "ids": ids} for key, ids in found.items() if ids]
    skipped = skipped or ([] if packages else [{"entry": "file", "reason": "no-package-read"}])
    decision = "affected" if affected else "incomplete" if skipped else "none-reported"
    return {"decision": decision, "checked": checked, "affected": affected, "skipped": skipped}

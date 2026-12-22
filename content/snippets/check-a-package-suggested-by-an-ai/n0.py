"""
Look a suggested package up in its registry before anyone installs it.

Rung N0. An assistant can name a package that does not exist, and the command
it writes looks like any other. Existence settles half of the question: npm and
PyPI are the authority on what they hold, and both answer without an account.
It settles only half, because anybody can publish an invented name once models
are known to repeat it. So this reads what a registry records and a newcomer
cannot backdate: the day of the first release still on offer, the number of
releases, and whether the project was withdrawn or deprecated.

The first release is taken from the releases that can still be installed, not
from npm's `created` field, which outlives an unpublished package. When npm has
put an empty version in the place of a package it removed, as it did for
`crossenv` in 2017, there is nothing to install.

A name one keystroke away from a package you already use is sent to a person as
well. That catches `loadsh`, and few invented names: in the USENIX study most
were nowhere near a real one. It also questions `preact` if you use `react`.

What this does not do is read the package. "no-objection" means that none of
these checks fired, not that the code is safe or that it is the library you
meant. It does not look at the age of the latest version either: pip, uv and
recent versions of npm have a setting for that, and it covers dependencies too.
"""

import json
import re
from datetime import date, datetime, timezone
from urllib.error import HTTPError
from urllib.request import Request, urlopen

# Under ninety days, or under three releases, a person looks. Neither number
# comes from a standard: they are where a young, honest package pays with one
# human glance. Raise them if your assistant never searches the web.
MIN_AGE_DAYS, MIN_RELEASES = 90, 3
MAX_NAME = 214  # npm's own limit, applied to both

# A bare name, nothing else. `react@18`, `uvicorn[standard]`, a URL or an
# option is refused rather than trimmed: the part removed is a part unchecked.
NAME = {
    "npm": re.compile(r"(?:@[A-Za-z0-9][A-Za-z0-9._~-]*/)?[A-Za-z0-9][A-Za-z0-9._~-]*"),
    "pypi": re.compile(r"[A-Za-z0-9](?:[A-Za-z0-9._-]*[A-Za-z0-9])?"),
}
URL = {"npm": "https://registry.npmjs.org/{}", "pypi": "https://pypi.org/simple/{}/"}
ACCEPT = {"npm": "application/json", "pypi": "application/vnd.pypi.simple.v1+json"}


def fetch_json(url: str, accept: str):  # pragma: no cover - needs a network
    """The registry's answer, or None when it says the name is unknown."""
    try:
        with urlopen(Request(url, headers={"Accept": accept}), timeout=10) as response:
            return json.load(response)
    except HTTPError as error:
        if error.code != 404:
            raise


# What npm publishes in the place of a package it removed. When it is the latest
# version, that is what an install would fetch: nothing.
PLACEHOLDER = re.compile(r"0\.0\.\d+-security")


def read_npm(document: dict) -> tuple[list, int, bool]:
    document["name"]  # an answer without a name is not a package document
    versions, latest = document.get("versions", {}), document.get("dist-tags", {}).get("latest", "")
    dates = [] if PLACEHOLDER.match(latest) else [document["time"][v] for v in versions]
    return dates, len(dates), bool(versions.get(latest, {}).get("deprecated"))


def read_pypi(document: dict) -> tuple[list, int, bool]:
    # A yanked file is one pip ignores unless its exact version is asked for.
    dates = [f["upload-time"] for f in document["files"] if not f.get("yanked")]
    status = document.get("project-status", {}).get("status")
    return dates, len(document["versions"]), status in ("archived", "deprecated")


def canonical(name: str, registry: str) -> str:
    """PyPI ignores case and separators, npm does not."""
    return re.sub(r"[-_.]+", "-", name.lower()) if registry == "pypi" else name


def squash(name: str) -> str:
    """Lower case, no separators: `@babel/core` and `babel-core` come out equal."""
    return re.sub(r"[-_.@/]", "", name.lower())


def one_slip_apart(a: str, b: str) -> bool:
    """Equal, or one letter added, dropped, changed, or swapped with the next."""
    while a and b and a[0] == b[0]:
        a, b = a[1:], b[1:]
    while a and b and a[-1] == b[-1]:
        a, b = a[:-1], b[:-1]
    return max(len(a), len(b)) <= 1 or (len(a) == 2 and a == b[::-1])


def nearest_known(name: str, registry: str, known) -> str | None:
    if canonical(name, registry) in {canonical(other, registry) for other in known}:
        return None
    # Under five letters everything is close to everything: `next` and `nuxt`.
    long_enough = [other for other in known if min(len(squash(name)), len(squash(other))) >= 5]
    return next((o for o in long_enough if one_slip_apart(squash(name), squash(o))), None)


def check_package(name, registry: str, known, *, today: str | None = None, fetch=fetch_json) -> dict:
    """
    Say whether a suggested name can be installed without a second look.

    `decision` is "missing" (nothing to install under that name), "unchecked"
    (the name or the registry could not be read), "review" (a person looks
    first) or "no-objection". Only the last one lets an automated install go on.

    `known` is the list of packages you already use, from your lock file. Pass
    an empty list to skip the comparison: it is never skipped without you.
    """
    if registry not in NAME or isinstance(known, str):
        raise ValueError("registry is npm or pypi, known is a list of names")
    now = date.fromisoformat(today) if today else datetime.now(timezone.utc).date()
    if not isinstance(name, str) or len(name) > MAX_NAME or not NAME[registry].fullmatch(name):
        return _report("unchecked", ["not-a-bare-package-name"])

    try:
        path = canonical(name, registry).replace("/", "%2F")
        document = fetch(URL[registry].format(path), ACCEPT[registry])
        if document is None:
            return _report("missing", ["not-in-registry"])
        dates, releases, deprecated = (read_npm if registry == "npm" else read_pypi)(document)
        if not dates:
            return _report("missing", ["no-release-to-install"])
        first = min(dates)[:10]
        age = (now - date.fromisoformat(first)).days
    except Exception:  # noqa: BLE001 - an outage is never an approval
        return _report("unchecked", ["registry-not-read"])

    near = nearest_known(name, registry, known)
    checks = {
        "first-release-recent": age < MIN_AGE_DAYS,
        "few-releases": releases < MIN_RELEASES,
        "deprecated-or-archived": deprecated,
        "close-to-known-name": near is not None,
    }
    reasons = [reason for reason, fired in checks.items() if fired]
    return _report("review" if reasons else "no-objection", reasons, first, age, releases, near)


def _report(decision, reasons, first_release=None, age_days=None, releases=None, near=None) -> dict:
    return {"decision": decision, "reasons": reasons, "first_release": first_release,
            "age_days": age_days, "releases": releases, "near": near}

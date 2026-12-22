"""
Check a configuration file before it goes to production.

Rung N0. Give it the text of a .env or INI file, or of a YAML or JSON file, plus
the names of the settings you expect. It reports absent and empty settings,
example values left in, guessable secrets, debug or development settings, a
CORS or host list open to all, certificate checks turned off, addresses of this
machine, and a variable given twice with two values. A Compose environment list
and a Kubernetes "name/value" pair are read as variables.

The report gives key names and line numbers, never a value. A secret written
where a key name belongs would be copied. What it did not read is listed under
"skipped": values set outside the file, lines it does not understand, the end of
a file after a quote left open, and a file that does not parse.

"ok" means that none of these was found, not that the file is right. It knows
nothing of your servers: a wrong database name passes. A dangerous switch under
a name it does not know passes too. It does not read code. A file
whose first setting has "=" is read line by line, without sections; any other
goes to the YAML parser, where a key written twice keeps its last value, and
where a key spelled yes, no, on or off comes out as True or False (YAML 1.1;
the JavaScript version keeps the word). It reads a file, not the variables that
the server adds or replaces.
"""
import json
import re

import yaml

PAIR = re.compile(r"(?:export\s+|ENV\s+)?([A-Za-z_][\w.-]{0,63})\s*=(.*)", re.ASCII)
LINE = re.compile(r"""^[ \t]*(?:[#;\[].*|(?:(?:export|ENV)[ \t]+)?(?P<key>[A-Za-z_][\w.-]{0,63})[ \t]*=[ \t]*(?:"(?P<double>[^"]*)"|'(?P<single>[^']*)'|(?P<bare>[^\n]*)).*|(?P<other>\S.*))?$""", re.M | re.ASCII)
WEAK = "(password|secret|admin|root|postgres|123456|test|qwerty|azerty)"
PLACEHOLDER = r"change[-_ ]?(me|this)|replace[-_ ]?(me|this)|<[a-z _-]+>|^your[-_ ]|your[-_ ](api|secret|key|token|password)|insecure|x{6,}|^(todo|fixme|x{3,}|dummy|placeholder)$|(^|[/@.])example\.(com|org|net)\b"


def _reason(key, value):
    """Why this setting should not go to production, or None."""
    split = re.sub(r"([a-z0-9])([A-Z])", r"\1_\2", key).casefold()
    words, leaf = set(re.split(r"[\W_]+", split)), re.split(r"[_-]+", split.split(".")[-1].strip("_"))
    v = value.strip().casefold()
    items = [item.strip(" \"'[]") for item in v.split(",")]
    cors, on, off = words & {"cors", "origin", "origins"}, v in ("true", "1", "yes", "on"), v in ("false", "0", "no", "off")
    return next((reason for reason, hit in (
        ("empty value", v in ("", "null", "~", "none") and not words & {"volumes", "networks"}),
        ("example value left in", re.search(PLACEHOLDER, v)),
        ("guessable secret", (set(leaf) & {"password", "passwd", "pwd", "secret", "token", "key"} and re.fullmatch(WEAK, v)) or re.search(f"://[^/@:]*:{WEAK}@", v)),
        ("debug or development setting is on", ("debug" in leaf and (on or (leaf == ["debug"] and not off and v != "none" and not re.match(r"\D?\d+\.", v)))) or (set(leaf) & {"env", "environment", "mode"} and v in ("dev", "development", "debug")) or ("level" in words and v in ("debug", "trace"))),
        ("open to every origin or host", ((cors or {"allowed", "hosts"} <= words) and "*" in items) or (cors and ("all" in words or leaf[-1] == "origin") and on)),
        ("certificate check is off", (words & {"verify", "unauthorized"} and words & {"ssl", "tls", "reject"} and off) or (words & {"sslmode", "url"} and re.search(r"(^|sslmode=)disable\b", v))),
        ("address of this machine", any(re.search(r"(^|//|@)(localhost|127\.0\.0\.1)([:/?]|$)", item) for item in items)),
    ) if hit), None)


def _flatten(node, path=""):
    """Yield (key, line, value) for every setting of a parsed YAML or JSON document."""
    if isinstance(node, dict) and isinstance(node.get("name"), str) and "value" in node:
        node, path = node["value"], node["name"]  # Kubernetes: "name: DEBUG", "value: true"
    if isinstance(node, dict) and node:
        for key, child in node.items():
            yield from _flatten(child, f"{path}.{key}".lstrip("."))
    elif isinstance(node, list) and node:
        for child in node:
            pair = PAIR.fullmatch(str(child))  # "- DEBUG=true" in a Compose file
            yield from [(pair[1], 0, pair[2])] if pair else _flatten(child, path)
    else:
        yield path, 0, "" if node is None else node if isinstance(node, str) else json.dumps(node, default=str)


def _read_lines(text, note):
    number, end = 1, 0
    for line in LINE.finditer(text):
        number, end = number + text.count("\n", end, line.start()), line.start()
        key, double, single, bare, other = line.groups()
        value = double if double is not None else single if single is not None else re.split(r"(?:^|\s)#", bare or "")[0].strip()
        if other:
            note("", number, "line not read")
        elif bare and bare[:1] in "\"'":
            return note("", number, "a quote is never closed: the end was not read")
        elif key:
            yield key, number, value


def check_config(text, required=()):
    """
    "required" lists the setting names you expect.

    Return {"ok", "checked", "findings", "skipped"}; each item of the two lists
    is {"key", "line", "reason"}. Line 0 means "no line" (YAML, JSON, absent key).
    """
    settings, findings, skipped, seen = [], [], [], {}
    def note(key, line, reason, found=skipped):
        found.append({"key": key, "line": line, "reason": reason})

    text = text.lstrip(chr(0xFEFF))
    lines = re.match(r"(?:[ \t\r]*(?:[#;].*)?\n)*[ \t]*(\[[\w .-]+\]|(?:export |ENV )?[A-Za-z_][\w.-]*[ \t]*=)", text)
    try:
        source = _read_lines(text, note) if lines else (s for d in yaml.safe_load_all(text) if isinstance(d, (dict, list)) and d for s in _flatten(d))
        settings = [setting for _, setting in zip(range(10_000), source)]
        if next(source, None): note("", 0, "too many settings: the end was not read", findings)
    except (yaml.YAMLError, ValueError, TypeError, RecursionError):
        note("", 0, "not valid YAML or JSON")
    for key, line, value in settings:
        value = re.sub(r"^\$\{\w+:?-(.*)\}$", r"\1", value)  # "${X:-default}": the default is checked
        outside = re.fullmatch(r"\$\{?\w+(:?\?[^}]*)?\}?", value)
        reason = None if outside else _reason(key, value)
        if outside:
            note(key, line, "value set outside this file")
        if lines and key.isupper() and seen.setdefault(key, value) != value:
            reason = "set twice with different values"
        if reason:
            note(key, line, reason, findings)
    absent = [name for name in required if not any(key == name or key.endswith("." + name) for key, _, _ in settings)]
    findings += [{"key": name, "line": 0, "reason": "expected setting is absent"} for name in absent]
    if not settings:
        note("", 0, "no setting read", findings)
    if not required:
        note("", 0, "no expected setting given: absences not checked")
    return {"ok": not findings, "checked": len(settings), "findings": findings, "skipped": skipped}

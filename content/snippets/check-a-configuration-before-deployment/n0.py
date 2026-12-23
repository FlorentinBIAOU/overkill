"""
Check a configuration file before it goes to production.

Rung N0. Give it the text of a .env or INI file, or of a YAML or JSON file, plus
the names of the settings you expect. It reports expected settings it did not
find, empty values, example values left in, common secrets such as "admin" or
"secret1234", debug or development settings, a CORS or host list open to all,
certificate checks turned off, addresses of this machine, and a .env variable in
capitals given twice with two values. In YAML, a Compose "environment" or "args"
list and a Kubernetes "name/value" pair are read as variables.

The report copies nothing from the file. Each item gives a line number, and a key
only when it is one of the names you passed; otherwise the key is empty. A JSON
file written on one line therefore says "line 1" each time.

What it did not read or not fully check is under "skipped": a value set or
resolved elsewhere (${VAR}, valueFrom, env_file, a custom YAML tag), a line it
does not understand, the end of a file after a quote or a key block left open, a
file that does not parse. In ${VAR:-default}, the default is checked.

"ok" means that none of these was found, not that the file is right. It knows
nothing of your servers: a wrong database name passes. An example password outside
its word list, a dangerous switch under a name it does not know, and a connection
without encryption (DB_SSL=false) pass too. It does not read code, nor the
variables that the server adds or replaces. A file whose first setting has "=" is
read line by line, without its sections. Past MAX_SETTINGS, the rest is not read,
and the report says so.
"""
import re

import yaml

MAX_SETTINGS = 2_000
FIRST = re.compile(r"(?:[ \t]*(?:[#;].*)?\n)*[ \t]*(\[[\w .-]+\]|(?:export |ENV )?[A-Za-z_][\w.-]*[ \t]*=)", re.ASCII)
LINE = re.compile(r"""^[ \t]*(?:[#;\[].*|(?:(?:export|ENV)[ \t]+)?(?P<key>[A-Za-z_][\w.-]*)[ \t]*=[ \t]*(?:"(?P<double>[^"]*)"|'(?P<single>[^']*)'|(?P<bare>[^\n]*)).*|(?P<other>\S.*))?$""", re.M | re.ASCII)
ELSEWHERE = re.compile(r"^\$\w+$|\$\{[^}]*\}\}*|\{\{[^}]*\}\}|%env\([^)]*\)%", re.ASCII)  # "$VAR", "${VAR}", "{{ var }}", "%env(VAR)%"
WEAK = r"(password|passw0rd|p@ssw0rd|secret|admin|root|postgres|test|qwerty|azerty|123456)[_@.-]?[0-9]{0,8}!?"
EXAMPLE = r"change[-_ ]?(me|this)|replace[-_ ]?(me|this)|<[a-z _-]+>|^your[-_ ]|your[-_ ](api|secret|key|token|password)|insecure|x{6,}|^(todo|fixme|x{3,}|dummy|placeholder)$|(^|[/@.])example\.(com|org|net)\b"


def _words(key):
    """"db.sslMode" gives db, ssl, mode."""
    return re.findall(r"[^._/ -]+", re.sub(r"([a-z0-9])([A-Z])", r"\1_\2", key).lower())


def _reason(key, value):
    """Why this setting should not go to production, or None."""
    words, leaf, v = set(_words(key)), _words(key.rpartition(".")[2]), value.strip().lower()
    last, cors = set(leaf), words & {"cors", "origin", "origins"}
    on, off = v in ("true", "1", "yes", "on"), v in ("false", "0", "no", "off")
    secret = last & {"password", "passwd", "pwd", "pass", "passphrase", "secret", "token"} or ("key" in last and last & {"api", "app", "auth", "access", "private", "jwt", "encryption"})
    return next((reason for reason, hit in (
        ("empty value", v in ("", "null", "~") and not words & {"volumes", "networks", "groups"}),
        ("example value left in", re.search(EXAMPLE, v)),
        ("guessable secret", (secret and not last & {"name", "file"} and re.fullmatch(WEAK, v)) or re.search(f"://[^/@:]*:{WEAK}@", v)),
        ("debug or development setting is on", ("debug" in (words if leaf == ["enabled"] else last) and not last & {"no", "disable"} and on) or (leaf == ["debug"] and v and not off and not re.match(r"[\[{$]|\D?[0-9]", v)) or (last & {"env", "environment", "mode"} and v in ("dev", "development", "debug")) or (last & {"env", "environment"} and v in ("local", "test", "testing")) or ("level" in words and v in ("debug", "trace"))),
        ("open to every origin or host", ((cors or {"allowed", "hosts"} <= words) and re.search(r"""(^|[,\s"'\[])\*($|[,\s"'\]])""", v)) or (cors and ("all" in words or leaf[-1] == "origin") and on)),
        ("certificate check is off", (words & {"verify", "unauthorized"} and words & {"ssl", "tls", "reject"} and (on if words & {"no", "skip"} else off)) or "sslmode=disable" in v or ("".join(leaf).endswith("sslmode") and v == "disable")),
        ("address of this machine", not words & {"no", "healthcheck", "ports", "bind", "listen"} and re.search(r"""(^|//|@|,)[ "'\[]*(localhost|127\.0\.0\.1|::1)([:/?,"'\] ]|$)""", v)),
    ) if hit), None)


def _walk(node, path=""):
    """Yield (key, line, value) for each YAML setting; None means "set or resolved elsewhere"."""
    line, last = node.start_mark.line + 1, path.rpartition(".")[2]
    if last in ("env_file", "envFrom", "valueFrom") or node.tag[0] == "!" or (".environment." in f".{path}" and node.tag.endswith(":null")):
        yield path.removesuffix(".valueFrom"), line, None
    elif isinstance(node, yaml.MappingNode) and node.value:
        pairs = [(key.value if isinstance(key, yaml.ScalarNode) else "valueFrom", child) for key, child in node.value]  # a "{{ template }}" has no plain key
        fields = dict(pairs)
        if isinstance(fields.get("name"), yaml.ScalarNode) and fields.keys() & {"value", "valueFrom"}:  # a Kubernetes variable
            path, pairs = fields["name"].value, [("<<", fields["value"]) if "value" in fields else ("valueFrom", node)]
        for name, child in pairs:
            yield from _walk(child, path if name == "<<" else f"{path}.{name}".lstrip("."))  # "<<" merges another block
    elif isinstance(node, yaml.SequenceNode) and node.value:
        for child in node.value:
            variable = isinstance(child, yaml.ScalarNode) and (last == "environment" or (last == "args" and "=" in child.value))
            name, equal, value = child.value.partition("=") if variable else ("", "", "")  # "- DEBUG=true" in a Compose file
            yield from [(name.strip(), child.start_mark.line + 1, value if equal else None)] if variable else _walk(child, path)
    else:
        yield path, line, node.value if isinstance(node, yaml.ScalarNode) else "[]"


def _read_lines(text, note, number=1, end=0):
    for line in LINE.finditer(text):
        number, end = number + text.count("\n", end, line.start()), line.start()
        key, double, single, bare, other = line.groups()
        value = double if double is not None else single if single is not None else re.split(r"(?:^|\s)#", bare or "")[0].strip()
        if other: note("", number, "line not read")
        elif bare and (bare[0] in "\"'" or ("-----BEGIN" in bare and "-----END" not in bare)):
            return note("", number, "a quote or a key block is left open: the end was not read")
        elif key: yield key, number, value


def check_config(text, required):
    """
    "required" lists the setting names you expect; with an empty list, absences
    are not checked.

    Return {"ok", "checked", "findings", "skipped"}; each item of the two lists
    is {"key", "line", "reason"}. Line 0 means the whole file.
    """
    settings, findings, skipped, seen = [], [], [], {}
    def note(key, line, reason, found=skipped):
        found.append({"key": next((name for name in required if f".{key}".endswith(f".{name}")), ""), "line": line, "reason": reason})

    text = re.sub(r"\r\n?", "\n", text.lstrip(chr(0xFEFF)))
    by_line = FIRST.match(text)
    spaced = text.replace("\t", " ") if text.lstrip()[:1] in "{[" else text  # PyYAML refuses JSON indented with tabs
    try:
        source = _read_lines(text, note) if by_line else (found for root in list(yaml.compose_all(spaced, yaml.SafeLoader)) for found in _walk(root) if found[0])
        settings = [setting for _, setting in zip(range(MAX_SETTINGS), source)]
        if next(source, None): note("", 0, "too many settings: the end was not read", findings)
    except (yaml.YAMLError, ValueError, RecursionError):
        note("", 0, "not valid YAML or JSON")
    for key, line, value in settings:
        # "${VAR:-default}" becomes its default; one default can hold another.
        for _ in range(9 if value else 0): value = re.sub(r"\$\{[A-Za-z_][A-Za-z0-9_]*:?-([^${}]+)\}", r"\1", value)
        checked = "$" if value is None else ELSEWHERE.sub("$", value)
        if checked != value: note(key, line, "not fully checked: the value is set or resolved elsewhere")
        twice = by_line and key.isupper() and seen.setdefault(key, value) != value and "\n[" not in "\n" + text
        reason = "set twice with different values" if twice else _reason(key, checked)
        if reason: note(key, line, reason, findings)
    absent = [name for name in required if not any(f".{key}".endswith(f".{name}") for key, _, _ in settings)]
    findings += [{"key": name, "line": 0, "reason": "expected setting not found in what was read"} for name in absent]
    if not settings: note("", 0, "no setting read", findings)
    return {"ok": not findings, "checked": len(settings), "findings": findings, "skipped": skipped}

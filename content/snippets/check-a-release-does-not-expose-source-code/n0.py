"""
List what a release would expose, by reading the files that are about to go out.

Rung N0. Point it at what really leaves: the built site folder, or the package
after unpacking it ("npm pack" then "tar -xzf", or an unzipped wheel). Reading
the source repository proves nothing: the build decides what goes out.

It reports version control folders, environment files, files with a source
extension such as ".ts", and source maps, told apart by their content rather
than their name. A map with "sourcesContent" carries the original files word for
word; one without it still lists their names. Base64 maps written inside a ".js"
or ".css" file are decoded too. A file it did not read (too large, a link, no
permission) is reported, never passed over.

An empty list means that none of these was found, not that nothing secret goes
out. It does not search for keys or passwords, and does not judge a readable
".js" or ".py" file. It does not report backup copies or open archives. It does
not see links to a map stored elsewhere, nor a map a bundler wrote inside an
"eval" string. It does not decode an index map ("sections") or a map behind the
")]}'" prefix: those are reported only when the file name ends in ".map". A
".ts" video segment is reported as a source file.
"""

import base64
import contextlib
import json
import os
import pathlib
import stat

SOURCE = (".ts", ".tsx", ".jsx", ".mts", ".cts", ".vue", ".svelte", ".astro", ".coffee", ".scss", ".less")
DECLARATIONS = (".d.ts", ".d.mts", ".d.cts")
TEMPLATES = (".example", ".sample", ".template")
VCS = (".git", ".hg", ".svn")
MAX_BYTES = 20_000_000


def _map_reason(raw):
    """What a source map carries, or None if these bytes are not one."""
    text = raw.decode("utf-8-sig", "replace").lstrip()
    try:
        doc = json.loads(text) if text.startswith("{") else None
    except (ValueError, RecursionError):
        return None
    if not doc or not isinstance(doc.get("sources"), list) or "mappings" not in doc:
        return None
    contents = doc.get("sourcesContent")
    carried = isinstance(contents, list) and any(isinstance(c, str) and c.strip() for c in contents)
    return "source map carrying original source" if carried else "source map without original source"


def _inline_reason(data):
    """Read the last "sourceMappingURL=data:" comment that ends a line."""
    for line in reversed(data.split(b"\n")):
        head, found, url = line.rpartition(b"sourceMappingURL=data:")
        url = url.strip().removesuffix(b"*/").strip()
        if found and head.rstrip().endswith((b"//#", b"/*#")) and not any(c in url for c in b" \"'`"):
            try:
                reason = _map_reason(base64.b64decode(url.partition(b";base64,")[2], validate=True))
            except ValueError:
                reason = None
            return reason or "inline source map that could not be read"
    return None


def _reason(name, data):
    if name == ".env" or name.endswith(".env") or (name.startswith(".env.") and not name.endswith(TEMPLATES)):
        return "environment file"
    if name.endswith(SOURCE) and not name.endswith(DECLARATIONS):
        return "source file, by its extension"
    if data is None:
        return "content not checked"
    if reason := _map_reason(data):
        return reason
    if name.endswith(".map"):
        return "map file that is not a readable source map"
    return _inline_reason(data) if name.endswith((".js", ".mjs", ".cjs", ".css")) else None


def inspect_release(files):
    """
    "files" is a list of (path, content) pairs: bytes, or None if not read.

    Return {"ok", "checked", "findings"}, each finding being {"path", "reason"}.
    """
    files = list(files)
    found = {} if files else {"": "no file to check"}
    for path, data in files:
        parts = path.split("/")
        lowered = [part.lower() for part in parts]
        folder = next((i for i, part in enumerate(lowered) if part in VCS), None)
        if folder is not None:  # reported once, not once per file inside
            found["/".join(parts[: folder + 1])] = "version control data"
        elif reason := _reason(lowered[-1], data):
            found[path] = reason
    findings = [{"path": path, "reason": reason} for path, reason in sorted(found.items())]
    return {"ok": not findings, "checked": len(files), "findings": findings}


def inspect_directory(root, max_bytes=MAX_BYTES):
    """Read a built folder or an unpacked package, then inspect it. Writes nothing."""
    files = []
    def short(path):
        return os.path.relpath(path, root).replace(os.sep, "/")

    for folder, folders, names in os.walk(root, onerror=lambda e: files.append((short(e.filename), None))):
        files += [(short(os.path.join(folder, d)) + "/", None) for d in folders if d.lower() in VCS]
        folders[:] = [d for d in folders if d.lower() not in VCS]
        links = [d for d in folders if os.path.islink(os.path.join(folder, d))]
        for name in names + links:
            path, data = os.path.join(folder, name), None
            with contextlib.suppress(OSError):
                info = os.lstat(path)
                if stat.S_ISREG(info.st_mode) and info.st_size <= max_bytes:
                    data = pathlib.Path(path).read_bytes()
            files.append((short(path), data))
    return inspect_release(files)

"""
Read a file for an agent only if it really is inside the one folder you opened.

Rung N0. Comparing the text of a path with the text of the folder is not enough:
"..", a symbolic link or a sister folder with a longer name all lead elsewhere.
So the system resolves the path first, links and ".." included, the result is
compared with the resolved folder part by part, and that resolved path is what
gets opened. Files with a second name (a hard link) are refused too, because
such a name can point at content that also lives outside. Package managers and
local git clones create hard links, so expect refusals there.

Everything inside the folder is readable, a ".env" or a token in ".git/config"
included: open a folder that holds no secret. "Does not resolve" and "leads
outside" let a caller learn whether a file exists outside, so log the reason and
send the agent the decision only.

This function governs the reads that go through it, and nothing else. A program
the agent starts opens files on its own: what holds there is the operating
system, with a container or sandbox where only this folder is mounted. It also
assumes nothing changes the folder while it reads: a process that can swap a
directory for a link between the check and the opening can get past it (Linux
openat2 with RESOLVE_BENEATH closes that gap). Written for Linux; not tried on
Windows or macOS.
"""

import os
import stat

MAX_BYTES = 1_000_000


def read_inside(folder, requested, max_bytes=MAX_BYTES) -> dict:
    """
    Return {"decision": "allow" | "refuse", "reason", "path", "content"}.

    "folder" comes from your configuration, never from the agent. "requested" is
    the agent's path, relative to the folder or absolute. "path" and "content"
    (bytes) are None unless the decision is "allow".
    """
    if not folder or not os.path.isdir(folder):
        raise ValueError("the allowed folder must be an existing directory")
    root = os.path.realpath(folder, strict=True)
    if not isinstance(requested, str) or not requested or chr(0) in requested:
        return _refuse("there is no path to read")
    try:
        # join does not tidy "..": the system reads it after following links.
        joined = os.path.join(root, requested)
        os.stat(joined)
        real = os.path.realpath(joined, strict=True)
    except (OSError, ValueError):
        return _refuse("the path does not resolve to an existing file")
    # commonpath compares whole names: "/work-old" is not inside "/work".
    if os.path.commonpath([root, real]) != root:
        return _refuse("the path leads outside the folder")
    try:
        # NONBLOCK: opening a named pipe must not hang the caller.
        handle = os.open(real, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
        try:
            info = os.fstat(handle)
            if not stat.S_ISREG(info.st_mode):
                return _refuse("this path is not a regular file")
            if info.st_nlink > 1:
                return _refuse("this file has more than one name (hard link)")
            with open(handle, "rb", closefd=False) as file:
                content = file.read(max_bytes + 1)
        finally:
            os.close(handle)
    except OSError:
        return _refuse("the system refused to open the file")
    if len(content) > max_bytes:
        return _refuse(f"the file is larger than {max_bytes} bytes")
    return {"decision": "allow", "reason": "the file is inside the folder", "path": real, "content": content}


def _refuse(reason: str) -> dict:
    return {"decision": "refuse", "reason": reason, "path": None, "content": None}

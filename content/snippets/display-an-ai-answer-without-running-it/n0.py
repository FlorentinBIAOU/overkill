"""Show a model's formatted answer without letting it act on the reader.

Render the Markdown first, with raw HTML switched off, then pass the HTML here, last.
Anything that rewrites the page afterwards (turning plain text into links, emoji or
mention plugins) can put an address back.

What comes out: a closed list of formatting tags. No image is ever loaded (its "alt"
text stays), and a link keeps its address only if it starts with https:// and its host
is in `allowed_hosts`, written in full (no subdomain is implied).

`removed_addresses` lists the web addresses taken out of links (href) and images (src).
It does not list what the library drops by itself: other tags and attributes, or
addresses such as "javascript:" or "mailto:" (those lose their link). An empty list therefore does not mean "nothing removed".
Table alignment and task-list boxes are among the things dropped.

Above 100,000 characters or 2,000 opening tags (a table of a few hundred rows gets there),
the whole answer comes out as plain text, and "skipped" says so.
"""

import html
import re

import nh3

MAX_CHARS = 100_000
# Counted before parsing: deeply nested tags make cleaning slow, and overflow jsdom in
# the JavaScript version.
MAX_TAGS = 2_000
TAGS = {
    "a", "b", "blockquote", "br", "code", "del", "em", "h1", "h2", "h3", "h4", "h5", "h6",
    "hr", "i", "img", "li", "ol", "p", "pre", "s", "strong", "table", "tbody", "td", "th",
    "thead", "tr", "ul",
}
# "src" is listed only so that the filter below sees it, reports it and drops it.
ATTRIBUTES = {"a": {"href"}, "img": {"src", "alt"}, "ol": {"start"}}
# What may follow "https://". Stricter than a URL parser on purpose: no user name, no backslash, no space. Browsers and
# libraries disagree on those, and the disagreement is how a host check gets fooled.
ADDRESS = re.compile(
    r"([a-z0-9.-]+)(?::443)?(?:[/?#][^\\\x00-\x20]*)?", re.IGNORECASE | re.ASCII
)
WEB = re.compile(r"\s*(?:https?:|(?![a-z][a-z0-9+.-]*:))", re.IGNORECASE | re.ASCII)


def _as_text(rendered, why):
    return {"html": f"<pre>{html.escape(rendered)}</pre>", "removed_addresses": [], "skipped": why}


def safe_html(rendered, allowed_hosts=()):
    """Return {"html", "removed_addresses", "skipped"} for an HTML fragment."""
    if not isinstance(rendered, str):
        raise TypeError("rendered must be a string")
    if isinstance(allowed_hosts, str):
        raise TypeError("allowed_hosts must be a list of host names, not one string")
    if len(rendered) > MAX_CHARS:
        # Too big to format: show it as text rather than fail the page.
        return _as_text(rendered, "longer than the limit: shown as plain text, not formatted")
    if rendered.count("<") - rendered.count("</") > MAX_TAGS:  # closing tags do not count
        return _as_text(rendered, "more tags than the limit: shown as plain text, not formatted")
    hosts = {host.lower() for host in allowed_hosts}
    removed = []

    def keep(tag, attribute, value):
        if attribute not in ("href", "src"):
            return value
        value = value.strip()
        scheme, _, rest = value.partition("://")
        found = ADDRESS.fullmatch(rest)
        if attribute == "href" and scheme.lower() == "https" and found and found.group(1).lower() in hosts:
            return value
        if WEB.match(value):
            removed.append(value)
        return None

    clean = nh3.clean(
        rendered,
        tags=TAGS,
        attributes=ATTRIBUTES,
        attribute_filter=keep,
        link_rel="noopener noreferrer",
    )
    return {"html": clean, "removed_addresses": removed, "skipped": None}

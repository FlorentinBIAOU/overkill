"""Spot a visitor who collects a whole catalogue, page by page.

Level N0. For each visitor, four counts on the server's log: how many different
product pages, what part of the catalogue, how evenly the views spread over
those pages, and how often the next page is a neighbour in catalogue order. An
office behind one address usually comes back to the same popular pages; a
scraper does not. Speed is not used: a slow scraper is as slow as a person.
Python standard library only.

`visits` are (visitor, time in seconds, page address), in any order.
`catalogue` lists the product addresses in the order of your site map.

The caller's part:
- keep only successful page views, over the longest period you hold (a week
  catches a scraper that a day does not);
- `visitor` is what your server observed: the address of the connection, or the
  account. Never a header the client can write. Group IPv6 by /64;
- `known` holds the search robots you want, by verified address (reverse then
  forward DNS, or the published ranges), never by the name they give;
- read `outside`: if it counts most of your views, the two lists do not write
  addresses the same way, and nobody will be flagged;
- a flag asks for a look, not for a block: a very thorough buyer, or a team
  sharing out the catalogue, reads like a scraper.

Under `min_pages` different pages, a visitor is flagged only for opening nine
tenths of the catalogue, and never under 10 pages. So a small shop is covered, and
a customer who looks at everything in it is flagged too.

Not seen: a scraper that only reads listing pages or an API; one that stops
before half of the catalogue without following its order; one that goes back so
often to the same few pages that it reads like an office.
"""

from collections import Counter, defaultdict

NEAR = 5  # neighbours in catalogue order: at most this many places apart
HALF = 50  # percent: of the catalogue opened, or of moves made to a neighbour
FOCUS = 25  # percent of views on the most opened tenth of the pages; even is 10
NEARLY_ALL, FEWEST = 90, 10  # a small catalogue: percent opened, and pages at least


def find_scrapers(visits, catalogue, known=(), min_pages=50):
    # Tracking codes are dropped, unless the query is what tells two products apart.
    pages, known = list(dict.fromkeys(catalogue)), set(known)
    clean = _clean if len({_clean(page) for page in pages}) == len(pages) else str
    position = {clean(page): place for place, page in enumerate(pages)}
    seen, outside, unreadable = defaultdict(list), 0, 0
    for visit in visits:
        if not _readable(visit):
            unreadable += 1
            continue
        visitor, time, page = visit
        place = position.get(clean(page))
        if place is None:
            outside += 1
        else:
            seen[visitor].append((time, place))
    rows = [_judge(who, views, len(position), who in known, min_pages) for who, views in seen.items()]
    rows.sort(key=lambda row: (not row["suspect"], -row["pages"], row["visitor"]))
    return {"visitors": rows, "outside": outside, "unreadable": unreadable}


def _judge(visitor, views, total, known, min_pages):
    places = [place for _, place in sorted(views, key=lambda view: view[0])]
    counts = sorted(Counter(places).values(), reverse=True)
    pages = len(counts)
    coverage = 100 * pages // total
    focus = 100 * sum(counts[: (pages + 9) // 10]) // len(places)
    moves = [abs(b - a) for a, b in zip(places, places[1:]) if a != b]
    order = 100 * sum(move <= NEAR for move in moves) // max(1, len(moves))
    suspect = False
    if known:
        reason = "on your list of known visitors"
    elif pages < min_pages and (pages < FEWEST or coverage < NEARLY_ALL):
        reason = "too few different pages to tell"
    elif focus > FOCUS:
        reason = "views gather on a few pages"
    elif coverage >= HALF:
        suspect, reason = True, "opened at least half of the catalogue, evenly"
    elif order >= HALF:
        suspect, reason = True, "opened pages mostly in catalogue order, evenly"
    else:
        reason = "neither half of the catalogue nor its order"
    return {"visitor": visitor, "suspect": suspect, "reason": reason, "pages": pages, "views": len(places),
            "coverage": coverage, "focus": focus, "order": order}


def _clean(page):
    """The address without its query, its fragment and its last slash."""
    path = page.split("#")[0].split("?")[0]
    return path.rstrip("/") or "/"


def _readable(visit):
    if not isinstance(visit, (list, tuple)) or len(visit) != 3:
        return False
    visitor, time, page = visit
    number = type(time) in (int, float) and abs(time) < float("inf")
    return number and isinstance(visitor, str) and visitor != "" and isinstance(page, str)

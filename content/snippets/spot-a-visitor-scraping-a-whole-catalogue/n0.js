/**
 * Spot a visitor who collects a whole catalogue, page by page.
 *
 * Level N0. For each visitor, four counts on the server's log: how many
 * different product pages, what part of the catalogue, how evenly the views
 * spread over those pages, and how often the next page is a neighbour in
 * catalogue order. An office behind one address usually comes back to the same
 * popular pages; a scraper does not. Speed is not used: a slow scraper is as slow as a
 * person. No dependency.
 *
 * `visits` are [visitor, time in seconds, page address], in any order.
 * `catalogue` lists the product addresses in the order of your site map.
 *
 * The caller's part:
 * - keep only successful page views, over the longest period you hold (a week
 *   catches a scraper that a day does not);
 * - `visitor` is what your server observed: the address of the connection, or
 *   the account. Never a header the client can write. Group IPv6 by /64;
 * - `known` holds the search robots you want, by verified address (reverse then
 *   forward DNS, or the published ranges), never by the name they give;
 * - read `outside`: if it counts most of your views, the two lists do not write
 *   addresses the same way, and nobody will be flagged;
 * - a flag asks for a look, not for a block: a very thorough buyer, or a team
 *   sharing out the catalogue, reads like a scraper.
 *
 * Under `minPages` different pages, a visitor is flagged only for opening nine
 * tenths of the catalogue, and never under 10 pages. So a small shop is covered,
 * and a customer who looks at everything in it is flagged too.
 *
 * Not seen: a scraper that only reads listing pages or an API; one that stops
 * before half of the catalogue without following its order; one that goes back so
 * often to the same few pages that it reads like an office.
 */
const NEAR = 5; // neighbours in catalogue order: at most this many places apart
const HALF = 50; // percent: of the catalogue opened, or of moves made to a neighbour
const FOCUS = 25; // percent of views on the most opened tenth of the pages; even is 10
const NEARLY_ALL = 90; // percent opened that is enough in a small catalogue
const FEWEST = 10; // and the fewest pages it takes

export function findScrapers(visits, catalogue, { known = [], minPages = 50 } = {}) {
  // Tracking codes are dropped, unless the query is what tells two products apart.
  const pages = [...new Set(catalogue)];
  const clean = new Set(pages.map(cleanAddress)).size === pages.length ? cleanAddress : String;
  const position = new Map(pages.map((page, place) => [clean(page), place]));
  const wanted = new Set(known);
  const seen = new Map();
  let outside = 0;
  let unreadable = 0;
  for (const visit of visits) {
    if (!readable(visit)) {
      unreadable += 1;
      continue;
    }
    const [visitor, time, page] = visit;
    const place = position.get(clean(page));
    if (place === undefined) outside += 1;
    else if (seen.has(visitor)) seen.get(visitor).push([time, place]);
    else seen.set(visitor, [[time, place]]);
  }
  const visitors = [...seen].map(([who, views]) => judge(who, views, position.size, wanted.has(who), minPages));
  visitors.sort((a, b) => b.suspect - a.suspect || b.pages - a.pages || (a.visitor < b.visitor ? -1 : 1));
  return { visitors, outside, unreadable };
}

function judge(visitor, views, total, known, minPages) {
  const places = views.sort((a, b) => a[0] - b[0]).map(([, place]) => place);
  const tally = new Map();
  for (const place of places) tally.set(place, (tally.get(place) ?? 0) + 1);
  const counts = [...tally.values()].sort((a, b) => b - a);
  const pages = counts.length;
  const top = counts.slice(0, Math.ceil(pages / 10)).reduce((sum, n) => sum + n, 0);
  const moves = places.slice(1).map((place, i) => Math.abs(place - places[i])).filter((move) => move > 0);
  const coverage = Math.floor((100 * pages) / total);
  const focus = Math.floor((100 * top) / places.length);
  const order = Math.floor((100 * moves.filter((move) => move <= NEAR).length) / Math.max(1, moves.length));
  const answer = (suspect, reason) => ({ visitor, suspect, reason, pages, views: places.length, coverage, focus, order });
  if (known) return answer(false, 'on your list of known visitors');
  if (pages < minPages && (pages < FEWEST || coverage < NEARLY_ALL)) return answer(false, 'too few different pages to tell');
  if (focus > FOCUS) return answer(false, 'views gather on a few pages');
  if (coverage >= HALF) return answer(true, 'opened at least half of the catalogue, evenly');
  if (order >= HALF) return answer(true, 'opened pages mostly in catalogue order, evenly');
  return answer(false, 'neither half of the catalogue nor its order');
}

/** The address without its query, its fragment and its last slash. */
function cleanAddress(page) {
  let path = page.split('#')[0].split('?')[0];
  while (path.endsWith('/')) path = path.slice(0, -1);
  return path || '/';
}

function readable(visit) {
  if (!Array.isArray(visit) || visit.length !== 3) return false;
  const [visitor, time, page] = visit;
  return Number.isFinite(time) && typeof visitor === 'string' && visitor !== '' && typeof page === 'string';
}

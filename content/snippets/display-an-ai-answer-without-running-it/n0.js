/**
 * Show a model's formatted answer without letting it act on the reader.
 *
 * Render the Markdown first, with raw HTML switched off, then pass the HTML here, last.
 * Anything that rewrites the page afterwards (turning plain text into links, emoji or
 * mention plugins) can put an address back.
 *
 * What comes out: a closed list of formatting tags. No image is ever loaded (its "alt"
 * text stays), and a link keeps its address only if it starts with https:// and its host
 * is in `allowedHosts`, written in full (no subdomain is implied). An accented host has to
 * be listed in its xn-- form, and only addresses written in that form keep their link.
 *
 * Superscripts and subscripts, list numbers, merged table cells and task-list boxes (locked)
 * stay. A tag outside the list goes. Its text either goes too or stays, run into the words
 * around it, and that can change what is read: a formula laid out by a maths extension
 * disappears, or "x²" reads "x2". Leave such an extension off, the formula then stays as typed.
 *
 * `removed_addresses` lists the web addresses taken out of links (href) and images (src).
 * It does not list the other things removed: tags, attributes such as table alignment, or
 * addresses such as "javascript:" or "mailto:" (those lose their link). An empty list
 * therefore does not mean "nothing removed".
 *
 * Above 100,000 characters or 2,000 opening tags (a table of a few hundred rows gets
 * there), the whole answer comes out as plain text, and `skipped` says so.
 *
 * In a browser the default DOMPurify works as it is. Under Node, build one on a jsdom
 * window and pass it as `purify`: createDOMPurify(new JSDOM('').window).
 */
import DOMPurify from 'dompurify';

export const MAX_CHARS = 100_000;
// Counted before parsing: deeply nested tags make cleaning slow, and overflow jsdom
// (a RangeError near a few thousand levels).
export const MAX_TAGS = 2_000;
// "sup", "dt", "div" and the like are here for the reader: without the tag, 10<sup>6</sup> reads 106.
const TAGS = [
  'a', 'b', 'blockquote', 'br', 'caption', 'code', 'dd', 'del', 'details', 'div', 'dl', 'dt',
  'em', 'figcaption', 'figure', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hr', 'i', 'img', 'input',
  'li', 'ol', 'p', 'pre', 'q', 's', 'section', 'strong', 'sub', 'summary', 'sup', 'table',
  'tbody', 'td', 'tfoot', 'th', 'thead', 'tr', 'ul',
];
// "src" is listed only so that the hook below reports it: the hook always drops it.
const ATTRIBUTES = {
  a: ['href'], img: ['src', 'alt'], input: ['checked', 'type'], li: ['value'],
  ol: ['start', 'reversed', 'type'], td: ['colspan', 'rowspan'], th: ['colspan', 'rowspan'],
};
// Stricter than a URL parser on purpose: no user name, no backslash, no space. Browsers and
// libraries disagree on those, and the disagreement is how a host check gets fooled.
const ADDRESS = /^https:\/\/([a-z0-9.-]+)(?::443)?(?:[/?#][^\\\x00-\x20]*)?$/i;
const WEB = /^\s*(?:https?:|(?![a-z][a-z0-9+.-]*:))/i;

const escapeHtml = (text) => text
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#x27;');

const asText = (text, why) => ({ html: `<pre>${escapeHtml(text)}</pre>`, removed_addresses: [], skipped: why });

export function safeHtml(rendered, allowedHosts = [], purify = DOMPurify) {
  if (typeof rendered !== 'string') throw new TypeError('rendered must be a string');
  if (typeof allowedHosts === 'string') {
    throw new TypeError('allowedHosts must be a list of host names, not one string');
  }
  // Without a DOM, DOMPurify cannot work: refuse rather than return the input untouched.
  if (!purify.isSupported) throw new Error('DOMPurify has no DOM here: nothing was cleaned');
  if (rendered.length > MAX_CHARS) {
    // Too big to format: show it as text rather than fail the page.
    return asText(rendered, 'longer than the limit: shown as plain text, not formatted');
  }
  // Closing tags do not count.
  if (rendered.split('<').length - rendered.split('</').length > MAX_TAGS) {
    return asText(rendered, 'more tags than the limit: shown as plain text, not formatted');
  }
  const hosts = new Set(allowedHosts.map((host) => host.toLowerCase()));
  const removed = [];
  const keep = (node, data) => {
    const name = data.attrName;
    const known = ATTRIBUTES[node.nodeName.toLowerCase()]?.includes(name);
    // A task-list box keeps its type; any other field loses it, and is locked below.
    const field = name === 'type' && data.attrValue.toLowerCase() !== 'checkbox' && node.nodeName === 'INPUT';
    if (known && !field && name !== 'href' && name !== 'src') return;
    const found = ADDRESS.exec(data.attrValue);
    if (known && name === 'href' && found && hosts.has(found[1].toLowerCase())) return;
    data.keepAttr = false;
    if (known && !field && WEB.test(data.attrValue)) removed.push(data.attrValue);
  };
  const finish = (node) => {
    const tag = node.nodeName.toLowerCase();
    if (tag === 'a') node.setAttribute('rel', 'noopener noreferrer');
    if (tag === 'input') node.setAttribute('disabled', ''); // nobody can click or type in it
  };
  purify.addHook('uponSanitizeAttribute', keep);
  purify.addHook('afterSanitizeAttributes', finish);
  try {
    const html = purify.sanitize(rendered, {
      ALLOWED_TAGS: TAGS,
      ALLOWED_ATTR: Object.values(ATTRIBUTES).flat(),
      ALLOW_DATA_ATTR: false,
      ALLOW_ARIA_ATTR: false,
    });
    return { html, removed_addresses: removed, skipped: null };
  } finally {
    purify.removeHook('uponSanitizeAttribute', keep);
    purify.removeHook('afterSanitizeAttributes', finish);
  }
}

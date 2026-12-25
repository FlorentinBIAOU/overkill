/**
 * Sort the images of a page: which ones need a description, and which do not.
 *
 * Rung N0. The markup answers part of the question before anybody looks at a
 * picture. A one-pixel tracker wants an empty text. An image alone in a link
 * has to name the link, not the picture. A photo beside its own link text may
 * well want nothing at all. The same file in three places calls for three
 * answers, and only the page tells them apart.
 *
 * What this file does not do is look at the picture. It writes one alternative
 * text only, the empty one, and only for what the markup hides or shrinks to a
 * pixel. Everything else comes back as a question with what is needed to
 * answer it: the caption, or the text of the link.
 *
 * An existing text is flagged when it ends with an image extension, when it is a
 * bare word such as « image » or an automatic name, or when it repeats the
 * caption. A flag is a question, not a verdict: « Photo » can be the right name
 * for a button, and « map.png » for a link to that very file. Any other text
 * comes back « unchecked »: it may describe another picture, and nothing here
 * would know. That includes a text equal to the name of the file, right for a
 * logo (« Airbus » for airbus.svg) and wrong for « plage-2 »: the reason says so.
 * An empty text the author wrote comes back « declared empty », for the same
 * reason.
 *
 * « Hidden » is read on the image and on its link, not on the boxes around
 * them, and a link that has nothing but a tooltip (« title ») counts as unnamed.
 *
 * Only « img » elements are sorted. Inline SVG, image buttons and inline CSS
 * backgrounds are counted in « not_read »; images set by a style
 * sheet or a script are not in the HTML and are not even counted.
 */

import { parseHTML } from 'linkedom';

const BLANKS = /[\s\u{200B}\u{FEFF}]+/gu;
const EXTENSION = /(?<=\S)\.(jpe?g|png|gif|webp|avif|svg|bmp|tiff?|heic)$/i;
// What a camera, a phone or an editor writes when nobody wrote anything.
const PLACEHOLDER = new RegExp('^(img|dscn?|pxl|image|photo|picture|graphic|icon|untitled|sans titre|screenshot|'
  + 'capture d.e?.cran|whatsapp image|(p|dji_|gopr)(?=[0-9]{4}))([\\s_().:,0-9-]|à|at)*$', 'i');

const tidy = (text) => (text ?? '').replace(BLANKS, ' ').trim();

/** The text of an element, words of neighbouring tags kept apart. */
function textOf(node) {
  if (node.nodeType === 3) return node.data;
  if (/^(script|style)$/i.test(node.nodeName)) return '';
  return [...(node.childNodes ?? [])].map((child) => (child.nodeType === 3 ? child.data : ` ${textOf(child)} `)).join('');
}

/** One entry per image, in page order: decision, alt, reason, and context. */
export function sortImages(html) {
  const { document } = parseHTML('<html><body>' + (typeof html === 'string' ? html : ''));
  // HTML ignores the case of attribute names, this parser does not. Written twice, the first one counts.
  for (const element of document.querySelectorAll('*')) {
    const seen = new Set();
    for (const { name, value } of [...element.attributes]) {
      const lower = name.toLowerCase();
      if (name !== lower && !seen.has(lower)) element.setAttribute(lower, value);
      seen.add(lower);
    }
  }
  const images = [...document.querySelectorAll('img')].map(decide);
  const others = 'svg, [type="image" i], [style*="background"]';
  return { images, not_read: document.querySelectorAll(others).length,
    reason: images.length ? null : 'no img element in this HTML' };
}

function decide(image) {
  const get = (name) => image.getAttribute(name);
  const holder = image.closest('a[href], button');
  const src = tidy(get('data-src') || get('src'));
  const written = get('alt') ?? get('aria-label');
  const alt = written === null ? null : tidy(written);
  const captionNode = image.closest('figure')?.querySelector('figcaption');
  const caption = captionNode ? tidy(textOf(captionNode)) : '';
  const link = holder ? nameOf(holder, image) : '';
  // A link named by its image alone may well carry the words of the caption beside it.
  const flaw = flawOf(alt, link || !holder ? caption : '');
  const answer = (decision, reason, text = null) => (
    { src: [...src].slice(0, 80).join(''), caption, link, decision, alt: text, reason });

  const setAside = holder?.getAttribute('aria-hidden')?.toLowerCase() === 'true';
  const hidden = ['presentation', 'none'].includes(get('role')?.toLowerCase())
    || get('aria-hidden')?.toLowerCase() === 'true' || ['width', 'height'].every((side) => ['0', '1'].includes(get(side)));
  if (holder && !setAside && !link && (flaw || hidden || !alt)) {
    const nameless = 'no text, label or other image names this link or button';
    return answer('name the link', alt && !hidden ? flaw : nameless);
  }
  if (setAside || hidden) {
    return answer('empty', 'the markup hides this image or its link, or shrinks it to a pixel', '');
  }
  if (link && (flaw || alt.toLowerCase() === link.toLowerCase())) {
    return answer('confirm empty', 'the link or button already carries the text given in « link »');
  }
  if (flaw) return answer('describe', flaw);
  if (!alt) return answer('declared empty', 'the author left the text empty and nothing here checks why', '');
  if (alt.toLowerCase() === stemOf(src)) {
    return answer('unchecked', 'the text is also the name of the file and was not compared with the picture', alt);
  }
  return answer('unchecked', 'a text is present and was not compared with the picture', alt);
}

/** What the markup alone proves wrong with a text, or null. */
function flawOf(alt, caption) {
  if (!alt) return alt === null ? 'no alternative text' : null;
  if (EXTENSION.test(alt)) return 'the text ends like the name of an image file';
  if (PLACEHOLDER.test(alt)) return 'the text is only a generic word or an automatic name';
  return alt.toLowerCase() === caption.toLowerCase() ? 'the text repeats the caption' : null;
}

/** The name of the file, without its folder or its extension. */
function stemOf(src) {
  let stem = src.split(/[?#]/)[0].split('/').at(-1);
  try { stem = decodeURIComponent(stem); } catch { /* a stray « % »: kept as written */ }
  return stem.replace(EXTENSION, '').toLowerCase();
}

/** What names a link or button once this image is set aside; aria-labelledby comes back as an id. */
function nameOf(holder, image) {
  const others = [...holder.querySelectorAll('img')].filter((other) => other !== image);
  return [holder.getAttribute('aria-labelledby'), holder.getAttribute('aria-label'), textOf(holder),
    ...others.map((other) => other.getAttribute('alt'))]
    .map(tidy).find(Boolean) ?? '';
}

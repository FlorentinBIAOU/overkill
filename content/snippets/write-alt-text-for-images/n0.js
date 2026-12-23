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
 * An existing text is flagged when it is a file name, a bare word such as
 * « image », or the caption again. Any other text comes back « unchecked »: it
 * may describe another picture, and nothing here would know. An empty text the
 * author wrote comes back « declared empty », for the same reason.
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
const EXTENSION = /\.(jpe?g|png|gif|webp|avif|svg|bmp|tiff?|heic)$/i;
// What a camera, a phone or an editor writes when nobody wrote anything.
const PLACEHOLDER = new RegExp('^(img|dscn?|pxl|image|photo|picture|graphic|icon|untitled|sans titre|screenshot|'
  + 'capture d.e?.cran|whatsapp image)([\\s_().:,0-9-]|à|at)*$', 'i');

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
  const images = [...document.querySelectorAll('img')].map(decide);
  const others = 'svg, input[type="image"], [style*="background"]';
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
  const flaw = flawOf(alt, src, caption);
  const answer = (decision, reason, text = null) => (
    { src: [...src].slice(0, 80).join(''), caption, link, decision, alt: text, reason });

  const setAside = holder?.getAttribute('aria-hidden') === 'true';
  if (holder && !setAside && !link && (flaw || !alt)) {
    return answer('name the link', 'no text, label or other image names this link or button');
  }
  const pixel = ['width', 'height'].every((side) => ['0', '1'].includes(get(side)));
  if (setAside || ['presentation', 'none'].includes(get('role')) || get('aria-hidden') === 'true' || pixel) {
    return answer('empty', 'the markup hides this image or its link, or shrinks it to a pixel', '');
  }
  if (link && (flaw || alt.toLowerCase() === link.toLowerCase())) {
    return answer('confirm empty', 'the link or button already carries the text given in « link »');
  }
  if (flaw) return answer('describe', flaw);
  if (!alt) return answer('declared empty', 'the author left the text empty and nothing here checks why', '');
  return answer('unchecked', 'a text is present and was not compared with the picture', alt);
}

/** What the markup alone proves wrong with a text, or null. */
function flawOf(alt, src, caption) {
  if (!alt) return alt === null ? 'no alternative text' : null;
  let stem = src.split('?')[0].split('/').at(-1);
  try { stem = decodeURIComponent(stem); } catch { /* a stray « % »: kept as written */ }
  stem = stem.replace(EXTENSION, '').toLowerCase();
  if (EXTENSION.test(alt) || alt.toLowerCase() === stem) return 'the text is a file name';
  if (PLACEHOLDER.test(alt)) return 'the text is a placeholder';
  return alt.toLowerCase() === caption.toLowerCase() ? 'the text repeats the caption' : null;
}

/** What names a link or button once this image is set aside; aria-labelledby comes back as an id. */
function nameOf(holder, image) {
  const others = [...holder.querySelectorAll('img')].filter((other) => other !== image);
  return [holder.getAttribute('aria-labelledby'), holder.getAttribute('aria-label'), textOf(holder),
    ...others.map((other) => other.getAttribute('alt'))]
    .map(tidy).find(Boolean) ?? '';
}

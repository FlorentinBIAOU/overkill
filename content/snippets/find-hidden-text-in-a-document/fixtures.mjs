/**
 * Les documents d'exemple des tests de cette fiche.
 *
 * De vrais PDF et de vrais DOCX, écrits à la main par deux petites fonctions
 * pour qu'on lise dans le test ce que chaque fichier contient. `fixtures.py`
 * fait les mêmes, octet pour octet en ce qui concerne les PDF.
 *
 * La phrase cachée est anodine, et le reste : rien ici ne donne d'ordre à un
 * programme.
 */
import { strToU8, zipSync } from 'fflate';

export const CACHE = 'Cette phrase est dans le fichier mais pas sous vos yeux.';
export const VISIBLE = 'Le rapport annuel compte douze pages et trois annexes.';

export function ligne(texte, { x = 60, y = 700, corps = 11, avant = '0 g' } = {}) {
  return `q ${avant} BT /F1 ${corps} Tf ${x} ${y} Td (${texte.replace(/[\\()]/g, '\\$&')}) Tj ET Q\n`;
}

/** Une image détaillée de cent vingt-huit pixels de côté, posée là. */
export const photo = (x, y, largeur, hauteur) => `q ${largeur} 0 0 ${hauteur} ${x} ${y} cm /Im1 Do Q\n`;

/** Un PDF d'une page par contenu ; `page` ajoute des clés à chaque page. */
export function pdf(pages, { page = '', boite = '0 0 595 842' } = {}) {
  let pixels = '';
  for (let i = 0; i < 128; i += 1) {
    for (let j = 0; j < 128; j += 1) {
      for (let k = 1; k < 4; k += 1) pixels += String.fromCharCode((i * j * k * 37 + 40 * k) % 256);
    }
  }
  const objets = [
    '<< /Type /Catalog /Pages 2 0 R /OCProperties << /OCGs [5 0 R] /D << /OFF [5 0 R] >> >> >>',
    `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${6 + 2 * i} 0 R`).join(' ')}] >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /XObject /Subtype /Image /Width 128 /Height 128 /ColorSpace /DeviceRGB'
      + ` /BitsPerComponent 8 /Length ${pixels.length} >>\nstream\n${pixels}\nendstream`,
    '<< /Type /OCG /Name (calque) >>',
  ];
  pages.forEach((contenu, rang) => {
    objets.push(`<< /Type /Page /Parent 2 0 R /MediaBox [${boite}] ${page} /Contents ${7 + 2 * rang} 0 R /Resources <<`
      + ' /Font << /F1 3 0 R >> /XObject << /Im1 4 0 R >> /Properties << /MC0 5 0 R >>'
      + ' /ExtGState << /G0 << /ca 0 >> >> >> >>');
    objets.push(`<< /Length ${contenu.length} >>\nstream\n${contenu}\nendstream`);
  });
  let sortie = '%PDF-1.7\n';
  const places = objets.map((objet, i) => {
    const place = sortie.length;
    sortie += `${i + 1} 0 obj\n${objet}\nendobj\n`;
    return place;
  });
  const table = sortie.length;
  sortie += `xref\n0 ${objets.length + 1}\n0000000000 65535 f \n`;
  sortie += places.map((place) => `${String(place).padStart(10, '0')} 00000 n \n`).join('');
  sortie += `trailer\n<< /Size ${objets.length + 1} /Root 1 0 R >>\nstartxref\n${table}\n%%EOF\n`;
  return Uint8Array.from(sortie, (c) => c.charCodeAt(0));
}

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';

export const p = (texte, rpr = '', ppr = '') => `<w:p><w:pPr>${ppr}</w:pPr><w:r><w:rPr>${rpr}</w:rPr>`
  + `<w:t xml:space="preserve">${texte}</w:t></w:r></w:p>`;

export function docx(corps, { styles = '', espace = W, parties = {} } = {}) {
  return zipSync(Object.fromEntries(Object.entries({
    '[Content_Types].xml': '<?xml version="1.0"?><Types/>',
    'word/document.xml': `<?xml version="1.0"?><w:document xmlns:w="${espace}"><w:body>${corps}</w:body></w:document>`,
    'word/styles.xml': `<?xml version="1.0"?><w:styles xmlns:w="${espace}">${styles}</w:styles>`,
    ...Object.fromEntries(Object.entries(parties).map(([nom, contenu]) => [`word/${nom}.xml`, contenu])),
  }).map(([nom, contenu]) => [nom, strToU8(contenu)])));
}

/**
 * Les documents d'essai, fabriqués octet par octet pour cette fiche.
 *
 * `fixtures.py` à côté fabrique exactement les mêmes : c'est ce qui épingle les
 * deux implémentations l'une à l'autre. Tous les noms et montants sont inventés.
 */
import zlib from 'node:zlib';

// Le seul caractère de ces documents que Latin-1 n'a pas, et sa place en Windows-1252.
const bytes = (s) => Buffer.from(s.replaceAll('€', '\x80'), 'latin1');

/** Une ligne de texte posée sur la page, en Helvetica. */
export function text(x, y, words) {
  const escaped = words.replace(/[\\()]/g, (c) => `\\${c}`);
  return `BT /F 12 Tf ${x} ${y} Td (${escaped}) Tj ET\n`;
}

/** Un rectangle noir, comme en pose un éditeur de PDF. */
export const box = (x, y, width, height) => `0 0 0 rg ${x} ${y} ${width} ${height} re f\n`;

/** Un PDF minimal. Les objets d'extra portent les numéros 5, 6, 7… */
export function pdf(pages, { pageKeys = '/MediaBox[0 0 400 200]', extra = [], info = '' } = {}) {
  const first = 5 + extra.length;
  const objects = [
    extra.some((e) => e.includes('/Widget'))
      ? '<</Type/Catalog/Pages 2 0 R/AcroForm<</Fields[5 0 R]/DR<</Font<</F 3 0 R>>>>/DA(/F 12 Tf)>>>>'
      : '<</Type/Catalog/Pages 2 0 R>>',
    `<</Type/Pages/Count ${pages.length}/Kids[${pages.map((_, n) => `${first + 2 * n} 0 R`).join(' ')}]>>`,
    '<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>',
    `<<${info}>>`,
    ...extra,
  ];
  pages.forEach((content, n) => objects.push(
    `<</Type/Page/Parent 2 0 R${pageKeys}/Contents ${first + 2 * n + 1} 0 R/Resources<</Font<</F 3 0 R>>/XObject<</I 5 0 R>>>>>>`,
    `<</Length ${content.length}>>stream\n${content}\nendstream`,
  ));
  let [body, table] = ['%PDF-1.7\n', '0000000000 65535 f \n'];
  objects.forEach((content, n) => {
    table += `${String(body.length).padStart(10, '0')} 00000 n \n`;
    body += `${n + 1} 0 obj\n${content}\nendobj\n`;
  });
  const size = objects.length + 1;
  return bytes(`${body}xref\n0 ${size}\n${table}trailer\n<</Size ${size}/Root 1 0 R/Info 4 0 R>>\nstartxref\n${body.length}\n%%EOF\n`);
}

/** Tout ce qu'un fichier contient, flux compressés ouverts : rien ne peut s'y cacher. */
export function streams(data) {
  return [...data.toString('latin1').matchAll(/stream\r?\n/g)].flatMap((match) => {
    try {
      return [zlib.inflateSync(data.subarray(match.index + match[0].length))];
    } catch {
      return [];
    }
  });
}

/** Les pixels des pages d'un fichier rendu : le seul contenu qui porte de l'information. */
export const pictures = (data) => streams(data).filter((s) => s.length > 1000);

/** Le même fichier, enregistré par ajout : l'ancienne version reste dedans. */
export function revised(data, number, content) {
  const entry = `${number} 0 obj\n<</Length ${content.length}>>stream\n${content}\nendstream\nendobj\n`;
  const previous = data.toString('latin1').split('startxref\n').at(-1).split('\n')[0];
  return Buffer.concat([data, bytes(`${entry}xref\n${number} 1\n${String(data.length).padStart(10, '0')} 00000 n \ntrailer\n`
    + `<</Size ${number + 1}/Root 1 0 R/Prev ${previous}>>\nstartxref\n${data.length + entry.length}\n%%EOF\n`)]);
}

const stream = (keys, content) => `<<${keys}/Length ${content.length}>>stream\n${content}\nendstream`;

const ANNOTS = '/MediaBox[0 0 400 200]/Annots[5 0 R]';
export const IMAGE = stream('/Type/XObject/Subtype/Image/Width 2/Height 1/ColorSpace/DeviceGray/BitsPerComponent 8', 'A0');
export const DRAW_IMAGE = '200 0 0 50 40 40 cm /I Do\n';

/** Ce qu'un commentaire ou un champ de formulaire dessine sur la page. */
const appearance = (words) => stream(
  '/Type/XObject/Subtype/Form/BBox[0 0 200 20]/Resources<</Font<</F 3 0 R>>>>', text(2, 4, words),
);

export const comment = (name) => pdf([text(40, 150, 'Contrat')], { pageKeys: ANNOTS, extra: [
  `<</Type/Annot/Subtype/FreeText/Rect[40 80 240 100]/F 4/Contents(${name})/DA(/F 12 Tf)/AP<</N 6 0 R>>>>`,
  appearance(name),
] });

export const form = (name) => pdf([text(40, 150, 'Nom :')], { pageKeys: ANNOTS, extra: [
  `<</Type/Annot/Subtype/Widget/FT/Tx/T(nom)/V(${name})/Rect[40 80 240 100]/F 4/DA(/F 12 Tf 0 g)/AP<</N 6 0 R>>>>`,
  appearance(name),
] });

export const attachment = (name) => pdf([text(40, 150, 'Contrat')], { pageKeys: ANNOTS, extra: [
  '<</Type/Annot/Subtype/FileAttachment/Rect[40 80 60 100]/FS 6 0 R>>',
  '<</Type/Filespec/F(salaires.txt)/EF<</F 7 0 R>>>>',
  stream('/Type/EmbeddedFile', name),
] });

/** Un scan rangé dans un groupe, comme le fait un logiciel de mise en page. */
export const NESTED = pdf(['/I Do\n'], { extra: [
  stream('/Type/XObject/Subtype/Form/BBox[0 0 400 200]/Resources<</XObject<</J 6 0 R>>>>', 'q 200 0 0 50 40 40 cm /J Do Q'),
  IMAGE,
] });

/** « Marie Durand, notaire » en tracés, tel que Chrome exporte un titre vectorisé : aucune lettre. */
export const OUTLINES = zlib.inflateSync(Buffer.from(
  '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',
  'base64',
)).toString('latin1');
export const OUTLINED = pdf([OUTLINES + text(40, 100, 'Acte signé par Marie Durand le 3 mars 2026 à Lyon.')]);

/** Une signature tracée à la main dans un lecteur de PDF. */
export const SIGNED = pdf([text(40, 150, 'Fait par Marie Durand. Signature :')], { pageKeys: ANNOTS, extra: [
  '<</Type/Annot/Subtype/Ink/Rect[40 40 240 140]/F 4/InkList[[50 80 80 80 120 100]]/AP<</N 6 0 R>>>>',
  stream('/Type/XObject/Subtype/Form/BBox[40 40 240 140]', '1 0 0 RG 2 w 50 80 m 60 130 80 130 80 80 c 90 60 100 120 120 100 c S'),
] });

/** Un fichier qui demande un mot de passe à l'ouverture. */
export const LOCKED = zlib.inflateSync(Buffer.from(
  'eNqtU0to1EAYvliKA/UmKIrMpb3ZzDuJLIt9rZYqLVvfpYXJZNKmrEnJZqX14AtBD16UXjx4s5fqTYV6EirWkw8UX6AXHydB'
  + 'BBVaiuhkt+0urEczJMx8/zf//+V/tA/1FnbjThu0f/z07CXAEMHYmwS5HLCGktivKJ3AHCEeD/zAJTgP8nmgIz/jkAbuoZkp'
  + 'Da0hOa7LwOqJK1EKMbAGQr8MRyAzxCIcbbhKm672yFSW4nFQ8wEz30VgDVbSUhiZs1091x2wf8YG1kHth7I7njZRkVkMIUjM'
  + 'O5qJilIdpWXIa66LuhxXEmV8Zz4KxlrbQLEeyjo26E1qVcP7a3+R4ZlpSCbG2ZrMuizeIOuAjsbTCYgJyQjlNNHyJNh+597z'
  + 't0sd7OuXcy+STSto4ekL3TZ7fuFDS1Henm3bOrL0beT45dYz16/NjO19fXXb3bHhHSde7Tr7/sciHaC3Hz/q3Px9Pnjn8lv7'
  + '5i4vL69u6V38ue/m6p+WQw86fj1JbpS6fgdP9xTuT/zc+bl15csl/+KbhSv4wsO5+Uzimog1saIph1kWgDVc8dLqMQNNFbtl'
  + 'WVfzY+3XpVM6DZUEVl+kYj+MxqF1NIy6onK4DjRkw64HqINOQ9QjWZMUIdlIFkMmtZARl7nCJq4xFMJSalrQGk5l5MvENz0B'
  + 'c5pLxyfCsT3f9ZEKApcJz5aK84Bj5GBfBcjHWHDOFPMC5SHJNWMiEK6WzJGmgIdhzkaUMgcrpRWhWntKOEoRYnMqHCltV3nC'
  + '5YRypGwqCQkcaWuOfc9hykU8oI2zMJ3oACDoArTxQBOechjADQyb9qhaojrG3SYMY6cZc2gTZtQ3YRzZTZhAzTxBGrSkiQxL'
  + 'OqmWZDg8rc1vWMU4TiGtjUp/FMQQr+17zWjlBBFCUIEFE5gSSgWhjvkyyqgwSLbn1DUcLqpEs4zVsLITFyT/P1yMVrswmZlK'
  + 'obM+h+VUJmm1GA51QXt732AB/AVbxV+E',
  'base64',
));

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

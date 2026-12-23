/** Le tri des images d'une page, sans modèle et sans regarder l'image. */
import test from 'node:test';
import assert from 'node:assert/strict';

import { sortImages } from './n0.js';

const PAGE = `<!doctype html><html><body>
<img src="/pixel.gif" width="1" height="1">
<button><img src="/loupe.svg"> Rechercher</button>
<a href="/"><img src="/logo.png"></a>
<a href="/p/12"><img src="/chaussure.jpg"><h3>Chaussure Aurore</h3><span>49 €</span></a>
<a href="/p/12"><img src="/chaussure.jpg"></a>
<figure><img src="/chaussure.jpg"><figcaption>La semelle après 500 km</figcaption></figure>
<img src="/2026/IMG_2041.jpg" alt="IMG_2041">
<img src="/tableau.jpg" alt="">
<img src="/filet.png" alt="">
<img src="/port.jpg" alt="Le port de Sète au lever du jour">
</body></html>`;

const decisions = (html) => sortImages(html).images.map((image) => image.decision);
const one = (html) => sortImages(html).images[0];

test('point de rupture : un tableau déclaré vide ressort comme un filet', () => {
  const [painting, border] = sortImages(PAGE).images.slice(7, 9);
  assert.deepEqual([painting.src, border.src], ['/tableau.jpg', '/filet.png']);
  for (const image of [painting, border]) {
    assert.equal(image.decision, 'declared empty');
    assert.equal(image.reason, 'the author left the text empty and nothing here checks why');
  }
  // Témoin : sans attribut alt, le même tableau est signalé.
  assert.equal(one('<img src="/tableau.jpg">').decision, 'describe');
});

test('un texte faux ressort non vérifié', () => {
  const wrong = one('<img src="/port.jpg" alt="Un chat sur un canapé">');
  assert.deepEqual([wrong.decision, wrong.reason],
    ['unchecked', 'a text is present and was not compared with the picture']);
});

test('dix images, un seul texte écrit', () => {
  assert.deepEqual(decisions(PAGE), [
    'empty', 'confirm empty', 'name the link', 'confirm empty', 'name the link',
    'describe', 'describe', 'declared empty', 'declared empty', 'unchecked']);
  const written = sortImages(PAGE).images.filter((image) => image.decision === 'empty');
  assert.deepEqual(written.map((image) => image.src), ['/pixel.gif']);
});

test('le même fichier à trois places appelle trois réponses', () => {
  const same = sortImages(PAGE).images.filter((image) => image.src === '/chaussure.jpg');
  assert.deepEqual(same.map((image) => image.decision), ['confirm empty', 'name the link', 'describe']);
  assert.equal(same[0].link, 'Chaussure Aurore 49 €');
  assert.equal(same[0].reason, 'the link or button already carries the text given in « link »');
  assert.equal(same[1].reason, 'no text, label or other image names this link or button');
  assert.deepEqual([same[2].reason, same[2].caption], ['no alternative text', 'La semelle après 500 km']);
});

test('ce que le balisage cache reçoit un texte vide', () => {
  for (const html of ['<img src="a.png" role="presentation">', '<img src="a.png" role="none">',
    '<img src="a.png" aria-hidden="true">', '<img src="a.gif" width="1" height="0">',
    '<a href="/x" aria-hidden="true"><img src="a.png" alt=""></a>']) {
    const image = one(html);
    assert.deepEqual([image.decision, image.alt], ['empty', '']);
    assert.equal(image.reason, 'the markup hides this image or its link, or shrinks it to a pixel');
  }
  // Une image cachée, seule dans un lien visible, laisse ce lien sans nom.
  assert.equal(one('<a href="/x"><img src="a.png" aria-hidden="true"></a>').decision, 'name the link');
  // Au-dessus du pixel, et sur une boîte englobante, rien n'est conclu.
  assert.equal(one('<img src="a.gif" width="2" height="1">').decision, 'describe');
  assert.equal(one('<div aria-hidden="true"><img src="a.gif"></div>').decision, 'describe');
});

test('les textes que personne n’a écrits', () => {
  for (const alt of ['IMG_2041', 'DSC 0042', 'image', 'Photo 3', 'Capture d’écran 2026-12-01 à 10.22.33',
    'Screenshot 2026-12-01 at 10.22.33', 'WhatsApp Image 2026-12-01 at 10.22.33', 'sans titre', 'P1020304', 'DJI_0042',
    'Capture d’écran 3'.normalize('NFD')]) {
    assert.equal(one(`<img src="x.jpg" alt="${alt}">`).reason, 'the text is only a generic word or an automatic name', alt);
  }
  assert.equal(one('<img src="x.jpg" alt="plage.JPG">').reason, 'the text ends like the name of an image file');
  const caption = '<figure><img src="x.jpg" alt="Le port"><figcaption>Le  port</figcaption></figure>';
  assert.equal(one(caption).reason, 'the text repeats the caption');
  for (const alt of ['Photo de classe', 'Imagerie médicale', 'Image du port', 'Icône décorative', 'DJI', 'Le format .svg']) {
    assert.equal(one(`<img src="x.jpg" alt="${alt}">`).decision, 'unchecked', alt);
  }
});

test('un texte égal au nom du fichier peut être le bon', () => {
  // Un logo, un drapeau, une ville : le texte est gardé, et la raison dit l'égalité.
  const same = 'the text is also the name of the file and was not compared with the picture';
  for (const [src, alt] of [['/logos/airbus.svg', 'Airbus'], ['/img/france.png', 'France'], ['/paris.jpg', 'Paris'],
    ['coca-cola.svg', 'Coca-Cola'], ['3m.svg', '3M'], ['/a/plage-2.jpg?w=300', 'Plage-2'], ['/%C3%A9t%C3%A9.png#v2', 'été']]) {
    for (const html of [`<img src="${src}" alt="${alt}">`, `<a href="/x"><img src="${src}" alt="${alt}"></a>`]) {
      const image = one(html);
      assert.deepEqual([image.decision, image.alt, image.reason], ['unchecked', alt, same], html);
    }
  }
  assert.equal(one('<img src="/img/logo-airbus.svg" alt="Airbus">').reason,
    'a text is present and was not compared with the picture');
});

test('un lien dont le seul nom est un mauvais texte', () => {
  for (const [alt, reason] of [['IMG_2041', 'the text is only a generic word or an automatic name'],
    ['plan.png', 'the text ends like the name of an image file'],
    ['Photo', 'the text is only a generic word or an automatic name']]) {
    const image = one(`<a href="/x"><img src="x.jpg" alt="${alt}"></a>`);
    assert.deepEqual([image.decision, image.reason], ['name the link', reason]);
  }
  // Le lien n'a que ce texte : la légende d'à côté, hors du lien, ne le rend pas superflu.
  assert.equal(one('<figure><a href="/g"><img src="v.jpg" alt="Le port"></a><figcaption>Le port</figcaption></figure>').decision,
    'unchecked');
  const hidden = one('<a href="/x"><img src="a.png" alt="Accueil" aria-hidden="true"></a>');
  assert.deepEqual([hidden.decision, hidden.reason],
    ['name the link', 'no text, label or other image names this link or button']);
});

test('attributs en capitales ou sans guillemets', () => {
  const old = '<A HREF="/port"><IMG SRC="/port1.jpg" ALT="Le port de Sète" WIDTH="300"></A>'
    + '<IMG SRC="p.gif" WIDTH="1" HEIGHT="1">';
  assert.deepEqual(sortImages(old).images.map((image) => [image.src, image.decision, image.alt]),
    [['/port1.jpg', 'unchecked', 'Le port de Sète'], ['p.gif', 'empty', '']]);
  assert.deepEqual(decisions('<a href=/fr><img src=/france.png alt=France></a><img src=p.gif width=1 height=1>'),
    ['unchecked', 'empty']);
  assert.deepEqual(decisions('<BUTTON><IMG SRC=loupe.svg> Rechercher</BUTTON>'), ['confirm empty']);
  assert.deepEqual(decisions('<img src="a.png" ROLE="PRESENTATION"><a href="/x" ARIA-HIDDEN="TRUE"><img src="a.png"></a>'),
    ['empty', 'empty']);
  assert.deepEqual(sortImages('<img ALT="un" alt="deux"><img alt="un" ALT="deux">').images.map((image) => image.alt), ['un', 'un']);
  assert.equal(sortImages('<INPUT TYPE="IMAGE" SRC=ok.png><DIV STYLE="background:url(a.png)"></DIV><SVG></SVG>').not_read, 3);
});

test('une image écrite dans une zone de texte n’en est pas une', () => {
  for (const tag of ['textarea', 'title', 'template']) {
    assert.equal(sortImages(`<${tag}><img src=a.png></${tag}><img src=b.png>`).images[0].src, 'b.png', tag);
  }
});

test('ce qui nomme un lien', () => {
  for (const inside of ['aria-label="Accueil"', 'aria-labelledby="t1"']) {
    assert.equal(one(`<a href="/" ${inside}><img src="logo.png"></a>`).decision, 'confirm empty');
  }
  assert.equal(one('<a href="/" title="Accueil"><img src="logo.png"></a>').decision, 'name the link');
  assert.deepEqual(decisions('<a href="/"><img src="a.png" alt="Accueil"><img src="b.png"></a>'),
    ['unchecked', 'confirm empty']);
  assert.deepEqual(decisions('<a name="ancre"><img src="a.png"></a>'), ['describe']);
  assert.deepEqual(decisions('<a href="/"><style>a{b:c}</style><img src="a.png"></a>'), ['name the link']);
});

test('ce qui n’est pas trié est compté', () => {
  const other = '<svg></svg><input type="image" src="ok.png"><div style="background:url(a.png)"></div>';
  assert.deepEqual(sortImages(other), { images: [], not_read: 3, reason: 'no img element in this HTML' });
});

test('production : entrée vide', () => {
  for (const nothing of ['', '   ', null, 'du texte']) {
    assert.deepEqual(sortImages(nothing), { images: [], not_read: 0, reason: 'no img element in this HTML' });
  }
});

test('production : encodage et fins de ligne', () => {
  assert.deepEqual(decisions(PAGE.replaceAll('\n', '\r\n')), decisions(PAGE));
  assert.equal(one('<img src="\r\n x.jpg\n" alt="\r\n">').decision, 'declared empty');
  assert.equal(one('<img src="x.jpg" alt>').decision, 'declared empty');
  assert.equal(one('<img src="x.jpg" alt="&nbsp;">').decision, 'declared empty');
  assert.equal(one('<a href="/"><img src="x.jpg">\u{200B}</a>').decision, 'name the link');
  assert.equal(one('<a href="/"><img src="x.jpg">L&#39;<b>été</b></a>').link, "L' été");
  assert.equal(one('<img src="x.jpg" alt="premier" alt="image">').alt, 'premier');
  assert.equal(one('<img src="p.gif" data-src="/vraie.jpg">').src, '/vraie.jpg');
  assert.equal(one(`<img src="data:image/png;base64,${'A'.repeat(5000)}">`).src.length, 80);
});

test('production : page énorme et HTML hostile', () => {
  const start = performance.now();
  assert.equal(sortImages(PAGE.repeat(100)).images.length, 1000);
  assert.deepEqual(sortImages('<'.repeat(100_000)).images, []);
  assert.equal(sortImages('<figure><img src="a.jpg">'.repeat(500)).images.length, 500);
  assert.deepEqual(decisions(`<img src="a.jpg" alt="image${' at'.repeat(50_000)}x">`), ['unchecked']);
  assert.ok(performance.now() - start < 10_000);
});

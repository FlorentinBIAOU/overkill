/**
 * Essai figé — le brouillon de texte alternatif, et ce que le code y trouve à redire.
 *
 * L'extrait appelle un fournisseur : les six cas sont exécutés à la construction
 * du site avec le double local des tests. La réponse du modèle est écrite dans
 * le cas ; ce que le code refuse, signale ou laisse passer est calculé.
 *
 * L'image envoyée est toujours la même, un aplat bleu de huit pixels sur huit,
 * pour que chacun puisse juger le dernier cas sans voir de photo.
 */
import { FakeLLM } from '../../snippets/_harness/fake-llm.mjs';
import { draftAlt } from '../../snippets/write-alt-text-for-images/n3.js';

const decode = (text) => Uint8Array.from(atob(text), (char) => char.charCodeAt(0));

/** Un aplat bleu, (40, 80, 200) partout : un échantillon de nuancier. */
export const SWATCH = decode(
  'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEUlEQVR4nGPQCDiBFTEMLQkAGplQAcFH9hEAAAAASUVORK5CYII=');
const PDF = decode(btoa('%PDF-1.7'));

const T = {
  fr: {
    langue: 'français',
    refus: 'Refusé avant l’appel',
    vide: '(texte vide)',
    rien: 'Aucun signalement. Une personne doit encore comparer ce texte à l’image.',
    signale: (liste) => `Signalé par le code : ${liste.join(' ; ')}.`,
  },
  en: {
    langue: 'English',
    refus: 'Refused before the call',
    vide: '(empty text)',
    rien: 'No flag. A person still has to compare this text with the image.',
    signale: (liste) => `Flagged by the code: ${liste.join('; ')}.`,
  },
};

const PAGE = {
  fr: 'Nuancier du canapé Aurore. Quatre coloris de tissu, livrés en six semaines.',
  en: 'Swatches for the Aurore sofa. Four fabric colours, delivered in six weeks.',
};

export default {
  level: 'N3',

  note: {
    fr: 'L’image envoyée est un aplat bleu. La réponse du modèle est simulée par le double local des tests : aucun modèle n’a vu cette image. Ce qui est calculé ici, c’est ce que le code refuse, signale ou laisse passer.',
    en: 'The image sent is a plain blue swatch. The model’s answer is simulated by the local double the tests use: no model saw this image. What is computed here is what the code refuses, flags or lets through.',
  },

  async run(page, lang, cas = {}) {
    const t = T[lang];
    const { role, alt, caption, link, file } = cas.simulate ?? {};
    const client = new FakeLLM({ response: JSON.stringify({ role, alt: alt?.[lang] ?? '' }) });
    try {
      const draft = await draftAlt(file ?? SWATCH, page, t.langue, { caption: caption?.[lang], link: link?.[lang], client });
      return {
        output: draft.alt || t.vide,
        note: draft.flags.length ? t.signale(draft.flags) : t.rien,
        signalements: draft.flags,
      };
    } catch (error) {
      return { verdict: { label: t.refus, detail: error.message } };
    }
  },

  cases: [
    {
      label: { fr: 'L’échantillon dans le nuancier', en: 'The swatch among the others' },
      input: PAGE,
      simulate: { role: 'informative', alt: { fr: 'Tissu bleu soutenu', en: 'Deep blue fabric' } },
    },
    {
      label: { fr: 'La même image, seule dans un lien', en: 'The same image, alone in a link' },
      input: PAGE,
      shown: {
        fr: 'la même page ; l’image est le seul contenu d’un lien vers le canapé en bleu',
        en: 'the same page; the image is the only content of a link to the sofa in blue',
      },
      simulate: {
        role: 'link',
        link: { fr: 'Canapé Aurore, version bleue', en: 'Aurore sofa, blue version' },
        alt: { fr: 'Voir le canapé Aurore en bleu', en: 'See the Aurore sofa in blue' },
      },
    },
    {
      label: { fr: 'Déclarée décorative, dans ce même lien', en: 'Called decorative, in that same link' },
      input: PAGE,
      shown: {
        fr: 'la même page et le même lien ; le modèle répond « décorative »',
        en: 'the same page and the same link; the model answers “decorative”',
      },
      simulate: {
        role: 'decorative',
        link: { fr: 'Canapé Aurore, version bleue', en: 'Aurore sofa, blue version' },
      },
    },
    {
      label: { fr: 'Une référence que la page ne donne pas', en: 'A reference the page does not give' },
      input: PAGE,
      simulate: { role: 'informative', alt: { fr: 'Tissu bleu Norvane 320', en: 'Blue Norvane 320 fabric' } },
    },
    {
      label: { fr: 'Un PDF à la place de l’image', en: 'A PDF instead of the image' },
      input: PAGE,
      shown: { fr: 'la même page, avec un fichier PDF', en: 'the same page, with a PDF file' },
      simulate: { role: 'informative', alt: { fr: 'Un tissu', en: 'A fabric' }, file: PDF },
    },
    {
      label: { fr: 'L’aplat bleu décrit rouge', en: 'The blue swatch described as red' },
      input: PAGE,
      simulate: { role: 'informative', alt: { fr: 'Tissu rouge brique', en: 'Brick red fabric' } },
      fails: true,
      why: {
        fr: 'L’image est bleue, le texte dit rouge, et rien n’est signalé. Le code relit les mots contre la page, jamais contre les pixels. Seule une personne qui voit l’image peut refuser ce brouillon.',
        en: 'The image is blue, the text says red, and nothing is flagged. The code reads the words against the page, never against the pixels. Only a person who sees the image can turn this draft down.',
      },
    },
  ],
};

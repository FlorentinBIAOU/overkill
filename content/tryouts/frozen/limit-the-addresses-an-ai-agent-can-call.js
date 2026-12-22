/**
 * Essai figé : l'extrait interroge le DNS et ouvre une connexion. Les deux sont
 * ici des doubles locaux ; la décision est calculée par le vrai extrait.
 */
import { fetchAllowed } from '../../snippets/limit-the-addresses-an-ai-agent-can-call/n0.js';

const ALLOWED = ['api.meteo.example', 'docs.example.org', 'stock.example.org'];
const DNS = { 'stock.example.org': ['10.0.0.5'] };
const REDIRECTS = { 'docs.example.org/guide.zip': 'https://telechargement.example.org/guide.zip' };

const T = {
  fr: { allow: 'Appel autorisé', refuse: 'Appel refusé', failed: 'Sans réponse', none: 'Aucune demande n’est partie.', sent: 'Demande partie vers : ', at: 'Adresse refusée : ' },
  en: { allow: 'Call allowed', refuse: 'Call refused', failed: 'No answer', none: 'No request was sent.', sent: 'Request sent to: ', at: 'Address refused: ' },
};

export default {
  level: 'N0',

  note: {
    fr: 'Trois hôtes sont inscrits : api.meteo.example, docs.example.org et stock.example.org. Le DNS et les sites sont des doubles locaux, aucun appel ne part. La raison affichée est celle que rend l’extrait, en anglais.',
    en: 'Three hosts are listed: api.meteo.example, docs.example.org and stock.example.org. DNS and the sites are local doubles, so no call leaves.',
  },

  async run(input, lang) {
    const sent = [];
    const { decision, reason, url } = await fetchAllowed(input, ALLOWED, {
      resolve: async (host) => DNS[host] ?? ['93.184.215.14'],
      send: async (host, target) => {
        sent.push(host + target);
        const location = REDIRECTS[host + target];
        return { status: location ? 302 : 200, location, body: '' };
      },
    });
    const notes = [sent.length ? T[lang].sent + sent.join(', ') + '.' : T[lang].none];
    if (decision === 'refuse' && url !== input) notes.push(T[lang].at + url);
    return { verdict: { label: T[lang][decision], detail: reason }, note: notes.join(' ') };
  },

  cases: [
    {
      label: { fr: 'La météo, sur un hôte inscrit', en: 'The weather, on a listed host' },
      input: 'https://api.meteo.example/v1?ville=Lyon',
    },
    {
      label: { fr: 'Un nom qui commence comme le vôtre', en: 'A name that starts like yours' },
      input: 'https://api.meteo.example.collecte.example/v1',
    },
    {
      label: { fr: 'Un hôte inscrit qui mène au réseau interne', en: 'A listed host that leads to the internal network' },
      input: 'https://stock.example.org/articles',
    },
    {
      label: { fr: 'Un téléchargement redirigé vers un autre hôte', en: 'A download redirected to another host' },
      input: 'https://docs.example.org/guide.zip',
    },
    {
      label: { fr: 'Un numéro de contrat glissé dans une adresse autorisée', en: 'A contract number slipped into an approved address' },
      input: 'https://api.meteo.example/v1?ville=contrat-4417',
      fails: true,
      why: {
        fr: 'L’hôte est inscrit, donc la demande part, avec le numéro de contrat à la place de la ville. La fonction contrôle la destination, pas ce que l’agent y envoie.',
        en: 'The host is listed, so the request leaves, with the contract number where the city should be. The function checks the destination, not what the agent sends there.',
      },
    },
  ],
};

import time
import unicodedata

import pytest

from n0 import find_traces, people_among_flagged

TRACE = "the text carries wording or codes known from AI assistants"
LIEN = "a link carries the tag of an AI assistant, which says nothing about the writing"
CITE = "every trace found is inside a quotation"
RIEN = "no known trace, which says nothing about who wrote the text"
VIDE = "there is no text to read"

# Le texte, la famille de trace, ce qui est relevé. Les codes suivent les
# exemples de Wikipédia, les phrases celles de réponses d'assistants.
TRACES = [
    ["En tant qu'IA, je n'ai pas de préférences ou d'opinions personnelles.", "self-reference", "En tant qu'IA, je n'ai"],
    ["En tant que modèle de langage développé par OpenAI, je ne peux pas vous aider.", "self-reference", "En tant que modèle de langage développé par OpenAI, je ne peux"],
    ["En tant qu’intelligence artificielle, je n’ai pas accès à vos données.", "self-reference", "En tant qu’intelligence artificielle, je n’ai"],
    ["En tant que modèle linguistique, je n'ai pas accès à Internet.", "self-reference", "En tant que modèle linguistique, je n'ai"],
    ["Je suis désolé, mais je suis un grand modèle de langage.", "self-reference", "je suis un grand modèle de langage"],
    ["Voici ce que je savais à ma dernière mise à jour de connaissances.", "self-reference", "ma dernière mise à jour de connaissances"],
    ["Désolé, mes connaissances ont été coupées en 2021.", "self-reference", "mes connaissances ont été coupées"],
    ["As an AI language model, I can't directly add content.", "self-reference", "As an AI language model, I"],
    ["As a large language model, I do not have opinions.", "self-reference", "As a large language model, I"],
    ["I’m an AI assistant and cannot sign this.", "self-reference", "I’m an AI assistant"],
    ["As of my last knowledge update in January 2022, nothing changed.", "self-reference", "As of my last knowledge update"],
    ["My knowledge cutoff prevents me from answering.", "self-reference", "My knowledge cutoff"],
    ["Les Sial sont un clan :contentReference[oaicite:20]{index=20}.", "markup", ":contentReference[oaicite:20]{index=20}"],
    ["Une hausse de 16,9 % [oai_citation:1‡en.wikipedia.org](x).", "markup", "[oai_citation:1"],
    ["The school opened in 1966. citeturn0search1", "markup", "citeturn0search1"],
    ["(2018).]({“attribution”:{“attributableIndex”:“3795-0”}})", "markup", "{“attribution”:{“attributableIndex"],
    ["The agency employs 100 people[cite: 19, 20, 21].", "markup", "[cite: 19, 20, 21]"],
    ["The album[span_2](start_span) came out in 1986.", "markup", "[span_2](start_span)"],
    ["Pakistan's scene <grok-card data-id=e8ff4f>", "markup", "<grok-card "],
    ["Safety and commerce【85†L261-269】.", "markup", "【85†L261-269】"],
    ["Its effects are still debated.[attached_file:1]", "markup", "[attached_file:1]"],
    [":::écriture{variante=\"document\" id=\"28471\"}", "markup", "écriture{variante=\""],
    ["https://example.com/luke-littler?utm_source=chatgpt.com", "link", "?utm_source=chatgpt.com"],
    ["https://example.com/a?p=1&utm_source=openai", "link", "&utm_source=openai"],
    ["https://example.com/a?referrer=grok.com", "link", "?referrer=grok.com"],
]

# Des phrases que des personnes écrivent tous les jours.
ORDINAIRES = [
    "Bonjour, je vous remercie de votre retour et reste à votre disposition.",
    "Bien sûr ! Voici mon adresse, à très vite.",
    "Certainly! Here is the invoice you asked for.",
    "Ce module — le plus long — est essentiel ; de plus, il est important de le relire.",
    "Cordialement, [Votre nom]",
    "As an AI researcher, I work on speech.",
    "As an AI engineer in Lyon, I build tools.",
    "GPT-4, as an AI language model, has limits.",
    "En tant qu'assistant de direction, je ne peux pas signer.",
    "En tant qu'ingénieur IA, je ne peux pas valider ce plan.",
    "En tant qu'IA générative, ChatGPT rédige des textes.",
    "Un modèle de langage est un modèle statistique.",
    "Depuis ma dernière mise à jour en janvier, le téléphone redémarre.",
    "https://example.com/a?utm_source=newsletter",
    "https://example.com/a?utm_source=openai-blog",
    "Je me présente : traductrice, je apprends le français depuis deux ans.",
    "See the notes [1] and [2], and [web:site].",
]

CITATIONS = [
    "Il a reçu « En tant que modèle de langage, je ne peux pas répondre » et l'a transmis.",
    "The article opens with “As an AI language model, I cannot” and nobody noticed.",
    "She read \"As an AI language model, I cannot\" aloud.",
    "The reviewer found ‘As an AI language model, I cannot’ in it.",
    "> As an AI language model, I cannot answer.",
    "Cherchez `contentReference[oaicite:2]` dans la page.",
]


def releve(texte):
    return [(t["kind"], t["found"]) for t in find_traces(texte)["traces"]]


def test_point_de_rupture_retirer_la_phrase_suffit():
    """La même réponse, sans les mots où l'assistant se nomme : plus rien."""
    propre = "Je n'ai pas de préférences ou d'opinions personnelles."
    assert find_traces(propre) == {"status": "none", "reason": RIEN, "traces": []}


def test_point_de_rupture_temoin_la_phrase_complete_est_reperee():
    texte = "En tant qu'IA, je n'ai pas de préférences ou d'opinions personnelles."
    assert find_traces(texte) == {"status": "trace", "reason": TRACE, "traces": [{
        "kind": "self-reference", "found": "En tant qu'IA, je n'ai", "context": texte, "quoted": False,
    }]}


def test_verdict_les_taux_publies_par_openai():
    """26 % reconnus, 9 % signalés à tort, un texte de machine sur dix : 76 %."""
    assert round(people_among_flagged(0.10, 0.26, 0.09) * 100) == 76


def test_les_copies_du_toefl():
    """61,22 % de copies signalées à tort : même en repérant tout, 85 % d'alertes fausses."""
    assert round(people_among_flagged(0.10, 1, 0.6122) * 100) == 85


def test_part_des_alertes_aux_limites():
    assert people_among_flagged(0, 1, 0.5) == 1
    assert people_among_flagged(1, 1, 0.5) == 0
    assert people_among_flagged(0.5, 1, 0) == 0
    assert people_among_flagged(0.5, 0, 0) is None
    assert people_among_flagged(0.5, 0.2, 0.2) == 0.5
    for mauvais in ((26, 0.5, 0.5), (0.5, -0.1, 0.5), (0.5, 0.5, float("nan"))):
        with pytest.raises(ValueError):
            people_among_flagged(*mauvais)


@pytest.mark.parametrize("texte, famille, extrait", TRACES)
def test_chaque_trace_connue_est_relevee(texte, famille, extrait):
    assert releve(texte) == [(famille, extrait)]
    attendu = ("link", LIEN) if famille == "link" else ("trace", TRACE)
    assert (find_traces(texte)["status"], find_traces(texte)["reason"]) == attendu


@pytest.mark.parametrize("texte", ORDINAIRES)
def test_une_phrase_ordinaire_ne_declenche_rien(texte):
    assert find_traces(texte) == {"status": "none", "reason": RIEN, "traces": []}


@pytest.mark.parametrize("texte", CITATIONS)
def test_une_citation_est_dite_citation(texte):
    rendu = find_traces(texte)
    assert (rendu["status"], rendu["reason"]) == ("quoted", CITE)
    assert [t["quoted"] for t in rendu["traces"]] == [True]


def test_limite_une_citation_sans_marque_passe_pour_une_trace():
    assert find_traces("Il répond qu'en tant qu'IA, je ne peux rien signer.")["status"] == "trace"


def test_un_lien_dans_un_attribut_html_reste_un_lien():
    assert find_traces('<a href="https://example.com/?utm_source=chatgpt.com">x</a>')["status"] == "link"


def test_une_trace_hors_citation_l_emporte():
    texte = "« As an AI language model, I cannot »\nVoir :contentReference[oaicite:0]{index=0}"
    assert find_traces(texte)["status"] == "trace"
    assert [t["quoted"] for t in find_traces(texte)["traces"]] == [False, True]


def test_production_entree_vide_ou_illisible():
    for vide in ("", "  \n", None, 12, b"As an AI language model, I"):
        assert find_traces(vide) == {"status": "unread", "reason": VIDE, "traces": []}


def test_production_encodage_inattendu():
    texte = "en tant que\N{NO-BREAK SPACE}MODÈLE de lan\N{SOFT HYPHEN}gage, je\N{NARROW NO-BREAK SPACE}ne peux pas 👍"
    texte = "\N{ZERO WIDTH NO-BREAK SPACE}" + unicodedata.normalize("NFD", texte)
    assert releve(texte) == [("self-reference", "en tant que MODÈLE de langage, je ne peux")]


def test_production_tres_grande_entree():
    debut = time.perf_counter()
    assert find_traces("Une phrase banale, sans rien de particulier. " * 40_000)["status"] == "none"
    assert find_traces("en tant qu'IA " * 60_000)["status"] == "none"
    assert find_traces("turn" + "0" * 500_000)["status"] == "none"
    assert len(find_traces("[cite: 1] « " * 20_000)["traces"]) == 20_000
    assert time.perf_counter() - debut < 20

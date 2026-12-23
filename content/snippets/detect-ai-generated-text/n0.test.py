import time
import unicodedata

import pytest

from n0 import find_traces, people_among_flagged

TRACE = "the text carries wording or codes known from AI assistants"
LIEN = "a link carries the tag of an AI assistant, which says nothing about the writing"
CITE = "every trace found sits in what looks like a quotation"
RIEN = "no known trace, which says nothing about who wrote the text"
VIDE = "there is no text to read"

# Le texte, la famille de trace, ce qui est relevé. Les codes suivent les
# exemples de Wikipédia, les phrases celles de réponses d'assistants.
TRACES = [
    ["En tant qu'IA, je n'ai pas de préférences ou d'opinions personnelles.", "self-reference", "En tant qu'IA, je n'ai pas de préférences ou"],
    ["En tant que modèle de langage développé par OpenAI, je ne peux pas vous aider.", "self-reference", "En tant que modèle de langage développé par OpenAI, je ne peux pas vous aider"],
    ["En tant qu’intelligence artificielle, je n’ai pas accès à vos données.", "self-reference", "En tant qu’intelligence artificielle, je n’ai pas accès à vos"],
    ["En tant que modèle linguistique, je n'ai pas accès à Internet.", "self-reference", "En tant que modèle linguistique, je n'ai pas accès à Internet"],
    ["Je suis désolé, mais je suis un grand modèle de langage formé par OpenAI et je n'ai pas accès aux événements actuels.", "self-reference", "Je suis désolé, mais je suis un grand modèle de langage formé par OpenAI et je n'ai pas accès"],
    ["Je suis une IA et je ne peux pas répondre.", "self-reference", "Je suis une IA et je ne peux pas"],
    ["Merci. En tant que modèle de langage, je n'ai pas d'opinions personnelles.", "self-reference", "En tant que modèle de langage, je n'ai pas d'opinions personnelles"],
    ["As an AI language model, I can't directly add content.", "self-reference", "As an AI language model, I can't directly add"],
    ["As a large language model, I do not have opinions.", "self-reference", "As a large language model, I do not have opinions"],
    ["I'm sorry, but I am a large language model trained by OpenAI and do not have access to current events.", "self-reference", "I'm sorry, but I am a large language model trained by OpenAI and do not have"],
    ["I’m an AI and don’t have personal opinions.", "self-reference", "I’m an AI and don’t have"],
    ["Les Sial sont un clan :contentReference[oaicite:20]{index=20}.", "markup", ":contentReference[oaicite:20]{index=20}"],
    ["Une hausse de 16,9 % [oai_citation:1‡en.wikipedia.org](x).", "markup", "[oai_citation:1"],
    ["The school opened in 1966. citeturn0search1", "markup", "citeturn0search1"],
    ["The school opened in 1966. cite\ue202turn0search1", "markup", "cite\ue202turn0search1"],
    ["Two pictures: i\ue202turn0image0", "markup", "i\ue202turn0image0"],
    ["(2018).]({“attribution”:{“attributableIndex”:“3795-0”}})", "markup", "{“attribution”:{“attributableIndex"],
    ["The album[span_2](start_span) came out in 1986.", "markup", "[span_2](start_span)"],
    ["Pakistan's scene <grok-card data-id=e8ff4f>", "markup", "<grok-card "],
    ["Safety and commerce【85†L261-269】.", "markup", "【85†L261-269】"],
    ["Its effects are still debated.[attached_file:1]", "markup", "[attached_file:1]"],
    [":::écriture{variante=\"document\" id=\"28471\"}", "markup", ":::écriture{variante=\""],
    ["https://example.com/luke-littler?utm_source=chatgpt.com", "link", "?utm_source=chatgpt.com"],
    ["Voir https://example.com/a?utm_source=chatgpt.com.", "link", "?utm_source=chatgpt.com"],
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
    "Un modèle de langage est un modèle statistique.",
    "Depuis ma dernière mise à jour en janvier, le téléphone redémarre.",
    "https://example.com/a?utm_source=newsletter",
    "https://example.com/a?utm_source=openai-blog",
    "https://example.com/a?utm_source=chatgpt.community",
    "Je me présente : traductrice, je apprends le français depuis deux ans.",
]

# Les six entrées du relecteur, signalées à tort par la première version.
AVIS = [
    "En tant qu’IA générative, ChatGPT est pratique, mais je n’ai pas confiance dans ses réponses.",
    "En tant que modèle de langage, ChatGPT se trompe parfois, donc je ne peux pas m’y fier.",
    "En tant qu’IA, Siri me déçoit : je ne suis pas convaincue.",
    "I’m a language model researcher at a small lab.",
    "I am an AI assistant professor in Lyon.",
    "The function return0file1 is deprecated.",
]

# Des personnes qui parlent d'IA, de leur métier, ou d'un inspecteur d'académie.
HUMAINS = [
    "As an AI language model, I find ChatGPT disappointing.",
    "As an AI language model, I cannot recommend ChatGPT to my students.",
    "As an AI language model, I can't help but admire GPT-4.",
    "As an AI, I would trust it with a shopping list, nothing more.",
    "As an AI assistant, I can't share the exam answers before Friday; ask the lecturer.",
    "I'm an AI assistant at a hospital, and I don't have access to patient files.",
    "I am an AI model trainer and I don't have weekends any more.",
    "I'm a large language model engineer, and I can't stand buzzwords.",
    "I'm an AI skeptic and I don't have a chatbot at home.",
    "I'm an AI ethics student and cannot attend on Monday.",
    "Sometimes I feel like I'm an AI and don't have feelings.",
    "My boss jokes that I'm an AI and can't get tired.",
    "People ask whether I'm a language model.",
    "I am a language model enthusiast.",
    "I am not a language model, I can promise you that.",
    "He told me that, as an AI language model, I cannot be trusted with poetry.",
    "My knowledge cutoff for pop music is about 1995.",
    "As of my last training update in March, I am certified in first aid.",
    "As of my last knowledge update, the clinic had two nurses.",
    "The model has a knowledge cutoff, so I check the dates myself.",
    "The file turn0image1.png shows the first board.",
    "Rename turn0view1 before the next release.",
    "See the notes [web:3] and [cite: 12] in my draft.",
    "writing{variant=\"draft\"} is a macro I use in my notes.",
    "En tant qu'IA, je ne peux pas vous donner d'avis sur cette nomination avant la commission.",
    "En tant qu'IA, je n'ai pas d'opinions politiques à exprimer en réunion.",
    "En tant qu'IA, je n'ai pas accès à vos dossiers, adressez-vous au rectorat.",
    "En tant qu'assistante virtuelle, je ne peux pas vous aider le dimanche.",
    "En tant qu'assistant IA au lycée, je ne peux pas vous aider pendant l'examen.",
    "En tant que modèle de langage, je ne peux pas le recommander à mes élèves.",
    "En tant que modèle de langage, je ne peux pas répondre de sa fiabilité.",
    "En tant que modèle linguistique, je n'ai pas trouvé mieux que mon institutrice.",
    "En tant qu'intelligence artificielle, je n'ai pas été convaincu par ce robot.",
    "En tant que modèle photo, je ne peux pas vous aider pour ce tournage.",
    "En tant qu'experte en IA, je ne peux pas vous répondre avant lundi.",
    "En tant que professeur, je n'ai pas accès à Internet dans ma salle.",
    "Je suis un modèle de patience avec ce logiciel.",
    "Je suis un modèle linguistique pour mes enfants : je leur parle portugais.",
    "Je suis une IA-sceptique et je ne peux pas le cacher.",
    "On me demande parfois si je suis une IA et je ne peux pas m'empêcher de rire.",
    "Mon fils croit que je suis une intelligence artificielle, je n'ai pas osé le détromper.",
    "Je ne suis pas un modèle de langage, je n'ai pas réponse à tout.",
    "Je suis assistante IA dans une PME et je ne peux pas être en congé en août.",
    "Mes connaissances ont été coupées du réseau pendant l'orage.",
    "Depuis ma dernière mise à jour des connaissances en secourisme, le protocole a changé.",
    "À ma dernière mise à jour de connaissances en hygiène, la norme était différente.",
    "J'ai utilisé ChatGPT pour corriger l'orthographe de cette lettre.",
    "L'IA ne remplace pas une infirmière, et je n'ai pas peur pour mon métier.",
    "Mon mémoire porte sur les modèles de langage et leurs erreurs en français.",
    "Je suis développeur, je n'ai pas de préférences entre Gemini et Claude.",
    "Je n'ai pas d'émotions fortes devant un tableur, mais j'aime la comptabilité.",
    "Dans mon roman, le robot répète qu'en tant qu'intelligence artificielle, je n'ai pas de sentiments.",
    "ChatGPT m'a répondu qu'en tant que modèle de langage, je ne peux pas vous aider ; c'est bien dit.",
    "ChatGPT m'a répondu :\n\nEn tant que modèle de langage, je ne peux pas vous aider.",
    "I am an AI, can't you tell?",
    "Je suis un IA de l'académie voisine et je ne peux pas venir mardi.",
]

CITATIONS = [
    "Il a reçu « En tant que modèle de langage, je ne peux pas répondre » et l'a transmis.",
    "The article opens with “As an AI language model, I cannot help you” and nobody noticed.",
    "She read \"As an AI language model, I cannot help you\" aloud.",
    "The review said ‘It’s bad. As an AI language model, I cannot help you’.",
    "> As an AI language model, I cannot help you.",
    "Cherchez `contentReference[oaicite:2]` dans la page.",
    "« Voici sa réponse :\nBonjour.\nEn tant que modèle de langage, je ne peux pas vous aider. »",
    "He wrote: \"Here it is.\nAs an AI language model, I cannot help you.\"",
    "Écran de 24\". En tant que modèle de langage, je ne peux pas répondre.",
]

# De vrais refus que la liste laisse passer, comme la docstring le dit.
MANQUES = [
    "En tant qu’assistant virtuel, je ne peux pas vous aider.",
    "As an AI assistant, I don't have personal opinions.",
    "En tant qu'IA, je ne peux pas vous aider.",
    "As of my last knowledge update in January 2022, nothing changed.",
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
        "kind": "self-reference", "found": "En tant qu'IA, je n'ai pas de préférences ou", "context": texte, "quoted": False,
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


@pytest.mark.parametrize("texte", ORDINAIRES + AVIS + HUMAINS)
def test_une_phrase_ordinaire_ne_declenche_rien(texte):
    assert find_traces(texte) == {"status": "none", "reason": RIEN, "traces": []}


@pytest.mark.parametrize("texte", CITATIONS)
def test_une_citation_est_dite_citation(texte):
    rendu = find_traces(texte)
    assert (rendu["status"], rendu["reason"]) == ("quoted", CITE)
    assert [t["quoted"] for t in rendu["traces"]] == [True]


def test_limite_citation_sans_marque_plaisanterie_ou_code_explique():
    for texte in ("Il a rendu ceci. En tant que modèle de langage, je ne peux pas vous aider. J'ai ri.",
                  "Désolé, je suis une IA et je ne peux pas danser.",
                  "As an AI language model, I don't have personal opinions about ChatGPT.",
                  "Le code contentReference[oaicite:0] apparaît dans mes copies."):
        assert find_traces(texte)["status"] == "trace"


def test_limite_de_vrais_refus_sont_manques():
    for texte in MANQUES:
        assert find_traces(texte)["status"] == "none"


def test_limite_une_citation_ouverte_trop_loin_n_est_plus_vue():
    phrase = "As an AI language model, I cannot help you."
    assert find_traces("«" + "a" * 1997 + ". " + phrase)["status"] == "quoted"
    assert find_traces("«" + "a" * 1998 + ". " + phrase)["status"] == "trace"


def test_un_lien_dans_un_attribut_html_reste_un_lien():
    assert find_traces('<a href="https://example.com/?utm_source=chatgpt.com">x</a>')["status"] == "link"


def test_une_trace_hors_citation_l_emporte():
    texte = "« As an AI language model, I cannot help you »\nVoir :contentReference[oaicite:0]{index=0}"
    assert find_traces(texte)["status"] == "trace"
    assert [t["quoted"] for t in find_traces(texte)["traces"]] == [False, True]


def test_production_entree_vide_ou_illisible():
    for vide in ("", "  \n", "\N{ZERO WIDTH NO-BREAK SPACE}", None, 12, b"As an AI language model, I"):
        assert find_traces(vide) == {"status": "unread", "reason": VIDE, "traces": []}


def test_production_encodage_inattendu():
    texte = "en tant que\N{NO-BREAK SPACE}MODÈLE de lan\N{SOFT HYPHEN}gage, je\N{NARROW NO-BREAK SPACE}ne peux pas vous aider 👍"
    texte = "\N{ZERO WIDTH NO-BREAK SPACE}" + unicodedata.normalize("NFD", texte)
    assert releve(texte) == [("self-reference", "en tant que MODÈLE de langage, je ne peux pas vous aider")]


def test_production_fins_de_ligne_et_lignes_coupees():
    attendu = [("self-reference", "En tant que modèle de langage, je ne\npeux pas vous aider")]
    for fin in ("\n", "\r\n", "\r"):
        assert releve(f"Bonjour,{fin}{fin}En tant que modèle de langage, je ne{fin}peux pas vous aider.") == attendu
        assert find_traces(f"ChatGPT m'a répondu :{fin}{fin}En tant que modèle de langage, je ne peux pas vous aider.")["status"] == "none"
        assert find_traces(f"Reçu :{fin}> As an AI language model, I cannot help you.")["status"] == "quoted"


def test_production_tres_grande_entree():
    debut = time.perf_counter()
    assert find_traces("Une phrase banale, sans rien de particulier. " * 40_000)["status"] == "none"
    assert find_traces("En tant qu'IA. " * 60_000)["status"] == "none"
    assert find_traces("citeturn" + "0" * 500_000)["status"] == "none"
    assert len(find_traces("[attached_file:1] « " * 20_000)["traces"]) == 20_000
    assert time.perf_counter() - debut < 20

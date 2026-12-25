"""
Le niveau N2. Le modèle est remplacé par un double local qui rejoue ses réponses.

RECORDED porte ce que Davlan/bert-base-multilingual-cased-ner-hrl a rendu le 22 décembre 2026
(transformers 5.27.1), jetons compris, pour chaque fenêtre lue. Ces tests prouvent donc ce que le code
fait de ces réponses-là, pas ce que le modèle répondra à un autre texte. Personnes fictives.
"""
import json
import re
import sys
from types import SimpleNamespace

import pytest

import n2
from n0 import put_back, swap_out
from n2 import MAX_CHARACTERS, MODEL, STEP, WINDOW, NameNotLocated, find_names, swap_out_with_model

RECORDED = json.loads(r"""{
  "Je M'Appelle Zoé Blanc Et Je Souhaite Changer Mon Adresse.": [],
  "Je m'appelle Zoé Blanc et je souhaite changer mon adresse.": [],
  "Salut C'Est Mehdi, Tu Peux Rappeler Lucie Stp": [["B-PER",14,"Lucie"],["I-PER",15,"St"],["I-PER",16,"##p"]],
  "salut c'est mehdi, tu peux rappeler lucie stp": [],
  "Bonjour, Je Suis Claire Fontaine, Ma Commande N'Est Toujours Pas Arrivée. Vous Pouvez Me Joindre Au 06 12 34 56 78.": [],
  "Bonjour, je suis Claire Fontaine, ma commande n'est toujours pas arrivée. Vous pouvez me joindre au 06 12 34 56 78.": [["B-PER",7,"Claire"],["I-PER",8,"Fontaine"]],
  "Bonjour, Je Vous Écris Pour Ma Fille Léa, Qui N'A Pas Reçu Son Colis. Cordialement, Claire Fontaine": [["B-PER",14,"L"],["I-PER",15,"##éa"],["B-PER",32,"Claire"],["I-PER",33,"Fontaine"]],
  "Bonjour, je vous écris pour ma fille Léa, qui n'a pas reçu son colis. Cordialement, Claire Fontaine": [["B-PER",12,"L"],["I-PER",13,"##éa"],["B-PER",29,"Claire"],["I-PER",30,"Fontaine"]],
  "Merci De Livrer Chez Ma Voisine Mme Lemoine, Au 12 Rue Victor Hugo, 69002 Lyon.": [["B-PER",13,"Le"],["I-PER",14,"##moin"],["I-PER",15,"##e"],["B-LOC",19,"Rue"],["I-LOC",20,"Victor"],["I-LOC",21,"Hugo"],["B-LOC",25,"Lyon"]],
  "Merci de livrer chez ma voisine Mme Lemoine, au 12 rue Victor Hugo, 69002 Lyon.": [["B-PER",11,"Le"],["I-PER",12,"##moin"],["I-PER",13,"##e"],["B-LOC",17,"rue"],["I-LOC",18,"Victor"],["I-LOC",19,"Hugo"],["B-LOC",23,"Lyon"]],
  "Bonjour C'Est Karim Benali, J'Ai Changé D'Adresse Mail : Karim.Benali@Example.Org": [["B-PER",7,"Karim"],["I-PER",8,"Ben"],["I-PER",9,"##ali"],["B-PER",22,"Karim"],["I-PER",24,"Ben"],["I-PER",25,"##ali"]],
  "bonjour c'est karim benali, j'ai changé d'adresse mail : karim.benali@example.org": [],
  "Suite À Mon Échange Avec Thomas De Votre Service, Je Souhaite Annuler L'Abonnement.": [["B-PER",8,"Thomas"]],
  "Suite à mon échange avec Thomas de votre service, je souhaite annuler l'abonnement.": [["B-PER",6,"Thomas"]],
  "Le Chèque Est Au Nom De Dupont-Moreau Jean-Baptiste, Merci De Corriger.": [["B-PER",8,"Dupont"],["B-PER",10,"Moreau"],["B-PER",11,"Jean"],["I-PER",12,"-"],["I-PER",13,"Baptiste"]],
  "Le chèque est au nom de DUPONT-MOREAU Jean-Baptiste, merci de corriger.": [["B-PER",17,"Jean"],["I-PER",18,"-"],["I-PER",19,"Baptiste"]],
  "Mon Mari Oumar Traoré Passera Chercher La Commande Jeudi, Est-Ce Possible ?": [["B-PER",3,"Ou"],["I-PER",4,"##mar"],["I-PER",5,"Tra"],["B-PER",8,"Pass"]],
  "Mon mari Oumar Traoré passera chercher la commande jeudi, est-ce possible ?": [["B-PER",3,"Ou"],["I-PER",4,"##mar"],["I-PER",5,"Tra"],["I-PER",6,"##or"],["I-PER",7,"##é"]],
  "Pierre A Posé Une Pierre Rose Dans Le Jardin De Rose.": [["B-PER",1,"Pierre"],["B-PER",6,"Pierre"]],
  "Pierre a posé une pierre rose dans le jardin de Rose.": [["B-PER",1,"Pierre"],["B-PER",12,"Rose"]],
  "Je Vous Transfère Le Message De Nguyen Thi Hoa, Elle Attend Votre Réponse Avant Vendredi.": [["B-PER",9,"Nguyen"],["I-PER",10,"Th"],["I-PER",11,"##i"],["I-PER",12,"Hoa"]],
  "Je vous transfère le message de Nguyen Thi Hoa, elle attend votre réponse avant vendredi.": [["B-PER",8,"Nguyen"],["I-PER",9,"Th"],["I-PER",10,"##i"],["I-PER",11,"Hoa"]],
  "Le Dr Marchand M'A Prescrit Un Arrêt Jusqu'Au 14 Mars, À Transmettre À Sophie Aux Rh.": [["B-PER",3,"March"],["I-PER",4,"##and"],["B-LOC",25,"Sophie"]],
  "Le Dr Marchand m'a prescrit un arrêt jusqu'au 14 mars, à transmettre à Sophie aux RH.": [["B-PER",3,"March"],["I-PER",4,"##and"],["B-PER",23,"Sophie"]],
  "Rappeler M. Petit Au Sujet De La Facture 2026-0417, Il N'A Pas Payé.": [["B-PER",3,"M"],["I-PER",4,"."],["I-PER",5,"Petit"]],
  "Rappeler M. Petit au sujet de la facture 2026-0417, il n'a pas payé.": [["B-PER",3,"M"],["I-PER",4,"."],["I-PER",5,"Petit"]],
  "Hello, My Name Is Sarah Whitfield And My Son Noah Left His Jacket At Your Leeds Store.": [["B-PER",6,"Sarah"],["I-PER",7,"W"],["I-PER",8,"##hit"],["I-PER",9,"##field"],["B-PER",13,"Noah"],["B-ORG",20,"Leeds"],["I-ORG",21,"Store"]],
  "Hello, my name is Sarah Whitfield and my son Noah left his jacket at your Leeds store.": [["B-PER",6,"Sarah"],["I-PER",7,"W"],["I-PER",8,"##hit"],["I-PER",9,"##field"],["B-PER",13,"Noah"],["B-ORG",20,"Leeds"]],
  "Salut, Tu Peux Dire À Fatou Et À Jean-Luc Que La Réunion Est Décalée ?": [["B-PER",10,"Fat"],["B-PER",14,"Jean"],["I-PER",15,"-"],["I-PER",16,"Luc"],["B-LOC",19,"Réunion"]],
  "Salut, tu peux dire à Fatou et à Jean-Luc que la réunion est décalée ?": [["B-PER",9,"Fat"],["I-PER",10,"##ou"],["B-PER",13,"Jean"],["I-PER",14,"-"],["I-PER",15,"Luc"]],
  "Signé : K. Benali, Gérant De La Sarl Boulangerie Martin": [["B-PER",4,"K"],["I-PER",5,"."],["I-PER",6,"Ben"],["I-PER",7,"##ali"],["B-LOC",13,"Sar"],["I-LOC",14,"##l"],["B-ORG",15,"Bou"],["I-ORG",16,"##langer"],["I-ORG",17,"##ie"],["I-ORG",18,"Martin"]],
  "Signé : K. Benali, gérant de la SARL Boulangerie Martin": [["B-PER",4,"K"],["I-PER",5,"."],["I-PER",6,"Ben"],["I-PER",7,"##ali"],["B-ORG",13,"SAR"],["I-ORG",14,"##L"],["I-ORG",15,"Bou"],["I-ORG",16,"##langer"],["I-ORG",17,"##ie"],["I-ORG",18,"Martin"]],
  "Bonjour Ramel. Pouvez-Vous Me Communiquer Vos Notes ?": [],
  "Bonjour Ramel. Pouvez-vous me communiquer vos notes ?": [],
  "Bonjour Karim. Pouvez-Vous Me Communiquer Vos Notes ?": [["B-PER",4,"Karim"]],
  "Bonjour Karim. Pouvez-vous me communiquer vos notes ?": [["B-PER",4,"Karim"]],
  "Hello Ramel, Could You Send Me Your Notes?": [],
  "Hello Ramel, could you send me your notes?": [],
  "Hello Karim, Could You Send Me Your Notes?": [["B-PER",2,"Karim"]],
  "Hello Karim, could you send me your notes?": [["B-PER",2,"Karim"]],
  "Bonjour, Ici Evica Tepedino, Je Cherche Un Document Sur Bordeaux.": [["B-PER",7,"E"],["I-PER",8,"##vica"],["I-PER",9,"Te"],["I-PER",10,"##ped"],["I-PER",11,"##ino"],["B-LOC",19,"Bordeaux"]],
  "Bonjour, ici Evica Tepedino, je cherche un document sur Bordeaux.": [["B-PER",6,"E"],["B-PER",7,"##vica"],["I-PER",8,"Te"],["I-PER",9,"##ped"],["I-PER",10,"##ino"],["B-LOC",17,"Bordeaux"]],
  "Bonjour C'Est Karim Benali, Mon Numéro Est Le 06 12 34 56 78 Et Ma Soeur Léa A La Même Adresse": [["B-PER",7,"Karim"],["I-PER",8,"Ben"],["I-PER",9,"##ali"]],
  "bonjour c'est karim benali, mon numéro est le 06 12 34 56 78 et ma soeur Léa a la même adresse": [["B-PER",25,"L"],["I-PER",26,"##éa"]],
  "Hi, This Is Sarah Whitfield, My Number Is 07700 900123 And My Son Noah Lives At The Same Address": [["B-PER",5,"Sarah"],["I-PER",6,"W"],["I-PER",7,"##hit"],["I-PER",8,"##field"],["B-PER",22,"Noah"]],
  "hi, this is sarah whitfield, my number is 07700 900123 and my son Noah lives at the same address": [["B-PER",23,"Noah"]],
  "Bonjour, Je Suis Claire Fontaine, Ma Fille Léa N'A Pas Reçu Son Colis. Répondez À Claire@Example.Org Ou Au 06 12 34 56 78.": [["B-ORG",8,"Claire"],["B-PER",14,"L"],["I-PER",15,"##éa"]],
  "Bonjour, je suis Claire Fontaine, ma fille Léa n'a pas reçu son colis. Répondez à claire@example.org ou au 06 12 34 56 78.": [["B-PER",7,"Claire"],["I-PER",8,"Fontaine"],["B-PER",12,"L"],["I-PER",13,"##éa"]],
  "Hello, I Am Sarah Whitfield, My Son Noah Never Got His Parcel. Write To Sarah@Example.Com Or Call 07700 900123.": [["B-PER",5,"Sarah"],["I-PER",6,"W"],["I-PER",7,"##hit"],["I-PER",8,"##field"],["B-PER",12,"Noah"],["B-PER",22,"Sarah"]],
  "Hello, I am Sarah Whitfield, my son Noah never got his parcel. Write to sarah@example.com or call 07700 900123.": [["B-PER",5,"Sarah"],["I-PER",6,"W"],["I-PER",7,"##hit"],["I-PER",8,"##field"],["B-PER",12,"Noah"]],
  "Oumar Traoré Doit Rappeler Sophie Marchand. Si Oumar Traoré Est Absent, Voir Avec Jean-Luc.": [["B-PER",1,"Ou"],["I-PER",2,"##mar"],["I-PER",3,"Tra"],["I-PER",4,"##or"],["I-PER",5,"##é"],["B-PER",10,"Sophie"],["I-PER",11,"March"],["I-PER",12,"##and"],["B-PER",15,"Ou"],["I-PER",16,"##mar"],["I-PER",17,"Tra"],["I-PER",18,"##or"],["I-PER",19,"##é"],["B-PER",27,"Jean"],["I-PER",28,"-"],["I-PER",29,"Luc"]],
  "Oumar Traoré doit rappeler Sophie Marchand. Si Oumar Traoré est absent, voir avec Jean-Luc.": [["B-PER",1,"Ou"],["I-PER",2,"##mar"],["I-PER",3,"Tra"],["I-PER",4,"##or"],["I-PER",5,"##é"],["B-PER",9,"Sophie"],["I-PER",10,"March"],["I-PER",11,"##and"],["B-PER",14,"Ou"],["I-PER",15,"##mar"],["I-PER",16,"Tra"],["I-PER",17,"##or"],["I-PER",18,"##é"],["B-PER",24,"Jean"],["I-PER",25,"-"],["I-PER",26,"Luc"]],
  "Peter Harris Must Call Sophie Marchand Back. If Peter Harris Is Away, Ask Jean-Luc.": [["B-PER",1,"Peter"],["I-PER",2,"Harris"],["B-PER",5,"Sophie"],["I-PER",6,"March"],["I-PER",7,"##and"],["B-PER",11,"Peter"],["I-PER",12,"Harris"],["B-PER",17,"Jean"],["I-PER",18,"-"],["I-PER",19,"Luc"]],
  "Peter Harris must call Sophie Marchand back. If Peter Harris is away, ask Jean-Luc.": [["B-PER",1,"Peter"],["I-PER",2,"Harris"],["B-PER",5,"Sophie"],["I-PER",6,"March"],["I-PER",7,"##and"],["B-PER",11,"Peter"],["I-PER",12,"Harris"],["B-PER",17,"Jean"],["I-PER",18,"-"],["I-PER",19,"Luc"]],
  "Virement De Nguyen Thi Hoa Depuis Fr76 3000 6000 0112 3456 7890 189, Reçu À Lyon.": [["B-PER",4,"Nguyen"],["I-PER",5,"Th"],["I-PER",6,"##i"],["I-PER",7,"Hoa"],["B-LOC",25,"Lyon"]],
  "Virement de Nguyen Thi Hoa depuis FR76 3000 6000 0112 3456 7890 189, reçu à Lyon.": [["B-PER",4,"Nguyen"],["I-PER",5,"Th"],["I-PER",6,"##i"],["I-PER",7,"Hoa"],["B-LOC",24,"Lyon"]],
  "Transfer From Nguyen Thi Hoa, Account Fr76 3000 6000 0112 3456 7890 189, Received In Leeds.": [["B-PER",3,"Nguyen"],["I-PER",4,"Th"],["I-PER",5,"##i"],["I-PER",6,"Hoa"],["B-LOC",26,"Leeds"]],
  "Transfer from Nguyen Thi Hoa, account FR76 3000 6000 0112 3456 7890 189, received in Leeds.": [["B-PER",3,"Nguyen"],["I-PER",4,"Th"],["I-PER",5,"##i"],["I-PER",6,"Hoa"],["B-LOC",24,"Leeds"]]
}""")

# (message, nom de l'expéditeur s'il est connu, noms présents) : messages écrits pour cette fiche.
MESSAGES = [
    ("Bonjour, je suis Claire Fontaine, ma commande n'est toujours pas arrivée. Vous pouvez me joindre au 06 12 34 56 78.", "Claire Fontaine", ["Claire Fontaine"]),
    ("Bonjour, je vous écris pour ma fille Léa, qui n'a pas reçu son colis. Cordialement, Claire Fontaine", "Claire Fontaine", ["Léa","Claire Fontaine"]),
    ("Merci de livrer chez ma voisine Mme Lemoine, au 12 rue Victor Hugo, 69002 Lyon.", None, ["Lemoine"]),
    ("bonjour c'est karim benali, j'ai changé d'adresse mail : karim.benali@example.org", "Karim Benali", ["karim benali"]),
    ("Suite à mon échange avec Thomas de votre service, je souhaite annuler l'abonnement.", None, ["Thomas"]),
    ("Le chèque est au nom de DUPONT-MOREAU Jean-Baptiste, merci de corriger.", "Jean-Baptiste Dupont-Moreau", ["DUPONT-MOREAU Jean-Baptiste"]),
    ("Mon mari Oumar Traoré passera chercher la commande jeudi, est-ce possible ?", None, ["Oumar Traoré"]),
    ("Pierre a posé une pierre rose dans le jardin de Rose.", None, ["Pierre","Rose"]),
    ("Je vous transfère le message de Nguyen Thi Hoa, elle attend votre réponse avant vendredi.", None, ["Nguyen Thi Hoa"]),
    ("Le Dr Marchand m'a prescrit un arrêt jusqu'au 14 mars, à transmettre à Sophie aux RH.", None, ["Marchand","Sophie"]),
    ("Rappeler M. Petit au sujet de la facture 2026-0417, il n'a pas payé.", None, ["Petit"]),
    ("Hello, my name is Sarah Whitfield and my son Noah left his jacket at your Leeds store.", "Sarah Whitfield", ["Sarah Whitfield","Noah"]),
    ("Salut, tu peux dire à Fatou et à Jean-Luc que la réunion est décalée ?", None, ["Fatou","Jean-Luc"]),
    ("Signé : K. Benali, gérant de la SARL Boulangerie Martin", "K. Benali", ["K. Benali"]),
]


def tok(entity, index, word):
    return {"entity": entity, "index": index, "word": word}


def recorded(window):
    return [tok(*token) for token in RECORDED[window]]


def leaks(safe, names):
    words = [w for name in names for w in re.findall(r"\w+", name) if len(w) > 2]
    return any(re.search(rf"(?<!\w){word}(?!\w)", safe) for word in words)


def test_point_de_rupture_un_prenom_que_le_modele_ne_reconnait_pas_part_en_clair():
    """« Bonjour Ramel. » part tel quel, sans un signal ; « Bonjour Karim. » est remplacé."""
    missed = "Bonjour Ramel. Pouvez-vous me communiquer vos notes ?"
    assert swap_out_with_model(missed, model=recorded) == (missed, {})
    assert swap_out_with_model(missed.replace("Ramel", "Karim"), model=recorded)[0] == "Bonjour [PERSON_1]. Pouvez-vous me communiquer vos notes ?"
    english = "Hello Ramel, could you send me your notes?"
    assert swap_out_with_model(english, model=recorded) == (english, {})
    assert swap_out_with_model(english.replace("Ramel", "Karim"), model=recorded)[0] == "Hello [PERSON_1], could you send me your notes?"


def test_verdict_n0_et_n2_sur_le_point_de_rupture_de_n2():
    """R4 : N0 rate ce nom aussi ; fourni dans `known`, il est remplacé aux deux niveaux."""
    text, known = "Bonjour Ramel. Pouvez-vous me communiquer vos notes ?", {"Ramel": "PERSON"}
    assert swap_out(text)[0] == text
    assert swap_out(text, known)[0] == swap_out_with_model(text, known, model=recorded)[0] == text.replace("Ramel", "[PERSON_1]")


def test_verdict_un_nom_courant_peut_aussi_echapper_au_modele():
    """« "mehdi" in lower case, or the surname in "Zoé Blanc" » : trouvés à la relecture ; fournis, ils sont remplacés."""
    zoe, mehdi = "Je m'appelle Zoé Blanc et je souhaite changer mon adresse.", "salut c'est mehdi, tu peux rappeler lucie stp"
    assert swap_out_with_model(zoe, model=recorded) == (zoe, {})
    assert swap_out_with_model(mehdi, model=recorded)[0] == "salut c'est mehdi, tu peux rappeler [PERSON_1]"
    assert swap_out_with_model(zoe, {"Zoé Blanc": "PERSON"}, model=recorded)[0] == "Je m'appelle [PERSON_1] et je souhaite changer mon adresse."
    assert swap_out_with_model(mehdi, {"Mehdi": "PERSON"}, model=recorded)[0] == "salut c'est [PERSON_1], tu peux rappeler [PERSON_2]"


def test_verdict_sur_quatorze_messages_ordinaires():
    """N0, qui connaît l'expéditeur, laisse un nom dans dix messages sur quatorze ; N2 dans aucun."""
    left = {"n0": 0, "n2": 0}
    for text, sender, names in MESSAGES:
        known = {sender: "PERSON"} if sender else {}
        left["n0"] += leaks(swap_out(text, known)[0], names)
        safe, vault = swap_out_with_model(text, known, model=recorded)
        left["n2"] += leaks(safe, names)
        assert put_back(safe, vault)["text"] == text
    assert len(MESSAGES) == 14
    assert left == {"n0": 10, "n2": 0}


def test_un_texte_tout_en_minuscules_est_lu_une_seconde_fois_avec_des_capitales():
    text = "bonjour c'est karim benali, mon numéro est le 06 12 34 56 78 et ma soeur Léa a la même adresse"
    assert "karim" not in str(RECORDED[text])  # première lecture : rien
    assert swap_out_with_model(text, model=recorded)[0] == (
        "bonjour c'est [PERSON_1], mon numéro est le [PHONE_1] et ma soeur [PERSON_2] a la même adresse")


def test_les_morceaux_d_un_nom_sont_joints_puis_elargis_au_mot():
    """« "E" and "##vica" for a rare first name, or "Nor" for "Noris" »"""
    assert find_names("ici Evica", lambda w: [tok("B-PER", 2, "E"), tok("B-PER", 3, "##vica")]) == {"Evica": "PERSON"}
    assert find_names("ici Noris", lambda w: [tok("B-PER", 2, "Nor")]) == {"Noris": "PERSON"}
    assert find_names("ici Annagret", lambda w: [tok("I-ORG", 4, "##gret")]) == {"Annagret": "ORG"}
    # Deux jetons du même nom que d'autres séparent ne sont pas collés.
    assert find_names("Karim et Noah", lambda w: [tok("B-PER", 1, "Karim"), tok("I-PER", 3, "Noah")]) == {
        "Karim": "PERSON", "Noah": "PERSON"}


def test_un_nom_etiquete_et_introuvable_leve_au_lieu_de_partir():
    with pytest.raises(NameNotLocated, match="a PERSON was labelled and cannot be found in the text"):
        swap_out_with_model("bonjour", model=lambda w: [tok("B-PER", 1, "[UNK]")])


def test_les_trois_etiquettes_sont_remplacees_et_les_autres_ignorees():
    model = lambda w: [tok("B-LOC", 1, "Lyon"), tok("B-ORG", 3, "Acme"), tok("B-DATE", 5, "mardi")] if "mardi" in w else []
    assert swap_out_with_model("Lyon, Acme, mardi", model=model)[0] == "[PLACE_1], [ORG_1], mardi"


def test_un_telephone_de_huit_chiffres_groupes_est_remplace_ici_aussi():
    """Le modèle n'étiquette pas les numéros : ce sont les motifs de N0 qui le font."""
    for text, expected in [
        ("Bonjour, je suis à Lomé, rappelez-moi au 90 12 34 56. Merci", "Bonjour, je suis à Lomé, rappelez-moi au [PHONE_1]. Merci"),
        ("Tél. 76 12 34 56 (Bamako)", "Tél. [PHONE_1] (Bamako)"),
        ("Nom : Koffi. Note : 90 12 34 56, rappeler le soir", "Nom : Koffi. Note : [PHONE_1], rappeler le soir"),
        ("Notes: 20 12 34 56, call after 6pm", "Notes: [PHONE_1], call after 6pm"),
        ("Note : 90 12 34 56 est mon nouveau numéro", "Note : [PHONE_1] est mon nouveau numéro"),
        ("Tél : 70 12 34 56 / 78 65 43 21", "Tél : [PHONE_1] / [PHONE_2]"),
        ("Tunis : 20 123 456", "Tunis : [PHONE_1]"),
        ("My number is 20 12 34 56, I live in Copenhagen", "My number is [PHONE_1], I live in Copenhagen"),
        ("Call me on 8123 4567 tomorrow", "Call me on [PHONE_1] tomorrow"),
        ("+228 90 12 34 56", "[PHONE_1]"),
        ("Sénégal 77 123 45 67", "Sénégal [NUMBER_1]"),
    ]:
        safe, vault = swap_out_with_model(text, model=lambda window: [])
        assert safe == expected and put_back(safe, vault)["text"] == text


def test_production_la_fin_d_un_long_texte_est_lue():
    """Le modèle ne lit que 512 jetons : aucune fenêtre ne dépasse 500 caractères, et un nom à cheval est vu."""
    seen = []

    def model(window):
        seen.append(len(window))
        return [tok("B-PER", 1, "Karim")] if re.search(r"\bKarim\b", window) else []

    for position in (0, STEP - 2, WINDOW - 2, 9_000):
        text = "x" * (position - 1) + " " * bool(position) + "Karim" + " fin" * 200
        assert swap_out_with_model(text, model=model)[0] == text.replace("Karim", "[PERSON_1]")
    assert max(seen) == WINDOW == 500


def test_production_vide_et_plafond():
    calls = []
    model = lambda w: calls.append(w) or []
    assert swap_out_with_model("", model=model) == ("", {}) and swap_out_with_model(" \n", model=model) == (" \n", {})
    with pytest.raises(ValueError, match="20000"):
        swap_out_with_model("x" * (MAX_CHARACTERS + 1), model=model)
    assert calls == []
    assert swap_out_with_model("x" * MAX_CHARACTERS, model=model)[1] == {}
    assert len(calls) == 100  # cinquante fenêtres, deux lectures chacune


def test_production_accents_decomposes_et_emoji():
    text = "🙂 ma fille Le\N{COMBINING ACUTE ACCENT}a 🙂"
    model = lambda w: [tok("B-PER", 4, "Léa")] if "Léa" in w else []
    safe, vault = swap_out_with_model(text, model=model)
    assert safe == "🙂 ma fille [PERSON_1] 🙂" and put_back(safe, vault)["text"] == text


def test_production_le_coffre_recu_est_prolonge():
    assert swap_out_with_model("Karim", vault={"[PERSON_1]": "Léa"}, model=lambda w: [tok("B-PER", 1, "Karim")]) == (
        "[PERSON_2]", {"[PERSON_1]": "Léa", "[PERSON_2]": "Karim"})


def test_production_sans_modele_le_vrai_pipeline_est_construit(monkeypatch):
    built = []

    def pipeline(task, model):
        built.append((task, model))
        return lambda window: [tok("B-PER", 1, "Karim")]

    monkeypatch.setitem(sys.modules, "transformers", SimpleNamespace(pipeline=pipeline))
    assert swap_out_with_model("Karim")[0] == "[PERSON_1]"
    assert built == [("token-classification", MODEL)] and MODEL == "Davlan/bert-base-multilingual-cased-ner-hrl"
    assert n2.put_back is put_back


def test_production_une_panne_du_modele_remonte():
    """Le texte ne part pas quand le modèle échoue : l'exception arrive à l'appelant."""
    def broken(window):
        raise RuntimeError("out of memory")

    with pytest.raises(RuntimeError, match="out of memory"):
        swap_out_with_model("Karim", model=broken)

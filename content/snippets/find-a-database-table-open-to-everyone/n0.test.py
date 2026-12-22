import time

import pytest

from n0 import MAX_CHARS, MAX_STATEMENT, find_open

# The statements below keep the wording of pg_dump 17: qualified names, conditions in parentheses.
HEAD = "SELECT pg_catalog.set_config('search_path', '', false);\n"
SHARED = "(chat_id IN ( SELECT chats.id\n   FROM public.chats\n  WHERE (chats.sharing <> 'private'::text)))"
ALL = "SELECT INSERT UPDATE DELETE"


def table(name, *policies, privilege="ALL", role="anon"):
    text = f"CREATE TABLE public.{name} (\n    id integer,\n    user_id uuid\n);\n"
    if policies:
        text += f"ALTER TABLE public.{name} ENABLE ROW LEVEL SECURITY;\n"
    for number, policy in enumerate(policies):
        text += f"CREATE POLICY p{number} ON public.{name} {policy};\n"
    return text + f"GRANT {privilege} ON TABLE public.{name} TO {role};\n"


def found(*parts, **options):
    return [(r["object"], r["rule"], " ".join(r["verbs"])) for r in find_open(HEAD + "".join(parts), **options)]


def judged(*policies):
    return [(rule, verbs) for _, rule, verbs in found(table("t", *policies))]


def test_point_de_rupture_une_condition_qui_nomme_le_visiteur_et_laisse_passer_tout_le_monde():
    """« auth.uid() = user_id OR chat_id IN (SELECT …) » : rien n'est signalé ; la sous-requête seule l'est."""
    assert judged(f"FOR SELECT USING (((auth.uid() = user_id) OR {SHARED}))") == []
    assert judged(f"FOR SELECT USING ({SHARED})") == [("condition-to-read", "SELECT")]


def test_une_table_sans_securite_par_ligne_est_ouverte():
    assert found(table("orders")) == [("public.orders", "no-row-security", ALL)]
    assert find_open(HEAD + table("orders", privilege="SELECT")) == [
        {"object": "public.orders", "rule": "no-row-security", "verbs": ["SELECT"]}]


def test_une_table_fermee_ne_ressort_pas():
    closed = "CREATE TABLE public.t (id integer);\nALTER TABLE public.t ENABLE ROW LEVEL SECURITY;\nGRANT ALL ON TABLE public.t TO anon;"
    assert found(closed) == []
    assert found("CREATE TABLE public.t (id integer);\n", table("u", role="authenticated")) == []


def test_une_condition_toujours_vraie():
    assert judged("FOR SELECT USING (true)") == [("always-true-policy", "SELECT")]
    assert judged("FOR INSERT TO anon, authenticated WITH CHECK ((1 = 1))") == [("always-true-policy", "INSERT")]
    assert judged("USING (true)") == [("always-true-policy", ALL)]
    assert judged("USING ((auth.uid() = user_id)) WITH CHECK (true)") == [("always-true-policy", "INSERT")]


def test_une_condition_qui_ne_demande_pas_qui_appelle():
    clock = "((published_at <= now()) AND (status = ANY (ARRAY['a b'::text, 'live'::text])))"
    for condition in ("(user_id IS NULL)", "(sharing <> 'private'::text)", clock,
                      "((auth.uid() = user_id) OR (user_id IS NULL))"):
        assert judged(f"FOR SELECT USING ({condition})") == [("condition-ignores-caller", "SELECT")], condition


def test_une_condition_que_le_code_ne_sait_pas_juger():
    assert judged("FOR DELETE USING (public.authorize('channels.delete'::public.app_permission))") == [
        ("condition-to-read", "DELETE")]


def test_entrees_ordinaires_des_conditions_qui_nomment_le_visiteur():
    for condition in ("(auth.uid() = user_id)", "(auth.role() = 'authenticated'::text)", "(owner = CURRENT_USER)",
                      "(team_id IN ( SELECT m.team_id FROM public.members m WHERE (m.user_id = auth.uid())))",
                      "((tenant)::text = current_setting('app.tenant'::text))", "false"):
        assert judged(f"USING ({condition})") == [], condition


def test_une_politique_sans_condition_n_ouvre_rien():
    assert judged("FOR SELECT", "FOR INSERT") == []


def test_une_politique_restrictive_referme():
    assert judged("USING (true)", "AS RESTRICTIVE USING ((auth.uid() IS NOT NULL))") == []
    assert judged("USING (true)", "AS RESTRICTIVE USING ((user_id IS NULL))") == [("condition-ignores-caller", ALL)]
    assert judged("USING (true)", "AS RESTRICTIVE FOR DELETE USING (false)") == [("always-true-policy", "SELECT INSERT UPDATE")]


def test_le_visiteur_est_un_parametre():
    text = table("t", "TO authenticated USING (true)", role="authenticated")
    assert found(text) == []
    assert found(text, visitor="authenticated") == [("public.t", "always-true-policy", ALL)]
    hidden = "CREATE TABLE private.x (id integer);\nGRANT SELECT ON TABLE private.x TO PUBLIC;\n"
    assert found(hidden) == []
    assert found(hidden, schema="private") == [("private.x", "no-row-security", "SELECT")]


def test_les_privileges_accordes_et_retires():
    rule = "no-row-security"
    assert found(table("t", privilege="SELECT(id),UPDATE(id)")) == [("public.t", rule, "SELECT UPDATE")]
    assert found(table("t"), "REVOKE DELETE ON TABLE public.t FROM anon;") == [("public.t", rule, "SELECT INSERT UPDATE")]
    assert found(table("t", role="PUBLIC", privilege="SELECT")) == [("public.t", rule, "SELECT")]


def test_une_vue_contourne_sauf_avec_security_invoker():
    def view(options):
        return f"CREATE VIEW public.v{options} AS\n SELECT id FROM public.notes;\nGRANT SELECT ON TABLE public.v TO anon;\n"
    leak = [("public.v", "owner-rights", "SELECT")]
    assert found(view("")) == leak
    assert found(view(" WITH (security_invoker=off)")) == leak
    assert found(view(" WITH (security_invoker='true')")) == []
    assert found(view(" WITH (security_invoker=on)")) == []


def test_une_vue_materialisee_n_a_pas_de_securite_par_ligne():
    text = "CREATE MATERIALIZED VIEW public.mv AS\n SELECT 1\n  WITH NO DATA;\nGRANT ALL ON TABLE public.mv TO anon;\n"
    assert found(text) == [("public.mv", "no-row-security", "SELECT")]


def test_une_fonction_security_definer_est_appelable_par_defaut():
    def function(signature, returns="integer", mode="SECURITY DEFINER"):
        return f"CREATE FUNCTION public.f({signature}) RETURNS {returns}\n    LANGUAGE sql {mode}\n    AS $$ select 1; $$;\n"
    other = ("CREATE FUNCTION public.other() RETURNS integer\n    LANGUAGE sql\n    AS $$ select 1; $$;\n"
             "GRANT ALL ON FUNCTION public.other() TO anon;\n")
    opened = [("public.f(a integer, t text)", "owner-rights", "EXECUTE")]
    text = function("a integer DEFAULT round(1.5), t text DEFAULT 'a;b, c'::text")
    assert found(other, text) == opened
    revoked = "REVOKE ALL ON FUNCTION public.f(a integer, t text) FROM PUBLIC;\n"
    assert found(other, text, revoked) == []
    # Revoking from PUBLIC is not enough when the role holds the privilege by name.
    assert found(text, revoked, "GRANT ALL ON FUNCTION public.f(a integer, t text) TO anon;") == opened
    assert found(other, function("", returns="trigger")) == []
    assert found(other, function("", mode="STABLE")) == []


def test_ce_qui_n_est_pas_suivi_est_dit():
    grant = "GRANT SELECT ON TABLE public.elsewhere TO anon"
    assert found(grant + ";") == [(grant, "not-read", "")]
    text = "CREATE TABLE public.t (id integer);\nALTER TABLE public.t ENABLE ROW LEVEL SECURITY;\nGRANT SELECT ON TABLE public.t TO anon;\n"
    policy = "CREATE POLICY p0 ON public.t FOR SELECT USING ((note = {}))"
    for size, rule in ((MAX_STATEMENT, "condition-ignores-caller"), (MAX_STATEMENT + 1, "not-read")):
        assert [r[1] for r in found(text, policy.format("x" * (size - len(policy.format("")))), ";")] == [rule]


def test_un_export_sans_privileges_est_signale():
    assert found("CREATE TABLE public.t (id integer);\n") == [("*", "no-privilege-in-dump", "")]


def test_des_migrations_sont_refusees():
    with pytest.raises(ValueError, match="not a pg_dump output"):
        find_open("create table orders (id int);\nalter table orders enable row level security;")


def test_l_export_de_supabase_se_lit_pareil():
    text = ('CREATE TABLE IF NOT EXISTS "public"."orders" (\n    "id" integer\n);\n'
            'ALTER TABLE "public"."orders" ENABLE ROW LEVEL SECURITY;\n'
            'CREATE POLICY "Enable read; for all ON users" ON "public"."orders" FOR SELECT TO "anon" USING (("id" IS NOT NULL));\n'
            'CREATE OR REPLACE VIEW "public"."v" WITH ("security_invoker"=\'on\') AS\n SELECT 1;\n'
            'GRANT ALL ON TABLE "public"."orders" TO "anon";\nGRANT ALL ON TABLE "public"."v" TO "anon";\n')
    assert found(text) == [("public.orders", "condition-ignores-caller", "SELECT")]


def test_production_entree_vide():
    assert find_open("") == [] and find_open(" \n") == [] and find_open(HEAD) == []


def test_production_limite_de_taille():
    assert find_open(HEAD + " " * (MAX_CHARS - len(HEAD))) == []
    with pytest.raises(ValueError, match="dump too large"):
        find_open(HEAD + " " * (MAX_CHARS - len(HEAD) + 1))


def test_production_un_texte_dans_un_commentaire_ou_un_corps_n_est_pas_lu():
    fake = "CREATE TABLE public.fake (id integer); GRANT ALL ON TABLE public.fake TO anon;"
    text = (f"-- {fake}\n/* {fake} */\nCOMMENT ON TABLE public.t IS 'it''s; {fake}';\n"
            f"CREATE FUNCTION public.g() RETURNS void\n    LANGUAGE plpgsql\n    AS $_$ begin {fake} end $_$;\n"
            f"COPY public.t (id) FROM stdin;\nl'été; {fake}\n\\.\n")
    assert found(text, table("t")) == [("public.t", "no-row-security", ALL)]


def test_production_un_export_coupe_est_refuse():
    for tail in ("COMMENT ON TABLE public.t IS 'cut", 'GRANT ALL ON TABLE "cut', "/* cut", "AS $$ cut",
                 "COPY public.t (id) FROM stdin;\n1\n"):
        with pytest.raises(ValueError, match="a quote or a comment is never closed: the dump is cut short"):
            find_open(HEAD + table("t") + tail)


def test_production_encodages_inattendus():
    for name in ('"Café 🔑"', f'"e{chr(0x301)}te"', '"User"', f'"a{chr(0xA0)}b"'):
        assert found(table(name)) == [(f"public.{name}", "no-row-security", ALL)]
    assert find_open(chr(0xFEFF) + (HEAD + table("t")).replace("\n", "\r\n"))[0]["object"] == "public.t"


def test_production_entree_enorme_et_hostile():
    start = time.perf_counter()
    assert len(find_open(HEAD + "".join(table(f"t{i}", "USING (true)") for i in range(5_000)))) == 5_000
    n = 100_000
    for text in ("GRANT SELECT ON TABLE " * n, "CREATE FUNCTION a.b(" + " DEFAULT (" * n, "ALTER TABLE " * n, "COPY a\n" * n,
                 "$a$" * n, "/* " * n + "*/", ("CREATE POLICY p ON a.b USING (" + ") WITH CHECK (" * 330 + ";") * 50):
        find_open(HEAD + text)
    assert time.perf_counter() - start < 60

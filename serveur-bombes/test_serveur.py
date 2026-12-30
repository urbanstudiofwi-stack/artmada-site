"""python3 test_serveur.py : hors ligne, noms inventés."""
import base64, gzip, json, tempfile, threading, unittest, urllib.request, urllib.error
import serveur as s

GRAINE = base64.b64encode(gzip.compress(json.dumps({
    "murs": [["A1", "Grand mur", 100, 60]], "artistes": ["Alpha Un", "Bêta", "Alpha Un Bis"],
    "refs": {"M:001": "436000001", "M:002": "436000002", "C:436000009": "436000009"},
    "reglages": {"stock": {"436000001": 5, "436000002": 50, "436000009": 4}, "conteneur": {"436000001": 6}}}).encode())).decode()


class T(unittest.TestCase):
    def setUp(self):
        self.t = 1767000000.0 + 31536000  # fin décembre 2026
        self.d = tempfile.mkdtemp()
        self.m = s.Mur(self.d, GRAINE, lambda: self.t)
        self.m.installe("equipe-secrete")

    def refuse(self, raison, f, *a):
        with self.assertRaises(s.Refus) as c:
            f(*a)
        self.assertEqual(c.exception.corps["erreur"], raison)
        return c.exception.corps

    def test_codes(self):
        A = self.m.lit("artistes")
        self.assertEqual(self.m.entre(A["beta"]["code"].upper().replace("-", " "))["role"], "beta")
        j = self.m.entre("Équipe secrète")["jeton"]
        self.assertEqual(self.m.role(j), "regie")
        self.refuse("deja", self.m.installe, "un-autre-code")
        for x in ("", "regie", "regie.", "beta.0", j + "0", None, "é.é"):
            self.refuse("code", self.m.role, x)
        b = self.m.entre(A["beta"]["code"])["jeton"]
        self.m.equipe("regie", "code", "beta")
        self.refuse("code", self.m.role, b)
        self.refuse("code", self.m.entre, A["beta"]["code"])

    def test_trop_d_essais(self):
        for _ in range(10):
            self.refuse("code", self.m.entre, "faux", "ip1")
        self.refuse("attends", self.m.entre, "equipe-secrete", "ip1")
        self.assertEqual(self.m.entre("equipe-secrete", "ip2")["role"], "regie")
        self.t += 901
        self.assertEqual(self.m.entre("equipe-secrete", "ip1")["role"], "regie")

    def test_installation_obligatoire(self):
        m = s.Mur(tempfile.mkdtemp(), GRAINE)
        self.refuse("neuf", m.entre, "x")
        self.refuse("code", m.role, "regie.x")
        self.refuse("court", m.installe, "abc")

    def test_stock_et_quota(self):
        e = self.m.ecrit
        e("beta", "beta", {"l": {"M:001": 2}})
        self.assertEqual(self.refuse("stock", e, "alphaun", "alphaun", {"l": {"M:001": 2}})["cle"], "M:001")  # 5 - 2 de marge
        e("alphaun", "alphaun", {"l": {"M:001": 1}})
        e("regie", "reglages", {"ct": True})
        e("alphaun", "alphaun", {"l": {"M:001": 7}})
        self.refuse("quota", e, "alphaun", "alphaun", {"l": {"M:002": 41}})
        self.refuse("couleur", e, "beta", "beta", {"l": {"M:999": 1}})
        e("regie", "reglages", {"stock": {"436000001": 0}})  # le magasin baisse : on garde, mais on ne peut plus ajouter
        e("alphaun", "alphaun", {"l": {"M:001": 6}})
        self.refuse("stock", e, "alphaun", "alphaun", {"l": {"M:001": 7}})

    def test_un_seul_gagnant(self):
        ok = []
        def f(q):
            try:
                self.m.ecrit(q, q, {"l": {"P:P1": 1}}); ok.append(q)
            except s.Refus:
                pass
        T2 = [threading.Thread(target=f, args=(q,)) for q in ("beta", "alphaun", "alphaunbis") for _ in range(5)]
        [t.start() for t in T2]; [t.join() for t in T2]
        self.assertEqual(len(set(ok)), 1)

    def test_droits(self):
        e = self.m.ecrit
        self.refuse("interdit", e, "beta", "alphaun", {"l": {}})
        self.refuse("interdit", e, "beta", "beta", {"quota": 90})
        self.refuse("interdit", e, "beta", "beta", {"st": "valide"})
        self.refuse("interdit", e, "beta", "reglages", {"marge": 0})
        self.refuse("interdit", self.m.equipe, "beta", "ajouter", "X")
        self.refuse("mur", e, "regie", "beta", {"mur": "ZZ"})
        x = self.m.etat("beta")
        self.assertEqual(list(x["artistes"]), ["beta"])
        self.assertNotIn("code", x["artistes"]["beta"]); self.assertNotIn("plafond", x["reglages"]); self.assertEqual(x["murs"], [])
        for mauvais in ({"l": {"M:001": -1}}, {"l": {"M:001": 1.5}}, {"l": {"M:001": True}}, {"l": []}, {"l": {"<b>": 1}}, {"plus": {"M:001": 3}}, {}, None):
            with self.assertRaises(s.Refus):
                e("beta", "beta", mauvais)

    def test_apres_validation(self):
        e = self.m.ecrit
        e("beta", "beta", {"l": {"M:002": 3}, "st": "fini"}); e("regie", "beta", {"st": "valide"})
        self.refuse("ferme", e, "beta", "beta", {"l": {}})
        e("beta", "beta", {"plus": {"M:002": {"q": 2, "ok": True}}})
        self.assertFalse(self.m.lit("artistes")["beta"]["plus"]["M:002"]["ok"])
        e("regie", "beta", {"plus": {"M:002": {"q": 2, "ok": True}}})
        e("beta", "beta", {"plus": {"M:002": {"q": 2, "ok": True}, "M:001": {"q": 1, "ok": True}}})
        p = self.m.lit("artistes")["beta"]["plus"]
        self.assertEqual((p["M:002"]["ok"], p["M:001"]["ok"]), (True, False))

    def test_fermeture_a_la_date(self):
        v = self.m.etat("beta")["v"]
        self.t = 1799899200.0 + 60  # 14 janvier 2027, minuit passé en Martinique
        self.assertTrue(self.m.etat("beta", v)["clos"])
        self.refuse("ferme", self.m.ecrit, "beta", "beta", {"l": {"M:002": 1}})
        self.m.ecrit("regie", "reglages", {"clos": False})
        self.m.ecrit("beta", "beta", {"l": {"M:002": 1}})

    def test_memoire_et_equipe(self):
        self.m.ecrit("beta", "beta", {"l": {"M:002": 4}})
        i = self.m.equipe("regie", "ajouter", "Bêta 2")["id"]
        self.refuse("existe", self.m.equipe, "regie", "ajouter", "beta")
        self.m.equipe("regie", "retirer", i)
        m2 = s.Mur(self.d, GRAINE)
        self.assertEqual(m2.lit("artistes")["beta"]["l"], {"M:002": 4}); self.assertFalse(m2.neuf())
        self.assertEqual(m2.etat("beta", m2.etat("beta")["v"]).keys(), {"v"})

    def test_reseau(self):
        srv = s.ThreadingHTTPServer(("127.0.0.1", 0), s.poignee(self.m, s.lit_page())); threading.Thread(target=srv.serve_forever, daemon=True).start()
        def va(u, d=None, h=None):
            r = urllib.request.Request(f"http://127.0.0.1:{srv.server_port}{u}", None if d is None else d if isinstance(d, bytes) else json.dumps(d).encode(), h or {})
            try:
                with urllib.request.urlopen(r) as x: return x.status, json.loads(x.read()), x.headers
            except urllib.error.HTTPError as x: return x.code, json.loads(x.read()), x.headers
        self.assertEqual(va("/sante")[1], {"ok": True, "neuf": False})
        self.assertEqual(va("/etat")[0], 401)
        j = va("/entrer", {"code": "equipe secrete"})[1]["jeton"]
        c, x, h = va("/etat", None, {"Authorization": "Bearer " + j, "Origin": "https://artmadastreetfestival.com"})
        self.assertEqual((c, x["role"], h["Access-Control-Allow-Origin"]), (200, "regie", "https://artmadastreetfestival.com"))
        self.assertIsNone(va("/sante", None, {"Origin": "https://mechant.example"})[2]["Access-Control-Allow-Origin"])
        self.assertEqual(va("/entrer", b"pas du json")[0], 400); self.assertEqual(va("/entrer", b"[1]")[0], 400); self.assertEqual(va("/ailleurs", {"a": 1})[0], 404)
        self.assertEqual(va("/ecrire", {"qui": "beta", "champs": {"l": {}}})[0], 401)
        with urllib.request.urlopen(f"http://127.0.0.1:{srv.server_port}/") as x:
            self.assertIn("text/html", x.headers["Content-Type"]); self.assertIn("Le mur à bombes", x.read().decode())
        self.assertEqual(va("/page/../serveur.py")[0], 404); self.assertEqual(va("/serveur.py")[0], 404)
        srv.shutdown()


unittest.main()

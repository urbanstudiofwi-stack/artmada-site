"""Le Mur à Bombes : petit serveur des listes de peinture ARTMADA.

Il garde les listes, vérifie les codes et décide si une bombe est encore disponible.
Python seul, rien à installer. Une base SQLite dans DOSSIER_DONNEES (volume Railway).

⚠️ Ce dépôt est PUBLIC : aucun nom d'artiste, aucun mur, aucun stock, aucun code ici.
Tout ça arrive par la variable GRAINE au premier démarrage, puis vit dans la base.
"""
import base64, gzip, hashlib, hmac, json, os, re, secrets, sqlite3, threading, time, unicodedata
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

DOSSIER = os.environ.get("DOSSIER_DONNEES", "/data")
ORIGINES = set(os.environ.get("ORIGINES", "https://artmadastreetfestival.com,https://www.artmadastreetfestival.com").split(","))
STATUTS = ("choix", "fini", "valide", "remis")
BOMBES = ("M", "N")
REGLAGES = {"stock": {}, "conteneur": {}, "ct": False, "marge": 2, "plafond": 0, "clos": None, "fin": "2027-01-14T04:00:00+00:00"}
POTS_TEINTES = {"PANCRYTEX", "PANTEX 900"}
TAILLES = {"2.5", "5", "15"}
RE_CLE = re.compile(r"^(M:\d{3}(-\d)?|N:[\w .\-]{1,40}|P:P\d{1,3}|C:\d{9}|S:\d{4}:[A-Z0-9 ]{1,20}:[\d.]{1,4})$")
MAX_CORPS = 200_000
TYPES = {"html": "text/html; charset=utf-8", "js": "text/javascript; charset=utf-8", "png": "image/png"}


def lit_page(dossier=os.path.join(os.path.dirname(os.path.abspath(__file__)), "page")):
    """La même page que sur le site, servie aussi ici en secours. Polices et icône viennent du site."""
    P = {}
    for n in ("index.html", "app.js", "data.js", "serveur.js", "logo.png"):
        with open(os.path.join(dossier, n), "rb") as f:
            P["/" + n] = (TYPES[n.rsplit(".", 1)[1]], f.read())
    t, b = P["/index.html"]
    P["/"] = P["/index.html"] = (t, b.replace(b"/assets/", b"https://artmadastreetfestival.com/assets/"))
    return P


class Refus(Exception):
    def __init__(self, code, raison, **plus):
        super().__init__(raison)
        self.code, self.corps = code, {"erreur": raison, **plus}


def simple(s):
    s = unicodedata.normalize("NFD", str(s))
    return re.sub(r"[^a-z0-9]", "", "".join(c for c in s if not unicodedata.combining(c)).lower())


def entier(v, mini, maxi):
    if isinstance(v, bool) or not isinstance(v, int) or not mini <= v <= maxi:
        raise Refus(400, "nombre")
    return v


class Mur:
    """Toutes les règles. Un seul verrou : deux personnes ne peuvent pas prendre la même bombe."""

    def __init__(self, dossier=DOSSIER, graine=None, maintenant=time.time):
        os.makedirs(dossier, exist_ok=True)
        self.verrou, self.maintenant, self.echecs = threading.RLock(), maintenant, {}
        self.db = sqlite3.connect(os.path.join(dossier, "mur.db"), check_same_thread=False, timeout=30, isolation_level=None)
        self.db.execute("PRAGMA journal_mode=WAL")
        self.db.execute("CREATE TABLE IF NOT EXISTS docs(cle TEXT PRIMARY KEY, val TEXT NOT NULL)")
        self.db.execute("CREATE TABLE IF NOT EXISTS journal(quand TEXT, qui TEXT, quoi TEXT)")
        if self.lit("version") is None:
            g = json.loads(gzip.decompress(base64.b64decode(graine))) if graine else {}
            with self.lot():
                self.pose("secret", secrets.token_hex(32))
                self.pose("murs", g.get("murs", []))
                self.pose("refs", g.get("refs", {}))
                self.pose("reglages", {**REGLAGES, **g.get("reglages", {})})
                self.pose("artistes", {})
                self.pose("version", 1)
                for nom in g.get("artistes", []):
                    self._ajoute(nom)

    # ---- base
    def lit(self, cle):
        with self.verrou:
            x = self.db.execute("SELECT val FROM docs WHERE cle=?", (cle,)).fetchone()
        return json.loads(x[0]) if x else None

    def pose(self, cle, val):
        self.db.execute("INSERT INTO docs VALUES(?,?) ON CONFLICT(cle) DO UPDATE SET val=excluded.val", (cle, json.dumps(val, ensure_ascii=False)))

    def lot(self):
        mur = self

        class Lot:
            def __enter__(self):
                mur.verrou.acquire()
                try:
                    mur.db.execute("BEGIN IMMEDIATE")
                except BaseException:
                    mur.verrou.release()
                    raise

            def __exit__(self, t, *_):
                try:
                    mur.db.execute("ROLLBACK" if t else "COMMIT")
                finally:
                    mur.verrou.release()
        return Lot()

    def note(self, qui, quoi):
        quand = datetime.fromtimestamp(self.maintenant(), timezone.utc).isoformat(timespec="seconds")
        self.db.execute("INSERT INTO journal VALUES(?,?,?)", (quand, qui, json.dumps(quoi, ensure_ascii=False)[:4000]))

    def avance(self):
        v = self.lit("version") + 1
        self.pose("version", v)
        return v

    # ---- codes
    def _code_neuf(self, ident, pris):
        while True:
            c = f"{ident}-{secrets.randbelow(90000) + 10000}"
            if simple(c) not in pris:
                return c

    def _ajoute(self, nom):
        nom = re.sub(r"\s+", " ", str(nom)).strip()[:60]
        A, base = self.lit("artistes"), simple(nom)[:12]
        if not base:
            raise Refus(400, "nom")
        if any(simple(a["nom"]) == simple(nom) for a in A.values()):
            raise Refus(409, "existe")
        ident, n = base, 2
        while ident in A or ident in ("regie", "reglages"):
            ident, n = f"{base}{n}", n + 1
        A[ident] = {"nom": nom, "mur": "", "quota": 40, "st": "choix", "note": "", "l": {}, "plus": {}, "rec": {},
                    "ordre": 1 + max([a["ordre"] for a in A.values()], default=0),
                    "code": self._code_neuf(base, {simple(a["code"]) for a in A.values()})}
        self.pose("artistes", A)
        return ident

    @staticmethod
    def _empreinte(code, sel):
        return hashlib.pbkdf2_hmac("sha256", simple(code).encode(), sel.encode(), 200_000).hex()

    def neuf(self):
        return self.lit("equipe") is None

    def _jeton(self, role):
        if role == "regie":
            cle = self.lit("equipe")["empreinte"]
        else:
            a = self.lit("artistes").get(role)
            if not a:
                return None
            cle = a["code"]
        return role + "." + hmac.new(self.lit("secret").encode(), f"{role}|{cle}".encode(), "sha256").hexdigest()

    def role(self, jeton):
        r = str(jeton or "").split(".")[0]
        with self.verrou:
            vrai = None if self.neuf() or not r else self._jeton(r)
        if not vrai or not hmac.compare_digest(vrai.encode(), str(jeton).encode()):
            raise Refus(401, "code")
        return r

    def installe(self, code):
        """Première ouverture seulement : l'équipe choisit son code."""
        if len(simple(code)) < 8:
            raise Refus(400, "court")
        with self.lot():
            if not self.neuf():
                raise Refus(403, "deja")
            sel = secrets.token_hex(8)
            self.pose("equipe", {"sel": sel, "empreinte": self._empreinte(code, sel)})
            self.note("regie", "code de l'équipe choisi")
            return {"jeton": self._jeton("regie"), "role": "regie"}

    def entre(self, code, ip="?"):
        t = self.maintenant()
        with self.verrou:
            if self.neuf():
                raise Refus(409, "neuf")
            for cle, maxi in ((ip, 10), ("*", 400)):  # 10 codes faux par appareil en 15 minutes
                self.echecs[cle] = [x for x in self.echecs.get(cle, []) if t - x < 900]
                if len(self.echecs[cle]) >= maxi:
                    raise Refus(429, "attends")
            c, eq = simple(code)[:80], self.lit("equipe")
            role = next((i for i, a in self.lit("artistes").items() if hmac.compare_digest(simple(a["code"]), c)), None)
        if not role and hmac.compare_digest(self._empreinte(c, eq["sel"]), eq["empreinte"]):
            role = "regie"
        if not role:
            with self.verrou:
                if len(self.echecs) > 5000:
                    self.echecs = {"*": self.echecs.get("*", [])}
                self.echecs.setdefault(ip, []).append(t)
                self.echecs.setdefault("*", []).append(t)
            raise Refus(401, "code")
        return {"jeton": self._jeton(role), "role": role}

    # ---- stock
    def clos(self, r):
        return r["clos"] if isinstance(r["clos"], bool) else self.maintenant() >= datetime.fromisoformat(r["fin"]).timestamp()

    @staticmethod
    def prises(artistes, sauf=None):
        P = {}
        for i, a in artistes.items():
            if i != sauf:
                for k, q in list(a["l"].items()) + [(k, p["q"]) for k, p in a["plus"].items()]:
                    P[k] = P.get(k, 0) + q
        return P

    def maxi(self, k, r):
        """Combien d'exemplaires existent en tout pour les artistes."""
        if k[0] in "MC":
            ref = self.lit("refs").get(k)
            if not ref:
                raise Refus(400, "couleur")
            n = r["stock"].get(ref, 0) + (r["conteneur"].get(ref, 0) if r["ct"] else 0)
            return n - (r["marge"] if k[0] == "M" else 0)
        if k[0] == "P":
            return 1
        if k[0] == "S":
            _, _, sorte, litres = k.split(":")
            if sorte not in POTS_TEINTES or litres not in TAILLES:
                raise Refus(400, "couleur")
        return 99

    # ---- ce que chacun voit
    def etat(self, role, connu=None):
        with self.verrou:
            r = self.lit("reglages")
            clos = self.clos(r)
            marque = f"{self.lit('version')}{'c' if clos else 'o'}"
            if connu == marque:
                return {"v": marque}
            A, murs = self.lit("artistes"), self.lit("murs")
            if role == "regie":
                vus, autres, reg = A, {}, r
            else:  # un artiste ne voit que sa liste, et le nombre total pris par les autres
                a = A[role]
                vus, autres = {role: {k: x for k, x in a.items() if k != "code"}}, self.prises(A, role)
                reg, murs = {k: x for k, x in r.items() if k not in ("plafond", "prix")}, [m for m in murs if m[0] == a["mur"]]
            return {"v": marque, "role": role, "clos": clos, "artistes": vus, "autres": autres, "reglages": reg, "murs": murs}

    # ---- écrire
    @staticmethod
    def _liste(x):
        if not isinstance(x, dict) or len(x) > 300:
            raise Refus(400, "liste")
        for k, q in x.items():
            if not RE_CLE.match(k):
                raise Refus(400, "couleur")
            entier(q, 1, 99)
        return x

    @classmethod
    def _plus(cls, x):
        if not isinstance(x, dict) or not all(isinstance(p, dict) for p in x.values()):
            raise Refus(400, "liste")
        cls._liste({k: p.get("q") for k, p in x.items()})
        return {k: {"q": p["q"], "ok": p.get("ok") is True} for k, p in x.items()}

    @staticmethod
    def _bombes(a):
        return sum(q for k, q in a["l"].items() if k[0] in BOMBES) + sum(p["q"] for k, p in a["plus"].items() if k[0] in BOMBES)

    def ecrit(self, role, qui, champs):
        """champs : seulement ce qui change. Tout passe, ou rien."""
        if not isinstance(champs, dict) or not champs:
            raise Refus(400, "champs")
        with self.lot():
            r = self.lit("reglages")
            if qui == "reglages":
                self._reglages(role, r, champs)
            else:
                A = self.lit("artistes")
                if qui not in A or role not in ("regie", qui):
                    raise Refus(403, "interdit")
                a, avant = A[qui], json.loads(json.dumps(A[qui]))
                if role == "regie":
                    self._regie(a, champs)
                else:
                    self._artiste(a, champs, self.clos(r))
                if self._bombes(a) > a["quota"] and self._bombes(a) > self._bombes(avant):
                    raise Refus(409, "quota")
                av, ap, autres = self.prises({qui: avant}), self.prises({qui: a}), self.prises(A, qui)
                for k, q in ap.items():
                    if q > av.get(k, 0) and q + autres.get(k, 0) > self.maxi(k, r):
                        raise Refus(409, "stock", cle=k)
                self.pose("artistes", A)
            self.note(role, {qui: champs})
            return {"v": self.avance()}

    def _artiste(self, a, champs, clos):
        if not set(champs) <= {"l", "plus", "note", "st"}:
            raise Refus(403, "interdit")
        libre = a["st"] in ("choix", "fini") and not clos
        if ("l" in champs or "st" in champs) and not libre:
            raise Refus(409, "ferme")
        if "l" in champs:
            a["l"] = self._liste(champs["l"])
        if "st" in champs:
            if champs["st"] not in ("choix", "fini"):
                raise Refus(403, "interdit")
            a["st"] = champs["st"]
        if "plus" in champs:
            if libre:
                raise Refus(409, "ferme")
            neuf, vieux = self._plus(champs["plus"]), a["plus"]
            for k, p in neuf.items():  # seule la régie accepte ; une demande modifiée repasse en attente
                p["ok"] = bool(k in vieux and vieux[k]["ok"] and vieux[k]["q"] == p["q"])
            a["plus"] = neuf
        if "note" in champs:
            a["note"] = str(champs["note"])[:400]

    def _regie(self, a, champs):
        if not set(champs) <= {"l", "plus", "note", "st", "mur", "quota", "rec"}:
            raise Refus(400, "champs")
        if "l" in champs:
            a["l"] = self._liste(champs["l"])
        if "plus" in champs:
            a["plus"] = self._plus(champs["plus"])
        if "note" in champs:
            a["note"] = str(champs["note"])[:400]
        if "st" in champs:
            if champs["st"] not in STATUTS:
                raise Refus(400, "statut")
            a["st"] = champs["st"]
        if "mur" in champs:
            if champs["mur"] and champs["mur"] not in [m[0] for m in self.lit("murs")]:
                raise Refus(400, "mur")
            a["mur"] = champs["mur"]
        if "quota" in champs:
            a["quota"] = entier(champs["quota"], 0, 150)
        if "rec" in champs:
            rec = champs["rec"]
            if not isinstance(rec, dict) or len(rec) > 600:
                raise Refus(400, "liste")
            for k, q in rec.items():
                if k[:2] not in ("1|", "2|") or not RE_CLE.match(k[2:]):
                    raise Refus(400, "couleur")
                entier(q, 1, 99)
            a["rec"] = rec

    def _reglages(self, role, r, champs):
        if role != "regie":
            raise Refus(403, "interdit")
        if not set(champs) <= {"stock", "conteneur", "ct", "marge", "plafond", "clos"}:
            raise Refus(400, "champs")
        for c in ("stock", "conteneur"):
            if c in champs:
                if not isinstance(champs[c], dict) or len(champs[c]) > 1000 or not all(re.fullmatch(r"\d{9}", k) for k in champs[c]):
                    raise Refus(400, "stock")
                r[c] = {k: entier(v, 0, 99999) for k, v in champs[c].items()}
        if "ct" in champs:
            r["ct"] = champs["ct"] is True
        if "marge" in champs:
            r["marge"] = entier(champs["marge"], 0, 20)
        if "plafond" in champs:
            r["plafond"] = entier(champs["plafond"], 0, 3000)
        if "clos" in champs:
            if champs["clos"] is not None and not isinstance(champs["clos"], bool):
                raise Refus(400, "clos")
            r["clos"] = champs["clos"]
        self.pose("reglages", r)

    def equipe(self, role, geste, valeur):
        """Ajouter un artiste, le retirer, lui donner un nouveau code."""
        if role != "regie":
            raise Refus(403, "interdit")
        with self.lot():
            rendu = {}
            if geste == "ajouter":
                rendu["id"] = self._ajoute(valeur)
            else:
                A = self.lit("artistes")
                if valeur not in A:
                    raise Refus(404, "inconnu")
                if geste == "retirer":
                    self.note(role, {"retire": A.pop(valeur)})  # la liste reste lisible dans le journal
                elif geste == "code":
                    A[valeur]["code"] = self._code_neuf(simple(A[valeur]["nom"])[:12], {simple(a["code"]) for a in A.values()})
                else:
                    raise Refus(400, "geste")
                self.pose("artistes", A)
            self.note(role, {geste: valeur})
            return {"v": self.avance(), **rendu}


def poignee(mur, page=None):
    page = page or {}

    class Poignee(BaseHTTPRequestHandler):
        server_version, sys_version, timeout = "Mur", "", 20

        def log_message(self, *a):
            pass

        def rend(self, code, corps=None, brut=None):
            sorte, b = brut or ("application/json; charset=utf-8", json.dumps(corps, ensure_ascii=False).encode() if corps is not None else b"")
            self.send_response(code)
            o = self.headers.get("Origin")
            if o in ORIGINES:
                self.send_header("Access-Control-Allow-Origin", o)
                self.send_header("Access-Control-Allow-Headers", "Authorization, Content-Type")
                self.send_header("Access-Control-Allow-Methods", "GET, POST")
                self.send_header("Access-Control-Max-Age", "86400")
            for k, v in (("Vary", "Origin"), ("Cache-Control", "no-store"), ("X-Content-Type-Options", "nosniff"),
                         ("Content-Type", sorte), ("Content-Length", str(len(b)))):
                self.send_header(k, v)
            self.end_headers()
            self.wfile.write(b)

        def traite(self, f):
            try:
                try:
                    code, corps = 200, f()
                except Refus as e:
                    code, corps = e.code, e.corps
                except (ConnectionError, TimeoutError):
                    return
                except Exception as e:  # une demande bizarre ne doit jamais arrêter le serveur
                    print("ERREUR", type(e).__name__, e, flush=True)
                    code, corps = 500, {"erreur": "panne"}
                self.rend(code, corps)
            except (ConnectionError, TimeoutError):
                pass

        def qui(self):
            return mur.role((self.headers.get("Authorization") or "").removeprefix("Bearer ").strip())

        def corps(self):
            n = self.headers.get("Content-Length") or "0"
            if not n.isdigit() or not 0 < int(n) <= MAX_CORPS:
                raise Refus(400, "taille")
            try:
                d = json.loads(self.rfile.read(int(n)))
            except ValueError:
                raise Refus(400, "json") from None
            if not isinstance(d, dict):
                raise Refus(400, "json")
            return d

        def do_OPTIONS(self):
            self.rend(204)

        def do_GET(self):
            u, _, q = self.path.partition("?")
            if u in page:
                return self.rend(200, brut=page[u])
            if u == "/sante":
                return self.traite(lambda: {"ok": True, "neuf": mur.neuf()})
            if u == "/etat":
                return self.traite(lambda: mur.etat(self.qui(), q.removeprefix("v=")))
            self.rend(404, {"erreur": "inconnu"})

        def do_POST(self):
            def f():
                d, u = self.corps(), self.path
                if u == "/entrer":
                    return mur.entre(d.get("code", ""), self.headers.get("X-Real-IP") or self.client_address[0])
                if u == "/installer":
                    return mur.installe(d.get("code", ""))
                if u == "/ecrire":
                    return mur.ecrit(self.qui(), str(d.get("qui")), d.get("champs"))
                if u == "/equipe":
                    return mur.equipe(self.qui(), d.get("geste"), str(d.get("valeur", "")))
                raise Refus(404, "inconnu")
            self.traite(f)
    return Poignee


if __name__ == "__main__":
    le_mur = Mur(graine=os.environ.get("GRAINE"))
    port = int(os.environ.get("PORT", "8080"))
    print("Le Mur à Bombes écoute sur", port, flush=True)
    ThreadingHTTPServer(("0.0.0.0", port), poignee(le_mur, lit_page())).serve_forever()

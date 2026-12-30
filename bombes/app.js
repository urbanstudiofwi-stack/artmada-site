{
const D = window.DATA;
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const plat = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const nf = (n) => n.toLocaleString('fr-FR');

/* Artistes, murs, stocks et prix viennent du serveur, après le code. Ce dépôt est public : ne rien écrire de tout ça ici. */
let MURS = [];
const mur = (c) => MURS.find((m) => m[0] === c) || ['', 'Mur à choisir', 0, 20];

/* ---------- Catalogue ---------- */
const lab = (h) => {
  const v = [0, 2, 4].map((i) => parseInt(h.substr(i, 2), 16) / 255).map((x) => (x > 0.04045 ? ((x + 0.055) / 1.055) ** 2.4 : x / 12.92));
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const x = f((0.4124 * v[0] + 0.3576 * v[1] + 0.1805 * v[2]) / 0.95047), y = f(0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]), z = f((0.0193 * v[0] + 0.1192 * v[1] + 0.9505 * v[2]) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
};
// Écart de couleur CIEDE2000 : 0 = identique, au-dessus de 10 = nettement différent
const ecart = (p, q) => {
  const r = Math.PI / 180, C1 = Math.hypot(p[1], p[2]), C2 = Math.hypot(q[1], q[2]), m7 = ((C1 + C2) / 2) ** 7;
  const G = 0.5 * (1 - Math.sqrt(m7 / (m7 + 25 ** 7))), a1 = (1 + G) * p[1], a2 = (1 + G) * q[1];
  const c1 = Math.hypot(a1, p[2]), c2 = Math.hypot(a2, q[2]);
  const h = (a, b) => (a === 0 && b === 0 ? 0 : (Math.atan2(b, a) / r + 360) % 360), h1 = h(a1, p[2]), h2 = h(a2, q[2]);
  let dh = c1 * c2 === 0 ? 0 : h2 - h1; if (dh > 180) dh -= 360; if (dh < -180) dh += 360;
  const dL = q[0] - p[0], dC = c2 - c1, dH = 2 * Math.sqrt(c1 * c2) * Math.sin((dh / 2) * r), L = (p[0] + q[0]) / 2, C = (c1 + c2) / 2;
  let H = h1 + h2; if (c1 * c2 !== 0) { if (Math.abs(h1 - h2) > 180) H += H < 360 ? 360 : -360; H /= 2; }
  const T = 1 - 0.17 * Math.cos((H - 30) * r) + 0.24 * Math.cos(2 * H * r) + 0.32 * Math.cos((3 * H + 6) * r) - 0.2 * Math.cos((4 * H - 63) * r);
  const SL = 1 + (0.015 * (L - 50) ** 2) / Math.sqrt(20 + (L - 50) ** 2), SC = 1 + 0.045 * C, SH = 1 + 0.015 * C * T, c7 = C ** 7;
  const RT = -Math.sin(60 * Math.exp(-(((H - 275) / 25) ** 2)) * r) * 2 * Math.sqrt(c7 / (c7 + 25 ** 7));
  return Math.sqrt((dL / SL) ** 2 + (dC / SC) ** 2 + (dH / SH) ** 2 + RT * (dC / SC) * (dH / SH));
};
const FAM = [['jaune', '#ffcc00'], ['orange', '#ed6916'], ['rouge', '#d4021e'], ['rose', '#d94476'], ['violet', '#673c7c'], ['bleu', '#0067a3'], ['turq', '#00998a'], ['vert', '#57ab27'], ['brun', '#a76745'], ['beige', '#f0d2b4'], ['gris', '#989898'], ['effet', '#f4ff2b']];
const IT = new Map();
const add = (o) => { o.lab = lab(o.h); o.s = plat(`${o.n} ${o.nom} ${o.ref || ''}`); IT.set(o.k, o); };
D.molotow.forEach(([n, nom, h, ref, f, x]) => add({ k: 'M:' + n, c: 'M', n, nom, h, ref, f, x, v: f === 'transp' }));
D.mtn.forEach(([n, nom, h, f, x]) => add({ k: 'N:' + n, c: 'N', n, nom, h, ref: 'MTN 94', f, x }));
// v = transparente : rangée dans l'encart, jamais dans le nuancier ni dans les couleurs proches
D.spectro.forEach(([nom, teinte, h]) => add({ k: 'N:' + nom, c: 'N', n: teinte[0].toUpperCase() + teinte.slice(1), nom, h, ref: 'MTN 94 Spectro', f: 'transp', v: true }));
D.pots.forEach(([id, n, , h, f, marque, type, pot, reste]) => add({ k: 'P:' + id, c: 'P', n, nom: type, h, f, ref: n, marque, type, pot, reste }));
D.seigneurie.forEach(([n, h, f]) => add({ k: 'S:' + n, c: 'S', n: 'CH2 ' + n, nom: '', h, f, ref: 'CH2 ' + n }));
D.caps.forEach(([ref, nom, col, trait]) => add({ k: 'C:' + ref, c: 'C', n: nom, nom: `${col}, ${trait}`, h: { 'blanc / rose': 'f0a2b9', 'noir / rose': 'd94476', 'rouge / noir': 'd4021e', 'noir / bleu': '0067a3', 'jaune / noir': 'ffcc00', 'flamme bleue': '3683bd' }[col] || '989898', ref }));
const PAR = { M: [], N: [], P: [], S: [], C: [] };
IT.forEach((o) => PAR[o.c].push(o));
// Une ligne Seigneurie porte aussi le type et la taille du pot : S:0463:PANCRYTEX:2.5
const item = (k) => { const p = k.split(':'); return IT.get(p[0] + ':' + p[1]); };
const detail = (k) => { const p = k.split(':'), o = item(k); return p[0] === 'S' ? `${p[2]}, pot de ${nf(+p[3])} L` : p[0] === 'P' ? `${o.type}, reste ${nf(o.reste)} L` : o.nom; };
const estBombe = (k) => k[0] === 'M' || k[0] === 'N';
const MAG = { M: 'Papeterie Discount', C: 'Papeterie Discount', N: 'Eskiss', S: 'Seigneurie', P: 'Notre réserve' };

/* ---------- Mémoire ---------- */
const lit = (c) => { try { return JSON.parse(localStorage.getItem(c)); } catch { return null; } };
const PERSO = 'artmada-mur-perso', perso = lit(PERSO) || {};
const retient = (x) => { Object.assign(perso, x); try { localStorage.setItem(PERSO, JSON.stringify(perso)); } catch { /* la page marche sans mémoire */ } };
let role = null; // null = porte fermée, 'regie', ou l'identifiant d'un artiste
const S = { a: [], autres: {}, stock: {}, cont: {}, ct: false, marge: 2, plafond: 0, prix: {}, clos: null, ferme: false, moi: perso.moi || '', vue: perso.vue || 'regie', lang: perso.lang === 'en' ? 'en' : 'fr' };

/* ---------- Serveur : lui seul décide si une bombe est encore disponible ---------- */
const appel = async (chemin, corps) => {
  const c = new AbortController(), fin = setTimeout(() => c.abort(), 15000);
  try {
    const x = await fetch(window.MUR_SERVEUR + chemin, { method: corps ? 'POST' : 'GET', body: corps ? JSON.stringify(corps) : undefined, headers: { ...(corps ? { 'Content-Type': 'application/json' } : {}), ...(perso.jeton ? { Authorization: 'Bearer ' + perso.jeton } : {}) }, signal: c.signal, cache: 'no-store' });
    const d = await x.json(); if (x.ok) return d; throw Object.assign(new Error(d.erreur), { code: x.status, ...d });
  } finally { clearTimeout(fin); }
};
const connus = (o, f = (k) => k) => { const x = {}; Object.keys(o || {}).forEach((k) => { if (o[k] && item(f(k))) x[k] = o[k]; }); return x; };
const versDoc = (a) => ({ nom: a.nom, mur: a.mur, quota: a.quota, st: a.st, note: a.note, l: a.l, plus: a.plus, rec: a.rec });
const deDoc = (id, d) => ({ id, code: d.code || '', nom: d.nom, mur: d.mur, quota: d.quota, st: d.st, note: d.note, l: connus(d.l), plus: connus(d.plus), rec: connus(d.rec, (k) => k.slice(2)) });
const versReg = () => ({ stock: S.stock, conteneur: S.cont, ct: S.ct, marge: S.marge, plafond: S.plafond, clos: S.clos });
const etatDocs = () => { const m = role === 'regie' ? { reglages: versReg() } : {}; S.a.forEach((a) => { m[a.id] = versDoc(a); }); return m; };
const J = JSON.stringify, copie = (x) => JSON.parse(J(x));
let pret = false, panne = '', base = {}, enVol = new Map(), attente = 0, vu = 0, marque = '', rates = 0;
// Chaque champ part seul : l'artiste change sa liste pendant que Luca change son mur, sans s'écraser
const ecarts = (p, d) => { const b = base[p] || {}, x = {}; Object.keys(d).forEach((c) => { if (J(d[c]) !== J(b[c])) x[c] = d[c]; }); return Object.keys(x).length ? x : null; };
const temoin = () => {
  if (!role) return; const D2 = pret ? etatDocs() : {}, reste = Object.keys(D2).some((p) => ecarts(p, D2[p])), en = role !== 'regie' && S.lang === 'en', e = $('temoin');
  e.className = panne ? 'ko' : reste ? 'att' : 'ok';
  e.textContent = panne ? (reste ? (en ? 'Not saved. Check your connection.' : 'Pas enregistré. Vérifie ta connexion.') : (en ? 'No connection.' : 'Pas de connexion.')) : reste ? (en ? 'Saving...' : 'Enregistrement...') : (en ? 'Saved' : 'Enregistré');
};
const envoie = async (p) => {
  if (enVol.has(p) || !pret || !role) return;
  const d = etatDocs()[p], x = d && ecarts(p, d); if (!x) return temoin();
  const envoi = copie(x); enVol.set(p, envoi); temoin();
  try {
    const y = await appel('/ecrire', { qui: p, champs: envoi });
    vu = Math.max(vu, y.v); base[p] = { ...base[p], ...envoi }; enVol.delete(p); panne = ''; envoie(p); bientot(120);
  } catch (e) {
    enVol.delete(p);
    if (e.code === 401) return dehors();
    if (e.code >= 400 && e.code < 500) refuse(p, e); else { panne = 'x'; setTimeout(() => envoie(p), 5000); }
  }
  temoin();
};
// Le serveur a dit non : on revient à ce qu'il connaît, et on dit pourquoi
const refuse = (p, e) => {
  const a = S.a.find((x) => x.id === p), L = t(), b = base[p]; vu = 0; marque = '';
  if (a && e.erreur === 'stock' && e.cle && item(e.cle)) {
    const k = e.cle, q = b.l[k] || 0, pl = b.plus[k];
    if ((a.l[k] || 0) > q) { if (q) a.l[k] = q; else delete a.l[k]; } else if (pl) a.plus[k] = copie(pl); else delete a.plus[k];
    toast(L.pris1(item(k).n)); envoie(p);
  } else { if (b) pose1(p, copie(b)); toast(e.erreur === 'quota' ? L.trop : e.erreur === 'ferme' ? L.msg.clos : L.refus); }
  rafraichit([], true); bientot(50);
};
const envoieTout = () => { clearTimeout(attente); attente = 0; if (pret && role) Object.keys(etatDocs()).forEach(envoie); };
const garde = () => {
  retient({ moi: S.moi, vue: S.vue, lang: S.lang });
  if (avant && !avant.diff) { const D2 = etatDocs(); avant.diff = Object.keys(D2).flatMap((p) => Object.keys(D2[p]).filter((c) => avant.docs[p] && J(avant.docs[p][c]) !== J(D2[p][c])).map((c) => [p, c, avant.docs[p][c]])); }
  if (pret) { clearTimeout(attente); attente = setTimeout(envoieTout, 250); }
  temoin();
};
const pose1 = (p, d) => {
  if (p === 'reglages') { Object.assign(S, { stock: d.stock || {}, cont: d.conteneur || {}, ct: !!d.ct, marge: d.marge, plafond: d.plafond || 0, clos: d.clos ?? null }); return; }
  const a = deDoc(p, d), x = S.a.find((y) => y.id === p); if (x) Object.assign(x, { ...a, code: a.code || x.code }); else S.a.push(a);
};
// Ce qui vient des autres : on prend leur version, sauf pour les champs qu'on est en train de changer ici
const recoit = (p, srv) => {
  const loc = etatDocs()[p], b = base[p], vol = enVol.get(p) || {}, x = { ...srv };
  if (loc && b) Object.keys(loc).forEach((c) => { if (c in vol || J(loc[c]) !== J(b[c])) x[c] = loc[c]; });
  base[p] = copie(srv); if (!loc || J(x) !== J(loc)) { pose1(p, copie(x)); return true; }
  return false;
};

const U = { cat: 'M', fam: '', q: '', cible: '', n: 160, rt: 'artistes', lot: 1, mag: 'Papeterie Discount', par: 'artiste', rq: '', rlot: 1, rmag: 'Papeterie Discount', ouvert: new Set(), retire: '' };

/* ---------- Règles ---------- */
const clos = () => (S.clos === null ? S.ferme : S.clos);
const moi = () => S.a.find((a) => a.id === (role === 'regie' ? S.moi : role)) || S.a[0];
const libre = (a) => !clos() && (a.st === 'choix' || a.st === 'fini');
const nbBombes = (a) => Object.entries(a.l).reduce((s, [k, q]) => s + (estBombe(k) ? q : 0), 0) + Object.entries(a.plus).reduce((s, [k, p]) => s + (estBombe(k) ? p.q : 0), 0);
const reserve = (k) => S.a.reduce((s, a) => s + (a.l[k] || 0) + (a.plus[k]?.q || 0), S.autres[k] || 0);
const stock = (o) => (S.stock[o.ref] || 0) + (S.ct ? S.cont[o.ref] || 0 : 0);
const dispo = (k) => {
  const o = item(k);
  if (o.c === 'M') return stock(o) - S.marge - reserve(k);
  if (o.c === 'C') return stock(o) - reserve(k);
  if (o.c === 'P') return 1 - reserve(k);
  return 99 - reserve(k);
};
const qte = (a, k) => (libre(a) ? a.l[k] || 0 : a.plus[k]?.q || 0);
const total = (c) => S.a.reduce((s, a) => s + Object.entries(a.l).reduce((t, [k, q]) => t + (k[0] === c ? q : 0), 0) + Object.entries(a.plus).reduce((t, [k, p]) => t + (k[0] === c ? p.q : 0), 0), 0);

// Retrait : lot 1 = grande commande, lot 2 = demandes en plus acceptées
const lignes = (a, lot) => (lot === 1 ? (a.st === 'valide' || a.st === 'remis' ? Object.entries(a.l) : []) : Object.entries(a.plus).filter(([, p]) => p.ok).map(([k, p]) => [k, p.q]));
const recu = (a, lot, k, q) => Math.min(q, a.rec[`${lot}|${k}`] || 0);
const avance = (a, lot, mag) => lignes(a, lot).filter(([k]) => !mag || MAG[k[0]] === mag).reduce((s, [k, q]) => [s[0] + recu(a, lot, k, q), s[1] + q], [0, 0]);
const complet = (a) => { const [x, n] = avance(a, 1); return n > 0 && x === n; };

/* ---------- Textes de la vue artiste ---------- */
const TX = {
  fr: {
    intro: 'Touche une couleur, elle est réservée pour toi.', transp: 'Transparentes', transpT: 'Pour les fondus, les ombres et les lumières. Papeterie Discount n’a que le noir et le vernis mat. Les autres teintes viennent d’Eskiss.', pris1: (n) => `${n} : il n’y en a plus assez, quelqu’un vient d’en prendre.`, refus: 'Ce changement n’a pas été accepté.', jesuis: 'Je suis', cible: 'Couleur de ma maquette', effacer: 'Effacer', lang: 'English',
    cat: { M: 'Molotow Premium', N: 'MTN 94 (secours)', P: 'Nos pots', S: 'Seigneurie', C: 'Buses' }, cherche: 'Numéro ou nom de couleur',
    avis: { M: "À prendre en premier. Le nombre affiché est ce qu'il te reste à prendre au magasin.", N: 'Seulement si aucune Molotow ne va. Achat chez Eskiss, qui doit confirmer son stock.', P: "Pots de façade déjà à l'atelier : ils partent avant tout achat.", S: 'Peinture de façade teintée sur commande, par référence CH2. Choisis la couleur, puis le type et la taille du pot.', C: 'Les buses ne comptent pas dans tes bombes.' },
    fam: { '': 'Toutes', jaune: 'Jaunes', orange: 'Orange', rouge: 'Rouges', rose: 'Roses', violet: 'Violets', bleu: 'Bleus', turq: 'Turquoises', vert: 'Verts', brun: 'Bruns', beige: 'Beiges et peaux', gris: 'Blancs, gris, noirs', effet: 'Fluo et métal' },
    dispo: (n) => `${n} dispo`, peu: (n) => `Plus que ${n}`, zero: 'Épuisé', surcom: 'Sur commande', confirmer: 'À confirmer', reste: (l) => `Reste ${l} L`, pris: 'Déjà réservé', suite: (n) => `Voir la suite (${n})`, rien: 'Aucune couleur trouvée. Essaie un autre numéro ou enlève les filtres.', approx: 'couleur approchée',
    ecart: ['Presque la même', 'Très proche', 'Proche', 'Différente'],
    liste: 'Ma liste', bombes: 'bombes', restant: (n) => (n > 0 ? `Encore ${n} possibles` : 'Tu es au maximum'), vide: 'Rien pour le moment. Touche une couleur pour commencer.', note: 'Un mot pour la régie', fini: "J'ai fini mes choix", rouvrir: 'Changer ma liste', fermer: 'Retour au nuancier', voir: 'Voir ma liste',
    msg: { choix: 'Tout est gardé tout seul. Tu peux changer jusqu’au 13 janvier au soir.', fini: 'Ta liste est chez Luca. Tu peux encore changer jusqu’au 13 janvier au soir.', valide: 'Ta liste est validée. Thibault récupère tout pour toi. Ce que tu ajoutes maintenant est une demande en plus, que Luca accepte ou non.', remis: 'Tu as reçu ton matériel. Ce que tu ajoutes maintenant est une demande en plus.', clos: 'Les choix sont fermés. Ce que tu ajoutes maintenant est une demande en plus, pour le prochain réassort.' },
    plus: 'Demandes en plus', attente: 'attend Luca', accepte: 'acceptée',
    etapes: [['Je choisis', "jusqu'au 13 janv."], ['Luca vérifie', '14 janvier'], ['Thibault récupère', '22 janvier'], ['Je reçois tout', '25 janvier']],
    quota: (n) => `${n} bombes maximum`, trop: 'Tu es à ton maximum. Demande à Luca de l’augmenter, ou enlève une couleur.', plusrien: 'Il n’y en a plus de disponible.', okfini: 'Liste envoyée à Luca.', rouvert: 'Liste rouverte : pense à la finir de nouveau.',
    proches: 'Molotow les plus proches en stock', prendre: 'Prendre', garderN: 'Garder la MTN 94', fermerD: 'Fermer', epuise: 'Cette couleur est épuisée.', expN: 'Avant d’aller chez Eskiss, regarde si une de ces Molotow te va.', type: 'Type de peinture', taille: 'Taille du pot', ajouter: 'Ajouter à ma liste', deja: "Déjà à l'atelier, à utiliser en premier", ecran: "Couleur d'écran : à vérifier sur le nuancier papier.", ajoute: 'Ajouté à ta liste.',
  },
  en: {
    intro: 'Tap a colour and it is reserved for you.', transp: 'Transparent cans', transpT: 'For fades, shadows and highlights. Papeterie Discount only has the black and the matt varnish. The other shades come from Eskiss.', pris1: (n) => `${n}: not enough left, someone just took some.`, refus: 'This change was not accepted.', jesuis: 'I am', cible: 'Colour from my sketch', effacer: 'Clear', lang: 'Français',
    cat: { M: 'Molotow Premium', N: 'MTN 94 (backup)', P: 'Our paint pots', S: 'Seigneurie', C: 'Caps' }, cherche: 'Colour number or name',
    avis: { M: 'Use these first. The number shown is what you can still take from the shop.', N: 'Only if no Molotow works. Bought at Eskiss, who must confirm their stock.', P: 'Façade paint we already have: used before we buy any.', S: 'Façade paint, tinted to order. Pick the colour, then the type and pot size.', C: 'Caps do not count as spray cans.' },
    fam: { '': 'All', jaune: 'Yellows', orange: 'Oranges', rouge: 'Reds', rose: 'Pinks', violet: 'Purples', bleu: 'Blues', turq: 'Turquoises', vert: 'Greens', brun: 'Browns', beige: 'Beiges and skins', gris: 'White, grey, black', effet: 'Neon and metal' },
    dispo: (n) => `${n} left`, peu: (n) => `Only ${n} left`, zero: 'Sold out', surcom: 'Made to order', confirmer: 'To be confirmed', reste: (l) => `${l} L left`, pris: 'Already reserved', suite: (n) => `Show more (${n})`, rien: 'No colour found. Try another number or clear the filters.', approx: 'approximate colour',
    ecart: ['Almost identical', 'Very close', 'Close', 'Different'],
    liste: 'My list', bombes: 'cans', restant: (n) => (n > 0 ? `${n} more possible` : 'You are at your maximum'), vide: 'Nothing yet. Tap a colour to start.', note: 'A note for the crew', fini: 'I am done choosing', rouvrir: 'Change my list', fermer: 'Back to the colours', voir: 'See my list',
    msg: { choix: 'Everything saves by itself. You can change it until 13 January, end of day.', fini: 'Luca has your list. You can still change it until 13 January, end of day.', valide: 'Your list is approved. Thibault collects everything for you. Anything you add now is an extra request that Luca accepts or not.', remis: 'You have your material. Anything you add now is an extra request.', clos: 'Choices are closed. Anything you add now is an extra request for the next restock.' },
    plus: 'Extra requests', attente: 'waiting for Luca', accepte: 'accepted',
    etapes: [['I choose', 'until 13 Jan'], ['Luca checks', '14 January'], ['Thibault collects', '22 January'], ['I get everything', '25 January']],
    quota: (n) => `${n} cans maximum`, trop: 'You are at your maximum. Ask Luca to raise it, or remove a colour.', plusrien: 'None left.', okfini: 'List sent to Luca.', rouvert: 'List reopened: remember to finish it again.',
    proches: 'Closest Molotow in stock', prendre: 'Take', garderN: 'Keep the MTN 94', fermerD: 'Close', epuise: 'This colour is sold out.', expN: 'Before we go to Eskiss, check whether one of these Molotow works.', type: 'Paint type', taille: 'Pot size', ajouter: 'Add to my list', deja: 'Already in our workshop, use first', ecran: 'Screen colour: check it on the printed chart.', ajoute: 'Added to your list.',
  },
};
const t = () => TX[S.lang] || TX.fr;

/* ---------- Petits outils ---------- */
let minuteur, avant = null;
const toast = (m, annule) => { const e = $('toast'); ($('dlg').open ? $('dlg') : document.body).append(e); e.innerHTML = `<span>${esc(m)}</span>${annule ? '<button data-a="annule">Annuler</button>' : ''}`; e.hidden = false; clearTimeout(minuteur); minuteur = setTimeout(() => { e.hidden = true; }, annule ? 7000 : 3200); };
const photo = () => { avant = { docs: JSON.parse(JSON.stringify(etatDocs())) }; };
const palette = (a) => { const L = [...Object.entries(a.l), ...Object.entries(a.plus).map(([k, p]) => [k, p.q])].filter(([k]) => estBombe(k)); return `<div class="pal" aria-hidden="true">${L.map(([k, q]) => `<i style="background:#${item(k).h};width:${Math.min(100, (100 * q) / Math.max(1, a.quota))}%"></i>`).join('')}</div>`; };
const pas = (k, q, id = '') => `<div class="pas"><button data-a="moins" data-k="${esc(k)}" aria-label="Enlever 1 ${esc(item(k).n)}">−</button><b>${q}</b><button data-a="plus" data-k="${esc(k)}" aria-label="Ajouter 1 ${esc(item(k).n)}">+</button></div>`;
const goutte = (o) => `#d${[...o.k].reduce((s, c) => s + c.charCodeAt(0), 0) % 3}`;

/* ---------- Changer une quantité : le seul endroit qui touche aux listes ---------- */
const change = (k, d) => {
  const a = moi(), L = t(), q = qte(a, k);
  if (d > 0) {
    if (dispo(k) < d) { toast(L.plusrien); return false; }
    if (estBombe(k) && nbBombes(a) + d > a.quota) { toast(L.trop); return false; }
  }
  const n = Math.max(0, q + d);
  if (libre(a)) {
    if (n) a.l[k] = n; else delete a.l[k];
    if (a.st === 'fini') { a.st = 'choix'; toast(L.rouvert); }
  } else if (n) a.plus[k] = { q: n, ok: false }; else delete a.plus[k];
  garde(); majTuile(k); vueListe(); return true;
};

/* ---------- Vue artiste ---------- */
const tuileInner = (o) => {
  const L = t(), a = moi(), ks = o.c === 'S' ? [...Object.keys(a.l), ...Object.keys(a.plus)].filter((k) => k.startsWith(o.k + ':')) : [o.k];
  const q = o.c === 'S' ? ks.reduce((s, k) => s + (a.l[k] || 0) + (a.plus[k]?.q || 0), 0) : qte(a, o.k), n = o.c === 'S' ? 99 : dispo(o.k);
  const vide = n <= 0 && !q;
  const etat = o.c === 'S' ? L.surcom : o.c === 'N' ? L.confirmer : o.c === 'P' ? (n > 0 || q ? L.reste(nf(o.reste)) : L.pris) : n <= 0 ? L.zero : n <= 5 ? L.peu(n) : L.dispo(n);
  const cible = U.cible ? `<span class="dispo">${esc(motEcart(o._e))}</span>` : '';
  return { q, vide, html: `<button class="sw" data-a="tuile" data-k="${esc(o.k)}" aria-label="${esc(`${o.n} ${o.nom}, ${etat}`)}"><svg aria-hidden="true"><use href="${goutte(o)}"/></svg></button>${q ? `<span class="qb" aria-hidden="true">${q}</span>` : ''}<div class="lb"><span class="n">${esc(o.n)}</span>${o.nom ? `<span class="nom">${esc(o.nom)}</span>` : ''}${cible}<span class="dispo${n <= 5 && n > 0 && 'MC'.includes(o.c) ? ' peu' : ''}">${esc(etat)}${o.x && !o.v ? `, ${L.approx}` : ''}</span></div>${q && o.c !== 'S' ? pas(o.k, q) : ''}` };
};
const motEcart = (e) => t().ecart[e < 3 ? 0 : e < 7 ? 1 : e < 13 ? 2 : 3];
const filtre = () => {
  const q = plat(U.q.trim()).replace(/^#/, '');
  let L = PAR[U.cat].filter((o) => !o.v && (!U.fam || o.f === U.fam) && (!q || o.s.includes(q)));
  if (U.cible) { const c = lab(U.cible.slice(1)); L.forEach((o) => { o._e = ecart(c, o.lab); }); L = [...L].sort((a, b) => a._e - b._e); }
  return L;
};
const tuile = (o) => { const x = tuileInner(o); return `<article class="t${o.v ? ' voile' : ''}${x.q ? ' pris' : ''}${x.vide ? ' vide' : ''}" data-t="${esc(o.k)}" style="--c:#${o.h}">${x.html}</article>`; };
const vueTransp = () => {
  const L = t(), q = plat(U.q.trim()), T = [...PAR.M, ...PAR.N].filter((o) => o.v && (!q || o.s.includes(q))), e = $('transp');
  e.hidden = !'MN'.includes(U.cat) || !!U.fam || !!U.cible || !T.length; if (e.hidden) { e.innerHTML = ''; return; }
  const x = e.querySelector('.rail')?.scrollLeft || 0;
  e.innerHTML = `<div class="tt"><h2>${esc(L.transp)}</h2><p>${esc(L.transpT)}</p></div><div class="rail">${T.map(tuile).join('')}</div>`; e.querySelector('.rail').scrollLeft = x;
};
const vueMur = () => {
  const L = t(), F = filtre(), vis = F.slice(0, U.n); vueTransp();
  $('mur').innerHTML = vis.length ? vis.map(tuile).join('') : $('transp').hidden ? `<p style="grid-column:1/-1">${esc(L.rien)}</p>` : '';
  $('suite').hidden = F.length <= U.n; $('suite').textContent = L.suite(F.length - U.n);
};
const majTuile = (k) => {
  const o = item(k), e = [...document.querySelectorAll('#mur .t, #transp .t')].find((x) => x.dataset.t === o.k); if (!e) return;
  const f = document.activeElement, a = e.contains(f) ? f.dataset.a : '', x = tuileInner(o);
  e.innerHTML = x.html; e.className = `t${o.v ? ' voile' : ''}${x.q ? ' pris' : ''}${x.vide ? ' vide' : ''}`;
  if (a) (e.querySelector(`[data-a="${a}"]`) || e.querySelector('.sw')).focus();
};
const vueFiltres = () => {
  const L = t(), pres = new Set(PAR[U.cat].filter((o) => !o.v).map((o) => o.f));
  $('onglets').innerHTML = ['M', 'N', 'P', 'S', 'C'].map((c) => `<button role="tab" id="o-${c}" aria-selected="${U.cat === c}" data-a="cat" data-v="${c}">${esc(L.cat[c])}</button>`).join('');
  $('fam').innerHTML = U.cat === 'C' ? '' : ['', ...FAM.map((f) => f[0]).filter((f) => pres.has(f))].map((f) => `<button aria-pressed="${U.fam === f}" data-a="fam" data-v="${f}">${f ? `<i style="background:${FAM.find((x) => x[0] === f)[1]}"></i>` : ''}${esc(L.fam[f])}</button>`).join('');
  $('avis').textContent = L.avis[U.cat]; $('cherche').placeholder = L.cherche; $('cherche').setAttribute('aria-label', L.cherche); $('b-cible').hidden = !U.cible;
};
const bombe = (a) => {
  let y = 226; const H = 158, B = [...Object.entries(a.l), ...Object.entries(a.plus).map(([k, p]) => [k, p.q])].filter(([k]) => estBombe(k));
  const R = B.map(([k, q]) => { const h = (H * q) / Math.max(1, a.quota, nbBombes(a)); y -= h; return `<rect x="12" y="${y.toFixed(2)}" width="86" height="${(h + 0.4).toFixed(2)}" fill="#${item(k).h}"/>`; }).join('');
  return `<svg viewBox="0 0 110 236" role="img" aria-label="${nbBombes(a)} / ${a.quota}"><defs><clipPath id="corps"><rect x="12" y="68" width="86" height="158" rx="7"/></clipPath></defs><rect x="42" y="4" width="26" height="24" rx="4" fill="#f6f4ef"/><circle cx="55" cy="15" r="4" fill="#232427"/><path d="M36 28h38l4 14H32z" fill="#8d9097"/><path d="M32 42h46c10 5 20 14 20 28H12c0-14 10-23 20-28z" fill="#c3c6cc"/><rect x="12" y="68" width="86" height="158" rx="7" fill="#1b1c1e"/><g clip-path="url(#corps)">${R}<rect x="22" y="68" width="9" height="158" fill="#fff" opacity=".22"/><rect x="84" y="68" width="14" height="158" fill="#000" opacity=".22"/></g><rect x="9" y="224" width="92" height="8" rx="4" fill="#8d9097"/></svg>`;
};
const vueListe = () => {
  const L = t(), a = moi(), n = nbBombes(a), ed = libre(a), box = $('liste'), y = box.scrollTop;
  const lig = (k, q, ex2) => { const o = item(k); return `<div class="lg"><i class="pt" style="background:#${o.h}"></i><span><b>${esc(o.n)}</b><small>${esc(ex2 || detail(k))}</small></span>${ed || ex2 ? pas(k, q) : `<b>${q}</b>`}</div>`; };
  const G = {}; Object.entries(a.l).forEach(([k, q]) => { (G[MAG[k[0]]] ||= []).push([k, q]); });
  const P = Object.entries(a.plus), m = !ed && clos() && a.st !== 'valide' && a.st !== 'remis' ? L.msg.clos : L.msg[a.st];
  const note = $('note'), foc = note && document.activeElement === note ? note.selectionStart : -1;
  box.innerHTML = `<button class="btn ferme" data-a="fermeliste" style="margin:0 0 14px">${esc(L.fermer)}</button><div class="compte">${bombe(a)}<div><h2 style="font-size:22px">${esc(L.liste)}</h2><div class="big">${n}<small> / ${a.quota}</small></div><p>${esc(L.bombes)}</p><p class="petit">${esc(L.restant(a.quota - n))}</p></div></div>
  <p class="petit" style="margin-top:12px">${esc(m)}</p>
  ${ed ? (a.st === 'choix' ? `<button class="btn go" data-a="fini" ${Object.keys(a.l).length ? '' : 'disabled'}>${esc(L.fini)}</button>` : `<button class="btn" data-a="rouvrir">${esc(L.rouvrir)}</button>`) : ''}
  ${P.length ? `<h3>${esc(L.plus)}</h3>${P.map(([k, p]) => lig(k, p.q, `${detail(k)}, ${p.ok ? L.accepte : L.attente}`)).join('')}` : ''}
  ${Object.keys(G).length ? Object.entries(G).map(([g, l]) => `<h3>${esc(g)}</h3>${l.map(([k, q]) => lig(k, q)).join('')}`).join('') : `<p style="margin-top:16px">${esc(L.vide)}</p>`}
  <label class="petit" for="note" style="display:block;margin-top:16px">${esc(L.note)}</label><textarea id="note" class="champ" maxlength="400">${esc(a.note)}</textarea>`;
  box.scrollTop = y; if (foc >= 0) { $('note').focus(); $('note').setSelectionRange(foc, foc); }
  $('barre').innerHTML = `<span class="big">${n} / ${a.quota}</span>${palette(a)}<span>${esc(L.voir)}</span>`;
};
const vueArtiste = () => {
  if (!S.a.length) { S.vue = 'regie'; $('p-artiste').hidden = true; $('p-regie').hidden = false; return vueRegie(); }
  const L = t(), a = moi(), m = mur(a.mur);
  document.documentElement.lang = S.lang; document.querySelectorAll('[data-i]').forEach((e) => { e.textContent = L[e.dataset.i]; });
  const reg = role === 'regie'; $('moi').hidden = !reg; $('monnom').hidden = reg; $('monnom').textContent = a.nom;
  $('moi').innerHTML = S.a.map((x) => `<option value="${esc(x.id)}"${x.id === a.id ? ' selected' : ''}>${esc(x.nom)}</option>`).join('');
  $('monmur').textContent = `${m[1]}${m[2] ? `, ${m[2]} m²` : ''}`; $('monquota').textContent = L.quota(a.quota); $('b-lang').textContent = L.lang;
  const e = a.st === 'remis' || complet(a) ? 3 : a.st === 'valide' ? 2 : clos() ? 1 : 0;
  $('etapes').innerHTML = L.etapes.map(([x, d], i) => `<li${i === e ? ' class="ici" aria-current="step"' : ''}><b>${esc(x)}</b>${esc(d)}</li>`).join('');
  vueFiltres(); vueMur(); vueListe();
};

/* ---------- Fenêtre : couleurs proches et pots ---------- */
const proches = (o, n = 3) => PAR.M.filter((x) => x.k !== o.k && !x.x && !x.v && dispo(x.k) > 0).map((x) => [x, ecart(o.lab, x.lab)]).sort((a, b) => a[1] - b[1]).slice(0, n);
const ouvre = (o) => {
  const L = t(), d = $('dlg'); document.body.append($('toast'));
  const choix = (x, txt) => `<div class="opt"><i style="background:#${x.h}"></i><span><b>${esc(x.n)}</b> ${esc(x.nom)}<small>${esc(txt)}</small></span><button class="btn go" data-a="prendre" data-k="${esc(x.k)}">${esc(L.prendre)}</button></div>`;
  let c = '';
  if (o.c === 'S') {
    const pots = PAR.P.filter((p) => dispo(p.k) > 0).map((p) => [p, ecart(o.lab, p.lab)]).filter((p) => p[1] < 7).sort((a, b) => a[1] - b[1]).slice(0, 2);
    const rad = (nom, L2, def) => `<fieldset class="radios"><legend>${esc(nom === 'ty' ? L.type : L.taille)}</legend>${L2.map(([v, x]) => `<label><input type="radio" name="${nom}" value="${v}"${v === def ? ' checked' : ''}><span>${x}</span></label>`).join('')}</fieldset>`;
    c = `${pots.length ? `<p><b>${esc(L.deja)}</b></p>${pots.map(([p, e]) => choix(p, `${motEcart(e)}, ${p.type}, ${L.reste(nf(p.reste))}`)).join('')}` : ''}${rad('ty', [['PANCRYTEX', 'Pancrytex'], ['PANTEX 900', 'Pantex 900']], 'PANCRYTEX')}${rad('ta', [['2.5', '2,5 L'], ['5', '5 L'], ['15', '15 L']], '2.5')}<button class="btn go" data-a="ajoutpot" data-k="${esc(o.k)}">${esc(L.ajouter)}</button>`;
  } else {
    c = `<p>${esc(o.c === 'N' ? L.expN : L.epuise)}</p><p><b>${esc(L.proches)}</b></p>${proches(o).map(([x, e]) => choix(x, `${motEcart(e)}, ${L.dispo(dispo(x.k))}`)).join('')}${o.c === 'N' ? `<button class="btn" data-a="prendre" data-k="${esc(o.k)}">${esc(L.garderN)}</button>` : ''}`;
  }
  d.innerHTML = `<div class="dt" style="color:#${o.h}"><svg aria-hidden="true"><use href="${goutte(o)}"/></svg></div><div class="dc"><h2>${esc(`${o.n} ${o.nom}`.trim())}</h2>${c}<p class="petit">${esc(L.ecran)}</p><button class="btn" data-a="fermed">${esc(L.fermerD)}</button></div>`;
  if (!d.open) d.showModal();
};

/* ---------- Vue régie ---------- */
const STA = { choix: 'En cours', fini: 'À vérifier', valide: 'Validée', remis: 'Remise' };
const euro = (n) => `${Math.round(n).toLocaleString('fr-FR')} €`;
const cout = () => { const m = total('M'), dans = Math.min(m, S.plafond); return (dans * (S.prix.base || 0) + (m - dans) * (S.prix.apres || 0)) * 1.085 + total('N') * (S.prix.eskiss || 0); };
const vueCle = () => {
  const m = total('M'), max = S.a.reduce((s, a) => s + a.quota, 0), reste = S.a.filter((a) => a.st === 'choix'), faits = S.a.length - reste.length, bas = PAR.M.filter((o) => dispo(o.k) <= 5).sort((a, b) => dispo(a.k) - dispo(b.k)), dep = m - S.plafond, u = Math.max(S.plafond, m) / 40;
  $('cle').innerHTML = `<div><div class="big">${m}<span style="font-size:.45em"> / ${S.plafond}</span></div><b>bombes Molotow réservées sur le plafond</b><div class="cans" aria-hidden="true">${Array.from({ length: 40 }, (_, i) => `<i class="${(i + 0.5) * u < m ? ((i + 0.5) * u > S.plafond ? 'trop' : 'on') : ''}"></i>`).join('')}</div><p class="petit">${dep > 0 ? `<b>${dep} bombes au-dessus du plafond</b>, au prix fort.` : `Encore ${-dep} au prix partenaire.`} Si chaque artiste va à son maximum : ${max} bombes.</p></div>
  <div><div class="big">${euro(cout())}</div><p>coût estimé TTC des bombes</p><p class="petit">Prix 2026 : ${(S.prix.base || 0).toFixed(2).replace('.', ',')} € HT, puis ${(S.prix.apres || 0).toFixed(2).replace('.', ',')} € après le plafond. Eskiss : ${(S.prix.eskiss || 0).toFixed(2).replace('.', ',')} € TTC.</p></div>
  <div><div class="big">${faits} / ${S.a.length}</div><p>listes finies par les artistes</p>${reste.length ? `<p class="petit">On attend ${reste.slice(0, 5).map((a) => esc(a.nom)).join(', ')}${reste.length > 5 ? ` et ${reste.length - 5} autres` : ''}.</p>` : ''}</div>
  <div><div class="big">${bas.length}</div><p>couleurs presque épuisées</p><div class="bas">${bas.slice(0, 12).map((o) => `<span><i class="pt" style="background:#${o.h}"></i>${esc(o.n)}</span>`).join('')}</div></div>`;
};
const rArtistes = () => `<div class="rang"><input id="nouveau" class="champ" maxlength="60" placeholder="Nom d'artiste" aria-label="Nom du nouvel artiste" autocomplete="off"><button class="btn" data-a="ajoute">Ajouter un artiste</button></div><div class="ra">${S.a.map((a) => {
  const m = mur(a.mur), n = nbBombes(a), P = Object.entries(a.plus), att = P.filter(([, p]) => !p.ok).length, L = Object.entries(a.l);
  return `<details data-id="${a.id}"${U.ouvert.has(a.id) ? ' open' : ''}><summary><span><strong>${esc(a.nom)}</strong><span class="petit">${esc(m[1])}</span></span>${palette(a)}<span class="nb">${n} / ${a.quota}</span><span class="st ${att ? 'dem' : a.st}">${att ? `+${att} demande${att > 1 ? 's' : ''}` : a.st === 'valide' && complet(a) ? 'Récupérée' : STA[a.st]}</span></summary><div class="det">
  <div class="rg inv"><span>Code : <b>${esc(a.code)}</b></span><button class="btn" data-a="invite" data-id="${a.id}">Copier son lien</button><button class="btn" data-a="code" data-id="${a.id}">Changer le code</button><button class="btn" data-a="retire" data-id="${a.id}">${U.retire === a.id ? 'Oui, retirer' : 'Retirer'}</button></div>
  <div class="rg"><label>Mur<select class="champ" id="mur-${a.id}" data-c="mur" data-id="${a.id}"><option value="">Mur à choisir</option>${MURS.map((x) => `<option value="${x[0]}"${x[0] === a.mur ? ' selected' : ''}>${esc(x[1])}${x[2] ? ` (${x[2]} m²)` : ''}</option>`).join('')}</select></label><label>Maximum de bombes<span class="pas"><button data-a="quota" data-id="${a.id}" data-v="-5" aria-label="Baisser le maximum de 5">−</button><b>${a.quota}</b><button data-a="quota" data-id="${a.id}" data-v="5" aria-label="Augmenter le maximum de 5">+</button></span></label>
  ${a.st === 'fini' || (a.st === 'choix' && L.length) ? `<button class="btn go" data-a="valide" data-id="${a.id}">Valider la liste</button>` : ''}${a.st === 'fini' || a.st === 'valide' ? `<button class="btn" data-a="rendre" data-id="${a.id}">Rendre à l'artiste</button>` : ''}${a.st === 'valide' ? `<button class="btn" data-a="remis" data-id="${a.id}">Remis à l'artiste</button>` : ''}</div>
  ${P.map(([k, p]) => { const o = item(k); return `<div class="plus"><i class="pt" style="background:#${o.h}"></i><span><b>+${p.q} × ${esc(o.n)}</b> ${esc(detail(k))}${p.ok ? ', acceptée pour le réassort' : ', demande en plus'}</span>${p.ok ? '' : `<button class="btn go" data-a="okplus" data-id="${a.id}" data-k="${esc(k)}">Accepter</button><button class="btn" data-a="nonplus" data-id="${a.id}" data-k="${esc(k)}">Refuser</button>`}</div>`; }).join('')}
  ${a.note ? `<p class="avis" style="margin:0;background:var(--clair)">« ${esc(a.note)} »</p>` : ''}
  ${L.length ? `${a.st === 'valide' ? `<p class="petit">${avance(a, 1).join(' sur ')} articles récupérés. Le détail se coche dans la vue Retrait.</p>` : ''}<div class="puces">${L.map(([k, q]) => { const o = item(k); return `<div class="lg"><i class="pt" style="background:#${o.h}"></i><span><b>${q} × ${esc(o.n)}</b><small>${esc(detail(k))}</small></span><span class="petit">${a.st === 'valide' ? `${recu(a, 1, k, q)} / ${q}` : ''}</span></div>`; }).join('')}</div>` : '<p class="petit">Liste vide pour le moment.</p>'}</div></details>`;
}).join('')}</div>`;
const lignesBon = () => {
  const R = [];
  S.a.forEach((a) => {
    lignes(a, U.lot).forEach(([k, q]) => R.push([a.nom, k, q]));
  });
  return R.filter((r) => MAG[r[1][0]] === U.mag);
};
const totaux = (R) => { const m = new Map(); R.forEach(([, k, q]) => m.set(k, (m.get(k) || 0) + q)); return [...m].map(([k, q]) => ['', k, q]).sort((a, b) => a[1].localeCompare(b[1], 'fr', { numeric: true })); };
const refBon = (k) => item(k).ref;
const texteBon = () => {
  const R = lignesBon(), q = R.reduce((s, r) => s + r[2], 0); let o = `ARTMADA #3 : ${U.lot === 1 ? 'commande du 14 janvier' : 'réassort'}, ${U.mag}\nTotal : ${q} article${q > 1 ? 's' : ''}, à préparer par artiste\n`, der = '';
  R.forEach(([n, k, x]) => { if (n !== der) { o += `\n${n.toUpperCase()}\n`; der = n; } o += `${x} x ${refBon(k)} | ${item(k).n} | ${detail(k)}\n`; });
  return o;
};
const rBons = () => {
  const R = lignesBon(), q = R.reduce((s, r) => s + r[2], 0), pas2 = S.a.filter((a) => (a.st === 'choix' || a.st === 'fini') && Object.keys(a.l).length), V = U.par === 'artiste' ? R : totaux(R); let der = '';
  return `<div class="rang"><select class="champ" id="r-lot" data-c="lot" aria-label="Commande"><option value="1"${U.lot === 1 ? ' selected' : ''}>Grande commande du 14 janvier</option><option value="2"${U.lot === 2 ? ' selected' : ''}>Réassort (28 janvier et 1er février)</option></select><select class="champ" id="r-mag" data-c="mag" aria-label="Magasin">${['Papeterie Discount', 'Eskiss', 'Seigneurie', 'Notre réserve'].map((m) => `<option${m === U.mag ? ' selected' : ''}>${m}</option>`).join('')}</select><select class="champ" id="r-par" data-c="par" aria-label="Présentation"><option value="artiste"${U.par === 'artiste' ? ' selected' : ''}>Trié par artiste</option><option value="total"${U.par === 'total' ? ' selected' : ''}>Total par couleur</option></select></div>
  <div class="rang"><button class="btn go" data-a="copie" ${R.length ? '' : 'disabled'}>Copier le bon</button><button class="btn" id="b-csv" data-a="csv" ${R.length ? '' : 'disabled'}>Télécharger pour Excel</button><p class="petit">${U.lot === 1 && pas2.length ? `Pas encore dans le bon, car pas validés : ${pas2.map((a) => esc(a.nom)).join(', ')}.` : ''}</p></div>
  ${V.length ? `<div class="scroll"><table><thead><tr><th>Référence</th><th>Couleur</th><th class="cache">Détail</th><th class="d">Quantité</th></tr></thead><tbody>${V.map(([n, k, x]) => { const o = item(k), g = n && n !== der ? `<tr class="gr"><td colspan="4">${esc(n)}</td></tr>` : ''; der = n; return `${g}<tr><td>${esc(refBon(k))}</td><td><i class="pt" style="background:#${o.h}"></i><b>${esc(o.n)}</b></td><td class="cache">${esc(detail(k))}</td><td class="d">${x}</td></tr>`; }).join('')}<tr class="gr"><td colspan="3">Total</td><td class="d">${q}</td></tr></tbody></table></div>` : `<p>Rien à commander ici pour le moment. ${U.lot === 1 ? 'Valide une liste dans l’onglet Artistes.' : 'Accepte une demande en plus dans l’onglet Artistes.'}</p>`}`;
};
const rStock = () => {
  const q = plat(U.rq.trim()), L = [...PAR.M, ...PAR.C].filter((o) => !q || o.s.includes(q)).sort((a, b) => dispo(a.k) - dispo(b.k));
  return `<div class="rang"><input type="search" id="rq" class="champ" placeholder="Numéro, nom ou référence" aria-label="Chercher dans le stock" value="${esc(U.rq)}"><p class="petit">Dernier stock reçu de Papeterie Discount, trié du plus vide au plus rempli.</p></div>
  <div class="scroll"><table><thead><tr><th>Couleur</th><th class="cache">Référence</th><th class="d">Magasin</th><th class="d">Conteneur</th><th class="d">Réservé</th><th class="d">Reste</th></tr></thead><tbody>${L.map((o) => { const r = dispo(o.k); return `<tr><td><i class="pt" style="background:#${o.h}"></i><b>${esc(o.n)}</b> <span class="cache">${esc(o.nom)}</span></td><td class="cache">${esc(o.ref)}</td><td class="d">${S.stock[o.ref] || 0}</td><td class="d">${S.cont[o.ref] || ''}</td><td class="d">${reserve(o.k) || ''}</td><td class="d" style="font-weight:700;color:${r < 0 ? '#ff7ac4' : r <= 5 ? 'var(--jaune)' : 'inherit'}">${r}</td></tr>`; }).join('')}</tbody></table></div>`;
};
const rReg = () => `<div class="regl">
<div><h3>Fermeture des choix</h3><p class="petit">Prévue le 13 janvier au soir. Ensuite, chaque ajout devient une demande à accepter.</p><button class="btn" data-a="clos">${clos() ? 'Rouvrir les choix' : 'Fermer maintenant'}</button></div>
<div><h3>Plafond partenaire</h3><p class="petit">À confirmer avec Papeterie Discount pour 2027.</p><input class="champ" type="number" id="r-plafond" data-c="plafond" min="0" max="3000" step="10" value="${S.plafond}" aria-label="Plafond de bombes"></div>
<div><h3>Marge de sécurité</h3><p class="petit">Le magasin vend aussi à d'autres clients. On garde ce nombre de bombes par couleur sans les proposer.</p><input class="champ" type="number" id="r-marge" data-c="marge" min="0" max="20" value="${S.marge}" aria-label="Marge par couleur"></div>
<div><h3>Conteneur en route</h3><p class="petit">${nf([...PAR.M].reduce((s, o) => s + (S.cont[o.ref] || 0), 0))} bombes annoncées. À ajouter quand le magasin confirme qu'elles sont en rayon.</p><button class="btn" data-a="ct">${S.ct ? 'Retirer le conteneur' : 'Ajouter le conteneur'}</button></div>
<div><h3>Tout vider</h3><p class="petit">Efface les listes de tous les artistes. Utile après les essais.</p><button class="btn" id="b-vider" data-a="vider">${U.retire === '*' ? 'Oui, tout effacer' : 'Vider toutes les listes'}</button></div>
</div><h3>Nouveau stock du magasin</h3><p class="petit" style="margin:6px 0 10px">Ouvre leur fichier Excel, copie tout le tableau et colle-le ici. Les réservations ne bougent pas, et la page signale les couleurs qui manquent.</p><textarea id="colle" class="champ" aria-label="Tableau du magasin"></textarea><div class="rang"><button class="btn go" data-a="colle">Mettre le stock à jour</button><p class="petit">Couleurs de nos pots : ${PAR.P.length} pots de façade proposés aux artistes. ${D.potsSansCouleur} autres n'ont pas de référence lisible et ne sont pas proposés.</p></div>`;
const vueRegie = () => {
  document.documentElement.lang = 'fr'; $('toast').lang = 'fr'; document.querySelectorAll('.ra details').forEach((e) => U.ouvert[e.open ? 'add' : 'delete'](e.dataset.id)); vueCle();
  $('rong').innerHTML = [['artistes', 'Artistes'], ['bons', 'Commandes'], ['stock', 'Stock'], ['reglages', 'Réglages']].map(([v, x]) => `<button role="tab" id="r-${v}" aria-selected="${U.rt === v}" data-a="rt" data-v="${v}">${x}</button>`).join('');
  $('rcorps').innerHTML = { artistes: rArtistes, bons: rBons, stock: rStock, reglages: rReg }[U.rt]();
};
/* ---------- Vue retrait : Thibault, au magasin, sur son téléphone ---------- */
const MAGS = ['Papeterie Discount', 'Eskiss', 'Seigneurie', 'Notre réserve'];
const manque = () => S.a.flatMap((a) => lignes(a, U.rlot).filter(([k]) => MAG[k[0]] === U.rmag).map(([k, q]) => [a.nom, k, q - recu(a, U.rlot, k, q)])).filter((x) => x[2] > 0);
const vueRetrait = () => {
  document.documentElement.lang = 'fr';
  const som = (m) => S.a.reduce((s, a) => { const [x, n] = avance(a, U.rlot, m); return [s[0] + x, s[1] + n]; }, [0, 0]);
  const B = S.a.map((a) => [a, lignes(a, U.rlot).filter(([k]) => MAG[k[0]] === U.rmag)]).filter((x) => x[1].length), M = manque(), nM = M.reduce((s, x) => s + x[2], 0);
  const att = U.rlot === 1 ? S.a.filter((a) => (a.st === 'choix' || a.st === 'fini') && Object.keys(a.l).length) : [];
  $('p-retrait').innerHTML = `<div class="rang"><select class="champ" id="t-lot" data-c="rlot" aria-label="Commande à récupérer"><option value="1"${U.rlot === 1 ? ' selected' : ''}>Grande commande, le 22 janvier</option><option value="2"${U.rlot === 2 ? ' selected' : ''}>Réassort (28 janvier et 1er février)</option></select><p class="petit">${att.length ? `Pas encore validés, donc absents d'ici : ${att.map((a) => esc(a.nom)).join(', ')}.` : ''}</p></div>
  <div class="mags">${MAGS.map((m, i) => { const [x, n] = som(m); return `<button id="t-${i}" data-a="rmag" data-v="${m}" aria-pressed="${m === U.rmag}"><b>${m}</b><span class="big">${x}<small> / ${n}</small></span><i style="width:${n ? (100 * x) / n : 0}%"></i></button>`; }).join('')}</div>
  ${B.length ? `<div class="reste${nM ? '' : ' ok'}"><b>${nM ? `Il reste ${nM} article${nM > 1 ? 's' : ''} à récupérer` : 'Tout est récupéré ici'}</b>${nM ? '<button class="btn" data-a="copiemanque">Copier ce qui manque</button>' : ''}</div>` : `<p style="margin-block:20px">Rien à récupérer ici pour le moment. Les listes arrivent quand Luca les valide.</p>`}
  ${B.map(([a, L]) => { const [x, n] = avance(a, U.rlot, U.rmag); return `<section class="sac"><div class="sh"><h2>${esc(a.nom)}</h2><span class="nb">${x} / ${n}</span><button class="btn${x < n ? ' go' : ''}" data-a="sac" data-id="${a.id}" data-v="${x < n ? 1 : 0}">${x < n ? 'Tout est là' : 'Tout décocher'}</button></div>${L.map(([k, q]) => { const o = item(k), g2 = recu(a, U.rlot, k, q), id = `data-id="${a.id}" data-k="${esc(k)}"`; return `<div class="ln${g2 === q ? ' fait' : g2 ? ' part' : ''}"><button class="coche" data-a="coche" ${id} aria-pressed="${g2 === q}"><i class="box" aria-hidden="true">${g2 === q ? '✓' : ''}</i><i class="pt" style="background:#${o.h}"></i><span><b>${q} × ${esc(o.n)}</b><small>${esc(detail(k))}</small></span></button>${q > 1 ? `<div class="pas"><button data-a="recm" ${id} aria-label="Un de moins reçu">−</button><b>${g2}</b><button data-a="recp" ${id} aria-label="Un de plus reçu">+</button></div>` : ''}</div>`; }).join('')}</section>`; }).join('')}`;
};
const INTRO = { regie: 'Luca vérifie les listes et prépare les commandes.', retrait: 'Thibault récupère au magasin et coche, artiste par artiste.' };
const vue = () => {
  if (!role || !pret) return;
  const v = role === 'regie' && ['regie', 'retrait'].includes(S.vue) ? S.vue : 'artiste'; $('vues').hidden = role !== 'regie';
  ['artiste', 'regie', 'retrait'].forEach((x) => { $('p-' + x).hidden = x !== v; $('v-' + x).setAttribute('aria-pressed', x === v); });
  ({ artiste: vueArtiste, regie: vueRegie, retrait: vueRetrait })[v](); if (INTRO[v]) $('intro').textContent = INTRO[v];
};
const retrait = () => { garde(); const e = document.activeElement, d = e?.dataset || {}; vueRetrait(); const f = [...document.querySelectorAll('#p-retrait [data-a], #p-retrait select')].find((x) => (e.id ? x.id === e.id : x.dataset.a === d.a && x.dataset.id === d.id && x.dataset.k === d.k)); f?.focus({ preventScroll: true }); };
const pose = (a, k, n) => { const c = `${U.rlot}|${k}`, q = Object.fromEntries(lignes(a, U.rlot))[k] || 0, v = Math.min(q, Math.max(0, n)); if (v) a.rec[c] = v; else delete a.rec[c]; };
const regie = (msg) => { garde(); const f = document.activeElement?.id; vueRegie(); if (f) $(f)?.focus(); if (msg) toast(msg, true); };

/* ---------- Actions ---------- */
const art = (e) => S.a.find((a) => a.id === e.dataset.id);
const ACT = {
  vue: (e) => { if (role !== 'regie') return; S.vue = e.dataset.v; garde(); vue(); scrollTo(0, 0); },
  vider: () => { if (U.retire !== '*') { U.retire = '*'; vueRegie(); $('b-vider')?.focus(); return; } U.retire = ''; photo(); S.a.forEach((a) => Object.assign(a, { l: {}, plus: {}, rec: {}, st: 'choix', note: '' })); S.clos = null; garde(); vue(); toast('Toutes les listes sont vides.', true); },
  annule: () => { if (!avant) return; const D2 = etatDocs(), t2 = {}; (avant.diff || []).forEach(([p, c, v]) => { (t2[p] ||= { ...D2[p] })[c] = v; }); avant = null; Object.entries(t2).forEach(([p, d]) => pose1(p, JSON.parse(JSON.stringify(d)))); garde(); vue(); $('toast').hidden = true; },
  sortir: () => { envoieTout(); dehors(''); },
  ajoute: async () => { const n = $('nouveau').value.trim(); if (!n) return $('nouveau').focus(); try { const x = await appel('/equipe', { geste: 'ajouter', valeur: n }); U.ouvert.add(x.id); $('nouveau').value = ''; document.activeElement.blur(); marque = ''; await sonde(); toast(`${n} est dans la liste.`); } catch (e) { toast(e.erreur === 'existe' ? 'Cet artiste est déjà dans la liste.' : 'Pas ajouté. Vérifie le nom et ta connexion.'); } },
  retire: async (e) => { const a = art(e); if (U.retire !== a.id) { U.retire = a.id; vueRegie(); return; } U.retire = ''; try { await appel('/equipe', { geste: 'retirer', valeur: a.id }); marque = ''; await sonde(); toast(`${a.nom} est retiré.`); } catch { toast('Pas retiré. Vérifie ta connexion.'); } },
  code: async (e) => { const a = art(e); try { await appel('/equipe', { geste: 'code', valeur: a.id }); marque = ''; await sonde(); toast(`Nouveau code pour ${a.nom}. L'ancien ne marche plus.`); } catch { toast('Pas changé. Vérifie ta connexion.'); } },
  invite: async (e) => { const a = art(e), u = location.origin + location.pathname; try { await navigator.clipboard.writeText(`ARTMADA #3 : choisis tes couleurs ici / choose your colours here\n${u}#${a.code}\n\nCode : ${a.code}`); toast(`Lien de ${a.nom} copié. Colle-le sur WhatsApp ou dans un mail.`); } catch { toast('La copie est bloquée ici. Recopie le code à la main.'); } },
  lang: () => { S.lang = S.lang === 'fr' ? 'en' : 'fr'; garde(); vueArtiste(); temoin(); },
  cat: (e) => { U.cat = e.dataset.v; U.fam = ''; U.n = 160; vueFiltres(); vueMur(); $('o-' + U.cat).focus(); },
  fam: (e) => { U.fam = e.dataset.v; U.n = 160; const x = $('fam').scrollLeft; vueFiltres(); $('fam').scrollLeft = x; vueMur(); [...$('fam').children].find((b) => b.dataset.v === U.fam)?.focus({ preventScroll: true }); },
  cibleoff: () => { U.cible = ''; vueFiltres(); vueMur(); $('cible').focus(); },
  suite: () => { U.n += 240; vueMur(); },
  tuile: (e) => { const o = IT.get(e.dataset.k), a = moi(); if (o.c === 'S') return ouvre(o); if (qte(a, o.k)) return change(o.k, 1); if (!o.v && (o.c === 'N' || (o.c === 'M' && dispo(o.k) <= 0))) return ouvre(o); return change(o.k, 1); },
  plus: (e) => change(e.dataset.k, 1),
  moins: (e) => change(e.dataset.k, -1),
  prendre: (e) => { if (change(e.dataset.k, 1)) { $('dlg').close(); toast(t().ajoute); } },
  ajoutpot: (e) => { const v = (n) => document.querySelector(`#dlg input[name=${n}]:checked`).value; if (change(`${e.dataset.k}:${v('ty')}:${v('ta')}`, 1)) { $('dlg').close(); toast(t().ajoute); } },
  fermed: () => $('dlg').close(),
  fini: () => { moi().st = 'fini'; garde(); vueListe(); toast(t().okfini); },
  rouvrir: () => { moi().st = 'choix'; garde(); vueListe(); },
  ouvre: () => { $('liste').classList.add('ouvre'); document.body.style.overflow = 'hidden'; $('liste').querySelector('.ferme').focus(); },
  fermeliste: () => { $('liste').classList.remove('ouvre'); document.body.style.overflow = ''; $('barre').focus(); },
  rt: (e) => { U.rt = e.dataset.v; vueRegie(); $('r-' + U.rt).focus(); },
  quota: (e) => { const a = art(e), v = a.quota + +e.dataset.v; if (v < Math.max(5, nbBombes(a)) && +e.dataset.v < 0) return toast('Impossible : la liste a déjà plus de bombes que ça.'); photo(); a.quota = Math.min(120, v); regie(); },
  valide: (e) => { photo(); const a = art(e); a.st = 'valide'; regie(`Liste de ${a.nom} validée.`); },
  rendre: (e) => { photo(); const a = art(e); a.st = 'choix'; regie(clos() ? 'Liste rendue, mais les choix sont fermés : rouvre-les dans Réglages.' : `${a.nom} peut de nouveau changer sa liste.`); },
  remis: (e) => { photo(); const a = art(e), [x, n] = avance(a, 1); a.st = 'remis'; regie(x < n ? `Remis à ${a.nom}. Attention : ${n - x} article${n - x > 1 ? 's' : ''} pas cochés au retrait.` : `Matériel remis à ${a.nom}.`); },
  rmag: (e) => { U.rmag = e.dataset.v; retrait(); },
  coche: (e) => { const a = art(e), k = e.dataset.k, q = Object.fromEntries(lignes(a, U.rlot))[k]; pose(a, k, recu(a, U.rlot, k, q) === q ? 0 : q); retrait(); },
  recp: (e) => { const a = art(e), k = e.dataset.k; pose(a, k, (a.rec[`${U.rlot}|${k}`] || 0) + 1); retrait(); },
  recm: (e) => { const a = art(e), k = e.dataset.k, q = Object.fromEntries(lignes(a, U.rlot))[k]; pose(a, k, recu(a, U.rlot, k, q) - 1); retrait(); },
  sac: (e) => { photo(); const a = art(e); lignes(a, U.rlot).filter(([k]) => MAG[k[0]] === U.rmag).forEach(([k, q]) => pose(a, k, +e.dataset.v ? q : 0)); retrait(); toast(+e.dataset.v ? `Tout est coché pour ${a.nom}.` : `Tout est décoché pour ${a.nom}.`, true); },
  copiemanque: async () => { let der = '', o = `ARTMADA #3 : il manque encore, ${U.rmag}\n`; manque().forEach(([n, k, q]) => { if (n !== der) { o += `\n${n.toUpperCase()}\n`; der = n; } o += `${q} x ${item(k).ref} | ${item(k).n} | ${detail(k)}\n`; }); try { await navigator.clipboard.writeText(o); toast('Liste des manquants copiée.'); } catch { toast('La copie est bloquée ici.'); } },
  okplus: (e) => { photo(); art(e).plus[e.dataset.k].ok = true; regie('Demande acceptée, elle part au prochain réassort.'); },
  nonplus: (e) => { photo(); delete art(e).plus[e.dataset.k]; regie('Demande refusée, les bombes sont de nouveau disponibles.'); },
  clos: () => { photo(); S.clos = !clos(); regie(S.clos ? 'Choix fermés.' : 'Choix rouverts.'); },
  ct: () => { photo(); S.ct = !S.ct; regie(S.ct ? 'Conteneur ajouté au stock.' : 'Conteneur retiré du stock.'); },
  colle: () => {
    const T = $('colle').value, vus = {}, cde = {}; let der = 5, dc = -1;
    T.split(/\r?\n/).forEach((l) => {
      const c = l.split(/\t|;/).map((x) => x.trim()), tete = c.findIndex((x) => /^stock/i.test(x)); if (tete >= 0 && !/^\d{9}$/.test(c[0])) { der = tete; dc = c.findIndex((x) => /^(cde|commande|conteneur)/i.test(x)); return; }
      const i = c.findIndex((x) => /^\d{9}$/.test(x)); if (i < 0) return;
      const v = c[der] !== undefined && /^-?\d+([.,]\d*)?$/.test(c[der]) ? c[der] : c.length <= 3 ? c[c.length - 1] : ''; if (/^-?\d+([.,]\d*)?$/.test(v)) vus[c[i]] = Math.max(0, parseInt(v, 10));
      if (dc >= 0) cde[c[i]] = Math.max(0, parseInt(c[dc], 10) || 0);
    });
    const con = [...PAR.M, ...PAR.C].filter((o) => vus[o.ref] !== undefined); if (!con.length) return toast('Aucune référence reconnue. Copie bien tout le tableau, avec la colonne des références.');
    photo(); S.stock = { ...S.stock }; S.cont = { ...S.cont }; con.forEach((o) => { S.stock[o.ref] = vus[o.ref]; if (dc >= 0) S.cont[o.ref] = cde[o.ref] || 0; }); if (dc >= 0) S.ct = false; const man = con.filter((o) => dispo(o.k) < 0); U.rt = 'stock'; U.rq = ''; regie(`${con.length} référence${con.length > 1 ? 's mises' : ' mise'} à jour. ${man.length ? `${man.length} couleur${man.length > 1 ? 's' : ''} en manque, en haut du tableau.` : 'Tout ce qui est réservé reste couvert.'}`);
  },
  copie: async () => { try { await navigator.clipboard.writeText(texteBon()); toast('Bon copié. Colle-le dans un mail ou sur WhatsApp.'); } catch { toast('La copie est bloquée ici. Utilise le fichier Excel.'); } },
  csv: async () => {
    const R = lignesBon(), q = (x) => `"${String(x).replace(/"/g, '""')}"`, T = '\ufeff' + [['Artiste', 'Référence', 'Numéro', 'Couleur', 'Quantité'], ...R.map(([n, k, x]) => [n, refBon(k), item(k).n, detail(k), x])].map((l) => l.map(q).join(';')).join('\r\n');
    try { const lien = document.createElement('a'); lien.download = `ARTMADA3-${U.lot === 1 ? 'commande' : 'reassort'}-${plat(U.mag).replace(/ /g, '-')}.csv`; lien.href = URL.createObjectURL(new Blob([T], { type: 'text/csv;charset=utf-8' })); document.body.append(lien); lien.click(); lien.remove(); setTimeout(() => URL.revokeObjectURL(lien.href), 5000); } catch { toast('Téléchargement non disponible ici. Utilise « Copier le bon ».'); }
  },
};
document.addEventListener('click', (ev) => { const e = ev.target.closest('[data-a]'); if (e && !e.disabled && ACT[e.dataset.a]) ACT[e.dataset.a](e); else if (ev.target === $('dlg')) $('dlg').close(); });
document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && $('liste').classList.contains('ouvre')) ACT.fermeliste(); });
$('p-regie').addEventListener('toggle', (ev) => { const id = ev.target.dataset?.id; if (id) U.ouvert[ev.target.open ? 'add' : 'delete'](id); }, true);
$('p-regie').addEventListener('change', (ev) => {
  const e = ev.target, c = e.dataset.c; if (!c) return;
  if (c === 'mur') { const a = art(e); photo(); a.mur = e.value; if (e.value) a.quota = Math.max(mur(e.value)[3], nbBombes(a)); regie(`Maximum de ${a.nom} : ${a.quota} bombes.`); }
  else if (c === 'plafond' || c === 'marge') { const v = Math.round(+e.value); S[c] = Number.isFinite(v) ? Math.min(+e.max, Math.max(0, v)) : S[c]; regie(); }
  else { U[c] = c === 'lot' ? +e.value : e.value; regie(); }
});
$('p-retrait').addEventListener('change', (ev) => { if (ev.target.dataset.c === 'rlot') { U.rlot = +ev.target.value; retrait(); } });
$('p-regie').addEventListener('input', (ev) => { if (ev.target.id === 'rq') { U.rq = ev.target.value; const p = ev.target.selectionStart; $('rcorps').innerHTML = rStock(); $('rq').focus(); $('rq').setSelectionRange(p, p); } });
$('moi').addEventListener('change', (ev) => { S.moi = ev.target.value; garde(); vueArtiste(); });
$('cherche').addEventListener('input', (ev) => { U.q = ev.target.value; U.n = 160; vueMur(); });
$('cible').addEventListener('input', (ev) => { U.cible = ev.target.value; U.n = 160; $('b-cible').hidden = false; vueMur(); });
$('liste').addEventListener('input', (ev) => { if (ev.target.id === 'note') { moi().note = ev.target.value; garde(); } });

/* ---------- Éclaboussures de l'en-tête ---------- */
let g = 7; const al = () => { g = (g * 16807) % 2147483647; return g / 2147483647; };
const tache = (x, y, r, c) => { const n = 22, P = Array.from({ length: n }, (_, i) => { const w = (i / n) * 6.283, d = r * (i % 2 ? 0.62 + al() * 0.16 : 0.85 + al() * 0.75); return [x + Math.cos(w) * d, y + Math.sin(w) * d]; }); let p = ''; P.forEach((a, i) => { const b = P[(i + 1) % n], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; p += `${i ? '' : `M${((P[n - 1][0] + a[0]) / 2).toFixed(1)} ${((P[n - 1][1] + a[1]) / 2).toFixed(1)}`}Q${a[0].toFixed(1)} ${a[1].toFixed(1)} ${m[0].toFixed(1)} ${m[1].toFixed(1)}`; }); let d = ''; for (let i = 0; i < 12; i++) { const w = al() * 6.283, e = r * (1.25 + al() * 1.1); d += `<circle cx="${(x + Math.cos(w) * e).toFixed(1)}" cy="${(y + Math.sin(w) * e).toFixed(1)}" r="${(1 + al() * r * 0.09).toFixed(1)}"/>`; } return `<g fill="${c}"><path d="${p}Z"/>${d}</g>`; };
$('splash').innerHTML = [[640, 30, 88, '#e3138b'], [500, 120, 70, '#eb782f'], [720, 130, 74, '#fcd40d'], [585, 95, 58, '#00abab'], [400, 40, 40, '#fcd40d'], [330, 130, 30, '#e3138b'], [455, 30, 24, '#029e4e'], [690, 70, 34, '#029e4e']].map((x) => tache(...x)).join('');

/* ---------- Porte : le serveur vérifie le code ---------- */
let installe = false;
const dit = (m, ko) => { $('pmsg').textContent = m; $('pmsg').className = ko ? 'ko' : ''; };
const porte = () => { const o = !!role && pret; document.body.classList.toggle('ferme-a-cle', !o); $('porte').hidden = o; $('pform').hidden = !!role; };
const dehors = (m = 'Ton code a changé. Entre le nouveau.') => { role = null; pret = false; base = {}; S.a = []; enVol.clear(); vu = 0; marque = ''; avant = null; retient({ jeton: null }); if ($('dlg').open) $('dlg').close(); ACT.fermeliste(); porte(); dit(m, !!m); $('intro').textContent = TX.fr.intro; };
const ouvrir = async (code) => {
  dit('Vérification...'); const b = $('pform').querySelector('button'); b.disabled = true;
  try {
    const x = await appel(installe ? '/installer' : '/entrer', { code }); retient({ jeton: x.jeton }); role = x.role; installe = false; $('code').value = ''; dit(''); await sonde();
  } catch (e) {
    const M = { code: 'Ce code ne marche pas. Vérifie-le et recommence. / Wrong code, try again.', attends: 'Trop d’essais. Attends 15 minutes. / Too many tries, wait 15 minutes.', court: 'Trop court : 8 lettres ou chiffres au moins.', deja: 'Le code de l’équipe existe déjà. Entre-le.' };
    if (e.erreur === 'neuf') { premier(); } else { if (e.erreur === 'deja') { installe = false; $('ptitre').textContent = 'Entre ton code'; } dit(M[e.erreur] || 'Pas de connexion. Réessaie dans un instant. / No connection, try again.', true); }
    $('code').select();
  }
  b.disabled = false; porte();
};
const premier = () => { installe = true; $('ptitre').textContent = "Choisis le code de l'équipe"; dit('Première ouverture : ce code ouvrira la régie et le retrait. 8 lettres ou chiffres au moins, pas facile à deviner.'); };
$('pform').addEventListener('submit', (ev) => { ev.preventDefault(); const v = $('code').value.trim(); if (v) ouvrir(v); });

/* ---------- Direct : ce que font les autres arrive ici ---------- */
let sale = false, minut = 0, enCours = false;
const occupe = () => { const e = document.activeElement; return ($('p-regie').contains(e) && /^(INPUT|TEXTAREA|SELECT)$/.test(e.tagName)) || !!$('colle')?.value || !!$('nouveau')?.value; };
const rafraichit = (K, tout) => {
  if (!role || !pret) return;
  if (!$('p-artiste').hidden && S.a.length) { if (tout) vueArtiste(); else { K.forEach(majTuile); vueListe(); } } else if (!$('p-retrait').hidden) retrait(); else if (occupe()) { sale = true; vueCle(); } else { const f = document.activeElement?.id; vueRegie(); if (f) $(f)?.focus({ preventScroll: true }); }
  temoin();
};
$('p-regie').addEventListener('focusout', () => setTimeout(() => { if (sale && !occupe()) { sale = false; vueRegie(); } }, 150));
const prises = () => { const m = { ...S.autres }; S.a.forEach((a) => { Object.entries(a.l).forEach(([k, q]) => { m[k] = (m[k] || 0) + q; }); Object.entries(a.plus).forEach(([k, p]) => { m[k] = (m[k] || 0) + p.q; }); }); return m; };
const arrive = (E) => {
  const av = prises(), cle = () => J([S.a.map((a) => [a.id, a.nom, a.code, a.mur, a.quota, a.st, a.rec, a.note, a.plus]), versReg(), S.ferme, MURS]), au = cle();
  MURS = E.murs; S.autres = E.autres; S.ferme = E.clos; S.prix = E.reglages.prix || {};
  if (role === 'regie') recoit('reglages', (({ stock: s, conteneur, ct, marge, plafond, clos: c }) => ({ stock: s, conteneur, ct, marge, plafond, clos: c }))(E.reglages)); else pose1('reglages', E.reglages);
  S.a = S.a.filter((a) => E.artistes[a.id]);
  Object.entries(E.artistes).forEach(([id, d]) => { recoit(id, versDoc(deDoc(id, d))); const a = S.a.find((x) => x.id === id); a.code = d.code || ''; a.ordre = d.ordre; });
  S.a.sort((x, y) => x.ordre - y.ordre);
  if (!pret) { pret = true; porte(); vue(); temoin(); return; }
  const ap = prises(), K = [...new Set([...Object.keys(av), ...Object.keys(ap)])].filter((k) => av[k] !== ap[k] && item(k)), gros = cle() !== au;
  if (K.length || gros) rafraichit(K, gros); else temoin();
};
const sonde = async () => {
  if (!role || enCours) return bientot(400); enCours = true; const qui = perso.jeton;
  try {
    const E = await appel('/etat?v=' + marque); if (qui !== perso.jeton) return; rates = 0; if (![...enVol].length) panne = '';
    if (E.artistes && parseInt(E.v, 10) >= vu) { vu = parseInt(E.v, 10); marque = E.v; arrive(E); } else temoin();
  } catch (e) {
    if (e.code === 401) dehors(); else { rates += 1; if (rates > 1) { panne = 'x'; temoin(); } if (!pret) dit('La connexion met du temps. On réessaie tout seul. / Still connecting...', true); }
  } finally { enCours = false; bientot(document.hidden ? 30000 : 3000); }
};
const bientot = (ms) => { clearTimeout(minut); if (role) minut = setTimeout(sonde, ms); };
document.addEventListener('visibilitychange', () => { if (document.hidden) envoieTout(); else bientot(0); });
addEventListener('online', () => { bientot(0); envoieTout(); });
(async () => {
  const lien = decodeURIComponent(location.hash.slice(1)); if (lien) history.replaceState(null, '', location.pathname);
  porte(); if (!window.MUR_SERVEUR) return dit('Cette page ouvre bientôt. / Opening soon.');
  if (lien) return ouvrir(lien);
  if (perso.jeton) { role = perso.jeton.split('.')[0]; dit('Ouverture... / Opening...'); porte(); return sonde(); }
  try { if ((await appel('/sante')).neuf) premier(); } catch { /* on verra à l'entrée du code */ }
})();
}

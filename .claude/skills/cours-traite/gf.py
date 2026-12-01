"""Vérifier une citation, un repère ou une attribution sur la traduction GF.

Les volumes PDF sont dans C:\\Users\\Arthur\\Traités Plotin ; leur texte est
extrait une fois (pdftotext) dans un cache du dossier temporaire.

  python -I .claude/skills/cours-traite/gf.py cherche "fantôme sur" ["autre phrase" ...]
  python -I .claude/skills/cours-traite/gf.py chapitre 30 8        (traité 30, chap. 8)
  python -I .claude/skills/cours-traite/gf.py plan 6               (plan détaillé du traité 6)
  python -I .claude/skills/cours-traite/gf.py approche "citation" [N [M]]
      (les phrases de la GF les plus proches d'une citation introuvable, donnée dans une
      autre traduction ou mal située : dans le traité N, chap. M et ses deux voisins, ou
      dans tout le traité N, ou dans les 54 traités)
  python -I .claude/skills/cours-traite/gf.py verifie <fichier.yaml> [id-de-leçon]
      (chaque citation « » du fichier, à partir de cette leçon, se retrouve-t-elle dans la GF ?)
  python -I .claude/skills/cours-traite/gf.py chapitres <fichier.yaml> [id-de-leçon]
      (chaque citation suivie d'un repère « traité N, chap. M » est-elle bien dans ce chapitre ?)
  python -I .claude/skills/cours-traite/gf.py controle <traiteN.yaml> [N]
      (contrôle complet : citations relues le trou rempli par la réponse, fragments courts
      compris, et numéros de lignes « (l. x-y) » confrontés aux repères de la GF)
  python -I .claude/skills/cours-traite/gf.py reprises <fichier.yaml> [id-de-leçon]
      (passages repris de la GF sans guillemets, à citer ou reformuler)

La recherche ignore accents, casse et forme des apostrophes. Les lignes de
la traduction ne sont marquées que toutes les cinq ([5], [10]...) : un repère
ne se donne que s'il est encadré par ces marques sans ambiguïté.
"""
import glob
import os
import re
import subprocess
import sys
import tempfile
import unicodedata

sys.stdout.reconfigure(encoding="utf-8")
PDF_DIR = r"C:\Users\Arthur\Traités Plotin"
CACHE = os.path.join(tempfile.gettempdir(), "gf-plotin")


def volumes():
    os.makedirs(CACHE, exist_ok=True)
    out = []
    for pdf in sorted(glob.glob(os.path.join(PDF_DIR, "*.pdf"))):
        m = re.search(r"Traités (\d+)-(\d+)", os.path.basename(pdf))
        if not m:
            continue
        a, b = int(m.group(1)), int(m.group(2))
        txt = os.path.join(CACHE, f"t{a}-{b}.txt")
        if not os.path.exists(txt):
            subprocess.run(["pdftotext", "-enc", "UTF-8", pdf, txt], check=True)
        out.append((a, b, txt))
    return out


def norm(s):
    s = s.replace("\u2019", "'").replace("\u2018", "'").replace("\u00a0", " ")
    s = unicodedata.normalize("NFC", s)
    return "".join(c for c in unicodedata.normalize("NFD", s)
                   if unicodedata.category(c) != "Mn").lower()


_LIGNES = {}


def lines_of(t):
    for a, b, txt in volumes():
        if a <= t <= b:
            if txt not in _LIGNES:
                _LIGNES[txt] = open(txt, encoding="utf-8").read().split("\n")
            return list(_LIGNES[txt])
    sys.exit(f"pas de volume pour le traité {t}")


def cherche(phrases, width=350, maxi=4):
    for p in phrases:
        print("=====", p)
        n = 0
        for a, b, txt in volumes():
            t = unicodedata.normalize("NFC", open(txt, encoding="utf-8").read())
            nt = norm(t)
            for m in re.finditer(re.escape(norm(p)), nt):
                n += 1
                if n > maxi:
                    break
                print(f"-- traités {a}-{b}")
                print(t[max(0, m.start() - width):m.end() + width].replace("\n", " / "))
        if n == 0:
            print("(introuvable : citation à corriger ou à retirer)")


def _bornes(t):
    """Lignes du volume et bornes (début, fin) du texte du traité t, notes exclues ;
    t = 0 désigne la Vie de Plotin de Porphyre (volume 51-54)."""
    L = lines_of(54 if t == 0 else t)
    fin = [i for i, l in enumerate(L) if re.match(r"NOTES DU TRAIT. %d\b" % t, l.strip())]
    if fin:
        # le texte du traité commence après les notes du traité précédent du volume
        avant = [i for i, l in enumerate(L[:fin[0]]) if re.match(r"NOTES D(?:U|ES) TRAIT", l.strip())]
        return L, (avant[-1] if avant else 0), fin[0]
    commune = [i for i, l in enumerate(L) if re.match(r"NOTES DES TRAIT.S (\d+)-(\d+)", l.strip())]
    for i in commune:
        a, b = map(int, re.match(r"NOTES DES TRAIT.S (\d+)-(\d+)", L[i].strip()).groups())
        if a <= t <= b:
            # le texte de b commence au dernier « 1. » avant la marque, celui de a au précédent
            uns = [k for k in range(i) if re.match(r"1\. ", L[k])]
            return (L, uns[-2], uns[-1]) if t == a else (L, uns[-1], i)
    simples = [i for i, l in enumerate(L) if l.strip() == "NOTES"]
    if len(simples) == 5:  # volume 51-54 : 51, 52, 53, 54, puis la Vie de Plotin
        k = 4 if t == 0 else t - 51
        return L, (simples[k - 1] if k else 0), simples[k]
    return L, None, None


def chapitre_texte(t, c):
    """Texte du chapitre c du traité t, ou None si on ne le trouve pas.

    Un appel de note (« l'empreinte 2. Si ») ressemble à un début de chapitre ; on les
    distingue par les repères de ligne, qui repartent de [5] à chaque chapitre : un vrai
    début de chapitre est suivi d'un [5] avant tout autre repère, et le chapitre suivant ne
    commence qu'après le [5] du chapitre en cours. Un chapitre trop court pour avoir un [5]
    se cherche, à défaut, en début de ligne."""
    L, debut, fin = _bornes(t)
    if fin is None:
        return None
    R = " ".join(x.strip() for x in L[debut:fin] if x.strip())
    reperes = [(m.start(), int(m.group(1))) for m in re.finditer(r"\[(\d+)\]", R)]

    def suivant(pos):
        return next((v for p, v in reperes if p > pos), None)

    def a_un_5(a, b):
        return any(v == 5 and a < p < b for p, v in reperes)

    def premier_5(pos):
        return next((p for p, v in reperes if p > pos and v == 5), len(R))

    # « 3 26. – Comment » (traité 18) : un appel de note entre le numéro et son point
    tete = NUMERO.replace("(%s)", "%d")
    # le [5] d'un vrai début de chapitre vient dans ses cinq premières lignes ; un numéro du
    # plan détaillé (« 10. Conclusion : … », traité 3) ou d'une note n'est suivi d'un [5]
    # qu'après des pages
    def vrai_debut(s):
        """Un numéro de plan ou de note n'est pas un début de chapitre : son [5] tarde, ou
        il précède des « Chap. » de plan, ou le début d'un chapitre antérieur (« 1. »)."""
        f = premier_5(s)
        if suivant(s) != 5 or f - s > 1500 or "Chap. " in R[s:f]:
            return False
        return not any(int(m.group(1)) < c for m in re.finditer(NUMERO % r"\d{1,2}", R[s + 2:f]))

    debuts = [m.start() for m in re.finditer(tete % c, R) if vrai_debut(m.start())]
    suites = [m.start() for m in re.finditer(tete % (c + 1), R) if suivant(m.start()) == 5]
    for s in reversed(debuts):
        fins = [x for x in suites if x > s and a_un_5(s, x)]
        seg = _coupe(R[s:(fins[0] if fins else len(R))], c, t)
        if a_un_5(s, s + len(seg)):
            return seg
    # traité d'un seul chapitre, sans numéro (traité 21) : le texte va de la phrase qui
    # précède son premier [5] à la fin de la zone
    if c == 1 and not [m for m in re.finditer(tete % 2, R) if vrai_debut(m.start())]:
        p5 = premier_5(0)
        if p5 < len(R):
            return _coupe(R[max(0, p5 - 600):], 1, t)
    # chapitre bref, sans repère : en début de ligne, jusqu'au chapitre suivant, mais après
    # le début du chapitre 1 (avant lui, la zone tient les notes du traité précédent :
    # « 10. La possession par soi-même… » passait pour le chapitre 10 du traité 3)
    plancher = debut
    if c > 1:
        un = chapitre_texte(t, 1)
        if un is None:
            return None
        plancher = next((i for i in range(debut, fin) if un[:40] in L[i]), fin)
    start = next((i for i in range(fin - 1, max(plancher, fin - 4000), -1)
                  if re.match(r"%d\. " % c, L[i])), None)
    if start is None:
        return None
    out = [L[start]]
    for l in L[start + 1:fin]:
        if re.match(r"%d\. " % (c + 1), l):
            break
        out.append(l)
    seg = " ".join(x.strip() for x in out if x.strip())
    # un chapitre bref sans repère ne peut pas en contenir, et doit être dans le traité
    if re.search(r"\[\d+\]", seg):
        return None
    return seg


NUMERO = r"(?<![\d\[])(%s)(?: \d{1,3})?\.(?:\d{1,3} | ?)(?=[A-ZÀ-ÖØ-Þ«–])"
"""Un numéro de chapitre, sous les formes que prend la GF extraite : « 9. Tous », « 3 26. –
Comment » (traité 18, appel de note avant le point), « 10.79 Le but » (traité 3, appel de
note collé après), « 4.– Mais » (traité 29, tiret collé)."""


def _coupe(seg, c, t=None):
    """Les repères de ligne d'un chapitre vont croissant ([5], [10], [15]…). S'ils repartent
    en arrière, le chapitre suivant a commencé sans qu'on reconnaisse son numéro : on coupe
    à ce numéro (c + 1) s'il est là, sinon au dernier numéro qui précède le repère où la suite
    repart. Sans cette coupe, le chapitre 9 du traité 3 englobait le 10, et un « chap. 10 »
    introuvable rendait un pan du plan détaillé. Les chapitres intercalés du traité 2
    (8¹ à 8⁵, imprimés « 81. »…« 85. » dans le chapitre 8) n'y coupent pas."""
    if t == 2 and c == 8:
        return seg
    marques = [(m.start(), int(m.group(1))) for m in re.finditer(r"\[(\d+)\]", seg)]
    for (p0, a), (p1, b) in zip(marques, marques[1:]):
        if b <= a:
            nums = list(re.finditer(NUMERO % r"\d+", seg[p0:p1]))
            suivant = [m for m in nums if m.group(1) == str(c + 1)]
            m = (suivant or nums or [None])[-1]
            return seg[:p0 + m.start()].rstrip() if m else seg[:p0].rstrip()
    return seg


def chapitre(t, c):
    texte = chapitre_texte(t, c)
    if texte is None:
        sys.exit(f"chapitre {c} du traité {t} introuvable")
    print(texte)


def plan(t):
    for a, b, txt in volumes():
        if a <= t <= b:
            L = open(txt, encoding="utf-8").read().split("\n")
            idx = [i for i, l in enumerate(L) if l.strip().startswith("PLAN DÉTAILLÉ DU TRAIT")]
            k = t - a
            if k >= len(idx):
                sys.exit("plan introuvable")
            i = idx[k] + 1
            while i < len(L) and not re.match(r"\s*(1|I)\. ", L[i]) and not L[i].startswith("Sur ") or i == idx[k] + 1:
                if L[i].strip():
                    print(L[i])
                i += 1
                if i - idx[k] > 80:
                    break
            return


def _flat(s):
    s = s.replace("’", "'").replace(" ", " ")
    s = "".join(c for c in unicodedata.normalize("NFD", s) if unicodedata.category(c) != "Mn").lower()
    s = re.sub(r"\d+", " ", s)
    # La GF extraite colle aussi les mots composés coupés en fin de ligne (« sousjacente »,
    # traité 34, chap. 13) : le trait d'union s'efface des deux côtés.
    s = re.sub(r"(?<=[a-z])-(?=[a-z])", "", s)
    s = re.sub(r"[^a-z' ]+", " ", s)
    s = s.replace("ici bas", "icibas")
    # La GF extraite colle les mots coupés en fin de ligne (« luimême ») : on colle partout.
    s = re.sub(r"\b(lui|elle|soi|toi|moi|eux|elles|nous|vous) (meme|memes)\b", r"\1\2", s)
    return re.sub(r"\s+", " ", s).strip()


VIDES = set("""a au aux avec ce ces cet cette ceci cela ci comme dans de des du elle elles en
est et etre etant eux il ils je la le les leur leurs lui mais meme memes ne ni nous on ou par pas
plus pour qu que quel quelle qui sa se ses si son sont sur ta te tes toi ton tous tout toute
toutes un une vous y d l s n c j m t qu lorsque quand car donc alors aussi bien encore
avoir a ont fait faire autre autres chose choses certes sorte ainsi tant tel telle""".split())


def _mots(s):
    return [w for w in _flat(s).replace("'", " ").split() if len(w) > 2 and w not in VIDES]


def _phrases(texte):
    """Phrases du texte, coupées après . ? ! ; : suivis d'un blanc, repères de ligne ôtés."""
    texte = re.sub(r"\s*\[\d+\]\s*", " ", texte)
    return [p.strip() for p in re.split(r"(?<=[.?!;:])\s+", texte) if len(p.strip()) > 15]


def _segments(traites, chap=None):
    """(traité, chapitre, texte) : le chapitre donné et ses deux voisins, ou tous les chapitres."""
    for t in traites:
        if chap:
            cs = [c for c in (chap, chap - 1, chap + 1) if c >= 1]
        else:
            cs = range(1, 80)
        manques, plus_long = 0, 0
        for c in cs:
            x = chapitre_texte(t, c)
            if x is None:
                manques += 1
                if not chap and manques > 2:
                    break
                continue
            # passé le dernier chapitre, la recherche de secours tombe sur les notes
            # (« 14. Comme le note Igal… ») et rend des pans entiers du volume
            if not chap and plus_long and len(x) > max(12000, 2.5 * plus_long):
                break
            manques, plus_long = 0, max(plus_long, len(x))
            yield t, c, x


def _classe(q, traites, chap):
    """Candidats de la zone, rangés du plus proche au plus lointain : (score, t, c, phrase)."""
    import difflib
    import math
    cands = []
    for t, c, x in _segments(traites, chap):
        ph = _phrases(x)
        for i in range(len(ph)):
            # une phrase seule, et deux phrases de suite (la citation peut les enjamber)
            cands.append((t, c, ph[i]))
            if i + 1 < len(ph):
                cands.append((t, c, ph[i] + " " + ph[i + 1]))
    sacs = [set(_mots(p)) for _, _, p in cands]
    df = {}
    for s in sacs:
        for w in s:
            df[w] = df.get(w, 0) + 1
    poids = {w: math.log(1 + len(cands) / df.get(w, 0.5)) for w in set(q)}
    total = sum(poids.values())
    res = []
    for (t, c, p), s in zip(cands, sacs):
        commun = sum(poids[w] for w in set(q) if w in s)
        if commun:
            # une phrase longue qui contient tout ne doit pas battre la phrase exacte
            res.append((commun / total - 0.002 * max(0, len(s) - len(set(q))), t, c, p))
    res.sort(key=lambda r: -r[0])
    fq = " ".join(q)
    return sorted(((s + 0.3 * difflib.SequenceMatcher(None, fq, " ".join(_mots(p))).ratio(), t, c, p)
                   for s, t, c, p in res[:24]), key=lambda r: -r[0])


SEUIL = 0.45


def approche(citation, traite=None, chap=None, n=3):
    """Les phrases de la GF les plus proches d'une citation donnée dans une autre traduction
    ou mal située : mots pleins communs, pondérés par leur rareté, puis ordre des mots.
    Si rien d'assez proche n'est dans la zone indiquée (le chapitre et ses voisins, puis le
    traité), la recherche s'élargit d'elle-même, jusqu'aux 54 traités."""
    q = _mots(citation)
    if not q:
        sys.exit("citation sans mot plein")
    zones = []
    if traite and chap:
        zones.append(([traite], chap, f"traité {traite}, chap. {chap - 1} à {chap + 1}"))
    if traite:
        zones.append(([traite], None, f"traité {traite}"))
    zones.append((list(range(1, 55)), None, "les 54 traités"))
    premiere = None
    for traites, c, nom in zones:
        garde = _classe(q, traites, c)
        if premiere is None:
            premiere = (garde, nom)
        if garde and garde[0][0] >= SEUIL:
            break
        print(f"(rien d'assez proche dans {nom})")
    else:
        # rien n'atteint le seuil : la zone indiquée garde ses meilleures phrases (une
        # traduction éloignée, Bréhier par exemple, y reste sous le seuil), puis le reste
        if len(zones) > 1 and premiere[0]:
            print(f"== les plus proches dans {premiere[1]} :")
            _affiche(premiere[0], 2)
            print("== ailleurs :")
            _affiche([r for r in garde if r[1:3] not in {x[1:3] for x in premiere[0][:2]}], 2)
            return
    if not garde:
        sys.exit("aucune phrase proche")
    _affiche(garde, n)


def _affiche(garde, n):
    vus = []
    for s, t, c, p in garde:
        if any(p in v or v in p for v in vus):
            continue
        vus.append(p)
        print(f"-- traité {t}, chap. {c} (proximité {s:.2f})")
        print(p)
        if len(vus) >= n:
            break


def _corpus():
    return " ".join(_flat(open(txt, encoding="utf-8").read()) for _, _, txt in volumes())


def _source(path, depuis):
    L = open(path, encoding="utf-8").read().split(chr(10))
    if depuis:
        L = L[L.index("- id: " + depuis):]
    # les commentaires YAML (« # Reprend la leçon « Comment l'Un produit… » ») ne sont pas
    # du contenu : leurs guillemets n'y citent pas la GF
    L = [l for l in L if not l.startswith("#")]
    s = chr(10).join(L)
    s = re.sub(r"\{/?[a-z]+\}", "", s).replace("___", "[T]").replace("**", "").replace("__", "")
    return s.replace('\\"', '"')


def verifie(path, depuis=None):
    """Chaque citation entre « » doit se retrouver dans la GF."""
    T = _corpus(); n = 0
    for q in re.findall(r"«([^«»]+)»", _source(path, depuis)):
        for frag in re.split(r"\[[^\]]*\]|\.\.\.|\"", q):
            f = _flat(frag)
            if len(f) >= 18 and f not in T:
                n += 1; print("INTROUVABLE :", frag.strip()[:140])
    print(n, "fragment(s) introuvable(s)")


def reprises(path, depuis=None, mots=8):
    """Suites de mots reprises de la GF hors guillemets (paraphrase à citer)."""
    T = _corpus(); vus = set()
    s = re.sub(r"«[^«»]*»", " | ", _source(path, depuis))
    for ligne in s.split(chr(10)):
        if re.match(r"\s*answer:", ligne):
            continue
        for seg in ligne.split("|"):
            w = _flat(seg).split(); i = 0
            while i <= len(w) - mots:
                if " ".join(w[i:i + mots]) in T:
                    j = i + mots
                    while j < len(w) and " ".join(w[i:j + 1]) in T:
                        j += 1
                    g = " ".join(w[i:j])
                    if g not in vus:
                        vus.add(g); print("SANS GUILLEMETS :", g)
                    i = j
                else:
                    i += 1


REF = re.compile(
    r"\((?:\[\[traite(\d+)\|[^\]]*\]\]|traité (\d+))(?: \([^)]*\))?, chap\. ([\d-]+)"
    r"|\(chap\. ([\d-]+)"
    r"|\(même chapitre|\(\*?ibid\*?\."
    r"|\(Porphyre, \*?Vie de Plotin\*?, (\d+)"
)
TRAITE = re.compile(r"\[\[traite(\d+)\||traité (\d+)")


def _chapitres_de(spec):
    a, _, b = spec.partition("-")
    return list(range(int(a), int(b or a) + 1))


def chapitres(path, depuis=None):
    """Chaque citation suivie d'un repère (traité N, chap. M) se trouve-t-elle dans CE chapitre ?
    Le repère qui suit une citation, dans le même paragraphe, est le sien ; « (chap. M) » seul
    vaut pour le dernier traité nommé avant lui, « (même chapitre » et « (*ibid*.) » pour le
    dernier repère."""
    s = _source(path, depuis)
    cache, n, nv, na = {}, 0, 0, 0
    # un paragraphe va jusqu'à la ligne vide (ses listes « - … » gardent son traité) ou
    # jusqu'à une clef YAML (chaque carte est à part)
    for para in re.split(r"\n\s*\n|\n(?=\s*(?:- )?[A-Za-z_]+:)", s):
        traite, chap, precedent = None, None, None
        pos = 0
        en_attente = []
        jetons = sorted([(m.start(), "q", m) for m in re.finditer(r"«([^«»]+)»", para)]
                        + [(m.start(), "r", m) for m in REF.finditer(para)]
                        + [(m.start(), "t", m) for m in TRAITE.finditer(para)])
        for _, genre, m in jetons:
            if genre == "t":
                traite = int(m.group(1) or m.group(2))
            elif genre == "q":
                en_attente.append(m.group(1))
            else:
                if m.group(5):
                    t_, cs = 0, [int(m.group(5))]
                elif m.group(3):
                    t_, cs = int(m.group(1) or m.group(2)), _chapitres_de(m.group(3))
                elif m.group(4):
                    t_, cs = traite, _chapitres_de(m.group(4))
                else:
                    t_, cs = traite, chap
                if t_ is None or not cs:
                    en_attente = []
                    continue
                if t_:
                    traite = t_
                chap = cs
                textes = []
                for c in cs:
                    if (t_, c) not in cache:
                        cache[(t_, c)] = chapitre_texte(t_, c)
                    textes.append(cache[(t_, c)])
                if any(x is None for x in textes):
                    nv += 1
                    print(f"NON VÉRIFIABLE : traité {t_ or 'Vie de Plotin'}, chap. {cs} (découpage introuvable)")
                    en_attente = []
                    continue
                corps = _flat(" ".join(textes))
                for q in en_attente:
                    for frag in re.split(r"\[[^\]]*\]|\.\.\.|\"", q):
                        f = _flat(frag)
                        if len(f) < 18 or f in corps:
                            continue
                        if precedent and f in precedent[1]:
                            na += 1
                            print(f"REPÈRE AVANT : « {frag.strip()[:70]} » est dans {precedent[0]}, "
                                  f"repère placé avant la citation au lieu d'après")
                            continue
                        n += 1
                        print(f"AILLEURS : « {frag.strip()[:90]} » n'est pas dans traité {t_ or 'Vie de Plotin'}, chap. {cs}")
                precedent = (f"traité {t_ or 'Vie de Plotin'}, chap. {cs}", corps)
                en_attente = []
    print(n, "citation(s) hors du chapitre annoncé ;", na, "repère(s) placé(s) avant ;", nv, "non vérifiable(s)")


SUP = str.maketrans("¹²³⁴⁵⁶⁷⁸⁹", "123456789")


def _num_chap(s):
    """« 8³ » -> 83 (chapitres intercalés du traité 2), « 12 » -> 12."""
    return int(s.strip().translate(SUP))


def _chapitre_reperes(t, c):
    """(texte aplati du chapitre, [(position, numéro de ligne)]) : les repères [5], [10]…
    de la traduction gardés à leur place dans le texte aplati."""
    seg = chapitre_texte(t, c)
    if c > 9:
        # Un appel de note collé au numéro (« 85102. On pourrait », traité 2, chap. 8⁵)
        # cache le vrai début, et une note du traité précédent (« 85. Phèdre… ») peut
        # passer pour lui : on prend le dernier début collé suivi d'un [5], s'il vient après.
        L, debut, fin = _bornes(t)
        R = " ".join(x.strip() for x in L[debut:fin] if x.strip())
        ici = R.find(seg[:300]) if seg else -1
        for m in reversed(list(re.finditer(r"(?<![\w\[])%d\d{1,3}\. (?=[A-ZÀ-ÖØ-Þ«–])" % c, R))):
            nx = re.search(r"\[(\d+)\]", R[m.end():])
            if m.start() > ici and nx and nx.group(1) == "5":
                # le chapitre suivant est le prochain « N. » lui-même suivi d'un [5]
                # (un appel de note, « »105. Si donc », est suivi du repère courant)
                o, bout = m.end() + nx.end(), len(R)
                for s2 in re.finditer(r"(?<![\w\[])\d{1,3}\. (?=[A-ZÀ-ÖØ-Þ«–])", R[o:]):
                    n2 = re.search(r"\[(\d+)\]", R[o + s2.end():])
                    if n2 and n2.group(1) == "5":
                        bout = o + s2.start()
                        break
                seg = R[m.start():bout]
                break
    if seg is None:
        return None
    flat, marks = "", []
    for piece in re.split(r"(\[\d+\])", re.sub(r"^\d+\. ", "", seg)):
        mk = re.fullmatch(r"\[(\d+)\]", piece)
        if mk:
            marks.append((len(flat), int(mk.group(1))))
        elif _flat(piece):
            flat += (" " if flat else "") + _flat(piece)
    return flat, marks


def _ligne(marks, pos, strict=False):
    """Dernier repère avant pos : la ligne est entre ce repère et lui + 4."""
    last = 1
    for p, v in marks:
        if p < pos or (p == pos and not strict):
            last = v
    return last


def controle(path, t=None):
    """Contrôle complet d'un cours de traité : chaque citation, rappels et cartes, est
    relue le trou rempli par la réponse et cherchée mot pour mot dans la GF (y compris
    les fragments courts que verifie ignore) ; chaque citation suivie, dans le même
    paragraphe, de « (l. x-y) » ou « (chap. N, l. x-y) » doit tenir entre les repères de
    ligne de ce chapitre. Le chapitre par défaut est celui du titre de la leçon,
    s'il n'en nomme qu'un."""
    import json, subprocess
    if t is None:
        m = re.search(r"traite(\d+)\.yaml$", path.replace("\\", "/"))
        if not m:
            sys.exit("préciser le numéro du traité")
        t = int(m.group(1))
    js = subprocess.run(
        ["node", "-e", "const y=require('yaml'),fs=require('fs');"
         "process.stdout.write(JSON.stringify(y.parse(fs.readFileSync(process.argv[1],'utf8'))))",
         os.path.abspath(path)],
        capture_output=True, text=True, encoding="utf-8").stdout
    data = json.loads(js)
    T = _corpus()
    cache = {}
    # le repère doit suivre la citation dans la même proposition (ni « ; » ni fin de phrase)
    ref = re.compile(r"^(?:(?![«\n;]|\. ).){0,90}?\((?:chap\. ([\d¹²³⁴⁵⁶⁷⁸⁹]+), )?l\. (\d+)(?:-(\d+))?\)")
    pb = []

    def check(text, where, defaut):
        text = re.sub(r"\{/?[a-z]+\}", "", text).replace("**", "").replace("__", "")
        for m in re.finditer(r"«([^«»]+)»", text):
            q = m.group(1)
            frags = [_flat(f) for f in re.split(r"\[[^\]]*\]|\.\.\.|…|\"", q)]
            frags = [f for f in frags if len(f.split()) >= 3]
            manque = [f for f in frags if f not in T]
            for f in manque:
                pb.append(f"TEXTE   {where} : « {f[:110]} » introuvable dans la GF")
            r = ref.match(text[m.end():])
            if not r or manque or not frags:
                continue
            c = _num_chap(r.group(1)) if r.group(1) else defaut
            a, b = int(r.group(2)), int(r.group(3) or r.group(2))
            if c is None:
                pb.append(f"CHAPITRE {where} : « {q.strip()[:60]} » (l. {a}-{b}) sans chapitre sûr")
                continue
            if c not in cache:
                cache[c] = _chapitre_reperes(t, c)
            if cache[c] is None:
                pb.append(f"NON VÉRIFIABLE {where} : chap. {c} introuvable")
                continue
            flat, marks = cache[c]
            s = flat.find(frags[0])
            e = flat.find(frags[-1], max(s, 0))
            if s < 0 or e < 0:
                pb.append(f"AILLEURS {where} : « {q.strip()[:60]} » n'est pas dans le chap. {c}")
                continue
            ls, le = _ligne(marks, s), _ligne(marks, e + len(frags[-1]), True)
            if a > ls + 4 or b < ls or a > le + 4 or b < le:
                pb.append(f"LIGNES  {where} : « {q.strip()[:60]} » donné l. {a}-{b}, "
                          f"le texte va de la l. {ls}-{ls + 4} à la l. {le}-{le + 4} (chap. {c})")

    for les in data.get("lessons", []):
        m = re.search(r"\(chap\. ([\d¹²³⁴⁵⁶⁷⁸⁹]+)(?:[,)])", les.get("title", ""))
        defaut = _num_chap(m.group(1)) if m else None
        check(les.get("notes", "") or "", les["id"] + " (rappel)", defaut)
        for p in les.get("points", []):
            s = p["sentence"]
            for a in (p["answer"] if isinstance(p["answer"], list) else [p["answer"]]):
                s = s.replace("___", a, 1)
            check(s, p["id"], defaut)
    print("\n".join(pb) or "rien à signaler")
    print(len(pb), "problème(s)")


if __name__ == "__main__":
    cmd, *args = sys.argv[1:] or ["aide"]
    if cmd == "cherche":
        cherche(args)
    elif cmd == "chapitre":
        chapitre(int(args[0]), int(args[1]))
    elif cmd == "approche":
        approche(args[0], *(int(a) for a in args[1:3]))
    elif cmd == "plan":
        plan(int(args[0]))
    elif cmd == "verifie":
        verifie(args[0], args[1] if len(args) > 1 else None)
    elif cmd == "chapitres":
        chapitres(args[0], args[1] if len(args) > 1 else None)
    elif cmd == "controle":
        controle(args[0], int(args[1]) if len(args) > 1 else None)
    elif cmd == "reprises":
        reprises(args[0], args[1] if len(args) > 1 else None)
    else:
        print(__doc__)

"""Small typesetter that reproduces the CV layout measured from the published PDF
(DejaVu Sans, A4, 52 pt left margin, 503.3 pt measure, red #9b1c1f accents)."""
from reportlab.pdfgen import canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.colors import HexColor

D = '/usr/share/fonts/truetype/dejavu/'
pdfmetrics.registerFont(TTFont('DV', D + 'DejaVuSans.ttf'))
pdfmetrics.registerFont(TTFont('DVB', D + 'DejaVuSans-Bold.ttf'))
pdfmetrics.registerFont(TTFont('DVI', D + 'DejaVuSans-Oblique.ttf'))
INK, RED, GREY, PIPE = HexColor('#1a1a1a'), HexColor('#9b1c1f'), HexColor('#6b6b6b'), HexColor('#9a9a9a')
W, H = 595.276, 841.89
X0, X1 = 52.0, 543.5
XR = 555.3              # rules run to the frame edge; text stops at X1
BODY, LEAD = 7.4, 9.8
MAXBASE = 804.0
META_GAP = 12.44
BULLET_W = 483.5        # bullet text measure, from x 62
GLYPH_UP = 0.9          # the diamond sits slightly above the text baseline          # lowest baseline allowed on a page (top-down)
P2TOP = 47.4             # first body baseline on a continued page

def sw(t, f, s): return pdfmetrics.stringWidth(t, f, s)

def wrap(runs, width, first_indent=0.0):
    """runs: [(text, font, size, color)] -> lines of runs, greedy by words like the original."""
    words = []
    for t, f, s, c in runs:
        parts = t.split(' ')
        for i, p in enumerate(parts):
            words.append([p, f, s, c, i < len(parts) - 1])   # word, font, size, color, space after
    lines, cur, x = [], [], first_indent
    for w in words:
        ww = sw(w[0], w[1], w[2])
        if cur and x + ww > width + 0.01:
            lines.append(cur); cur, x = [], 0.0
        cur.append(w); x += ww + (sw(' ', w[1], w[2]) if w[4] else 0)
    if cur: lines.append(cur)
    return lines

class Doc:
    def __init__(self, path, title):
        self.c = canvas.Canvas(path, pagesize=(W, H), pageCompression=1)
        self.c.setTitle(title); self.c.setAuthor('Felix Benito')
        self.y = None; self.page = 1; self.prev = None
    def Y(self, y): return H - y
    def text(self, x, y, runs):
        for t, f, s, col in runs:
            if not t: continue
            self.c.setFont(f, s); self.c.setFillColor(col)
            self.c.drawString(x, self.Y(y), t); x += sw(t, f, s)
        return x
    def drawline(self, x, y, words):
        for i, (t, f, s, col, sp) in enumerate(words):
            self.c.setFont(f, s); self.c.setFillColor(col); self.c.drawString(x, self.Y(y), t)
            x += sw(t, f, s) + (sw(' ', f, s) if sp else 0)
    def newpage(self):
        self.c.showPage(); self.page += 1; self.y = None
    def place(self, gap, height, first_offset=0.0):
        """returns baseline for a block whose first line sits `gap` below the previous baseline and
        whose last line is `height` below its first; moves the whole block to a new page if needed."""
        if self.y is None: return P2TOP + first_offset
        y = self.y + gap
        if y + height > MAXBASE:
            self.newpage(); return P2TOP + first_offset
        return y
    def rule(self, y):
        self.c.setStrokeColor(RED); self.c.setLineWidth(0.8); self.c.line(X0, self.Y(y), XR, self.Y(y))
    def save(self): self.c.save()

def bold(t, c=INK, s=BODY): return (t, 'DVB', s, c)
def reg(t, c=INK, s=BODY): return (t, 'DV', s, c)
def ital(t, c=GREY, s=BODY): return (t, 'DVI', s, c)
def pipe(s=BODY): return ('  |  ', 'DV', s, PIPE)

def build(path, data):
    d = Doc(path, 'Felix Benito – CV')
    # header
    d.text(X0, 61.0, [('FELIX BENITO', 'DVB', 21.0, INK)])
    d.text(X0, 77.5, [('Design and Brand Lead', 'DVB', 10.5, RED)])
    s = 7.4
    d.text(X0, 88.4, [reg('Ribeirão Preto, São Paulo, Brazil (UTC-3)', GREY, s), pipe(s), reg('Remote, global teams', GREY, s)])
    x = X0
    x = d.text(x, 99.4, [reg('contact@felixbenito.com', GREY, s), pipe(s), reg('+55 16 99360 0101', GREY, s), pipe(s)])
    for i, (label, url) in enumerate([('linkedin.com/in/felix-benito', 'https://linkedin.com/in/felix-benito'), ('felixbenito.com', 'https://felixbenito.com')]):
        w = sw(label, 'DV', s)
        d.text(x, 99.4, [reg(label, RED, s)])
        d.c.setStrokeColor(RED); d.c.setLineWidth(1.0); d.c.line(x, d.Y(100.3), x + w, d.Y(100.3))
        d.c.linkURL(url, (x, d.Y(100.9), x + w, d.Y(92.0)), relative=0)
        x += w
        if i == 0: x = d.text(x, 99.4, [pipe(s)])
    d.y = 99.4; d.prev = 'header'

    GAP_HEAD = {'header': 25.2, 'para': 20.05, 'bullets': 20.05, 'compact': 21.25, 'skills': 20.05, 'edu': 20.05}
    AFTER_HEAD = {'para': 13.8, 'job': 21.75, 'project': 18.75, 'skills': 13.75, 'edu': 15.75, 'lang': 17.75}

    def head(title, nxt_kind, nxt_height):
        g = GAP_HEAD.get(d.prev, 20.05)
        y = d.place(g, AFTER_HEAD[nxt_kind] + nxt_height)
        d.text(X0, y, [('', 'DV', 1, INK), (title, 'DVB', 8.6, INK)]); d.rule(y + 4.4); d.y = y

    def para_lines(runs, width=X1 - X0): return wrap(runs, width)

    def put_para(lines, y):
        for i, ln in enumerate(lines): d.drawline(X0, y + i * LEAD, ln)
        return y + (len(lines) - 1) * LEAD

    def bullet(label, text, y):
        runs = ([bold(label + ' ')] if label else []) + [reg(text)]
        lines = wrap(runs, BULLET_W)
        d.c.setFont('DV', 5.5); d.c.setFillColor(INK); d.c.drawString(X0, d.Y(y - GLYPH_UP), '◆')
        for i, ln in enumerate(lines): d.drawline(62.0, y + i * LEAD, ln)
        return y + (len(lines) - 1) * LEAD, len(lines)

    for sec in data:
        kind = sec['kind']
        if kind == 'summary':
            paras = [para_lines([reg(p)]) for p in sec['paras']]
            head('PROFESSIONAL SUMMARY', 'para', (len(paras[0]) - 1) * LEAD)
            y = d.y + AFTER_HEAD['para']
            for i, ls in enumerate(paras):
                if i: y = d.place(LEAD + 4.0, (len(ls) - 1) * LEAD)
                d.y = put_para(ls, y); y = d.y
            d.prev = 'para'
        elif kind == 'experience':
            first = True
            for job in sec['jobs']:
                if job.get('compact'):
                    gap = 18.4 if d.prev != 'compact' else 16.0
                    y = d.place(gap, 0)
                    d.text(X0, y, [bold(job['company'], INK, 8.4), pipe(8.4), bold(job['title'], RED, 8.4), pipe(8.4), ital(job['meta'], GREY, 6.9)])
                    d.y = y; d.prev = 'compact'; continue
                intro = para_lines([reg(job['intro'])]) if job.get('intro') else []
                b0 = wrap(([bold(job['bullets'][0][0] + ' ')] if job['bullets'][0][0] else []) + [reg(job['bullets'][0][1])], BULLET_W) if job['bullets'] else []
                hh = 11 + 9.56 + META_GAP + (len(intro) - 1) * LEAD + (13.8 if intro else 0) + (len(b0) - 1) * LEAD
                if first:
                    head('PROFESSIONAL EXPERIENCE', 'job', hh); y = d.y + AFTER_HEAD['job']; first = False
                else:
                    y = d.place(17.8 if d.prev == 'bullets' else 18.4, hh)
                d.text(X0, y, [bold(job['company'], INK, 8.4)])
                d.text(X0, y + 11.0, [bold(job['title'], RED, 8.4)])
                mp = []
                for i, m in enumerate(job['meta']):
                    if i: mp.append((' | ', 'DVI', 6.9, PIPE))
                    mp.append((m, 'DVI', 6.9, GREY))
                d.text(X0, y + 20.56, mp)
                y = y + 20.56 + META_GAP
                if intro:
                    d.y = put_para(intro, y); y = d.y + LEAD + 4.0
                for i, (lab, txt) in enumerate(job['bullets']):
                    lines = wrap(([bold(lab + ' ')] if lab else []) + [reg(txt)], BULLET_W)
                    if i: y = d.place(LEAD + 0.6, (len(lines) - 1) * LEAD)
                    elif d.y is None: pass
                    d.y, _ = bullet(lab, txt, y)
                d.prev = 'bullets'
        elif kind == 'projects':
            for k, pr in enumerate(sec['items']):
                b0 = wrap([reg(pr['bullets'][0])], BULLET_W)
                hh = 11.0 + (len(b0) - 1) * LEAD
                head('SELECTED PROJECTS', 'project', hh); y = d.y + AFTER_HEAD['project']
                d.text(X0, y, [bold(pr['name'], INK, 8.4), reg(' ' + pr['note'], INK, 8.4), pipe(8.4), reg(pr['year'], GREY, 8.4), pipe(8.4), ital(pr['extra'], GREY, 8.4)])
                y += 11.0
                for i, t in enumerate(pr['bullets']):
                    lines = wrap([reg(t)], BULLET_W)
                    if i: y = d.place(LEAD + 0.6, (len(lines) - 1) * LEAD)
                    d.y, _ = bullet('', t, y)
                d.prev = 'bullets'
        elif kind == 'skills':
            items = [wrap([bold(l), reg(' '), reg(t)], X1 - X0) for l, t in sec['items']]
            head('SKILLS', 'skills', (len(items[0]) - 1) * LEAD); y = d.y + AFTER_HEAD['skills']
            for i, ls in enumerate(items):
                if i: y = d.place(LEAD + 3.0, (len(ls) - 1) * LEAD)
                d.y = put_para(ls, y); y = d.y
            d.prev = 'skills'
        elif kind == 'edu':
            head('EDUCATION AND CERTIFICATIONS', 'edu', 0); y = d.y + AFTER_HEAD['edu']
            for i, (deg, inst, tail) in enumerate(sec['items']):
                if i: y = d.place(11.8, 0)
                d.text(X0, y, [bold(deg), pipe(), ital(inst)] + ([reg(tail, GREY)] if tail else [])); d.y = y
            d.prev = 'edu'
        elif kind == 'lang':
            head('LANGUAGES', 'lang', 0); y = d.y + AFTER_HEAD['lang']
            d.text(X0, y, [reg(sec['text'])]); d.y = y
    pages = d.page
    d.save()
    return pages

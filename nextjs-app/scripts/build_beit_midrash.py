#!/usr/bin/env python3
"""Builds content/beit-midrash/<sage id>.json from the owner's approved sample pages of "בית המדרש".

    py -3 -I scripts/build_beit_midrash.py "<folder of the sample HTML files>" [--out DIR] [--check]

Stdlib only. Every Hebrew string of learning content is copied from the HTML, never typed here. The output
is deterministic: the same folder gives byte-identical files. --check writes nothing and fails if the files
on disk differ. To add a sage: add his file to FILES and his import to lib/beitMidrash.ts.
"""
import argparse
import json
import re
import sys
from html.parser import HTMLParser
from pathlib import Path

# file name in the source folder -> sage id (the tests check the id against the roster by name)
FILES = {
    'בית המדרש - דוגמה.html': '328',
    'בית המדרש - רבי עקיבא איגר.html': '202',
    'בית המדרש - רמחל.html': '93',
}
SAGE_URL = re.compile(r'https://www\.ozarchachamim\.org/he/sage/([^/?#]+)$')
# the samples' label of the open book becomes the boolean `open`
OPEN_LABEL = 'פתוח בדוגמה'
CELL = 20
VOID = {'br', 'img', 'input', 'meta', 'link', 'hr', 'path', 'circle', 'rect', 'stop'}


class Node:
    def __init__(self, tag, attrs):
        self.tag, self.attrs, self.kids = tag, dict(attrs), []

    @property
    def classes(self):
        return (self.attrs.get('class') or '').split()

    def walk(self):
        yield self
        for k in self.kids:
            if isinstance(k, Node):
                yield from k.walk()

    def all(self, tag=None, cls=None):
        return [n for n in self.walk() if n is not self and (tag is None or n.tag == tag) and (cls is None or cls in n.classes)]

    def one(self, tag=None, cls=None):
        found = self.all(tag, cls)
        if not found:
            raise ValueError(f'no <{tag} class={cls}> under <{self.tag}>')
        return found[0]

    def child_tags(self, tag):
        return [k for k in self.kids if isinstance(k, Node) and k.tag == tag]

    def text(self):
        return ''.join(k if isinstance(k, str) else k.text() for k in self.kids)


class Tree(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.root = Node('#root', [])
        self.stack = [self.root]

    def handle_starttag(self, tag, attrs):
        node = Node(tag, attrs)
        self.stack[-1].kids.append(node)
        if tag not in VOID:
            self.stack.append(node)

    def handle_startendtag(self, tag, attrs):
        self.stack[-1].kids.append(Node(tag, attrs))

    def handle_endtag(self, tag):
        for i in range(len(self.stack) - 1, 0, -1):
            if self.stack[i].tag == tag:
                del self.stack[i:]
                return

    def handle_data(self, data):
        self.stack[-1].kids.append(data)


def runs(node):
    """The text of a paragraph as segments: {text, bold?, voice?, abbr?, mark?, href?}."""
    out = []

    def visit(n, marks):
        if isinstance(n, str):
            if not n:
                return
            seg = {'text': n, **marks}
            last = out[-1] if out else None
            if last and 'abbr' not in seg and {k: v for k, v in last.items() if k != 'text'} == marks:
                last['text'] += n
            else:
                out.append(seg)
            return
        m = dict(marks)
        if n.tag == 'b':
            m['bold'] = True
        elif n.tag == 'mark':
            m['mark'] = True
        elif n.tag == 'a':
            m['href'] = n.attrs['href']
        elif n.tag == 'span' and 'v' in n.classes:
            m['voice'] = n.attrs['data-v']
        elif n.tag == 'button' and 'ab' in n.classes:
            m['abbr'] = n.attrs['data-t']
        elif n.tag != 'p':
            raise ValueError(f'unexpected <{n.tag}> inside a paragraph')
        for k in n.kids:
            visit(k, m)

    for k in node.kids:
        visit(k, {})
    return out


def block(node):
    """A daf column: its heading and its paragraphs."""
    return {'label': node.one('h3').text(), 'paragraphs': [runs(p) for p in node.child_tags('p')]}


def script_voices(script):
    m = re.search(r'const V=(\{.*?\}\}),\$=', script, re.S)
    return json.loads(m.group(1))


def wall_path(edges, size):
    """The inner walls, from the passages: a wall wherever two neighbouring cells are not joined."""
    joined = {frozenset([(a, b), (c, d)]) for a, b, c, d in edges}
    out = []
    for x in range(size):
        for y in range(size):
            if x + 1 < size and frozenset([(x, y), (x + 1, y)]) not in joined:
                out.append(f'M{(x + 1) * CELL} {y * CELL}v{CELL}')
            if y + 1 < size and frozenset([(x, y), (x, y + 1)]) not in joined:
                out.append(f'M{x * CELL} {(y + 1) * CELL}h{CELL}')
    return out


def one_match(pattern, text):
    m = re.search(pattern, text)
    if not m:
        raise ValueError(f'the script has no {pattern}')
    return m.group(1)


def maze(node, script):
    edges = json.loads(one_match(r'const O=new Set\((\[\[.*?\]\])\.map', script))
    start = json.loads(one_match(r'let p=(\[\d+,\d+\])', script))
    goal = [int(one_match(r'if\(p\[0\]==(\d+)&&', script)), int(one_match(r'&&p\[1\]==(\d+)\)', script))]
    size = max(max(e) for e in edges) + 1
    drawn = node.one('svg')
    src_walls = next(p for p in drawn.all('path') if p.attrs.get('id') != 'sol').attrs['d']
    # the source draws the outer square and then every inner wall: ours must be the same set
    inner = set(re.findall(r'M\d+ \d+[vh]20(?!\d)', src_walls.split('z', 1)[1]))
    if inner != set(wall_path(edges, size)):
        raise ValueError('the walls derived from the passages differ from the walls drawn in the source')
    side = node.one('div', 'mz')
    return {
        'size': size,
        'edges': edges,
        'start': start,
        'goal': goal,
        'label': drawn.attrs['aria-label'],
        'title': side.one('h3').text(),
        'intro': side.child_tags('p')[0].text(),
        'padLabel': side.one('div', 'pad').attrs['aria-label'],
        'directions': {b.attrs['data-d']: b.attrs['aria-label'] for b in side.one('div', 'pad').all('button')},
        'ask': side.one('button', 'up').text(),
        'back': one_match(r"up\.textContent=v\?'([^']*)':", script),
        'wall': one_match(r"msg\.textContent='([^']*)';return", script),
        'steps': one_match(r"else msg\.textContent=n\+'([^']*)'", script),
        'arrivedBefore': one_match(r"msg\.textContent='([^']*)'\+n\+", script),
        'arrivedAfter': one_match(r"msg\.textContent='[^']*'\+n\+'([^']*)'", script),
        'revealed': one_match(r"msg\.textContent=v\?'([^']*)':''", script),
    }


def build(path, sage_id):
    tree = Tree()
    tree.feed(path.read_text(encoding='utf-8'))
    root = tree.root
    script = root.one('script').text()
    info = script_voices(script)
    head = root.one('header')

    voices, sugyot = {}, []
    tabs = {t.attrs['aria-controls']: t.text() for t in root.all('button') if t.attrs.get('role') == 'tab'}
    for sec in root.all('section', 'sugya'):
        sid = sec.attrs['id']
        keys = []
        for b in sec.one('div', 'voices').all('button', 'vb'):
            key = b.attrs['data-v']
            voice = {'name': b.one('b').text(), 'sub': b.one('small').text(),
                     'tone': next(c for c in b.classes if c in ('amo', 'ris', 'ach'))}
            url = (info.get(key) or {}).get('url')
            if url:
                voice['sageId'] = SAGE_URL.match(url).group(1)
            if voices.setdefault(key, voice) != voice:
                raise ValueError(f'{path.name}: voice {key} differs between sugyot')
            keys.append(key)
        daf = sec.one('div', 'daf')
        mish = daf.one('div', 'mish')
        chav = sec.one('div', 'chav')
        sugya = {
            'id': sid,
            'tab': tabs[sid],
            'title': sec.one('h2').text(),
            'ref': sec.one('p', 'ref').text(),
            'hint': sec.one('p', 'hint').text(),
            'voiceOrder': keys,
            'top': {'label': mish.one('h3').text(), 'runs': runs(mish.child_tags('p')[0])},
            'side': block(daf.one('div', 'br')),
            'main': block(daf.one('div', 'ty')),
            'steps': [{
                'title': li.one('h4').text(),
                'explain': li.one('p', 'ex').text(),
                'question': li.one('p', 'q').text(),
                'voices': li.attrs['data-v'].split(),
            } for li in chav.all('li', 'step')],
        }
        if len(mish.child_tags('p')) != 1:
            raise ValueError(f'{path.name}: the top of {sid} has more than one paragraph')
        if sec.all('div', 'maze'):
            sugya['maze'] = maze(sec.one('div', 'maze'), script)
        sugyot.append(sugya)

    shelf = root.one('ul', 'shelf')
    books = []
    for li in shelf.child_tags('li'):
        em = li.child_tags('em')
        if em and em[0].text() != OPEN_LABEL:
            raise ValueError(f'{path.name}: an unknown shelf label {em[0].text()}')
        books.append({'title': li.one('b').text(), 'desc': li.one('span').text(), 'open': bool(em)})

    return {
        'id': sage_id,
        'title': head.one('h1').text(),
        'lead': head.one('p', 'lead').text(),
        'life': [{'when': li.one('b').text(), 'what': li.one('span').text()} for li in head.one('ol', 'life').child_tags('li')],
        'shelfTitle': root.one('section', 'shelfs').one('h2').text(),
        'books': books,
        'voices': voices,
        'sugyot': sugyot,
        'sources': [runs(p) for p in root.one('footer').child_tags('p')],
    }


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('source', type=Path, help='the folder of the sample HTML files')
    ap.add_argument('--out', type=Path, default=Path(__file__).resolve().parent.parent / 'content' / 'beit-midrash')
    ap.add_argument('--check', action='store_true', help='write nothing; fail if the files on disk differ')
    args = ap.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    stale = []
    for name, sage_id in FILES.items():
        data = build(args.source / name, sage_id)
        text = json.dumps(data, ensure_ascii=False, indent=1) + '\n'
        target = args.out / f'{sage_id}.json'
        if args.check:
            if not target.exists() or target.read_text(encoding='utf-8') != text:
                stale.append(target.name)
        else:
            target.write_text(text, encoding='utf-8', newline='\n')
        print(f'{sage_id}: {len(data["sugyot"])} sugyot, {sum(len(s["steps"]) for s in data["sugyot"])} steps')
    if stale:
        sys.exit('differs from the source: ' + ', '.join(stale))


if __name__ == '__main__':
    main()

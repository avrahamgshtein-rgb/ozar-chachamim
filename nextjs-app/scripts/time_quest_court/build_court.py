#!/usr/bin/env python3
"""Turn the two renders of render_court.py into the game's files for the Women's Court.

    python build_court.py <work dir> [--scene court|azara] [--check]

Reads <work dir>/day-beauty.png, night-beauty.png, day-pos.npy, day-cam.json and _prims.json and writes, into
public/time-quest/court/: day.webp and night.webp (the 4x render box-filtered down and snapped to 64 colours each,
lossless), depth.png (how far into the picture every pixel is, 16 bits in the red and green channels) and court.json
(the walk grid, where things stand, and how to read the depth). Deterministic for the same renders.

The walk grid is made from the plan of the model, not from the picture: a cell is floor when its centre, carried
back to the court's floor, is inside the court and clear of everything that stands on it. So the traveller can walk
behind a wall he cannot be seen through, and the depth map is what hides him there.
"""
import json, math, os, sys
from collections import deque
import numpy as np
from PIL import Image, ImageEnhance, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(os.path.dirname(os.path.dirname(HERE)), 'public', 'time-quest', 'court')
CELL, COLOURS, FLOOR = 8, 64, 6.0
COURT = (192.0, 327.0, -67.5, 67.5)       # the court inside its walls, amot (Middot 2:5: 135 by 135)
CLEAR = 1.6                               # amot kept between the traveller's feet and anything standing
REACH = 12.0                              # how high above the floor a thing still blocks a walker, amot
DEPTH_SCALE, DEPTH_EPS, FAR = 64, 38, 65535
SPOTS = {                                 # where the court's own places are, amot; each goes to the nearest floor cell
    'exit': (321, 0), 'steps': (212, 0), 'balcony': (262, 52),
    'lamp1': (247, -19), 'lamp2': (247, 13), 'lamp3': (283, -19), 'lamp4': (283, 13),
    'nazir': (306, -47), 'wood': (318, 40), 'lepers': (218, 40), 'oil': (214, -40),
}
SPAWN = (300, 6)
# The second scene: the Court of Israel (Middot 2:6: 135 amot long, 11 wide), the strip inside the Nicanor Gate from
# which the altar and the Heichal are seen. Its floor is 7.5 amot above the Women's Court (fifteen steps of half an amah).
SCENES = {
    'court': dict(tags=('day', 'night'), out='court', file='court.json', floor=6.0, area=(192.0, 327.0, -67.5, 67.5), clear=1.6,
                  spots=SPOTS, spawn=SPAWN, look=(111, 0, 56), bowls=True),
    'azara': dict(tags=('azara-day', 'azara-night'), out='azara', file='azara.json', floor=13.5, area=(178.4, 187.0, -45.5, 67.5), clear=.1,
                  spots={'laver': (182.5, -35), 'ramp': (182.5, -22), 'exit': (182.5, -10), 'heichal': (182.5, 7),
                         'altar': (182.5, 20), 'duchan': (182.5, 33)},
                  spawn=(182.5, -2), look=(111, 0, 92), bowls=False),
}

def picture(path, sat):
    im = Image.open(path).convert('RGBA'); bg = Image.new('RGBA', im.size, (120, 110, 84, 255)); bg.alpha_composite(im)
    small = bg.convert('RGB').resize((im.width // 4, im.height // 4), Image.BOX)
    small = ImageEnhance.Color(small).enhance(sat).filter(ImageFilter.UnsharpMask(radius=1, percent=60, threshold=2))
    return small.quantize(COLOURS, method=Image.MEDIANCUT, dither=Image.NONE).convert('RGB')

def main(work, check, scene='court'):
    global OUT, FLOOR, COURT, CLEAR, SPOTS, SPAWN
    SC = SCENES[scene]; DAY, NIGHT = SC['tags']
    OUT = os.path.join(os.path.dirname(OUT), SC['out']); FLOOR, COURT, CLEAR, SPOTS, SPAWN = SC['floor'], SC['area'], SC['clear'], SC['spots'], SC['spawn']
    cam = json.load(open(os.path.join(work, DAY + '-cam.json'))); pos = np.load(os.path.join(work, DAY + '-pos.npy'))
    prims = json.load(open(os.path.join(work, DAY + '-prims.json')))['prims']
    R, U, Dv, AT = (np.array(cam[k], float) for k in ('right', 'up', 'view_dir', 'at')); PPA, W, H = cam['ppa'], cam['w'], cam['h']
    assert pos.shape == (H, W, 3) and W % CELL == 0 and H % CELL == 0
    hdir = Dv[:2] / np.linalg.norm(Dv[:2])
    def screen(p): q = np.array(p, float) - AT; return float(W / 2 + q @ R * PPA), float(H / 2 - q @ U * PPA)
    A = np.array([[R[0], R[1]], [U[0], U[1]]])
    def floor_at(sx, sy):                 # the point of the court's floor a screen point shows
        q = np.linalg.solve(A, np.array([(sx - W / 2) / PPA, (H / 2 - sy) / PPA - U[2] * (FLOOR - AT[2])])); return AT[:2] + q
    # depth: distance into the picture along the ground, the same measure for the scene and for a walker's feet
    g = pos[..., 0] * hdir[0] + pos[..., 1] * hdir[1]; gmin = float(np.nanmin(g))
    d16 = np.where(np.isnan(g), FAR, np.clip(np.round((g - gmin) * DEPTH_SCALE), 0, FAR - 1)).astype(np.uint16)
    foot = lambda sy: (floor_at(W / 2, sy) @ hdir - gmin) * DEPTH_SCALE
    k1 = foot(1) - foot(0); k0 = foot(0)
    # obstacles in plan
    obs = []
    for k, lo, hi, m in prims:
        if hi[2] <= FLOOR + .3 or lo[2] >= FLOOR + REACH: continue
        if hi[0] < COURT[0] - 3 or lo[0] > COURT[1] + 3 or hi[1] < COURT[2] - 3 or lo[1] > COURT[3] + 3: continue
        obs.append((k != 'b', lo[0], lo[1], hi[0], hi[1]))
    def clear(x, y):
        if not (COURT[0] + CLEAR < x < COURT[1] - CLEAR and COURT[2] + CLEAR < y < COURT[3] - CLEAR): return False
        for rnd, x0, y0, x1, y1 in obs:
            if rnd:
                if math.hypot(x - (x0 + x1) / 2, y - (y0 + y1) / 2) < (x1 - x0) / 2 + CLEAR: return False
            elif x0 - CLEAR < x < x1 + CLEAR and y0 - CLEAR < y < y1 + CLEAR: return False
        return True
    cols, rows = W // CELL, H // CELL
    walk = np.zeros((rows, cols), np.uint8)
    for cy in range(rows):
        for cx in range(cols):
            x, y = floor_at(cx * CELL + CELL / 2, cy * CELL + CELL / 2); walk[cy, cx] = clear(x, y)
    def cell_of(p): sx, sy = screen((p[0], p[1], FLOOR)); return int(sx // CELL), int(sy // CELL)
    def nearest(p, among, ok=lambda cell: True):
        cx, cy = cell_of(p)
        best = min(((x - cx) ** 2 + (y - cy) ** 2, x, y) for y in range(rows) for x in range(cols) if among[y, x] and ok((x, y)))
        assert best[0] <= 12 ** 2, ('no floor near', p, best); return [best[1], best[2]]
    spawn = nearest(SPAWN, walk); seen = np.zeros_like(walk); seen[spawn[1], spawn[0]] = 1; queue = deque([tuple(spawn)])
    while queue:
        cx, cy = queue.popleft()
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            nx, ny = cx + dx, cy + dy
            if 0 <= nx < cols and 0 <= ny < rows and walk[ny, nx] and not seen[ny, nx]: seen[ny, nx] = 1; queue.append((nx, ny))
    walk = seen                                                     # only what can be reached on foot is floor
    # A place the child is sent to must be one where he is seen whole: the box a figure fills when his feet are on the
    # cell's centre (19 px wide, 29 rows up from the ground line under his feet) holds no pixel nearer than he is.
    whole = np.zeros_like(walk)
    for cy in range(rows):
        for cx in range(cols):
            if not walk[cy, cx]: continue
            fx, fy = cx * CELL + CELL // 2, cy * CELL + CELL // 2
            box = d16[max(0, fy - 28):fy + 2, max(0, fx - 9):fx + 10].astype(float)
            whole[cy, cx] = not np.any(box < k0 + k1 * (fy + 1) - DEPTH_EPS)
    if os.environ.get('COURT_DEBUG'):
        for nm, g in (('walk', walk), ('whole', whole)):
            pts = [floor_at(cx * CELL + 4, cy * CELL + 4) for cy in range(rows) for cx in range(cols) if g[cy, cx]]
            print(nm, len(pts), sorted(round(float(q[1])) for q in pts))
    # Places a child can tell apart: each on the nearest such cell that is 24 px from the places already set, and the
    # arrival point 12 px clear of every one of them (the touch range of a marker is 11).
    apart = lambda a, b: math.hypot(a[0] - b[0], a[1] - b[1]) * CELL
    spots = {}
    for name, p in SPOTS.items(): spots[name] = nearest(p, whole, lambda c: all(apart(c, o) >= 24 for o in spots.values()))
    spawn = nearest(SPAWN, whole, lambda c: all(apart(c, o) >= 12 for o in spots.values()))
    px = lambda p: [round(v) for v in screen(p)]
    bowls = [p for p in prims if p[3] == 'gold' and p[0] == 'c' and abs(p[1][2] - 53.5) < .1 and COURT[0] < p[1][0] < COURT[1] and SC['bowls']]
    stands = sorted({(round((lo[0] + hi[0]) / 8) * 4, round((lo[1] + hi[1]) / 8) * 4) for k, lo, hi, m in bowls if True})
    fires = [p for p in prims if p[3] == 'fire' and p[1][2] < 40]
    groups = {}
    for k, lo, hi, m in fires: groups.setdefault((round((lo[0] + hi[0]) / 2 / 6), round((lo[1] + hi[1]) / 2 / 6)), []).append(((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, hi[2]))
    doc = {
        'version': 1, 'cell': CELL, 'world': [W, H], 'cols': cols, 'rows': rows,
        'art': {'day': 'day.webp', 'night': 'night.webp'},
        'depth': {'file': 'depth.png', 'far': FAR, 'eps': DEPTH_EPS, 'foot': [round(k0, 3), round(k1, 5)]},
        'mask': ''.join(str(int(v)) for v in walk.flatten()), 'spawn': spawn, 'spots': spots,
        'look': px(SC['look']),                                   # the opening of the Ulam: where the camera rises to
        'flames': [px(((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, hi[2] + 1.4)) for k, lo, hi, m in bowls],
        'altar': [px((sum(a for a, b, c in v) / len(v), sum(b for a, b, c in v) / len(v), max(c for a, b, c in v) - 1.5)) for v in groups.values()],
        'smoke': px((149, 2.5, 28)),
    }
    day, night = picture(os.path.join(work, DAY + '-beauty.png'), 1.2), picture(os.path.join(work, NIGHT + '-beauty.png'), 1.15)
    assert day.size == night.size == (W, H)
    dep = np.zeros((H, W, 3), np.uint8); dep[..., 0] = d16 >> 8; dep[..., 1] = d16 & 255
    # the depth of a floor pixel must be what the game computes for feet standing on it
    ys, xs = np.nonzero(np.abs(pos[..., 2] - FLOOR) < .05); err = np.abs(d16[ys, xs].astype(float) - (k0 + k1 * (ys + .5)))
    report = dict(floor_cells=int(walk.sum()), whole_cells=int(whole.sum()), spots=spots, spawn=spawn, flames=len(doc['flames']), altar=len(doc['altar']), stands=len(stands),
                  floor_depth_error_max=round(float(err.max()), 1), depth_range=[int(d16[d16 < FAR].min()), int(d16[d16 < FAR].max())])
    text = json.dumps(doc, ensure_ascii=False, separators=(',', ':'))
    if check:
        old = open(os.path.join(OUT, SC['file']), encoding='utf-8').read()
        same = old == text and np.array_equal(np.array(Image.open(os.path.join(OUT, 'day.webp')).convert('RGB')), np.array(day)) \
            and np.array_equal(np.array(Image.open(os.path.join(OUT, 'night.webp')).convert('RGB')), np.array(night)) \
            and np.array_equal(np.array(Image.open(os.path.join(OUT, 'depth.png')).convert('RGB')), dep)
        print('check:', 'same' if same else 'DIFFERENT'); sys.exit(0 if same else 1)
    os.makedirs(OUT, exist_ok=True)
    day.save(os.path.join(OUT, 'day.webp'), lossless=True, method=6); night.save(os.path.join(OUT, 'night.webp'), lossless=True, method=6)
    Image.fromarray(dep).save(os.path.join(OUT, 'depth.png'), optimize=True)
    open(os.path.join(OUT, SC['file']), 'w', encoding='utf-8', newline='\n').write(text)
    report['bytes'] = {f: os.path.getsize(os.path.join(OUT, f)) for f in ('day.webp', 'night.webp', 'depth.png', SC['file'])}
    print(json.dumps(report, ensure_ascii=False))
    # a picture for the eye: the floor and the spots over the day picture
    over = day.resize((W * 2, H * 2), Image.NEAREST).convert('RGBA'); px_ = over.load()
    for cy in range(rows):
        for cx in range(cols):
            if walk[cy, cx]:
                for yy in range(cy * 16 + 5, cy * 16 + 11):
                    for xx in range(cx * 16 + 5, cx * 16 + 11): px_[xx, yy] = (40, 200, 255, 255)
    for name, (cx, cy) in list(spots.items()) + [('spawn', spawn)]:
        for yy in range(cy * 16 + 2, cy * 16 + 14):
            for xx in range(cx * 16 + 2, cx * 16 + 14): px_[xx, yy] = (255, 40, 160, 255)
    for x, y in doc['flames'] + doc['altar'] + [doc['look'], doc['smoke']]:
        for t in range(-3, 4): px_[max(0, min(W * 2 - 1, x * 2 + t)), max(0, min(H * 2 - 1, y * 2))] = (0, 255, 0, 255)
    over.convert('RGB').save(os.path.join(work, SC['out'] + '-overlay.png'))

if __name__ == '__main__':
    main(sys.argv[1], '--check' in sys.argv, sys.argv[sys.argv.index('--scene') + 1] if '--scene' in sys.argv else 'court')

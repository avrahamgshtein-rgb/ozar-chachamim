#!/usr/bin/env python3
"""Build public/time-quest/maps.json: a per-scene walkable grid for the Time Quest game.

Run from anywhere:
    py -3 nextjs-app/scripts/build_time_quest_maps.py [--overlay DIR] [--check]

For every scene (retro-v2/<art>.webp, resized to 640x360) the mask is grown from a
hand-placed seed polyline (grid units of a 24x13.5 grid) by region growing in CIE Lab
over an 80x45 grid of 8x8 pixel cells (median Lab + local edge energy per cell), then
cleaned, hard-bordered and checked. Points of interest are placed programmatically.
Output is deterministic. Never hand-edit maps.json: change the seeds or thresholds here.
"""
import argparse
import heapq
import json
import math
import os
import sys
from collections import deque

import numpy as np
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
APP = os.path.dirname(HERE)
ART_DIR = os.path.join(APP, 'public', 'time-quest', 'retro-v2')
OUT = os.path.join(APP, 'public', 'time-quest', 'maps.json')

W, H = 640, 360
CELL = 8
COLS, ROWS = W // CELL, H // CELL  # 80 x 45
MAX_BYTES = 400 * 1024

# Station order 1..11: (period, art file)
SCENES = [
    ('patriarchs', 'tents'),
    ('exodus', 'sea'),
    ('judges', 'orchard'),
    ('kings', 'hill-city'),
    ('second-temple', 'scroll-quarter'),
    ('tannaim', 'galilee'),
    ('amoraim', 'babylonia'),
    ('geonim', 'geonim'),
    ('rishonim', 'fustat'),
    ('acharonim', 'safed'),
    ('modern', 'jerusalem'),
]

# Seed polylines of the previous game, grid units of a 24 x 13.5 grid over 640 x 360.
SEEDS = {
    'patriarchs': [[6, 4], [6, 5], [9, 6], [12, 8], [16, 9], [20, 10], [22, 11]],
    'exodus': [[6, 4], [6, 5], [8, 6], [12, 8], [16, 9], [20, 9], [22, 11]],
    'judges': [[7, 3], [7, 4], [10, 6], [13, 7], [17, 8], [21, 9], [22, 10]],
    'kings': [[4, 4], [6, 4], [9, 6], [13, 8], [17, 9], [21, 10], [22, 10]],
    'second-temple': [[5, 4], [7, 5], [10, 6], [13, 7], [17, 8], [21, 10], [22, 11]],
    'tannaim': [[7, 4], [9, 5], [12, 6], [15, 8], [18, 9], [21, 10], [22, 10]],
    'amoraim': [[5, 4], [3, 5], [4, 6], [8, 7], [12, 8], [17, 9], [20, 10], [21, 11]],
    'geonim': [[6, 4], [7, 5], [10, 6], [13, 8], [16, 9], [19, 10], [22, 11]],
    'rishonim': [[7, 5], [9, 6], [13, 8], [16, 9], [19, 10], [22, 11]],
    'acharonim': [[4, 4], [6, 5], [10, 7], [13, 8], [17, 9], [20, 10], [22, 12]],
    'modern': [[6, 4], [7, 5], [11, 7], [14, 8], [18, 9], [21, 10], [22, 11]],
}

# Polylines re-traced in CELL coordinates (80 x 45) where the old seeds sit on grass/trees instead of the
# painted road; they replace SEEDS for that scene. {period: [[cx, cy], ...]}
TRACE_CELLS = {
    'judges': [[22, 14], [21, 17], [25, 21], [31, 24], [38, 27], [45, 30], [55, 32], [65, 34], [72, 37], [75, 40]],
    'second-temple': [[17, 15], [23, 19], [31, 23], [40, 26], [50, 29], [58, 32], [65, 35], [72, 39]],
    'tannaim': [[20, 16], [24, 19], [30, 24], [40, 27], [50, 30], [60, 33], [69, 36], [74, 38]],
    'amoraim': [[19, 13], [13, 16], [9, 19], [11, 22], [20, 24], [30, 26], [44, 29], [56, 30], [64, 33], [70, 36], [73, 37]],
    'geonim': [[19, 16], [25, 19], [30, 22], [40, 25], [50, 28], [60, 32], [67, 35], [72, 37]],
    'rishonim': [[19, 16], [25, 20], [32, 24], [40, 26], [50, 28], [60, 31], [68, 35], [73, 38]],
    'acharonim': [[15, 16], [22, 19], [30, 23], [40, 26], [50, 28], [58, 31], [66, 34], [72, 38]],
    'modern': [[18, 15], [22, 19], [30, 22], [38, 24], [46, 26], [55, 28], [62, 31], [69, 34], [74, 37]],
}

# Seed edits after looking at the pictures: {period: {index: None (drop) | [gx, gy] (move)}}.
SEED_EDITS = {}

# Cells the growth took that the painting shows as something to climb on, not stand on (a plinth, a wall
# top, a roof): {period: [[x0, y0, x1, y1], ...]}, inclusive cell rectangles, removed after growth.
CUT = {
    # the mosaic court's low bench wall (its end cap) and the cypress at its east corner
    'tannaim': [[27, 16, 30, 16], [33, 14, 34, 18]],
    # the library's pillar and lectern stand on the court's far edge (row 13); the stone block beside the sandy steps
    'geonim': [[19, 13, 27, 13], [49, 23, 51, 25]],
    # the two pedestals that carry the braziers below the Temple steps: the growth took their faces for floor
    # (and the tops and faces of the low stepped wall along the lane, x 26-34, y 13-17)
    'second-temple': [[18, 11, 21, 14], [22, 11, 25, 14], [31, 7, 36, 11], [26, 16, 31, 17], [31, 13, 34, 17]],
}

# Paved ground the painting shows beside the road that the road's own growth refuses (round 24).
# The growth starts on the lane's grass and stops at the stone's hue, so in the three narrow streets
# (second-temple, tannaim, geonim) the child walked a corridor a few cells across through a whole town.
# Each entry is a seed polyline in CELL coordinates that runs from the road into one plaza or terrace,
# grown on its own (its own reference colour, its own limits) and added to the road's region.
# {period: [dict(seeds=[[cx, cy], ...], radius=, dist=, edge=), ...]}
# radius > 0 makes the polyline itself a stretch of floor (r cells to each side, always accepted); dist=0 grows
# nothing beyond it. Every entry was placed after looking at the painting (see --overlay, QUEST_SEEDS=1 draws them).
EXTRA = {
    'second-temple': [
        # the paved court below the Temple steps, up to the foot of the stairs
        dict(seeds=[[17, 16], [22, 16], [26, 14], [29, 14]], radius=1, dist=0),
        # the stairs themselves and the landing at the door
        dict(seeds=[[28, 13], [28, 10]], radius=1, dist=0),
        dict(seeds=[[27, 9], [30, 9]], radius=0, dist=0),
        # the sand right of the stairs, under the third pedestal
        dict(seeds=[[30, 12], [36, 12]], radius=0, dist=0),
    ],
    'tannaim': [
        # the mosaic court: its long diagonal and the way in from the road's top end
        dict(seeds=[[19, 15], [21, 14], [22, 13]], radius=1, dist=0),
        dict(seeds=[[23, 13], [27, 14], [30, 14], [34, 15]], radius=2, dist=0),
        dict(seeds=[[31, 10], [29, 13], [28, 14]], radius=1, dist=0),
        dict(seeds=[[22, 12], [26, 11], [31, 10]], radius=1, dist=0),
    ],
    'geonim': [
        # the paved court in front of the library, from the road's top end
        dict(seeds=[[19, 16], [20, 15], [23, 14], [26, 14]], radius=1, dist=0),
        # the sandy steps that climb from the lane to the cobbles under the tree
        dict(seeds=[[46, 24], [49, 23]], radius=1, dist=0),
        # the cobbles under the tree, beside the lane
        dict(seeds=[[58, 28], [58, 27], [61, 27]], radius=0, dist=0),
        dict(seeds=[[54, 27], [54, 26], [56, 26]], radius=0, dist=0),
        dict(seeds=[[60, 27], [60, 24]], radius=0, dist=0),
        dict(seeds=[[59, 27], [59, 25]], radius=0, dist=0),
    ],
}

# Global growth parameters; PARAMS overrides per scene.
DEFAULTS = dict(
    dist=24.0,      # max Lab distance to the running median of the region
    edge=14.0,       # max edge energy (mean |Laplacian of L| in the cell)
    lweight=1.0,    # weight of the L channel in the distance (chroma channels weigh 1)
    hole=6,         # blocked holes smaller than this many cells are filled
    open_=0,        # >0: binary opening radius to cut thin leaks (cells)
    wide_dist=34.0,  # >0: second, looser growth (dist) whose open blobs (see wide_open) join the road as pockets
    wide_edge=22.0, # edge limit of the looser growth
    wide_open=1,    # opening iterations that a blob of the looser growth must survive (a cross, 2 = ~5 cells across)
    seed_radius=0,  # grow also needs seeds; dilate seeds by this many cells (always accepted)
)
PARAMS = {
    # beach: the surf's foam and the nets/baskets under the palm must stay out
    'exodus': dict(dist=20.0, edge=12.0, wide_dist=26.0, wide_edge=16.0),
    # pale lanes between hedges / sandstone walls: the default looser growth runs up the walls and over lavender
    'tannaim': dict(edge=12.0, wide_dist=0.0),
    'acharonim': dict(wide_dist=30.0, wide_edge=18.0, wide_open=2),
    'modern': dict(wide_dist=0.0),
}

# Hard border: the top 4 rows, outermost column each side, bottom row.
BORDER_TOP, BORDER_BOTTOM, BORDER_SIDE = 4, 1, 1

# POI overrides (grid cells) when the programmatic pick is wrong after looking: {period: {name: [x, y]}}
POI_OVERRIDES = {
    # the picked corner (76, 39) is a roof-like terrace beyond the road's bend: enter on the road itself
    'amoraim': {'spawn': [72, 37]},
    # the picked guide stands in the middle of the Temple court and its 44 px ring takes the whole court from the
    # sages; at the court's west corner (beside the cypress) the ring leaves the court to them
    'second-temple': {'guide': [17, 16]},
    # likewise in the library's court
    'geonim': {'guide': [25, 15]},
}


# ---------------------------------------------------------------- colour

def srgb_to_lab(rgb):
    """rgb uint8 (...,3) -> Lab float (...,3), D65."""
    c = rgb.astype(np.float64) / 255.0
    c = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
    m = np.array([[0.4124564, 0.3575761, 0.1804375],
                  [0.2126729, 0.7151522, 0.0721750],
                  [0.0193339, 0.1191920, 0.9503041]])
    xyz = c @ m.T
    xyz = xyz / np.array([0.95047, 1.0, 1.08883])
    d = 6.0 / 29.0
    f = np.where(xyz > d ** 3, np.cbrt(xyz), xyz / (3 * d * d) + 4.0 / 29.0)
    L = 116.0 * f[..., 1] - 16.0
    a = 500.0 * (f[..., 0] - f[..., 1])
    b = 200.0 * (f[..., 1] - f[..., 2])
    return np.stack([L, a, b], axis=-1)


def load_cells(art):
    img = Image.open(os.path.join(ART_DIR, art + '.webp')).convert('RGB')
    resized = img.size != (W, H)
    if resized:
        img = img.resize((W, H), Image.LANCZOS)
    rgb = np.asarray(img)
    lab = srgb_to_lab(rgb)
    L = lab[..., 0]
    # Laplacian of L (reflect padding)
    p = np.pad(L, 1, mode='reflect')
    lap = np.abs(4 * p[1:-1, 1:-1] - p[:-2, 1:-1] - p[2:, 1:-1] - p[1:-1, :-2] - p[1:-1, 2:])
    blocks = lab.reshape(ROWS, CELL, COLS, CELL, 3).transpose(0, 2, 1, 3, 4).reshape(ROWS, COLS, CELL * CELL, 3)
    med = np.median(blocks, axis=2)
    edge = lap.reshape(ROWS, CELL, COLS, CELL).transpose(0, 2, 1, 3).reshape(ROWS, COLS, -1).mean(axis=2)
    return img, med, edge, resized


# ---------------------------------------------------------------- seeds

def seed_points(period):
    if period in TRACE_CELLS:
        # cell centre -> 24 x 13.5 grid units, so every consumer sees one coordinate system
        return [[(c[0] + 0.5) * CELL / (W / 24.0) - 0.5, (c[1] + 0.5) * CELL / (H / 13.5) - 0.5] for c in TRACE_CELLS[period]]
    pts = [list(map(float, p)) for p in SEEDS[period]]
    edits = SEED_EDITS.get(period, {})
    out = []
    for i, p in enumerate(pts):
        if i in edits:
            if edits[i] is None:
                continue
            p = list(map(float, edits[i]))
        out.append(p)
    return out


def grid_to_cell(g):
    cx = int(math.floor((g[0] + 0.5) * (W / 24.0) / CELL))
    cy = int(math.floor((g[1] + 0.5) * (H / 13.5) / CELL))
    return min(max(cx, 0), COLS - 1), min(max(cy, 0), ROWS - 1)


def raster_polyline(period, pts=None):
    cells = []
    seen = set()
    if pts is None:
        pts = [grid_to_cell(p) for p in seed_points(period)]
    else:
        pts = [tuple(p) for p in pts]
    for (x0, y0), (x1, y1) in zip(pts, pts[1:] if len(pts) > 1 else []):
        n = max(abs(x1 - x0), abs(y1 - y0), 1) * 2
        for k in range(n + 1):
            t = k / n
            c = (int(round(x0 + (x1 - x0) * t)), int(round(y0 + (y1 - y0) * t)))
            if c not in seen:
                seen.add(c)
                cells.append(c)
    for c in pts:
        if c not in seen:
            seen.add(c)
            cells.append(c)
    return cells


# ---------------------------------------------------------------- mask

def neighbours4(x, y):
    if x > 0:
        yield x - 1, y
    if x < COLS - 1:
        yield x + 1, y
    if y > 0:
        yield x, y - 1
    if y < ROWS - 1:
        yield x, y + 1


def border_mask():
    m = np.ones((ROWS, COLS), dtype=bool)
    m[:BORDER_TOP, :] = False
    m[ROWS - BORDER_BOTTOM:, :] = False
    m[:, :BORDER_SIDE] = False
    m[:, COLS - BORDER_SIDE:] = False
    return m


def components(mask, value=True):
    """4-connected components of cells == value -> list of lists of (x, y)."""
    seen = np.zeros_like(mask, dtype=bool)
    comps = []
    for y in range(ROWS):
        for x in range(COLS):
            if mask[y, x] != value or seen[y, x]:
                continue
            q = deque([(x, y)])
            seen[y, x] = True
            comp = []
            while q:
                cx, cy = q.popleft()
                comp.append((cx, cy))
                for nx, ny in neighbours4(cx, cy):
                    if mask[ny, nx] == value and not seen[ny, nx]:
                        seen[ny, nx] = True
                        q.append((nx, ny))
            comps.append(comp)
    return comps


def opening(mask, r):
    from scipy import ndimage
    st = ndimage.generate_binary_structure(2, 1)
    return ndimage.binary_opening(mask, structure=st, iterations=r)


def grow(period, med, edge, seeds, p=None, dist=None, edge_max=None):
    if p is None:
        p = dict(DEFAULTS)
        p.update(PARAMS.get(period, {}))
    dist = p['dist'] if dist is None else dist
    edge_max = p['edge'] if edge_max is None else edge_max
    ok = border_mask()
    seeds = [c for c in seeds if ok[c[1], c[0]]]
    if not seeds:
        raise SystemExit('%s: no seed inside the allowed area' % period)
    # reference colour: median of the seed cells that agree with the others (robust to a stray seed)
    sl = np.array([med[y, x] for x, y in seeds])
    ref = np.median(sl, axis=0)
    wvec = np.array([p['lweight'], 1.0, 1.0])
    d0 = np.sqrt((((sl - ref) * wvec) ** 2).sum(axis=1))
    good = d0 <= max(dist, np.percentile(d0, 75))
    ref = np.median(sl[good], axis=0)

    region = np.zeros((ROWS, COLS), dtype=bool)
    heap = []
    for x, y in seeds:
        region[y, x] = True
    acc = [med[y, x] for x, y in seeds]
    for x, y in seeds:
        for nx, ny in neighbours4(x, y):
            if ok[ny, nx] and not region[ny, nx]:
                heapq.heappush(heap, (0.0, ny, nx))
    run = ref.copy()
    added = 0
    queued = set()
    while heap:
        d, y, x = heapq.heappop(heap)
        if region[y, x]:
            continue
        dd = math.sqrt((((med[y, x] - run) * wvec) ** 2).sum())
        if dd > dist or edge[y, x] > edge_max:
            continue
        region[y, x] = True
        acc.append(med[y, x])
        added += 1
        if added % 16 == 0:
            run = np.median(np.array(acc), axis=0)
        for nx, ny in neighbours4(x, y):
            if ok[ny, nx] and not region[ny, nx]:
                dn = math.sqrt((((med[ny, nx] - run) * wvec) ** 2).sum())
                if dn <= dist and edge[ny, nx] <= edge_max:
                    heapq.heappush(heap, (dn, ny, nx))
    return region, p


def clean(region, seeds, p):
    ok = border_mask()
    m = region & ok
    if p['open_'] > 0:
        o = opening(m, p['open_'])
        # keep seed cells even when opening would cut them
        for x, y in seeds:
            if m[y, x]:
                o[y, x] = True
        m = o
    # fill small blocked holes (not touching the grid edge region)
    for comp in components(m, value=False):
        if len(comp) < p['hole'] and all(0 < x < COLS - 1 and 0 < y < ROWS - 1 for x, y in comp):
            for x, y in comp:
                m[y, x] = True
    m &= ok
    # keep only the 4-connected component holding the most seed cells
    best, best_n = None, -1
    sset = set(seeds)
    for comp in components(m, value=True):
        n = sum(1 for c in comp if c in sset)
        if n > best_n or (n == best_n and best is not None and len(comp) > len(best)):
            best, best_n = comp, n
    out = np.zeros_like(m)
    for x, y in best:
        out[y, x] = True
    return out


# ---------------------------------------------------------------- POIs

def bfs(mask, start):
    dist = -np.ones((ROWS, COLS), dtype=np.int32)
    par = {}
    dist[start[1], start[0]] = 0
    q = deque([start])
    while q:
        x, y = q.popleft()
        for nx, ny in neighbours4(x, y):
            if mask[ny, nx] and dist[ny, nx] < 0:
                dist[ny, nx] = dist[y, x] + 1
                par[(nx, ny)] = (x, y)
                q.append((nx, ny))
    return dist, par


def nbr_count(mask, x, y, r):
    y0, y1 = max(0, y - r), min(ROWS, y + r + 1)
    x0, x1 = max(0, x - r), min(COLS, x + r + 1)
    return int(mask[y0:y1, x0:x1].sum())


def nearest_walkable(mask, c, rmax=30):
    best = None
    for y in range(ROWS):
        for x in range(COLS):
            if mask[y, x]:
                d = (x - c[0]) ** 2 + (y - c[1]) ** 2
                if best is None or d < best[0]:
                    best = (d, x, y)
    return (best[1], best[2])


def place_pois(period, mask, seed_cells):
    ys, xs = np.nonzero(mask)
    cells = list(zip(xs.tolist(), ys.tolist()))
    # spawn: walkable cell with the greatest x among those near the end of the polyline
    end = seed_cells[-1]
    near_end = [c for c in cells if (c[0] - end[0]) ** 2 + (c[1] - end[1]) ** 2 <= 25 and nbr_count(mask, c[0], c[1], 2) >= 15]
    near_end = near_end or cells
    spawn = max(near_end, key=lambda c: (c[0] - 0.3 * abs(c[1] - end[1]), -c[1], c[0]))
    dist, par = bfs(mask, spawn)

    # guide: open ground near the start (far end) of the road, >= 20 BFS from spawn
    start = seed_cells[0]
    cand = [c for c in cells if dist[c[1], c[0]] >= 20 and (c[0] - start[0]) ** 2 + (c[1] - start[1]) ** 2 <= 100]
    if not cand:
        cand = [c for c in cells if dist[c[1], c[0]] >= 20]
    def gscore(c):
        n = nbr_count(mask, c[0], c[1], 2)
        far = dist[c[1], c[0]]
        return (n, far)
    # prefer fully open neighbourhoods, then the farthest from spawn
    top = max(nbr_count(mask, c[0], c[1], 2) for c in cand)
    cand2 = [c for c in cand if nbr_count(mask, c[0], c[1], 2) >= min(top, 23)]
    guide = max(cand2, key=lambda c: (dist[c[1], c[0]], c[0] * -1))

    # road between spawn and guide: shortest path
    path = [guide]
    while path[-1] != spawn:
        path.append(par[path[-1]])
    path.reverse()
    n = len(path)
    pois = {'guide': guide}
    chosen = [spawn, guide]

    def far_enough(c, others, d):
        return all((c[0] - o[0]) ** 2 + (c[1] - o[1]) ** 2 >= d * d for o in others)

    for name, frac in (('object', 0.25), ('lore', 0.5), ('clue', 0.75)):
        k = int(round(frac * (n - 1)))
        best = None
        for off in range(0, n):
            for kk in (k - off, k + off):
                if 0 <= kk < n:
                    c = path[kk]
                    if far_enough(c, chosen, 6) and nbr_count(mask, c[0], c[1], 1) >= 6:
                        best = c
                        break
            if best:
                break
        pois[name] = best or path[k]
        chosen.append(pois[name])

    # Finds: a side discovery is worth straying for only if reaching it really is a
    # detour. Measure it as a walk, not as distance from a straight line: a cell on a
    # bend of the main road can sit far from the line and cost nothing to visit.
    # detour(c) = walk(spawn -> c) + walk(c -> guide) - walk(spawn -> guide), in cells.
    gx, gy = guide
    dist_g, _ = bfs(mask, guide)
    straight = float(dist[gy, gx])
    def detour(c):
        a, b = float(dist[c[1], c[0]]), float(dist_g[c[1], c[0]])
        if a < 0 or b < 0:
            return -1.0
        return a + b - straight
    def fscore(c):
        return detour(c)
    pool = [c for c in cells if nbr_count(mask, c[0], c[1], 1) >= 6
            and dist[c[1], c[0]] >= 20 and math.hypot(c[0] - gx, c[1] - gy) >= 6]
    # Five of the eleven streets are a single corridor, where every cell lies on a
    # shortest path and no detour exists. There the second find is pushed as far
    # from the first as the street allows, so the pair still covers the walk
    # instead of sitting a few steps apart.
    spread = None
    for name in ('find1', 'find2'):
        cs = [c for c in pool if far_enough(c, chosen, 8)]
        if not cs:
            cs = [c for c in pool if far_enough(c, chosen, 4)]
        if not cs:
            cs = pool or cells  # verify() will flag the spacing
        def score(c, _s=spread):
            apart = float(_s[c[1], c[0]]) if _s is not None and _s[c[1], c[0]] >= 0 else 0.0
            return (fscore(c) + 0.2 * apart, c[1], c[0])
        best = max(cs, key=score)
        pois[name] = best
        chosen.append(best)
        if spread is None:
            spread, _ = bfs(mask, best)

    for k, v in POI_OVERRIDES.get(period, {}).items():
        if k == 'spawn':
            spawn = tuple(v)
        else:
            pois[k] = tuple(v)
    pois['_detour'] = {k: round(detour(pois[k]), 1) for k in ('find1', 'find2')}
    return spawn, pois


# ---------------------------------------------------------------- build / check

def build_scene(period, art):
    img, med, edge, resized = load_cells(art)
    seed_cells = raster_polyline(period)
    region, p = grow(period, med, edge, seed_cells)
    if p['wide_dist'] > 0:
        # pockets: blobs of a looser growth that are open enough (survive an opening) and touch the road region
        from scipy import ndimage
        wide, _ = grow(period, med, edge, seed_cells, p=p, dist=p['wide_dist'], edge_max=p['wide_edge'])
        wide &= border_mask()
        blobs = ndimage.binary_opening(wide, structure=ndimage.generate_binary_structure(2, 1), iterations=p['wide_open'])
        region = region | blobs
    extras = []
    for ex in EXTRA.get(period, []):
        cells = raster_polyline(period, ex['seeds'])
        r = ex.get('radius', 0)
        if r > 0:
            # a seed that is itself a stretch of floor, r cells to each side of the polyline (always accepted)
            fat = set()
            for x, y in cells:
                for dy in range(-r, r + 1):
                    for dx in range(-r, r + 1):
                        if dx * dx + dy * dy <= r * r + 1 and 0 <= x + dx < COLS and 0 <= y + dy < ROWS:
                            fat.add((x + dx, y + dy))
            cells = sorted(fat)
        if ex.get('dist', 1) > 0:
            px = dict(p)
            part, _ = grow(period, med, edge, cells, p=px, dist=ex.get('dist', p['dist']), edge_max=ex.get('edge', p['edge']))
        else:
            part = np.zeros((ROWS, COLS), dtype=bool)
            for x, y in cells:
                part[y, x] = True
        region = region | (part & border_mask())
        extras.append(cells)
    for x0, y0, x1, y1 in CUT.get(period, []):
        region[y0:y1 + 1, x0:x1 + 1] = False
    mask = clean(region, seed_cells, p)
    spawn, pois = place_pois(period, mask, seed_cells)
    return dict(period=period, art=art, mask=mask, spawn=spawn, pois=pois, seed_cells=seed_cells,
                img=img, resized=resized, params=p, extras=extras)


def verify(s):
    mask = s['mask']
    name = s['period']
    pct = 100.0 * mask.sum() / (COLS * ROWS)
    errs = []
    if not (6.0 <= pct <= 40.0):
        errs.append('walkable %.1f%% outside 6..40' % pct)
    comps = components(mask, True)
    if len(comps) != 1:
        errs.append('%d components' % len(comps))
    ys, xs = np.nonzero(mask)
    width = int(xs.max() - xs.min() + 1)
    if width < 30:
        errs.append('bbox width %d < 30' % width)
    if mask[:BORDER_TOP].any() or mask[-BORDER_BOTTOM:].any() or mask[:, :BORDER_SIDE].any() or mask[:, -BORDER_SIDE:].any():
        errs.append('border not blocked')
    dist, _ = bfs(mask, s['spawn'])
    allp = {k: v for k, v in s['pois'].items() if not k.startswith('_')}
    dists = {}
    for k, c in allp.items():
        if not mask[c[1], c[0]]:
            errs.append('%s %s not walkable' % (k, c))
        elif dist[c[1], c[0]] < 0:
            errs.append('%s unreachable' % k)
        dists[k] = int(dist[c[1], c[0]])
    if not mask[s['spawn'][1], s['spawn'][0]]:
        errs.append('spawn not walkable')
    if dists.get('guide', 0) < 20:
        errs.append('guide BFS %d < 20' % dists.get('guide', 0))
    names = list(allp)
    pts = [allp[k] for k in names] + [s['spawn']]
    for i, a in enumerate(names):
        for b in names[i + 1:]:
            d = math.hypot(allp[a][0] - allp[b][0], allp[a][1] - allp[b][1])
            if a in ('clue', 'lore', 'object') and b in ('clue', 'lore', 'object') and d < 6:
                errs.append('%s/%s only %.1f apart' % (a, b, d))
            if (a.startswith('find') or b.startswith('find')) and d < 4:
                errs.append('%s/%s only %.1f apart' % (a, b, d))
    s['pct'], s['width'], s['dists'] = pct, width, dists
    return errs


def measure_light(img):
    """The hour the painting is already in, as two numbers.

    The game draws its people on top of a painting it did not make, and until
    now it drew them in the same light whatever century they stood in. These two
    numbers are read off the painting itself so the figures can be lit to match
    it, and nothing about the hour is invented:

      warm   mean red minus mean blue. Measured over the eleven: 27 in Safed
             (the coolest) to 86 in the orchard (golden). Mean 61.
      bright mean of the three channels, 104 in the Geonim's market to 135 in
             Jerusalem. Mean 124.

    Two other things were measured here on 2026-12-11 and are deliberately NOT
    stored, because the paintings do not support them:

      - **Which side the sun is on.** Right minus left brightness averages 1.3
        over the eleven (six lean right, three left, two level), so there is no
        side to light from, and mirroring a painting into a second street does
        not reverse any light that needs correcting.
      - **A shadow direction.** Sampling four pixels out from every bright pixel,
        the dark falls BELOW the light in all eleven (+0.97 to +4.57) and the
        horizontal signal is weak and mixed (-2.7 to +2.9). The sun is overhead
        everywhere, which is what the game already draws, so the ground shadows
        stay under the feet.
    """
    import numpy as np
    a = np.asarray(img.convert('RGB').resize((W, H))).astype(float)
    r, g, b = a[..., 0].mean(), a[..., 1].mean(), a[..., 2].mean()
    return {'warm': round(r - b, 1), 'bright': round((r + g + b) / 3, 1)}


def scene_json(s):
    t = lambda c: [int(c[0]), int(c[1])]
    mask = s['mask']
    return {
        'art': s['art'],
        'light': measure_light(s['img']),
        'cols': COLS,
        'rows': ROWS,
        'mask': ''.join('1' if v else '0' for v in mask.reshape(-1)),
        'spawn': t(s['spawn']),
        'poi': {k: t(s['pois'][k]) for k in ('guide', 'clue', 'lore', 'object', 'find1', 'find2')},
    }


def render(scenes):
    doc = {'version': 1, 'cell': CELL, 'world': [W, H], 'maps': {s['period']: scene_json(s) for s in scenes}}
    return json.dumps(doc, ensure_ascii=False, indent=1) + '\n'


def font(size):
    for f in ('C:/Windows/Fonts/arialbd.ttf', 'C:/Windows/Fonts/arial.ttf'):
        if os.path.exists(f):
            return ImageFont.truetype(f, size)
    return ImageFont.load_default()


def overlay(s, outdir):
    img = s['img'].convert('RGBA').resize((W * 2, H * 2), Image.NEAREST)
    tint = Image.new('RGBA', img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(tint)
    ys, xs = np.nonzero(s['mask'])
    for x, y in zip(xs.tolist(), ys.tolist()):
        d.rectangle([x * CELL * 2, y * CELL * 2, (x + 1) * CELL * 2 - 1, (y + 1) * CELL * 2 - 1], fill=(40, 220, 60, 45))
    img = Image.alpha_composite(img, tint)
    d = ImageDraw.Draw(img)
    m = s['mask']
    for y in range(ROWS):
        for x in range(COLS):
            if not m[y, x]:
                continue
            x0, y0, x1, y1 = x * CELL * 2, y * CELL * 2, (x + 1) * CELL * 2 - 1, (y + 1) * CELL * 2 - 1
            if y == 0 or not m[y - 1, x]:
                d.line([x0, y0, x1, y0], fill=(0, 140, 0, 255))
            if y == ROWS - 1 or not m[y + 1, x]:
                d.line([x0, y1, x1, y1], fill=(0, 140, 0, 255))
            if x == 0 or not m[y, x - 1]:
                d.line([x0, y0, x0, y1], fill=(0, 140, 0, 255))
            if x == COLS - 1 or not m[y, x + 1]:
                d.line([x1, y0, x1, y1], fill=(0, 140, 0, 255))
    pts = [((g[0] + 0.5) * W / 24.0 * 2, (g[1] + 0.5) * H / 13.5 * 2) for g in seed_points(s['period'])]
    if len(pts) > 1:
        d.line(pts, fill=(255, 0, 0, 255), width=2)
    for p in pts:
        d.ellipse([p[0] - 3, p[1] - 3, p[0] + 3, p[1] + 3], outline=(255, 0, 0, 255), width=2)
    for cells in (s.get('extras', []) if os.environ.get('QUEST_SEEDS') else []):
        for x, y in cells:
            d.rectangle([(x + 0.5) * CELL * 2 - 2, (y + 0.5) * CELL * 2 - 2, (x + 0.5) * CELL * 2 + 2, (y + 0.5) * CELL * 2 + 2], fill=(0, 90, 255, 255))
    f = font(16)
    marks = [('S', s['spawn'], (0, 120, 255)), ('G', s['pois']['guide'], (255, 0, 255)), ('C', s['pois']['clue'], (255, 220, 0)),
             ('L', s['pois']['lore'], (255, 140, 0)), ('O', s['pois']['object'], (0, 230, 230)),
             ('1', s['pois']['find1'], (255, 255, 255)), ('2', s['pois']['find2'], (255, 255, 255))]
    for lab, c, col in marks:
        cx, cy = (c[0] + 0.5) * CELL * 2, (c[1] + 0.5) * CELL * 2
        d.ellipse([cx - 9, cy - 9, cx + 9, cy + 9], fill=col + (255,), outline=(0, 0, 0, 255), width=2)
        d.text((cx - 5, cy - 9), lab, fill=(0, 0, 0, 255), font=f)
    os.makedirs(outdir, exist_ok=True)
    img.convert('RGB').save(os.path.join(outdir, s['period'] + '.png'))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--overlay', metavar='DIR')
    ap.add_argument('--check', action='store_true')
    ap.add_argument('--only')
    ap.add_argument('--out', metavar='FILE', help='write the result here instead of maps.json (experiments)')
    ap.add_argument('--set', action='append', default=[], metavar='PERIOD:key=val,key=val',
                    help='experiment: override growth parameters for one scene (not saved)')
    a = ap.parse_args()
    for spec in a.set:
        per, _, kv = spec.partition(':')
        for item in kv.split(','):
            k, _, v = item.partition('=')
            PARAMS.setdefault(per, {})[k] = float(v) if '.' in v else int(v)

    scenes, failed = [], False
    for period, art in SCENES:
        if a.only and period != a.only:
            continue
        s = build_scene(period, art)
        errs = verify(s)
        note = ' (resized to 640x360)' if s['resized'] else ''
        print('%-14s %-14s walkable %5.1f%%  bbox-w %2d  BFS %s%s' % (
            period, art, s['pct'], s['width'],
            ' '.join('%s=%d' % (k, v) for k, v in s['dists'].items()), note))
        print('%14s side finds cost a detour of %s cells' % ('', s['pois']['_detour']))
        for e in errs:
            print('   FAIL %s: %s' % (period, e))
            failed = True
        if a.overlay:
            overlay(s, a.overlay)
        scenes.append(s)
    if failed:
        print('acceptance checks FAILED')
        return 1
    if a.only:
        return 0
    text = render(scenes)
    if len(text.encode('utf-8')) >= MAX_BYTES:
        print('maps.json too large: %d bytes' % len(text.encode('utf-8')))
        return 1
    if render(scenes) != text:
        print('non-deterministic output')
        return 1
    if a.check:
        cur = open(OUT, encoding='utf-8', newline='').read() if os.path.exists(OUT) else None
        # Windows checkouts may hold the file with CRLF; the content is what is compared
        if cur is not None:
            cur = cur.replace('\r\n', '\n')
        if cur != text:
            print('maps.json is out of date: run build_time_quest_maps.py')
            return 1
        print('maps.json is up to date (%d bytes)' % len(text.encode('utf-8')))
        return 0
    target = a.out or OUT
    with open(target, 'w', encoding='utf-8', newline='\n') as f:
        f.write(text)
    print('wrote %s (%d bytes)' % (target, len(text.encode('utf-8'))))
    return 0


if __name__ == '__main__':
    sys.exit(main())
